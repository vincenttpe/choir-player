#!/usr/bin/env python3
"""從 Bible Study Generator 的和聲詩歌本複製播放引擎，套上獨立版需要的少數修改。

播放引擎（hymnal.js：取樣、ADSR、連奏、踏板、殘響、表情、五線譜、分部練唱）原封不動沿用；
這裡只改：樂器選單只留獨立版附的音色、殘響檔的路徑、App 名稱、版權說明、回饋說明。
每一處修改都必須剛好找到一次，找不到就停下來（上游改版時才知道要重新對）。

用法：python3 vendor_hymnal.py <bible-study-generator 資料夾> <site 資料夾>
"""
import shutil, sys
from pathlib import Path

APP = "合唱分部練唱"

PATCHES = [
    # 樂器選單：只列 window.HYMNAL_INSTS 裡的（獨立版附的音色）
    ("['musicbox','八音盒']];",
     "['musicbox','八音盒']].filter(x=>!window.HYMNAL_INSTS||window.HYMNAL_INSTS.includes(x[0]));"),
    ("INST_COMMON=['piano_lite','piano','choir','organ','strings'],",
     "INST_COMMON=['piano_lite','piano','choir','organ','strings','brass'].filter(k=>INSTS.some(x=>x[0]===k)),"),
    # 殘響檔與頁面放在一起（GitHub Pages 的網址不在網站根目錄）
    ("roomUrl=k=>'/static/hymnal/'+ROOMS[k].file+ASSET_V", "roomUrl=k=>(window.HYMNAL_BASE||'')+ROOMS[k].file+ASSET_V"),
    # 版權說明：曲目來源由 boot.js 的設定提供
    ("${CATALOG?'曲目、歌詞、MIDI 與歌譜連結取自原「天國之歌」App 的資料，僅供教會內部使用。':'內建詩歌皆為公共領域作品。'}",
     "${window.HYMNAL_CREDIT_SHORT||''}"),
    ("${CATALOG?'曲目、歌詞、MIDI 與歌譜取自原「天國之歌」App 的資料，版權屬原作者與出版者，僅供教會內部使用，請勿公開散布。':'內建的〈讚美三一頌〉與〈奇異恩典〉詞曲皆屬公共領域，和聲由本程式編寫。'}經文取自《和合本》。",
     "${window.HYMNAL_CREDIT||''}經文取自《和合本》。"),
    ('<div class="sub">給詩班與小組的電子歌本：看歌詞、看譜、分部練唱、排歌單。</div>',
     '<div class="sub">${window.HYMNAL_ABOUT||\'\'}</div>'),
    # 詮釋（2026-12-16）：獨立版的詮釋是另一份 MIDI，選單在畫面上方（boot.js），同時換表情參數；
    # 練唱設定裡詩歌本自己的「詮釋」選單拿掉，免得兩個選單各說各的
    ("""  <label class="qgrp" for="qinterp">詮釋<select id="qinterp">${INTERPS.map(x=>`<option value="${x.id}"${x.id===interpOf(st.interp).id?' selected':''}>${x.label}</option>`).join('')}</select></label>\n""",
     ""),
]
GLOBAL = [
    ("和聲詩歌本", APP),
    ("管理者（給你存取金鑰的人）", "維護者"),
    ("（金鑰已失效，請重新整理頁面、再輸入一次金鑰）", ""),
]


def main(bsg: Path, site: Path):
    src = bsg / "web/static/hymnal"
    js = (src / "js/hymnal.js").read_text(encoding="utf-8")
    for old, new in PATCHES:
        n = js.count(old)
        if n != 1:
            sys.exit(f"hymnal.js：找到 {n} 處（應為 1）：{old[:60]}")
        js = js.replace(old, new)
    for old, new in GLOBAL:
        js = js.replace(old, new)
    (site / "js").mkdir(parents=True, exist_ok=True)
    (site / "js/hymnal.js").write_text(js, encoding="utf-8")
    for f in ["js/sample-tune.js", "js/theme-early.js", "hymnal.css", "room-ir.mp3", "room-chapel.mp3",
              "fonts/NotoMusic-Regular.ttf"]:
        (site / f).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(src / f, site / f)
    css = (site / "hymnal.css").read_text(encoding="utf-8")
    if "/static/" in css:
        css = css.replace("/static/hymnal/", "")
        (site / "hymnal.css").write_text(css, encoding="utf-8")
    print("ok")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
