# PR 檢核卡 — `review/pr-four-gates` → `main`

> 審查日期：2026-11-16（第 2 輪，依產品負責人回覆的 7 項決定更新）
> 標記：✅ 通過（原本就通過）　🔧 通過（已補上／已修正）　⏳ 等待中　❌ 未通過或無法自動處理（附原因）

## 四關總覽

| 關卡 | 結果 | 摘要 |
|---|---|---|
| 準備 | 🔧 通過 | 原始 `main...HEAD` 為空，改以整個 repo 為範圍；User Story 用使用者提供的 17 個；AC 補在 `docs/acceptance-criteria.md` |
| 第一關：User Story 與 AC | 🔧 通過（⏳ 待組員確認） | 18 節（含共通 AC-00-1）共 86 條 GWT AC；每個 US 都有正常＋≥2 異常；9 條功能缺口標記「未排入此次 PR」 |
| 第二關：測試依 AC 撰寫 | 🔧 通過 | 77／77 條可測 AC 都有測試；162 個測試（單元／元件 145、規則 12、E2E 5）；依 AC 抓到並修正 12 個實作 bug |
| 第三關：測試真實執行 | 🔧 本機通過／⏳ GitHub CI 待執行 | 乾淨 clone 全綠、Lint 0；AC-10-2 flaky 已找到根因並修正；GitHub Actions 等 PR 開立後才會觸發 |
| 第四關：綜合裁決 | ❌ 有 1 項契約問題待決定 | 無 `any`、Audit 0；發現 Firestore 巢狀陣列 bug（修正需改文件格式，**只列出不修改**） |
| **合併裁決** | **[Request Changes]** | 理由見第 6 節 |

本輪 commit（`git log --oneline main..HEAD`，新→舊，前 2 筆為本輪新增）：

```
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

### 產品負責人 7 項決定的處理狀況

| # | 決定 | 狀況 | 證據 |
|---|---|---|---|
| 1 | push 分支、開 PR、CI 四個 job 全綠 | ⏳ 已 push；**開 PR 需要 GitHub 登入** | `git push` 成功（`origin/review/pr-four-gates`）。本機原本沒有 `gh`，已用 winget 安裝 GitHub CLI 2.104.0，`gh auth status` 為未登入 |
| 2 | 舊紀錄：先備份 → 修復 → 修不好才排除，補 AC 與測試 | 🔧 完成 | AC-10-5、10-6、10-12～10-17、12-3；第 2 節 |
| 3 | 9 項未實作功能標為「未排入此次 PR」 | 🔧 完成 | AC 文件 9 個表格列＋9 個條目皆標記，無測試 |
| 4 | smoke.spec.ts 補 AC「App 能正常啟動並顯示首頁」 | 🔧 完成 | 新增 AC-00-1；[e2e/smoke.spec.ts:3](e2e/smoke.spec.ts#L3) 改名對應 |
| 5 | jsdom 不升級、@types/node 維持 24 | ✅ 照辦 | `package.json` 未變動這兩項 |
| 6 | 追查 AC-10-2 偶發失敗，若 flaky 則修正（不可 retry／skip） | 🔧 確認是 flaky，已修正 | 第 3 節 |
| 7 | AC 人工確認由組員進行 | ⏳ 等待中 | 86 條 AC 仍標「AI 草擬，待人工確認」，待你通知後移除 |

---

## 1. 需求與 AC 審查（第一關）— 🔧 通過，⏳ 待組員確認

| 檢查項 | 結果 | 證據 |
|---|---|---|
| 每個 User Story 都有明確 AC | 🔧 | 17 個 US（使用者提供）＋共通 1 節，共 86 條 AC（[docs/acceptance-criteria.md](docs/acceptance-criteria.md)）；審查前為 0 條 |
| AC 為 Given-When-Then | 🔧 | 86／86 |
| 正常路徑＋至少 2 個異常 | 🔧 | 17／17 個 US 符合。共通節 AC-00-1 依指示只有一條（冒煙用途） |
| 輸入無效值 | 🔧 | AC-05-4、06-3、07-3、10-5、10-6、10-12、11-3、12-3 |
| 找不到資源 | 🔧 | AC-04-3、10-8、10-16（無備份）、12-2、13-3、16-2 |
| 權限不足 | 🔧 | AC-05-3（私人紀錄）、08-2（定位）、10-11（他人資料）、10-17（備份不可竄改） |
| 金額邊界 | ❌ 不適用 | 沒有金額。以距離／時間／讚數／進度代替：0（AC-10-2、10-3）、負數（06-4、10-12）、上限（07-4、11-4、12-5、14-2、14-3） |
| 未排入此次 PR | 🔧 已標記 | AC-02-4、03-2、03-3、07-5、13-6、14-4、15-4、15-5、17-5 |

本輪新增或改寫的 AC（全部「補上」、GWT 格式）：

| AC | 正常／異常 | 內容 |
|---|---|---|
| AC-00-1 | 正常 | App 能正常啟動並顯示首頁（本機模式），可切換頁面 |
| AC-10-5（改寫） | 異常 | 本機資料不是合法 JSON → **先備份原文**再用預設資料 |
| AC-10-6（改寫） | 異常 | 可無損轉換的型別錯誤 → 修復後保留 |
| AC-10-12 | 異常 | 無法得知正確值 → 排除 |
| AC-10-13 | 異常 | 修復／排除前先備份到本機 `runnn-backups`，同批不重複 |
| AC-10-14 | 異常 | 雲端資料異常 → 先備份到 `users/{uid}/backups`，成功才同步回雲端 |
| AC-10-15 | 異常 | 雲端備份失敗 → 暫停雲端同步，不覆寫雲端原始資料 |
| AC-10-16 | 正常 | 個人檔案可匯出備份 JSON 檔；無備份時提示 |
| AC-10-17 | 異常 | 備份只有本人能新增／讀取，任何人都不能修改或刪除 |
| AC-12-3（改寫） | 異常 | 統計：可修復者計入、無法修復者不計入 |

（前一輪 79 條 AC 的完整清單見 [docs/acceptance-criteria.md](docs/acceptance-criteria.md) 各節表格。）

---

## 2. 測試對齊度（第二關）— 🔧 通過

| 檢查項 | 結果 | 證據 |
|---|---|---|
| AC ↔ 測試一對一 | 🔧 | 77／77 條可測 AC 有測試，測試名稱開頭即 AC 編號；9 條「未排入此次 PR」無測試 |
| 對不到 AC 的測試 | 🔧 0 個 | 原本唯一的 [e2e/smoke.spec.ts:3](e2e/smoke.spec.ts#L3) 已對應 AC-00-1 |
| 反向編造（照實作抄預期值） | 🔧 | 預期值都來自 AC；本輪的修復測試先寫好才實作，實作前全紅 |
| 單元：邊界值 | 🔧 | 週一 00:00／上週日 23:59:59、9.99／10 km、9／10 次、跨年、0 秒、0 km、24／120 字、配速四捨五入（[src/data.test.ts](src/data.test.ts) `formatPace`） |
| 單元：型別防衛 | 🔧 | 11 種可修復＋10 種無法修復＋非物件（[src/data.test.ts:50-142](src/data.test.ts#L50)） |
| 單元：例外錯誤碼 | 🔧 | `permission-denied`（[tests/firestore.rules.test.ts](tests/firestore.rules.test.ts)）、`Firebase 尚未完成設定`（[src/firebase.test.ts](src/firebase.test.ts)） |
| E2E 完整資料流 | 🔧 | [e2e/run-flow.spec.ts](e2e/run-flow.spec.ts)：GPS → UI → localStorage 寫入 → 重新整理讀回；舊紀錄 → 備份 → 修復／排除 → **實際下載**匯出檔並比對內容 |
| 回傳標準 Envelope | ❌ 不適用 | 沒有 HTTP API |
| 無虛無斷言／循環論證 | ✅ | 掃描結果 0 筆；變異測試證實斷言有效（下表） |

測試數量（乾淨 clone 實測）：

| 檔案 | 數量 | 對應 |
|---|---|---|
| [src/App.test.tsx](src/App.test.tsx) | 77 | US-01～US-17 元件層級 |
| [src/data.test.ts](src/data.test.ts) | 49 | 修復／排除、配速、週起訖、舊資料相容 |
| [src/App.firebase.test.tsx](src/App.firebase.test.tsx) | 8 | Firebase 模式：同步、失敗、雲端備份 |
| [src/backup.test.ts](src/backup.test.ts) | 7 | 本機備份區、匯出檔 |
| [src/firebase.test.ts](src/firebase.test.ts) | 4 | 未設定時的錯誤 |
| [tests/firestore.rules.test.ts](tests/firestore.rules.test.ts) | 12 | Emulator：資料與備份權限 |
| [e2e/](e2e/) | 5 | 真實瀏覽器流程 |
| **合計** | **162** | |

依 AC 測試發現並修正的實作 bug（測試失敗 → 修實作）：

| # | AC | Bug | 修正位置 |
|---|---|---|---|
| 1 | AC-08-1 | **GPS 距離永遠是 0 km**（updater 延遲讀到已被覆寫的 `previousPosition`） | [src/App.tsx:147](src/App.tsx#L147) |
| 2 | AC-08-1、10-1 | 配速用未四捨五入距離計算，三個數字不一致 | [src/data.ts:88](src/data.ts#L88) |
| 3 | AC-10-2 | 0 秒會存成空紀錄 | [src/App.tsx:204](src/App.tsx#L204) |
| 4 | AC-10-5 | 本機資料損毀時 `catch {}` 靜默吞錯，且原文被預設資料覆蓋 | [src/App.tsx:37](src/App.tsx#L37) |
| 5 | AC-10-6、10-12 | 型別錯誤紀錄讓統計崩潰（`toFixed is not a function`） | [src/data.ts:138](src/data.ts#L138) |
| 6 | AC-10-13、10-14 | 修正後的資料直接覆寫原始資料，沒有任何備份 | [src/App.tsx:80](src/App.tsx#L80)、[src/App.tsx:110](src/App.tsx#L110) |
| 7 | AC-05-4 | 無效公開範圍原值保留 | [src/data.ts:138](src/data.ts#L138) |
| 8 | AC-13-1 | 紀錄未依日期排序 | [src/App.tsx:240](src/App.tsx#L240) |
| 9 | AC-13-4 | 「本月」沒比對年份 | [src/App.tsx:491](src/App.tsx#L491) |
| 10 | AC-04-5 | 接受邀請時重複加入好友 | [src/App.tsx:423](src/App.tsx#L423) |
| 11 | AC-17-4 | 非 Error 的分享失敗不提示 | [src/App.tsx:276](src/App.tsx#L276) |
| 12 | — | 測試基礎設施：未 cleanup、e2e/tests 未型別檢查、時鐘 flaky（第 3 節） | [src/test/setup.ts](src/test/setup.ts)、[tsconfig.node.json](tsconfig.node.json) |

變異測試（故意放回錯誤，確認測試會失敗）：

| 注入的錯誤 | 結果 |
|---|---|
| 放回 GPS 距離 bug | 單元 2 個、E2E 1 個失敗（`Expected "1.00km" / Received "0.00km"`） |
| `firestore.rules` 改成 `if true` | 規則測試 4 個失敗 |
| 關掉「數字字串轉數字」修復 | 6 個失敗 |
| 把備份 effect 移到「寫回資料」之後 | AC-10-13 失敗（備份晚於覆寫） |
| 寫入 `it.skip`／`it.only`／註解測試／`any` | Oxlint 4 個 error |

以上全部已還原。

---

## 3. 測試執行真實性（第三關）— 🔧 本機通過，⏳ GitHub CI 待執行

| 檢查項 | 結果 | 證據 |
|---|---|---|
| CI workflow | 🔧 | [.github/workflows/ci.yml](.github/workflows/ci.yml)：`lint`、`unit`、`rules`、`e2e` 四個 job |
| Linter | ✅🔧 | Oxlint；`no-explicit-any`、`no-disabled-tests`、`no-focused-tests`、`no-commented-out-tests` 設為 error |
| 虛無斷言 | ✅ 0 筆 | `toBeTruthy|toBeFalsy|toBeDefined()|not.toBeNull|expect(true)` |
| 被跳過的測試 | ✅ 0 筆 | `.skip(`、`.only(`、`.todo(`、`xit(`、註解掉的測試；並由 Lint 強制 |
| retry 設定 | ✅ | 本機 `retries: 0`；CI 的 `retries: 2` 是原本 [playwright.config.ts](playwright.config.ts) 就有的設定，本次沒有新增 retry，flaky 是從根因修正 |
| 吞錯誤 | 🔧 | [App.tsx:37](src/App.tsx#L37) 改為 warn＋備份原文；雲端讀取、寫入、備份失敗都有 `console.error`＋狀態訊息；備份區損毀時保留原文（[src/backup.ts:15](src/backup.ts#L15)） |
| 成功／失敗情境斷言 | 🔧 | 成功：讀回 localStorage／Firestore 的實際值；失敗：`permission-denied`、指定的訊息字串 |
| **GitHub Actions 實際執行** | ⏳ | 等 PR 開立後觸發；結果連結會補在這裡 |

### AC-10-2 偶發失敗：根因與修正

| 項目 | 內容 |
|---|---|
| 判定 | **是 flaky test**（結果取決於機器速度，不是 App 的 bug） |
| 根因 | Playwright `clock.install()` 之後，假時間**仍跟著真實時間流動**（官方文件：要呼叫 `pauseAt()` 計時器才會停）。AC-10-2 是「按開始 → 立刻按完成」，兩次點擊之間只要超過 1 秒，`setInterval` 就會觸發，0 秒變成 1 秒，紀錄被存下來。上一輪失敗發生在剛安裝新版瀏覽器後的第一次執行，啟動特別慢。元件測試的 `vi.useFakeTimers({ shouldAdvanceTime: true })` 也是同樣的問題。 |
| 重現 | 在兩次點擊之間插入 1.5 秒延遲 → E2E 與元件測試都 **100% 失敗** |
| 修正 | E2E：`install()` 後立刻 `pauseAt()`（[e2e/run-flow.spec.ts:23](e2e/run-flow.spec.ts#L23)）；元件：只偽造 `setInterval`／`clearInterval`／`Date`，時間只在 `tick()` 時前進（[src/App.test.tsx:19](src/App.test.tsx#L19)）。沒有用 retry、skip，也沒有放寬斷言。 |
| 驗證 | 保留 1.5 秒延遲時：E2E 5／5、元件測試通過 → 移除延遲；整套 E2E 連跑 10 輪 **50／50** 通過 |

### 乾淨環境實際執行（從 GitHub 重新 clone `cb0a639` → `npm ci`）

```
$ npm ci              → added 249 packages, found 0 vulnerabilities
$ npm audit           → found 0 vulnerabilities
$ npm run build       → tsc -b（含 e2e/、tests/）+ vite build：✓ built
$ npm test            → Test Files 5 passed (5)   Tests 145 passed (145)
$ npm run test:rules  → Test Files 1 passed (1)   Tests 12 passed (12)   Script exited successfully (code 0)
$ npm run test:e2e    → 5 passed
$ npx oxlint          → Found 0 warnings and 0 errors.（18 files, 135 rules）
```

**環境備註**（不是 repo 的問題）：
- 第一次在乾淨 clone 跑 `test:rules` 時失敗：`Port 8080 is not open ... port taken`。佔用 8080 的是本機另一個專案的 Firestore Emulator（`demo-runsync`，11:24 啟動，不是本次審查啟動的），我沒有去關它。改在 clone 副本裡把 port 暫時換成 8085 後通過 12／12，repo 的設定沒有變動。CI 是全新環境，不會遇到這個問題。
- 這台 Windows 的「智慧型應用程式控制」會擋 oxlint 的原生 binary，所以 Lint 改在 WSL Ubuntu（Linux Node 24、重新 `npm ci`）執行，環境與 CI 相同。

---

## 4. 綜合裁決（第四關）— ❌ 有 1 項契約問題待決定

| 檢查項 | 結果 | 證據 |
|---|---|---|
| API 路由 | ✅ 無變更 | 沒有 HTTP 路由 |
| `appData` 文件格式 | ✅ 無變更 | `AppData`／`RunRecord` 型別未改 |
| 新增 Firestore collection | 🔧 已核准 | `users/{uid}/backups/{backupId}`（`createdAt`、`source`、`payload`）。依決定 #2「存成另一份 collection」新增，屬於新增、不破壞既有資料；規則只允許本人 create／read（[firestore.rules:10](firestore.rules#L10)） |
| **既有 bug：Firestore 不接受巢狀陣列** | ❌ **只列出、不修改** | 見下方 |
| 金額用整數（分） | ❌ 不適用 | 沒有金額 |
| 沒有 `any` | ✅ | grep 0 筆＋Lint 強制 |
| `npm audit` | ✅ 0 個漏洞 | 乾淨 clone 實測 |
| 依賴升級 | ✅ 依決定 #5 | jsdom 維持 29、@types/node 維持 24；其餘上輪已做 semver 範圍內升級 |

### ❌ 既有的破壞性 bug：有 GPS 路線的資料無法同步到 Firestore

- **證據**（Firestore Emulator 實測）：
  ```
  empty route: OK
  route with points: FAILED -> Function setDoc() called with invalid data.
    Nested arrays are not supported (found in document users/alice/appData/main)
  ```
- **影響**：`RunRecord.route` 的型別是 `[number, number][]`（[src/data.ts:8](src/data.ts#L8)），屬於巢狀陣列。在 Firebase 模式下，只要跑過一次有 GPS 路線的跑步，之後**每一次** `saveCloudData` 都會失敗（因為每次都會送出全部紀錄），雲端同步就整個停擺。本機模式不受影響。
- **為什麼沒修**：修正必須改 Firestore 文件裡 `route` 的格式（例如改成 `[{ lat, lng }]`），屬於資料契約變更，依規則只列出、由你決定。
- **與本次備份的關係**：雲端備份的 `payload` 存成 JSON 字串，已避開這個限制，所以備份不受影響。

---

## 4.5 補齊清單（本輪新增／修改的檔案）

| 檔案 | 新增／修改 | 原因 |
|---|---|---|
| [docs/acceptance-criteria.md](docs/acceptance-criteria.md) | 修改 | AC-00-1；AC-10-5、10-6、12-3 改寫；新增 AC-10-12～10-17；9 條標記「未排入此次 PR」 |
| [src/data.ts](src/data.ts) | 修改 | `normalizeAppDataWithReport`：修復／排除並回報原始內容；`formatPace` 從 App 移出以便單元測試 |
| [src/backup.ts](src/backup.ts) | 新增 | 本機備份區、同批去重、備份區損毀時保留原文、匯出檔 |
| [src/App.tsx](src/App.tsx) | 修改 | 先備份再覆寫（本機與雲端）、雲端備份失敗時暫停同步、匯出備份按鈕 |
| [src/firebase.ts](src/firebase.ts) | 修改 | `backupCloudData` |
| [firestore.rules](firestore.rules) | 修改 | `backups` collection：本人 create／read，禁止 update／delete |
| [src/backup.test.ts](src/backup.test.ts) | 新增 | AC-10-13、10-16 |
| [src/data.test.ts](src/data.test.ts) | 修改 | AC-10-6、10-12、`formatPace` |
| [src/App.test.tsx](src/App.test.tsx) | 修改 | AC-10-5、10-13、10-16、12-3；時鐘 flaky 修正 |
| [src/App.firebase.test.tsx](src/App.firebase.test.tsx) | 修改 | AC-10-14、10-15 |
| [src/firebase.test.ts](src/firebase.test.ts) | 修改 | `backupCloudData` 未設定時的錯誤 |
| [tests/firestore.rules.test.ts](tests/firestore.rules.test.ts) | 修改 | AC-10-17（6 個） |
| [e2e/run-flow.spec.ts](e2e/run-flow.spec.ts) | 修改 | `freezeClock` 修正 flaky；新增備份／修復／匯出流程 |
| [e2e/smoke.spec.ts](e2e/smoke.spec.ts) | 修改 | 改名對應 AC-00-1 |
| `PR_REVIEW_REPORT.md` | 修改 | 本報告 |

前一輪的檔案清單：CI workflow、Oxlint 規則、測試基礎設施、規則測試設定等（見 commit `8bc613b`、`4ff95a1`、`f3aaa53`）。

---

## 5. 待人工決定

| # | 事項 | 狀態 |
|---|---|---|
| 5-1 | **86 條 AC 的人工確認**（決定 #7） | ⏳ 組員確認中；完成後通知我移除「AI 草擬，待人工確認」。請特別確認本輪新增的 AC-10-6 修復範圍（例如「缺 id 時補新 id」、「route 只保留合法座標點」）以及 AC-10-14「雲端備份成功後自動把修正後的資料同步回雲端」 |
| 5-2 | **Firestore 巢狀陣列 bug**（第 4 節） | ❌ 待決定：是否把 `route` 改成 `[{ lat, lng }]` 或其他格式？要另外處理舊資料遷移嗎？ |
| 5-3 | GitHub Actions 結果 | ⏳ 需要你完成 `gh auth login` 後由我開 PR，或你自行開 PR |
| 5-4 | 9 條功能缺口 | ✅ 已決定：未排入此次 PR |
| 5-5 | jsdom／@types/node | ✅ 已決定：不升級 |
| 5-6 | 多餘測試 | ✅ 已決定：smoke 保留並對應 AC-00-1 |

其他觀察（沒有對應的 AC，本次沒改）：
- 寫入 `localStorage` 時沒有處理容量不足（QuotaExceeded），路線點累積多了可能讓 App 崩潰（[src/App.tsx:84](src/App.tsx#L84)）。
- Firebase 模式下，雲端資料載入完成前做的修改不會同步上雲，載入後還可能被雲端資料蓋掉。

---

## 6. 合併裁決：**[Request Changes]**

本機與乾淨環境的檢查已全部通過，但還有未處理的「待人工決定」，所以不能 Approve：

1. **完成 AC 人工確認**（5-1）：組員逐條確認 [docs/acceptance-criteria.md](docs/acceptance-criteria.md)，通知我後移除「AI 草擬」標註。如果 AC 有修改，我會同步調整測試並重跑。
2. **決定 `route` 的 Firestore 格式**（5-2）：選定格式後另開 PR（或在這個 PR 處理），要包含舊資料遷移與一條「有路線的紀錄可以同步到 Firestore」的 AC 及 Emulator 測試。
3. **確認 GitHub Actions 全綠**（5-3）：PR 開立後，`lint`、`unit`、`rules`、`e2e` 四個 job 都要通過。
