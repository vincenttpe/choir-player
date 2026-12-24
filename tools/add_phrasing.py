#!/usr/bin/env python3
"""把樂句記號寫進曲目的 MIDI：三拍子的 hemiola、英文字的重音、各聲部的時間差（2026-12-24）。

只寫記號，不改任何音的力度與長度；要加多少、晚多少由播放引擎（hymnal/expression.js）決定，畫面上關掉「表情」就照譜。
- hemiola：指揮軌的 marker 事件 "hemiola"，放在兩小節一組的起點（詮釋檔 pieces.{曲}.hemiola 列小節號碼，第 1 小節起算）。
- 重音：lyric 事件第三欄加 '（重）或 `（輕）。資料在 data/word_stress.json。
- 時間差：人聲軌開頭的 text 事件 "lag=10"（毫秒，詮釋檔的 timing）。

可以重跑：先拿掉舊記號再寫。add_lyric_vowels.py 重跑之後要再跑這支。build_interpretations.py 產生其他詮釋時會自己呼叫 annotate()，
只改了 word_stress.json、timing 或 hemiola 時，直接跑這支就好，不必從樂譜重做。
用法：python3 add_phrasing.py             21 首都寫：預設詮釋（site/catalog.js）與其他詮釋（site/interp/*.json）
      python3 add_phrasing.py m01 m17     只寫這幾首
      python3 add_phrasing.py --clear     拿掉
"""
import base64, json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from add_lyric_vowels import CATALOG, CHORUSES, head, lyric_event, smf_read, smf_write, track_name, vlq, vlq_read  # noqa: E402
from interp_file import load_interp  # noqa: E402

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
    if len(out) > 1 and out[-1][0] > out[-2][0] and out[-1][0] == max((t for t, e in ev if e[:2] == b"\xff\x06"), default=-1):
        out[-1] = (out[-2][0], out[-1][1])      # insert() 為了放記號往後移的軌尾，移回來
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
    if ev[-1][0] < tick:                         # 指揮軌在最後一個速度記號就結束了
        ev[-1] = (tick, ev[-1][1])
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


def stress_table():
    return json.loads((ROOT / "data/word_stress.json").read_text(encoding="utf-8"))


def annotate_all(songs, interp, ids=None, clear=False):
    """songs：[{id, midi}]，和 CHORUSES 同順序；回傳每首的 (id, 曲名, 重音音節數, hemiola 處數)"""
    table, out = stress_table(), []
    for song, chorus in zip(songs, CHORUSES):
        if ids is None or song["id"] in ids:
            out.append((song["id"], chorus, *annotate(song, interp.get("pieces", {}).get(chorus, {}), interp.get("timing", {}), table, clear)))
    return out


def main(argv):
    clear = "--clear" in argv
    ids = [a for a in argv if a != "--clear"]
    js = CATALOG.read_text(encoding="utf-8")
    m = re.search(r"^window\.HYMNAL_CATALOG=(.*);$", js, flags=re.M)
    songs = json.loads(m.group(1))
    order = [s["id"] for s in songs]
    if set(ids) - set(order):
        raise SystemExit(__doc__)
    ids = ids or order
    for i, chorus, n, h in annotate_all(songs, load_interp(ROOT / "interpretations/default.json"), ids, clear):
        print(f"{i} {chorus}: 重音 {n} 個音節，hemiola {h} 處")
    CATALOG.write_text(js[:m.start(1)] + json.dumps(songs, ensure_ascii=False) + js[m.end(1):], encoding="utf-8")
    for path in sorted((CATALOG.parent / "interp").glob("*.json")):
        if path.stem == "index":
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        rows = [{"id": i, "midi": data["midi"][i]} for i in order]
        done = annotate_all(rows, load_interp(ROOT / "interpretations" / path.name), ids, clear)
        data["midi"] = {r["id"]: r["midi"] for r in rows}
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        print(f"{path.name}: 重音 {sum(d[2] for d in done)} 個音節，hemiola {sum(d[3] for d in done)} 處")
    from stamp_version import stamp
    stamp(CATALOG.parent)


if __name__ == "__main__":
    main(sys.argv[1:])
