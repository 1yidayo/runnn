# PR 檢核卡 — `review/pr-four-gates` → `main`

> 審查日期：2026-11-16　｜　審查分支：`review/pr-four-gates`（從 `main@5767478` 分出）
> 標記：✅ 原本就通過　🔧 已補上／已修正　❌ 無法自動處理（附原因）

## 合併裁決：**[Request Changes]**

四關的自動檢查在補齊後全部通過（單元／元件 103、Firestore 規則 6、E2E 4，共 113 個測試；Lint 0；Audit 0）。
**但還有 5 類「待人工決定」事項尚未處理**（見第 5 節），依規則判定為 Request Changes。
具體、可執行的修改要求列在第 6 節。

---

## 0. 準備

| 項目 | 結果 | 證據 |
|---|---|---|
| `git diff main...HEAD --stat` | ❌ 原始差異為空 | 審查開始時 repo 在 `main`，`origin/add-testing-infrastructure` 與 `main` 同為 `5767478`，`git diff main...HEAD --stat` 無輸出。因此**以整個 repo 為審查範圍**，並另開 `review/pr-four-gates` 分支提交修正。 |
| User Story／AC 位置 | 🔧 原本不存在 | README 只有功能描述，沒有 User Story 與 AC。User Story 改用**使用者提供的 17 個功能**（US-01～US-17）；AC 為 AI 草擬，寫在 [docs/acceptance-criteria.md](docs/acceptance-criteria.md)，已標註「AI 草擬，待人工確認」。 |
| 專案性質 | — | React 19 + Vite 8 純前端 SPA。資料層為 `localStorage`（本機模式）與 Firestore 文件 `users/{uid}/appData/main`（[src/firebase.ts:39](src/firebase.ts#L39)）。**沒有自建 HTTP API，也沒有金額。** |

本次審查的 commit 清單（`git log --oneline main..HEAD`）：

```
f3aaa53 review: 第4關 - 依賴套件於 semver 範圍內安全升級
4ff95a1 review: 第3關 - 補上 CI workflow 與 Oxlint 規則（禁止 any、skip、only、註解測試）
8bc613b review: 第2關 - 依 AC 補齊單元/元件/規則/E2E 測試並修正實作 bug
09a4430 review: 第1關 - 改以使用者提供的 17 個 User Story 重寫 AC
73b83d8 review: 第1關 - 補 US-04 第 2 個異常情境 AC-04-4
474c44c review: 第1關 - 補上 User Story 總覽表
f978ed4 review: 第1關 - 補上 User Story 與 GWT 格式 AC（AI 草擬，待人工確認）
```

---

## 1. 需求與 AC 審查（第一關）

| 檢查項 | 結果 | 證據 |
|---|---|---|
| 每個 User Story 都有明確 AC | 🔧 | 17 個 US 共 79 條 AC，原本 0 條（[docs/acceptance-criteria.md](docs/acceptance-criteria.md)） |
| AC 為 Given-When-Then 格式 | 🔧 | 79／79 條皆為 GWT |
| 正常路徑＋至少 2 個異常情境 | 🔧 | 17／17 個 US 皆符合（最少者 US-03、US-09：1 正常＋2 異常） |
| 輸入無效值 | 🔧 | AC-05-4、AC-06-3、AC-07-3、AC-10-5、AC-10-6、AC-11-3、AC-12-3 |
| 找不到資源 | 🔧 | AC-04-3、AC-10-8、AC-12-2、AC-13-3、AC-16-2 |
| 權限不足 | 🔧 | AC-05-3（私人紀錄）、AC-08-2（定位權限）、AC-10-11（Firestore 他人資料） |
| 金額邊界（0、負數、上限） | ❌ 不適用 | 專案沒有金額。改以距離／時間／讚數／進度作數值邊界：0（AC-10-2、AC-10-3）、負數（AC-06-4、AC-10-6）、上限（AC-07-4、AC-11-4、AC-12-5、AC-14-2、AC-14-3） |

**AC 清單**（全部為「補上」，原有 0 條；🆕＝實作不符已修正；🚧＝功能未實作，無測試）

| AC | 正常／異常 | GWT | 原有／補上 | | AC | 正常／異常 | GWT | 原有／補上 |
|---|---|---|---|---|---|---|---|---|
| AC-01-1 | 正常 | ✅ | 補上 | | AC-10-1 🆕 | 正常 | ✅ | 補上 |
| AC-01-2 | 異常（邊界） | ✅ | 補上 | | AC-10-2 🆕 | 異常（邊界 0） | ✅ | 補上 |
| AC-01-3 | 異常（邊界） | ✅ | 補上 | | AC-10-3 | 異常（邊界 0） | ✅ | 補上 |
| AC-02-1 | 正常 | ✅ | 補上 | | AC-10-4 | 正常 | ✅ | 補上 |
| AC-02-2 | 異常（邊界） | ✅ | 補上 | | AC-10-5 🆕 | 異常（無效值） | ✅ | 補上 |
| AC-02-3 | 異常（邊界） | ✅ | 補上 | | AC-10-6 🆕 | 異常（型別防衛） | ✅ | 補上 |
| AC-02-4 🚧 | 正常 | ✅ | 補上 | | AC-10-7 | 正常 | ✅ | 補上 |
| AC-03-1 | 正常 | ✅ | 補上 | | AC-10-8 | 異常（找不到） | ✅ | 補上 |
| AC-03-2 🚧 | 異常 | ✅ | 補上 | | AC-10-9 | 異常（服務失敗） | ✅ | 補上 |
| AC-03-3 🚧 | 異常 | ✅ | 補上 | | AC-10-10 | 異常（服務失敗） | ✅ | 補上 |
| AC-04-1 | 正常 | ✅ | 補上 | | AC-10-11 | 異常（權限不足） | ✅ | 補上 |
| AC-04-2 | 正常 | ✅ | 補上 | | AC-11-1 | 正常 | ✅ | 補上 |
| AC-04-3 | 異常（找不到） | ✅ | 補上 | | AC-11-2 | 正常 | ✅ | 補上 |
| AC-04-4 | 異常（邊界） | ✅ | 補上 | | AC-11-3 | 異常（無效值） | ✅ | 補上 |
| AC-04-5 🆕 | 異常（邊界） | ✅ | 補上 | | AC-11-4 | 異常（上限） | ✅ | 補上 |
| AC-04-6 | 異常 | ✅ | 補上 | | AC-12-1 | 正常 | ✅ | 補上 |
| AC-05-1 | 正常 | ✅ | 補上 | | AC-12-2 | 異常（找不到） | ✅ | 補上 |
| AC-05-2 | 正常 | ✅ | 補上 | | AC-12-3 🆕 | 異常（無效值） | ✅ | 補上 |
| AC-05-3 | 異常（權限不足） | ✅ | 補上 | | AC-12-4 | 異常（邊界） | ✅ | 補上 |
| AC-05-4 🆕 | 異常（無效值） | ✅ | 補上 | | AC-12-5 | 異常（上限） | ✅ | 補上 |
| AC-06-1 | 正常 | ✅ | 補上 | | AC-13-1 🆕 | 正常 | ✅ | 補上 |
| AC-06-2 | 正常 | ✅ | 補上 | | AC-13-2 | 正常 | ✅ | 補上 |
| AC-06-3 | 異常（無效值） | ✅ | 補上 | | AC-13-3 | 異常（找不到） | ✅ | 補上 |
| AC-06-4 | 異常（邊界：負數） | ✅ | 補上 | | AC-13-4 🆕 | 異常（邊界） | ✅ | 補上 |
| AC-07-1 | 正常 | ✅ | 補上 | | AC-13-5 | 正常 | ✅ | 補上 |
| AC-07-2 | 正常 | ✅ | 補上 | | AC-13-6 🚧 | 正常 | ✅ | 補上 |
| AC-07-3 | 異常（無效值） | ✅ | 補上 | | AC-14-1 | 正常 | ✅ | 補上 |
| AC-07-4 | 異常（上限） | ✅ | 補上 | | AC-14-2 | 異常（邊界） | ✅ | 補上 |
| AC-07-5 🚧 | 正常 | ✅ | 補上 | | AC-14-3 | 異常（邊界） | ✅ | 補上 |
| AC-08-1 🆕 | 正常 | ✅ | 補上 | | AC-14-4 🚧 | 正常 | ✅ | 補上 |
| AC-08-2 | 異常（權限不足） | ✅ | 補上 | | AC-15-1 | 正常 | ✅ | 補上 |
| AC-08-3 | 異常（不支援） | ✅ | 補上 | | AC-15-2 | 正常 | ✅ | 補上 |
| AC-09-1 | 正常 | ✅ | 補上 | | AC-15-3 | 異常（取消） | ✅ | 補上 |
| AC-09-2 | 異常 | ✅ | 補上 | | AC-15-4 🚧 | 正常 | ✅ | 補上 |
| AC-09-3 | 異常 | ✅ | 補上 | | AC-15-5 🚧 | 正常 | ✅ | 補上 |
| | | | | | AC-16-1～4 | 正常 2／異常 2 | ✅ | 補上 |
| | | | | | AC-17-1～4 | 正常 1／異常 3 | ✅ | 補上 |
| | | | | | AC-17-5 🚧 | 正常 | ✅ | 補上 |

---

## 2. 測試對齊度（第二關）

| 檢查項 | 結果 | 證據 |
|---|---|---|
| AC ↔ 測試一對一對應 | 🔧 | 審查前：repo 沒有任何 AC，只有 2 個單元測試（[src/data.test.ts](src/data.test.ts)，事後可對應到 AC-10-7）和 1 個 E2E 冒煙測試。審查後：**70／70 條可測 AC 都有測試**，測試名稱開頭即 AC 編號；9 條 🚧 功能缺口無測試（因為功能不存在）。 |
| 對不到 AC 的測試 | ⚠️ 1 個 | [e2e/smoke.spec.ts:3](e2e/smoke.spec.ts#L3)（首頁＋導覽冒煙測試）對不到任何 AC → **未刪除，列入待人工決定** |
| 反向編造的測試（照實作抄預期值） | 🔧 | 原有 [src/data.test.ts](src/data.test.ts) 的預期值與 AC-10-7 一致，不是照抄。新增測試一律用 AC 寫預期值，因此抓到 **12 個實作 bug**（見下表）。US-01 課表只斷言 AC 要求的性質（跑步日數、總量＝加總、強度單調），**刻意不斷言實作裡寫死的公里數**。 |
| 單元測試涵蓋邊界值 | 🔧 | 週一 00:00／上週日 23:59:59（[src/data.test.ts:102](src/data.test.ts#L102)）、9.99／10 km、9／10 次（[src/App.test.tsx:784-808](src/App.test.tsx#L784)）、12/31 23:59／1/1 00:00（[src/App.test.tsx:873](src/App.test.tsx#L873)）、0 秒、0 km、24／120 字上限 |
| 單元測試涵蓋型別防衛 | 🔧 | `distance` 為字串／負數／NaN／Infinity、`duration` 為字串／負數、缺 `id`、無效 `date`、紀錄為 `null`／數字（[src/data.test.ts:53-82](src/data.test.ts#L53)）；無效公開範圍（[src/data.test.ts:85](src/data.test.ts#L85)） |
| 單元測試涵蓋例外錯誤碼 | 🔧 | Firestore 拒絕斷言 `error.code === 'permission-denied'`（[tests/firestore.rules.test.ts:44-78](tests/firestore.rules.test.ts#L44)）；Firebase 未設定斷言 `'Firebase 尚未完成設定'`（[src/firebase.test.ts:11](src/firebase.test.ts#L11)）；雲端失敗斷言特定狀態訊息（[src/App.firebase.test.tsx:47-76](src/App.firebase.test.tsx#L47)） |
| E2E 完整資料流 | 🔧 | [e2e/run-flow.spec.ts:23](e2e/run-flow.spec.ts#L23)：真實 Chromium → Playwright 模擬 GPS → UI 操作 → **讀 `localStorage` 斷言寫入值** → 重新整理後再讀回。Firestore 權限以 Emulator 實際讀寫驗證（[tests/firestore.rules.test.ts](tests/firestore.rules.test.ts)）。 |
| 回傳標準 Envelope | ❌ 不適用 | 專案沒有 HTTP API，沒有 Envelope 可以驗證。 |
| 無虛無斷言／循環論證 | ✅🔧 | 掃描 `toBeTruthy|toBeFalsy|toBeDefined()|not.toBeNull|expect(true)` → 0 筆；並做**變異測試**確認斷言真的有效（見下） |

**依 AC 測試發現並修正的實作 bug**（測試失敗 → 修實作，沒有改測試去配合實作）

| # | AC | Bug | 修正位置 |
|---|---|---|---|
| 1 | AC-08-1、AC-10-1 | **正式環境的 GPS 距離永遠是 0 km**：`setDistance` 的 updater 延遲執行，讀到的 `previousPosition.current` 已被下一行覆寫成 `point` | [src/App.tsx:107](src/App.tsx#L107) |
| 2 | AC-08-1、AC-10-1 | 配速用未四捨五入的距離計算，導致紀錄「1.00 km／00:05:00」卻顯示配速 4'59" | [src/App.tsx:27](src/App.tsx#L27) |
| 3 | AC-10-2 | 開始後立刻按完成會存下 0 秒的空紀錄 | [src/App.tsx:164](src/App.tsx#L164) |
| 4 | AC-10-5 | `localStorage` 損毀時 `catch {}` 靜默吞錯 | [src/App.tsx:46](src/App.tsx#L46) |
| 5 | AC-10-6、AC-12-3 | 型別錯誤紀錄會讓統計變成字串串接，畫面直接崩潰（`amount.toFixed is not a function`） | [src/data.ts:90](src/data.ts#L90) |
| 6 | AC-05-4 | 無效的公開範圍原值保留 | [src/data.ts:84](src/data.ts#L84) |
| 7 | AC-13-1 | 紀錄不依日期排序 | [src/App.tsx:200](src/App.tsx#L200) |
| 8 | AC-13-4 | 「本月」只比對月份，會把去年同月份算進來 | [src/App.tsx:436](src/App.tsx#L436) |
| 9 | AC-04-5 | 接受邀請時若對方已是好友會重複加入 | [src/App.tsx:368](src/App.tsx#L368) |
| 10 | AC-17-4 | 分享以非 `Error` 值失敗時不提示 | [src/App.tsx:236](src/App.tsx#L236) |
| 11 | — | 測試基礎設施：Vitest 未開 `globals`，Testing Library 不會自動 cleanup | [src/test/setup.ts](src/test/setup.ts) |
| 12 | — | `e2e/`、`tests/` 沒有被 `tsc -b` 型別檢查 | [tsconfig.node.json](tsconfig.node.json) |

**變異測試（確認測試不是空轉）**

| 注入的錯誤 | 結果 |
|---|---|
| 把 GPS 距離 bug 放回去 | 單元 AC-08-1、AC-10-1 失敗；E2E 失敗（`Expected "1.00km" / Received "0.00km"`）→ 已還原 |
| 把 `firestore.rules` 改成 `allow read, write: if true` | 6 個規則測試中 4 個失敗（他人／未登入讀寫）→ 已還原 |
| 寫入 `it.skip`、`it.only`、註解掉的測試、`any` | Oxlint 4 個 error 全部攔下 → 探測檔已刪除 |

---

## 3. 測試執行真實性（第三關）

| 檢查項 | 結果 | 證據 |
|---|---|---|
| CI workflow | 🔧 原本沒有 `.github/` | 新增 [.github/workflows/ci.yml](.github/workflows/ci.yml)：`lint`（Oxlint＋`tsc -b`＋build）、`unit`、`rules`（Java 21＋Firestore Emulator）、`e2e`（Playwright Chromium，失敗時上傳報告） |
| Linter 設定 | ✅🔧 | 原本就有 Oxlint。補強 [.oxlintrc.json](.oxlintrc.json)：`typescript/no-explicit-any`、`vitest/no-disabled-tests`、`no-focused-tests`、`no-commented-out-tests` 皆設為 error |
| 虛無斷言 | ✅ | `grep -rnE "toBeTruthy|toBeFalsy|toBeDefined\(\)|not\.toBeNull|not\.toBeUndefined|expect\(true\)" src e2e tests` → 0 筆 |
| 被跳過的測試 | ✅ | `grep -rnE "\.(skip|only|todo)\(|\bxit\(|\bxdescribe\(|fixme\("` → 0 筆；註解掉的測試 → 0 筆；並由 Lint 強制 |
| 吞錯誤 | 🔧 | 4 處 catch：[App.tsx:46](src/App.tsx#L46) 原為 `catch {}` 靜默吞錯 → 改為 `console.warn`；[App.tsx:89](src/App.tsx#L89)、[App.tsx:127](src/App.tsx#L127) 原本就有 `console.error`＋錯誤狀態 ✅；[App.tsx:234](src/App.tsx#L234) 會漏掉非 Error 的失敗 → 已修正 |
| 成功情境斷言資料真的改變 | 🔧 | 元件測試以 `stored()` 讀 `localStorage` 斷言寫入值；E2E 以 `page.evaluate` 讀 `localStorage`；規則測試以停用規則的管理者身分讀回，確認他人資料**沒被改動** |
| 失敗情境斷言特定錯誤 | 🔧 | `permission-denied`、`Firebase 尚未完成設定`、指定的錯誤／提示訊息字串 |
| CI 在 GitHub 上實際執行 | ❌ | 分支**沒有 push**（推送屬於對外動作，需要你同意）。改以下方「乾淨環境」的同等指令驗證。 |

**乾淨環境實際執行**（`git clone` 本分支到全新目錄 → `npm ci`）：

```
$ npm ci                → added 249 packages, found 0 vulnerabilities
$ npm run build         → tsc -b + vite build：✓ built（含 e2e/、tests/ 型別檢查）
$ npm test              → Test Files 4 passed (4)   Tests 103 passed (103)
$ npm run test:rules    → Test Files 1 passed (1)   Tests 6 passed (6)   Script exited successfully (code 0)
$ npm run test:e2e      → 4 passed
$ npx oxlint            → Found 0 warnings and 0 errors.（135 rules）
```

第四關升級依賴後又全部重跑一次：build ✓、unit 103／103、rules 6／6、lint 0／0；E2E 第一次跑時有 1 個失敗（AC-10-2，剛裝好新版瀏覽器後第一次執行，錯誤訊息沒擷取到），之後連跑 3 輪共 12／12、AC-10-2 單獨連跑 10／10，都沒再重現。

**環境備註**（不是 repo 的問題）：這台 Windows 的「智慧型應用程式控制」擋掉了 `oxlint.win32-x64-msvc.node`，所以 `npm run lint` 在本機無法執行。Lint 改在 WSL（Ubuntu）用 Linux 版 Node 24、對 repo 複本重新 `npm ci` 後執行，這和 CI（ubuntu-latest）的環境相同。

---

## 4. 綜合裁決（第四關）

| 檢查項 | 結果 | 證據 |
|---|---|---|
| API 路由變更 | ✅ 無 | 專案沒有 HTTP 路由 |
| 資料格式（Firestore 文件／localStorage）欄位 | ✅ 無變更 | `AppData`／`RunRecord` 型別沒有改（[src/data.ts:2-36](src/data.ts#L2)）；`firebase.ts` 沒有改 |
| 資料行為變更 | ⚠️ 只列出 | 見待人工決定 5-2 |
| 金額用整數（分） | ❌ 不適用 | 沒有金額。距離用 `number`（公里，浮點），各處已用 `toFixed` 控制顯示，不屬於本規範範圍 |
| 沒有 `any` | ✅ | `grep -rnE ":\s*any\b|as any|<any>" src e2e tests` → 0 筆；Lint 規則 `no-explicit-any: error` 已強制；測試中的 `vi.fn()` 也補上型別參數 |
| `npm audit` | ✅ | `found 0 vulnerabilities`（審查前、後皆為 0） |
| 可安全升級者 | 🔧 | `npm update`（semver 範圍內）：@playwright/test 1.65.1、user-event 14.6.12、plugin-react 6.3.0、firebase 13.3.0、lucide-react 1.73.0、oxlint 1.93.0、vite 8.3.8 |
| 需大版本升級者 | ⚠️ 只列出 | `@types/node` 24 → 26、`jsdom` 29 → 31（見 5-3） |

---

## 4.5 補齊清單（這次新增／修改的檔案）

| 檔案 | 新增／修改 | 原因 |
|---|---|---|
| [docs/acceptance-criteria.md](docs/acceptance-criteria.md) | 新增 | 17 個 User Story（使用者提供）＋79 條 GWT AC（AI 草擬，待人工確認） |
| [src/App.tsx](src/App.tsx) | 修改 | 修正第 2 節表格中 #1～#4、#7～#10 的實作 bug；新增「跑步時間太短」提示 |
| [src/data.ts](src/data.ts) | 修改 | `normalizeRun` 型別防衛、無效公開範圍改為預設值（#5、#6） |
| [src/App.test.tsx](src/App.test.tsx) | 新增 | US-01～US-17 元件層級 AC 測試（72 個） |
| [src/App.firebase.test.tsx](src/App.firebase.test.tsx) | 新增 | Firebase 模式：找不到文件、讀取／寫入失敗、成功同步 |
| [src/firebase.test.ts](src/firebase.test.ts) | 新增 | Firebase 未設定時的明確錯誤 |
| [src/data.test.ts](src/data.test.ts) | 修改 | 標上 AC 編號、`toMatchObject` 改為更嚴格的 `toEqual`；新增型別防衛、公開範圍、週起訖邊界 |
| [src/test/setup.ts](src/test/setup.ts) | 修改 | 補 cleanup、清除 localStorage、還原 timers／mocks |
| [src/test/helpers.ts](src/test/helpers.ts) | 新增 | 種資料、讀資料、可控的假 GPS |
| [tests/firestore.rules.test.ts](tests/firestore.rules.test.ts) | 新增 | 以 Emulator 驗證 AC-10-11 權限不足 |
| [vitest.rules.config.ts](vitest.rules.config.ts) | 新增 | 規則測試用的 Node 環境設定 |
| [e2e/run-flow.spec.ts](e2e/run-flow.spec.ts) | 新增 | GPS → UI → localStorage → 重新整理的完整資料流 |
| [firebase.json](firebase.json) | 修改 | 加入 Firestore Emulator 設定（port 8080、關閉 UI） |
| [package.json](package.json) | 修改 | 新增 `test:rules` script、devDependency `@firebase/rules-unit-testing`。`firebase-tools` 用 `npx` 臨時取用：加進 lockfile 會讓 audit 從 0 變成 14 個 moderate 漏洞 |
| [package-lock.json](package-lock.json) | 修改 | 上述新依賴＋semver 範圍內的安全升級 |
| [tsconfig.node.json](tsconfig.node.json) | 修改 | 讓 `e2e/`、`tests/`、`vitest.rules.config.ts` 納入型別檢查 |
| [.oxlintrc.json](.oxlintrc.json) | 修改 | 禁止 any、skip、only、註解掉的測試 |
| [.github/workflows/ci.yml](.github/workflows/ci.yml) | 新增 | 原本沒有 CI |
| `PR_REVIEW_REPORT.md` | 新增 | 本報告 |

---

## 5. 待人工決定

### 5-1 AI 草擬的 AC（79 條）
[docs/acceptance-criteria.md](docs/acceptance-criteria.md) 裡所有 AC 的狀態都是「AI 草擬，待人工確認」。請特別確認以下這些**為了修實作而定下的需求**：
- **AC-10-2**：0 秒的跑步不存檔（是否要改成「少於 N 秒」）
- **AC-08-1／AC-10-1**：配速＝顯示的時間 ÷ 顯示的距離，四捨五入到秒
- **AC-10-6**：型別錯誤的紀錄直接排除（見 5-2）
- **AC-13-1**：紀錄一律依日期由新到舊排序
- **AC-01-2／AC-01-3**：目標越高、經驗越多，課表總量不可越低

### 5-2 資料行為變更（沒有改格式，但會影響既有資料）
- `normalizeAppData` 現在會**排除**型別錯誤的跑步紀錄。下一次存檔時，這些紀錄會從 `localStorage`／Firestore 中**永久消失**。如果線上資料可能有歷史髒資料，請決定要「排除」、「修復」（例如把字串 `"5"` 轉成數字），還是「先備份再排除」。
- 新紀錄的配速字串可能和舊算法差 1 秒（只影響新紀錄，舊紀錄不變）。

### 5-3 需要大版本升級的套件
| 套件 | 目前 | 最新 | 建議 |
|---|---|---|---|
| `@types/node` | 24.19.2 | 26.6.6 | **不建議升**：執行環境是 Node 24（CI 也是），型別應該和執行環境一致 |
| `jsdom` | 29.1.1 | 31.0.1 | 可以另開 PR 升級並跑完整測試；本 PR 不動 |

### 5-4 對不到 AC 的測試
- [e2e/smoke.spec.ts:3](e2e/smoke.spec.ts#L3)：首頁是否顯示「本機模式」、能不能切到跑步紀錄。**未刪除**。建議保留當冒煙測試，並補一條「本機模式下顯示『本機模式』」的 AC 來對應；如果要刪，請告訴我。

### 5-5 功能缺口（User Story 有提到，但程式完全沒有實作）
| AC | 缺少的功能 | 備註 |
|---|---|---|
| AC-02-4 | 回報「完成情況」 | 課表上的完成勾勾寫死在週一、週二 |
| AC-03-2、AC-03-3 | 今日訓練和課表連動、休息日顯示 | 「今日訓練」寫死為輕鬆跑 4 km；課表設定也沒有保存 |
| AC-07-5 | 查看挑戰中每位好友的進度 | 需要共享後端；README 說明好友功能目前是示範資料 |
| AC-13-6 | 紀錄詳情顯示實際路線 | `route` 有存，但詳情只顯示裝飾用圖示 |
| AC-14-4 | 下一個成就的進度 | 只有已解鎖／未解鎖 |
| AC-15-4 | 刪除日誌 | 只能刪除整筆紀錄 |
| AC-15-5 | 日誌照片 | **需要新增資料欄位，屬於 Firestore 文件格式（契約）變更** |
| AC-17-5 | 產生年度成果卡片（圖片） | 目前只分享文字 |

### 5-6 其他觀察（沒有對應的 AC，所以本次沒改）
- 寫入 `localStorage` 的 `useEffect`（[src/App.tsx:78](src/App.tsx#L78)）沒有處理容量不足（QuotaExceeded）的例外，路線點越存越多時可能讓整個 App 崩潰。
- Firebase 模式下，雲端資料載入完成前（`cloudReady=false`）做的修改**不會同步上雲**，而且雲端資料載入後會用 `{...current, ...cloudData}` 蓋掉這些修改。

---

## 6. 合併裁決：**[Request Changes]**

自動化檢查已全部通過，但第 5 節還有事項沒處理，所以不能 Approve。合併前請完成下列事項：

1. **確認 AC**：逐條確認 [docs/acceptance-criteria.md](docs/acceptance-criteria.md)，把狀態改成「已確認」；5-1 列出的 5 條需求要明確同意或修改。如果你修改了 AC，對應的測試要跟著改，再跑一次 `npm test`。
2. **決定髒資料的處理方式**（5-2）：「排除」、「修復」或「先備份再排除」選一種；如果不是「排除」，要修改 [src/data.ts:90](src/data.ts#L90) 並補測試。
3. **決定 9 條功能缺口的範圍**（5-5）：要在這個 PR 補做、另開 issue／PR，還是從 User Story 裡移除。**AC-15-5 照片牽涉 Firestore 文件格式變更，需要你明確核准。**
4. **處理 [e2e/smoke.spec.ts](e2e/smoke.spec.ts)**（5-4）：保留並補一條 AC，或同意刪除。
5. **Push 分支並開 PR**，確認 GitHub Actions 的 `lint`、`unit`、`rules`、`e2e` 四個 job 全部是綠燈（本地乾淨環境已驗證，但 GitHub 上還沒有實際跑過）。
6. （建議，不阻擋合併）另開 PR 處理 `jsdom` 31 升級，以及 5-6 的兩個風險。
