# 出處與授權 / Attributions

本專案的程式碼依 `LICENSE`（MIT）授權；授權範圍不包含下列素材，它們各依原授權使用。

## 樂譜 / Score
- 韓德爾《彌賽亞》HWV 56 合唱部分，由 **Nicolas Sceaux** 依 Chrysander 編 *Deutsche Händelgesellschaft* 第 45 冊（1902）以 LilyPond 排版，
  取自 Mutopia Project（https://www.mutopiaproject.org）。授權 **CC BY 4.0**（https://creativecommons.org/licenses/by/4.0/）。
  `site/catalog.js` 內的 MIDI 由本專案的 `tools/ly_to_midi.py` 從該 LilyPond 原始檔轉出，並經 `tools/interpret.py` 加上力度與速度詮釋（屬改作）。
- 歌詞：Charles Jennens 編的劇本，取自欽定本聖經（KJV），公有領域。
- 中文經文：和合本（1919），公有領域。

## 樂器取樣 / Instrument samples（`site/samples/`）
- 人聲 `choir_s`、`choir_a`、`choir_t`、`choir_b`（含 `_f` 強層）、`oo_*`，以及依歌詞換母音用的 `ee_*`、`eh_*`、`oh_*`：Choir samples derived from VocalSet
  (Wilkins, Seetharaman, Wahl, Pardo 2018), **CC BY 4.0**, https://doi.org/10.5281/zenodo.1442513 — epic-choir by thepok
  （https://github.com/thepok/epic-choir）。本專案由 `tools/epic_choir_to_samples.py` 改作：去掉開頭靜音、截短為 4.6 秒並淡出、
  偏離超過 10 音分的錄音校正音準、起音滑音與音量起伏拉平（`_f` 強層另把整個音的音高起伏壓到剩 25%）、音域兩端用鄰近的錄音移調補上、轉成 MP3。
  其中 `oo_*` 2026-12-27 再由和聲詩歌本的 `scripts/bin/hymnal_oo_polish.py` 修過：起音切到唱到位、壓掉慢的音量起伏、相鄰音的共鳴靠攏。
- 歌詞母音：`site/catalog.js` 的 MIDI 裡每個音節的母音（lyric 事件），由 `tools/add_lyric_vowels.py` 從上述 Sceaux 的歌詞檔與 **CMU Pronouncing Dictionary**（Carnegie Mellon University，BSD 式授權，https://github.com/cmusphinx/cmudict）推出；本專案不附字典本身。`data/word_stress.json` 裡多音節字的輕重音也參考這份字典，古英語拼法與單音節字由本專案逐字判斷。
- 鋼琴 `piano*`：Salamander Grand Piano V3，Alexander Holm，**CC BY 3.0**（https://github.com/sfzinstruments/SalamanderGrandPiano）。
- 管風琴 `organ`、`organ_soft`、`organ_ped`：Versilian Community Sample Library（VCSL），Simon Dalzell／Ivy Audio 錄製，**CC0 1.0**（https://github.com/sgossner/VCSL）。
- 弦樂、木管、銅管（`strings*`、`violin`、`viola`、`cello`、`contrabass`、`flute`、`oboe`、`clarinet*`、`bassoon`、`brass*`、`trumpet`、`horn*`、`trombone`、`tuba`）：
  VSCO-2 Community Edition，Versilian Studios（Sam Gossner），**CC0 1.0**（https://github.com/sgossner/VSCO-2-CE）。
- 定音鼓 `timpani` 與鼓組 `drums`（大鼓、小鼓、銅鈸、鈴鼓、三角鐵，開本機 MIDI 檔時第 10 聲道用）：同上 VSCO-2 Community Edition，
  Versilian Studios（Sam Gossner），**CC0 1.0**（https://github.com/sgossner/VSCO-2-CE）。哪個鼓對哪個 GM 打擊樂音高、各層力度用哪一個錄音，
  照該音色庫附的 `GM-StylePerc.sfz` 與 `Timpani.sfz`；本專案由 `tools/vsco_percussion_to_samples.py` 改作：去掉開頭靜音、長的截成 5 秒並淡出、
  調整各個鼓之間的音量、轉成 MP3。
- 法國號高音域與長笛強層（`horn*`、`flute_f` 的部分）：University of Iowa Electronic Music Studios（Lawrence Fritts）Musical Instrument Samples，
  網站聲明可自由使用（https://theremin.music.uiowa.edu/MIS.html）。

## 殘響 / Room impulse responses
- `site/room-ir.mp3`：OpenAIR，St. George's Episcopal Church，Adam Townsell，Public Domain（www.openairlib.net）。
- `site/room-chapel.mp3`：OpenAIR，Saint Lawrence Church（Molenbeek-Wersbeek），Public Domain（www.openairlib.net）。

## 字型 / Font
- `site/fonts/NotoMusic-Regular.ttf`：Noto Music，Copyright 2022 The Noto Project Authors（https://github.com/notofonts/music），**SIL Open Font License 1.1**，授權全文與著作權聲明見 `site/fonts/OFL.txt`。

## 投影片範本 / Slide template
- `site/templates/ppt-template.pptx`：由 `tools/make_ppt_template.py` 以 python-pptx 產生（淺米色背景、16:9），沒有取用其他作品，依本專案的 MIT 授權。
