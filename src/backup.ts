import type { RunIssue } from './data'

/** 本機備份區（AC-10-13）。與 App 資料（runnn-data）分開存放，修正後的資料覆寫時不會被影響。 */
export const BACKUP_KEY = 'runnn-backups'
/** 備份區本身損毀時，原文搬到這裡保留，不覆蓋。 */
export const UNREADABLE_BACKUP_KEY = 'runnn-backups-unreadable'

export type BackupEntry = {
  id: string
  createdAt: string
  source: 'local' | 'cloud'
  issues: RunIssue[]
}

export function readLocalBackups(): BackupEntry[] {
  const raw = localStorage.getItem(BACKUP_KEY)
  if (raw === null) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (Array.isArray(parsed)) return parsed as BackupEntry[]
    throw new Error('備份區內容不是陣列')
  } catch (error) {
    // 不可覆蓋掉無法讀取的備份：先原封不動搬到另一個 key，再從空的備份區開始。
    console.warn('本機備份區無法讀取，原文已保留於', UNREADABLE_BACKUP_KEY, error)
    localStorage.setItem(UNREADABLE_BACKUP_KEY, raw)
    localStorage.removeItem(BACKUP_KEY)
    return []
  }
}

const signature = (issues: RunIssue[]) => JSON.stringify(issues.map(({ status, original }) => [status, original]))

/**
 * 新增一筆備份。沒有異常、或同一批異常已經備份過時回傳 null（重複開啟 App 不會重複備份）。
 * 以同步方式寫入 localStorage，呼叫端必須在覆寫 App 資料之前呼叫。
 */
export function appendLocalBackup(source: BackupEntry['source'], issues: RunIssue[]): BackupEntry | null {
  if (issues.length === 0) return null
  const backups = readLocalBackups()
  if (backups.some((backup) => signature(backup.issues) === signature(issues))) return null
  const entry: BackupEntry = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), source, issues }
  localStorage.setItem(BACKUP_KEY, JSON.stringify([...backups, entry]))
  return entry
}

/** 匯出檔（AC-10-16）：檔名含本地日期時間，內容含所有備份。 */
export function buildBackupExport(backups: BackupEntry[], now = new Date()) {
  const pad = (value: number) => value.toString().padStart(2, '0')
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`
  return {
    filename: `runnn-backup-${stamp}.json`,
    content: JSON.stringify({ app: 'runnn', exportedAt: now.toISOString(), backups }, null, 2),
  }
}
