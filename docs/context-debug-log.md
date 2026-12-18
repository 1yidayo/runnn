# Runnn 脈絡除錯與合約修正紀錄（Context & Contract Debug Log）

> **目的**：記錄專案開發與 AI 協作過程中，實際發生的**架構偏離、資料合約衝突或測試漏洞**，以及透過**重構合約、修正系統規範（Context）與自動化驗證**將專案導回正軌的完整歷程。

---

## 案例一：Firestore 巢狀陣列契約衝突（導致雲端同步全面停擺）

* **相關 Commit**：`819d3e4`、`36a7246`、`2f0aa5c`
* **相關驗收標準**：AC-10-18、AC-10-19
* **發生現象（AI 偏離／架構盲點）**：
  * 初期實作 GPS 路線紀錄時，AI 沿用常見前端慣例，將 `RunRecord.route` 設計成二維座標陣列 `[[lat, lng], ...]`。
  * 在本機 `localStorage` 模式與僅 mock Firebase 的單元測試下完全看不出異常，但實際寫入 Cloud Firestore 時，Firestore 直接拋出 `Nested arrays are not supported`，造成任何含有 GPS 路線的紀錄都無法同步至雲端。
* **根因分析（Context 與合約缺口）**：
  1. 系統規範中未明確寫出 Firestore 禁止巢狀陣列的資料庫限制。
  2. 雲端同步測試未對真實 Firestore Emulator 驗證，導致合約不合規在前期未被攔截。
* **合約重構與 Context 修正**：
  1. **重構資料模型合約**：在 `src/data.ts` 定義 `RoutePoint = { lat: number; lng: number }`，全面改以物件陣列儲存 GPS 路線。
  2. **建立向下相容轉換契約**：在 `readRoutePoint()` 中相容舊版 `[lat, lng]` 格式，讀到時標記 `repaired`，並走既有「先寫入不可竄改備份（本機 `runnn-backups` + 雲端 `users/{uid}/backups`）→ 再轉換覆寫」流程；若雲端備份失敗則中止覆寫。
  3. **回寫系統規範**：將「`RoutePoint` 嚴禁巢狀陣列」與「雲端同步必須跑真實 Firestore Emulator 測試」正式寫入 `.github/copilot-instructions.md` 與 `.github/skills/runnn-final-check/SKILL.md`。
* **驗證結果**：
  * 新增 `tests/cloud-sync.emulator.test.ts`（對真實 Firestore + Auth Emulator 測試）：對照組重現舊格式報錯 `Nested arrays are not supported`，新格式 500 個座標點逐點寫入與讀回 100% 一致，舊格式轉換與重複開啟不重複備份皆通過驗證。

---

## 案例二：異常資料靜默丟棄風險 → 建立不可竄改備份與三階段合約

* **相關 Commit**：`adc0659`、`cb0a639`
* **相關驗收標準**：AC-10-5、AC-10-6、AC-10-12 ～ AC-10-17
* **發生現象**：
  * 持久化資料（`localStorage` 或 Firestore）若因舊版本或外部損毀出現型別錯誤（如數字字串、負數距離、非法座標），單純覆蓋或丟棄會造成使用者跑步紀錄永久遺失。
* **合約重構與 Context 修正**：
  1. **確立三階段資料防禦合約**（`src/data.ts`、`src/backup.ts`）：
     * **先備份**：偵測異常時，在覆寫主資料前同步寫入獨立的本機備份區（`runnn-backups`）與雲端備份集合（`users/{uid}/backups/{backupId}`）。
     * **可無損則修復**：如數字字串轉數值、時間戳轉 ISO、舊路線陣列轉 `{ lat, lng }`。
     * **不可推測則排除**：如負數、`NaN`、無效日期直接排除並記錄原因。
  2. **安全規則鎖定不可變性**：在 `firestore.rules` 明確限制 `users/{userId}/backups/{backupId}` 只允許本人 `read, create`，`update, delete` 一律為 `false`（AC-10-17），並將 `payload` 序列化為 JSON 字串避免異常值寫入失敗。
  3. **寫入系統規範**：於 `.github/copilot-instructions.md` 固化此流程，避免後續 AI 修改資料載入邏輯時繞過備份。
* **驗證結果**：
  * 單元測試（`src/backup.test.ts`、`src/data.test.ts`）與 Firestore 安全規則測試驗證「不可更新／刪除備份」、「損毀備份區原文移至 `runnn-backups-unreadable`」皆通過。

---

## 案例三：防止 AI 產出繞過型別檢查與測試防線（靜態約束與 CI 守門）

* **相關 Commit**：`4ff95a1`、`cb0a639`、`0adacb8`
* **發生現象**：
  * AI 在修 Bug 或補測試時，常傾向使用 TypeScript `any` 繞過型別錯誤、用 `.skip`/`.only` 或註解掉測試讓測試變綠，或是遇到時鐘相關的 flaky 測試（AC-10-2）就想靠 retry 掩蓋。
* **合約重構與 Context 修正**：
  1. **強化靜態 Lint 規則（`.oxlintrc.json`）**：將 `typescript/no-explicit-any`、`vitest/no-disabled-tests`、`vitest/no-focused-tests`、`vitest/no-commented-out-tests` 全部設為 `"error"`。
  2. **修正 Flaky 根因**：追查 AC-10-2 偶發失敗為時鐘測試問題並從根因修正，不靠 retry 掩飾。
  3. **自動化檢核與 CI 鎖定**：建立 `.github/skills/runnn-final-check/SKILL.md`、`.github/copilot-instructions.md` 與 `.github/workflows/ci.yml`，強制每次合併前執行 `lint`、`build`、`test`、`test:rules`、`test:e2e`。
* **驗證結果**：
  * 全專案 0 個 `any`、0 個跳過／註解測試，Lint、Build、單元／元件、Emulator 與 E2E 測試全數通過。
