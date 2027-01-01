# choir-player（合唱分部練唱：韓德爾《彌賽亞》）

## 1. 專案是什麼

一個純前端的合唱練唱播放器。使用者選一首《彌賽亞》合唱，可以聽全曲，也可以只聽自己的聲部（女高、女低、男高、男低）。其他聲部可以調小或靜音，伴奏可以選鋼琴、管風琴、弦樂、木管或銅管。播放時會顯示捲動的五線譜、英文歌詞與和合本經文。

這個播放器的重點是表情：
- 詮釋層（`interpretations/*.json`）依拍號強弱拍、聲部密度與樂譜力度記號決定 p／f，並處理樂句內的旋律起伏、句尾收、花腔放輕、終止前漸慢與延長記號。同一份譜可以換不同的詮釋檔。
- 樂句記號（`tools/add_phrasing.py`）：hemiola 的位置與聲部時間差寫在詮釋檔（`pieces.*.hemiola`、`timing`），英文字的輕重寫在 `data/word_stress.json`。MIDI 裡只放記號，音量加減多少由播放引擎決定，關掉「表情」就照譜。新增歌詞裡沒有的字時，要先在 `data/word_stress.json` 補上，否則 `add_phrasing.py` 會停下來列出缺的字。
- 播放引擎使用取樣樂器，包含 ADSR 包絡、連奏、踏板、力度分層與殘響。

程式碼依 MIT 授權。播放引擎改寫自作者的「和聲詩歌本」（Bible Study Generator）。

## 2. 技術與環境

- 網站是靜態頁面：HTML、CSS 與原生 JavaScript，沒有打包工具、沒有框架，也沒有 `package.json`（只有不發布的 `tools/sound_check/` 有）。
- 產生資料的工具在 `tools/`，用 Python 3 撰寫，依賴套件 `mido`。
- 從樂譜重新轉出 MIDI 需要 LilyPond 2.24（含 `convert-ly`）。
- 寫入歌詞母音需要 CMU Pronouncing Dictionary（`cmudict.dict`）。
- 重新同步播放引擎需要 Bible Study Generator 的資料夾。
- 測試是 `tools/test_*.mjs` 與 `tools/sound_check/`（跑法見第 3 節）。沒有 lint 或型別檢查設定，也沒有 `.env` 或金鑰。

## 3. 執行、重新產生與發布

本機試用：

```bash
cd site && python3 -m http.server 8000
# 開 http://localhost:8000
```

重新產生：

```bash
# 1. 取得 Mutopia 的《彌賽亞》LilyPond 原始檔（ftp/HandelGF/HWV56/Messiah/Messiah-lys/Haendel/Oratorio/Messiah）
python3 tools/ly_to_midi.py <Messiah 資料夾> build/mid                     # 分部 MIDI
python3 tools/interpret.py interpretations/default.json build/mid build/perf  # 加上詮釋
python3 tools/build_site.py build/perf <取樣 mp3 資料夾>                      # 寫 site/catalog.js 與 site/samples/
python3 tools/add_lyric_vowels.py <Messiah 資料夾> <cmudict.dict>         # 每個音節的母音寫進 MIDI
python3 tools/update_catalog_samples.py                                      # 更新 catalog.js 的音色清單
cd tools/sound_check && npm ci && node levels.mjs                            # 音色檔案有變時：量每個音的響度（catalog.js 的 HYMNAL_SAMPLES_LEVEL）
python3 tools/fix_messiah_parts.py <Messiah 資料夾>                         # 低音軌的高音譜號段落搬給小提琴、刪第 3 首開頭前一首的尾音
python3 tools/add_phrasing.py                                                # 樂句記號：hemiola、英文字的重音、聲部時間差（只改這些資料時單獨跑這行就好）
python3 tools/build_interpretations.py build/mid <Messiah 資料夾> <cmudict.dict>  # 預設以外的詮釋：site/interp/（畫面右上角的選單）
python3 tools/make_ppt_template.py                                           # 歌單輸出投影片的內建範本（需要 python-pptx）
python3 tools/stamp_version.py                                               # 手改 site/ 的檔案之後：更新 index.html 的版本號與 sw.js 的檔案清單，瀏覽器才會換成新檔
python3 tools/check_site.py                                                  # 發布前檢查（GitHub 部署前也會跑）
```

自動試聽檢查（改到播放引擎、詮釋或音色時跑；PR 也會跑，不擋部署）：

```bash
cd tools/sound_check && npm ci
npm test                          # 量測本身對不對，「錄下自己」的人聲有沒有對齊、「看音準」說的對不對
npm run check                     # 算出固定的幾段，和 baseline.json 比響度、峰值、削平與爆音
node check.mjs --update           # 聽過、確定新的聲音是要的：重寫 baseline.json，一起提交
node check.mjs --all brass 40     # 21 首都用這個音色算前 40 秒，只列數字（找問題用；--wav <資料夾> 順便存檔來聽）
```

它抓得到變大聲、變小聲、斷掉、破音，聽不出好不好聽，所以還是要人聽。復古電玩的方波本來就有尖角，會被算成幾處爆音，記在 baseline.json 裡。

播放引擎只下載每首用得到的音、解碼後剪掉用不到的尾段（引擎的 `sampleNeed`、`cutSample`）。校音量要看整套每個音的響度，所以換過音色一定要跑 `levels.mjs`；沒跑的話 `check_site.py` 會擋下部署。
詩班連唱同一個音時，第二、三次改從同一份錄音較後面的位置起唱（引擎的 `REPEAT`，2026-12-24）；`at` 的位置是從現有錄音量出來的，詩班錄音有換就要連同和聲詩歌本一起更新。

取樣 mp3 的檔名是 `{樂器}-{MIDI 音高}.mp3`。`site/samples/` 已經附上轉好的檔案，只改詮釋時不必重做取樣。`tools/fix_hallelujah_kingdom.py` 只是把已產生的第 17 首改成新的詮釋檔會產生的力度，整個重跑時不需要。

同步播放引擎：

```bash
python3 tools/vendor_hymnal.py <bible-study-generator 資料夾> site
```

發布：推到 `main` 之後，`.github/workflows/pages.yml` 先跑 `tools/check_site.py`，通過才把 `site/` 發布到 GitHub Pages；PR 也會跑同樣的檢查。

## 4. 主要目錄

| 路徑 | 內容 |
|---|---|
| `site/` | 發布到 GitHub Pages 的網站：`index.html`、`hymnal.css`、`catalog.js`、`js/`、`samples/`、`templates/`（投影片範本）、殘響檔與字型（附 OFL 全文） |
| `site/js/boot.js` | 獨立版的啟動程式，設定曲目來源、版權說明、音色與投影片範本的讀取 |
| `site/js/expression.js` | 表情與時間軸（每個音何時起、多長、多大聲；2026-12-19 和聲詩歌本自 hymnal.js 拆出的 ES module），由 `tools/vendor_hymnal.py` 一起複製；打擊樂不進表情的修改套在這支。`boot.js` 在載入 hymnal.js 之前 import 它 |
| `site/js/audio-file.js` | 背景播放與「做成音檔」：用同一個播放引擎先把整首（或反覆的那一段）算成音檔（2026-12-23 自和聲詩歌本），由 `tools/vendor_hymnal.py` 一起複製。`boot.js` 載入；載不到時這兩項不出現 |
| `site/js/record.js` | 「錄下自己」：跟著伴奏唱一段，錄好馬上聽自己和伴奏合在一起（2026-12-24 自和聲詩歌本），由 `tools/vendor_hymnal.py` 一起複製。同一支也是收音的 AudioWorklet。錄音只在記憶體裡，不上傳、不存檔；測試在 `tools/sound_check/test_record.mjs`。`boot.js` 載入；載不到時按鈕不出現 |
| `site/js/pitch.js` | 「看音準」：跟著伴奏唱，馬上看到偏高還是偏低（2026-12-24 自和聲詩歌本），由 `tools/vendor_hymnal.py` 一起複製。麥克風用 `record.js` 的；聲音只在記憶體裡算，不錄、不上傳；測試在 `tools/sound_check/test_pitch.mjs` |
| `site/js/slides.js` | 歌單「輸出投影片」：把歌單分頁、寫成 .pptx（2027-01-01 和聲詩歌本自 hymnal.js 拆出），由 `tools/vendor_hymnal.py` 一起複製。輸出視窗仍在 `hymnal.js`。`boot.js` 載入；載不到時「輸出投影片」不出現 |
| `site/js/my-part.js` | 一打開就選聲部（2026-12-29）：第一次打開問「你唱哪一部？」，也讀聲部專用網址 `?part=S／A／T／B`；用播放引擎的「我的聲部」（`HymnalPlayer.mine`，`vendor_hymnal.py` 加的）。`boot.js` 載入；載不到時不問。測試在 `tools/test_my_part.mjs` |
| `site/sw.js`、`site/js/offline.js` | 離線使用（2026-12-23）：`sw.js` 把音色以外的檔案存在使用者的裝置（檔案清單與雜湊由 `tools/stamp_version.py` 寫進去，請勿手改）；`offline.js` 是「說明」頁的「離線使用」，按了才把現在的音色全部下載，存在播放引擎自己的 IndexedDB。測試在 `tools/test_offline.mjs` |
| `site/js/hymnal.js` | 播放引擎，由 `tools/vendor_hymnal.py` 從和聲詩歌本複製並套用修改；開本機 MIDI 時照 GM 樂器與第 10 聲道打擊樂播放的修改，測試在 `tools/test_midi_gm.mjs`（測試的 MIDI 在測試程式裡自己寫，不放任何現成的曲子） |
| `site/js/local-score.js` | 開啟本機樂譜檔：把使用者選的 MusicXML（含 .mxl）轉成 MIDI，只在瀏覽器裡讀，不上傳、不存；測試在 `tools/test_local_score.mjs`（測試樂譜 `tools/fixtures/` 只放公共領域的曲子） |
| `site/catalog.js` | 曲目、歌詞、經文、MIDI 與音色清單，由 `tools/build_site.py` 產生 |
| `tools/sound_check/` | 自動試聽檢查：在 Node 裡用播放引擎算出聲音再量（`render.mjs` 算、`metrics.mjs` 量、`check.mjs` 比對、`baseline.json` 是上次確認過的數字）；`levels.mjs` 量每個音的響度，寫進 `site/catalog.js` |
| `tools/` | 產生資料的腳本：`ly_to_midi.py`、`interpret.py`、`build_site.py`、`add_lyric_vowels.py`、`update_catalog_samples.py`、`epic_choir_to_samples.py`、`vsco_percussion_to_samples.py`、`fix_messiah_parts.py`、`fix_hallelujah_kingdom.py`、`add_phrasing.py`、`interp_file.py`、`build_interpretations.py`、`make_ppt_template.py`、`stamp_version.py`（網址版本號，產生 `site/` 檔案的腳本跑完會自己呼叫）、`check_site.py`、`test_local_score.mjs`、`test_midi_gm.mjs`、`test_offline.mjs`、`vendor_hymnal.py` |
| `interpretations/` | 詮釋檔：`default.json`（網站預設，MIDI 在 catalog.js）與練唱、古樂、室內合唱、大型合唱、抒情五套（`extends` 預設，只寫不同處；`build_interpretations.py` 產生 `site/interp/`，播放器右上角選了才下載） |
| `data/messiah.json` | 21 首合唱的曲名、調性、拍號、英文歌詞與和合本經文 |
| `data/word_stress.json` | 21 首歌詞裡每個英文字的音節輕重（1 重、0 輕、2 不處理），`add_phrasing.py` 用 |
| `build/` | 重新產生時的中間檔，不進版控 |
| `.github/workflows/pages.yml` | PR 與推到 `main` 時跑 `tools/check_site.py`；PR 另外跑自動試聽檢查；推到 `main` 時通過才發布 `site/` |
| `NOTICE.md` | 樂譜、取樣、殘響、字型與投影片範本的出處與授權 |

## 5. 程式與資料慣例

- 動手前先看三份原則：`docs/PRODUCT.md`（為誰做、不做什麼）、`docs/DESIGN.md`（畫面）、`docs/SECURITY.md`（哪些事一定要先問 Vincent）。
- README、註解與文件用繁體中文。commit 訊息有中文也有英文，通常是一行摘要加條列說明。
- Python 工具開頭的 docstring 說明用途與用法，格式是 `python3 <腳本> <參數>`。
- 不要手改產生出來的檔案。`site/catalog.js` 開頭寫著「由 tools/build_site.py 產生，請勿手改」。`site/js/hymnal.js` 與一起複製過來的檔案由 `vendor_hymnal.py` 產生。
- `vendor_hymnal.py` 的每一處修改都必須剛好找到一次，找不到就停下來，這樣上游改版時才知道要重新對。
- 「譜」與「詮釋」分開：MIDI 只記錄譜上寫的東西，演奏上的處理放在詮釋檔。
- 網站用相對路徑，因為 GitHub Pages 的網址不在網域根目錄。
- 新增或更換素材時，同步更新 `NOTICE.md` 的出處與授權。

## 6. 任務的驗收方式

驗收的步驟與合格標準寫在 `.claude/skills/verify/SKILL.md`（2026-12-29 Vincent 同意），每次改完、交付前照著做。重點：

- 本機用 `python3 -m http.server` 開啟 `site/`，確認頁面能載入、能選曲、能播放，分部與伴奏切換正常。
- 改到產生流程時，重新執行對應的工具，確認每一步都印出 `ok`，而且產生的檔案有一起提交。
- 改到播放引擎時，說明修改是來自和聲詩歌本的哪一次同步，或是 `vendor_hymnal.py` 的哪一處修改。
- 說明聽過哪些曲子，特別是力度、母音、換氣與速度的變化。
- 沒有 Vincent 的同意，不合併到 `main`，因為推到 `main` 就會發布到 GitHub Pages。

## 7. 貢獻與 main 的變更方式

- 這個 repo 是公開 repo，歡迎外部貢獻。
- 對 `main` 的任何變更都要先開 pull request，經 Vincent 審查後才能合併。
- 不要直接 push 到 `main`。
