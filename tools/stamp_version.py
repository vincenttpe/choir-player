#!/usr/bin/env python3
"""把 site/index.html 裡程式檔網址的版本號（?v=）換成內容的雜湊。

boot.js 用自己網址上的 ?v= 載入其他程式檔、詮釋檔與殘響檔；版本號不變，更新後瀏覽器會繼續用快取裡的舊檔，
新舊檔混在一起（2026-12-23）。雜湊算的是 site/ 底下音色以外的所有檔案（音色在 catalog.js 有自己的版本），
所以內容沒變、版本號就不變。算之前先把每個檔案的雜湊寫進 sw.js（離線使用存檔時核對用）。check_site.py 會檢查版本號對不對；vendor_hymnal.py、build_site.py 與
update_catalog_samples.py 跑完會自己換。手改 site/ 的檔案之後要跑一次。

用法：python3 tools/stamp_version.py [site 資料夾]
"""
import hashlib, json, re, sys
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


OFFLINE = re.compile(r"(?<=\nconst FILES = ).*(?=;\n/\* FILES 結束)")
SKIP = {"index.html", "sw.js", "share.png"}   # 首頁另外處理；sw.js 不存自己；分享預覽圖只給社群網站抓


def offline_files(site: Path) -> str:
    """sw.js 的 FILES：離線時要用的檔案（音色以外）與內容雜湊"""
    files = {}
    for p in sorted(site.rglob("*"), key=lambda p: p.relative_to(site).as_posix()):
        rel = p.relative_to(site)
        if p.is_file() and rel.parts[0] != "samples" and rel.as_posix() not in SKIP and p.suffix != ".txt" and not any(x.startswith(".") for x in rel.parts):
            files[rel.as_posix()] = hashlib.sha256(p.read_bytes()).hexdigest()[:16]
    return json.dumps(files, ensure_ascii=False)


def stamped(site: Path) -> set:
    """index.html 現在寫的版本號（正常只有一種）"""
    return {v for _u, v in REF.findall((site / "index.html").read_text(encoding="utf-8"))}


def stamp(site: Path) -> str:
    sw = site / "sw.js"
    if sw.is_file():
        old = sw.read_text(encoding="utf-8")
        new, n = OFFLINE.subn(lambda _m: offline_files(site), old)
        assert n == 1, "sw.js 找不到 FILES"
        if new != old:
            sw.write_text(new, encoding="utf-8")
    page, v = site / "index.html", site_version(site)
    if page.is_file():
        old = page.read_text(encoding="utf-8")
        new = REF.sub(lambda m: f'{m[1]}?v={v}"', old)
        if new != old:
            page.write_text(new, encoding="utf-8")
    return v


if __name__ == "__main__":
    print("ok:", stamp(Path(sys.argv[1]) if len(sys.argv) > 1 else SITE))
