import { afterEach, describe, expect, it, vi } from 'vitest'
import { createInitialData, formatPace, normalizeAppData, normalizeAppDataWithReport, weeklyDistance } from './data'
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

  describe('AC-10-6: 可無損轉換的型別錯誤 → 修復後保留', () => {
    const base = () => makeRun({ id: 'r1', date: '2026-11-09T08:00:00.000Z', distance: 5, duration: 1800, pace: '6\'00"' })
    const normalize = (run: unknown) => normalizeAppDataWithReport({ runs: [run] } as unknown as Parameters<typeof normalizeAppData>[0])

    it.each([
      ['distance 是數字字串', { distance: '5' }, { distance: 5 }],
      ['distance 是前後有空白的數字字串', { distance: ' 5.25 ' }, { distance: 5.25 }],
      ['duration 是數字字串', { duration: '1800' }, { duration: 1800 }],
      ['date 是毫秒時間戳記', { date: Date.UTC(2026, 10, 9, 8) }, { date: '2026-11-09T08:00:00.000Z' }],
      ['pace 缺漏', { pace: undefined }, { pace: '6\'00"' }],
      ['pace 不是字串', { pace: 360 }, { pace: '6\'00"' }],
      ['route 不是陣列', { route: 'oops' }, { route: [] }],
      ['route 內含非座標的元素（保留合法座標點）', { route: [{ lat: 25, lng: 121.5 }, 'x', { lat: 25.1 }, null, { lat: '25', lng: 121 }, { lat: 25.2, lng: 121.6 }] }, { route: [{ lat: 25, lng: 121.5 }, { lat: 25.2, lng: 121.6 }] }],
      ['route 座標點有多餘欄位（只保留 lat、lng）', { route: [{ lat: 25, lng: 121.5, alt: 10 }] }, { route: [{ lat: 25, lng: 121.5 }] }],
      ['mood 不是字串', { mood: 3 }, { mood: '' }],
      ['note 不是字串', { note: { text: 'x' } }, { note: '' }],
      ['visibility 為無效值', { visibility: 'everyone' }, { visibility: 'friends' }],
    ])('%s：修復並回報為 repaired', (_label, patch, expected) => {
      const original = { ...base(), ...patch }
      const { data, issues } = normalize(original)

      expect(data.runs).toHaveLength(1)
      expect(data.runs[0]).toEqual({ ...base(), ...expected })
      expect(issues).toHaveLength(1)
      expect(issues[0].status).toBe('repaired')
      expect(issues[0].original).toEqual(original)
      expect(issues[0].problems.length).toBeGreaterThan(0)
    })

    it('缺少 id：補上新的 id，其餘欄位保持原值', () => {
      const original = { ...base(), id: undefined }
      const { data, issues } = normalize(original)

      expect(data.runs[0].id).toMatch(/^repaired-.+/)
      expect({ ...data.runs[0], id: 'x' }).toEqual({ ...base(), id: 'x' })
      expect(issues[0]).toMatchObject({ status: 'repaired', original })
    })

    it('正確的紀錄不會被回報', () => {
      expect(normalize(base()).issues).toEqual([])
    })

    it('舊版缺少選填欄位（AC-10-7 相容）不算異常，不觸發備份', () => {
      const legacy = { id: 'r1', date: '2026-11-09T08:00:00.000Z', distance: 5, duration: 1800, pace: '6\'00"' }
      expect(normalize(legacy).issues).toEqual([])
    })

    it('distance 為 0 是合法邊界值（沒有 GPS 只計時），不算異常', () => {
      const { data, issues } = normalize(makeRun({ id: 'zero', distance: 0, duration: 60, pace: '--' }))
      expect(data.runs.map((run) => run.id)).toEqual(['zero'])
      expect(issues).toEqual([])
    })
  })

  describe('AC-10-19: 舊的巢狀陣列路線 [lat, lng] → 轉換成 [{ lat, lng }]，並回報為 repaired（交給備份）', () => {
    const base = () => makeRun({ id: 'r1', date: '2026-11-09T08:00:00.000Z', distance: 1, duration: 300, pace: '5\'00"' })
    const normalize = (run: unknown) => normalizeAppDataWithReport({ runs: [run] } as unknown as Parameters<typeof normalizeAppData>[0])

    it('全部是舊格式：逐點轉換，順序與數值完全不變', () => {
      const original = { ...base(), route: [[25.0, 121.5], [25.009, 121.5], [-33.8688, 151.2093]] }
      const { data, issues } = normalize(original)

      expect(data.runs[0]).toEqual({ ...base(), route: [{ lat: 25.0, lng: 121.5 }, { lat: 25.009, lng: 121.5 }, { lat: -33.8688, lng: 151.2093 }] })
      expect(issues).toEqual([{
        status: 'repaired',
        original,
        problems: ['route 為舊的巢狀陣列格式 [lat, lng]（3 個點），已轉換成 [{ lat, lng }]'],
      }])
    })

    it('回報的 original 是轉換前的原始內容（備份存的是舊格式，不是轉換後的）', () => {
      const original = { ...base(), route: [[25.0, 121.5]] }
      const { issues } = normalize(original)
      expect((issues[0].original as { route: unknown }).route).toEqual([[25.0, 121.5]])
    })

    it('新舊格式混在一起：都保留並轉成新格式，只計算舊格式的點數', () => {
      const { data, issues } = normalize({ ...base(), route: [{ lat: 25, lng: 121.5 }, [25.1, 121.6], { lat: 25.2, lng: 121.7 }] })
      expect(data.runs[0].route).toEqual([{ lat: 25, lng: 121.5 }, { lat: 25.1, lng: 121.6 }, { lat: 25.2, lng: 121.7 }])
      expect(issues[0].problems).toEqual(['route 為舊的巢狀陣列格式 [lat, lng]（1 個點），已轉換成 [{ lat, lng }]'])
    })

    it.each([
      ['少一個值', [25.1]],
      ['多一個值', [25.1, 121.6, 10]],
      ['字串', ['25.1', '121.6']],
      ['NaN', [Number.NaN, 121.6]],
      ['Infinity', [25.1, Number.POSITIVE_INFINITY]],
      ['空陣列', []],
    ])('舊格式但%s：移除該點，其他點照常轉換', (_label, bad) => {
      const { data, issues } = normalize({ ...base(), route: [[25, 121.5], bad] })
      expect(data.runs[0].route).toEqual([{ lat: 25, lng: 121.5 }])
      expect(issues[0].problems).toEqual([
        'route 為舊的巢狀陣列格式 [lat, lng]（1 個點），已轉換成 [{ lat, lng }]',
        'route 內含非座標的元素，已移除這些元素',
      ])
    })

    it('邊界座標（0、±90、±180）照常轉換', () => {
      const { data } = normalize({ ...base(), route: [[0, 0], [90, 180], [-90, -180]] })
      expect(data.runs[0].route).toEqual([{ lat: 0, lng: 0 }, { lat: 90, lng: 180 }, { lat: -90, lng: -180 }])
    })

    it('已經是新格式：不回報、不觸發備份', () => {
      expect(normalize({ ...base(), route: [{ lat: 25, lng: 121.5 }] }).issues).toEqual([])
    })

    it('轉換後的資料不含任何巢狀陣列（Firestore 寫得進去）', () => {
      const { data } = normalize({ ...base(), route: [[25, 121.5], [25.1, 121.6]] })
      const hasNestedArray = (value: unknown, insideArray = false): boolean =>
        Array.isArray(value)
          ? insideArray || value.some((item) => hasNestedArray(item, true))
          : typeof value === 'object' && value !== null && Object.values(value).some((item) => hasNestedArray(item, false))
      expect(hasNestedArray(data)).toBe(false)
    })
  })

  describe('AC-10-12: 無法得知正確值 → 排除並回報為 rejected', () => {
    const valid = makeRun({ id: 'valid', distance: 3, duration: 900 })

    it.each([
      ['distance 是負數', { distance: -1 }],
      ['distance 是 NaN', { distance: Number.NaN }],
      ['distance 是 Infinity', { distance: Number.POSITIVE_INFINITY }],
      ['distance 是非數字字串', { distance: '五公里' }],
      ['distance 是空字串', { distance: '' }],
      ['distance 是負數字串', { distance: '-3' }],
      ['duration 是負數', { duration: -10 }],
      ['duration 是非數字字串', { duration: 'abc' }],
      ['date 無法解析', { date: 'not-a-date' }],
      ['date 缺漏', { date: undefined }],
    ])('%s：排除，有效紀錄保留', (_label, patch) => {
      const invalid = { ...makeRun({ id: 'invalid' }), ...patch }
      const { data, issues } = normalizeAppDataWithReport({ runs: [invalid, valid] } as unknown as Parameters<typeof normalizeAppData>[0])

      expect(data.runs.map((run) => run.id)).toEqual(['valid'])
      expect(issues).toHaveLength(1)
      expect(issues[0]).toMatchObject({ status: 'rejected', original: invalid })
      expect(issues[0].problems.length).toBeGreaterThan(0)
    })

    it('紀錄本身不是物件（null、數字）時排除並回報原始值', () => {
      const { data, issues } = normalizeAppDataWithReport({ runs: [null, 42, valid] } as unknown as Parameters<typeof normalizeAppData>[0])
      expect(data.runs.map((run) => run.id)).toEqual(['valid'])
      expect(issues.map((issue) => [issue.status, issue.original])).toEqual([['rejected', null], ['rejected', 42]])
    })

    it('runs 不是陣列時改用預設資料', () => {
      const data = normalizeAppData({ runs: 'oops' } as unknown as Parameters<typeof normalizeAppData>[0])
      expect(data.runs).toEqual(createInitialData().runs)
    })

    it('normalizeAppData（不含報告）與 normalizeAppDataWithReport 的資料一致', () => {
      const raw = { runs: [{ ...valid, distance: '3' }, { ...valid, id: 'bad', distance: -1 }] } as unknown as Parameters<typeof normalizeAppData>[0]
      expect(normalizeAppData(raw)).toEqual(normalizeAppDataWithReport(raw).data)
    })
  })

  describe('formatPace — AC-08-1 / AC-10-1 配速＝顯示時間 ÷ 顯示距離（四捨五入到秒）', () => {
    it.each([
      [1, 300, '5\'00"'],
      [1.0008, 300, '5\'00"'], // 顯示為 1.00 km
      [1.0008, 360, '6\'00"'],
      [5, 1801, '6\'00"'], // 360.2 秒 → 6'00"
      [5, 1803, '6\'01"'], // 360.6 秒 → 6'01"
      [3, 1200, '6\'40"'],
    ])('%s km / %s 秒 → %s', (km, seconds, expected) => {
      expect(formatPace(km, seconds)).toBe(expected)
    })

    it.each([
      [0, 60],
      [0.004, 60], // 顯示為 0.00 km
      [-1, 60],
    ])('顯示距離為 0 或負數（%s km）時為「--」', (km, seconds) => {
      expect(formatPace(km, seconds)).toBe('--')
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
