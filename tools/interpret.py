#!/usr/bin/env python3
"""把「譜」的 MIDI 加上一份「詮釋」，產生播放用的 MIDI。

譜（ly_to_midi.py 的輸出）只記錄寫在譜上的東西：音高、時值、速度記號、力度記號（編碼成固定的
velocity）。詮釋檔（interpretations/*.json）記錄演奏者自己加上的東西：力度的層次、樂句的起伏、
長音的漸強漸弱、段落前的漸慢、延長記號停多久、各聲部的時間差。同一份譜換一份詮釋檔，就是另一位
「演奏者」的版本。

拍子的強弱（四拍強弱次強弱、三拍強弱弱、六拍強弱弱次強弱弱、兩拍強弱）、長音後的換氣、結尾漸慢
由播放器的「表情」開關即時處理，這裡不重複加。

詮釋檔可以用 "extends": "default" 接在另一份詮釋上，只寫不一樣的地方（字典逐層合併，其他整個換掉；
寫 null 表示拿掉，例如 "cadenceRit": null 不漸慢）。整份的 tempoScale 把譜上所有速度乘上一個比例，
fermataScale 把延長記號多停的時間乘上一個比例（0 就是不停）。

每首曲子可以逐句指定（pieces.<曲名>.phrases），自動規則管一般的地方，重要的樂句由詮釋者決定：
  {"startBar": 5, "endBar": 8, "peakBar": 7, "dynamics": ["mp", "f", "mp"], "breath": 0.5}
小節號從 1 開始，依拍號從曲首算（有弱起的曲子，弱起那一小節是第 1 小節）。這一句裡人聲與樂團的力度
從 dynamics[0] 走到 peakBar 中間的 dynamics[1]，再收到句尾的 dynamics[2]（只寫兩個就是一路漸強或漸弱，
一個就是整句同一個力度）；breath 是句尾留給換氣的拍數，從這一句最後的音扣掉（最多扣一半）。

主題浮出（pieces.<曲名>.lead）：某一段由某幾個聲部唱主題，其他聲部退到後面：
  {"from": 22, "to": 25, "parts": ["Soprano"], "up": 1.08, "down": 0.92}
from／to 是小節位置，小數是小節裡的比例（41.25 是第 41 小節第二拍），to 不含。這一段裡 parts 的人聲力度
乘上 up，其他人聲乘上 down，樂團不變。
力度上限（pieces.<曲名>.maxLevel）：例如 "ff"，譜上或自動規則比這個強的都換成這個。

句子也可以用小節位置指定範圍，只管某幾個聲部：
  {"from": 122.1, "to": 127, "parts": ["Soprano", "Alto"], "dynamics": ["mf"]}
from／to 的寫法和 lead 一樣（to 不含）；有 parts 的句子只改這些聲部，其他聲部和樂團照原來的規則。

依歌詞的處理（pieces.<曲名>.words）：唱到某些字時改音長（斷奏）或力度（重音）：
  {"text": ["prince", "of"], "from": 30, "to": 92, "parts": ["Soprano"], "len": 0.5, "vel": 1.06}
text 比對的是譜上每個音節（不分大小寫、不管標點），"*" 是這一段每個音；len 是這個音實際唱的長度
佔時值的比例（0.5 是斷奏，1 是完全連起來），vel 是力度的倍數。from／to／parts 都可以省略。
這首曲子不想要進入慢板前的漸慢，可以寫 pieces.<曲名>.cadenceRit: null。

用法：python3 interpret.py <詮釋檔.json> <譜 MIDI 資料夾> <輸出資料夾>
"""
import json, sys, bisect
from pathlib import Path
import mido

CODES = {13: "ppp", 25: "pp", 38: "p", 51: "mp", 64: "mf", 76: "f", 89: "ff", 102: "fff", 90: None}
ORDER = ["ppp", "pp", "p", "mp", "mf", "f", "ff", "fff"]
VOICES = {"Soprano", "Soprano 1", "Soprano 2", "Alto", "Tenor", "Bass"}


def decode(v):
    base = min(CODES, key=lambda c: abs(c - v))
    return CODES[base], v - base >= 4          # (記號或 None, 有重音)


def load(path):
    mf = mido.MidiFile(path)
    tpb = mf.ticks_per_beat
    tracks, tempos, meters = [], [], []
    for t in mf.tracks:
        name, tick, on, notes, syl = None, 0, {}, [], {}
        for m in t:
            tick += m.time
            if m.type == "lyrics" and m.text.strip():
                syl[tick] = m.text
            elif m.type == "track_name":
                name = m.name
            elif m.type == "set_tempo":
                tempos.append((tick / tpb, mido.tempo2bpm(m.tempo)))
            elif m.type == "time_signature":
                meters.append((tick / tpb, m.numerator, m.denominator))
            elif m.type == "note_on" and m.velocity:
                on[m.note] = (tick, m.velocity, m.channel)
            elif m.type in ("note_off", "note_on") and m.note in on:
                t0, v, ch = on.pop(m.note)
                mark, acc = decode(v)
                notes.append(dict(t=t0 / tpb, d=(tick - t0) / tpb, p=m.note, mark=mark, acc=acc, ch=ch))
        for n in notes:
            k = round(n["t"] * tpb)
            n["syl"] = k in syl     # 這個音唱新的音節（不是花腔的延續）
            n["word"] = norm(syl[k]) if k in syl else None
        if notes:
            notes.sort(key=lambda n: (n["t"], n["p"]))
            tracks.append(dict(name=name, notes=notes, ch=notes[0]["ch"],
                               prog=next((m.program for m in t if m.type == "program_change"), 0)))
    meters.sort()
    tempos.sort()
    return mf, tpb, tracks, tempos, meters


def norm(text):
    return "".join(c for c in text.lower() if c.isalpha() or c == "'")


def bar_pos(bars, end, x):
    """小節位置（41.25 = 第 41 小節的四分之一處）→ 拍。"""
    k = int(x)
    b0 = bars[k - 1] if k - 1 < len(bars) else end
    b1 = bars[k] if k < len(bars) else end
    return b0 + (x - k) * (b1 - b0)


def bar_lines(meters, end):
    """每小節的起點（拍）。弱起由第一個音估計，與播放器相同的做法不需要，這裡只用來數每小節有幾個聲部在唱。"""
    out, b = [], 0.0
    ms = meters or [(0, 4, 4)]
    i = 0
    while b < end:
        while i + 1 < len(ms) and ms[i + 1][0] <= b + 1e-6:
            i += 1
        out.append(b)
        b += ms[i][1] * 4 / ms[i][2]
    return out


def marks_timeline(track):
    """譜上的力度記號變化：[(拍, 記號)]（None 表示沒寫）。"""
    out, last = [], "∅"
    for n in track["notes"]:
        if n["mark"] != last:
            out.append((n["t"], n["mark"]))
            last = n["mark"]
    return out


def at(timeline, b, default=None):
    i = bisect.bisect_right([x[0] for x in timeline], b + 1e-6) - 1
    return timeline[i][1] if i >= 0 else default


def shift(mark, k):
    return ORDER[max(0, min(len(ORDER) - 1, ORDER.index(mark) + k))]


def merge(base, over):
    """詮釋檔的 extends：字典逐層合併，其他（數字、清單、null）整個換掉。"""
    out = dict(base)
    for k, v in over.items():
        out[k] = merge(out[k], v) if isinstance(v, dict) and isinstance(out.get(k), dict) else v
    return out


def load_interp(path: Path):
    interp = json.loads(path.read_text(encoding="utf-8"))
    parent = interp.pop("extends", None)
    if parent:
        interp = merge(load_interp(path.with_name(f"{parent}.json")), interp)
    return interp


def phrase_curves(phrases, bars, end):
    """逐句指定的力度：[(起拍, 終拍, f(拍) → 力度名稱或兩個力度間的比例)]，見檔頭說明。"""
    out = []
    edge = lambda k: bars[k - 1] if k - 1 < len(bars) else end      # 第 k 小節的起點（拍）
    for ph in phrases:
        if "from" in ph:
            b0, b1 = bar_pos(bars, end, ph["from"]), bar_pos(bars, end, ph["to"])
        else:
            b0, b1 = edge(ph["startBar"]), edge(ph["endBar"] + 1)
        dyn = ph["dynamics"] if isinstance(ph["dynamics"], list) else [ph["dynamics"]]
        if len(dyn) == 1:
            pts = [(b0, dyn[0]), (b1, dyn[0])]
        elif len(dyn) == 2:
            pts = [(b0, dyn[0]), (b1, dyn[1])]
        elif "peakBar" in ph or "from" not in ph:
            pk = ph.get("peakBar", (ph["startBar"] + ph["endBar"]) // 2)
            mid = (edge(pk) + edge(pk + 1)) / 2
            pts = [(b0, dyn[0]), (min(max(mid, b0), b1), dyn[1]), (b1, dyn[2])]
        else:
            pts = [(b0, dyn[0]), ((b0 + b1) / 2, dyn[1]), (b1, dyn[2])]
        out.append((b0, b1, pts, ph.get("breath", 0), set(ph["parts"]) if ph.get("parts") else None))
    return out


def render(interp, src: Path, dst: Path):
    name = src.stem
    piece = interp.get("pieces", {}).get(name, {})
    mf, tpb, tracks, tempos, meters = load(src)
    end = max(n["t"] + n["d"] for tr in tracks for n in tr["notes"])
    bars = bar_lines(meters, end)
    curves = phrase_curves(piece.get("phrases", []), bars, end)

    pos = lambda x: bar_pos(bars, end, x)
    leads = [(pos(e["from"]), pos(e["to"]), set(e["parts"]), e.get("up", 1.08), e.get("down", 0.92))
             for e in piece.get("lead", [])]
    cap = piece.get("maxLevel")
    words = []
    for w in piece.get("words", []):
        txt = w["text"]
        txt = None if txt == "*" else {norm(x) for x in ([txt] if isinstance(txt, str) else txt)}
        words.append((txt, pos(w["from"]) if "from" in w else -1, pos(w["to"]) if "to" in w else end + 1,
                      set(w["parts"]) if w.get("parts") else None, w.get("len"), w.get("vel")))

    def word_rules(tr, n):
        for txt, w0, w1, parts, ln, vl in words:
            if w0 - 1e-6 <= n["t"] < w1 - 1e-6 and (parts is None or tr["name"] in parts) \
                    and (txt is None or n.get("word") in txt):
                yield ln, vl
    voices = [tr for tr in tracks if tr["name"] in VOICES]
    orch = [tr for tr in tracks if tr["name"] not in VOICES]

    # 1. 每小節有幾個聲部在唱 → 依密度給的基本力度（賦格一部一部進來就自然漸強）
    dens = interp["density"]
    def sing_count(b0, b1):
        return sum(any(n["t"] < b1 - 1e-6 and n["t"] + n["d"] > b0 + 1e-6 for n in v["notes"]) for v in voices)
    bar_level = []
    for i, b0 in enumerate(bars):
        b1 = bars[i + 1] if i + 1 < len(bars) else end
        k = min(sing_count(b0, b1), 4)
        bar_level.append((b0, dens["voices"][str(k)]))

    # 2. 譜上（樂團）寫的力度記號：有寫就照寫的，合唱用對應表換成合唱的層次
    orch_marks = []
    for tr in orch:
        tl = [x for x in marks_timeline(tr) if x[1]]
        if tl:
            orch_marks = tl
            break
    cmap = interp["choir"]["fromOrchestra"]
    sections = [(s[0], s[1]) for s in piece.get("sections", [])]

    def level(b, is_voice):
        lv = level0(b, is_voice)
        if cap and lv and ORDER.index(lv) > ORDER.index(cap):
            return cap
        return lv

    def level0(b, is_voice):
        sec = at(sections, b) if sections else None
        if sec and sec != "auto":
            return sec
        m = at(orch_marks, b) if orch_marks else None
        if m:
            return cmap.get(m, m) if is_voice else m
        lv = shift(at(bar_level, b, "mf"), piece.get("densityShift", 0))
        if not is_voice and sing_count(b, b + 0.01) == 0:
            return shift(dens["orchestraAlone"], piece.get("densityShift", 0))
        return lv

    L = interp["levels"]

    def phrase_vel(b, name):
        """逐句指定的力度（velocity），這一拍不在指定的句子裡就是 None。"""
        for b0, b1, pts, _, parts in curves:
            if parts is not None and name not in parts:
                continue
            if b0 - 1e-6 <= b < b1 - 1e-6:
                for (x0, m0), (x1, m1) in zip(pts, pts[1:]):
                    if b < x1 - 1e-6 or (x1, m1) == pts[-1]:
                        f = 0 if x1 <= x0 else min(1, max(0, (b - x0) / (x1 - x0)))
                        return L[m0] + (L[m1] - L[m0]) * f
        return None

    ph = interp["phrase"]
    sw = interp["swell"]
    acc = interp.get("accent", 1.08)
    art = interp["articulation"]

    def vel_for(tr, is_voice):
        ns = tr["notes"]
        # 樂句：休止超過 restBeats 拍就是新的一句
        phrases, cur = [], [ns[0]]
        for a, b in zip(ns, ns[1:]):
            if b["t"] - (a["t"] + a["d"]) >= ph["restBeats"] - 1e-6:
                phrases.append(cur)
                cur = []
            cur.append(b)
        phrases.append(cur)
        for phr in phrases:
            mean = sum(n["p"] for n in phr) / len(phr)
            for j, n in enumerate(phr):
                lv = level(n["t"], is_voice) or "mf"
                if n["mark"] and not is_voice:
                    lv = n["mark"] if not cap or ORDER.index(n["mark"]) <= ORDER.index(cap) else cap
                v = L[lv]
                pv = phrase_vel(n["t"], tr["name"])
                if pv is not None:
                    v = pv
                # 旋律往高處走稍強、往低處稍弱（樂句內相對）
                c = max(-ph["contourMax"], min(ph["contourMax"], (n["p"] - mean) * ph["contourPerSemitone"]))
                v *= 1 + c
                # 句尾的長音收一點
                if j == len(phr) - 1 and len(phr) > 1 and n["d"] >= 1:
                    v *= 1 - ph["taper"]
                if n["acc"]:
                    v *= acc
                # 花腔：音節的第一個音帶出來，後面的音輕一點
                if is_voice and not n["syl"]:
                    v *= 1 - art["melismaSoften"]
                # 主題浮出：唱主題的聲部往前，其他人聲往後
                if is_voice:
                    for l0, l1, parts, up, down in leads:
                        if l0 - 1e-6 <= n["t"] < l1 - 1e-6:
                            v *= up if tr["name"] in parts else down
                    for _, vl in word_rules(tr, n):
                        if vl:
                            v *= vl
                n["vel"] = max(1, min(127, round(v)))

    for tr in tracks:
        vel_for(tr, tr in voices)
        is_voice = tr in voices
        ns = tr["notes"]
        for a, b in zip(ns, ns[1:]):
            a["len"] = a["d"]
            touching = abs(b["t"] - (a["t"] + a["d"])) < 1e-6
            if not touching or a["d"] >= art["maxBeats"]:
                continue
            if is_voice and b["syl"]:
                # 一字一音、緊接下一個字：咬字之間留一點空隙；花腔裡的音保持連奏
                a["len"] = a["d"] * art["syllabic"]
            elif not is_voice:
                a["len"] = a["d"] * art["instrument"]
        ns[-1]["len"] = ns[-1]["d"]
        # 依歌詞的斷奏／連奏
        if is_voice:
            for n in ns:
                for ln, _ in word_rules(tr, n):
                    if ln:
                        n["len"] = n["d"] * ln
        # 逐句指定的換氣：句尾最後一個音扣掉 breath 拍（最多扣一半）
        for b0, b1, _, br, parts in curves:
            if not br or (parts is not None and tr["name"] not in parts):
                continue
            last = [n for n in ns if b0 - 1e-6 <= n["t"] < b1 - 1e-6]
            if last:
                n = last[-1]
                n["len"] = max(n["len"] / 2, min(n["len"], b1 - n["t"] - br))

    # 3. 速度：譜上的速度記號（詮釋檔可改），加上進入較慢段落前的漸慢、延長記號
    base = {round(b, 3): v for b, v in sorted(tempos) or [(0, 120)]}
    for b, bpm in piece.get("tempo", []):
        base[round(b, 3)] = bpm
    ts = interp.get("tempoScale", 1) * piece.get("tempoScale", 1)
    base_l = sorted((b, v * ts) for b, v in base.items())
    fb = piece.get("fermataBeats", 4)
    fs = interp.get("fermataScale", 1)
    holds = [(b, b + fb, 1 + (h - 1) * fs) for b, h in piece.get("fermata", []) if 1 + (h - 1) * fs > 1.001]
    in_hold = lambda x: any(h0 - 1e-6 <= x < h1 - 1e-6 for h0, h1, _ in holds)
    pts = {k: (2, v) for k, v in base_l}                 # (優先順序, bpm)
    def put(b, v, pri):
        k = round(b, 3)
        if k not in pts or pts[k][0] < pri:
            pts[k] = (pri, v)
    cr = piece["cadenceRit"] if "cadenceRit" in piece else interp.get("cadenceRit")
    if cr:
        for (b0, v0), (b1, v1) in zip(base_l, base_l[1:]):
            if v1 < v0 * 0.9 and b1 - b0 > cr["beats"] * 2:
                steps = 4
                for s_ in range(steps):
                    bb = b1 - cr["beats"] + cr["beats"] * s_ / steps
                    if not in_hold(bb):
                        put(bb, v0 * (1 - (1 - cr["to"]) * (s_ + 1) / steps), 1)
    for h0, h1, h in holds:
        put(h0, at(base_l, h0) / h, 3)
        put(h1, at(base_l, h1), 0)
    tmap = sorted((k, v) for k, (_, v) in pts.items())

    # 4. 寫出：聲部長音加 CC11 漸強漸弱（messa di voce）
    out = mido.MidiFile(ticks_per_beat=tpb, charset="utf-8")
    head = mido.MidiTrack()
    events = [(round(b * tpb), mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(v))) for b, v in tmap]
    events += [(round(b * tpb), mido.MetaMessage("time_signature", numerator=n, denominator=d)) for b, n, d in meters]
    for m in mf.tracks[0]:
        if m.type == "key_signature":
            events.append((0, m.copy(time=0)))
            break
    head.append(mido.MetaMessage("track_name", name=interp["name"]))
    emit(head, events)
    out.tracks.append(head)
    for tr in tracks:
        t = mido.MidiTrack()
        t.append(mido.MetaMessage("track_name", name=tr["name"]))
        ch = tr["ch"]
        ev = [(0, mido.Message("program_change", channel=ch, program=tr["prog"]))]
        is_voice = tr in voices
        for n in tr["notes"]:
            a, z = round(n["t"] * tpb), round((n["t"] + n.get("len", n["d"])) * tpb)
            if is_voice and n["d"] >= sw["minBeats"]:
                ev.append((a, mido.Message("control_change", channel=ch, control=11, value=sw["base"])))
                k = 6
                for s in range(1, k + 1):
                    x = s / k
                    y = sw["base"] + (sw["peak"] - sw["base"]) * (x / sw["at"] if x <= sw["at"] else (1 - x) / (1 - sw["at"]))
                    ev.append((a + round((z - a) * x * 0.999), mido.Message("control_change", channel=ch, control=11, value=round(y))))
            ev.append((a, mido.Message("note_on", channel=ch, note=n["p"], velocity=n["vel"])))
            ev.append((z, mido.Message("note_off", channel=ch, note=n["p"], velocity=0)))
        emit(t, ev)
        out.tracks.append(t)
    out.save(dst)


def emit(track, events):
    # 同一時間：先關音、再控制、再開音，避免同音連續時被下一個音的 off 截掉
    rank = {"note_off": 0, "control_change": 1, "program_change": 1, "note_on": 2}
    events.sort(key=lambda e: (e[0], rank.get(e[1].type, -1)))
    last = 0
    for tick, m in events:
        track.append(m.copy(time=tick - last))
        last = tick
    track.append(mido.MetaMessage("end_of_track", time=0))


if __name__ == "__main__":
    interp = load_interp(Path(sys.argv[1]))
    src, out = Path(sys.argv[2]), Path(sys.argv[3])
    out.mkdir(parents=True, exist_ok=True)
    for f in sorted(src.glob("*.mid")):
        render(interp, f, out / f.name)
        print("ok", f.stem)
