#!/usr/bin/env python3
"""依 site/samples/ 現有的音色資料夾，重寫 site/catalog.js 裡的音色清單（HYMNAL_SAMPLES、HYMNAL_SAMPLES_VERSION、
HYMNAL_SAMPLES_SIZE、HYMNAL_INSTS），曲目不動。音色的檔案有變時，之後還要跑 node tools/sound_check/levels.mjs 重量響度。換或加音色（例如 epic_choir_to_samples.py）之後執行，不必重跑 build_site.py。

用法：python3 update_catalog_samples.py
"""
import hashlib, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_site import INSTS  # noqa: E402


def version(folder: Path):
    keys = sorted((p.stem for p in folder.glob("*.mp3") if p.stem.isdigit()), key=int)
    h = hashlib.sha256()
    for k in keys:
        h.update(f"{k}\0".encode())
        h.update((folder / f"{k}.mp3").read_bytes())
    return keys, h.hexdigest()[:12]


def size(folder: Path, keys) -> int:
    """一套音色的下載大小（位元組）；「離線使用」先告訴使用者要下載多少"""
    return sum((folder / f"{k}.mp3").stat().st_size for k in keys)


def level_table(js: str) -> dict:
    """catalog.js 裡每個音的響度（tools/sound_check/levels.mjs 量的；Python 不能解碼 mp3）"""
    m = re.search(r"^window\.HYMNAL_SAMPLES_LEVEL=(.*);$", js, flags=re.M)
    return (json.loads(m[1]) if m else None) or {}


def main():
    samples, versions, sizes = {}, {}, {}
    for d in sorted(p for p in (SITE / "samples").iterdir() if p.is_dir()):
        keys, v = version(d)
        if keys:
            samples[d.name], versions[d.name], sizes[d.name] = keys, v, size(d, keys)
    path = SITE / "catalog.js"
    js = path.read_text(encoding="utf-8")
    for name, val in [("HYMNAL_SAMPLES", samples), ("HYMNAL_SAMPLES_VERSION", versions), ("HYMNAL_SAMPLES_SIZE", sizes), ("HYMNAL_INSTS", INSTS)]:
        if f"\nwindow.{name}=" not in js:   # 舊的 catalog.js 還沒有這一行
            js = js.rstrip("\n") + f"\nwindow.{name}=null;\n"
        js, n = re.subn(rf"^window\.{name}=.*;$", lambda _m: f"window.{name}={json.dumps(val)};", js, flags=re.M)
        assert n == 1, name
    path.write_text(js, encoding="utf-8")
    from stamp_version import stamp
    stamp(SITE)
    print(f"ok: {len(samples)} 套音色")
    from check_site import stale_levels
    if stale_levels(samples, versions, level_table(js)):
        print("有音色換過：請接著跑 cd tools/sound_check && node levels.mjs（每個音的響度表）")


if __name__ == "__main__":
    main()
