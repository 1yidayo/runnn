import { Award, Check, ChevronLeft, ChevronRight, Flame, Footprints, Route, Share2, ShieldCheck, Sparkles } from 'lucide-react'
import { DistanceChart } from '../components/ui'
import type { RunRecord } from '../data'

export function StatsPage({ runs, year, setYear, onShare, totalDistance }: { runs: RunRecord[]; year: number; setYear: (year: number) => void; onShare: () => void; totalDistance: number }) {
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
