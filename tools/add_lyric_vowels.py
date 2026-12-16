#!/usr/bin/env python3
"""把每個音該唱的母音寫進 site/catalog.js 的 MIDI（2026-12-15）。

播放器原本整首都用「啊」（或整首「嗚」）的錄音。這裡對照 Mutopia 原始檔的歌詞，找出每個聲部每個音唱的音節，
查 CMU 發音字典換成五個錄音母音之一（ah 啊、eh 欸、ee 伊、oh 喔、oo 嗚），寫成 MIDI 的歌詞事件
（FF 05，內容「音節|母音」，例如 "glo|oh"），放在該音的起點。花腔裡後面的音沒有事件，沿用前一個音節的母音。
播放器選「詩班」時依這個母音挑錄音；沒有歌詞事件的曲子照舊唱「啊」。

對音的方法：
- 讀聲部檔（vcanto/valto/vtenore/vbasso.ily，意大利音名、絕對音高），標出哪些音開始新音節：
  連結線（~）的後半、圓滑線（( )）、\\melisma…\\melismaEnd 與手動符桿（[ ]）下第一個之後的音都不換音節
  （和 LilyPond \\lyricsto 的規則一樣；這份譜的手動符桿也算花腔，21 首逐聲部數過，音節數完全相符）。
- 歌詞事件寫成「音節|母音|記號」：記號 '-' 表示字還沒唱完，',' 與 '.' 表示這個音節後面有標點，播放器在那裡換氣。
- 讀歌詞檔（lyrics1/2/3/4.ily）：-- 連成一個字，__ 忽略，_ 佔一個音不唱新字，"jah, Hal" 引號內算一個音節。
- 依音高序列把譜上的音對到 catalog 的 MIDI 音（分部 divisi 的第二個音沒有對應，跟同一時間的音同一母音）。
- 《Lift up your heads》女高二後段和女高一同唱，歌詞檔只寫了前段：之後的音借女高一同一時間的音節。

母音規則：英文雙母音唱前面那個（I、my → 啊；day、praise → 欸；go → 喔），ih（King、is）算伊，
ʌ 與 ə（love、the）算啊，ɜ（world）與 æ（hath）算欸。字典查不到、或字典的音節數和譜上分的不同的字，
寫在 EXTRA。

用法：python3 add_lyric_vowels.py <Messiah-lys/Haendel/Oratorio/Messiah 資料夾> <cmudict.dict>
（cmudict.dict：https://github.com/cmusphinx/cmudict ）
"""
import base64, difflib, json, os, re, struct, sys
from fractions import Fraction as F
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# CHOIR_CATALOG 可以改成別的 catalog.js（tools/build_interpretations.py 用來處理其他詮釋）
CATALOG = Path(os.environ.get("CHOIR_CATALOG") or ROOT / "site" / "catalog.js")
CHORUSES = ["ADchorus", "AGchorus", "AJchorus", "AMchorus", "ASchorus", "AWchorus", "BAchorus",
            "BCchorus", "BDchorus", "BEchorus", "BGchorus", "BLchorus", "BNchorus", "BPchorus",
            "BRchorus", "BTchorus", "BWchorus", "CBchorus", "CGchorus", "CIchorus", "CJchorus"]
PART = {"Soprano": ("vcanto", "lyrics1"), "Soprano 1": ("vcanto1", "lyrics11"), "Soprano 2": ("vcanto2", "lyrics12"),
        "Alto": ("valto", "lyrics2"), "Tenor": ("vtenore", "lyrics3"), "Bass": ("vbasso", "lyrics4")}
BORROW = {"Soprano 2": "Soprano 1"}

# ---------- MIDI (只做這裡需要的：讀事件、插 meta 事件、寫回) ----------
def vlq_read(b, i):
    v = 0
    while True:
        c = b[i]; i += 1; v = (v << 7) | (c & 0x7f)
        if not c & 0x80:
            return v, i

def vlq(v):
    out = [v & 0x7f]; v >>= 7
    while v:
        out.append((v & 0x7f) | 0x80); v >>= 7
    return bytes(reversed(out))

def smf_read(b):
    assert b[:4] == b"MThd"
    hl = struct.unpack(">I", b[4:8])[0]
    fmt, ntr, div = struct.unpack(">HHH", b[8:14])
    i, tracks = 8 + hl, []
    for _ in range(ntr):
        assert b[i:i + 4] == b"MTrk"
        ln = struct.unpack(">I", b[i + 4:i + 8])[0]; j = i + 8; end = j + ln
        ev, tick, rs = [], 0, 0
        while j < end:
            d, j = vlq_read(b, j); tick += d
            st = b[j]
            if st < 0x80:
                st = rs
            else:
                j += 1
                if st < 0xF0:
                    rs = st
            if st == 0xFF:
                typ = b[j]; l, k = vlq_read(b, j + 1)
                ev.append((tick, bytes([0xFF, typ]) + vlq(l) + b[k:k + l])); j = k + l
            elif st in (0xF0, 0xF7):
                l, k = vlq_read(b, j); ev.append((tick, bytes([st]) + vlq(l) + b[k:k + l])); j = k + l
            else:
                n = 1 if (st & 0xF0) in (0xC0, 0xD0) else 2
                ev.append((tick, bytes([st]) + b[j:j + n])); j += n
        tracks.append(ev); i = end
    return fmt, div, tracks

def smf_write(fmt, div, tracks):
    out = b"MThd" + struct.pack(">IHHH", 6, fmt, len(tracks), div)
    for ev in tracks:
        body, last = b"", 0
        for t, e in ev:
            body += vlq(t - last) + e; last = t
        out += b"MTrk" + struct.pack(">I", len(body)) + body
    return out

def track_name(ev):
    for _, e in ev:
        if e[:2] == b"\xff\x03":
            _, k = vlq_read(e, 2)
            return e[k:].decode("utf-8", "replace")
    return ""

def track_notes(ev):
    on, out = {}, []
    for t, e in ev:
        if e[0] < 0xF0:
            hi = e[0] & 0xF0
            if hi == 0x90 and e[2] > 0:
                on.setdefault((e[0] & 15, e[1]), []).append(t)
            elif hi in (0x80, 0x90):
                l = on.get((e[0] & 15, e[1]))
                if l:
                    out.append(dict(t0=l.pop(0), p=e[1]))
    out.sort(key=lambda n: (n["t0"], -n["p"]))
    return out

# ---------- LilyPond ----------
STEP = {"do": 0, "re": 2, "mi": 4, "fa": 5, "sol": 7, "la": 9, "si": 11}
TOK = re.compile(r"""<<|>>|\\[a-zA-Z]+|\{|\}|\||~|\(|\)|\[|\]|
  (?:do|re|mi|fa|sol|la|si|r|R|s)(?:dd|bb|d|b)?[',]*[!?]?(?:\\breve|\d+)?\.*(?:\*\d+(?:/\d+)?)?|\S""", re.X)
NOTE = re.compile(r"(do|re|mi|fa|sol|la|si|r|R|s)(dd|bb|d|b)?([',]*)[!?]?(\\breve|\d+)?(\.*)(?:\*(\d+)(?:/(\d+))?)?$")

def first_branch(toks):
    """<< { 甲 } \\new Voice … { 乙 } >>（分部）只留第一聲部（歌詞跟著它）。"""
    out, i = [], 0
    while i < len(toks):
        if toks[i] != "<<":
            out.append(toks[i]); i += 1; continue
        j = i + 1
        assert toks[j] == "{", toks[i:i + 4]
        depth, branch = 0, []
        while True:
            x = toks[j]; j += 1
            depth += (x == "{") - (x == "}")
            if depth == 0:
                break
            if not (x == "{" and depth == 1):
                branch.append(x)
        depth = 1
        while depth:
            depth += (toks[j] == "<<") - (toks[j] == ">>"); j += 1
        out += branch; i = j
    return out

def parse_voice(text):
    toks = first_branch([m.group(0) for m in TOK.finditer(re.sub(r"%.*", "", text))])
    notes, tie, slur, mel, beam, grace, last = [], False, False, False, False, False, F(1)
    for tk in toks:
        if tk == "\\melisma": mel = True; continue
        if tk == "\\melismaEnd": mel = False; continue
        if tk == "\\grace": grace = True; continue
        if tk == "~": tie = True; continue
        if tk == "(": slur = True; continue
        if tk == ")": slur = False; continue
        if tk == "[": beam = True; continue
        if tk == "]": beam = False; continue
        m = NOTE.match(tk)
        if not m:
            continue
        name, acc, octv, den, dots, mul, mdiv = m.groups()
        if den:
            d = F(8) if den == "\\breve" else F(4, int(den)); x = d
            for _ in dots:
                x /= 2; d += x
            last = d
        d = last * (int(mul) if mul else 1) / (int(mdiv) if mdiv else 1)
        if name in ("r", "R", "s"):
            tie = False; continue
        p = 48 + STEP[name] + {"d": 1, "dd": 2, "b": -1, "bb": -2, None: 0}[acc] + 12 * octv.count("'") - 12 * octv.count(",")
        if grace:
            notes.append(dict(p=p, syl=True, grace=True)); grace = False; continue
        if tie and notes and notes[-1]["p"] == p:
            tie = False; continue                     # 連結線：同一個 MIDI 音
        tie = False
        notes.append(dict(p=p, syl=not (slur or mel or beam), grace=False))
    return notes

# Mutopia 歌詞檔的錯字（2026-12-15 逐首對過 Jennens 歌詞）：第 1 首女高音 "shall se it" 應為 see。
TYPO = {"se": "see"}

def parse_lyrics(text):
    text = re.sub(r"%.*", "", text)
    while "\\repeat" in text:
        text = re.sub(r"\\repeat\s+unfold\s+(\d+)\s*\{([^{}]*)\}", lambda m: (" " + m.group(2) + " ") * int(m.group(1)), text)
    syl, words, join = [], [], False
    for tk in re.findall(r'"[^"]*"|\S+', text):
        if tk == "--": join = True; continue
        if tk == "__": continue
        if tk == "_": syl.append(None); continue
        s = tk.strip('"')
        s = TYPO.get(s, s)
        if join and words:
            words[-1].append(s)
        else:
            words.append([s])
        syl.append((len(words) - 1, len(words[-1]) - 1))
        join = False
    return syl, words

# ---------- 母音 ----------
MAP = {"AA": "ah", "AE": "eh", "AH": "ah", "AO": "oh", "AW": "ah", "AY": "ah", "EH": "eh", "ER": "eh", "EY": "eh",
       "IH": "ee", "IY": "ee", "OW": "oh", "OY": "oh", "UH": "oo", "UW": "oo"}
EXTRA = {
    "burthen": ["eh", "ah"], "our": ["ah"], "ev'ry": ["eh", "ee"], "turned": ["eh", "eh"], "healed": ["ee", "eh"],
    "glory": ["oh"], "pow'r": ["ah"], "called": ["oh", "eh"], "sitteth": ["ee", "eh"], "revealed": ["ee", "ee", "eh"],
    "surely": ["oo", "ah", "ee"], "reigneth": ["eh", "eh"], "tellest": ["eh", "eh"], "griefs": ["ee"],
    "redeemed": ["ee", "ee", "eh"],
    # Hallelujah 唱作 Ha-le-lu-jah：A E U A（Vincent 2026-12-15）；CMUdict 給的是 eh-ah-oo-ah
    "hallelujah": ["ah", "eh", "oo", "ah"], "hallelujahlelujah": ["ah", "eh", "oo", "ah", "eh", "oo", "ah"],
    "bruised": ["oo", "eh"], "iniquities": ["ee", "ee", "ah", "ee"], "chastisement": ["eh", "ah", "ah"], "e'en": ["ee"],
}

def load_cmu(path):
    d = {}
    for line in open(path, encoding="utf-8"):
        parts = line.split("#")[0].split()
        if parts:
            d.setdefault(re.sub(r"\(\d+\)$", "", parts[0]), parts[1:])
    return d

def head(s):
    return re.sub(r"[^A-Za-z']", "", s.split(",")[0].split(" ")[0])

def word_vowels(sylls, cmu):
    full = "".join(head(s) for s in sylls).lower()
    if full in EXTRA and len(EXTRA[full]) == len(sylls):
        return EXTRA[full]
    ph = cmu.get(full) or cmu.get(full.replace("'", "e")) or cmu.get(full.strip("'"))
    v = [MAP[re.sub(r"\d", "", p)] for p in ph or [] if re.sub(r"\d", "", p) in MAP]
    if len(v) != len(sylls):
        raise SystemExit(f"查不到或音節數不同，請加進 EXTRA：{' -- '.join(sylls)}")
    return v

def marks(word, si):
    """第三欄：'-' 這個字還沒唱完；',' 逗號、分號、冒號後換氣；'.' 句號、驚嘆號、問號後換氣（較長）。"""
    raw = word[si].rstrip("\"'")
    out = "-" if si < len(word) - 1 else ""
    if re.search(r"[.!?]$", raw):
        out += "."
    elif re.search(r"[,;:]$", raw):
        out += ","
    return out

# ---------- 主程式 ----------
def lyric_event(text):
    b = text.encode("utf-8")
    return b"\xff\x05" + vlq(len(b)) + b

def main(src: Path, cmu_path: Path):
    cmu = load_cmu(cmu_path)
    js = CATALOG.read_text(encoding="utf-8")
    m = re.search(r"^window\.HYMNAL_CATALOG=(.*);$", js, flags=re.M)
    songs = json.loads(m.group(1))
    total = 0
    for chorus, song in zip(CHORUSES, songs):
        fmt, div, tracks = smf_read(base64.b64decode(song["midi"]))
        by_name, per_tick = {}, {}
        for ti, ev in enumerate(tracks):
            tracks[ti] = ev = [(t, e) for t, e in ev if e[:2] != b"\xff\x05"]   # 重跑時先拿掉舊的
            nm = track_name(ev)
            if nm in PART:
                by_name[nm] = ti
        for nm, ti in by_name.items():
            vfile, lfile = PART[nm]
            ns = parse_voice((src / chorus / f"{vfile}.ily").read_text(encoding="utf-8"))
            syl, words = parse_lyrics((src / chorus / f"{lfile}.ily").read_text(encoding="utf-8"))
            wv = [word_vowels(w, cmu) for w in words]
            k = 0
            for n in ns:
                n["lyr"] = None
                if n["syl"]:
                    s = syl[k] if k < len(syl) else None
                    if s:
                        wi, si = s
                        n["lyr"] = f"{head(words[wi][si]) or words[wi][si]}|{wv[wi][si]}|{marks(words[wi], si)}"
                    n["need"] = k >= len(syl)
                    k += 1
            assert k >= len(syl), (chorus, nm, k, len(syl))
            ns = [n for n in ns if not n["grace"]]
            mn = track_notes(tracks[ti])
            sm = difflib.SequenceMatcher(None, [n["p"] for n in ns], [x["p"] for x in mn], autojunk=False)
            hit = {}
            for blk in sm.get_matching_blocks():
                for x in range(blk.size):
                    hit[blk.b + x] = ns[blk.a + x]
            assert len(hit) == len(ns), (chorus, nm, len(hit), len(ns))
            ticks = per_tick.setdefault(nm, {})
            for j, n in hit.items():
                if n["lyr"]:
                    ticks.setdefault(mn[j]["t0"], n["lyr"])
                elif n.get("need"):
                    ticks.setdefault(mn[j]["t0"], None)   # 之後向同唱的聲部借
        for nm, other in BORROW.items():
            if nm in per_tick and other in per_tick:
                for t, v in per_tick[nm].items():
                    if v is None:
                        per_tick[nm][t] = per_tick[other].get(t)
        for nm, ti in by_name.items():
            add = [(t, lyric_event(v)) for t, v in per_tick[nm].items() if v]
            total += len(add)
            ev = tracks[ti]
            eot = [x for x in ev if x[1][:2] == b"\xff\x2f"]
            rest = [x for x in ev if x[1][:2] != b"\xff\x2f"]
            # 歌詞事件排在同一 tick 的音符之前
            tracks[ti] = sorted(rest + add, key=lambda x: (x[0], 0 if x[1][:2] == b"\xff\x05" else 1)) + eot
        song["midi"] = base64.b64encode(smf_write(fmt, div, tracks)).decode()
        print(chorus, song["id"], {nm: sum(1 for v in per_tick[nm].values() if v) for nm in by_name})
    js = js[:m.start(1)] + json.dumps(songs, ensure_ascii=False) + js[m.end(1):]
    CATALOG.write_text(js, encoding="utf-8")
    print(f"ok: {total} 個音節")

if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
