import { describe, expect, it, vi } from 'vitest'
import { BACKUP_KEY, UNREADABLE_BACKUP_KEY, appendLocalBackup, buildBackupExport, readLocalBackups } from './backup'
import type { RunIssue } from './data'

const repaired: RunIssue = { status: 'repaired', original: { id: 'a', distance: '5' }, problems: ['distance 為字串'] }
const rejected: RunIssue = { status: 'rejected', original: { id: 'b', distance: -1 }, problems: ['distance 為負數'] }

describe('AC-10-13: 本機備份區 runnn-backups', () => {
  it('沒有備份時讀到空陣列', () => {
    expect(readLocalBackups()).toEqual([])
  })

  it('新增一筆備份：保存原始內容、處理結果、來源與建立時間', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-16T02:00:00.000Z'))

    const entry = appendLocalBackup('local', [repaired, rejected])

    expect(entry).toMatchObject({ source: 'local', createdAt: '2026-11-16T02:00:00.000Z', issues: [repaired, rejected] })
    expect(entry?.id).toMatch(/.+/)
    expect(JSON.parse(localStorage.getItem(BACKUP_KEY) ?? 'null')).toEqual([entry])
  })

  it('沒有任何異常時不建立備份', () => {
    expect(appendLocalBackup('local', [])).toBeNull()
    expect(localStorage.getItem(BACKUP_KEY)).toBeNull()
  })

  it('同一批異常資料重複備份時不會重複寫入', () => {
    appendLocalBackup('local', [repaired, rejected])
    expect(appendLocalBackup('local', [repaired, rejected])).toBeNull()
    expect(readLocalBackups()).toHaveLength(1)
  })

  it('不同批的異常資料會累加，不覆蓋舊備份', () => {
    const first = appendLocalBackup('local', [repaired])
    const second = appendLocalBackup('cloud', [rejected])
    expect(readLocalBackups()).toEqual([first, second])
  })

  it('備份區本身損毀時：保留損毀的原文到另一個 key、留下警告，再建立新備份（不可覆蓋掉舊資料）', () => {
    localStorage.setItem(BACKUP_KEY, '{broken')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const entry = appendLocalBackup('local', [repaired])

    expect(localStorage.getItem(UNREADABLE_BACKUP_KEY)).toBe('{broken')
    expect(readLocalBackups()).toEqual([entry])
    expect(warn).toHaveBeenCalled()
  })
})

describe('AC-10-16: 匯出備份檔', () => {
  it('產生含所有備份的 JSON 檔與日期檔名', () => {
    const first = appendLocalBackup('local', [repaired])
    const second = appendLocalBackup('cloud', [rejected])

    const file = buildBackupExport(readLocalBackups(), new Date(2026, 10, 16, 10, 30))

    expect(file.filename).toBe('runnn-backup-20261116-1030.json')
    expect(JSON.parse(file.content)).toEqual({
      app: 'runnn',
      exportedAt: new Date(2026, 10, 16, 10, 30).toISOString(),
      backups: [first, second],
    })
  })
})
