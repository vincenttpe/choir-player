#!/usr/bin/env python3
"""第 17 首〈哈利路亞〉31 小節第 4 拍到 34 小節：拿掉詮釋檔加上的 p（2026-12-16）。

詮釋檔 default.json 原本在 BWchorus 第 123～135.5 拍（31 小節第 4 拍起，「The kingdom of this world」
到 34 小節）放了一段 p。譜上這裡沒有力度記號，而且是同一個樂句，前後都是 f，
中間突然變 p 聽起來是一句唱到一半掉下去。詮釋檔已經拿掉這段；這個腳本把 site/catalog.js 裡
已經產生好的 MIDI 改成重跑 interpret.py 會得到的結果：這段的力度從 p（56）回到 auto（這裡四部都在唱，
或只有樂團，都是 f＝88），其他乘上去的起伏（旋律高低、句尾、重音、花腔）都是乘法，所以每個音乘上 88/56。

用法：python3 fix_hallelujah_kingdom.py
可以重跑：這段的力度已經是 f 的就不會再改。
"""
import base64, json, re, statistics, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from add_lyric_vowels import CATALOG, CHORUSES, smf_read, smf_write  # noqa: E402

SONG = "BWchorus"
START, END = 123, 135.5            # 拍（四分音符為 1）
P, F = 56, 88                      # default.json 的 levels：p、f


def window_ons(tracks, div):
    for ti, ev in enumerate(tracks):
        for ei, (t, e) in enumerate(ev):
            if e[0] < 0xF0 and e[0] & 0xF0 == 0x90 and e[2] > 0 and START * div <= t < END * div:
                yield ti, ei


def main():
    js = CATALOG.read_text(encoding="utf-8")
    m = re.search(r"^window\.HYMNAL_CATALOG=(.*);$", js, flags=re.M)
    songs = json.loads(m.group(1))
    no = CHORUSES.index(SONG) + 1
    song = songs[no - 1]
    assert song["no"] == f"{no:02d}", song["no"]
    fmt, div, tracks = smf_read(base64.b64decode(song["midi"]))
    ons = list(window_ons(tracks, div))
    med = statistics.median(tracks[ti][ei][1][2] for ti, ei in ons)
    if med > (P + F) / 2:
        print(f"{no:02d} {SONG}: 第 {START}～{END} 拍力度中位數 {med}，已經是 f，不改")
        return
    for ti, ei in ons:
        t, e = tracks[ti][ei]
        tracks[ti][ei] = (t, bytes([e[0], e[1], max(1, min(127, round(e[2] * F / P)))]))
    after = statistics.median(tracks[ti][ei][1][2] for ti, ei in ons)
    print(f"{no:02d} {SONG}: 第 {START}～{END} 拍 {len(ons)} 個音，力度中位數 {med} → {after}")
    song["midi"] = base64.b64encode(smf_write(fmt, div, tracks)).decode()
    js = js[:m.start(1)] + json.dumps(songs, ensure_ascii=False) + js[m.end(1):]
    CATALOG.write_text(js, encoding="utf-8")


if __name__ == "__main__":
    main()
