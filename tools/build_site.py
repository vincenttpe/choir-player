#!/usr/bin/env python3
"""產生網站的資料檔：site/catalog.js（曲目、歌詞、經文、MIDI）與 site/samples/{樂器}/{音高}.mp3（音色）。

用法：python3 build_site.py <播放用 MIDI 資料夾> <取樣 mp3 資料夾>
取樣檔名是 {樂器}-{MIDI 音高}.mp3。每個音一個 mp3（一般靜態主機都能放），
js/boot.js 讀進來後在瀏覽器裡組成和聲詩歌本的打包格式（sample-tune.js 的 unpackSampleSet 拆開）：
"BSGS" + 標頭長度（uint32 LE）+ 標頭 JSON {keys, sizes} + 依序串接的 MP3。
"""
import base64, hashlib, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"

# 選單上的樂器（詩班、鋼琴、管風琴、弦樂、木管、銅管），以及它們背景載入的力度層、踏板、低音提琴
INSTS = ["choir", "oo", "piano", "piano_lite", "organ", "organ_soft", "strings", "violin", "viola", "cello",
         "flute", "oboe", "clarinet", "bassoon", "brass", "trumpet", "horn", "trombone", "tuba",
         "chip_lead", "chip_harm", "chip_mid", "chip_bass", "chip_duo"]  # chip_*：復古電玩，即時合成（js/chip.js），沒有取樣
SETS = ["piano", "piano_p", "piano_f", "piano2", "piano_p2", "piano_rel", "organ", "organ_ped", "organ_soft",
        "strings", "strings_f", "violin", "viola", "cello", "contrabass", "flute", "flute_f", "oboe",
        "clarinet", "clarinet_f", "bassoon", "brass", "brass_f", "trumpet", "horn", "horn_f", "trombone", "tuba"]
# 詩班分聲部的音色由 epic_choir_to_samples.py 直接寫進 site/samples/，這裡只照現有的檔案列進清單
CHOIR_SETS = [f"{v}_{s}{l}" for v, ls in [("choir", ["", "_f"]), ("oo", [""])] for s in "satb" for l in ls]


def pack(folder: Path, inst: str):
    keys = sorted((m.group(1) for p in folder.glob(f"{inst}-*.mp3")
                   if (m := re.fullmatch(rf"{re.escape(inst)}-(\d+)", p.stem))), key=int)
    blobs = [(folder / f"{inst}-{k}.mp3").read_bytes() for k in keys]
    h = hashlib.sha256()
    for k, b in zip(keys, blobs):
        h.update(f"{k}\0".encode())
        h.update(b)
    out = SITE / "samples" / inst
    out.mkdir(parents=True, exist_ok=True)
    for k, b in zip(keys, blobs):
        (out / f"{k}.mp3").write_bytes(b)
    return keys, h.hexdigest()[:12]


def main(midi_dir: Path, sample_dir: Path):
    data = json.loads((ROOT / "data/messiah.json").read_text())
    songs = []
    for i, c in enumerate(data["choruses"], 1):
        songs.append({
            "id": f"m{i:02d}", "no": f"{i:02d}",
            # 歌單只顯示英文歌名；中文歌名放在播放器不會顯示的 zh 欄，仍可用中文搜尋
            "title": {"eng": c["title"]["eng"], "zh": c["title"]["cht"]},
            "words": "韓德爾《彌賽亞》；詞：Jennens（取自欽定本聖經）",
            "key": c["key"], "meter": c["meter"],
            "scripture": {"ref": c["cuv"]["ref"] + "（和合本）", "text": c["cuv"]["text"]},
            "lyrics": {"eng": c["eng"]},
            "videos": [], "sheets": [],
            "midi": base64.b64encode((midi_dir / f"{c['file']}.mid").read_bytes()).decode("ascii"),
        })
    samples, versions = {}, {}
    for s in SETS:
        samples[s], versions[s] = pack(sample_dir, s)
        assert samples[s], s
    from update_catalog_samples import size, version
    for s in CHOIR_SETS:
        samples[s], versions[s] = version(SITE / "samples" / s)
        assert samples[s], f"{s}：先執行 epic_choir_to_samples.py"
    from update_catalog_samples import level_table
    old = SITE / "catalog.js"   # 每個音的響度：留著，換過的音色再跑 tools/sound_check/levels.mjs 重量
    levels = level_table(old.read_text(encoding="utf-8")) if old.is_file() else {}
    js = ("/* 由 tools/build_site.py 產生，請勿手改 */\n"
          f"window.HYMNAL_CATALOG={json.dumps(songs, ensure_ascii=False)};\n"
          f"window.HYMNAL_SAMPLES={json.dumps(samples)};\n"
          f"window.HYMNAL_SAMPLES_VERSION={json.dumps(versions)};\n"
          f"window.HYMNAL_SAMPLES_SIZE={json.dumps({s: size(SITE / 'samples' / s, k) for s, k in samples.items()})};\n"
          f"window.HYMNAL_INSTS={json.dumps(INSTS)};\n"
          f"window.HYMNAL_SAMPLES_LEVEL={json.dumps(levels, separators=(',', ':'))};\n")
    (SITE / "catalog.js").write_text(js, encoding="utf-8")
    from stamp_version import stamp
    stamp(SITE)
    print(f"ok: {len(songs)} 首、{len(samples)} 套音色，catalog.js {len(js)//1024} KB")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
