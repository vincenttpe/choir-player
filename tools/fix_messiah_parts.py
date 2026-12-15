#!/usr/bin/env python3
"""修正 site/catalog.js 裡彌賽亞伴奏低音軌（Bassi）和第 3 首開頭的錯（2026-12-15）。

1. 低音軌混進小提琴、中提琴的段落：原譜低音聲部有些地方改用高音譜號或中音譜號（bassetto），
   這時大提琴、低音提琴休息，由小提琴、中提琴拉。ly_to_midi.py 把這些高音段也放進 Bassi 軌，
   低音樂器就在它的音域外拉，而且約一半和第一小提琴重複。這裡讀 Mutopia 的 bassi.ily，算出每個音的拍點與當時的譜號，
   把 Bassi 軌裡落在高音／中音譜號段落的音（拍點與音高都要對上）移出 Bassi 軌：
   第一小提琴同一時間已經有同音的就刪掉，沒有的搬到 Violino I 軌，和聲不會少。
2. 第 3 首〈O thou that tellest〉：Mutopia 檔開頭是前一首女低音獨唱的最後一個字（隱藏的倚音加一個八分音）。
   女低音軌的這兩個 D 刪掉；低音軌只刪隱藏的倚音，下拍那個 D 是女高音進來時的和聲低音，保留。

用法：python3 fix_messiah_parts.py <Messiah-lys/Haendel/Oratorio/Messiah 資料夾（含各曲 bassi.ily）>
可以重跑：已刪過的音找不到就不會再刪。
"""
import base64, json, re, sys
from fractions import Fraction as F
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from add_lyric_vowels import CATALOG, CHORUSES, STEP, smf_read, smf_write, track_name  # noqa: E402

HIGH_CLEFS = {"treble", "alto"}
TOK = re.compile(r"""<<|>>|VSEP|\\[a-zA-Z]+|\\breve|\{|\}|\||~|\(|\)|\[|\]|
  <[^<>]+>(?:\\breve|\d+)?\.*(?:\*\d+(?:/\d+)?)?|
  (?:do|re|mi|fa|sol|la|si|r|R|s)(?:dd|bb|d|b)?[',]*[!?]?(?:\\breve|\d+)?\.*(?:\*\d+(?:/\d+)?)?|"[^"]*"|\S""", re.X)
NOTE = re.compile(r"(do|re|mi|fa|sol|la|si|r|R|s)(dd|bb|d|b)?([',]*)[!?]?(\\breve|\d+)?(\.*)(?:\*(\d+)(?:/(\d+))?)?$")
DUR = re.compile(r"(\\breve|\d+)?(\.*)(?:\*(\d+)(?:/(\d+))?)?$")

def pitch(name, acc, octv):
    return 48 + STEP[name] + {"d": 1, "dd": 2, "b": -1, "bb": -2, None: 0}[acc] + 12 * octv.count("'") - 12 * octv.count(",")

class Walker:
    """依拍點（四分音符為 1）走 LilyPond 音樂：記下每個音的拍點、音高，和譜號改變的拍點。"""
    def __init__(self, text):
        text = re.sub(r"%\{.*?%\}", " ", text, flags=re.S)
        text = re.sub(r"%.*", "", text).replace("\\\\", " VSEP ")
        self.toks = [m.group(0) for m in TOK.finditer(text)]
        self.notes, self.clefs, self.last = [], [(F(0), "bass")], F(1)

    def dur(self, den, dots, mul, mdiv):
        if den:
            d = F(8) if den == "\\breve" else F(4, int(den)); x = d
            for _ in dots:
                x /= 2; d += x
            self.last = d
        return self.last * (int(mul) if mul else 1) / (int(mdiv) if mdiv else 1)

    def seq(self, i, t, stop):
        """讀到 stop 裡的記號為止；回傳 (位置, 結束拍點)。"""
        grace = tie = False; lastp = None
        while i < len(self.toks) and self.toks[i] not in stop:
            tk = self.toks[i]; i += 1
            if tk == "{":
                i, t = self.seq(i, t, {"}"}); i += 1; continue
            if tk == "<<":
                i, t = self.par(i, t); continue
            if tk == "\\clef":
                self.clefs.append((t, self.toks[i].strip('"'))); i += 1; continue
            if tk == "\\grace":
                grace = True; continue
            if tk == "~":
                tie = True; continue
            if tk.startswith("<") and tk != "<<":
                body, _, d = tk[1:].partition(">")
                d = self.dur(*DUR.match(d).groups())
                for x in body.split():
                    m = NOTE.match(x)
                    self.notes.append(dict(t=t, p=pitch(*m.groups()[:3]), grace=False))
                t += d; tie = False; continue
            m = NOTE.match(tk)
            if not m:
                continue
            name, acc, octv, den, dots, mul, mdiv = m.groups()
            d = self.dur(den, dots, mul, mdiv)
            if name in ("r", "R", "s"):
                t += d; tie = False; lastp = None; continue
            p = pitch(name, acc, octv)
            if grace:
                self.notes.append(dict(t=t, p=p, grace=True)); grace = False; continue
            if not (tie and lastp == p):
                self.notes.append(dict(t=t, p=p, grace=False))
            tie = False; lastp = p; t += d
        return i, t

    def par(self, i, t):
        end = t
        while self.toks[i] != ">>":
            if self.toks[i] == "VSEP":
                i += 1; continue
            i, e = self.seq(i, t, {"VSEP", ">>"}); end = max(end, e)
        return i + 1, end

    def run(self):
        self.seq(0, F(0), set())
        self.clefs.sort(key=lambda c: c[0])
        for n in self.notes:
            n["clef"] = [c for tc, c in self.clefs if tc <= n["t"]][-1]
        return self.notes

def note_spans(ev):
    """回傳每個音 (開始事件序號, 結束事件序號, 開始 tick, 音高)。"""
    on, out = {}, []
    for k, (t, e) in enumerate(ev):
        if e[0] < 0xF0 and (e[0] & 0xF0) in (0x80, 0x90):
            key = (e[0] & 15, e[1])
            if e[0] & 0xF0 == 0x90 and e[2] > 0:
                on.setdefault(key, []).append((k, t))
            elif on.get(key):
                k0, t0 = on[key].pop(0); out.append((k0, k, t0, e[1]))
    return sorted(out, key=lambda s: s[2])

def drop(ev, spans):
    kill = {k for s in spans for k in s[:2]}
    return [x for k, x in enumerate(ev) if k not in kill]

def move(ev, spans, dst):
    """把 spans 的音從 ev 搬到 dst 軌（改用 dst 的聲道）；dst 同音高同時響著的就只刪不搬。"""
    chan = next(e[0] & 15 for _, e in dst if e[0] < 0xF0 and e[0] & 0xF0 == 0x90)
    have = [(s[2], dst[s[1]][0], s[3]) for s in note_spans(dst)]
    add, moved = [], 0
    for k0, k1, t0, p in spans:
        t1 = ev[k1][0]
        if any(q == p and a < t1 and t0 < b for a, b, q in have):
            continue
        add += [(t0, bytes([0x90 | chan, p, ev[k0][1][2]])), (t1, bytes([0x80 | chan, p, 0]))]
        have.append((t0, t1, p)); moved += 1
    end = [x for x in dst if x[1][:2] == b"\xff\x2f"]
    body = [x for x in dst if x[1][:2] != b"\xff\x2f"] + add
    body.sort(key=lambda x: (x[0], 0 if x[1][0] < 0xF0 and (x[1][0] & 0xF0 == 0x80 or (x[1][0] & 0xF0 == 0x90 and x[1][2] == 0)) else 1))
    last = max(x[0] for x in body)
    return body + [(max(last, e[0]), e[1]) for e in end], moved

def main(src: Path):
    js = CATALOG.read_text(encoding="utf-8")
    m = re.search(r"^window\.HYMNAL_CATALOG=(.*);$", js, flags=re.M)
    songs = json.loads(m.group(1))
    for no, chorus in enumerate(CHORUSES, 1):
        song = songs[no - 1]
        assert song["no"] == f"{no:02d}", song["no"]
        fmt, div, tracks = smf_read(base64.b64decode(song["midi"]))
        names = [track_name(ev) for ev in tracks]
        bi = names.index("Bassi"); ev = tracks[bi]
        spans = note_spans(ev)
        parsed = Walker((src / chorus / "bassi.ily").read_text(encoding="utf-8")).run()
        real = [n for n in parsed if not n["grace"]]
        # 樂譜第一個音對到 MIDI：MIDI 開頭若有倚音，整首往後挪了一點
        first_mid = [s for s in spans if s[3] == real[0]["p"]]
        off = min(s[2] for s in first_mid) - int(real[0]["t"] * div) if parsed[0]["grace"] else 0
        if parsed[0]["grace"] and len(first_mid) > 1 and first_mid[0][2] == 0:
            off = first_mid[1][2] - int(real[0]["t"] * div)
        want = {(int(n["t"] * div) + off, n["p"]) for n in real if n["clef"] in HIGH_CLEFS}
        allp = {(int(n["t"] * div) + off, n["p"]) for n in real}
        hit = [s for s in spans if (s[2], s[3]) in allp]
        bad = [s for s in spans if (s[2], s[3]) in want]
        gone = []
        if no == 3:  # 第 3 首開頭：倚音（tick 0）
            gone = [s for s in spans if s[2] == 0]
        vi = names.index("Violino I")
        tracks[vi], moved = move(ev, bad, tracks[vi])
        tracks[bi] = drop(ev, bad + gone)
        msg = f"{no:02d} {chorus}: Bassi 音 {len(spans)}，對上 {len(hit)}，高音譜號段 {len(bad)}（搬到 Violino I {moved}）"
        if no == 3:
            ai = names.index("Alto"); a = note_spans(tracks[ai])
            lead = [s for s in a if s[2] < off + div // 2 and s[3] == 62] if a and a[0][2] == 0 else []
            tracks[ai] = drop(tracks[ai], lead)
            msg += f"，刪倚音 {len(gone)}；女低音開頭刪 {len(lead)}"
        print(msg)
        song["midi"] = base64.b64encode(smf_write(fmt, div, tracks)).decode()
    js = js[:m.start(1)] + json.dumps(songs, ensure_ascii=False) + js[m.end(1):]
    CATALOG.write_text(js, encoding="utf-8")

if __name__ == "__main__":
    main(Path(sys.argv[1]))
