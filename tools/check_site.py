#!/usr/bin/env python3
"""發布前檢查 site/：GitHub Pages 部署前先跑，任何一項不對就不部署。

1. catalog.js 的資料（曲目、音色清單、版本、大小、每個音的響度、可選音色）都讀得出來。
2. 每首曲子的 MIDI 都能解析、有音符，詩班聲部都在。
3. 音色清單的每個檔案都在 site/samples/，版本雜湊和檔案內容一致（換了 mp3 卻沒跑 update_catalog_samples.py 會被抓到）；
   samples/ 裡也沒有清單外的音色。每個音的響度表也是這一版錄音量的（tools/sound_check/levels.mjs）。
4. 可選音色都有對應的取樣（詩班依聲部、母音另有資料夾；_lite 用同一套取樣）。
5. site/js/*.js 語法正確（node --check）。
6. 投影片範本 site/templates/ppt-template.pptx 是 PowerPoint 能開的檔案（有簡報、母片與版面配置，16:9）。
7. site/fonts/ 的每個字型旁邊都有授權全文（OFL.txt 等），授權要求和字型一起散布。
8. 詮釋清單 site/interp/index.json 和 interpretations/*.json 一致，每套詮釋都有每首曲子的 MIDI，而且讀得出來。
9. 開啟本機樂譜檔的轉換（site/js/local-score.js）通過 tools/test_local_score.mjs。
10. 開本機 MIDI 檔時照 GM 樂器、第 10 聲道打擊樂播放（hymnal.js）通過 tools/test_midi_gm.mjs。
11. index.html 裡程式檔的版本號（?v=）和 site/ 的內容一致，更新後瀏覽器才不會繼續用快取裡的舊程式；
    sw.js 的離線檔案清單和 site/ 的內容一致。
12. 離線使用（site/sw.js、site/js/offline.js）通過 tools/test_offline.mjs。
13. 每套詮釋的樂句記號（hemiola、字的重音、聲部時間差）和 interpretations/、data/word_stress.json 一致（add_phrasing.py）。

只用 Python 標準函式庫與 node；不需要 mido。
用法：python3 tools/check_site.py
"""
import base64, json, re, shutil, subprocess, sys, zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from add_lyric_vowels import CATALOG, smf_read, track_name  # noqa: E402
from stamp_version import OFFLINE, offline_files, site_version, stamped  # noqa: E402
from update_catalog_samples import SITE, size, version  # noqa: E402

VOICES = {"Soprano", "Soprano 1", "Soprano 2", "Alto", "Tenor", "Bass"}
errors = []


def fail(msg):
    errors.append(msg)
    print("✗", msg)


def catalog():
    js = CATALOG.read_text(encoding="utf-8")
    out = {}
    for name in ("HYMNAL_CATALOG", "HYMNAL_SAMPLES", "HYMNAL_SAMPLES_VERSION", "HYMNAL_SAMPLES_SIZE", "HYMNAL_INSTS", "HYMNAL_SAMPLES_LEVEL"):
        m = re.search(rf"^window\.{name}=(.*);$", js, flags=re.M)
        if not m:
            fail(f"catalog.js 缺少 {name}")
            continue
        out[name] = json.loads(m.group(1))
    return out


def check_songs(songs):
    for s in songs:
        no = s.get("no", "?")
        try:
            _, _, tracks = smf_read(base64.b64decode(s["midi"]))
        except Exception as e:  # noqa: BLE001
            fail(f"第 {no} 首 MIDI 讀不出來：{e}")
            continue
        names = [track_name(ev) for ev in tracks]
        notes = sum(1 for ev in tracks for _, e in ev if e[0] < 0xF0 and e[0] & 0xF0 == 0x90 and e[2] > 0)
        if not notes:
            fail(f"第 {no} 首沒有音符")
        if not VOICES & set(names):
            fail(f"第 {no} 首沒有詩班聲部（軌名：{names}）")
    print(f"✓ {len(songs)} 首曲子的 MIDI")


def check_samples(samples, versions, sizes):
    root = SITE / "samples"
    on_disk = {p.name for p in root.iterdir() if p.is_dir()}
    for extra in sorted(on_disk - set(samples)):
        fail(f"samples/{extra} 不在音色清單（要跑 update_catalog_samples.py）")
    files = 0
    for inst, keys in samples.items():
        d = root / inst
        missing = [k for k in keys if not (d / f"{k}.mp3").is_file()]
        if missing:
            fail(f"音色 {inst} 少了 {len(missing)} 個檔案：{missing[:5]}")
            continue
        got_keys, v = version(d)
        if got_keys != keys:
            fail(f"音色 {inst} 的音高清單和資料夾不同（要跑 update_catalog_samples.py）")
        if versions.get(inst) != v:
            fail(f"音色 {inst} 的版本雜湊不符（目錄 {versions.get(inst)}，檔案 {v}；要跑 update_catalog_samples.py）")
        if sizes.get(inst) != size(d, keys):
            fail(f"音色 {inst} 的下載大小不符（要跑 update_catalog_samples.py）")
        files += len(keys)
    print(f"✓ {len(samples)} 套音色、{files} 個取樣檔")


def stale_levels(samples, versions, table) -> list:
    """響度表裡缺的、或還是舊版錄音的音色"""
    return [k for k, keys in samples.items()
            if (table.get(k) or {}).get("v") != versions.get(k) or sorted((table[k].get("rms") or {}), key=int) != keys]


def check_levels(samples, versions, table):
    """每個音的響度（HYMNAL_SAMPLES_LEVEL）：播放引擎只載入這首用得到的音，校音量要靠這張表"""
    old = stale_levels(samples, versions, table)
    if old:
        fail(f"音色的響度表要重量（cd tools/sound_check && npm ci && node levels.mjs）：{'、'.join(old[:5])}")
    bad = [k for k in table if k not in samples] + [k for k in samples if not any(x > 0 for x in (table.get(k) or {}).get("rms", {}).values())]
    if bad:
        fail(f"音色的響度表有多的或全是 0：{'、'.join(bad[:5])}")
    if not old and not bad:
        print(f"✓ {len(table)} 套音色的響度表")


def check_insts(insts, samples):
    chip = SITE / "js/chip.js"
    synth = set(re.findall(r"^  (chip_\w+): \{", chip.read_text(encoding="utf-8"), re.M)) if chip.is_file() else set()
    for inst in insts:
        if inst in synth:  # 復古電玩（chip.js）是即時合成，沒有取樣
            continue
        base = inst.removesuffix("_lite")  # 輕量版（piano_lite）用同一套取樣的部分音高
        if base in samples or any(k.startswith(base + "_") for k in samples):
            continue
        fail(f"可選音色 {inst} 沒有取樣")
    print(f"✓ {len(insts)} 種可選音色")


def check_js():
    node = shutil.which("node")
    if not node:
        fail("找不到 node，無法檢查 JavaScript 語法")
        return
    js = sorted((SITE / "js").glob("*.js")) + [CATALOG, SITE / "sw.js"]
    for f in js:
        r = subprocess.run([node, "--check", str(f)], capture_output=True, text=True)
        if r.returncode:
            fail(f"{f.relative_to(SITE)} 語法錯誤：{r.stderr.strip().splitlines()[-1] if r.stderr.strip() else ''}")
    print(f"✓ {len(js)} 個 JavaScript 檔語法")


def check_local_score():
    """開啟本機樂譜檔：MusicXML → MIDI 的轉換（tools/test_local_score.mjs）"""
    node = shutil.which("node")
    if not node:
        return  # check_js 已經報過
    test = Path(__file__).resolve().parent / "test_local_score.mjs"
    r = subprocess.run([node, str(test)], capture_output=True, text=True)
    if r.returncode:
        bad = [ln for ln in r.stdout.splitlines() if ln.startswith("FAIL")] or (r.stderr.strip().splitlines() or ["？"])[-1:]
        for ln in bad:
            fail(f"開啟本機樂譜檔：{ln}")
        return
    print(f"✓ 開啟本機樂譜檔的轉換（{sum(1 for ln in r.stdout.splitlines() if ln.startswith('ok'))} 項）")


def check_midi_gm():
    """開本機 MIDI 檔時照 GM 樂器播放、第 10 聲道打擊樂（tools/test_midi_gm.mjs）"""
    node = shutil.which("node")
    if not node:
        return  # check_js 已經報過
    test = Path(__file__).resolve().parent / "test_midi_gm.mjs"
    r = subprocess.run([node, str(test)], capture_output=True, text=True)
    if r.returncode:
        bad = [ln for ln in r.stdout.splitlines() if ln.startswith("FAIL")] or (r.stderr.strip().splitlines() or ["？"])[-1:]
        for ln in bad:
            fail(f"本機 MIDI 的 GM 樂器：{ln}")
        return
    print(f"✓ 本機 MIDI 的 GM 樂器與打擊樂（{sum(1 for ln in r.stdout.splitlines() if ln.startswith('ok'))} 項）")


TEMPLATE = SITE / "templates" / "ppt-template.pptx"


def check_template():
    """歌單「輸出投影片」的內建範本（boot.js 的 media() 讀它；壞了按下去就失敗）"""
    try:
        with zipfile.ZipFile(TEMPLATE) as z:
            names = set(z.namelist())
            pres = z.read("ppt/presentation.xml").decode("utf-8")
    except (OSError, KeyError, zipfile.BadZipFile) as e:
        fail(f"投影片範本 {TEMPLATE.relative_to(SITE)} 讀不出來：{e}")
        return
    if not any(re.fullmatch(r"ppt/slideMasters/[^/]+\.xml", n) for n in names):
        fail("投影片範本沒有母片")
    if not any(re.fullmatch(r"ppt/slideLayouts/[^/]+\.xml", n) for n in names):
        fail("投影片範本沒有版面配置")
    if 'cx="12192000" cy="6858000"' not in pres:
        fail("投影片範本不是 16:9（歌詞文字框的位置是照 16:9 算的）")
    print("✓ 投影片範本")


def check_font_licenses():
    fonts = sorted(p for p in (SITE / "fonts").iterdir() if p.suffix.lower() in {".ttf", ".otf", ".woff", ".woff2"})
    lic = [p for p in (SITE / "fonts").iterdir() if re.fullmatch(r"(OFL|LICEN[CS]E)(\.txt|\.md)?", p.name, flags=re.I)]
    if fonts and not lic:
        fail("site/fonts/ 有字型卻沒有授權全文（OFL.txt）")
    elif lic and not any("SIL OPEN FONT LICENSE" in p.read_text(encoding="utf-8", errors="replace").upper() for p in lic):
        fail("site/fonts/ 的授權檔不是 SIL Open Font License 全文")
    print(f"✓ {len(fonts)} 個字型的授權")


def check_interp(songs):
    """詮釋：清單和 interpretations/ 一致；預設以外每套各有一個 JSON，裡面每首的 MIDI 都能讀、有音符、有詩班聲部。"""
    folder = SITE / "interp"
    root = SITE.parent / "interpretations"
    want = sorted(p.stem for p in root.glob("*.json"))
    try:
        index = json.loads((folder / "index.json").read_text(encoding="utf-8"))
    except Exception as e:  # noqa: BLE001
        fail(f"site/interp/index.json 讀不出來：{e}（跑 tools/build_interpretations.py）")
        return
    ids = [i.get("id") for i in index]
    if sorted(ids) != want:
        fail(f"詮釋清單 {ids} 和 interpretations/ {want} 不一致（重跑 tools/build_interpretations.py）")
    extra = sorted(p.stem for p in folder.glob("*.json") if p.stem != "index" and p.stem not in ids)
    if extra:
        fail(f"site/interp/ 有清單外的詮釋：{extra}")
    for i in index:
        if i.get("id") == "default":
            continue
        if not i.get("name"):
            fail(f"詮釋 {i.get('id')} 沒有名稱")
        try:
            data = json.loads((folder / f"{i['id']}.json").read_text(encoding="utf-8"))
        except Exception as e:  # noqa: BLE001
            fail(f"詮釋 {i['id']} 讀不出來：{e}")
            continue
        midi = data.get("midi", {})
        for s in songs:
            if s["id"] not in midi:
                fail(f"詮釋 {i['id']} 缺第 {s['no']} 首")
                continue
            try:
                _, _, tracks = smf_read(base64.b64decode(midi[s["id"]]))
            except Exception as e:  # noqa: BLE001
                fail(f"詮釋 {i['id']} 第 {s['no']} 首 MIDI 讀不出來：{e}")
                continue
            names = {track_name(ev) for ev in tracks}
            if not VOICES & names or not any(e[0] < 0xF0 and e[0] & 0xF0 == 0x90 and e[2] > 0 for ev in tracks for _, e in ev):
                fail(f"詮釋 {i['id']} 第 {s['no']} 首沒有音符或詩班聲部")
    print(f"✓ {len(index)} 套詮釋")



def check_phrasing(songs):
    """樂句記號（hemiola、字的重音、聲部時間差）：在記憶體裡重寫一次，結果要和 site/ 裡的一樣"""
    import copy
    from add_phrasing import annotate_all
    from interp_file import load_interp
    root = SITE.parent / "interpretations"
    for path in sorted(root.glob("*.json")):
        name = path.stem
        try:
            if name == "default":
                rows = copy.deepcopy(songs)
            else:
                midi = json.loads((SITE / "interp" / path.name).read_text(encoding="utf-8"))["midi"]
                rows = [{"id": s["id"], "midi": midi[s["id"]]} for s in songs]
            before = [r["midi"] for r in rows]
            annotate_all(rows, load_interp(path))
        except (Exception, SystemExit) as e:  # noqa: BLE001
            fail(f"詮釋 {name} 的樂句記號寫不進去：{e}")
            continue
        old = [r["id"] for r, b in zip(rows, before) if r["midi"] != b]
        if old:
            fail(f"詮釋 {name} 的 {'、'.join(old)} 沒有最新的樂句記號（跑 python3 tools/add_phrasing.py）")
    print("✓ 樂句記號（hemiola、字的重音、聲部時間差）")


def check_offline():
    """離線使用：sw.js 存檔、換版本、沒有網路時開頁，以及說明頁的下載（tools/test_offline.mjs）"""
    node = shutil.which("node")
    if not node:
        return  # check_js 已經報過
    test = Path(__file__).resolve().parent / "test_offline.mjs"
    r = subprocess.run([node, str(test)], capture_output=True, text=True)
    if r.returncode:
        bad = [ln for ln in r.stdout.splitlines() if ln.startswith("FAIL")] or (r.stderr.strip().splitlines() or ["？"])[-1:]
        for ln in bad:
            fail(f"離線使用：{ln}")
        return
    print(f"✓ 離線使用（{sum(1 for ln in r.stdout.splitlines() if ln.startswith('ok'))} 項）")


def check_stamp():
    listed = OFFLINE.search((SITE / "sw.js").read_text(encoding="utf-8"))
    if not listed or listed[0] != offline_files(SITE):
        fail("sw.js 的離線檔案清單和 site/ 的內容不一致，請跑 python3 tools/stamp_version.py")
    now, want = stamped(SITE), site_version(SITE)
    if now != {want}:
        fail(f"index.html 的版本號 {sorted(now)} 和 site/ 的內容（{want}）不一致，請跑 python3 tools/stamp_version.py")
    else:
        print(f"✓ 程式版本號 {want}")


def main():
    c = catalog()
    if "HYMNAL_CATALOG" in c:
        check_songs(c["HYMNAL_CATALOG"])
        check_interp(c["HYMNAL_CATALOG"])
        check_phrasing(c["HYMNAL_CATALOG"])
    if "HYMNAL_SAMPLES" in c and "HYMNAL_SAMPLES_VERSION" in c:
        check_samples(c["HYMNAL_SAMPLES"], c["HYMNAL_SAMPLES_VERSION"], c.get("HYMNAL_SAMPLES_SIZE") or {})
        check_levels(c["HYMNAL_SAMPLES"], c["HYMNAL_SAMPLES_VERSION"], c.get("HYMNAL_SAMPLES_LEVEL") or {})
        if "HYMNAL_INSTS" in c:
            check_insts(c["HYMNAL_INSTS"], c["HYMNAL_SAMPLES"])
    check_js()
    check_local_score()
    check_midi_gm()
    check_template()
    check_font_licenses()
    check_offline()
    check_stamp()
    if errors:
        print(f"\n{len(errors)} 個問題，不部署")
        sys.exit(1)
    print("\n全部通過")


if __name__ == "__main__":
    main()
