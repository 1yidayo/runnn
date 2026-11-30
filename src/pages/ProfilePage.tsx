import { useState } from 'react'
import { Check, Sparkles, Download } from 'lucide-react'
import type { AppData } from '../data'

export function ProfilePage({ data, onSave, onExportBackups, totalDistance, totalDuration }: { data: AppData; onSave: (data: AppData) => void; onExportBackups: () => void; totalDistance: number; totalDuration: number }) {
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
