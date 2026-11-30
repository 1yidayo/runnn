import { vi } from 'vitest'
import { createInitialData, type AppData, type RunRecord } from '../data'

export const STORAGE_KEY = 'runnn-data'

/** 把資料寫進 localStorage，模擬「使用者先前已保存的資料」。 */
export function seed(overrides: Partial<AppData> = {}) {
  const data: AppData = { ...createInitialData(), ...overrides }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  return data
}

/** 讀出 App 實際寫入 localStorage 的資料（本機模式的資料庫）。 */
export function stored(): AppData {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (raw === null) throw new Error('localStorage 中沒有 runnn-data')
  return JSON.parse(raw) as AppData
}

export function makeRun(overrides: Partial<RunRecord> = {}): RunRecord {
  return {
    id: overrides.id ?? `run-${Math.random().toString(36).slice(2)}`,
    date: new Date().toISOString(),
    distance: 5,
    duration: 1800,
    pace: '6\'00"',
    route: [],
    mood: '',
    note: '',
    visibility: 'friends',
    ...overrides,
  }
}

type PositionCallback = (position: { coords: { latitude: number; longitude: number } }) => void
type ErrorCallback = (error: { code: number; PERMISSION_DENIED: number; POSITION_UNAVAILABLE: number; TIMEOUT: number }) => void

/** 以可控的假 GPS 取代 navigator.geolocation。 */
export function mockGeolocation() {
  const watchers = new Map<number, { success: PositionCallback; error: ErrorCallback }>()
  let nextId = 1
  const geolocation = {
    watchPosition: vi.fn<(success: PositionCallback, error: ErrorCallback) => number>((success, error) => {
      const id = nextId++
      watchers.set(id, { success, error })
      return id
    }),
    clearWatch: vi.fn<(id: number) => void>((id) => { watchers.delete(id) }),
  }
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: geolocation })
  return {
    geolocation,
    emit(latitude: number, longitude: number) {
      for (const { success } of watchers.values()) success({ coords: { latitude, longitude } })
    },
    deny() {
      for (const { error } of watchers.values()) error({ code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 })
    },
  }
}

export function removeGeolocation() {
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: undefined })
}
