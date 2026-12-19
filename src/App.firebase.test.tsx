import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import type * as FirebaseModule from './firebase'
import { makeRun, seed, stored } from './test/helpers'

// Firebase 模式：以 mock 取代 ./firebase，模擬雲端成功／找不到文件／失敗。
const cloud = vi.hoisted(() => ({
  loadCloudData: vi.fn<typeof FirebaseModule.loadCloudData>(),
  saveCloudData: vi.fn<typeof FirebaseModule.saveCloudData>(),
  backupCloudData: vi.fn<typeof FirebaseModule.backupCloudData>(),
}))

vi.mock('./firebase', () => ({
  firebaseEnabled: true,
  loadCloudData: cloud.loadCloudData,
  saveCloudData: cloud.saveCloudData,
  backupCloudData: cloud.backupCloudData,
}))

const status = () => document.querySelector('.sync-status') as HTMLElement
const nav = (label: string) =>
  within(screen.getByRole('navigation', { name: '主要導覽' })).getByRole('button', { name: new RegExp(`^${label}`) })

describe('US-10 儲存跑步成果（Firebase 模式）', () => {
  it('AC-10-20: 等待雲端載入後再開放操作，避免覆蓋使用者修改', async () => {
    const initial = seed()
    let finishLoading: (data: Awaited<ReturnType<typeof FirebaseModule.loadCloudData>>) => void = () => {}
    cloud.loadCloudData.mockReturnValue(new Promise((resolve) => { finishLoading = resolve }))
    cloud.saveCloudData.mockResolvedValue(undefined)
    const user = userEvent.setup()

    render(<App />)

    expect(screen.getByRole('status')).toHaveTextContent('正在載入雲端資料')
    expect(screen.queryByRole('navigation', { name: '主要導覽' })).not.toBeInTheDocument()
    expect(cloud.saveCloudData).not.toHaveBeenCalled()

    await act(async () => finishLoading({ profile: initial.profile }))
    await waitFor(() => expect(status()).toHaveTextContent('已連線 Firebase'))

    await user.click(nav('個人檔案'))
    await user.click(screen.getByRole('button', { name: '🌱' }))

    await waitFor(() => expect(status()).toHaveTextContent('已同步 Firebase'))
    expect(stored().profile.avatar).toBe('🌱')
    expect(cloud.saveCloudData).toHaveBeenCalledWith(expect.objectContaining({ profile: expect.objectContaining({ avatar: '🌱' }) }))
  })

  it('AC-10-8: 雲端沒有此使用者的文件時沿用本機資料，顯示已連線', async () => {
    seed({ runs: [makeRun({ id: 'local-only', distance: 7 })] })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    cloud.loadCloudData.mockResolvedValue(null)

    render(<App />)

    await waitFor(() => expect(status()).toHaveTextContent('已連線 Firebase'))
    expect(status()).not.toHaveClass('sync-error')
    expect(stored().runs.map((run) => run.id)).toEqual(['local-only'])
  })

  it('AC-10-8（對照）: 雲端有文件時以雲端資料為準', async () => {
    seed({ runs: [makeRun({ id: 'local-only' })] })
    cloud.loadCloudData.mockResolvedValue({ runs: [makeRun({ id: 'from-cloud', distance: 9 })] })

    render(<App />)

    await waitFor(() => expect(stored().runs.map((run) => run.id)).toEqual(['from-cloud']))
    expect(status()).toHaveTextContent('已連線 Firebase')
  })

  it('AC-10-9: 雲端讀取失敗時沿用本機資料並顯示連線失敗', async () => {
    seed({ runs: [makeRun({ id: 'local-only' })] })
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    cloud.loadCloudData.mockRejectedValue(new Error('network down'))

    render(<App />)

    await waitFor(() => expect(status()).toHaveTextContent('Firebase 連線失敗，目前使用本機資料'))
    expect(status()).toHaveClass('sync-error')
    expect(stored().runs.map((run) => run.id)).toEqual(['local-only'])
    expect(error).toHaveBeenCalledWith('Firebase 載入失敗', expect.any(Error))
  })

  it('AC-10-10: 雲端寫入失敗時修改仍保存在本機，並顯示同步失敗', async () => {
    seed()
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    cloud.loadCloudData.mockResolvedValue(null)
    cloud.saveCloudData.mockRejectedValue(new Error('permission-denied'))
    const user = userEvent.setup()
    render(<App />)
    await waitFor(() => expect(status()).toHaveTextContent('已連線 Firebase'))

    await user.click(nav('個人檔案'))
    await user.click(screen.getByRole('button', { name: '🌱' }))

    await waitFor(() => expect(status()).toHaveTextContent('Firebase 同步失敗，資料仍保存在本機'))
    expect(stored().profile.avatar).toBe('🌱')
    expect(cloud.saveCloudData).toHaveBeenCalledWith(expect.objectContaining({ profile: expect.objectContaining({ avatar: '🌱' }) }))
    expect(error).toHaveBeenCalledWith('Firebase 儲存失敗', expect.any(Error))
  })

  it('AC-10-10（對照）: 雲端寫入成功時送出完整資料並顯示已同步', async () => {
    seed()
    cloud.loadCloudData.mockResolvedValue(null)
    cloud.saveCloudData.mockResolvedValue(undefined)
    const user = userEvent.setup()
    render(<App />)
    await waitFor(() => expect(status()).toHaveTextContent('已連線 Firebase'))

    await user.click(nav('個人檔案'))
    await user.click(screen.getByRole('button', { name: 'R' }))

    await waitFor(() => expect(status()).toHaveTextContent('已同步 Firebase'))
    expect(cloud.saveCloudData).toHaveBeenCalledTimes(1)
    expect(cloud.saveCloudData.mock.calls[0][0]).toEqual(stored())
  })
})

describe('US-10 雲端資料異常時：先備份到 backups collection，再允許同步', () => {
  const cloudWithIssues = () => ({
    runs: [
      makeRun({ id: 'ok', distance: 3 }),
      { ...makeRun({ id: 'fixable' }), distance: '5' },
      { ...makeRun({ id: 'broken' }), date: 'not-a-date' },
    ],
  })

  it('AC-10-14: 雲端資料有異常時先寫入雲端與本機備份，成功後才把修正後的資料同步回雲端', async () => {
    seed()
    const raw = cloudWithIssues()
    cloud.loadCloudData.mockResolvedValue(raw as unknown as Awaited<ReturnType<typeof FirebaseModule.loadCloudData>>)
    cloud.backupCloudData.mockResolvedValue(undefined)
    cloud.saveCloudData.mockResolvedValue(undefined)
    render(<App />)

    await waitFor(() => expect(status()).toHaveTextContent('已同步 Firebase'))
    expect(cloud.backupCloudData).toHaveBeenCalledTimes(1)
    const entry = cloud.backupCloudData.mock.calls[0][0]
    expect(entry.source).toBe('cloud')
    expect(entry.issues.map((issue) => [issue.status, issue.original])).toEqual([
      ['repaired', raw.runs[1]],
      ['rejected', raw.runs[2]],
    ])
    expect(JSON.parse(localStorage.getItem('runnn-backups') ?? '[]')).toEqual([entry])

    expect(cloud.saveCloudData).toHaveBeenCalledTimes(1)
    expect(cloud.backupCloudData.mock.invocationCallOrder[0]).toBeLessThan(cloud.saveCloudData.mock.invocationCallOrder[0])
    const synced = cloud.saveCloudData.mock.calls[0][0]
    expect(synced.runs.map((run) => [run.id, run.distance])).toEqual([['ok', 3], ['fixable', 5]])
    expect(stored().runs.map((run) => [run.id, run.distance])).toEqual([['ok', 3], ['fixable', 5]])
  })

  it('AC-10-14: 雲端資料沒有異常時不建立備份', async () => {
    seed()
    cloud.loadCloudData.mockResolvedValue({ runs: [makeRun({ id: 'ok' })] })
    render(<App />)

    await waitFor(() => expect(status()).toHaveTextContent('已連線 Firebase'))
    expect(cloud.backupCloudData).not.toHaveBeenCalled()
    expect(localStorage.getItem('runnn-backups')).toBeNull()
  })

  it('AC-10-15: 雲端備份失敗時暫停雲端同步，本機仍可使用且本機備份已保存', async () => {
    seed()
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    cloud.loadCloudData.mockResolvedValue(cloudWithIssues() as unknown as Awaited<ReturnType<typeof FirebaseModule.loadCloudData>>)
    cloud.backupCloudData.mockRejectedValue(new Error('permission-denied'))
    cloud.saveCloudData.mockResolvedValue(undefined)
    const user = userEvent.setup()
    render(<App />)

    await waitFor(() => expect(status()).toHaveTextContent('雲端備份失敗，已暫停雲端同步'))
    expect(status()).toHaveClass('sync-error')
    expect(error).toHaveBeenCalledWith('Firebase 備份失敗', expect.any(Error))
    expect(JSON.parse(localStorage.getItem('runnn-backups') ?? '[]')).toHaveLength(1)

    await user.click(nav('個人檔案'))
    await user.click(screen.getByRole('button', { name: '🌱' }))

    expect(stored().profile.avatar).toBe('🌱')
    expect(cloud.saveCloudData).not.toHaveBeenCalled()
    expect(status()).toHaveTextContent('雲端備份失敗，已暫停雲端同步')
  })
})

describe('AC-10-19 舊的巢狀陣列路線：先備份，再轉換成 [{ lat, lng }]，之後雲端同步正常', () => {
  const legacyRun = () => ({ ...makeRun({ id: 'legacy', distance: 1, duration: 300, pace: '5\'00"' }), route: [[25.0, 121.5], [25.009, 121.5]] })
  const converted = [{ lat: 25.0, lng: 121.5 }, { lat: 25.009, lng: 121.5 }]

  it('本機有舊格式 → 原始內容先進本機備份，本機資料轉成新格式；之後的修改以新格式同步上雲且成功', async () => {
    const original = legacyRun()
    localStorage.setItem('runnn-data', JSON.stringify({ runs: [original] }))
    cloud.loadCloudData.mockResolvedValue(null)
    cloud.saveCloudData.mockResolvedValue(undefined)
    const user = userEvent.setup()
    render(<App />)
    await waitFor(() => expect(status()).toHaveTextContent('已連線 Firebase'))

    const backups = JSON.parse(localStorage.getItem('runnn-backups') ?? '[]') as { source: string; issues: { status: string; original: unknown }[] }[]
    expect(backups).toHaveLength(1)
    expect(backups[0].source).toBe('local')
    expect(backups[0].issues.map(({ status: s, original: o }) => [s, o])).toEqual([['repaired', original]])
    expect(stored().runs[0].route).toEqual(converted)

    await user.click(nav('個人檔案'))
    await user.click(screen.getByRole('button', { name: '🌱' }))

    await waitFor(() => expect(status()).toHaveTextContent('已同步 Firebase'))
    expect(cloud.saveCloudData.mock.calls[0][0].runs[0].route).toEqual(converted)
  })

  it('雲端有舊格式 → 先寫入雲端備份（原始內容），成功後才把新格式寫回雲端', async () => {
    seed({ runs: [] })
    const original = legacyRun()
    cloud.loadCloudData.mockResolvedValue({ runs: [original] } as unknown as Awaited<ReturnType<typeof FirebaseModule.loadCloudData>>)
    cloud.backupCloudData.mockResolvedValue(undefined)
    cloud.saveCloudData.mockResolvedValue(undefined)
    render(<App />)

    await waitFor(() => expect(status()).toHaveTextContent('已同步 Firebase'))
    expect(cloud.backupCloudData.mock.calls[0][0].issues.map((issue) => [issue.status, issue.original])).toEqual([['repaired', original]])
    expect(cloud.backupCloudData.mock.invocationCallOrder[0]).toBeLessThan(cloud.saveCloudData.mock.invocationCallOrder[0])
    expect(cloud.saveCloudData.mock.calls[0][0].runs[0].route).toEqual(converted)
  })

  it('雲端有舊格式但雲端備份失敗 → 不轉換寫回雲端（AC-10-15），本機仍以新格式使用', async () => {
    seed({ runs: [] })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    cloud.loadCloudData.mockResolvedValue({ runs: [legacyRun()] } as unknown as Awaited<ReturnType<typeof FirebaseModule.loadCloudData>>)
    cloud.backupCloudData.mockRejectedValue(new Error('unavailable'))
    render(<App />)

    await waitFor(() => expect(status()).toHaveTextContent('雲端備份失敗，已暫停雲端同步'))
    expect(cloud.saveCloudData).not.toHaveBeenCalled()
    expect(stored().runs[0].route).toEqual(converted)
  })
})
