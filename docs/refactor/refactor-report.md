# 重構報告：runnn

- 基準 commit：`main` @ `9c87d8b`
- 掃描範圍：`src/`、`e2e/`、`tests/`、`docs/acceptance-criteria.md`、`PR_REVIEW_REPORT.md`、`.oxlintrc.json`、`.github/workflows/ci.yml`、`firestore.rules`
---

## 事前說明

### 關於 `refactor/run-tracker` 分支（老師確認前完成的原型）

在本報告與老師確認之前，Agent 已在 `refactor/run-tracker` 分支先做了一版「跑步追蹤抽成 `useRunTracker` hook」（對應項目 1）。這只是**原型**，與本次正式重構分開：

- 原型分支從 `main` @ `9c87d8b` 分出，只有 1 個 commit，改了 `src/App.tsx`，新增 `src/useRunTracker.ts` 與 `src/useRunTracker.test.ts`。沒有 push，也沒有合併。
- **正式重構會在老師確認後，從 `refactor/baseline` 重新進行**，不直接沿用原型分支；原型只作為參考。
- 原型分支的單元／元件測試是 168 個，比基準線（161 個）多 7 個，全部在 `src/useRunTracker.test.ts`：

| # | 測試 |
|---|---|
| 1 | `haversine`：同一點距離為 0 |
| 2 | `haversine`：緯度差 0.009 度約 1.0008 km（E2E AC-08-1 使用的數值） |
| 3 | `useRunTracker`：開始後每秒計時，GPS 點累積成路線與距離 |
| 4 | `useRunTracker`：暫停時停止計時與 GPS；繼續後暫停期間的位移不計入距離 |
| 5 | `useRunTracker`：AC-10-2 0 秒就完成 → 回傳 null、回到 idle 並顯示提示 |
| 6 | `useRunTracker`：完成時回傳這一趟的結果，並把狀態歸零 |
| 7 | `useRunTracker`：瀏覽器不支援定位時仍可計時，並提示 |

### 比對依據

repo 中**沒有** `docs/specs/*.md` 與 `.github/copilot-instructions.md`，因此：

- 規格比對改用 `docs/acceptance-criteria.md`（US-01～US-17 的 GWT 驗收條件）。
- 開發規範改用 `.oxlintrc.json` 的禁令（禁止 `any`、`skip`、`only`、註解掉的測試）。

---

## 1. Agent 建議的重構項目

依嚴重程度排序。

### 項目 1：`App.tsx` 是 God Component，跑步追蹤流程與畫面、資料保存綁在一起

- **涉及檔案與位置**：`src/App.tsx` 的 `App()`。狀態：`elapsed`、`distance`、`routePoints`、`runState`、`gpsMessage`、`runNotice` 與 `timer`／`gpsWatch`／`previousPosition` 三個 ref。邏輯：計時與 `watchPosition` 的 `useEffect`、`stopTracking()`、`startRun()`、`pauseRun()`、`resumeRun()`、`finishRun()`；模組層的 `haversine()`。
- **核心架構問題**：屬於**職責混雜**。`App()` 約 380 行、有 20 多個 `useState`，同時處理導覽、7 個頁面的事件、雲端同步、備份，以及計時器和 GPS 這類瀏覽器副作用。跑步追蹤的 9 個狀態／ref 和其他功能混在一起，改任何頁面都可能誤動計時器或 GPS 的清理順序。之前出過「距離永遠是 0」的 bug（AC-08-1），原因就是 ref 與 state updater 的時序問題，現在只能透過整個 App 的元件測試間接驗證。
- **建議重構方向**：把追蹤流程抽成 `src/useRunTracker.ts` hook，對外只提供 `runState / elapsed / distance / routePoints / gpsMessage / runNotice` 和 `start / pause / resume / finish`。`finish()` 回傳這一趟的結果，0 秒時回傳 `null`（AC-10-2）；「建立 RunRecord、更新挑戰進度、切到紀錄頁」仍由 App 負責。`RunPage` 的 props 與畫面不變，所以既有的 US-08／09／10 元件測試和 E2E 不用改就能驗證行為一致；再為 hook 補上直接的單元測試。

### 項目 2：本機／雲端資料保存與備份流程寫在 App 裡，同步狀態用字串比對判斷

- **涉及檔案與位置**：`src/App.tsx` 的 `loadLocalData()`、三個保存相關的 `useEffect`（本機備份 → 寫回 `runnn-data` → 雲端載入／備份／同步）、`saveData()`；畫面上用 `syncMessage.includes('失敗')` 決定是否顯示錯誤樣式。
- **核心架構問題**：屬於**職責混雜**＋**高耦合**。「先備份、再覆寫」（AC-10-13、AC-10-14、AC-10-15）是資料安全最關鍵的規則，現在卻靠「React 依宣告順序執行 effect」這個隱性前提保證，註解裡也寫著兩個 effect 不能調換位置。同步狀態是中文訊息字串，錯誤判斷靠字串裡有沒有「失敗」兩個字，之後改文案或做英文版就會讓錯誤狀態消失。
- **建議重構方向**：抽成 `src/usePersistedAppData.ts`（或 `storage.ts`＋hook），把「讀取 → 正規化 → 備份 → 寫回／同步」寫成一個明確依序執行的函式，不再依賴 effect 的宣告順序。同步狀態改成列舉（例如 `'local' | 'connecting' | 'connected' | 'synced' | 'load-failed' | 'save-failed' | 'backup-failed'`），文案由對照表產生。`App.firebase.test.tsx` 的 10 個案例和 E2E 的備份測試可作為行為不變的依據。

### 項目 3：統計計算（距離加總、年度篩選、週起點）在多處重複

- **涉及檔案與位置**：
  - `src/App.tsx` `App()`：`totalDistance`、`totalDuration`、`activityChart`（自己算一次週一起點）、`shareYear()`（年度篩選＋加總）
  - `src/App.tsx` `StatsPage()`：`yearRuns`、`monthly`、年度總距離（再算一次 `reduce`）、`best`、`yearDuration`、成就門檻 `earned`
  - `src/data.ts` `weeklyDistance()`：另一份週一起點邏輯
- **核心架構問題**：屬於**跨檔案重複邏輯**。「本週從週一 00:00 開始」（AC-12-4）在 `weeklyDistance()` 和 `activityChart` 各寫一次、寫法也不同；「某年的紀錄」在 `shareYear()`（AC-17 分享文字）和 `StatsPage`（AC-16 年度回顧畫面）各篩一次。只要改了其中一邊（例如調整時區或週起點），分享出去的數字就會和畫面不一致。
- **建議重構方向**：新增純函式模組 `src/stats.ts`，提供 `sumDistance`、`sumDuration`、`runsInYear`、`weekStart`、`dailyDistanceThisWeek`、`monthlyDistance`、`achievements`，App 和 StatsPage 只負責呼叫和顯示。函式輸入輸出和現在的計算完全相同；US-12、US-14、US-16、US-17 的元件測試保證畫面數字不變，再補 `stats.test.ts`。

### 項目 4：商業常數與假資料寫死在畫面裡

- **涉及檔案與位置**：
  - `src/App.tsx` `App()`：週目標 `20`（`/ 20 km`、`thisWeek / 20`、`20 - thisWeek` 三處）、新挑戰 `goal: 20, daysLeft: 14`（`addChallenge()`）、本機資料 key `'runnn-data'`（`loadLocalData()` 與寫回的 effect 兩處；備份的 key 在 `backup.ts` 已經是常數）
  - 總覽頁寫死的展示數字：「連續跑步 4 天」、「比上週多 12%」、「第 2 週」、「探索者 · Lv. 4」、好友動態的 nav 數量 `2`
- **核心架構問題**：屬於**隱藏硬編碼**。週目標是 AC-12-5 明訂的商業規則，卻散在 JSX 的三個運算式裡，要改目標或讓使用者自訂時很容易漏改一處。總覽頁的假數字不會隨使用者資料變動：新使用者 0 筆紀錄時仍顯示「連續跑步 4 天」，和 AC-12-2「沒有紀錄時顯示 0」的精神矛盾，Demo 時容易被看出來。
- **建議重構方向**：把週目標、新挑戰預設值、儲存 key 集中到 `src/config.ts`（或 `data.ts` 的常數區）。假數字要先由產品負責人決定「改成真實計算」或「拿掉」，再補 AC 與測試；在決定之前只抽常數，畫面輸出不變。

### 項目 5：課表產生規則寫在 `TrainingPage` 元件裡，週總量靠解析顯示字串計算

- **涉及檔案與位置**：`src/App.tsx` `TrainingPage()`：`activeDays`、`goalMultiplier`、`levelMultiplier`、`baseDistances`、`workouts`、`weeklyTarget`
- **核心架構問題**：屬於**職責混雜**。US-01／US-02 的課表規則（每週天數、目標與程度倍率、疲勞 ≥ 4 減量 20%）直接寫在 render 函式裡，而且把公里數先組成 `"5 km · 配速 7'30""` 字串，再用 `Number.parseInt(workout.distance)` 讀回來算週總量。之後若改顯示文字（例如英文版或改成「5.5 km」），週總量就會算錯。
- **建議重構方向**：抽成純函式 `buildTrainingPlan({ goal, level, days, fatigue })`，回傳結構化資料（`{ day, type, km, pace }`），週總量直接加總 `km`，顯示文字在元件裡組。US-01／US-02 的元件測試保證輸出畫面不變。

### 第 3 類（規格與憲法違規）的檢查說明

- 沒有 `.github/copilot-instructions.md`。改用 `.oxlintrc.json` 的禁令檢查，`npm run lint` 為 0 error，沒有 `any`、`skip`、`only` 或註解掉的測試。
- 對照 `docs/acceptance-criteria.md`：已排入的 AC 都有對應測試且通過（baseline 161＋18＋6 項）。沒有找到「程式與 AC 直接矛盾」的地方，最接近的是項目 4 的寫死數字（和 AC-12-2 精神不一致，但該數字沒有 AC 規範）。
- 標示「未排入此次 PR」的 AC（例如 AC-03-2、AC-14-4）本來就沒實作，屬於待開發功能，不算違規。

---

## 2. 重構評估

| 項目 | 業務影響（不改的話） | 涉及檔案 | 測試保護 | 難度 |
|---|---|---|---|---|
| 1 跑步追蹤 hook | 要加「跑步中語音播報」「自動暫停」或「背景定位」時，得在 575 行的 `App.tsx` 裡改計時器和 GPS，很容易破壞暫停後距離不累加（AC-09）或 0 秒不存（AC-10-2）。Demo 前臨時修一行都可能影響其他頁。 | 2（`App.tsx`、新增 hook＋測試） | 強：US-08／09／10 元件測試＋E2E 的 GPS 跑步流程 | 中 |
| 2 資料保存／同步 | 加新集合（例如「訓練回饋」也要上雲）時，要同時懂 3 個 effect 的執行順序。調換位置就可能先覆寫再備份，**使用者舊資料直接遺失**。改同步文案會讓錯誤提示消失。 | 2–3（`App.tsx`、新 hook、可能動 `firebase.ts`） | 中強：`App.firebase.test.tsx` 10 案例＋E2E 備份 2 案例；effect 順序本身難直接測 | 高 |
| 3 統計計算 | 年度回顧頁和「分享年度回顧」的數字由兩段程式各算一次；只改一邊就會分享出和畫面不同的公里數（AC-16 vs AC-17）。總覽週圖和本週目標也可能對不上。 | 2（`App.tsx`、新增 `stats.ts`＋測試；`data.ts` 的 `weeklyDistance` 搬過去或改呼叫） | 強：US-12／14／16／17 元件測試、`weeklyDistance` 單元測試 | 低～中 |
| 4 硬編碼常數 | 想讓週目標可設定或改成 25 km 時要改 3 個地方。新使用者 Demo 時，0 筆紀錄卻顯示「連續 4 天」「比上週多 12%」，看起來像假資料。 | 1–2 | 弱：AC-12-5 只測週目標；假數字完全沒測 | 低（抽常數）／需產品決策（假數字） |
| 5 課表規則 | 做英文版或改距離顯示格式時，週總量會悄悄算錯；想把課表存起來或交給 AI 產生時，規則被綁在畫面裡拿不出來。 | 1–2 | 中：US-01／02 元件測試 | 低～中 |

---

## 3. 重構決策（草稿）

| 項目 | 決策 | 理由 |
|---|---|---|
| 1 跑步追蹤抽成 `useRunTracker` | **[本次執行]** | 最符合「God Module」主題，範圍清楚（只搬狀態與副作用，不改畫面），而且有元件測試＋E2E 雙重保護，改壞會立刻被抓到。難度中，不會只挑最簡單的。 |
| 3 統計計算抽成 `stats.ts` | **[本次執行]** | 代表「跨檔案重複邏輯」這一類，純函式好測、風險低，能直接消除 AC-16／AC-17 數字不一致的隱患。和項目 1 不碰同一段程式，可以分開 commit。 |
| 2 資料保存／同步 | [暫不處理] | 價值高但風險也最高：牽涉資料遺失（備份順序）和雲端行為，effect 順序很難完整測。建議下一輪先補「備份一定早於覆寫」的測試再動。<br>**暫緩期間的風險控管**：這段期間不調整 `App.tsx` 中本機備份、寫回 `runnn-data`、雲端載入這幾個 `useEffect` 的宣告順序；下一輪先補測試鎖住「先備份再覆寫」的行為，再進行重構。 |
| 4 硬編碼常數 | [暫不處理]（可併入項目 3 順手抽週目標常數） | 抽常數本身太表面；假數字要改成真實計算需要產品負責人決定並先補 AC，不適合在重構中改變畫面行為。 |
| 5 課表規則 | [暫不處理] | 問題真實但影響範圍只有一頁，留作下一輪練習；本次已有兩項，避免範圍過大。 |

---

## 4. 小組觀摩結果

> 待填

---

## 5. 老師確認結果

> 待填

---

## 6. 重構前後的功能驗證證據

| 驗證項目 | 指令 | 重構前（baseline，`9c87d8b`） | 重構後（`refactor/app-god-module` @ `b24e616`） |
|---|---|---|---|
| Lint | `npm run lint` | ✅ 0 error | ✅ 0 error |
| 型別檢查＋建置 | `npm run build` | ✅ 成功 | ✅ 成功 |
| 單元／元件測試 | `npm test` | ✅ 161 通過／0 失敗（38 秒） | ✅ 168 通過／0 失敗（38 秒）：原有 161 項名稱與結果相同，新增 7 項 `useRunTracker` 測試 |
| Firestore 規則測試 | `npm run test:rules` | ✅ 18 通過／0 失敗（33 秒） | ✅ 18 通過／0 失敗（22 秒） |
| E2E（本機，內建瀏覽器） | `npm run test:e2e` | ⚠️ 6 項無法執行（環境問題，見下方說明） | ⚠️ 同左（環境問題） |
| E2E（本機，改用已安裝的 Google Chrome） | `npx playwright test`（設定只加 `channel: 'chrome'`） | ✅ 6／6 通過 | ✅ 6／6 通過 |
| E2E（CI） | GitHub Actions `E2E tests` | ✅ 6 項 success | 尚未 push，未執行 |
| 畫面比對 | 7 個頁面各截一張（假時鐘 2026-11-30 09:00、預設資料） | — | ✅ 7／7 張與重構前逐位元組相同 |
| `App.tsx` 行數 | `wc -l` | 575 行 | 274 行 |

**重構內容（項目 1，依老師確認範圍）**：跑步追蹤抽成 `src/useRunTracker.ts`；本機／雲端資料載入、備份與同步原樣搬到 `src/usePersistedAppData.ts`（三個 `useEffect` 逐字搬移、順序不變）；6 個頁面拆到 `src/pages/`，共用元件拆到 `src/components/ui.tsx`，格式化函式拆到 `src/format.ts`。未改 Firebase 同步與備份策略、訓練公式、資料格式或驗證機制。

小組決策表（含逐項功能對照）另輸出為 PDF：`小組架構重構決策表_第3組.pdf`。

**E2E 基準線說明**

- **以 CI 結果為準**：`main` @ `9c87d8b` push 時觸發的 CI run，4 個 job（Lint & type-check、Unit & component tests、E2E tests、Firestore rules tests）全部 success，2026-11-30 02:56 UTC 完成。
  - CI run：https://github.com/1yidayo/runnn/actions/runs/46343837013
  - E2E job：https://github.com/1yidayo/runnn/actions/runs/46343837013/job/141601426274
  - 截圖建議：打開上面的 CI run 連結，畫面上方會顯示 commit `9c87d8b` 與 4 個綠勾 job；或到 repo 的 Actions 分頁，點 main 分支的「Merge pull request #18」那次執行。
- **本機失敗原因**：Windows 擋住 Playwright 啟動瀏覽器（`browserType.launch: spawn UNKNOWN`），6 項測試都在啟動瀏覽器這一步就失敗，還沒執行任何測試步驟。這是本機環境問題，**不是程式錯誤**；同一個 commit 在 CI 上 E2E 全數通過。

詳細紀錄見 [baseline-tests.md](baseline-tests.md)。
