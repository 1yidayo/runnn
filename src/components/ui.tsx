import { Activity, ArrowDownRight, ArrowUpRight, ChevronRight, Footprints, Heart, MessageCircle, MoreHorizontal, Route, Send, Share2, X } from 'lucide-react'
import { formatDistance } from '../format'
import type { FeedPost, RunRecord } from '../data'

export function MetricCard({ label, value, unit, icon: Icon, accent, change, trend }: { label: string; value: string; unit: string; icon: typeof Activity; accent: string; change: string; trend: 'up' | 'down' }) {
  return <article className="metric-card"><div className="metric-top"><span>{label}</span><span className={`metric-icon ${accent}`}><Icon size={17} /></span></div><div className="metric-value">{value}<small>{unit}</small></div><div className="metric-foot"><span className="metric-trend">{trend === 'up' ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{change}</span></div></article>
}

export function RunRow({ run, onClick }: { run: RunRecord; onClick: () => void }) {
  const date = new Date(run.date)
  return <button className="run-row" onClick={onClick}><span className="run-day"><strong>{date.getDate().toString().padStart(2, '0')}</strong><small>{new Intl.DateTimeFormat('zh-TW', { month: 'short' }).format(date)}</small></span><span className="run-route-icon"><Route size={17} /></span><span className="run-row-copy"><strong>{run.note ? '自由跑' : '日常訓練'}</strong><small>{new Intl.DateTimeFormat('zh-TW', { weekday: 'long', hour: '2-digit', minute: '2-digit' }).format(date)}</small></span><span className="run-row-stat"><strong>{formatDistance(run.distance)}</strong><small>{run.pace} /km</small></span><ChevronRight size={16} className="row-chevron" /></button>
}

export function EmptyState({ text }: { text: string }) {
  return <div className="empty-state"><span><Footprints size={22} /></span><p>{text}</p></div>
}

export function FeedItem({ post, onLike, compact = false, commentDraft = '', onDraft, onComment }: { post: FeedPost; onLike: () => void; compact?: boolean; commentDraft?: string; onDraft?: (value: string) => void; onComment?: (post: FeedPost, text: string) => void }) {
  return <article className={`feed-item ${compact ? 'feed-compact' : ''}`}><span className={`avatar ${post.avatarColor}`}>{post.avatar}</span><div className="feed-content"><div className="feed-meta"><div><strong>{post.author}</strong><span>{post.time}</span></div><button className="icon-button subtle" aria-label="更多動態選項"><MoreHorizontal size={18} /></button></div><p className="feed-copy">{post.message}</p><div className="feed-run-card"><div className="feed-run-graphic"><span className="route-line" /></div><div className="feed-run-details"><strong>{post.distance} <small>km</small></strong><span>{post.duration} · 配速 {post.pace}</span></div><Route size={16} className="feed-route-symbol" /></div><div className="feed-actions"><button className={post.liked ? 'liked' : ''} onClick={onLike}><Heart size={16} fill={post.liked ? 'currentColor' : 'none'} />{post.likes} 個讚</button><button><MessageCircle size={16} />{post.comments.length} 則留言</button><button className="share-action"><Share2 size={15} />分享</button></div>{!compact && post.comments.map((comment, index) => <div className="comment-row" key={`${post.id}-${index}`}><strong>{comment.author}</strong><span>{comment.text}</span></div>)}{!compact && onComment && onDraft && <form className="comment-form" onSubmit={(event) => { event.preventDefault(); if (commentDraft.trim()) onComment(post, commentDraft.trim()) }}><input aria-label="留言內容" placeholder="寫下鼓勵的話⋯⋯" value={commentDraft} onChange={(event) => onDraft(event.target.value)} /><button aria-label="送出留言"><Send size={16} /></button></form>}</div></article>
}

export function DistanceChart({ data, label }: { data: { label: string; distance: number }[]; label: string }) {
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

export function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-heading"><h2 id="modal-title">{title}</h2><button className="icon-button subtle" aria-label="關閉" onClick={onClose}><X size={19} /></button></div>{children}</section></div>
}
