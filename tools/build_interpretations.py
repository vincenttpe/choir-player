#!/usr/bin/env python3
"""產生預設以外的詮釋：site/interp/{id}.json 與詮釋清單 site/interp/index.json（2026-12-16）。

預設詮釋（interpretations/default.json）的 MIDI 直接放在 site/catalog.js，網站一打開就用它。其他詮釋
（練唱版、巴洛克版……）各寫成一個 JSON：{"id", "name", "description", "midi": {"m01": base64, ...}}，
使用者在播放器上方選了才下載（js/boot.js），換掉 catalog 裡每首的 MIDI。

每份詮釋走和預設一樣的流程：interpret.py 加上詮釋 → 換進一份暫存的 catalog.js → add_lyric_vowels.py 寫母音 →
fix_messiah_parts.py 修伴奏低音軌 → add_phrasing.py 寫 hemiola、字的重音與聲部時間差，所以換詮釋只改力度、速度、長度，
不會少了母音、低音的修正或樂句記號。

用法：python3 build_interpretations.py <譜 MIDI 資料夾> <Messiah 資料夾> <cmudict.dict>
"""
import base64, json, os, re, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOOLS = ROOT / "tools"
OUT = ROOT / "site" / "interp"
CAT_RE = re.compile(r"^window\.HYMNAL_CATALOG=(.*);$", re.M)


def songs_of(js):
    return json.loads(CAT_RE.search(js).group(1))


def main(score_dir: Path, messiah: Path, cmu: Path):
    sys.path.insert(0, str(TOOLS))
    from add_phrasing import annotate_all
    from interp_file import load_interp
    files = [c["file"] for c in json.loads((ROOT / "data/messiah.json").read_text(encoding="utf-8"))["choruses"]]
    base_js = (ROOT / "site/catalog.js").read_text(encoding="utf-8")
    OUT.mkdir(parents=True, exist_ok=True)
    index = []
    for path in sorted((ROOT / "interpretations").glob("*.json")):
        interp = load_interp(path)
        iid = path.stem
        assert interp.get("id", iid) == iid, f"{path.name} 的 id 應是 {iid}"
        index.append({"id": iid, "name": interp["name"], "description": interp.get("description", "")})
        if iid == "default":
            continue
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            subprocess.run([sys.executable, TOOLS / "interpret.py", path, score_dir, tmp / "perf"], check=True,
                           stdout=subprocess.DEVNULL)
            songs = songs_of(base_js)
            for s, f in zip(songs, files):
                s["midi"] = base64.b64encode((tmp / "perf" / f"{f}.mid").read_bytes()).decode("ascii")
            m = CAT_RE.search(base_js)
            cat = tmp / "catalog.js"
            cat.write_text(base_js[:m.start(1)] + json.dumps(songs, ensure_ascii=False) + base_js[m.end(1):], encoding="utf-8")
            env = {**os.environ, "CHOIR_CATALOG": str(cat)}
            for cmd in ([TOOLS / "add_lyric_vowels.py", messiah, cmu], [TOOLS / "fix_messiah_parts.py", messiah]):
                subprocess.run([sys.executable, *cmd], check=True, env=env, stdout=subprocess.DEVNULL)
            done = songs_of(cat.read_text(encoding="utf-8"))
            annotate_all(done, interp)
        data = {"id": iid, "name": interp["name"], "description": interp.get("description", ""),
                "midi": {s["id"]: s["midi"] for s in done}}
        (OUT / f"{iid}.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        print("ok", iid, sum(len(v) for v in data["midi"].values()) // 1024, "KB")
    # 預設排第一，其他依詮釋檔裡的 order（沒有就照檔名）
    order = {i["id"]: load_interp(ROOT / "interpretations" / f"{i['id']}.json").get("order", 99) for i in index}
    index.sort(key=lambda i: (i["id"] != "default", order[i["id"]], i["id"]))
    (OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    from stamp_version import stamp
    stamp(OUT.parent)


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]))
