#!/usr/bin/env python3
"""把「譜」的 MIDI 加上一份「詮釋」，產生播放用的 MIDI。

譜（ly_to_midi.py 的輸出）只記錄寫在譜上的東西：音高、時值、速度記號、力度記號（編碼成固定的
velocity）。詮釋檔（interpretations/*.json）記錄演奏者自己加上的東西：力度的層次、樂句的起伏、
長音的漸強漸弱、段落前的漸慢、延長記號停多久、各聲部的時間差。同一份譜換一份詮釋檔，就是另一位
「演奏者」的版本。

拍子的強弱（四拍強弱次強弱、三拍強弱弱、六拍強弱弱次強弱弱、兩拍強弱）、長音後的換氣、結尾漸慢
由播放器的「表情」開關即時處理，這裡不重複加。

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
        name, tick, on, notes, syl = None, 0, {}, [], set()
        for m in t:
            tick += m.time
            if m.type == "lyrics" and m.text.strip():
                syl.add(tick)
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
            n["syl"] = round(n["t"] * tpb) in syl     # 這個音唱新的音節（不是花腔的延續）
        if notes:
            notes.sort(key=lambda n: (n["t"], n["p"]))
            tracks.append(dict(name=name, notes=notes, ch=notes[0]["ch"],
                               prog=next((m.program for m in t if m.type == "program_change"), 0)))
    meters.sort()
    tempos.sort()
    return mf, tpb, tracks, tempos, meters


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


def render(interp, src: Path, dst: Path):
    name = src.stem
    piece = interp.get("pieces", {}).get(name, {})
    mf, tpb, tracks, tempos, meters = load(src)
    end = max(n["t"] + n["d"] for tr in tracks for n in tr["notes"])
    bars = bar_lines(meters, end)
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
                    lv = n["mark"]
                v = L[lv]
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

    # 3. 速度：譜上的速度記號（詮釋檔可改），加上進入較慢段落前的漸慢、延長記號
    base = {round(b, 3): v for b, v in sorted(tempos) or [(0, 120)]}
    for b, bpm in piece.get("tempo", []):
        base[round(b, 3)] = bpm
    base_l = sorted(base.items())
    fb = piece.get("fermataBeats", 4)
    holds = [(b, b + fb, h) for b, h in piece.get("fermata", [])]
    in_hold = lambda x: any(h0 - 1e-6 <= x < h1 - 1e-6 for h0, h1, _ in holds)
    pts = {k: (2, v) for k, v in base_l}                 # (優先順序, bpm)
    def put(b, v, pri):
        k = round(b, 3)
        if k not in pts or pts[k][0] < pri:
            pts[k] = (pri, v)
    cr = interp.get("cadenceRit")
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
    interp = json.loads(Path(sys.argv[1]).read_text())
    src, out = Path(sys.argv[2]), Path(sys.argv[3])
    out.mkdir(parents=True, exist_ok=True)
    for f in sorted(src.glob("*.mid")):
        render(interp, f, out / f.name)
        print("ok", f.stem)
