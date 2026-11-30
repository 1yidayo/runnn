import { useMemo, useState } from 'react'
import { Activity, ArrowRight, ArrowUpRight, BarChart3, CalendarDays, Check, ChevronDown, ChevronRight, Clock3, Flame, Footprints, Menu, MoreHorizontal, Play, Plus, Route, Target, Trophy, UserRound, Users, X } from 'lucide-react'
import { buildBackupExport, readLocalBackups } from './backup'
import { formatPace, weeklyDistance, type FeedPost, type RunRecord, type TabId } from './data'
import { firebaseEnabled } from './firebase'
import { today, formatDate, formatDuration } from './format'
import { MetricCard, RunRow, EmptyState, FeedItem, DistanceChart, Modal } from './components/ui'
import { RunPage } from './pages/RunPage'
import { TrainingPage } from './pages/TrainingPage'
import { HistoryPage } from './pages/HistoryPage'
import { CommunityPage } from './pages/CommunityPage'
import { StatsPage } from './pages/StatsPage'
import { ProfilePage } from './pages/ProfilePage'
import { useRunTracker } from './useRunTracker'
import { usePersistedAppData } from './usePersistedAppData'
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

const paceFor = formatPace

function App() {
  const { data, saveData, syncMessage, setSyncMessage } = usePersistedAppData()
  const [tab, setTab] = useState<TabId>('overview')
  const [menuOpen, setMenuOpen] = useState(false)
  const tracker = useRunTracker()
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

  const startRun = () => {
    tracker.start()
    setTab('run')
  }

  const finishRun = () => {
    const finished = tracker.finish()
    if (!finished) return
    const { elapsed, distance, routePoints } = finished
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

          {tab === 'run' && <RunPage runState={tracker.runState} elapsed={tracker.elapsed} distance={tracker.distance} gpsMessage={tracker.gpsMessage} runNotice={tracker.runNotice} routePoints={tracker.routePoints} onStart={startRun} onPause={tracker.pause} onResume={tracker.resume} onFinish={finishRun} />}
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

export default App
