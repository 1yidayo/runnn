/** 畫面共用的日期、距離、時間格式。 */
export const today = new Date()
export const formatDate = (date: Date) => new Intl.DateTimeFormat('zh-TW', { month: 'long', day: 'numeric', weekday: 'long' }).format(date)
export const formatDistance = (km: number) => `${km.toFixed(2)} km`
export const formatDuration = (seconds: number) => `${Math.floor(seconds / 3600).toString().padStart(2, '0')}:${Math.floor(seconds / 60 % 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`
