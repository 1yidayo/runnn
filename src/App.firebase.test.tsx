import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import type * as FirebaseModule from './firebase'
import { makeRun, seed, stored } from './test/helpers'

// Firebase 模式：以 mock 取代 ./firebase，模擬雲端成功／找不到文件／失敗。
const cloud = vi.hoisted(() => ({
  loadCloudData: vi.fn<typeof FirebaseModule.loadCloudData>(),
  saveCloudData: vi.fn<typeof FirebaseModule.saveCloudData>(),
}))

vi.mock('./firebase', () => ({
  firebaseEnabled: true,
  loadCloudData: cloud.loadCloudData,
  saveCloudData: cloud.saveCloudData,
}))

const status = () => document.querySelector('.sync-status') as HTMLElement
const nav = (label: string) =>
  within(screen.getByRole('navigation', { name: '主要導覽' })).getByRole('button', { name: new RegExp(`^${label}`) })

describe('US-10 儲存跑步成果（Firebase 模式）', () => {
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
