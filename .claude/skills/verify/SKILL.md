---
name: verify
description: 每次改完 choir-player、交給 Vincent 或開 PR 之前使用：跑檢查、用瀏覽器走一遍主要操作，並說明驗了什麼、哪些沒驗到。
---

# 驗收

## 一、什麼時候用

每次改完東西、交給 Vincent 或開 PR 之前。只改說明文件時，跑發布前檢查就好。

## 二、怎麼驗

1. 每次都跑發布前檢查：`python3 tools/check_site.py`。
2. 每次都在本機打開 `site/`（`cd site && python3 -m http.server 8000`），用電腦（1280 寬）和手機（390 寬）各走一遍並截圖：選曲、播放、只聽一個聲部、換伴奏音色、停止。同時看頁面有沒有報錯。
3. 改到播放引擎、詮釋或音色時，在 `tools/sound_check` 跑 `npm ci`，再跑 `npm test` 與 `npm run check`（這兩個可以同時跑）。缺系統函式庫就照 `.github/workflows/pages.yml` 裡的那一行安裝。
4. 改到介面文字時：`NODE_PATH=$(npm root -g) node tools/test_english_ui.mjs`。
5. 改到產生流程時，重跑對應的工具，看 `git status` 確認產生的檔案都在。

## 三、合格標準

- 頁面能載入，21 首都列得出來，沒有報錯。
- 能選曲、能播放、能停止，切換聲部和伴奏後照常播放。
- 發布前檢查顯示「全部通過」。
- 試聽檢查顯示「聲音和之前一樣」。聲音本來就要變的話，列出數字差異；Vincent 聽過同意後，才更新 `baseline.json`。
- 改到介面文字時，英文版檢查沒有列出漏翻的字。
- 重跑的產生工具每一步都印出 `ok`，產生的檔案一起提交。
- 改到播放引擎時，說得出是和聲詩歌本的哪一次同步，或 `vendor_hymnal.py` 的哪一處修改。
- 沒有 Vincent 同意，不合併到 `main`。

## 四、不合格怎麼辦

先自己修，修完再驗一遍，再交。交的時候說明驗了什麼、發現並修了什麼、哪些沒驗到。

Claude 聽不到聲音，所以每次都要列出請 Vincent 親耳聽的曲子和段落；iPhone 實機沒試過，也要照實說。
