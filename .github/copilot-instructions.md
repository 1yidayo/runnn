# Runnn 專案系統級開發規範（Copilot Instructions）

> **角色定位**：本文件為 Runnn 專案的全域脈絡與架構合約規範（Single Source of Truth），所有 AI 輔助開發與跨領域協作皆須嚴格遵守。

---

## 1. 專案技術棧與架構約束

* **前端框架**：React 19 + TypeScript 7 + Vite 8（純前端 SPA）。
* **雲端後端**：Firebase Authentication（Anonymous 匿名登入）+ Cloud Firestore（使用 `firebase/firestore/lite`）。
* **雙模式降級約束**：
  * 當 `.env.local` 完整提供 `VITE_FIREBASE_API_KEY`、`VITE_FIREBASE_AUTH_DOMAIN`、`VITE_FIREBASE_PROJECT_ID`、`VITE_FIREBASE_APP_ID` 時，啟用 Firebase 雲端同步模式（`firebaseEnabled === true`）。
  * 缺少任一環境變數時，必須無縫降級為 `localStorage` 本機模式，不可拋出未捕獲錯誤導致白畫面（AC-00-1）。
* **程式碼位置約束**：
  * 全域型別定義與資料正規化：`src/data.ts`
  * 本機異常備份與匯出邏輯：`src/backup.ts`
  * Firebase 驗證與雲端讀寫介面：`src/firebase.ts`
  * Firestore 安全規則：`firestore.rules`
  * 驗收標準（Given-When-Then AC）：`docs/acceptance-criteria.md`
  * 介面與資料合約：`docs/api-contract.md`
  * 脈絡除錯紀錄：`docs/context-debug-log.md`

---

## 2. 全域資料模型與不可違反的合約

所有共享型別皆以 `src/data.ts` 為準，**禁止在元件或其他模組自行重複定義或私自擴充未經合約核准的欄位**。

### 2.1 GPS 路線點（`RoutePoint`）— 嚴禁巢狀陣列
* **唯一合法寫入格式**：`RoutePoint = { lat: number; lng: number }`（物件陣列 `RoutePoint[]`）。
* **禁止事項**：Cloud Firestore **不支援陣列內的陣列**（Nested arrays），嚴禁將路線存為 `[number, number][]`。
* **向下相容**：讀取外部資料（`localStorage` 或 Firestore）時，必須透過 `normalizeAppDataWithReport()` 處理；若遇到舊版 `[lat, lng]` 格式，應自動轉為 `{ lat, lng }` 並標記為 `repaired` 以觸發備份流程（AC-10-18、AC-10-19）。

### 2.2 異常資料處理三階段原則（備份 → 修復 → 排除）
從 `localStorage` 或 Firestore 載入的資料一律視為不可信任輸入：
1. **先備份再覆寫**：偵測到 `repaired` 或 `rejected` 的紀錄時，**必須先同步寫入本機備份區**（`runnn-backups`，透過 `appendLocalBackup`）及雲端備份集合（`users/{uid}/backups/{backupId}`，透過 `backupCloudData`），確認備份成功後才能覆寫修正後的資料（AC-10-13、AC-10-14、AC-10-15）。
2. **可無損轉換才修復**：如數字字串轉有限非負數、時間戳轉 ISO 字串、舊座標陣列轉物件、移除非座標元素（AC-10-6）。
3. **無法得知正確值則排除**：如負數距離／時間、`NaN`、`Infinity`、無法解析的日期，不得臆測補值，必須排除該筆並保留原文於備份（AC-10-12）。
4. **冪等備份**：重複開啟 App 時，同一批異常簽章不可重複建立備份。

### 2.3 Firestore 路徑與權限邊界（`firestore.rules`）
* 使用者主資料：`users/{userId}/appData/main` — 僅限 `request.auth != null && request.auth.uid == userId` 讀寫，**嚴禁跨使用者讀取或寫入**（AC-10-11）。
* 異常資料備份：`users/{userId}/backups/{backupId}` — 僅限本人 `read, create`；**`update` 與 `delete` 一律 `false`**，確保備份不可竄改（AC-10-17）。
* 備份 `payload` 欄位必須序列化為 JSON 字串（`JSON.stringify(entry.issues)`），避免原始異常內容含有 Firestore 不支援的型別（如巢狀陣列、`undefined`）導致備份寫入失敗。

---

## 3. 命名規範與程式碼品質約束

* **檔案命名**：
  * React 元件採 `PascalCase.tsx`（如 `App.tsx`）；工具與資料模組採 `camelCase.ts`（如 `data.ts`、`backup.ts`、`firebase.ts`）。
  * 單元／元件測試命名為 `*.test.ts` 或 `*.test.tsx`；Emulator 測試置於 `tests/*.emulator.test.ts`；E2E 測試置於 `e2e/*.spec.ts`。
* **型別與靜態檢查（`.oxlintrc.json` 強制執行）**：
  * `typescript/no-explicit-any: "error"` — **嚴禁使用 `any`**，未知外部輸入一律使用 `unknown` 並做型別收斂。
  * `react/rules-of-hooks: "error"` — 遵守 React Hooks 呼叫規則。
  * `vitest/no-disabled-tests`、`vitest/no-focused-tests`、`vitest/no-commented-out-tests` 皆為 `"error"` — **嚴禁使用 `.skip`、`.only` 或註解掉失敗測試來讓 CI 通過**。
* **配速計算一致性**：配速必須由 `formatPace(km, seconds)` 統一計算（顯示時間 ÷ 四捨五入至小數點後兩位的顯示距離），距離為 0 時回傳 `'--'`，確保距離、時間、配速三者一致（AC-08-1、AC-10-1）。

---

## 4. 測試與驗收流程約束

1. **AC 驅動**：任何新增或變更的功能，須先對齊 `docs/acceptance-criteria.md` 的 Given-When-Then 條目，再撰寫對應測試。
2. **真實 Emulator 驗證**：涉及雲端同步、Firestore 安全規則與舊格式轉換的測試，**不得僅以 mock Firebase 取代**，必須透過 `npm run test:rules` 對真實 Firestore + Auth Emulator 執行驗證。
3. **不可靠（Flaky）測試禁止用 retry 掩蓋**：須追查根因（如系統時鐘與假時間不同步）並修正測試或實作本身。
4. **合併前完整檢核**：變更完成後須依 `.github/skills/runnn-final-check/SKILL.md` 執行 `.\scripts\check.ps1`（涵蓋 `lint`、`build`、`test`、`test:rules`、`test:e2e`），全數通過方可合併。
