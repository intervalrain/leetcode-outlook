# Chrome Web Store 上架資料

## 商店資訊

- 類別：Developer Tools　語言：中文（繁體）
- 圖示：`icons/128.png`　宣傳圖：`store/promo-440x280.png`　截圖：`store/screenshot-*.png`
- 隱私權政策網址：`PRIVACY.md` 的公開網址（待補）

### 簡短說明

取自 `manifest.json` 的 `description`。

### 詳細說明

用收信的方式刷題。打開 LeetCode 題庫，看到的是一個收件匣：題目是信件，寫 code 是回信，評測結果會回覆在同一個對話串。

- 收件匣式題庫：未解是未讀，已解是已回覆；依狀態、難度、標籤篩選與排序
- 內建程式碼編輯器：語法高亮、多游標、自動補全，可切換 Vim 模式
- 直接測試與提交，結果以回信呈現
- 每題解題計時，通過時自動停止
- 提示收在附件裡，想看再點開
- 每日挑戰、深色模式、一鍵清空畫面

不蒐集任何資料，所有請求只發給你正在使用的 LeetCode 網站。需要自己的 LeetCode 帳號才能測試與提交。

本擴充功能為獨立開發的非官方作品，與 LeetCode、Microsoft 無任何關聯，亦未獲其授權或背書。LeetCode 與 Outlook 為其各自所有者的商標。

## 隱私權實務（Privacy practices）分頁

- **Single purpose**: Replaces the LeetCode problem pages with a mail-style interface for reading, solving and submitting problems.
- **storage**: Saves the user's preferences (theme, editor options, on/off switches).
- **Host access (leetcode.com / leetcode.cn, problem pages only)**: Draws the interface on those pages and calls the same site's own endpoints to load, run and submit problems.
- **Remote code**: No. All code is in the package. `src/vendor/editor.bundle.js` is CodeMirror 6, bundled and minified with esbuild from `editor/editor.js`.
- **Data usage**: Nothing is collected by the developer. Code is sent only to the LeetCode site, when the user presses Run or Submit.

## 發布步驟

1. 更新 `manifest.json`、`package.json` 的版本號與 `CHANGELOG.md`，commit 後加上 tag `v<版本>`。
2. `npm run package`，產生 `dist/leetcode-outlook-<版本>.zip`。
3. 到 Chrome Web Store Developer Dashboard 上傳 zip，貼上以上內容後送審。
