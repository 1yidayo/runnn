import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Award, BarChart3, CalendarDays,
  Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, Compass, Flame, Footprints,
  Heart, MapPin, Menu, MessageCircle, MoreHorizontal, Pause, Play, Plus, Route, Send,
  Share2, ShieldCheck, Sparkles, Target, Trophy, UserRound, Users, X, Download,
} from 'lucide-react'
import { appendLocalBackup, buildBackupExport, readLocalBackups, type BackupEntry } from './backup'
import { createInitialData, formatPace, normalizeAppData, normalizeAppDataWithReport, weeklyDistance, type AppData, type FeedPost, type RoutePoint, type RunIssue, type RunRecord, type TabId } from './data'
import { backupCloudData, firebaseEnabled, loadCloudData, saveCloudData } from './firebase'
import './App.css'

const navigation: { id: TabId; label: string; icon: typeof Activity }[] = [
  { id: 'overview', label: '總覽', icon: BarChart3 },
  { id: 'run', label: '開始跑步', icon: Footprints },
  { id: 'training', label: '訓練課表', icon: CalendarDays },
  { id: 'history', label: '跑步紀錄', icon: Route },
  { id: 'community', label: '好友動態', icon: Users },
  { id: 'stats', label: '數據成就', icon: Trophy },
  { id: 'profile', label: '個人檔案', icon: UserRound },
]

const today = new Date()
const formatDate = (date: Date) => new Intl.DateTimeFormat('zh-TW', { month: 'long', day: 'numeric', weekday: 'long' }).format(date)
const formatDistance = (km: number) => `${km.toFixed(2)} km`
const formatDuration = (seconds: number) => `${Math.floor(seconds / 3600).toString().padStart(2, '0')}:${Math.floor(seconds / 60 % 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`
const paceFor = formatPace
const haversine = (a: RoutePoint, b: RoutePoint) => {
  const radians = (value: number) => value * Math.PI / 180
  const dLat = radians(b.lat - a.lat)
  const dLon = radians(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

/** 讀取本機資料並回報需要修復／排除的紀錄；資料損毀時整份原文列為「已排除」，交給備份保存（AC-10-5、AC-10-13）。 */
function loadLocalData(): { data: AppData; issues: RunIssue[] } {
  const saved = localStorage.getItem('runnn-data')
  if (saved === null) return { data: createInitialData(), issues: [] }
  try {
    return normalizeAppDataWithReport(JSON.parse(saved) as Partial<AppData>)
  } catch (error) {
    console.warn('本機資料讀取失敗，已改用預設資料（原文已保存到備份區）', error)
    return { data: createInitialData(), issues: [{ status: 'rejected', original: saved, problems: ['本機資料不是合法 JSON，無法修復'] }] }
  }
}

function App() {
  const [initialLoad] = useState(loadLocalData)
  const [data, setData] = useState<AppData>(initialLoad.data)
  const latestData = useRef(data)
  const [tab, setTab] = useState<TabId>('overview')
  const [menuOpen, setMenuOpen] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [distance, setDistance] = useState(0)
  const [routePoints, setRoutePoints] = useState<RoutePoint[]>([])
  const [runState, setRunState] = useState<'idle' | 'running' | 'paused'>('idle')
  const [syncMessage, setSyncMessage] = useState('')
  const [cloudReady, setCloudReady] = useState(!firebaseEnabled)
  const [cloudLoading, setCloudLoading] = useState(firebaseEnabled)
  const [trainingGoal, setTrainingGoal] = useState('完成第一場 5K')
  const [trainingLevel, setTrainingLevel] = useState('剛開始跑步')
  const [daysPerWeek, setDaysPerWeek] = useState('3')
  const [generated, setGenerated] = useState(false)
  const [selectedRun, setSelectedRun] = useState<string | null>(null)
  const [journalRun, setJournalRun] = useState<string | null>(null)
  const [journalDraft, setJournalDraft] = useState({ mood: '充滿活力', note: '' })
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({})
  const [newChallenge, setNewChallenge] = useState(false)
  const [challengeName, setChallengeName] = useState('')
  const [year, setYear] = useState(today.getFullYear())
  const [gpsMessage, setGpsMessage] = useState('')
  const [runNotice, setRunNotice] = useState('')
  const timer = useRef<number | null>(null)
  const gpsWatch = useRef<number | null>(null)
  const previousPosition = useRef<RoutePoint | null>(null)

  // AC-10-13：必須宣告在「寫回 runnn-data」的 effect 之前 —— React 依宣告順序執行 effect，
  // 確保原始內容先進備份區，修正後的資料才覆寫本機資料。
  useEffect(() => {
    appendLocalBackup('local', initialLoad.issues)
  }, [initialLoad])

  useEffect(() => {
    latestData.current = data
    localStorage.setItem('runnn-data', JSON.stringify(data))
  }, [data])

  useEffect(() => {
    if (!firebaseEnabled) return
    let active = true
    loadCloudData().then(async (cloudData) => {
      if (!active) return
      if (!cloudData) {
        setCloudReady(true)
        setSyncMessage('已連線 Firebase')
        return
      }
      const { issues } = normalizeAppDataWithReport(cloudData)
      const merged = () => normalizeAppData({ ...latestData.current, ...cloudData })
      if (issues.length === 0) {
        setData(merged())
        setCloudReady(true)
        setSyncMessage('已連線 Firebase')
        return
      }
      // AC-10-14：雲端資料有異常 → 先備份（本機＋雲端 backups collection），成功後才把修正後的資料寫回雲端。
      const entry: BackupEntry = appendLocalBackup('cloud', issues)
        ?? { id: crypto.randomUUID(), createdAt: new Date().toISOString(), source: 'cloud', issues }
      try {
        await backupCloudData(entry)
      } catch (error) {
        // AC-10-15：沒有雲端備份就不覆寫雲端原始資料；本機照常使用。
        console.error('Firebase 備份失敗', error)
        if (active) {
          setData(merged())
          setSyncMessage('雲端備份失敗，已暫停雲端同步')
        }
        return
      }
      if (!active) return
      const repaired = merged()
      setData(repaired)
      setCloudReady(true)
      setSyncMessage('已連線 Firebase')
      await saveCloudData(repaired).then(() => { if (active) setSyncMessage('已同步 Firebase') }).catch((error: unknown) => {
        console.error('Firebase 儲存失敗', error)
        if (active) setSyncMessage('Firebase 同步失敗，資料仍保存在本機')
      })
    }).catch((error: unknown) => {
      console.error('Firebase 載入失敗', error)
      if (active) {
        setCloudReady(true)
        setSyncMessage('Firebase 連線失敗，目前使用本機資料')
      }
    }).finally(() => {
      if (active) setCloudLoading(false)
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (runState !== 'running') return
    timer.current = window.setInterval(() => setElapsed((value) => value + 1), 1000)
    if (navigator.geolocation) {
      gpsWatch.current = navigator.geolocation.watchPosition((position) => {
        // 路線點一律存成 { lat, lng }：Firestore 不接受巢狀陣列（AC-10-18）。
        const point: RoutePoint = { lat: position.coords.latitude, lng: position.coords.longitude }
        // 先算出這一步的距離再交給 updater；updater 是延遲執行的，
        // 若在 updater 內讀 previousPosition.current，會讀到已被下一行覆寫的 point，距離永遠是 0（AC-08-1）。
        const previous = previousPosition.current
        if (previous) {
          const step = haversine(previous, point)
          setDistance((value) => value + step)
        }
        previousPosition.current = point
        setRoutePoints((points) => [...points, point])
        setGpsMessage('')
      }, (error) => {
        setGpsMessage(error.code === error.PERMISSION_DENIED ? '未開放定位權限，仍可使用計時功能。' : '目前無法取得定位，請確認裝置定位服務。')
      }, { enableHighAccuracy: true, maximumAge: 3000 })
    }
    return stopTracking
  }, [runState])

  useEffect(() => () => stopTracking(), [])

  const saveData = (next: AppData) => {
    setData(next)
    if (firebaseEnabled && cloudReady) {
      saveCloudData(next).then(() => setSyncMessage('已同步 Firebase')).catch((error: unknown) => {
        console.error('Firebase 儲存失敗', error)
        setSyncMessage('Firebase 同步失敗，資料仍保存在本機')
      })
    }
  }

  function stopTracking() {
    if (timer.current !== null) window.clearInterval(timer.current)
    if (gpsWatch.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(gpsWatch.current)
    timer.current = null
    gpsWatch.current = null
  }

  const startRun = () => {
    setElapsed(0)
    setDistance(0)
    setRoutePoints([])
    previousPosition.current = null
    setGpsMessage(navigator.geolocation ? '' : '此瀏覽器不支援 GPS 定位，仍可使用計時功能。')
    setRunNotice('')
    setRunState('running')
    setTab('run')
  }

  const pauseRun = () => {
    stopTracking()
    setRunState('paused')
  }

  const resumeRun = () => {
    previousPosition.current = null
    setRunState('running')
  }

  const finishRun = () => {
    stopTracking()
    if (elapsed <= 0) {
      // AC-10-2：0 秒的跑步視為誤觸，不建立紀錄。
      setRunState('idle')
      setDistance(0)
      setRoutePoints([])
      setGpsMessage('')
      setRunNotice('跑步時間太短，未儲存紀錄。')
      return
    }
    const record: RunRecord = {
      id: crypto.randomUUID(),
      date: new Date().toISOString(),
      distance: Number(distance.toFixed(2)),
      duration: elapsed,
      pace: paceFor(distance, elapsed),
      route: routePoints,
      mood: '',
      note: '',
      visibility: 'friends',
    }
    saveData({
      ...data,
      runs: [record, ...data.runs],
      challenges: data.challenges.map((challenge) => challenge.joined
        ? { ...challenge, progress: Number((challenge.progress + record.distance).toFixed(1)) }
        : challenge),
    })
    setRunState('idle')
    setElapsed(0)
    setDistance(0)
    setRoutePoints([])
    setSelectedRun(record.id)
    setTab('history')
  }

  // AC-13-1：紀錄一律依日期由新到舊顯示，不依賴保存順序。
  const runsByDate = useMemo(() => [...data.runs].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)), [data.runs])
  const totalDistance = data.runs.reduce((sum, run) => sum + run.distance, 0)
  const totalDuration = data.runs.reduce((sum, run) => sum + run.duration, 0)
  const thisWeek = weeklyDistance(data.runs)
  const activityChart = useMemo(() => {
    const days = ['一', '二', '三', '四', '五', '六', '日']
    const start = new Date()
    const day = (start.getDay() + 6) % 7
    start.setDate(start.getDate() - day)
    return days.map((label, index) => {
      const date = new Date(start)
      date.setDate(start.getDate() + index)
      const amount = data.runs.filter((run) => {
        const runDate = new Date(run.date)
        return runDate.toDateString() === date.toDateString()
      }).reduce((sum, run) => sum + run.distance, 0)
      return { label, distance: Number(amount.toFixed(1)) }
    })
  }, [data.runs])

  const updatePost = (postId: string, update: Partial<FeedPost>) => {
    saveData({ ...data, feed: data.feed.map((post) => post.id === postId ? { ...post, ...update } : post) })
  }

  const shareYear = async () => {
    const annualRuns = data.runs.filter((run) => new Date(run.date).getFullYear() === year)
    const annualDistance = annualRuns.reduce((sum, run) => sum + run.distance, 0)
    const text = `${year} 年我在 Runnn 跑了 ${annualDistance.toFixed(1)} 公里，完成 ${annualRuns.length} 次跑步！`
    try {
      if (navigator.share) await navigator.share({ title: `${year} 跑步回顧`, text })
      else {
        await navigator.clipboard.writeText(text)
        window.alert('年度成果已複製，可以分享給好友了！')
      }
    } catch (error) {
      // AC-17-3：使用者取消（AbortError）不提示；AC-17-4：其他任何失敗（包含非 Error 的拒絕值）都要提示。
      const cancelled = typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
      if (!cancelled) window.alert('分享失敗，請稍後再試。')
    }
  }

  const exportBackups = () => {
    const backups = readLocalBackups()
    if (backups.length === 0) {
      window.alert('目前沒有任何資料備份。')
      return
    }
    const file = buildBackupExport(backups)
    const url = URL.createObjectURL(new Blob([file.content], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = file.filename
    link.click()
    URL.revokeObjectURL(url)
  }

  const addJournal = (runId: string) => {
    const runs = data.runs.map((run) => run.id === runId ? { ...run, ...journalDraft } : run)
    saveData({ ...data, runs })
    setJournalRun(null)
  }

  const shareRun = (run: RunRecord) => {
    if (run.visibility === 'private') {
      window.alert('這筆紀錄目前設為私人，請先調整公開範圍再分享。')
      return
    }
    const post: FeedPost = {
      id: crypto.randomUUID(),
      author: data.profile.name,
      avatar: data.profile.avatar,
      avatarColor: 'avatar-green',
      time: '剛剛',
      message: run.note || '完成了一次跑步，今天也為自己前進了一點。',
      distance: run.distance,
      duration: formatDuration(run.duration),
      pace: run.pace,
      likes: 0,
      liked: false,
      comments: [],
    }
    saveData({ ...data, feed: [post, ...data.feed] })
    setTab('community')
  }

  const addChallenge = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!challengeName.trim()) return
    saveData({ ...data, challenges: [{ id: crypto.randomUUID(), name: challengeName.trim(), goal: 20, progress: 0, daysLeft: 14, joined: true }, ...data.challenges] })
    setChallengeName('')
    setNewChallenge(false)
  }

  const title = navigation.find((item) => item.id === tab)?.label ?? '總覽'

  // AC-10-20：先完成初次雲端載入及必要的備份，才顯示可操作的頁面，避免舊資料覆蓋新修改。
  if (cloudLoading) {
    return (
      <main className="cloud-loading">
        <section className="panel" role="status">
          <h1>正在載入雲端資料</h1>
          <p>請稍候，資料載入完成後即可開始操作。</p>
        </section>
      </main>
    )
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setTab('overview') }}>
          <span className="brand-mark"><Activity size={20} strokeWidth={2.7} /></span>
          <span>runnn<span className="brand-dot">.</span></span>
        </a>
        <div className="workspace-label">訓練工作區</div>
        <nav className="nav-list" aria-label="主要導覽">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item ${tab === id ? 'active' : ''}`} onClick={() => { setTab(id); setMenuOpen(false) }}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              {id === 'community' && <span className="nav-count">2</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="weekly-card">
            <div className="weekly-head"><span>本週目標</span><Target size={17} /></div>
            <strong>{thisWeek.toFixed(1)} <small>/ 20 km</small></strong>
            <div className="progress-track"><span style={{ width: `${Math.min(thisWeek / 20 * 100, 100)}%` }} /></div>
            <p>{thisWeek >= 20 ? '太棒了，目標已達成！' : `再跑 ${(20 - thisWeek).toFixed(1)} km 就達標`}</p>
          </div>
          <button className="profile-mini" onClick={() => setTab('profile')}>
            <span className="avatar avatar-green">{data.profile.avatar}</span>
            <span className="profile-mini-copy"><strong>{data.profile.name}</strong><small>探索者 · Lv. 4</small></span>
            <MoreHorizontal size={18} />
          </button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu icon-button" aria-label="開啟導覽選單" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button>
          <div className="breadcrumb"><span>工作區</span><ChevronRight size={14} /><strong>{title}</strong></div>
          <div className="topbar-right">
            <span className={`sync-status ${firebaseEnabled && syncMessage.includes('失敗') ? 'sync-error' : ''}`}><span />{firebaseEnabled ? syncMessage || 'Firebase 連線中' : '本機模式'}</span>
            <button className="date-chip"><CalendarDays size={15} />{formatDate(today)}</button>
            <button className="avatar avatar-top" onClick={() => setTab('profile')} aria-label="開啟個人檔案">{data.profile.avatar}</button>
          </div>
        </header>

        <div className="page-content">
          {tab === 'overview' && (
            <>
              <div className="welcome-row">
                <div><p className="eyebrow">{formatDate(today)} <span className="eyebrow-dot" /> 第 {Math.ceil((today.getDate()) / 7)} 週訓練</p><h1>早安，{data.profile.name} <span className="wave">☀️</span></h1><p className="welcome-sub">每一步都算數，今天也為自己跑一點吧。</p></div>
                <button className="button button-dark" onClick={startRun}><Play size={16} fill="currentColor" />開始跑步</button>
              </div>
              <section className="metric-grid">
                <MetricCard label="累積距離" value={totalDistance.toFixed(1)} unit="km" icon={Route} accent="mint" change="本季持續累積" trend="up" />
                <MetricCard label="跑步次數" value={String(data.runs.length)} unit="次" icon={Footprints} accent="lavender" change="每一步都算數" trend="up" />
                <MetricCard label="總運動時間" value={`${Math.floor(totalDuration / 3600)}h ${Math.floor(totalDuration / 60 % 60)}m`} unit="" icon={Clock3} accent="peach" change="身體正在變強" trend="up" />
                <MetricCard label="連續跑步" value="4" unit="天" icon={Flame} accent="yellow" change="保持好習慣！" trend="up" />
              </section>

              <div className="dashboard-grid">
                <section className="panel activity-panel">
                  <div className="panel-heading"><div><p className="section-kicker">ACTIVITY</p><h2>活動概況</h2></div><button className="select-button">本週 <ChevronDown size={14} /></button></div>
                  <div className="chart-summary"><strong>{thisWeek.toFixed(1)} <small>km</small></strong><span className="trend-label"><ArrowUpRight size={14} />比上週多 12%</span></div>
                  <div className="activity-chart"><DistanceChart data={activityChart} label="本週每日跑步距離" /></div>
                </section>
                <section className="panel today-panel">
                  <div className="panel-heading"><div><p className="section-kicker">TODAY'S PLAN</p><h2>今日訓練</h2></div><span className="plan-tag">第 2 週</span></div>
                  <div className="today-workout"><div className="workout-icon"><Footprints size={22} /></div><div><span className="workout-type">輕鬆跑 · 恢復日</span><h3>輕鬆跑 4 公里</h3><p>用舒服的速度，享受跑步的節奏。</p></div></div>
                  <div className="workout-stats"><span><Route size={15} />4 km</span><span><Clock3 size={15} />約 28 分鐘</span><span><Activity size={15} />配速 7'00"</span></div>
                  <button className="button button-lime button-full" onClick={startRun}>開始今日訓練 <ArrowRight size={16} /></button>
                  <button className="text-button centered" onClick={() => setTab('training')}>查看完整課表</button>
                </section>
              </div>

              <div className="dashboard-grid lower-grid">
                <section className="panel recent-panel">
                  <div className="panel-heading"><div><p className="section-kicker">RECENT RUNS</p><h2>最近跑步</h2></div><button className="link-button" onClick={() => setTab('history')}>全部紀錄 <ArrowRight size={14} /></button></div>
                  {runsByDate.slice(0, 3).map((run) => <RunRow key={run.id} run={run} onClick={() => { setSelectedRun(run.id); setTab('history') }} />)}
                  {data.runs.length === 0 && <EmptyState text="完成第一次跑步後，紀錄會出現在這裡。" />}
                </section>
                <section className="panel community-panel">
                  <div className="panel-heading"><div><p className="section-kicker">COMMUNITY</p><h2>好友動態</h2></div><button className="link-button" onClick={() => setTab('community')}>查看動態 <ArrowRight size={14} /></button></div>
                  {data.feed.slice(0, 2).map((post) => <FeedItem key={post.id} post={post} onLike={() => updatePost(post.id, { liked: !post.liked, likes: post.likes + (post.liked ? -1 : 1) })} compact />)}
                </section>
              </div>
            </>
          )}

          {tab === 'run' && <RunPage runState={runState} elapsed={elapsed} distance={distance} gpsMessage={gpsMessage} runNotice={runNotice} routePoints={routePoints} onStart={startRun} onPause={pauseRun} onResume={resumeRun} onFinish={finishRun} />}
          {tab === 'training' && <TrainingPage goal={trainingGoal} setGoal={setTrainingGoal} level={trainingLevel} setLevel={setTrainingLevel} days={daysPerWeek} setDays={setDaysPerWeek} generated={generated} onGenerate={() => setGenerated(true)} onFeedback={(fatigue) => { setGenerated(true); setSyncMessage(`已依疲勞程度（${fatigue}/5）調整課表`) }} />}
          {tab === 'history' && <HistoryPage runs={runsByDate}selectedRun={selectedRun} onSelect={setSelectedRun} onJournal={(run) => { setJournalRun(run.id); setJournalDraft({ mood: run.mood || '充滿活力', note: run.note || '' }) }} onDelete={(id) => { saveData({ ...data, runs: data.runs.filter((run) => run.id !== id) }); setSelectedRun(null) }} onVisibility={(id, visibility) => saveData({ ...data, runs: data.runs.map((run) => run.id === id ? { ...run, visibility } : run) })} onShare={shareRun} />}
          {tab === 'community' && <CommunityPage data={data} updatePost={updatePost} commentDraft={commentDraft} setCommentDraft={setCommentDraft} onComment={(post, text) => { updatePost(post.id, { comments: [...post.comments, { author: data.profile.name, text }] }); setCommentDraft({ ...commentDraft, [post.id]: '' }) }} onNewChallenge={() => setNewChallenge(true)} onJoin={(id) => saveData({ ...data, challenges: data.challenges.map((challenge) => challenge.id === id ? { ...challenge, joined: !challenge.joined } : challenge) })} onRequestFriend={(name) => saveData({ ...data, outgoingRequests: [...data.outgoingRequests, name] })} onAcceptFriend={(name) => saveData({ ...data, incomingRequests: data.incomingRequests.filter((friend) => friend !== name), friends: data.friends.includes(name) ? data.friends : [...data.friends, name] })} />}
          {tab === 'stats' && <StatsPage runs={data.runs} year={year} setYear={setYear} onShare={shareYear} totalDistance={totalDistance} />}
          {tab === 'profile' && <ProfilePage data={data} onSave={saveData} onExportBackups={exportBackups} totalDistance={totalDistance} totalDuration={totalDuration} />}
        </div>
      </main>

      {journalRun && <Modal title="寫下這次的跑步日誌" onClose={() => setJournalRun(null)}><form className="journal-form" onSubmit={(event) => { event.preventDefault(); addJournal(journalRun) }}><label>跑完的心情<select value={journalDraft.mood} onChange={(event) => setJournalDraft({ ...journalDraft, mood: event.target.value })}><option>充滿活力</option><option>放鬆愉快</option><option>完成挑戰</option><option>有點疲累</option></select></label><label>今天的心得<textarea rows={4} placeholder="記下今天的感受、沿途風景⋯⋯" value={journalDraft.note} onChange={(event) => setJournalDraft({ ...journalDraft, note: event.target.value })} /></label><button className="button button-dark button-full"><Check size={16} />儲存日誌</button></form></Modal>}
      {newChallenge && <Modal title="建立跑步挑戰" onClose={() => setNewChallenge(false)}><form className="journal-form" onSubmit={addChallenge}><label>挑戰名稱<input autoFocus placeholder="例如：本週一起跑 20 公里" value={challengeName} onChange={(event) => setChallengeName(event.target.value)} /></label><div className="form-hint">好友可以加入挑戰，並一起追蹤完成進度。</div><button className="button button-dark button-full"><Plus size={16} />建立挑戰</button></form></Modal>}
    </div>
  )
}

function MetricCard({ label, value, unit, icon: Icon, accent, change, trend }: { label: string; value: string; unit: string; icon: typeof Activity; accent: string; change: string; trend: 'up' | 'down' }) {
  return <article className="metric-card"><div className="metric-top"><span>{label}</span><span className={`metric-icon ${accent}`}><Icon size={17} /></span></div><div className="metric-value">{value}<small>{unit}</small></div><div className="metric-foot"><span className="metric-trend">{trend === 'up' ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{change}</span></div></article>
}

function RunRow({ run, onClick }: { run: RunRecord; onClick: () => void }) {
  const date = new Date(run.date)
  return <button className="run-row" onClick={onClick}><span className="run-day"><strong>{date.getDate().toString().padStart(2, '0')}</strong><small>{new Intl.DateTimeFormat('zh-TW', { month: 'short' }).format(date)}</small></span><span className="run-route-icon"><Route size={17} /></span><span className="run-row-copy"><strong>{run.note ? '自由跑' : '日常訓練'}</strong><small>{new Intl.DateTimeFormat('zh-TW', { weekday: 'long', hour: '2-digit', minute: '2-digit' }).format(date)}</small></span><span className="run-row-stat"><strong>{formatDistance(run.distance)}</strong><small>{run.pace} /km</small></span><ChevronRight size={16} className="row-chevron" /></button>
}

function EmptyState({ text }: { text: string }) {
  return <div className="empty-state"><span><Footprints size={22} /></span><p>{text}</p></div>
}

function FeedItem({ post, onLike, compact = false, commentDraft = '', onDraft, onComment }: { post: FeedPost; onLike: () => void; compact?: boolean; commentDraft?: string; onDraft?: (value: string) => void; onComment?: (post: FeedPost, text: string) => void }) {
  return <article className={`feed-item ${compact ? 'feed-compact' : ''}`}><span className={`avatar ${post.avatarColor}`}>{post.avatar}</span><div className="feed-content"><div className="feed-meta"><div><strong>{post.author}</strong><span>{post.time}</span></div><button className="icon-button subtle" aria-label="更多動態選項"><MoreHorizontal size={18} /></button></div><p className="feed-copy">{post.message}</p><div className="feed-run-card"><div className="feed-run-graphic"><span className="route-line" /></div><div className="feed-run-details"><strong>{post.distance} <small>km</small></strong><span>{post.duration} · 配速 {post.pace}</span></div><Route size={16} className="feed-route-symbol" /></div><div className="feed-actions"><button className={post.liked ? 'liked' : ''} onClick={onLike}><Heart size={16} fill={post.liked ? 'currentColor' : 'none'} />{post.likes} 個讚</button><button><MessageCircle size={16} />{post.comments.length} 則留言</button><button className="share-action"><Share2 size={15} />分享</button></div>{!compact && post.comments.map((comment, index) => <div className="comment-row" key={`${post.id}-${index}`}><strong>{comment.author}</strong><span>{comment.text}</span></div>)}{!compact && onComment && onDraft && <form className="comment-form" onSubmit={(event) => { event.preventDefault(); if (commentDraft.trim()) onComment(post, commentDraft.trim()) }}><input aria-label="留言內容" placeholder="寫下鼓勵的話⋯⋯" value={commentDraft} onChange={(event) => onDraft(event.target.value)} /><button aria-label="送出留言"><Send size={16} /></button></form>}</div></article>
}

function RunPage({ runState, elapsed, distance, gpsMessage, runNotice, routePoints, onStart, onPause, onResume, onFinish }: { runState: 'idle' | 'running' | 'paused'; elapsed: number; distance: number; gpsMessage: string; runNotice: string; routePoints: RoutePoint[]; onStart: () => void; onPause: () => void; onResume: () => void; onFinish: () => void }) {
  const latitudes = routePoints.map((point) => point.lat)
  const longitudes = routePoints.map((point) => point.lng)
  const minLatitude = Math.min(...latitudes)
  const minLongitude = Math.min(...longitudes)
  const latitudeRange = Math.max(Math.max(...latitudes) - minLatitude, 0.00001)
  const longitudeRange = Math.max(Math.max(...longitudes) - minLongitude, 0.00001)
  const points = routePoints.length > 1 ? routePoints.map(({ lat: latitude, lng: longitude }) => `${20 + (longitude - minLongitude) / longitudeRange * 300},${170 - (latitude - minLatitude) / latitudeRange * 135}`).join(' ') : '30,150 72,128 107,139 151,95 192,106 234,62 269,76 310,34'
  return <section className="run-page"><div className="page-intro"><div><p className="eyebrow">YOUR NEXT STEP</p><h1>{runState === 'idle' ? '準備好了嗎？' : runState === 'paused' ? '休息一下也很好。' : '享受每一步。'}</h1><p className="welcome-sub">{runState === 'idle' ? '綁好鞋帶，剩下的交給今天的自己。' : '每一次呼吸，都是向前的證明。'}</p></div><span className={`live-badge ${runState !== 'running' ? 'is-paused' : ''}`}><span />{runState === 'running' ? 'GPS 記錄中' : runState === 'paused' ? '已暫停' : '準備開始'}</span></div><div className="run-layout"><div className="panel run-main-panel"><div className="run-map"><div className="map-street street-one" /><div className="map-street street-two" /><div className="map-street street-three" /><div className="map-street street-four" /><div className="map-label label-park">RIVERSIDE PARK</div><div className="map-label label-road">GREENWAY TRAIL</div><svg viewBox="0 0 340 190" preserveAspectRatio="none" className="map-route"><polyline points={points} fill="none" stroke="#618b57" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={routePoints.length < 2 ? '0' : undefined} /></svg><span className="map-pin"><MapPin size={17} fill="#668c5c" /></span><span className="map-compass"><Compass size={17} />N</span><div className="map-credit">路線示意圖</div></div><div className="run-metrics"><div><span>距離</span><strong>{distance.toFixed(2)}<small>km</small></strong></div><div><span>時間</span><strong>{formatDuration(elapsed)}</strong></div><div><span>平均配速</span><strong>{paceFor(distance, elapsed)}<small>/km</small></strong></div></div>{gpsMessage && <div className="inline-notice"><MapPin size={15} />{gpsMessage}</div>}{runNotice && <div className="inline-notice" role="status"><Clock3 size={15} />{runNotice}</div>}<div className="run-controls">{runState === 'idle' ? <button className="button button-dark button-run" onClick={onStart}><Play size={18} fill="currentColor" />開始跑步</button> : <><button className="button button-pause" onClick={runState === 'running' ? onPause : onResume}>{runState === 'running' ? <Pause size={18} /> : <Play size={18} fill="currentColor" />}{runState === 'running' ? '暫停' : '繼續'}</button><button className="button button-finish" onClick={onFinish}><Check size={18} />完成跑步</button></>}</div><p className="run-hint">跑步中可隨時暫停，結束後將自動儲存本次紀錄。</p></div><aside className="run-side"><div className="panel run-plan-card"><span className="section-kicker">TODAY'S WORKOUT</span><h3>輕鬆跑</h3><p>保持可以輕鬆對話的速度，讓身體慢慢暖起來。</p><div className="plan-target"><Target size={17} /><span>目標距離</span><strong>4 km</strong></div><div className="plan-target"><Activity size={17} /><span>目標配速</span><strong>7'00"–7'30"</strong></div></div><div className="panel run-tip"><span className="tip-icon"><Sparkles size={17} /></span><div><strong>今日小提醒</strong><p>跑前記得補充水分，出門前做 5 分鐘動態暖身。</p></div></div></aside></div></section>
}

function TrainingPage({ goal, setGoal, level, setLevel, days, setDays, generated, onGenerate, onFeedback }: { goal: string; setGoal: (value: string) => void; level: string; setLevel: (value: string) => void; days: string; setDays: (value: string) => void; generated: boolean; onGenerate: () => void; onFeedback: (fatigue: number) => void }) {
  const [fatigue, setFatigue] = useState(2)
  const [feedbackMessage, setFeedbackMessage] = useState('')
  const activeDays = Number(days) === 2 ? [1, 5] : Number(days) === 3 ? [1, 3, 5] : Number(days) === 4 ? [0, 1, 3, 5] : [0, 1, 3, 5, 6]
  const goalMultiplier = goal.includes('10K') ? 1.4 : goal.includes('速度') ? 1.1 : 1
  const levelMultiplier = level === '固定訓練中' ? 1.2 : level === '每週跑 1–2 次' ? 1.05 : 1
  const baseDistances = goal.includes('10K') ? [3, 5, 7, 3, 8] : [2, 3, 4, 2, 5]
  const workouts = ['週一', '週二', '週三', '週四', '週五', '週六', '週日'].map((day, index) => {
    const runIndex = activeDays.indexOf(index)
    if (runIndex === -1) return { day, type: '休息日', distance: index === 2 ? '散步或伸展 15 分鐘' : '好好休息，讓身體恢復' }
    const kilometers = Math.round(baseDistances[runIndex] * goalMultiplier * levelMultiplier * (fatigue >= 4 ? 0.8 : 1))
    const isLong = runIndex === activeDays.length - 1
    const isSpeed = goal.includes('速度') && runIndex === 1
    const type = isLong ? '長距離慢跑' : isSpeed ? '節奏跑' : runIndex === 0 ? '輕鬆跑' : '恢復跑'
    const pace = level === '固定訓練中' ? '6\'30"' : '7\'30"'
    return { day, type, distance: `${kilometers} km · ${isLong ? '輕鬆完成' : `配速 ${pace}`}` }
  })
  const weeklyTarget = workouts.reduce((sum, workout) => sum + (workout.type === '休息日' ? 0 : Number.parseInt(workout.distance, 10)), 0)
  const submitFeedback = () => {
    onFeedback(fatigue)
    setFeedbackMessage(fatigue >= 4 ? '已安排較輕鬆的訓練，給身體多一點恢復時間。' : '已記錄狀態，下一週課表會依照你的感受調整。')
  }
  return <><div className="page-intro"><div><p className="eyebrow">TRAIN SMARTER</p><h1>為你的節奏而跑。</h1><p className="welcome-sub">找到適合自己的訓練方式，慢慢累積也很棒。</p></div></div><div className="training-layout"><section className="panel training-builder"><div className="panel-heading"><div><p className="section-kicker">PERSONAL PLAN</p><h2>打造專屬課表</h2></div><span className="ai-chip"><Sparkles size={13} />AI 助理</span></div><p className="builder-desc">告訴我們你的跑步目標，幫你規劃剛剛好的訓練節奏。</p><label>目前跑步經驗<select value={level} onChange={(event) => setLevel(event.target.value)}><option>剛開始跑步</option><option>每週跑 1–2 次</option><option>固定訓練中</option></select></label><label>我的訓練目標<select value={goal} onChange={(event) => setGoal(event.target.value)}><option>完成第一場 5K</option><option>養成每週跑步習慣</option><option>挑戰 10K 賽事</option><option>提升跑步速度</option></select></label><label>每週可訓練天數<select value={days} onChange={(event) => setDays(event.target.value)}><option value="2">每週 2 天</option><option value="3">每週 3 天</option><option value="4">每週 4 天</option><option value="5">每週 5 天</option></select></label><button className="button button-dark button-full generate-button" onClick={onGenerate}><Sparkles size={16} />{generated ? '重新產生我的課表' : '產生我的專屬課表'}<ArrowRight size={16} /></button><div className="demo-note">初版使用示範規則產生課表，後續可串接 AI 服務。</div></section><div className="training-main"><section className="panel week-panel"><div className="panel-heading"><div><p className="section-kicker">WEEK 02 · BASE BUILDING</p><h2>{generated ? '你的專屬課表' : '本週訓練安排'}</h2></div><span className="goal-label"><Target size={14} />{goal}</span></div><div className="week-workouts">{workouts.map((workout, index) => <div className={`workout-row ${workout.type === '休息日' ? 'rest-day' : ''}`} key={workout.day}><span className="workout-day">{workout.day}</span><span className="workout-bullet">{workout.type === '休息日' ? <span /> : <Footprints size={15} />}</span><span className="workout-row-info"><strong>{workout.type}</strong><small>{workout.distance}</small></span>{index < 2 && <Check size={16} className="completed-check" />}</div>)}</div><div className="week-total"><span>本週預計跑步</span><strong>{weeklyTarget} km</strong></div></section><section className="panel feedback-panel"><div><span className="feedback-icon"><Activity size={18} /></span><div><h3>調整你的訓練</h3><p>{feedbackMessage || '最近訓練後，身體感覺如何？'}</p></div></div><div className="fatigue-picker">{[1, 2, 3, 4, 5].map((levelValue) => <button key={levelValue} className={fatigue === levelValue ? 'selected' : ''} onClick={() => setFatigue(levelValue)} aria-label={`疲勞程度 ${levelValue}`}>{['😌', '🙂', '😐', '😓', '🥵'][levelValue - 1]}</button>)}</div><div className="fatigue-labels"><span>狀態很好</span><span>非常疲累</span></div><button className="button button-lime button-full" onClick={submitFeedback}>回報並調整課表 <ArrowRight size={15} /></button></section></div></div></>
}

function HistoryPage({ runs, selectedRun, onSelect, onJournal, onDelete, onVisibility, onShare }: { runs: RunRecord[]; selectedRun: string | null; onSelect: (id: string | null) => void; onJournal: (run: RunRecord) => void; onDelete: (id: string) => void; onVisibility: (id: string, visibility: RunRecord['visibility']) => void; onShare: (run: RunRecord) => void }) {
  const [filter, setFilter] = useState('全部紀錄')
  // AC-13-4：「本月」必須同時比對年份，否則會把去年同月份的紀錄算進來。
  const isThisMonth = (date: Date) => date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth()
  const filteredRuns = runs.filter((run) => filter === '全部紀錄' || isThisMonth(new Date(run.date)))
  const activeRun = runs.find((run) => run.id === selectedRun)
  return <><div className="page-intro"><div><p className="eyebrow">YOUR RUN JOURNAL</p><h1>每一次出發，都值得記錄。</h1><p className="welcome-sub">回顧走過的路，看見正在進步的自己。</p></div><button className="select-button filter-select" onClick={() => setFilter(filter === '全部紀錄' ? '本月紀錄' : '全部紀錄')}><CalendarDays size={15} />{filter}<ChevronDown size={14} /></button></div><div className="history-layout"><section className="panel history-panel"><div className="panel-heading"><div><p className="section-kicker">RUN HISTORY</p><h2>跑步紀錄 <span className="count-badge">{filteredRuns.length}</span></h2></div><span className="history-total">{filteredRuns.reduce((sum, run) => sum + run.distance, 0).toFixed(1)} km 總距離</span></div>{filteredRuns.length ? <div className="history-list">{filteredRuns.map((run) => <button key={run.id} className={`history-row ${run.id === selectedRun ? 'selected' : ''}`} onClick={() => onSelect(run.id)}><span className="history-date"><strong>{new Date(run.date).getDate()}</strong><small>{new Intl.DateTimeFormat('zh-TW', { month: 'short' }).format(new Date(run.date))}</small></span><span className="history-route-icon"><Route size={17} /></span><span className="history-info"><strong>{run.note ? '自由跑' : '日常訓練'}</strong><small>{new Intl.DateTimeFormat('zh-TW', { weekday: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(run.date))}</small>{run.note && <small className="journal-preview">「{run.note}」</small>}</span><span className="history-stat"><strong>{formatDistance(run.distance)}</strong><small>{formatDuration(run.duration)}</small></span><span className="history-stat pace-stat"><strong>{run.pace}</strong><small>平均配速</small></span><ChevronRight size={16} className="row-chevron" /></button>)}</div> : <EmptyState text="還沒有跑步紀錄，開始跑步後就會出現在這裡。" />}</section>{activeRun && <aside className="panel run-detail"><div className="detail-top"><div><p className="section-kicker">RUN DETAIL</p><h2>跑步詳情</h2></div><button className="icon-button subtle" aria-label="關閉跑步詳情" onClick={() => onSelect(null)}><X size={18} /></button></div><div className="detail-date">{formatDate(new Date(activeRun.date))}</div><div className="detail-map"><span className="detail-map-blob" /><Route size={26} /></div><div className="detail-primary"><strong>{formatDistance(activeRun.distance)}</strong><span>距離</span></div><div className="detail-metrics"><div><Clock3 size={15} /><strong>{formatDuration(activeRun.duration)}</strong><small>運動時間</small></div><div><Activity size={15} /><strong>{activeRun.pace}</strong><small>平均配速</small></div></div>{activeRun.note && <div className="detail-journal"><span>{activeRun.mood || '跑步日誌'}</span><p>{activeRun.note}</p></div>}<label className="visibility-field">公開範圍<select value={activeRun.visibility} onChange={(event) => onVisibility(activeRun.id, event.target.value as RunRecord['visibility'])}><option value="friends">好友可見</option><option value="public">公開</option><option value="private">私人</option></select></label><button className="button button-lime button-full" onClick={() => onJournal(activeRun)}>{activeRun.note ? '編輯跑步日誌' : '新增跑步日誌'} <ArrowRight size={15} /></button><button className="button button-dark button-full share-run-button" onClick={() => onShare(activeRun)}><Share2 size={15} />分享到好友動態</button><button className="delete-button" onClick={() => onDelete(activeRun.id)}>刪除這筆紀錄</button></aside>}</div></>
}

function CommunityPage({ data, updatePost, commentDraft, setCommentDraft, onComment, onNewChallenge, onJoin, onRequestFriend, onAcceptFriend }: { data: AppData; updatePost: (id: string, update: Partial<FeedPost>) => void; commentDraft: Record<string, string>; setCommentDraft: (value: Record<string, string>) => void; onComment: (post: FeedPost, text: string) => void; onNewChallenge: () => void; onJoin: (id: string) => void; onRequestFriend: (name: string) => void; onAcceptFriend: (name: string) => void }) {
  const [friendQuery, setFriendQuery] = useState('')
  const directory = ['小安', 'Mia', 'Andy', '小晴', 'Wei', '阿哲']
  const matches = friendQuery.trim() ? directory.filter((name) => name.toLowerCase().includes(friendQuery.trim().toLowerCase()) && !data.friends.includes(name)) : []
  return <><div className="page-intro"><div><p className="eyebrow">RUN TOGETHER</p><h1>一起跑，跑得更遠。</h1><p className="welcome-sub">給朋友一點鼓勵，讓每個人的努力都被看見。</p></div><button className="button button-dark" onClick={onNewChallenge}><Plus size={16} />建立挑戰</button></div><div className="community-layout"><section className="feed-list">{data.feed.map((post) => <FeedItem key={post.id} post={post} onLike={() => updatePost(post.id, { liked: !post.liked, likes: post.likes + (post.liked ? -1 : 1) })} commentDraft={commentDraft[post.id] ?? ''} onDraft={(value) => setCommentDraft({ ...commentDraft, [post.id]: value })} onComment={onComment} />)}</section><aside className="challenge-column"><section className="panel challenges-panel"><div className="panel-heading"><div><p className="section-kicker">RUN WITH FRIENDS</p><h2>好友挑戰</h2></div><Trophy size={18} className="muted-icon" /></div>{data.challenges.map((challenge) => <div className="challenge-card" key={challenge.id}><div className="challenge-title"><span className="challenge-icon"><Target size={16} /></span><span><strong>{challenge.name}</strong><small>還有 {challenge.daysLeft} 天</small></span></div><div className="challenge-progress"><div className="progress-track"><span style={{ width: `${Math.min(challenge.progress / challenge.goal * 100, 100)}%` }} /></div><span>{challenge.progress}/{challenge.goal} km</span></div><button className={`challenge-join ${challenge.joined ? 'joined' : ''}`} onClick={() => onJoin(challenge.id)}>{challenge.joined ? <><Check size={14} />已加入挑戰</> : '加入挑戰'}</button></div>)}<button className="add-challenge" onClick={onNewChallenge}><Plus size={15} />建立新的挑戰</button></section><section className="panel friend-panel"><div className="panel-heading"><div><p className="section-kicker">YOUR CREW</p><h2>跑步夥伴 <span className="online-dot" /></h2></div><Users size={18} className="muted-icon" /></div>{data.incomingRequests.map((name) => <div className="friend-request" key={name}><span className="avatar avatar-peach">{name.slice(0, 1)}</span><span><strong>{name}</strong><small>邀請你成為好友</small></span><button onClick={() => onAcceptFriend(name)}>接受</button></div>)}{data.friends.map((name) => <div className="friend-row" key={name}><span className="avatar avatar-peach">{name.slice(0, 1)}</span><strong>{name}</strong><span className="online-label">好友</span></div>)}<form className="friend-search" onSubmit={(event) => event.preventDefault()}><input aria-label="搜尋好友" placeholder="搜尋暱稱" value={friendQuery} onChange={(event) => setFriendQuery(event.target.value)} /><button type="submit" aria-label="搜尋"><Users size={15} /></button></form>{friendQuery && <div className="friend-results">{matches.length ? matches.map((name) => <div className="friend-result" key={name}><span>{name}</span><button disabled={data.outgoingRequests.includes(name)} onClick={() => onRequestFriend(name)}>{data.outgoingRequests.includes(name) ? '已送出邀請' : '發送邀請'}</button></div>) : <small>找不到符合的使用者。</small>}</div>}</section></aside></div></>
}

function StatsPage({ runs, year, setYear, onShare, totalDistance }: { runs: RunRecord[]; year: number; setYear: (year: number) => void; onShare: () => void; totalDistance: number }) {
  const yearRuns = runs.filter((run) => new Date(run.date).getFullYear() === year)
  const monthly = Array.from({ length: 12 }, (_, month) => ({ label: `${month + 1}月`, distance: Number(yearRuns.filter((run) => new Date(run.date).getMonth() === month).reduce((sum, run) => sum + run.distance, 0).toFixed(1)) }))
  const best = yearRuns.length ? Math.max(...yearRuns.map((run) => run.distance)) : 0
  const yearDuration = yearRuns.reduce((sum, run) => sum + run.duration, 0)
  const earned = [{ title: '初次出發', description: '完成第一次跑步', icon: Footprints, earned: runs.length > 0 }, { title: '累積 10 公里', description: '完成累積跑步 10 公里', icon: Route, earned: totalDistance >= 10 }, { title: '持續前進', description: '完成 10 次跑步', icon: Flame, earned: runs.length >= 10 }, { title: '跑步達人', description: '累積跑步 100 公里', icon: Award, earned: totalDistance >= 100 }]
  return <>
    <div className="page-intro">
      <div><p className="eyebrow">MILESTONES & MEMORIES</p><h1>看看你走了多遠。</h1><p className="welcome-sub">每一公里，都是認真生活的證明。</p></div>
      <div className="year-switch"><button aria-label="前一年" onClick={() => setYear(year - 1)}><ChevronLeft size={17} /></button>{year} 年<button aria-label="後一年" onClick={() => setYear(year + 1)}><ChevronRight size={17} /></button></div>
    </div>
    <section className="year-hero">
      <div className="year-hero-copy"><span><Sparkles size={14} /> YOUR {year} RECAP</span><h2>這一年，<br />你跑出了自己的步調。</h2><p>不管距離多遠，每一次出發都值得被記住。</p><button className="button button-dark" onClick={onShare}><Share2 size={16} />分享年度回顧</button></div>
      <div className="year-stat-tiles">
        <div><strong>{yearRuns.reduce((sum, run) => sum + run.distance, 0).toFixed(1)}<small>km</small></strong><span>年度總距離</span></div>
        <div><strong>{yearRuns.length}<small>次</small></strong><span>完成跑步</span></div>
        <div><strong>{Math.floor(yearDuration / 3600)}<small>hr</small></strong><span>累積運動時間</span></div>
        <div><strong>{best.toFixed(1)}<small>km</small></strong><span>最長單次距離</span></div>
      </div>
      <span className="hero-graphic-arc arc-one" /><span className="hero-graphic-arc arc-two" />
    </section>
    <div className="dashboard-grid stats-grid">
      <section className="panel annual-chart-panel"><div className="panel-heading"><div><p className="section-kicker">MONTHLY DISTANCE</p><h2>每月跑步趨勢</h2></div><span className="chart-unit">公里 / 月</span></div><div className="annual-chart"><DistanceChart data={monthly} label="年度每月跑步距離" /></div></section>
      <section className="panel achievements-panel"><div className="panel-heading"><div><p className="section-kicker">KEEP GOING</p><h2>跑步成就</h2></div><Award size={18} className="muted-icon" /></div>{earned.map(({ title, description, icon: Icon, earned: unlocked }) => <div className={`achievement-row ${unlocked ? '' : 'locked'}`} key={title}><span className="achievement-icon"><Icon size={18} /></span><span><strong>{title}</strong><small>{description}</small></span>{unlocked ? <Check size={17} className="achievement-check" /> : <ShieldCheck size={16} className="muted-icon" />}</div>)}</section>
    </div>
  </>
}

function DistanceChart({ data, label }: { data: { label: string; distance: number }[]; label: string }) {
  const width = 620
  const height = 220
  const left = 34
  const right = 12
  const top = 14
  const bottom = 31
  const maxDistance = Math.max(...data.map((point) => point.distance), 1)
  const plotWidth = width - left - right
  const plotHeight = height - top - bottom
  const points = data.map((point, index) => ({
    x: left + (data.length === 1 ? plotWidth / 2 : index * plotWidth / (data.length - 1)),
    y: top + plotHeight - point.distance / maxDistance * plotHeight,
    ...point,
  }))
  const line = points.map((point) => `${point.x},${point.y}`).join(' ')
  const area = `${left},${top + plotHeight} ${line} ${left + plotWidth},${top + plotHeight}`
  return <svg className="distance-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} preserveAspectRatio="none">
    {[0, 0.5, 1].map((fraction) => <g key={fraction}><line x1={left} y1={top + plotHeight * fraction} x2={width - right} y2={top + plotHeight * fraction} stroke="#edf0eb" /><text x={left - 8} y={top + plotHeight * fraction + 4} textAnchor="end" fill="#a0a49d" fontSize="10">{(maxDistance * (1 - fraction)).toFixed(0)}</text></g>)}
    <polygon points={area} fill="#b6d59f" fillOpacity=".2" />
    <polyline points={line} fill="none" stroke="#709f62" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    {points.map((point) => <g key={point.label}><circle cx={point.x} cy={point.y} r="3" fill="#709f62" /><text x={point.x} y={height - 8} textAnchor="middle" fill="#8a9088" fontSize="10">{point.label}</text><title>{point.label}: {point.distance} km</title></g>)}
  </svg>
}

function ProfilePage({ data, onSave, onExportBackups, totalDistance, totalDuration }: { data: AppData; onSave: (data: AppData) => void; onExportBackups: () => void; totalDistance: number; totalDuration: number }) {
  const [name, setName] = useState(data.profile.name)
  const [bio, setBio] = useState(data.profile.bio)
  const [saved, setSaved] = useState(false)
  const saveProfile = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSave({ ...data, profile: { ...data.profile, name: name.trim() || data.profile.name, bio } })
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2400)
  }
  return <><div className="page-intro"><div><p className="eyebrow">YOUR RUNNING IDENTITY</p><h1>跑出屬於自己的樣子。</h1><p className="welcome-sub">管理個人資料，記錄每一步的成長。</p></div></div><div className="profile-layout"><section className="panel profile-card"><div className="profile-cover"><span className="cover-orbit orbit-a" /><span className="cover-orbit orbit-b" /></div><div className="profile-card-body"><span className="avatar avatar-profile">{data.profile.avatar}</span><h2>{data.profile.name}</h2><p>{data.profile.bio || '每一步，都在成為更好的自己。'}</p><span className="member-label"><Sparkles size={13} />探索者 · Lv. 4</span><div className="profile-stats"><div><strong>{totalDistance.toFixed(1)}<small>km</small></strong><span>累積距離</span></div><div><strong>{data.runs.length}</strong><span>跑步次數</span></div><div><strong>{Math.floor(totalDuration / 3600)}<small>h</small></strong><span>運動時間</span></div></div></div></section><section className="panel profile-edit-panel"><div className="panel-heading"><div><p className="section-kicker">PERSONAL DETAILS</p><h2>編輯個人資料</h2></div></div><form className="profile-form" onSubmit={saveProfile}><label>暱稱<input value={name} onChange={(event) => setName(event.target.value)} maxLength={24} /></label><label>個人簡介<textarea rows={4} placeholder="分享你和跑步的故事⋯⋯" value={bio} onChange={(event) => setBio(event.target.value)} maxLength={120} /></label><div className="avatar-picker"><span>個人頭像</span>{['跑', '小', 'R', '🌱'].map((avatar) => <button type="button" className={data.profile.avatar === avatar ? 'selected' : ''} key={avatar} onClick={() => onSave({ ...data, profile: { ...data.profile, avatar } })}>{avatar}</button>)}</div><button className="button button-dark">{saved ? <Check size={16} /> : null}{saved ? '已儲存' : '儲存變更'}</button></form><button type="button" className="text-button" onClick={onExportBackups}><Download size={15} />匯出資料備份</button></section></div></>
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-heading"><h2 id="modal-title">{title}</h2><button className="icon-button subtle" aria-label="關閉" onClick={onClose}><X size={19} /></button></div>{children}</section></div>
}

export default App
