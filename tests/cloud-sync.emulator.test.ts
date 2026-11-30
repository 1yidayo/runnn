import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore/lite'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BackupEntry } from '../src/backup'
import { createInitialData, normalizeAppDataWithReport, type AppData, type RoutePoint, type RunRecord } from '../src/data'

// AC-10-18／AC-10-19：用「真正的」src/firebase.ts（匿名登入 → setDoc／getDoc）對 Firestore＋Auth Emulator 同步，
// 不 mock 任何 Firebase 函式。執行：npm run test:rules（emulators:exec 會一起啟動 firestore、auth）。

const PROJECT_ID = 'demo-runnn'
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080'
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099'
const config = { apiKey: 'demo-key', authDomain: `${PROJECT_ID}.firebaseapp.com`, projectId: PROJECT_ID, appId: 'demo-app' }

let cloud: typeof import('../src/firebase')
let admin: RulesTestEnvironment

/** 略過規則直接讀 Firestore 裡實際存的內容（確認存進去的格式，而不是只看 App 讀回來的結果）。 */
const rawDocument = async (path: string) => {
  let data: Record<string, unknown> | undefined
  await admin.withSecurityRulesDisabled(async (context) => {
    data = (await getDoc(doc(context.firestore(), path))).data()
  })
  return data
}

/** 模擬一段 GPS 路線：小數位數長、跨正負經緯度、點數多（約 1 公尺一個點）。 */
const gpsRoute = (count: number): RoutePoint[] =>
  Array.from({ length: count }, (_, index) => ({ lat: 25.033964 + index * 0.0000091, lng: 121.564468 - index * 0.0000087 }))

const runWithRoute = (id: string, route: RoutePoint[]): RunRecord => ({
  id, date: '2026-11-16T07:00:00.000Z', distance: 5.01, duration: 1800, pace: '5\'59"', route, mood: '', note: '', visibility: 'friends',
})

const appDataWith = (runs: RunRecord[]): AppData => ({ ...createInitialData(), runs })

beforeAll(async () => {
  vi.stubEnv('VITE_FIREBASE_API_KEY', config.apiKey)
  vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', config.authDomain)
  vi.stubEnv('VITE_FIREBASE_PROJECT_ID', config.projectId)
  vi.stubEnv('VITE_FIREBASE_APP_ID', config.appId)

  // 先用同一組設定建立預設 App 並接上 Emulator；src/firebase.ts 會沿用這個 App（getApps().length 不為 0）。
  const app = initializeApp(config)
  connectAuthEmulator(getAuth(app), `http://${authHost}`, { disableWarnings: true })
  const [host, port] = firestoreHost.split(':')
  connectFirestoreEmulator(getFirestore(app), host, Number(port))

  cloud = await import('../src/firebase')
  if (!cloud.firebaseEnabled) throw new Error('src/firebase.ts 沒有讀到 VITE_FIREBASE_* 設定，無法對 Emulator 測試')

  admin = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync(resolve(import.meta.dirname, '../firestore.rules'), 'utf8') },
  })
})

beforeEach(async () => {
  await admin.clearFirestore()
})

afterAll(async () => {
  await admin?.cleanup()
  vi.unstubAllEnvs()
})

describe('AC-10-18 有 GPS 路線的紀錄能成功同步到 Firestore，讀回的路線與原始資料一致', () => {
  it('寫入成功，讀回的路線逐點完全相同（數值、順序、點數）', async () => {
    const route = gpsRoute(500)
    const data = appDataWith([runWithRoute('gps-run', route)])

    await cloud.saveCloudData(data)
    const loaded = await cloud.loadCloudData()

    expect(loaded?.runs?.[0].route).toEqual(route)
    expect(loaded?.runs?.[0].route).toHaveLength(500)
    // 讀回後走 App 的正規化流程：沒有任何異常 → 不觸發備份，資料與送出時一致
    const { data: normalized, issues } = normalizeAppDataWithReport(loaded ?? {})
    expect(issues).toEqual([])
    expect(normalized.runs).toEqual(data.runs)
  })

  it('Firestore 裡實際存的是「物件陣列」[{ lat, lng }]，存在登入者自己的文件', async () => {
    await cloud.saveCloudData(appDataWith([runWithRoute('gps-run', gpsRoute(3))]))
    const { getAuth: auth } = await import('firebase/auth')
    const uid = auth().currentUser?.uid ?? ''
    expect(uid).not.toBe('')

    const stored = await rawDocument(`users/${uid}/appData/main`)
    const runs = stored?.runs as { route: unknown[] }[]
    expect(runs[0].route).toEqual(gpsRoute(3))
    for (const point of runs[0].route) expect(Array.isArray(point)).toBe(false)
  })

  it('邊界：空路線、單一點、極端座標（0、±90、±180）都能同步並原樣讀回', async () => {
    const runs = [
      runWithRoute('empty', []),
      runWithRoute('single', [{ lat: 25.0339, lng: 121.5645 }]),
      runWithRoute('extreme', [{ lat: 0, lng: 0 }, { lat: 90, lng: 180 }, { lat: -90, lng: -180 }, { lat: -33.868820, lng: 151.209296 }]),
    ]
    await cloud.saveCloudData(appDataWith(runs))
    expect((await cloud.loadCloudData())?.runs).toEqual(runs)
  })

  it('連續同步（新增第二筆紀錄）不會失敗，兩筆路線都正確', async () => {
    const first = runWithRoute('first', gpsRoute(10))
    await cloud.saveCloudData(appDataWith([first]))
    const second = runWithRoute('second', gpsRoute(20).map(({ lat, lng }) => ({ lat: lat + 1, lng: lng + 1 })))
    await cloud.saveCloudData(appDataWith([second, first]))

    expect((await cloud.loadCloudData())?.runs?.map((run) => run.route)).toEqual([second.route, first.route])
  })

  it('對照：舊的巢狀陣列格式 [lat, lng] 寫不進 Firestore（這就是改格式前雲端同步停擺的原因）', async () => {
    const legacy = { ...createInitialData(), runs: [{ ...runWithRoute('legacy', []), route: [[25.0, 121.5], [25.009, 121.5]] }] }
    await expect(cloud.saveCloudData(legacy as unknown as AppData)).rejects.toThrow(/Nested arrays are not supported/)
    expect(await cloud.loadCloudData()).toBeNull()
  })
})

describe('AC-10-19 舊格式資料：先備份 → 轉換成 [{ lat, lng }] → 同步到 Firestore', () => {
  // 舊格式只可能存在於本機（Firestore 本來就寫不進巢狀陣列），所以情境是「本機舊資料 → 第一次成功上雲」。
  const legacyLocal = {
    runs: [
      { id: 'legacy', date: '2026-11-01T07:00:00.000Z', distance: 1, duration: 300, pace: '5\'00"', route: [[25.0, 121.5], [25.009, 121.5], [25.018, 121.5]], mood: '', note: '', visibility: 'friends' },
      runWithRoute('already-new', gpsRoute(2)),
    ],
  }

  it('原始內容先寫入雲端備份，轉換後的資料同步成功，讀回的路線與原本的點一致', async () => {
    const { data, issues } = normalizeAppDataWithReport(legacyLocal as unknown as Parameters<typeof normalizeAppDataWithReport>[0])
    expect(issues.map((issue) => [issue.status, (issue.original as { id: string }).id])).toEqual([['repaired', 'legacy']])

    // 與 App 相同的順序：備份 → 寫入修正後的資料（AC-10-14）
    const entry: BackupEntry = { id: 'backup-legacy-route', createdAt: '2026-11-16T07:00:00.000Z', source: 'local', issues }
    await cloud.backupCloudData(entry)
    await cloud.saveCloudData(data)

    const loaded = await cloud.loadCloudData()
    expect(loaded?.runs?.[0].route).toEqual([{ lat: 25.0, lng: 121.5 }, { lat: 25.009, lng: 121.5 }, { lat: 25.018, lng: 121.5 }])
    expect(loaded?.runs?.[1].route).toEqual(gpsRoute(2))
    expect(normalizeAppDataWithReport(loaded ?? {}).issues).toEqual([])

    // 雲端備份裡保留的是「轉換前」的舊格式原文
    const { getAuth: auth } = await import('firebase/auth')
    const backup = await rawDocument(`users/${auth().currentUser?.uid}/backups/backup-legacy-route`)
    expect(backup?.source).toBe('local')
    const payload = JSON.parse(String(backup?.payload)) as { original: { route: unknown } }[]
    expect(payload[0].original.route).toEqual([[25.0, 121.5], [25.009, 121.5], [25.018, 121.5]])
  })
})
