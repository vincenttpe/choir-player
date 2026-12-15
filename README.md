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
線上版：推到 main 之後，`.github/workflows/pages.yml` 會把 `site/` 發布到 GitHub Pages。

程式碼依 MIT 授權；播放引擎改寫自作者的「和聲詩歌本」。

## 重新產生
需要 LilyPond 2.24 與 Python 套件 `mido`。
```bash
# 1. 取得 Mutopia 的《彌賽亞》LilyPond 原始檔（ftp/HandelGF/HWV56/Messiah/Messiah-lys/Haendel/Oratorio/Messiah）
python3 tools/ly_to_midi.py <Messiah 資料夾> build/mid                     # 分部 MIDI
python3 tools/interpret.py interpretations/default.json build/mid build/perf  # 加上詮釋
python3 tools/build_site.py build/perf <取樣 mp3 資料夾>                      # 寫 site/catalog.js 與 site/samples/
python3 tools/add_lyric_vowels.py <Messiah 資料夾> <cmudict.dict>         # 每個音節的母音寫進 MIDI（詩班依歌詞換母音）
python3 tools/update_catalog_samples.py                                      # 更新 catalog.js 的音色清單
```
取樣 mp3 的檔名是 `{樂器}-{MIDI 音高}.mp3`；`site/samples/` 已附上轉好的檔案，只改詮釋時不必重做取樣。

## 出處
樂譜、取樣、殘響、字型的出處與授權見 `NOTICE.md`。樂譜為 Nicolas Sceaux 依 Chrysander 版排版（Mutopia，CC BY 4.0）。
