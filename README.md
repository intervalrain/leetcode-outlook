# LeetCode Outlook

[![Test](https://github.com/intervalrain/leetcode-outlook/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/intervalrain/leetcode-outlook/actions/workflows/test.yml)
[![Latest release](https://img.shields.io/github/v/release/intervalrain/leetcode-outlook)](https://github.com/intervalrain/leetcode-outlook/releases/latest)
[![License](https://img.shields.io/github/license/intervalrain/leetcode-outlook)](LICENSE)

把 LeetCode 題庫偽裝成 Outlook 收件匣的 Chrome / Edge 擴充功能（Manifest V3）。
做法參考 [threads-themes](https://github.com/letaidowaht/threads-themes)：開機時先隱藏原頁面，再自己渲染一套信件介面。

題庫就是收件匣，寫 code 就是回信：

![收件匣](docs/inbox.png)

提示以附件呈現，評測結果附上解題時間：

![評測結果與提示](docs/accepted.png)

深色主題與 Vim 模式：

![深色模式與 Vim](docs/dark-vim.png)

| LeetCode | Outlook 介面 |
| --- | --- |
| 題目列表 | 收件匣（未解 = 未讀、粗體藍字） |
| 已 AC / 嘗試過 | 寄件備份 / 草稿 |
| Easy / Medium / Hard | 「分類」資料夾 |
| Topic tags 分群 | 「標籤」資料夾：依題數排序，預設列前 12 個，「更多」展開全部；列表每封信也會標出前 3 個標籤 |
| Daily Challenge | 「每日挑戰」資料夾 + 工具列按鈕，該題在列表中以紅旗標幟 |
| 題目敘述 | 信件內文，Topic tags = 類別標籤 |
| Hints | 信件附件「提示 1.txt」…，點一下展開，預設收起不劇透 |
| 寫 code | 內嵌回覆視窗：CodeMirror 6 編輯器，VS Code 配色與快捷鍵，草稿自動存在 localStorage |
| 篩選 / 排序 | 列表右上「篩選」：狀態、難度（可複選）、標籤（可複選，需全部符合）、隱藏 Premium；排序依編號、難度、通過率（正反向）或標題。會記住設定 |
| 深色 / 淺色 | 頂列右側的太陽 / 月亮按鈕即時切換，不用重新整理 |
| 解題計時 | 工具列右側的碼錶：打開題目自動開始，每題分開累計；可暫停、歸零。Accepted 時停止，用時寫在 Judge 回信裡 |
| 切換原始外觀 | 懸浮按鈕（類似 iPhone 的 AssistiveTouch）：點一下在 Outlook 與 LeetCode 原始外觀之間切換；可拖曳，會貼齊左右邊並記住位置 |
| 自訂測資 | 主旨與編輯器之間的附件「測資.txt」：點開後是預填的題目範例，可自由修改，改過會標示「已編輯」，「測試」用它執行；每題分開記住，按「還原範例」復原。提交失敗時，Judge 回信中的「加入我的測資」會把失敗的測資加進來 |
| 歷次提交 | 編輯器上方的「顯示較早的郵件」：點開才載入，由舊到新列出以前的提交，點一筆可看程式碼，也可載入編輯器接著修改；一次 20 筆，可再載入更早的 |
| Run / Submit | 「測試」/「傳送」，Judge 結果以回信出現在對話串 |

## 安裝

1. 從 [Releases](../../releases) 下載 zip 並解壓縮到固定的資料夾（或直接 clone 這個 repo）。
2. 打開 `chrome://extensions`（Edge：`edge://extensions`），開啟「開發人員模式」。
3. 「載入未封裝項目」，選這個資料夾。
4. 登入 leetcode.com（或 leetcode.cn），打開 `/problemset/` 或任一 `/problems/<slug>/`。

載入不需要 build：編輯器已預先打包成 `src/vendor/editor.bundle.js`。
只有修改 `editor/editor.js` 時才需要重新打包：`npm ci && npm run build`（esbuild，幾十毫秒）。

## 快捷鍵

介面：

- `Ctrl/⌘ + Enter`：傳送（Submit）　`Ctrl/⌘ + '`：測試（用「測資」欄位的內容 Run）
- Vim 模式：`Esc` 只給 Vim 用，老闆鍵改為 `:q`（再按 `Esc` 回來）
- `Esc`：依序關閉篩選選單／編輯器的搜尋或補全 → 離開編輯器 → 切換「老闆鍵」空白收件匣

編輯器（與 VS Code 相同）：

| 操作 | 快捷鍵 |
| --- | --- |
| 多游標：選取下一個相同字 / 全部相同字 | `Ctrl+D` / `Ctrl+Shift+L` |
| 多游標：加在上一行 / 下一行 | `Ctrl+Alt+↑` / `Ctrl+Alt+↓` |
| 多游標：滑鼠 / 欄選取 | `Alt+Click` / `Shift+Alt+拖曳` |
| 移動行 / 複製行 | `Alt+↑↓` / `Shift+Alt+↑↓` |
| 刪除行 / 選取行 | `Ctrl+Shift+K` / `Ctrl+L` |
| 切換註解 | `Ctrl+/` |
| 縮排 / 反縮排 | `Tab`、`Ctrl+]` / `Shift+Tab`、`Ctrl+[` |
| 摺疊 / 展開 | `Ctrl+Shift+[` / `Ctrl+Shift+]` |
| 尋找 / 取代 | `Ctrl+F` / `Ctrl+H`（Mac 為 `⌘+Alt+F`） |
| 觸發補全 | `Ctrl+Space`，Mac 也可用 `⌥+I`（打字時也會自動提示文件中出現過的字與語言關鍵字，可在「檢視」分頁關閉） |
| 復原 / 重做 | `Ctrl+Z` / `Ctrl+Shift+Z`、`Ctrl+Y` |

另有：語法高亮（LeetCode 全部語言，含 C++、C#、Go、Rust、Kotlin、SQL…）、行號、目前行高亮、括號配對、自動補括號、輸入時自動縮排、相同字高亮。

## 設定（點瀏覽器工具列的擴充功能圖示）

啟用/停用、分頁偽裝（標題與圖示）、Esc 老闆鍵、主題（跟隨系統/淺色/深色）、語言（跟隨瀏覽器/繁體中文/English）。另有編輯器的自動補全與 Vim 模式開關，在介面的「檢視」分頁也能切換。主題與編輯器設定即時套用，其他變更會自動重新整理分頁。

## 架構

```
editor/editor.js CodeMirror 6 設定（VS Code 配色、快捷鍵、語言對照），打包成 src/vendor/editor.bundle.js
src/settings.js  設定預設值與讀寫（content script 與 popup 共用，唯一一份）
src/i18n.js      所有介面文字，中英文各一份；新增文字時兩種語言都要加
src/boot.js      document_start 同步執行：讀 localStorage 快取，在 <html> 加 class，避免原頁面閃現
src/api.js       LeetCode 自家端點：/api/problems/all/、/graphql/（題目、標籤、每日挑戰）、interpret_solution、submit、check 輪詢
src/ui.js        純函式渲染（資料 → HTML 字串），題目內容會先 sanitize
src/timer.js     每題碼錶（localStorage），不碰 DOM
src/switch.js    懸浮切換按鈕：拖曳、貼邊、記住位置，兩種外觀下都會載入
src/content.js   狀態、事件委派、路由（replaceState）、分頁偽裝
src/outlook.css  樣式；隱藏原頁面的規則掛在 html.lco-on 底下
```

所有請求都是同源呼叫 LeetCode 本身，使用你已登入的 session，不會送到其他地方。

## 測試

需要 Node.js 24：

```
npm ci
npm test
```

測試使用假的 LeetCode 回應，不需要帳號，也不會連到 LeetCode。`npm test` 也會檢查 `src/vendor/editor.bundle.js` 是否與 `editor/editor.js` 一致。
每個 PR 都會在 GitHub Actions 執行同樣的測試，並確認能打包。

## 貢獻流程 / Contributing

從挑選 issue 到合併的完整步驟 / The full guide: [CONTRIBUTING.md](CONTRIBUTING.md)

本專案採用 [GitHub Flow](https://docs.github.com/en/get-started/using-github/github-flow)，`main` 是唯一的長期分支。

1. 從 `main` 開一個短期分支，命名為 `<類型>/<issue 編號>-<簡短說明>`，例如 `feat/12-custom-test-cases`、`fix/34-timer-reset`。
2. 一個 PR 只處理一張 issue，並附上對應的測試；只改文件時不需要測試。
3. 對 `main` 發 PR，以 squash 合併成一個 commit。
4. 版本號為 `{major}.{minor}.{fix}`，以 tag 發布；第三碼只用於修正。

每個 PR 都會執行兩項檢查，都通過且所有 review 對話都已解決才能合併：

- `test`：執行測試並確認能打包。
- `rules`：檢查分支名稱、連結的 issue（`Closes #12`）、PR 範本是否填寫，以及是否附上測試（只改文件或版本號的 PR 不需要）。不符合時 bot 會要求修改並列出修正方法，修好後自動撤回。

`main` 上已有未完成的功能時，hotfix 的步驟（以 v0.5.0 → v0.5.1 為例）：

1. 從最新的 release tag 開分支：`git switch -c fix/34-timer-reset v0.5.0`。
2. 修正並附上測試，更新 `manifest.json`、`package.json` 與 `CHANGELOG.md` 的版本，執行 `npm ci && npm test`。
3. 在這個分支的 commit 加上 tag `v0.5.1` 並發布，不包含 `main` 上未完成的功能。
4. 把 `main` 合併進這個分支並解決衝突，再對 `main` 發 PR，讓修正回到 `main`。

例外：v0.4.1 以前的版本沒有測試，也沒有發布用的 workflow。從這些版本做 hotfix 時，第 2 步改為手動確認，第 3 步要自行執行 `npm run package` 並建立 GitHub Release，測試則在第 4 步合併 `main` 之後補上。

This project follows [GitHub Flow](https://docs.github.com/en/get-started/using-github/github-flow). `main` is the only permanent branch.

1. Create a short-lived branch from `main`, named `<type>/<issue number>-<short description>`, such as `feat/12-custom-test-cases` or `fix/34-timer-reset`.
2. Cover one issue per pull request, and include its tests. Changes to documentation alone need none.
3. Open the pull request against `main`. It is squashed into a single commit when merged.
4. Versions are `{major}.{minor}.{fix}` and are released from tags. The third number is only for fixes.

Two checks run on every pull request. It can be merged only when both pass and all review conversations are resolved:

- `test`: runs the tests and builds the package.
- `rules`: checks the branch name, the linked issue (`Closes #12`), the completed template and the included tests (not needed when only documentation or the version number changes). If a rule is broken, a bot requests changes and explains how to fix it. It withdraws the request once every rule is met.

If `main` already has unfinished features, make a hotfix like this (from v0.5.0 to v0.5.1):

1. Branch from the latest release tag: `git switch -c fix/34-timer-reset v0.5.0`.
2. Fix the bug with a test, update the version in `manifest.json`, `package.json` and `CHANGELOG.md`, and run `npm ci && npm test`.
3. Tag that commit `v0.5.1` and release it, without the unfinished features on `main`.
4. Merge `main` into the branch, resolve any conflicts, and open a pull request against `main` to bring the fix back.

Exception: v0.4.1 and earlier have no tests and no release workflow. For a hotfix from one of them, check the fix by hand in step 2, run `npm run package` and create the GitHub Release yourself in step 3, and add the test in step 4, after merging `main`.

## 發布新版

1. 更新 `manifest.json`、`package.json` 的版本號，並在 `CHANGELOG.md` 加上 `## <版本> (<日期>)` 段落，合併到 `main`。
2. 在該 commit 加上 tag 並推送：`git tag v<版本> && git push origin v<版本>`。

GitHub Actions 會執行測試、打包，並發布附有 zip 的 GitHub Release，內容取自 `CHANGELOG.md` 的該版本段落。測試失敗、缺少該段落，或 tag 與兩個檔案的版本不符時，不會發布任何東西。
`npm run package` 可在本機產生同樣的 `dist/leetcode-outlook-<版本>.zip`。

## 隱私與聲明

不蒐集任何資料，詳見 [PRIVACY.md](PRIVACY.md)。

這是獨立開發的非官方作品，與 LeetCode、Microsoft 無關，亦未獲其授權或背書。LeetCode 與 Outlook 為其各自所有者的商標。

## 已知限制

- 計時：換題、關分頁、老闆鍵、電腦睡眠時不計；切到其他分頁仍會繼續計（查資料也算解題時間）。同一題同時開在兩個分頁時，以最後寫入的為準。
- 編輯器用 CodeMirror 6 而不是 Monaco：體積約 1 MB（Monaco 4 MB 起跳且需要 Web Worker），快捷鍵與配色對齊 VS Code，但沒有 IntelliSense 型別推論，補全只有關鍵字與文件內出現的字。
- 標籤：題目列表 API 不含標籤，改從 GraphQL 題目清單抓。伺服器每頁上限 100 題，第一次要約 45 個請求（幾秒），之後快取在 localStorage 7 天；抓到前列表照常可用。
- LeetCode 若更改內部 API，`api.js` 需要跟著調整；UI 不依賴 LeetCode 的 DOM 結構。
- 只在 `/problemset*` 與 `/problems/*` 生效；比賽、討論區等頁面維持原樣。
- 按瀏覽器「上一頁」會離開整個介面（刻意用 replaceState，避免喚醒 Next.js 的路由）。

## 授權

[MIT](LICENSE)。內含的第三方套件授權見 [src/vendor/LICENSES.txt](src/vendor/LICENSES.txt)。
