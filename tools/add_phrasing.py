#!/usr/bin/env python3
"""把樂句記號寫進曲目的 MIDI：三拍子的 hemiola、英文字的重音、各聲部的時間差（2026-12-24）。

只寫記號，不改任何音的力度與長度；要加多少、晚多少由播放引擎（hymnal/expression.js）決定，畫面上關掉「表情」就照譜。
- hemiola：指揮軌的 marker 事件 "hemiola"，放在兩小節一組的起點（詮釋檔 pieces.{曲}.hemiola 列小節號碼，第 1 小節起算）。
- 重音：lyric 事件第三欄加 '（重）或 `（輕）。資料在 data/word_stress.json。
- 時間差：人聲軌開頭的 text 事件 "lag=10"（毫秒，詮釋檔的 timing）。

可以重跑：先拿掉舊記號再寫。add_lyric_vowels.py 重跑之後要再跑這支。
用法：python3 add_phrasing.py m01 m17        寫進 site/catalog.js
      python3 add_phrasing.py --clear m01    拿掉
"""
import base64, json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from add_lyric_vowels import CATALOG, CHORUSES, head, lyric_event, smf_read, smf_write, track_name, vlq, vlq_read  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
MARK = {"1": "'", "0": "`"}
LAG = re.compile(rb"lag=\d+$")


def meta(typ, text):
    b = text.encode("utf-8")
    return bytes([0xFF, typ]) + vlq(len(b)) + b


def body(e):
    _, k = vlq_read(e, 2)
    return e[k:]


def strip(ev):
    """拿掉這支以前寫的記號"""
    out = []
    for t, e in ev:
        if e[:2] == b"\xff\x06" and body(e) == b"hemiola" or e[:2] == b"\xff\x01" and LAG.match(body(e)):
            continue
        if e[:2] == b"\xff\x05":
            f = body(e).decode("utf-8").split("|")
            if len(f) == 3:
                f[2] = re.sub("['`]", "", f[2])
                e = lyric_event("|".join(f))
        out.append((t, e))
    return out


def add_stress(ev, table, missing):
    """一個字的音節用第三欄的 '-' 接起來；回傳標了幾個音節"""
    word, n = [], 0
    for i, (_, e) in enumerate(ev):
        if e[:2] != b"\xff\x05":
            continue
        f = body(e).decode("utf-8").split("|")
        if len(f) != 3:
            continue
        word.append((i, f))
        if "-" in f[2]:
            continue
        key = "-".join(head(x[0]).lower() for _, x in word)
        st = table.get(key)
        if st is None:
            missing.add(key)
        else:
            for (j, g), s in zip(word, st):
                if s in MARK:
                    ev[j] = (ev[j][0], lyric_event("|".join([g[0], g[1], g[2] + MARK[s]])))
                    n += 1
        word = []
    return n


def meters(ev, div):
    out = [(t / div, e[3], 2 ** e[4]) for t, e in ev if e[:2] == b"\xff\x58"]
    return out or [(0.0, 4, 4)]


def bar_start(ms, no):
    """第 no 小節（1 起算）的起點與拍號"""
    b, i = 0.0, 0
    for k in range(no):
        while i + 1 < len(ms) and ms[i + 1][0] <= b + 1e-6:
            i += 1
        if k == no - 1:
            return b, ms[i][1]
        b += ms[i][1] * 4 / ms[i][2]


def insert(ev, tick, e):
    k = next((i for i, (t, x) in enumerate(ev) if t > tick or t == tick and x[0] < 0xF0 or x[:2] == b"\xff\x2f"), len(ev))
    ev.insert(k, (tick, e))


def annotate(song, piece, timing, table, clear=False):
    fmt, div, tracks = smf_read(base64.b64decode(song["midi"]))
    tracks = [strip(ev) for ev in tracks]
    n, missing, bars = 0, set(), [] if clear else piece.get("hemiola", [])
    if not clear:
        ms = meters(tracks[0], div)
        for no in bars:
            b, top = bar_start(ms, no)
            assert top == 3, f"{song['id']} 第 {no} 小節不是三拍子"
            insert(tracks[0], round(b * div), meta(6, "hemiola"))
        for ev in tracks:
            if not any(e[:2] == b"\xff\x05" for _, e in ev):
                continue
            lag = timing.get(track_name(ev).split(" ")[0], 0)
            if lag:
                insert(ev, 0, meta(1, f"lag={lag}"))
            n += add_stress(ev, table, missing)
    if missing:
        raise SystemExit(f"{song['id']}：data/word_stress.json 沒有 {sorted(missing)}")
    song["midi"] = base64.b64encode(smf_write(fmt, div, tracks)).decode("ascii")
    return n, len(bars)


def main(argv):
    clear = "--clear" in argv
    ids = [a for a in argv if not a.startswith("--")]
    interp = json.loads((ROOT / "interpretations/default.json").read_text(encoding="utf-8"))
    table = json.loads((ROOT / "data/word_stress.json").read_text(encoding="utf-8"))
    js = CATALOG.read_text(encoding="utf-8")
    m = re.search(r"^window\.HYMNAL_CATALOG=(.*);$", js, flags=re.M)
    songs = json.loads(m.group(1))
    by_id = {s["id"]: (s, c) for s, c in zip(songs, CHORUSES)}
    if not ids or set(ids) - set(by_id):
        raise SystemExit(__doc__)
    for i in ids:
        song, chorus = by_id[i]
        n, h = annotate(song, interp.get("pieces", {}).get(chorus, {}), interp.get("timing", {}), table, clear)
        print(f"{song['no']} {chorus}: 重音 {n} 個音節，hemiola {h} 處")
    CATALOG.write_text(js[:m.start(1)] + json.dumps(songs, ensure_ascii=False) + js[m.end(1):], encoding="utf-8")
    from stamp_version import stamp
    stamp(CATALOG.parent)


if __name__ == "__main__":
    main(sys.argv[1:])
