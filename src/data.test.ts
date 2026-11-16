import { afterEach, describe, expect, it, vi } from 'vitest'
import { createInitialData, normalizeAppData, weeklyDistance } from './data'
import { makeRun } from './test/helpers'

describe('normalizeAppData', () => {
  it('AC-10-7: fills in profile and run fields missing from older saved data', () => {
    const data = normalizeAppData({
      profile: { name: '測試跑者' },
      runs: [{
        id: 'run-1',
        date: '2026-11-09T08:00:00.000Z',
        distance: 5,
        duration: 1800,
        pace: '6\'00"',
      }],
    })

    expect(data.profile).toEqual({
      name: '測試跑者',
      avatar: '跑',
      bio: '每一步，都在成為更好的自己。',
    })
    expect(data.runs[0]).toEqual({
      id: 'run-1',
      date: '2026-11-09T08:00:00.000Z',
      distance: 5,
      duration: 1800,
      pace: '6\'00"',
      route: [],
      mood: '',
      note: '',
      visibility: 'friends',
    })
  })

  it('AC-10-7: uses the initial data when saved collections are missing', () => {
    const initialData = createInitialData()
    const data = normalizeAppData({})

    expect(data.runs).toEqual(initialData.runs)
    expect(data.feed).toEqual(initialData.feed)
    expect(data.challenges).toEqual(initialData.challenges)
    expect(data.friends).toEqual(initialData.friends)
  })

  it('AC-10-7: keeps an explicitly empty run list instead of replacing it with sample runs', () => {
    expect(normalizeAppData({ runs: [] }).runs).toEqual([])
  })

  describe('AC-10-6: 型別防衛 — 排除欄位缺漏或型別錯誤的跑步紀錄', () => {
    const valid = makeRun({ id: 'valid', distance: 3, duration: 900 })

    it.each([
      ['distance 是字串', { distance: '5' }],
      ['distance 是負數', { distance: -1 }],
      ['distance 是 NaN', { distance: Number.NaN }],
      ['distance 是 Infinity', { distance: Number.POSITIVE_INFINITY }],
      ['duration 是負數', { duration: -10 }],
      ['duration 是字串', { duration: '1800' }],
      ['缺少 id', { id: undefined }],
      ['date 無法解析', { date: 'not-a-date' }],
    ])('%s 的紀錄被排除，有效紀錄保留', (_label, patch) => {
      const invalid = { ...makeRun({ id: 'invalid' }), ...patch }
      const data = normalizeAppData({ runs: [invalid, valid] } as unknown as Parameters<typeof normalizeAppData>[0])

      expect(data.runs.map((run) => run.id)).toEqual(['valid'])
    })

    it('runs 不是陣列時改用預設資料', () => {
      const data = normalizeAppData({ runs: 'oops' } as unknown as Parameters<typeof normalizeAppData>[0])
      expect(data.runs).toEqual(createInitialData().runs)
    })

    it('跑步紀錄本身不是物件（null、數字）時被排除', () => {
      const data = normalizeAppData({ runs: [null, 42, valid] } as unknown as Parameters<typeof normalizeAppData>[0])
      expect(data.runs.map((run) => run.id)).toEqual(['valid'])
    })

    it('distance 為 0 是合法邊界值（例如沒有 GPS 只計時），應保留', () => {
      const data = normalizeAppData({ runs: [makeRun({ id: 'zero', distance: 0, duration: 60 })] })
      expect(data.runs.map((run) => run.id)).toEqual(['zero'])
    })
  })

  it.each(['everyone', 42, null])('AC-05-4: 公開範圍為無效值 %s 時視為「好友可見」', (visibility) => {
    const run = { ...makeRun({ id: 'r' }), visibility }
    const data = normalizeAppData({ runs: [run] } as unknown as Parameters<typeof normalizeAppData>[0])
    expect(data.runs[0].visibility).toBe('friends')
  })

  it.each(['friends', 'public', 'private'] as const)('AC-05-4: 合法的公開範圍 %s 保持原值', (visibility) => {
    const data = normalizeAppData({ runs: [makeRun({ id: 'r', visibility })] })
    expect(data.runs[0].visibility).toBe(visibility)
  })
})

describe('weeklyDistance — AC-12-4 週一 00:00 為一週起點', () => {
  afterEach(() => { vi.useRealTimers() })

  const at = (y: number, m: number, d: number, h = 0, min = 0, s = 0) => new Date(y, m - 1, d, h, min, s).toISOString()

  it('週三時：週一 00:00 起的紀錄計入，上週日 23:59:59 不計入', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 18, 12, 0, 0)) // 2026-11-18 週三

    const runs = [
      makeRun({ date: at(2026, 11, 16, 0, 0, 0), distance: 3 }), // 週一 00:00 → 計入
      makeRun({ date: at(2026, 11, 18, 7), distance: 4 }), // 週三 → 計入
      makeRun({ date: at(2026, 11, 15, 23, 59, 59), distance: 100 }), // 上週日 → 不計入
    ]

    expect(weeklyDistance(runs)).toBe(7)
  })

  it('週日時：本週仍從同一週的週一起算，不是從當天起算', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 22, 20, 0, 0)) // 2026-11-22 週日

    const runs = [
      makeRun({ date: at(2026, 11, 16, 8), distance: 2 }), // 同週週一
      makeRun({ date: at(2026, 11, 22, 7), distance: 5 }), // 週日當天
      makeRun({ date: at(2026, 11, 15, 8), distance: 50 }), // 上週日
    ]

    expect(weeklyDistance(runs)).toBe(7)
  })

  it('沒有紀錄時本週距離為 0', () => {
    expect(weeklyDistance([])).toBe(0)
  })
})
