#!/usr/bin/env python3
"""產生內建的投影片範本 site/templates/ppt-template.pptx。

歌單的「輸出投影片」會讀這個檔：保留它的母片、版面配置與背景，把投影片換成歌詞。
播放器寫的字是深色（hymnal.js 的 PPT.ink 等），所以背景用淺米色，16:9。
和聲詩歌本的範本帶背景影片與圖片，授權不明，不放進這個公開網站；這裡的範本全部由本程式畫出來。

需要 python-pptx（只有重新產生範本時才用到）。
用法：python3 tools/make_ppt_template.py
"""
from datetime import datetime, timezone
from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.util import Emu

from stamp_version import stamp

OUT = Path(__file__).resolve().parent.parent / "site" / "templates" / "ppt-template.pptx"
W, H = 12192000, 6858000          # 16:9，和詩歌本範本、hymnal.js 的文字框位置相同
BG = RGBColor(0xF4, 0xEF, 0xE6)   # 淺米色：深色歌詞與白色光暈都看得清楚
FIXED_TIME = datetime(2026, 12, 16, tzinfo=timezone.utc)  # 每次產生的檔案一樣，git 才不會一直有差異


def scale_placeholders(prs, sx, sy):
    """python-pptx 預設範本是 4:3：把版面配置裡的預留位置按比例放到 16:9，自己編輯範本時位置才對。"""
    for layout in [prs.slide_master, *prs.slide_layouts]:
        for sh in layout.shapes:
            if sh.left is None:
                continue
            sh.left, sh.top = Emu(int(sh.left * sx)), Emu(int(sh.top * sy))
            sh.width, sh.height = Emu(int(sh.width * sx)), Emu(int(sh.height * sy))


def main():
    prs = Presentation()
    sx, sy = W / prs.slide_width, H / prs.slide_height
    prs.slide_width, prs.slide_height = Emu(W), Emu(H)
    scale_placeholders(prs, sx, sy)
    fill = prs.slide_master.background.fill
    fill.solid()
    fill.fore_color.rgb = BG
    cp = prs.core_properties
    cp.title = "合唱分部練唱：投影片範本"
    cp.author = cp.last_modified_by = "choir-player"
    cp.created = cp.modified = FIXED_TIME
    cp.revision = 1
    prs.slides.add_slide(prs.slide_layouts[6])  # 一張空白頁：輸出時會被換掉，自己用 PowerPoint 打開時看得到背景
    OUT.parent.mkdir(parents=True, exist_ok=True)
    prs.save(OUT)
    print(f"寫入 {OUT.relative_to(OUT.parent.parent.parent)}（{OUT.stat().st_size:,} 位元組）")
    stamp(OUT.parent.parent)


if __name__ == "__main__":
    main()
