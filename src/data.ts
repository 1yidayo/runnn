export type TabId = 'overview' | 'run' | 'training' | 'history' | 'community' | 'stats' | 'profile'
export type RunRecord = {
  id: string
  date: string
  distance: number
  duration: number
  pace: string
  route: [number, number][]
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

const visibilities: readonly RunRecord['visibility'][] = ['friends', 'public', 'private']

const isNonNegativeNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

/** 保存的資料來自 localStorage / Firestore，不可信任；必要欄位缺漏或型別錯誤的紀錄一律排除（AC-10-6）。 */
function normalizeRun(run: unknown): RunRecord | null {
  if (typeof run !== 'object' || run === null) return null
  const candidate = run as Record<string, unknown>
  if (typeof candidate.id !== 'string' || candidate.id === '') return null
  if (typeof candidate.date !== 'string' || Number.isNaN(Date.parse(candidate.date))) return null
  if (!isNonNegativeNumber(candidate.distance) || !isNonNegativeNumber(candidate.duration)) return null
  return {
    ...(candidate as unknown as RunRecord),
    pace: typeof candidate.pace === 'string' ? candidate.pace : '--',
    route: Array.isArray(candidate.route) ? candidate.route as RunRecord['route'] : [],
    mood: typeof candidate.mood === 'string' ? candidate.mood : '',
    note: typeof candidate.note === 'string' ? candidate.note : '',
    visibility: visibilities.includes(candidate.visibility as RunRecord['visibility'])
      ? candidate.visibility as RunRecord['visibility']
      : 'friends',
  }
}

export function normalizeAppData(data: PersistedAppData): AppData {
  const initial = createInitialData()
  return {
    ...initial,
    ...data,
    profile: { ...initial.profile, ...data.profile },
    runs: Array.isArray(data.runs)
      ? data.runs.map(normalizeRun).filter((run): run is RunRecord => run !== null)
      : initial.runs,
    feed: Array.isArray(data.feed) ? data.feed : initial.feed,
    challenges: Array.isArray(data.challenges) ? data.challenges : initial.challenges,
    friends: Array.isArray(data.friends) ? data.friends : initial.friends,
    incomingRequests: Array.isArray(data.incomingRequests) ? data.incomingRequests : initial.incomingRequests,
    outgoingRequests: Array.isArray(data.outgoingRequests) ? data.outgoingRequests : initial.outgoingRequests,
  }
}
