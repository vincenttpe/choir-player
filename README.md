# 合唱分部練唱：韓德爾《彌賽亞》

一個純前端的合唱練唱播放器：選一首《彌賽亞》合唱，聽全曲或只聽自己的聲部（女高、女低、男高、男低），
其他聲部可以調小或靜音，並可選鋼琴、管風琴、弦樂、木管、銅管伴奏。

和多數迷你 MIDI 播放器不同，這裡的重點是**表情**：
- **詮釋層**（`interpretations/*.json`）：依拍號強弱拍、聲部密度與樂譜力度記號決定 p／f，
  樂句內依旋律起伏微調、句尾收、花腔放輕、終止前漸慢、延長記號。同一份譜可以換不同的詮釋檔。
- **播放引擎**：取樣樂器（含 ADSR 包絡、連奏、踏板、力度分層、殘響）。

## 試用
```bash
cd site && python3 -m http.server 8000
# 開 http://localhost:8000
```
線上版：推到 main 之後，`.github/workflows/pages.yml` 先跑 `tools/check_site.py`，通過才把 `site/` 發布到 GitHub Pages；PR 也會跑同樣的檢查。

程式碼依 MIT 授權；播放引擎改寫自作者的「和聲詩歌本」。

## 中英文切換

畫面右上角的「EN／中文」換語言，記在這台裝置；第一次來的人照瀏覽器語言，不是中文就顯示英文。要直接給英文版的網址就加 `?lang=en`（中文 `?lang=zh`）。
英文對照在 `site/js/i18n.js`，播放引擎的字不改。同步新版引擎或改了介面文字之後，跑 `tools/test_english_ui.mjs`，它會把每個畫面走一遍，列出還是中文的字。
英文版不顯示只對中文使用者有用的東西：沒有歌詞的語言鍵、中文歌名與歌詞欄位、啟應文、輸出投影片（只放中文歌詞）；經文用欽定本（KJV）。

## 一打開就選聲部

第一次打開時，「詩歌」頁最上面會問「你唱哪一部？」。選好之後記在這台裝置，之後不再問，要換就按「更換」。
用的是播放器裡的「我的聲部」：自己的聲部大聲一點，其他變小聲。程式在 `site/js/my-part.js`。
團長可以直接傳某一部專用的網址，打開就已經選好：網址後面加 `?part=S`（女高音）、`?part=A`（女低音）、`?part=T`（男高音）、`?part=B`（男低音）；
再加 `#s-m17` 就直接開第 17 首，例如 `?part=A#s-m17`。測試：`NODE_PATH=$(npm root -g) node tools/test_my_part.mjs`（要有 playwright）。

## 離線使用

開過一次之後，網頁、曲目與詮釋會存在這台裝置，沒有網路也能打開；線上有新版時，下次有網路打開就會換成新版。
音色比較大，不會自動全部下載：播過的會存下來，也可以在「說明」頁的「離線使用」把現在選的音色一次存好（詩班約 33 MB、鋼琴輕量版約 5 MB）。
測試：`node tools/test_offline.mjs`（`check_site.py` 也會跑）。

## 開啟自己的樂譜
「詩歌」頁的「開啟樂譜檔」可以開自己電腦或手機上的 MusicXML（`.musicxml`、`.xml`、`.mxl`）或 MIDI（`.mid`），
同樣能分部、「獨」、「我的聲部」與換詮釋。檔案只在瀏覽器裡讀（`site/js/local-score.js` 轉成 MIDI），不上傳、不存起來，
重新整理頁面後要再開一次。手上只有 PDF 時，可以用 MuseScore 4 的「檔案 → 匯入 PDF」（或 Audiveris）辨識後匯出 MusicXML；
辨識出來的譜常有錯音，先在 MuseScore 裡對過一遍。轉換的測試：`node tools/test_local_score.mjs`（`check_site.py` 也會跑）。

直接開 MIDI 檔時，照檔案裡每個聲道指定的樂器（General MIDI 編號）播：有這個樂器的取樣就用它（小提琴、中提琴、大提琴、低音提琴、
定音鼓、長笛、雙簧管、單簧管、低音管、小號、法國號、長號、低音號、風琴），沒有就用同一家族有的（例如中音薩克斯風用單簧管），
再沒有就用鋼琴（吉他、貝斯、木琴、合成器等）。人聲（Choir Aahs、Voice Oohs）和以前一樣照「音色」選單。第 10 聲道是打擊樂，
附有大鼓、小鼓、銅鈸、鈴鼓、三角鐵，其他鼓（腳踏鈸、筒鼓等）不出聲。軌名寫 Soprano、Alto、Tenor、Bass（或中文女高音、女低音、男高音、男低音等）的軌
不管配了什麼樂器都用詩班唱，聲部照軌名分；Alto Sax、Bass Guitar 這類樂器名稱和貝斯的軌不算。「音色」選單選別的樂器，這首就改照選單（打擊樂除外）；
選回「照檔案裡的樂器」再照檔案。MusicXML 轉出的 MIDI 照原本的音色選單。測試：`node tools/test_midi_gm.mjs`（用程式寫的小 MIDI）。

## 重新產生
需要 LilyPond 2.24 與 Python 套件 `mido`。
```bash
# 1. 取得 Mutopia 的《彌賽亞》LilyPond 原始檔（ftp/HandelGF/HWV56/Messiah/Messiah-lys/Haendel/Oratorio/Messiah）
python3 tools/ly_to_midi.py <Messiah 資料夾> build/mid                     # 分部 MIDI
python3 tools/interpret.py interpretations/default.json build/mid build/perf  # 加上詮釋
python3 tools/build_site.py build/perf <取樣 mp3 資料夾>                      # 寫 site/catalog.js 與 site/samples/
python3 tools/add_lyric_vowels.py <Messiah 資料夾> <cmudict.dict>         # 每個音節的母音寫進 MIDI（詩班依歌詞換母音）
python3 tools/update_catalog_samples.py                                      # 更新 catalog.js 的音色清單
cd tools/sound_check && npm ci && node levels.mjs                            # 音色檔案有變時：量每個音的響度（catalog.js 的 HYMNAL_SAMPLES_LEVEL）
python3 tools/vsco_percussion_to_samples.py <VSCO-2-CE 資料夾> site/samples  # 定音鼓與鼓組（本機 MIDI 用；之後再跑上一行）
python3 tools/fix_messiah_parts.py <Messiah 資料夾>                         # 低音軌的高音譜號段落搬給小提琴、刪第 3 首開頭前一首的尾音
python3 tools/add_phrasing.py                                                # 樂句記號：hemiola、英文字的重音、聲部時間差（只改這些資料時單獨跑這行就好）
python3 tools/build_interpretations.py build/mid <Messiah 資料夾> <cmudict.dict>  # 預設以外的詮釋：site/interp/（畫面右上角的選單）
python3 tools/make_ppt_template.py                                           # 歌單輸出投影片的內建範本（需要 python-pptx）
python3 tools/stamp_version.py                                               # 手改 site/ 的檔案之後：更新 index.html 的版本號，瀏覽器才會換成新檔
python3 tools/check_site.py                                                  # 發布前檢查（GitHub 部署前也會跑）
NODE_PATH=$(npm root -g) node tools/test_english_ui.mjs                      # 英文版漏翻檢查（要有 playwright；加 --zh 走中文版）
```
取樣 mp3 的檔名是 `{樂器}-{MIDI 音高}.mp3`；`site/samples/` 已附上轉好的檔案，只改詮釋時不必重做取樣。
`tools/fix_hallelujah_kingdom.py` 只是把已產生的第 17 首改成新的詮釋檔會產生的力度，整個重跑時不需要。

## 出處
樂譜、取樣、殘響、字型的出處與授權見 `NOTICE.md`。樂譜為 Nicolas Sceaux 依 Chrysander 版排版（Mutopia，CC BY 4.0）。
