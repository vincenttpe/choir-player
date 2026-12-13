#!/usr/bin/env python3
"""把 Mutopia《彌賽亞》（Nicolas Sceaux 依 Chrysander 版打譜，CC BY 4.0）的合唱曲轉成分軌 MIDI。

每首一個 MIDI：Soprano / Alto / Tenor / Bass 各一軌，另加 Violino I 與 Bassi 兩軌當伴奏。
用法：python3 ly_to_midi.py <Messiah-lys 資料夾> <輸出資料夾>
需要 lilypond 與 convert-ly（2.24）。
"""
import re, shutil, subprocess, sys
from pathlib import Path

CHORUSES = ["ADchorus", "AGchorus", "AJchorus", "AMchorus", "ASchorus", "AWchorus", "BAchorus",
            "BCchorus", "BDchorus", "BEchorus", "BGchorus", "BLchorus", "BNchorus", "BPchorus",
            "BRchorus", "BTchorus", "BWchorus", "CBchorus", "CGchorus", "CIchorus", "CJchorus"]

# (軌名, 譜檔, 歌詞檔)：歌詞也寫進 MIDI（每個音節一個 lyric 事件），interpret.py 用它分辨花腔與一字一音
VOICES = [("Soprano", ["vcanto"], "lyrics1"), ("Soprano 1", ["vcanto1"], "lyrics11"),
          ("Soprano 2", ["vcanto2"], "lyrics12"), ("Alto", ["valto"], "lyrics2"),
          ("Tenor", ["vtenore"], "lyrics3"), ("Bass", ["vbasso"], "lyrics4")]
# LilyPond 寫出的軌道順序不一定照五線譜順序，所以每個聲部先用一個獨有的音色編號當記號，
# name_tracks 依編號認軌名，再把聲部的音色改回鋼琴（0）。
TAG = {"Soprano": "choir aahs", "Soprano 1": "voice oohs", "Soprano 2": "synth voice",
       "Alto": "lead 6 (voice)", "Tenor": "pad 4 (choir)", "Bass": "pad 1 (new age)",
       "Violino I": "violin", "Bassi": "cello"}
TAG_PROGRAM = {"choir aahs": 52, "voice oohs": 53, "synth voice": 54, "lead 6 (voice)": 85,
               "pad 4 (choir)": 91, "pad 1 (new age)": 88, "violin": 40, "cello": 42}
VOICE_PROGRAM = 0
ACCOMP = [("Violino I", "violino1", "violin"), ("Bassi", "bassi", "cello")]

PRELUDE = r'''\version "2.24.0"
\include "italiano.ly"
midiTempo = #(define-music-function (n) (number?)
  #{ \set Score.tempoWholesPerMinute = #(ly:make-moment (/ n 4)) #})
startHaraKiri = {}
stopHaraKiri = {}
allowPageTurn = {}
fermataMarkup = \fermata
overrideBeamSettings = #(define-music-function (a b c d) (scheme? scheme? scheme? scheme?) #{ #})
% 力度記號編碼成固定的力度值（velocity = 127 × 下表），interpret.py 再依詮釋檔換成真正的力度
#(define (dyn-code s)
   (assoc-get s '(("ppp" . 0.10) ("pp" . 0.20) ("p" . 0.30) ("mp" . 0.40) ("mf" . 0.50)
                  ("f" . 0.60) ("ff" . 0.70) ("fff" . 0.80) ("sf" . 0.65) ("sfz" . 0.65) ("fp" . 0.62))
              0.55))
'''
DYN_CODES = {13: "ppp", 25: "pp", 38: "p", 51: "mp", 64: "mf", 76: "f", 89: "ff", 102: "fff"}

# 譜上沒寫數字或數字不合理的段落：依序對應 global.ily 裡每個 \tempo 的四分音符速度。
# 原檔只有 Allegro/Grave 等文字、沒有數字（BD、BE、BG、CG 結尾的 Adagio，CB、CI 的各段），
# CB 的 Grave 寫 120、CI 的 Largo 寫 100，都是以八分音符算的，這裡改成四分音符。
TEMPI = {
    "ADchorus": [144, 80],
    "BDchorus": [176, 72],
    "BEchorus": [108, 56],
    "BGchorus": [108, 60],
    "CBchorus": [54, 126, 54, 126],
    "CGchorus": [56],
    "CIchorus": [56, 88, 56, 88, 80, 56],
}
# 一開頭沒有 \tempo 文字的：放在最前面（AJ 原本寫在倚音之後，MIDI 會先出一個預設 60 的速度）
START = {"AJchorus": 96, "CGchorus": 100}
TEMPO_RE = re.compile(r'\\tempo\s*("[^"]*"|\\markup\s*\\column\s*\{[^}]*\})')

def fix_tempi(name, text):
    if name not in TEMPI and name not in START:
        return text
    text = re.sub(r'\\midiTempo\s*#\d+', '', text)
    if name in TEMPI:
        bpms = iter(TEMPI[name])
        text, n = TEMPO_RE.subn(lambda m: m.group(0) + f" \\midiTempo #{next(bpms)}", text)
        assert n == len(TEMPI[name]), (name, n)
    if name in START:
        text = f"\\midiTempo #{START[name]}\n" + text
    return text

def staff(name, inst, files, lyrics=None):
    body = " ".join(f'\\include "{f}.ily"' for f in files)
    vid = files[0]
    ly = (f'  \\new Staff \\with {{ instrumentName = "{name}" midiInstrument = "{inst}" }}\n'
          f'    << \\global \\new Voice = "{vid}" {{ {body} }} >>\n')
    if lyrics:
        ly += f'  \\new Lyrics \\lyricsto "{vid}" {{ \\include "{lyrics}.ily" }}\n'
    return ly

def build(src: Path, out: Path, work: Path, name: str):
    d = src / "Haendel/Oratorio/Messiah" / name
    w = work / name
    shutil.rmtree(w, ignore_errors=True)
    w.mkdir(parents=True)
    for f in d.glob("*.ily"):
        shutil.copy(f, w / f.name)
    files = [w / f"{x}.ily" for x in ["global", "vcanto", "vcanto1", "vcanto2", "valto", "vtenore",
                                      "vbasso", "violino1", "bassi", "lyrics1", "lyrics11", "lyrics12",
                                      "lyrics2", "lyrics3", "lyrics4"] if (w / f"{x}.ily").exists()]
    subprocess.run(["convert-ly", "-e", "--from=2.11.39", *map(str, files)],
                   check=True, capture_output=True)
    g = w / "global.ily"
    g.write_text(fix_tempi(name, g.read_text()))
    staves, labels = "", []
    for label, fs, lyr in VOICES:
        if (w / f"{fs[0]}.ily").exists():
            staves += staff(label, TAG[label], fs, lyr if (w / f"{lyr}.ily").exists() else None)
            labels.append(label)
    for label, f, inst in ACCOMP:
        if (w / f"{f}.ily").exists():
            staves += staff(label, TAG[label], [f])
            labels.append(label)
    ly = PRELUDE + 'global = { \\include "global.ily" }\n\\score {\n <<\n' + staves + ' >>\n \\midi {\n  \\context { \\Score dynamicAbsoluteVolumeFunction = #dyn-code }\n  \\context { \\Staff midiMinimumVolume = #0 midiMaximumVolume = #1 }\n }\n}\n'
    (w / "main.ly").write_text(ly)
    r = subprocess.run(["lilypond", "-s", "-o", "main", "main.ly"], cwd=w, capture_output=True, text=True)
    mid = w / "main.midi"
    if r.returncode or not mid.exists():
        print(f"FAIL {name}\n{r.stderr[-3000:]}")
        return False
    name_tracks(mid, out / f"{name}.mid", labels)
    warn = [l for l in r.stderr.splitlines() if "warning" in l]
    print(f"ok {name} ({len(warn)} warnings)")
    return True

def name_tracks(src: Path, dst: Path, labels):
    """LilyPond 的 MIDI 沒有軌名，歌詞也各自放在另一軌，而且軌道順序不固定。
    依每軌的音色記號補上軌名（播放器靠軌名認出 S/A/T/B）；每條歌詞軌則併回
    音節全部落在它音符起點上的那個聲部。"""
    import mido
    mf = mido.MidiFile(src)
    def absolute(t):
        tick, out = 0, []
        for m in t:
            tick += m.time
            out.append((tick, m))
        return out
    note_tracks = [t for t in mf.tracks if any(m.type == "note_on" for m in t)]
    lyric_tracks = [t for t in mf.tracks if any(m.type == "lyrics" for m in t)
                    and not any(m.type == "note_on" for m in t)]
    by_program = {TAG_PROGRAM[TAG[l]]: l for l in labels}
    label_of = {}
    for t in note_tracks:
        progs = {m.program for m in t if m.type == "program_change"}
        assert len(progs) == 1 and next(iter(progs)) in by_program, (src, progs)
        label_of[id(t)] = by_program[next(iter(progs))]
    assert sorted(label_of.values()) == sorted(labels), (src, label_of.values(), labels)
    voice_labels = {v[0] for v in VOICES}
    onsets = {id(t): {k for k, m in absolute(t) if m.type == "note_on" and m.velocity > 0}
              for t in note_tracks if label_of[id(t)] in voice_labels}
    lyrics_for = {}
    for lt in lyric_tracks:
        ticks = [k for k, m in absolute(lt) if m.type == "lyrics"]
        score = {tid: sum(k in on for k in ticks) / len(ticks) for tid, on in onsets.items()}
        best = max(score, key=score.get)
        assert score[best] == 1.0 and best not in lyrics_for, (src, label_of[best], score[best])
        lyrics_for[best] = lt
    out = mido.MidiFile(ticks_per_beat=mf.ticks_per_beat)
    for t in mf.tracks:
        if any(t is lt for lt in lyric_tracks):
            continue
        ev = [(k, m) for k, m in absolute(t) if m.type not in ("end_of_track", "track_name")]
        nt = mido.MidiTrack()
        label = label_of.get(id(t))
        if label:
            nt.append(mido.MetaMessage("track_name", name=label, time=0))
            if label in voice_labels:
                ev = [(k, m.copy(program=VOICE_PROGRAM) if m.type == "program_change" else m) for k, m in ev]
            if id(t) in lyrics_for:
                ev += [(k, m) for k, m in absolute(lyrics_for[id(t)]) if m.type == "lyrics"]
                ev.sort(key=lambda e: (e[0], 0 if e[1].type == "lyrics" else 1))
        last = 0
        for k, m in ev:
            nt.append(m.copy(time=k - last))
            last = k
        nt.append(mido.MetaMessage("end_of_track", time=0))
        out.tracks.append(nt)
    # 軌道依五線譜順序排好（第一軌是速度、拍號）
    order = {l: i for i, l in enumerate(labels)}
    head = [t for t in out.tracks if not any(m.type == "track_name" for m in t)]
    named = sorted([t for t in out.tracks if any(m.type == "track_name" for m in t)],
                   key=lambda t: order[next(m.name for m in t if m.type == "track_name")])
    out.tracks[:] = head + named
    out.save(dst)

if __name__ == "__main__":
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    only = sys.argv[3:] or CHORUSES
    ok = [build(src, out, out.parent / "ly", n) for n in only]
    sys.exit(0 if all(ok) else 1)
