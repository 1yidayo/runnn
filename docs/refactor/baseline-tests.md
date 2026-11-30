# 重構前測試基準線（Baseline）

- 測試對象：`main` @ `9c87d8b`（Merge pull request #18），分支 `refactor/baseline`
- 執行日期：2026-11-30
- 執行環境：Windows 11 本機、Node（`npm`）；CI 為 GitHub Actions `ubuntu-latest`

## 本機執行結果

| 項目 | 指令 | 結果 | 耗時 |
|---|---|---|---|
| Lint（oxlint） | `npm run lint` | ✅ 0 error（有 warning，不擋 CI） | 7 秒 |
| 型別檢查＋建置 | `npm run build` | ✅ 成功 | 10 秒 |
| 單元／元件測試（Vitest） | `npm test` | ✅ 5 個檔案、**161 通過／0 失敗** | 38 秒 |
| Firestore 規則測試（Emulator） | `npm run test:rules` | ✅ 2 個檔案、**18 通過／0 失敗** | 33 秒 |
| E2E 測試（Playwright） | `npm run test:e2e` | ⚠️ **6 項全數無法執行**（環境問題，見下方） | 72–107 秒 |

### E2E 本機失敗原因（環境問題，非程式錯誤）

6 項都在「啟動瀏覽器」這一步就失敗，錯誤是 `browserType.launch: spawn UNKNOWN`：Windows 不讓 Playwright 啟動 `chrome-headless-shell.exe`（檔案存在，疑似被系統安全性設定擋下）。測試程式還沒開始執行，所以不代表功能有問題。**依指示不自行修正**，改以 CI 結果作為 E2E 基準。

## CI 執行結果（同一個 commit `9c87d8b`，push 到 main 時觸發）

| Job | 結果 | 完成時間（UTC） |
|---|---|---|
| Lint & type-check | ✅ success | 2026-11-30 02:55:59 |
| Unit & component tests | ✅ success | 2026-11-30 02:56:02 |
| E2E tests（6 項） | ✅ success | 2026-11-30 02:56:10 |
| Firestore rules tests (emulator) | ✅ success | 2026-11-30 02:56:20 |

紀錄：https://github.com/1yidayo/runnn/actions/runs/46343837013

## 測試覆蓋觀察

- 核心功能（US-01～US-17 已排入的 AC）都有對應測試：`src/App.test.tsx` 74 個案例依 User Story 分組，另有 `data`／`backup`／`firebase` 單元測試、Firestore 規則測試與 E2E 完整資料流。
- **沒有測試保護的地方**：總覽頁的「連續跑步 4 天」「比上週多 12%」「Lv. 4」「第 2 週」等數字是寫死的，沒有 AC 也沒有測試（見重構報告項目 4）。

## 需要備份的資料

本專案沒有伺服器端資料庫檔案，資料存在兩個地方：

1. **瀏覽器 localStorage**：`runnn-data`（App 資料）、`runnn-backups`（異常紀錄備份）、`runnn-backups-unreadable`。Demo 用的瀏覽器請先在「個人檔案 → 匯出資料備份」匯出，或用開發者工具複製這三個 key。
2. **Firebase Firestore**（有設定 `VITE_FIREBASE_*` 時）：`users/{uid}/appData/main` 與 `users/{uid}/backups/*`。重構前建議用 Firebase Console 匯出，或至少確認測試用帳號的資料可重建。
