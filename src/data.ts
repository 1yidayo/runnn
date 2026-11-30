export type TabId = 'overview' | 'run' | 'training' | 'history' | 'community' | 'stats' | 'profile'
/**
 * 路線上的一個 GPS 點。以物件保存：Firestore 不支援「陣列裡的陣列」，
 * 舊版的 [lat, lng] 巢狀陣列格式會讓整份資料寫不進雲端（AC-10-18）。讀到舊格式時自動轉換（AC-10-19）。
 */
export type RoutePoint = { lat: number; lng: number }
export type RunRecord = {
  id: string
  date: string
  distance: number
  duration: number
  pace: string
  route: RoutePoint[]
  mood: string
  note: string
  visibility: 'friends' | 'public' | 'private'
}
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
  challenges: { id: string; name: string; goal: number; progress: number; daysLeft: number; joined: boolean }[]
  friends: string[]
  incomingRequests: string[]
  outgoingRequests: string[]
}
type PersistedAppData = Omit<Partial<AppData>, 'profile' | 'runs'> & {
  profile?: Partial<AppData['profile']>
  runs?: Array<
    Pick<RunRecord, 'id' | 'date' | 'distance' | 'duration' | 'pace'> &
    Partial<Pick<RunRecord, 'route' | 'mood' | 'note' | 'visibility'>>
  >
}

const daysAgo = (days: number, hour: number) => {
  const date = new Date()
  date.setDate(date.getDate() - days)
  date.setHours(hour, 0, 0, 0)
  return date.toISOString()
}

export function createInitialData(): AppData {
  return {
    profile: { name: '跑者', avatar: '跑', bio: '每一步，都在成為更好的自己。' },
    runs: [
      { id: 'sample-1', date: daysAgo(0, 7), distance: 4.2, duration: 1830, pace: '7\'15"', route: [], mood: '', note: '', visibility: 'friends' },
      { id: 'sample-2', date: daysAgo(1, 18), distance: 3.5, duration: 1500, pace: '7\'08"', route: [], mood: '放鬆愉快', note: '黃昏的風很舒服，跑完心情好多了。', visibility: 'friends' },
      { id: 'sample-3', date: daysAgo(3, 6), distance: 5.1, duration: 2230, pace: '7\'17"', route: [], mood: '', note: '', visibility: 'friends' },
      { id: 'sample-4', date: daysAgo(8, 7), distance: 4.0, duration: 1740, pace: '7\'15"', route: [], mood: '', note: '', visibility: 'friends' },
      { id: 'sample-5', date: daysAgo(10, 18), distance: 3.2, duration: 1410, pace: '7\'20"', route: [], mood: '', note: '', visibility: 'friends' },
    ],
    feed: [
      { id: 'post-1', author: '小晴', avatar: '小', avatarColor: 'avatar-peach', time: '12 分鐘前', message: '今天的晨跑意外地順！慢慢跑，也是在往前進 🌿', distance: 5.2, duration: '36:18', pace: '6\'59"', likes: 12, liked: false, comments: [{ author: 'Wei', text: '配速很穩耶，太厲害了！' }] },
      { id: 'post-2', author: 'Wei', avatar: 'W', avatarColor: 'avatar-lavender', time: '1 小時前', message: '完成本週第一個長距離，週末繼續加油！', distance: 8.0, duration: '57:42', pace: '7\'13"', likes: 8, liked: true, comments: [{ author: '小晴', text: '一起完成週目標！' }, { author: '阿哲', text: '下次約跑 🙌' }] },
      { id: 'post-3', author: '阿哲', avatar: '阿', avatarColor: 'avatar-blue', time: '昨天', message: '下班後跑一下，今天也有好好照顧自己。', distance: 3.8, duration: '25:06', pace: '6\'36"', likes: 5, liked: false, comments: [] },
    ],
    challenges: [
      { id: 'challenge-1', name: '十一月一起跑 40 km', goal: 40, progress: 26.4, daysLeft: 12, joined: true },
      { id: 'challenge-2', name: '週末晨跑小隊', goal: 20, progress: 12, daysLeft: 5, joined: false },
    ],
    friends: ['小晴', 'Wei', '阿哲'],
    incomingRequests: ['小安'],
    outgoingRequests: [],
  }
}

export function weeklyDistance(runs: RunRecord[]) {
  const start = new Date()
  start.setDate(start.getDate() - (start.getDay() + 6) % 7)
  start.setHours(0, 0, 0, 0)
  return runs.filter((run) => new Date(run.date) >= start).reduce((sum, run) => sum + run.distance, 0)
}

/**
 * 配速＝顯示的時間 ÷ 顯示的距離（0.01 km），四捨五入到秒，確保距離、時間、配速三者一致（AC-08-1、AC-10-1）。
 * 顯示距離為 0 時無法計算，回傳「--」。
 */
export function formatPace(km: number, seconds: number) {
  const shownKm = Math.round(km * 100) / 100
  if (shownKm <= 0) return '--'
  const secondsPerKm = Math.round(seconds / shownKm)
  return `${Math.floor(secondsPerKm / 60)}'${(secondsPerKm % 60).toString().padStart(2, '0')}"`
}

/** 載入時發現的異常紀錄：原始內容、處理結果與原因。會在修正後的資料覆寫前寫入備份（AC-10-13、AC-10-14）。 */
export type RunIssue = {
  status: 'repaired' | 'rejected'
  original: unknown
  problems: string[]
}

const visibilities: readonly RunRecord['visibility'][] = ['friends', 'public', 'private']
const NUMERIC_STRING = /^\s*\d+(\.\d+)?\s*$/

/** 非負有限數值；數字字串可無損轉換（AC-10-6），其餘（負數、NaN、Infinity、非數字字串）無法得知正確值（AC-10-12）。 */
function readNonNegativeNumber(value: unknown, field: string, problems: string[]): number | null {
  if (typeof value === 'number') {
    if (Number.isFinite(value) && value >= 0) return value
    problems.push(`${field} 不是非負的有限數值（${String(value)}），無法修復`)
    return null
  }
  if (typeof value === 'string' && NUMERIC_STRING.test(value)) {
    problems.push(`${field} 為數字字串「${value}」，已轉為數字`)
    return Number(value)
  }
  problems.push(`${field} 無法轉為數值（${JSON.stringify(value) ?? String(value)}），無法修復`)
  return null
}

function readDate(value: unknown, problems: string[]): string | null {
  if (typeof value === 'string' && !Number.isNaN(Date.parse(value))) return value
  if (typeof value === 'number' && Number.isFinite(value)) {
    problems.push(`date 為時間戳記 ${value}，已轉為 ISO 日期`)
    return new Date(value).toISOString()
  }
  problems.push(`date 無法解析（${JSON.stringify(value) ?? String(value)}），無法修復`)
  return null
}

const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/**
 * 讀一個路線點。新格式 { lat, lng } 直接使用；舊格式 [lat, lng] 轉成新格式並標記 legacy（AC-10-19）；
 * 新格式多出的欄位會被移除並標記 trimmed（原始內容會進備份）。其他形狀回傳 null（AC-10-6：移除非座標元素）。
 */
function readRoutePoint(point: unknown): { point: RoutePoint; legacy: boolean; trimmed: boolean } | null {
  if (Array.isArray(point)) {
    const [lat, lng] = point as unknown[]
    return point.length === 2 && isFiniteNumber(lat) && isFiniteNumber(lng) ? { point: { lat, lng }, legacy: true, trimmed: false } : null
  }
  if (typeof point === 'object' && point !== null) {
    const { lat, lng, ...rest } = point as Record<string, unknown>
    return isFiniteNumber(lat) && isFiniteNumber(lng) ? { point: { lat, lng }, legacy: false, trimmed: Object.keys(rest).length > 0 } : null
  }
  return null
}

/**
 * 保存的資料來自 localStorage / Firestore，不可信任。
 * 可無損轉換的錯誤 → 修復（AC-10-6）；無法得知正確值的錯誤 → 排除（AC-10-12）。
 * 舊版資料「缺少」選填欄位屬正常相容情境（AC-10-7），補預設值但不視為異常。
 */
function normalizeRun(run: unknown): { run: RunRecord | null; issue: RunIssue | null } {
  if (typeof run !== 'object' || run === null || Array.isArray(run)) {
    return { run: null, issue: { status: 'rejected', original: run, problems: ['紀錄不是物件，無法修復'] } }
  }
  const candidate = run as Record<string, unknown>
  const fatal: string[] = []
  const repairs: string[] = []

  // 每個必要欄位：讀得出值 → 說明（若有）屬於修復；讀不出值 → 說明屬於無法修復的原因。
  const required = <T,>(read: (notes: string[]) => T | null) => {
    const notes: string[] = []
    const value = read(notes)
    ;(value === null ? fatal : repairs).push(...notes)
    return value
  }
  const date = required((notes) => readDate(candidate.date, notes))
  const distance = required((notes) => readNonNegativeNumber(candidate.distance, 'distance', notes))
  const duration = required((notes) => readNonNegativeNumber(candidate.duration, 'duration', notes))

  if (date === null || distance === null || duration === null) {
    return { run: null, issue: { status: 'rejected', original: run, problems: [...fatal, ...repairs] } }
  }

  let id: string
  if (typeof candidate.id === 'string' && candidate.id !== '') {
    id = candidate.id
  } else {
    id = `repaired-${crypto.randomUUID()}`
    repairs.push('缺少 id，已補上新的 id')
  }

  let pace: string
  if (typeof candidate.pace === 'string') {
    pace = candidate.pace
  } else {
    pace = formatPace(distance, duration)
    repairs.push('pace 缺漏或不是字串，已依距離與時間重新計算')
  }

  const route: RunRecord['route'] = []
  if (Array.isArray(candidate.route)) {
    let legacy = 0
    let invalid = 0
    let trimmed = 0
    for (const raw of candidate.route as unknown[]) {
      const read = readRoutePoint(raw)
      if (!read) { invalid += 1; continue }
      route.push(read.point)
      if (read.legacy) legacy += 1
      if (read.trimmed) trimmed += 1
    }
    // 舊格式轉換也算「修復」：回報後由呼叫端先備份原始內容，才覆寫成新格式（AC-10-13、AC-10-14、AC-10-19）。
    if (legacy) repairs.push(`route 為舊的巢狀陣列格式 [lat, lng]（${legacy} 個點），已轉換成 [{ lat, lng }]`)
    if (trimmed) repairs.push(`route 座標點含 lat、lng 以外的欄位（${trimmed} 個點），已只保留 lat、lng`)
    if (invalid) repairs.push('route 內含非座標的元素，已移除這些元素')
  } else if (candidate.route !== undefined) {
    repairs.push('route 不是陣列，已改為空路線')
  }

  const text = (field: 'mood' | 'note') => {
    const value = candidate[field]
    if (typeof value === 'string') return value
    if (value !== undefined) repairs.push(`${field} 不是字串，已改為空字串`)
    return ''
  }
  const mood = text('mood')
  const note = text('note')

  let visibility: RunRecord['visibility'] = 'friends'
  if (visibilities.includes(candidate.visibility as RunRecord['visibility'])) {
    visibility = candidate.visibility as RunRecord['visibility']
  } else if (candidate.visibility !== undefined) {
    repairs.push(`visibility 為無效值（${JSON.stringify(candidate.visibility)}），已改為好友可見`)
  }

  const normalized: RunRecord = { ...(candidate as unknown as RunRecord), id, date, distance, duration, pace, route, mood, note, visibility }
  return { run: normalized, issue: repairs.length ? { status: 'repaired', original: run, problems: repairs } : null }
}

/** 正規化保存的資料，並回報所有被修復或排除的跑步紀錄（供備份使用）。 */
export function normalizeAppDataWithReport(data: PersistedAppData): { data: AppData; issues: RunIssue[] } {
  const initial = createInitialData()
  const issues: RunIssue[] = []
  const runs: RunRecord[] = []
  if (Array.isArray(data.runs)) {
    for (const raw of data.runs as unknown[]) {
      const { run, issue } = normalizeRun(raw)
      if (run) runs.push(run)
      if (issue) issues.push(issue)
    }
  }
  return { data: normalizeCollections(data, initial, Array.isArray(data.runs) ? runs : initial.runs), issues }
}

export function normalizeAppData(data: PersistedAppData): AppData {
  return normalizeAppDataWithReport(data).data
}

function normalizeCollections(data: PersistedAppData, initial: AppData, runs: RunRecord[]): AppData {
  return {
    ...initial,
    ...data,
    profile: { ...initial.profile, ...data.profile },
    runs,
    feed: Array.isArray(data.feed) ? data.feed : initial.feed,
    challenges: Array.isArray(data.challenges) ? data.challenges : initial.challenges,
    friends: Array.isArray(data.friends) ? data.friends : initial.friends,
    incomingRequests: Array.isArray(data.incomingRequests) ? data.incomingRequests : initial.incomingRequests,
    outgoingRequests: Array.isArray(data.outgoingRequests) ? data.outgoingRequests : initial.outgoingRequests,
  }
}
