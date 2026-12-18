# Runnn 跨領域介面與資料合約（API & Data Contract）

> **目的**：以 Contract-First 原則定義 Runnn 專案內前端 UI、資料正規化層、本機儲存層（`localStorage`）與雲端後端（Firebase Auth / Cloud Firestore）之間的介面與資料結構，確保各模組協作與 AI 產出皆有一致邊界。

---

## 1. 全域核心資料模型（`src/data.ts`）

### 1.1 `RoutePoint`（GPS 座標點）
```ts
export type RoutePoint = {
  lat: number // 有限數值（緯度）
  lng: number // 有限數值（經度）
}
```
> **合約約束（AC-10-18 / AC-10-19）**：Firestore 禁止巢狀陣列，所有寫入必為 `{ lat, lng }` 物件陣列；讀取時若偵測到舊版 `[lat, lng]` 陣列，須自動轉換並回報為 `repaired` 以先執行備份。

### 1.2 `RunRecord`（跑步紀錄）
```ts
export type RunRecord = {
  id: string
  date: string            // ISO 8601 日期字串
  distance: number        // 非負有限數值（公里）
  duration: number        // 非負有限數值（秒）
  pace: string            // 由 formatPace(distance, duration) 計算，如 "7'15\"" 或 "--"
  route: RoutePoint[]     // GPS 軌跡點陣列
  mood: string            // 選填文字，預設 ""
  note: string            // 選填文字，預設 ""
  visibility: 'friends' | 'public' | 'private' // 預設 'friends'
}
```

### 1.3 `AppData`（使用者完整應用狀態）
```ts
export type TabId = 'overview' | 'run' | 'training' | 'history' | 'community' | 'stats' | 'profile'

export type FeedComment = { author: string; text: string }

export type FeedPost = {
  id: string
  author: string
  avatar: string
  avatarColor: string
  time: string
  message: string
  distance: number
  duration: string
  pace: string
  likes: number
  liked: boolean
  comments: FeedComment[]
}

export type AppData = {
  profile: { name: string; avatar: string; bio: string }
  runs: RunRecord[]
  feed: FeedPost[]
  challenges: {
    id: string
    name: string
    goal: number
    progress: number
    daysLeft: number
    joined: boolean
  }[]
  friends: string[]
  incomingRequests: string[]
  outgoingRequests: string[]
}
```

### 1.4 `RunIssue` 與 `BackupEntry`（異常回報與備份模型）
```ts
// src/data.ts
export type RunIssue = {
  status: 'repaired' | 'rejected'
  original: unknown
  problems: string[]
}

// src/backup.ts
export type BackupEntry = {
  id: string                  // crypto.randomUUID()
  createdAt: string           // ISO 8601 時間戳
  source: 'local' | 'cloud'   // 異常資料來源
  issues: RunIssue[]
}
```

---

## 2. 儲存層路徑與安全合約

### 2.1 本機儲存（`localStorage`）
| Key | 用途 | 擁有模組 | 備註 |
|---|---|---|---|
| `runnn-data` | 使用者主應用資料（`AppData` JSON） | `src/App.tsx` | 無 Firebase 時為主儲存，有 Firebase 時作本機快取 |
| `runnn-backups` | 異常紀錄備份陣列（`BackupEntry[]` JSON） | `src/backup.ts` (`BACKUP_KEY`) | 與主資料分離，覆寫 `runnn-data` 時不受影響（AC-10-13） |
| `runnn-backups-unreadable` | 損毀的備份區原文保留 | `src/backup.ts` (`UNREADABLE_BACKUP_KEY`) | 若 `runnn-backups` 無法 JSON 解析，原文搬移至此不覆蓋 |

### 2.2 雲端儲存（Cloud Firestore + `firestore.rules`）
| 文件路徑 | 允許權限 | 文件結構 | 合約規則 |
|---|---|---|---|
| `users/{userId}/appData/main` | `read, write`: 僅限 `request.auth != null && request.auth.uid == userId` | `AppData` | 透過 Firebase Anonymous Auth 取得 `uid`；嚴禁跨 `uid` 存取（AC-10-11） |
| `users/{userId}/backups/{backupId}` | `read, create`: 僅限本人；`update, delete`: **`false`** | `{ createdAt: string, source: 'local' \| 'cloud', payload: string }` | `payload` 為 `JSON.stringify(entry.issues)`；備份建立後不可竄改或刪除（AC-10-14、AC-10-17） |

---

## 3. 跨模組函式介面合約

### 3.1 資料正規化層（`src/data.ts`）
| 函式簽章 | 輸入 | 回傳 | 行為合約 |
|---|---|---|---|
| `createInitialData()` | 無 | `AppData` | 產生預設初始資料與範例紀錄 |
| `normalizeAppDataWithReport(data: PersistedAppData)` | 不可信任的持久化物件 | `{ data: AppData; issues: RunIssue[] }` | 依規則驗證、修復或排除異常跑步紀錄，缺漏選填欄位自動補預設值（不計入 `issues`） |
| `normalizeAppData(data: PersistedAppData)` | `PersistedAppData` | `AppData` | 僅回傳正規化後的 `AppData` |
| `formatPace(km: number, seconds: number)` | 距離（km）、秒數 | `string` | 距離四捨五入至 0.01 km 後計算配速，顯示距離 `<= 0` 回傳 `'--'` |

### 3.2 本機備份層（`src/backup.ts`）
| 函式簽章 | 輸入 | 回傳 | 行為合約 |
|---|---|---|---|
| `readLocalBackups()` | 無 | `BackupEntry[]` | 讀取 `runnn-backups`；解析失敗時將原文搬至 `runnn-backups-unreadable` 並回傳 `[]` |
| `appendLocalBackup(source, issues)` | `'local' \| 'cloud'`, `RunIssue[]` | `BackupEntry \| null` | 以簽章比對去重；無異常或已備份過回傳 `null`，否則同步寫入並回傳新 `BackupEntry` |
| `buildBackupExport(backups, now?)` | `BackupEntry[]`, `Date?` | `{ filename: string; content: string }` | 產出 `runnn-backup-YYYYMMDD-HHmm.json` 與格式化 JSON 內容（AC-10-16） |

### 3.3 雲端同步層（`src/firebase.ts`）
| 函式簽章 | 輸入 | 回傳 | 錯誤與邊界合約 |
|---|---|---|---|
| `firebaseEnabled` | 常數布林 | `boolean` | 四個 `VITE_FIREBASE_*` 環境變數皆非空才為 `true` |
| `loadCloudData()` | 無 | `Promise<Partial<AppData> \| null>` | 匿名登入後讀取 `users/{uid}/appData/main`，文件不存在回傳 `null` |
| `saveCloudData(data: AppData)` | `AppData` | `Promise<void>` | 寫入 `users/{uid}/appData/main`；呼叫前須確保符合 Firestore 型別約束（無巢狀陣列） |
| `backupCloudData(entry: BackupEntry)` | `BackupEntry` | `Promise<void>` | 新增不可變備份至 `users/{uid}/backups/{entry.id}`；若失敗，呼叫端不得覆寫雲端主資料（AC-10-19） |

---

## 4. 跨層資料流契約（異常資料載入與轉換）

```mermaid
flowchart LR
    A["讀取本機 / 雲端原始資料"] --> B["normalizeAppDataWithReport()"]
    B --> C{"issues.length > 0 ?"}
    C -- 否 --> D["直接使用正規化 AppData"]
    C -- 是 --> E["appendLocalBackup() 同步寫入本機備份"]
    E --> F{"來源為 cloud ?"}
    F -- 是 --> G["backupCloudData() 寫入不可變雲端備份"]
    G -- 成功 --> H["寫回正規化後的 AppData"]
    G -- 失敗 --> I["中止覆寫雲端，保護原始資料"]
    F -- 否 --> H
```
