import { useState } from 'react'
import { Activity, ArrowRight, Check, Footprints, Sparkles, Target } from 'lucide-react'

export function TrainingPage({ goal, setGoal, level, setLevel, days, setDays, generated, onGenerate, onFeedback }: { goal: string; setGoal: (value: string) => void; level: string; setLevel: (value: string) => void; days: string; setDays: (value: string) => void; generated: boolean; onGenerate: () => void; onFeedback: (fatigue: number) => void }) {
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
