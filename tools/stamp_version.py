#!/usr/bin/env python3
"""把 site/index.html 裡程式檔網址的版本號（?v=）換成內容的雜湊。

boot.js 用自己網址上的 ?v= 載入其他程式檔、詮釋檔與殘響檔；版本號不變，更新後瀏覽器會繼續用快取裡的舊檔，
新舊檔混在一起（2026-12-23）。雜湊算的是 site/ 底下音色以外的所有檔案（音色在 catalog.js 有自己的版本），
所以內容沒變、版本號就不變。check_site.py 會檢查版本號對不對；vendor_hymnal.py、build_site.py 與
update_catalog_samples.py 跑完會自己換。手改 site/ 的檔案之後要跑一次。

用法：python3 tools/stamp_version.py [site 資料夾]
"""
import hashlib, re, sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "site"
REF = re.compile(r'((?:src|href)="[^"?:]+\.(?:js|css))\?v=([^"]*)"')


def site_version(site: Path) -> str:
    h = hashlib.sha256()
    for p in sorted(site.rglob("*"), key=lambda p: p.relative_to(site).as_posix()):
        rel = p.relative_to(site)
        if not p.is_file() or rel.parts[0] == "samples" or str(rel) == "index.html" or any(x.startswith(".") for x in rel.parts):
            continue
        h.update(rel.as_posix().encode() + b"\0" + hashlib.sha256(p.read_bytes()).digest())
    return h.hexdigest()[:10]


def stamped(site: Path) -> set:
    """index.html 現在寫的版本號（正常只有一種）"""
    return {v for _u, v in REF.findall((site / "index.html").read_text(encoding="utf-8"))}


def stamp(site: Path) -> str:
    page, v = site / "index.html", site_version(site)
    if page.is_file():
        old = page.read_text(encoding="utf-8")
        new = REF.sub(lambda m: f'{m[1]}?v={v}"', old)
        if new != old:
            page.write_text(new, encoding="utf-8")
    return v


if __name__ == "__main__":
    print("ok:", stamp(Path(sys.argv[1]) if len(sys.argv) > 1 else SITE))
