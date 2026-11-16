import { describe, expect, it } from 'vitest'
import { firebaseEnabled, loadCloudData, saveCloudData } from './firebase'
import { createInitialData } from './data'

// AC-10-9 的前提：Firebase 未設定時，雲端存取必須以明確錯誤失敗（由 App 轉為「連線失敗」訊息），不可靜默成功。
describe('firebase（未設定環境變數）', () => {
  it('AC-10-9: 未設定 Firebase 時 firebaseEnabled 為 false', () => {
    expect(firebaseEnabled).toBe(false)
  })

  it('AC-10-9: 未設定時讀取雲端資料以「Firebase 尚未完成設定」拒絕', async () => {
    await expect(loadCloudData()).rejects.toThrow('Firebase 尚未完成設定')
  })

  it('AC-10-9: 未設定時寫入雲端資料以「Firebase 尚未完成設定」拒絕', async () => {
    await expect(saveCloudData(createInitialData())).rejects.toThrow('Firebase 尚未完成設定')
  })
})

describe('backupCloudData（未設定環境變數）', () => {
  it('AC-10-15: 未設定時寫入雲端備份以「Firebase 尚未完成設定」拒絕', async () => {
    const { backupCloudData } = await import('./firebase')
    await expect(backupCloudData({ id: 'b1', createdAt: '2026-11-16T00:00:00.000Z', source: 'cloud', issues: [] })).rejects.toThrow('Firebase 尚未完成設定')
  })
})
