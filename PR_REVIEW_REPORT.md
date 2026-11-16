# PR 檢核卡 — `review/pr-four-gates` → `main`

> 審查日期：2026-11-16（第 3 輪，依產品負責人核准的「路線格式修改」更新）
> 標記：✅ 通過（原本就通過）　🔧 通過（已補上／已修正）　⏳ 等待中　❌ 未通過或無法自動處理（附原因）

## 四關總覽

| 關卡 | 結果 | 摘要 |
|---|---|---|
| 準備 | 🔧 通過 | 原始 `main...HEAD` 為空，改以整個 repo 為範圍；User Story 用使用者提供的 17 個；AC 補在 `docs/acceptance-criteria.md` |
| 第一關：User Story 與 AC | 🔧 通過（⏳ 待組員確認） | 18 節共 **88** 條 GWT AC（本輪新增 AC-10-18、AC-10-19）；每個 US 都有正常＋≥2 異常；9 條功能缺口標記「未排入此次 PR」 |
| 第二關：測試依 AC 撰寫 | 🔧 通過 | **79／79** 條可測 AC 都有測試；**185** 個測試（單元／元件 161、Emulator 18、E2E 6）；變異測試證實新測試有效 |
| 第三關：測試真實執行 | 🔧 本機通過／⏳ GitHub CI 待執行 | 本機全綠、Lint 0、Build 通過；**PR 尚未開立**：這台電腦的 `gh` 沒有登入（見 5-3），GitHub Actions 還沒觸發 |
| 第四關：綜合裁決 | 🔧 通過 | 上輪的 Firestore 巢狀陣列 bug 已依核准修正（路線改存 `[{ lat, lng }]`），Emulator 實測雲端同步恢復正常；無 `any`、Audit 0 |
| **合併裁決** | **[Request Changes]** | 只剩「AC 人工確認」與「GitHub CI 結果」兩項等待中，見第 6 節 |

本輪 commit（`git log --oneline main..HEAD`，新→舊，第 1 筆為本輪新增；本報告的更新為其後一筆）：

```
36a7246 review: 第2關 - 路線改存 [{ lat, lng }]、讀取相容舊格式（先備份再轉換）、AC-10-18／10-19 與 Emulator 同步測試
819d3e4 review: 第4關 - 更新 PR 檢核卡（第 2 輪：7 項決定處理狀況、flaky 根因、巢狀陣列契約問題）
cb0a639 review: 第2關 - 舊紀錄備份→修復→排除、AC-00-1 對應、修正 flaky 時鐘測試
adc0659 review: 第1關 - 依產品負責人決定更新 AC（備份/修復/排除、App 啟動、未排入項目）
8dfe65a review: 第4關 - 補上 PR 檢核卡報告 PR_REVIEW_REPORT.md
f3aaa53 review: 第4關 - 依賴套件於 semver 範圍內安全升級
4ff95a1 review: 第3關 - 補上 CI workflow 與 Oxlint 規則（禁止 any、skip、only、註解測試）
8bc613b review: 第2關 - 依 AC 補齊單元/元件/規則/E2E 測試並修正實作 bug
09a4430 review: 第1關 - 改以使用者提供的 17 個 User Story 重寫 AC
73b83d8 review: 第1關 - 補 US-04 第 2 個異常情境 AC-04-4
474c44c review: 第1關 - 補上 User Story 總覽表
f978ed4 review: 第1關 - 補上 User Story 與 GWT 格式 AC（AI 草擬，待人工確認）
```

### 本輪：產品負責人核准的路線格式修改

| # | 要求 | 狀況 | 證據 |
|---|---|---|---|
| R1 | 寫入改用 `[{ lat, lng }]` 格式 | 🔧 完成 | `RoutePoint = { lat, lng }`（[src/data.ts:6](src/data.ts#L6)）；GPS 記錄、距離計算、路線圖全部改用物件（[src/App.tsx](src/App.tsx) `watchPosition`、`haversine`、`RunPage`） |
| R2 | 讀取相容舊的巢狀陣列；讀到就自動轉換，轉換前先走現有備份機制 | 🔧 完成 | `readRoutePoint`（[src/data.ts](src/data.ts)）把 `[lat, lng]` 轉成 `{ lat, lng }`，並把該筆紀錄回報為「已修復」→ 由既有流程**先**寫入本機 `runnn-backups`／雲端 `users/{uid}/backups`，**再**覆寫成新格式（AC-10-13、10-14、10-15 的機制原封不動沿用） |
| R3 | 新增 AC「有 GPS 路線的紀錄能成功同步到 Firestore，讀回的路線與原始資料一致」，並用 Firestore 模擬器寫測試（含舊格式轉換情境） | 🔧 完成 | AC-10-18（產品負責人指定敘述）、AC-10-19（舊格式轉換）；[tests/cloud-sync.emulator.test.ts](tests/cloud-sync.emulator.test.ts) 6 個測試，用**真正的** `src/firebase.ts` 對 Firestore＋Auth Emulator |
| R4 | 確認修改後 Firebase 模式的雲端同步恢復正常 | 🔧 本機 Emulator 確認 | 同一個 `saveCloudData`：舊格式 → `Nested arrays are not supported`（對照組，重現原本的停擺）；新格式 → 寫入成功，500 個點逐點讀回一致；App 層級：舊資料轉換後的下一次修改顯示「已同步 Firebase」（[src/App.firebase.test.tsx](src/App.firebase.test.tsx) AC-10-19） |
| — | AC 人工確認 | ⏳ 等待中 | 88 條 AC（含本輪 2 條）仍標「AI 草擬，待人工確認」，待你通知後移除 |

### 產品負責人前一輪 7 項決定的處理狀況

| # | 決定 | 狀況 | 證據 |
|---|---|---|---|
| 1 | push 分支、開 PR、CI 四個 job 全綠 | ⏳ 已 push；**開 PR 卡在 `gh` 未登入** | `git push` 成功（`origin/review/pr-four-gates` = `36a7246` 之後的報告 commit）。`gh auth status`：「You are not logged into any GitHub hosts」（Windows 與 WSL 都沒有登入資料）。改用 Git Credential Manager 裡的 GitHub 登入給 `gh` 用的嘗試被本機權限設定擋下，我沒有繞過 |
| 2 | 舊紀錄：先備份 → 修復 → 修不好才排除，補 AC 與測試 | 🔧 完成 | AC-10-5、10-6、10-12～10-17、12-3；本輪的舊路線轉換也走同一套機制 |
| 3 | 9 項未實作功能標為「未排入此次 PR」 | 🔧 完成 | AC 文件 9 個表格列＋9 個條目皆標記，無測試 |
| 4 | smoke.spec.ts 補 AC「App 能正常啟動並顯示首頁」 | 🔧 完成 | AC-00-1；[e2e/smoke.spec.ts:3](e2e/smoke.spec.ts#L3) |
| 5 | jsdom 不升級、@types/node 維持 24 | ✅ 照辦 | `package.json` 未變動這兩項 |
| 6 | 追查 AC-10-2 偶發失敗，若 flaky 則修正（不可 retry／skip） | 🔧 確認是 flaky，已修正 | 第 3 節 |
| 7 | AC 人工確認由組員進行 | ⏳ 等待中 | 見上表 |

---

## 1. 需求與 AC 審查（第一關）— 🔧 通過，⏳ 待組員確認

| 檢查項 | 結果 | 證據 |
|---|---|---|
| 每個 User Story 都有明確 AC | 🔧 | 17 個 US（使用者提供）＋共通 1 節，共 88 條 AC（[docs/acceptance-criteria.md](docs/acceptance-criteria.md)）；審查前為 0 條 |
| AC 為 Given-When-Then | 🔧 | 88／88 |
| 正常路徑＋至少 2 個異常 | 🔧 | 17／17 個 US 符合。共通節 AC-00-1 依指示只有一條（冒煙用途） |
| 輸入無效值 | 🔧 | AC-05-4、06-3、07-3、10-5、10-6、10-12、10-19、11-3、12-3 |
| 找不到資源 | 🔧 | AC-04-3、10-8、10-16（無備份）、12-2、13-3、16-2 |
| 權限不足 | 🔧 | AC-05-3（私人紀錄）、08-2（定位）、10-11（他人資料）、10-17（備份不可竄改） |
| 金額邊界 | ❌ 不適用 | 沒有金額。以距離／時間／讚數／進度／座標代替：0（AC-10-2、10-3）、負數（06-4、10-12）、上限（07-4、11-4、12-5、14-2、14-3）、座標 0／±90／±180（10-18） |
| 未排入此次 PR | 🔧 已標記 | AC-02-4、03-2、03-3、07-5、13-6、14-4、15-4、15-5、17-5 |

本輪新增的 AC（GWT 格式，狀態「AI 草擬，待人工確認」）：

| AC | 正常／異常 | 內容 |
|---|---|---|
| AC-10-18 | 正常 | **產品負責人指定**：有 GPS 路線的紀錄能成功同步到 Firestore，讀回的路線與原始資料一致（逐點：點數、順序、經緯度）；讀回後不被判為異常、不觸發備份 |
| AC-10-19 | 異常 | 路線是舊的 `[[lat, lng], ...]` → 先備份轉換前的原文（「已修復」）→ 轉成 `{ lat, lng }`；不合法的點移除；雲端備份失敗不寫回雲端；重開 App 不重複備份 |

---

## 2. 測試對齊度（第二關）— 🔧 通過

| 檢查項 | 結果 | 證據 |
|---|---|---|
| AC ↔ 測試一對一 | 🔧 | 79／79 條可測 AC 有測試，測試名稱開頭即 AC 編號；9 條「未排入此次 PR」無測試 |
| 對不到 AC 的測試 | 🔧 0 個 | 本輪新增的測試都以 AC-10-18／AC-10-19（或既有 AC-10-6、10-13）開頭 |
| 反向編造（照實作抄預期值） | 🔧 | 預期值來自 AC 與原始輸入（例如讀回路線直接和送出的路線比對，而不是和程式算出來的值比對） |
| 單元：邊界值 | 🔧 | 前一輪項目＋本輪：座標 0／±90／±180、空路線、單一點、500 個點、舊格式少一個值／多一個值 |
| 單元：型別防衛 | 🔧 | 前一輪項目＋本輪：路線點為字串、`null`、缺 `lng`、`lat` 是字串、NaN、Infinity、空陣列、多餘欄位（[src/data.test.ts](src/data.test.ts) AC-10-6、AC-10-19） |
| 單元：例外錯誤碼 | 🔧 | `permission-denied`（規則）、`Firebase 尚未完成設定`、本輪：`Nested arrays are not supported`（舊格式寫入的對照組） |
| E2E／整合：完整資料流 | 🔧 | 本機：瀏覽器 GPS → UI → localStorage → 重新整理讀回；本輪新增**舊路線 → 備份 → 轉換**。雲端：`src/firebase.ts` → 匿名登入 → Firestore 寫入 → 讀回逐點比對，並略過規則直接讀 Firestore 確認實際存的是物件陣列 |
| 回傳標準 Envelope | ❌ 不適用 | 沒有 HTTP API |
| 無虛無斷言／循環論證 | ✅ | 掃描結果 0 筆；變異測試證實斷言有效（下表） |

測試數量（本機實測）：

| 檔案 | 數量 | 對應 |
|---|---|---|
| [src/App.test.tsx](src/App.test.tsx) | 77 | US-01～US-17 元件層級（AC-10-1 改驗新路線格式） |
| [src/data.test.ts](src/data.test.ts) | 62（+13） | 修復／排除、**舊路線轉換**、配速、週起訖、舊資料相容 |
| [src/App.firebase.test.tsx](src/App.firebase.test.tsx) | 11（+3） | Firebase 模式：同步、失敗、雲端備份、**舊路線：本機／雲端先備份再轉換、備份失敗不寫回** |
| [src/backup.test.ts](src/backup.test.ts) | 7 | 本機備份區、匯出檔 |
| [src/firebase.test.ts](src/firebase.test.ts) | 4 | 未設定時的錯誤 |
| [tests/firestore.rules.test.ts](tests/firestore.rules.test.ts) | 12 | Emulator：資料與備份權限 |
| [tests/cloud-sync.emulator.test.ts](tests/cloud-sync.emulator.test.ts) | **6（新增）** | Emulator：AC-10-18 同步與讀回、AC-10-19 備份 → 轉換 → 同步 |
| [e2e/](e2e/) | 6（+1） | 真實瀏覽器流程（新增：舊路線轉換與備份） |
| **合計** | **185** | |

本輪的變異測試（故意放回錯誤，確認測試會失敗；全部已還原）：

| 注入的錯誤 | 結果 |
|---|---|
| GPS 寫入改回舊的 `[lat, lng]` | 5 個失敗 |
| 轉換舊格式但**不回報**（等於跳過備份直接覆寫） | 12 個失敗 |
| 舊格式的點直接丟掉、不轉換 | 12 個失敗 |
| 用舊格式呼叫 `saveCloudData`（Emulator） | 本來就是對照組：確認 Firestore 會拒絕（`Nested arrays are not supported`），證明測試打的是真的 Firestore |

前一輪的變異測試（GPS 距離 bug、規則改 `if true`、關掉數字字串修復、備份順序、`skip`／`only`／`any`）結果不變，見 commit `cb0a639` 的報告版本。

---

## 3. 測試執行真實性（第三關）— 🔧 本機通過，⏳ GitHub CI 待執行

| 檢查項 | 結果 | 證據 |
|---|---|---|
| CI workflow | 🔧 | [.github/workflows/ci.yml](.github/workflows/ci.yml)：`lint`、`unit`、`rules`、`e2e` 四個 job。本輪新的 Emulator 同步測試併入 `npm run test:rules`（同一個 `rules` job），所以仍是 4 個 job；`test:rules` 多開 Auth Emulator（匿名登入要用） |
| Linter | ✅ | Oxlint：0 warnings、0 errors（19 個檔案、135 條規則） |
| 型別檢查 | 🔧 | 新增 [tsconfig.emulator.json](tsconfig.emulator.json)：Emulator 測試會 import `src/`（含 Vite 的 `import.meta.env`），改用與 `src/` 相同的 bundler 解析；`npm run build`（`tsc -b`）涵蓋它 |
| 虛無斷言／被跳過的測試 | ✅ 0 筆 | 同前一輪，並由 Lint 強制 |
| retry 設定 | ✅ | 本輪沒有新增任何 retry |
| 成功／失敗情境斷言 | 🔧 | 成功：讀回 Firestore 的實際值逐點比對、直接讀 Firestore 原始文件；失敗：`Nested arrays are not supported` |
| **GitHub Actions 實際執行** | ⏳ | **PR 尚未開立**（`gh` 未登入，見 5-3），結果連結待補 |

### 本輪找到並修正的測試基礎設施問題：Emulator 測試檔互相清資料

| 項目 | 內容 |
|---|---|
| 現象 | 第一次跑時，新的同步測試有 2 個失敗：讀 Firestore 原始文件時拿到 `undefined` |
| 根因 | Vitest 預設**平行**執行測試檔。規則測試與同步測試共用同一個 Emulator 專案，規則測試的 `beforeEach` 會 `clearFirestore()`，把同步測試剛寫入的文件清掉。單獨執行同步測試時 100% 通過，證實是測試間互相干擾，不是 App 的問題 |
| 修正 | [vitest.rules.config.ts](vitest.rules.config.ts) 設 `fileParallelism: false`（依序執行）。沒有加 retry、沒有放寬斷言 |
| 驗證 | 修正後連跑 3 輪：18／18 ×3 |

### 本機實際執行（`36a7246`）

```
$ npm test                → Test Files 5 passed (5)   Tests 161 passed (161)
$ npm run test:rules      → Test Files 2 passed (2)   Tests 18 passed (18)（Emulator：firestore＋auth）
$ npx playwright test     → 6 passed
$ npm run build           → tsc -b（含 tsconfig.emulator.json）+ vite build：✓ built
$ npx oxlint              → Found 0 warnings and 0 errors.（19 files, 135 rules）
```

**環境備註**（不是 repo 的問題）：
- **更正上一輪的說法**：上一輪寫「佔用 8080 的是本機另一個專案的 Firestore Emulator（`demo-runsync`，不是本次審查啟動的）」。實際上那個程序是**我**在另一個專案（樂跑）跑 E2E 測試時啟動的。Windows 上 `emulators:exec` 結束時，Java 程序沒有跟著結束，一直佔著 8080。本輪我想結束它，被本機權限設定擋下，所以它仍在執行（PID 40596，11:24:05 啟動）。你可以在工作管理員結束這個 `java.exe`，或執行 `Stop-Process -Id 40596`。
- 因此本輪的 `test:rules` 用暫時的設定檔把 Emulator 換到 8085／9199 執行，跑完就刪除；repo 的 `firebase.json` 仍是 8080／9099。CI 是全新環境，不受影響。
- Oxlint 的原生 binary 被 Windows「智慧型應用程式控制」擋下，同前一輪改在 WSL Ubuntu（Linux Node 24）執行。

---

## 4. 綜合裁決（第四關）— 🔧 通過

| 檢查項 | 結果 | 證據 |
|---|---|---|
| API 路由 | ✅ 無變更 | 沒有 HTTP 路由 |
| `appData` 文件格式 | 🔧 **已核准的契約變更** | `RunRecord.route`：`[number, number][]` → `{ lat: number; lng: number }[]`。舊格式在讀取時自動轉換（先備份），所以舊資料不會遺失；其他欄位不變 |
| Firestore collection | ✅ 無新增 | 沿用 `users/{uid}/appData/main`、`users/{uid}/backups/{backupId}`；`firestore.rules` 本輪沒有變更 |
| **上輪的破壞性 bug：有 GPS 路線的資料無法同步到 Firestore** | 🔧 **已修正** | 見下方 |
| 沒有 `any` | ✅ | grep 0 筆＋Lint 強制 |
| `npm audit` | ✅ | 本輪沒有變更任何依賴套件 |

### 🔧 已修正：有 GPS 路線的資料無法同步到 Firestore

- **原因**（上一輪找到）：`route` 存成 `[[lat, lng], ...]`，Firestore 不接受陣列裡的陣列。只要有一筆有 GPS 路線的紀錄，之後每一次 `saveCloudData` 都會失敗（每次都送出全部紀錄），Firebase 模式的雲端同步整個停擺。
- **修正**：寫入一律存 `[{ lat, lng }]`；讀到舊格式時把那筆紀錄回報為「已修復」，由既有備份機制先保存原文，再轉換。
- **Emulator 實測**（[tests/cloud-sync.emulator.test.ts](tests/cloud-sync.emulator.test.ts)，`src/firebase.ts` 原封不動，沒有 mock）：
  ```
  ✓ AC-10-18 寫入成功，讀回的路線逐點完全相同（數值、順序、點數）            ← 500 個點
  ✓ AC-10-18 Firestore 裡實際存的是「物件陣列」[{ lat, lng }]，存在登入者自己的文件
  ✓ AC-10-18 邊界：空路線、單一點、極端座標（0、±90、±180）都能同步並原樣讀回
  ✓ AC-10-18 連續同步（新增第二筆紀錄）不會失敗，兩筆路線都正確
  ✓ AC-10-18 對照：舊的巢狀陣列格式 [lat, lng] 寫不進 Firestore            ← Nested arrays are not supported
  ✓ AC-10-19 原始內容先寫入雲端備份，轉換後的資料同步成功，讀回的路線與原本的點一致
  ```
- **舊資料在哪裡**：因為 Firestore 本來就寫不進巢狀陣列，舊格式只可能存在使用者的**本機** `localStorage`。這些使用者下次開 App 時，本機資料會先備份、再轉換；之後的第一次修改就會成功同步上雲（[src/App.firebase.test.tsx](src/App.firebase.test.tsx) AC-10-19 第 1 個測試）。雲端讀到舊格式的路徑也一併處理（例如有人用後台工具寫入），同樣先寫入雲端備份才寫回。
- **還沒驗證的部分**：以上都是在 Emulator 上確認；沒有對正式的 Firebase 專案實際操作。

---

## 4.5 補齊清單（本輪新增／修改的檔案）

| 檔案 | 新增／修改 | 原因 |
|---|---|---|
| [src/data.ts](src/data.ts) | 修改 | `RoutePoint` 型別；`readRoutePoint`：新格式直接用、舊格式轉換並回報、多餘欄位移除並回報 |
| [src/App.tsx](src/App.tsx) | 修改 | GPS 點、`haversine`、路線圖改用 `{ lat, lng }` |
| [docs/acceptance-criteria.md](docs/acceptance-criteria.md) | 修改 | 新增 AC-10-18、AC-10-19 |
| [tests/cloud-sync.emulator.test.ts](tests/cloud-sync.emulator.test.ts) | 新增 | AC-10-18、AC-10-19 的 Emulator 測試 |
| [src/data.test.ts](src/data.test.ts) | 修改 | AC-10-19 單元測試；AC-10-6 路線案例改用新格式 |
| [src/App.firebase.test.tsx](src/App.firebase.test.tsx) | 修改 | AC-10-19：本機／雲端先備份再轉換、備份失敗不寫回 |
| [src/App.test.tsx](src/App.test.tsx) | 修改 | AC-10-1 預期路線改為新格式 |
| [e2e/run-flow.spec.ts](e2e/run-flow.spec.ts) | 修改 | 路線改新格式；新增 AC-10-19 瀏覽器流程 |
| [package.json](package.json) | 修改 | `test:rules` 多開 Auth Emulator |
| [firebase.json](firebase.json) | 修改 | Auth Emulator port 9099 |
| [vitest.rules.config.ts](vitest.rules.config.ts) | 修改 | 納入 `*.emulator.test.ts`；測試檔依序執行 |
| [tsconfig.emulator.json](tsconfig.emulator.json)、[tsconfig.json](tsconfig.json)、[tsconfig.node.json](tsconfig.node.json) | 新增／修改 | Emulator 測試的型別檢查 |
| `PR_REVIEW_REPORT.md` | 修改 | 本報告 |

---

## 5. 待人工決定

| # | 事項 | 狀態 |
|---|---|---|
| 5-1 | **88 條 AC 的人工確認** | ⏳ 組員確認中；完成後通知我移除「AI 草擬，待人工確認」。本輪請特別確認：AC-10-19 把舊路線轉換歸類為「已修復」（會產生一筆備份），以及新格式多出的欄位（例如高度）會被移除 |
| 5-2 | Firestore 巢狀陣列 bug | ✅ 已決定並完成：改成 `[{ lat, lng }]`，在本 PR 處理 |
| 5-3 | **開 PR 與 GitHub Actions 結果** | ⏳ 這台電腦的 `gh` 沒有登入。請執行 `gh auth login` 登入有 `1yidayo/runnn` 寫入權限的帳號，我會開 PR、等 4 個 job 跑完，把連結補進第 3 節 |
| 5-4 | 9 條功能缺口 | ✅ 已決定：未排入此次 PR |
| 5-5 | jsdom／@types/node | ✅ 已決定：不升級 |
| 5-6 | 多餘測試 | ✅ 已決定：smoke 保留並對應 AC-00-1 |

其他觀察（沒有對應的 AC，本次沒改）：
- 寫入 `localStorage` 時沒有處理容量不足（QuotaExceeded），路線點累積多了可能讓 App 崩潰（[src/App.tsx](src/App.tsx) 寫回 `runnn-data` 的 effect）。
- Firebase 模式下，雲端資料載入完成前做的修改不會同步上雲，載入後還可能被雲端資料蓋掉。
- 整份資料存在單一 Firestore 文件，上限 1 MiB。一個 `{ lat, lng }` 點約 30～40 bytes，約 2～3 萬個點就會碰到上限；GPS 大約每 1～3 秒一點，相當於累積 8～25 小時的跑步紀錄，屆時雲端同步會再次失敗。不影響本輪修正，但建議之後排入（例如路線另存子文件或壓縮）。

---

## 6. 合併裁決：**[Request Changes]**

程式碼與本機檢查已全部完成並通過，剩下的都是「等待中」的項目，不能 Approve：

1. **完成 AC 人工確認**（5-1）：組員逐條確認 [docs/acceptance-criteria.md](docs/acceptance-criteria.md)，通知我後移除「AI 草擬」標註。如果 AC 有修改，我會同步調整測試並重跑。
2. **開 PR 並確認 GitHub Actions 全綠**（5-3）：`gh auth login` 後由我開 PR，`lint`、`unit`、`rules`、`e2e` 四個 job 都要通過，結果連結補進本報告。
