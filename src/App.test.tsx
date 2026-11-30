import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { createInitialData } from './data'
import { STORAGE_KEY, makeRun, mockGeolocation, removeGeolocation, seed, stored } from './test/helpers'

// 驗收條件見 docs/acceptance-criteria.md；每個測試名稱開頭即對應的 AC 編號。

const nav = (label: string) =>
  within(screen.getByRole('navigation', { name: '主要導覽' })).getByRole('button', { name: new RegExp(`^${label}`) })

/**
 * 只偽造 App 跑步計時用到的 setInterval / clearInterval / Date，假時間只在測試呼叫 tick() 時前進。
 * - 不可使用 shouldAdvanceTime：它讓假時間跟著真實時間流動，結果會取決於機器速度
 *   （AC-10-2 在慢速環境下 0 秒變成 1 秒，即先前的 flaky 失敗）。
 * - 不偽造 setTimeout / setImmediate：React 排程器與 user-event 依賴它們，偽造會讓測試卡死。
 */
function setupTimers() {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
  return userEvent.setup()
}

const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

/** 統計方塊：<strong>值<small>單位</small></strong><span>標籤</span> */
const tile = (label: string) => screen.getByText(label, { selector: 'span' }).previousElementSibling?.textContent

const startTodayRun = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: /開始今日訓練/ }))

// ---------------------------------------------------------------------------
describe('US-01 AI 客製化課表 / US-02 AI 課表調整', () => {
  const plan = (container: HTMLElement) => {
    const kms = [...container.querySelectorAll('.workout-row:not(.rest-day) small')]
      .map((el) => Number.parseInt(el.textContent ?? '', 10))
    const total = Number.parseInt(container.querySelector('.week-total strong')?.textContent ?? '', 10)
    return { kms, total }
  }

  const openPlan = async (user: ReturnType<typeof userEvent.setup>, options: { days?: string; goal?: string; level?: string } = {}) => {
    await user.click(nav('訓練課表'))
    if (options.level) await user.selectOptions(screen.getByRole('combobox', { name: '目前跑步經驗' }), options.level)
    if (options.goal) await user.selectOptions(screen.getByRole('combobox', { name: '我的訓練目標' }), options.goal)
    if (options.days) await user.selectOptions(screen.getByRole('combobox', { name: '每週可訓練天數' }), options.days)
    await user.click(screen.getByRole('button', { name: /產生我的專屬課表|重新產生我的課表/ }))
  }

  const report = async (user: ReturnType<typeof userEvent.setup>, fatigue: number) => {
    await user.click(screen.getByRole('button', { name: `疲勞程度 ${fatigue}` }))
    await user.click(screen.getByRole('button', { name: /回報並調整課表/ }))
  }

  it.each([2, 3, 4, 5])('AC-01-1: 每週 %i 天時恰好有同數量的跑步日，總量等於各日加總', async (days) => {
    const user = userEvent.setup()
    const { container } = render(<App />)
    await openPlan(user, { days: String(days) })

    expect(screen.getByRole('heading', { name: '你的專屬課表' })).toBeInTheDocument()
    expect(screen.getAllByText('休息日')).toHaveLength(7 - days)
    const { kms, total } = plan(container)
    expect(kms).toHaveLength(days)
    expect(kms.every((km) => km > 0)).toBe(true)
    expect(total).toBe(kms.reduce((sum, km) => sum + km, 0))
  })

  it('AC-01-2: 目標改為 10K 時，本週總量不低於 5K 目標', async () => {
    const user = userEvent.setup()
    const { container } = render(<App />)
    await openPlan(user, { goal: '完成第一場 5K' })
    const fiveK = plan(container).total
    await openPlan(user, { goal: '挑戰 10K 賽事' })

    expect(plan(container).total).toBeGreaterThanOrEqual(fiveK)
  })

  it('AC-01-3: 經驗改為固定訓練中時，本週總量不低於剛開始跑步', async () => {
    const user = userEvent.setup()
    const { container } = render(<App />)
    await openPlan(user, { level: '剛開始跑步' })
    const beginner = plan(container).total
    await openPlan(user, { level: '固定訓練中' })

    expect(plan(container).total).toBeGreaterThanOrEqual(beginner)
  })

  it.each([1, 2, 3])('AC-02-1: 回報疲勞 %i 時總量不變並提示', async (fatigue) => {
    const user = userEvent.setup()
    const { container } = render(<App />)
    await openPlan(user)
    const before = plan(container)
    await report(user, fatigue)

    expect(plan(container).total).toBe(before.total)
    expect(screen.getByText('已記錄狀態，下一週課表會依照你的感受調整。')).toBeInTheDocument()
  })

  it.each([4, 5])('AC-02-2: 回報疲勞 %i 時每日不增加、總量下降並提示', async (fatigue) => {
    const user = userEvent.setup()
    const { container } = render(<App />)
    await openPlan(user)
    const before = plan(container)
    await report(user, fatigue)
    const after = plan(container)

    after.kms.forEach((km, index) => expect(km).toBeLessThanOrEqual(before.kms[index]))
    expect(after.total).toBeLessThan(before.total)
    expect(screen.getByText('已安排較輕鬆的訓練，給身體多一點恢復時間。')).toBeInTheDocument()
  })

  it('AC-02-3: 減量不會累積疊加，改回報低疲勞後總量恢復', async () => {
    const user = userEvent.setup()
    const { container } = render(<App />)
    await openPlan(user)
    const original = plan(container).total
    await report(user, 4)
    const reduced = plan(container).total
    await report(user, 4)
    expect(plan(container).total).toBe(reduced)
    await report(user, 1)

    expect(plan(container).total).toBe(original)
  })
})

// ---------------------------------------------------------------------------
describe('US-03 查看訓練內容', () => {
  it('AC-03-1: 總覽的今日訓練顯示距離、時間、配速，並可直接開始', async () => {
    mockGeolocation()
    const user = setupTimers()
    render(<App />)

    const today = screen.getByRole('heading', { name: '今日訓練' }).closest('section') as HTMLElement
    const stats = today.querySelector('.workout-stats') as HTMLElement
    expect(stats).toHaveTextContent(/\d+(\.\d+)? km/)
    expect(stats).toHaveTextContent(/約 \d+ 分鐘/)
    expect(stats).toHaveTextContent(/配速 \d+'\d{2}"/)

    await startTodayRun(user)
    expect(screen.getByText('GPS 記錄中')).toBeInTheDocument()
  })
})

// ---------------------------------------------------------------------------
describe('US-04 新增好友', () => {
  const search = async (user: ReturnType<typeof userEvent.setup>, query: string) => {
    await user.click(nav('好友動態'))
    await user.type(screen.getByRole('textbox', { name: '搜尋好友' }), query)
  }

  it('AC-04-1: 發送邀請後加入已送出邀請，按鈕變成已送出', async () => {
    seed({ outgoingRequests: [] })
    const user = userEvent.setup()
    render(<App />)
    await search(user, 'Mia')
    await user.click(screen.getByRole('button', { name: '發送邀請' }))

    expect(stored().outgoingRequests).toEqual(['Mia'])
    expect(screen.getByRole('button', { name: '已送出邀請' })).toBeInTheDocument()
  })

  it('AC-04-2: 接受邀請後邀請消失、對方成為好友', async () => {
    seed({ friends: ['Wei'], incomingRequests: ['小安'] })
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('好友動態'))
    await user.click(screen.getByRole('button', { name: '接受' }))

    expect(stored().incomingRequests).toEqual([])
    expect(stored().friends).toEqual(['Wei', '小安'])
    expect(screen.queryByText('邀請你成為好友')).not.toBeInTheDocument()
  })

  it('AC-04-3: 搜尋不存在的暱稱顯示找不到', async () => {
    seed()
    const user = userEvent.setup()
    render(<App />)
    await search(user, '不存在的人')

    expect(screen.getByText('找不到符合的使用者。')).toBeInTheDocument()
  })

  it('AC-04-4: 已送出邀請後按鈕停用，不會重複送出', async () => {
    seed({ outgoingRequests: [] })
    const user = userEvent.setup()
    render(<App />)
    await search(user, 'Mia')
    await user.click(screen.getByRole('button', { name: '發送邀請' }))
    const sent = screen.getByRole('button', { name: '已送出邀請' })
    expect(sent).toBeDisabled()
    await user.click(sent)

    expect(stored().outgoingRequests).toEqual(['Mia'])
  })

  it('AC-04-5: 對方原本就是好友時，接受邀請不可重複加入', async () => {
    seed({ friends: ['小晴', 'Wei'], incomingRequests: ['小晴'] })
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('好友動態'))
    await user.click(screen.getByRole('button', { name: '接受' }))

    expect(stored().incomingRequests).toEqual([])
    expect(stored().friends).toEqual(['小晴', 'Wei'])
  })

  it('AC-04-6: 已是好友的人不會出現在可邀請的搜尋結果', async () => {
    seed({ friends: ['小晴'] })
    const user = userEvent.setup()
    render(<App />)
    await search(user, '小晴')

    expect(screen.queryByRole('button', { name: '發送邀請' })).not.toBeInTheDocument()
    expect(screen.getByText('找不到符合的使用者。')).toBeInTheDocument()
  })
})

// ---------------------------------------------------------------------------
describe('US-05 分享跑步成果 / US-13 歷史跑步紀錄 / US-15 跑步日誌', () => {
  const openFirstRun = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(nav('跑步紀錄'))
    await user.click(screen.getAllByRole('button', { name: /日常訓練|自由跑/ })[0])
  }

  it('AC-05-1: 非私人紀錄分享後，動態最上方新增本人貼文並切換到好友動態', async () => {
    const initial = seed({ runs: [makeRun({ id: 'r1', distance: 4.2, pace: '7\'15"', visibility: 'public' })] })
    const user = userEvent.setup()
    render(<App />)
    await openFirstRun(user)
    await user.click(screen.getByRole('button', { name: /分享到好友動態/ }))

    const feed = stored().feed
    expect(feed).toHaveLength(initial.feed.length + 1)
    expect(feed[0]).toMatchObject({ author: '跑者', distance: 4.2, pace: '7\'15"', likes: 0, liked: false, comments: [] })
    expect(feed.slice(1)).toEqual(initial.feed)
    expect(screen.getByRole('heading', { name: '一起跑，跑得更遠。' })).toBeInTheDocument()
  })

  it('AC-05-2: 設定公開範圍會被保存', async () => {
    seed({ runs: [makeRun({ id: 'r1', visibility: 'friends' })] })
    const user = userEvent.setup()
    render(<App />)
    await openFirstRun(user)
    await user.selectOptions(screen.getByRole('combobox', { name: '公開範圍' }), 'private')

    expect(stored().runs[0].visibility).toBe('private')
  })

  it('AC-05-3: 私人紀錄不可分享，顯示提示且動態不新增', async () => {
    const initial = seed({ runs: [makeRun({ id: 'r1', visibility: 'private' })] })
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {})
    const user = userEvent.setup()
    render(<App />)
    await openFirstRun(user)
    await user.click(screen.getByRole('button', { name: /分享到好友動態/ }))

    expect(alert).toHaveBeenCalledWith('這筆紀錄目前設為私人，請先調整公開範圍再分享。')
    expect(stored().feed).toEqual(initial.feed)
  })

  it('AC-13-1: 紀錄依日期由新到舊排列（即使保存順序不是）', async () => {
    seed({
      runs: [
        makeRun({ id: 'oldest', date: new Date(2026, 0, 5, 8).toISOString(), distance: 1 }),
        makeRun({ id: 'newest', date: new Date(2026, 9, 5, 8).toISOString(), distance: 3 }),
        makeRun({ id: 'middle', date: new Date(2026, 4, 5, 8).toISOString(), distance: 2 }),
      ],
    })
    const user = userEvent.setup()
    const { container } = render(<App />)
    await user.click(nav('跑步紀錄'))

    const distances = [...container.querySelectorAll('.history-row .history-stat:not(.pace-stat) strong')].map((el) => el.textContent)
    expect(distances).toEqual(['3.00 km', '2.00 km', '1.00 km'])
  })

  it('AC-13-2: 點選紀錄顯示距離、運動時間與平均配速', async () => {
    seed({ runs: [makeRun({ id: 'r1', distance: 5, duration: 1800, pace: '6\'00"' })] })
    const user = userEvent.setup()
    render(<App />)
    await openFirstRun(user)

    const detail = screen.getByRole('heading', { name: '跑步詳情' }).closest('aside') as HTMLElement
    expect(within(detail).getByText('5.00 km')).toBeInTheDocument()
    expect(within(detail).getByText('00:30:00')).toBeInTheDocument()
    expect(within(detail).getByText('6\'00"')).toBeInTheDocument()
  })

  it('AC-13-3: 沒有任何紀錄時顯示空狀態、筆數 0、總距離 0.0 km', async () => {
    seed({ runs: [] })
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('跑步紀錄'))

    expect(screen.getByText('還沒有跑步紀錄，開始跑步後就會出現在這裡。')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /跑步紀錄/ })).toHaveTextContent('跑步紀錄 0')
    expect(screen.getByText('0.0 km 總距離')).toBeInTheDocument()
  })

  it('AC-13-4: 本月篩選不包含去年同月份的紀錄', async () => {
    const now = new Date()
    seed({
      runs: [
        makeRun({ id: 'this-month', date: now.toISOString(), distance: 3 }),
        makeRun({ id: 'last-year', date: new Date(now.getFullYear() - 1, now.getMonth(), 1, 8).toISOString(), distance: 9 }),
      ],
    })
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('跑步紀錄'))
    await user.click(screen.getByRole('button', { name: /全部紀錄/ }))

    expect(screen.getByRole('button', { name: /本月紀錄/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /跑步紀錄/ })).toHaveTextContent('跑步紀錄 1')
    expect(screen.getByText('3.0 km 總距離')).toBeInTheDocument()
  })

  it('AC-13-5: 刪除紀錄後從清單與保存資料中移除，詳情關閉', async () => {
    seed({ runs: [makeRun({ id: 'r1', date: new Date(2026, 5, 2).toISOString() }), makeRun({ id: 'r2', date: new Date(2026, 5, 1).toISOString() })] })
    const user = userEvent.setup()
    render(<App />)
    await openFirstRun(user)
    await user.click(screen.getByRole('button', { name: '刪除這筆紀錄' }))

    expect(stored().runs.map((run) => run.id)).toEqual(['r2'])
    expect(screen.queryByRole('heading', { name: '跑步詳情' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /跑步紀錄/ })).toHaveTextContent('跑步紀錄 1')
  })

  it('AC-15-1: 新增日誌後心情與心得被保存，重新開啟仍存在', async () => {
    seed({ runs: [makeRun({ id: 'r1' })] })
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await openFirstRun(user)
    await user.click(screen.getByRole('button', { name: /新增跑步日誌/ }))
    const dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByRole('combobox'), '完成挑戰')
    await user.type(within(dialog).getByRole('textbox'), '河濱風很大')
    await user.click(within(dialog).getByRole('button', { name: /儲存日誌/ }))

    expect(stored().runs[0]).toMatchObject({ id: 'r1', mood: '完成挑戰', note: '河濱風很大' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    unmount()
    render(<App />)
    await user.click(nav('跑步紀錄'))
    expect(screen.getByText('「河濱風很大」')).toBeInTheDocument()
  })

  it('AC-15-2: 編輯日誌時帶入原內容，儲存後覆蓋', async () => {
    seed({ runs: [makeRun({ id: 'r1', mood: '有點疲累', note: '舊心得' })] })
    const user = userEvent.setup()
    render(<App />)
    await openFirstRun(user)
    await user.click(screen.getByRole('button', { name: /編輯跑步日誌/ }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('combobox')).toHaveValue('有點疲累')
    expect(within(dialog).getByRole('textbox')).toHaveValue('舊心得')

    await user.clear(within(dialog).getByRole('textbox'))
    await user.type(within(dialog).getByRole('textbox'), '新心得')
    await user.click(within(dialog).getByRole('button', { name: /儲存日誌/ }))

    expect(stored().runs[0]).toMatchObject({ mood: '有點疲累', note: '新心得' })
  })

  it('AC-15-3: 不儲存直接關閉，日誌內容不變', async () => {
    seed({ runs: [makeRun({ id: 'r1', mood: '放鬆愉快', note: '原本的' })] })
    const user = userEvent.setup()
    render(<App />)
    await openFirstRun(user)
    await user.click(screen.getByRole('button', { name: /編輯跑步日誌/ }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByRole('textbox'), '不要存')
    await user.click(within(dialog).getByRole('button', { name: '關閉' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(stored().runs[0]).toMatchObject({ mood: '放鬆愉快', note: '原本的' })
  })
})

// ---------------------------------------------------------------------------
describe('US-06 好友互動', () => {
  it('AC-06-1: 按讚 +1、再按取消回到原數', async () => {
    seed()
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('好友動態'))

    await user.click(screen.getByRole('button', { name: '12 個讚' }))
    expect(stored().feed.find((p) => p.id === 'post-1')).toMatchObject({ likes: 13, liked: true })
    expect(screen.getByRole('button', { name: '13 個讚' })).toHaveClass('liked')

    await user.click(screen.getByRole('button', { name: '13 個讚' }))
    expect(stored().feed.find((p) => p.id === 'post-1')).toMatchObject({ likes: 12, liked: false })
  })

  it('AC-06-2: 送出留言後出現在貼文下、留言數 +1、輸入框清空', async () => {
    seed({ profile: { name: '阿明', avatar: '跑', bio: '' } })
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('好友動態'))

    const post = screen.getByText('今天的晨跑意外地順！慢慢跑，也是在往前進 🌿').closest('article') as HTMLElement
    const input = within(post).getByRole('textbox', { name: '留言內容' })
    await user.type(input, '  一起加油  ')
    await user.click(within(post).getByRole('button', { name: '送出留言' }))

    expect(stored().feed.find((p) => p.id === 'post-1')?.comments.at(-1)).toEqual({ author: '阿明', text: '一起加油' })
    expect(within(post).getByRole('button', { name: '2 則留言' })).toBeInTheDocument()
    expect(within(post).getByText('一起加油')).toBeInTheDocument()
    expect(input).toHaveValue('')
  })

  it('AC-06-3: 空白留言不會新增', async () => {
    const initial = seed()
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('好友動態'))

    await user.type(screen.getAllByRole('textbox', { name: '留言內容' })[0], '   ')
    await user.click(screen.getAllByRole('button', { name: '送出留言' })[0])

    expect(stored().feed).toEqual(initial.feed)
  })

  it('AC-06-4: 讚數 1 取消讚後為 0，不會出現負數', async () => {
    const data = createInitialData()
    seed({ feed: [{ ...data.feed[0], id: 'p', likes: 1, liked: true }] })
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('好友動態'))
    await user.click(screen.getByRole('button', { name: '1 個讚' }))

    expect(stored().feed[0]).toMatchObject({ likes: 0, liked: false })
  })
})

// ---------------------------------------------------------------------------
describe('US-07 好友挑戰', () => {
  const openCreate = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(nav('好友動態'))
    await user.click(screen.getByRole('button', { name: '建立新的挑戰' }))
    return screen.getByRole('dialog')
  }

  it('AC-07-1: 建立挑戰（名稱去除空白、已加入、進度 0），視窗關閉', async () => {
    const initial = seed()
    const user = userEvent.setup()
    render(<App />)
    const dialog = await openCreate(user)
    await user.type(within(dialog).getByRole('textbox'), '  週末一起跑  ')
    await user.click(within(dialog).getByRole('button', { name: /建立挑戰/ }))

    const challenges = stored().challenges
    expect(challenges).toHaveLength(initial.challenges.length + 1)
    expect(challenges[0]).toMatchObject({ name: '週末一起跑', joined: true, progress: 0 })
    expect(challenges.slice(1)).toEqual(initial.challenges)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('AC-07-2: 完成跑步後只有已加入的挑戰累積進度', async () => {
    seed({
      challenges: [
        { id: 'joined', name: '已加入', goal: 40, progress: 10, daysLeft: 5, joined: true },
        { id: 'not-joined', name: '未加入', goal: 20, progress: 5, daysLeft: 5, joined: false },
      ],
    })
    const gps = mockGeolocation()
    const user = setupTimers()
    render(<App />)
    await startTodayRun(user)
    act(() => gps.emit(25.0, 121.5))
    act(() => gps.emit(25.009, 121.5))
    tick(300_000)
    await user.click(screen.getByRole('button', { name: '完成跑步' }))

    const challenges = stored().challenges
    expect(challenges.find((c) => c.id === 'joined')?.progress).toBe(11)
    expect(challenges.find((c) => c.id === 'not-joined')?.progress).toBe(5)
  })

  it('AC-07-3: 空白名稱不建立挑戰，視窗保持開啟', async () => {
    const initial = seed()
    const user = userEvent.setup()
    render(<App />)
    const dialog = await openCreate(user)
    await user.type(within(dialog).getByRole('textbox'), '   ')
    await user.click(within(dialog).getByRole('button', { name: /建立挑戰/ }))

    expect(stored().challenges).toEqual(initial.challenges)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('AC-07-4: 挑戰進度超過目標時進度條為 100%', async () => {
    seed({ challenges: [{ id: 'c1', name: '超標挑戰', goal: 40, progress: 55, daysLeft: 3, joined: true }] })
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('好友動態'))

    const card = screen.getByText('超標挑戰').closest('.challenge-card') as HTMLElement
    expect((card.querySelector('.progress-track span') as HTMLElement).style.width).toBe('100%')
  })
})

// ---------------------------------------------------------------------------
describe('US-08 即時定位紀錄 / US-09 暫停與繼續 / US-10 儲存跑步成果', () => {
  beforeEach(() => {
    seed({ runs: [makeRun({ id: 'old-run', date: new Date(2026, 0, 1).toISOString(), distance: 3, duration: 1200 })] })
  })

  const metric = (label: string) => screen.getByText(label, { selector: '.run-metrics span' }).nextElementSibling?.textContent

  it('AC-08-1: 跑步中即時顯示 GPS 累積距離、時間與配速', async () => {
    const gps = mockGeolocation()
    const user = setupTimers()
    render(<App />)
    await startTodayRun(user)

    act(() => gps.emit(25.0, 121.5))
    act(() => gps.emit(25.0045, 121.5)) // ≈ 0.50 km
    act(() => gps.emit(25.009, 121.5)) // 累積 ≈ 1.00 km
    tick(360_000)

    expect(metric('距離')).toBe('1.00km')
    expect(metric('時間')).toBe('00:06:00')
    expect(metric('平均配速')).toBe('6\'00"/km')
  })

  it('AC-08-2: 拒絕定位權限時顯示提示、照常計時', async () => {
    const gps = mockGeolocation()
    const user = setupTimers()
    render(<App />)
    await startTodayRun(user)
    act(() => gps.deny())

    expect(screen.getByText('未開放定位權限，仍可使用計時功能。')).toBeInTheDocument()
    tick(60_000)
    expect(metric('時間')).toBe('00:01:00')
  })

  it('AC-08-3: 瀏覽器不支援定位時顯示提示，計時照常', async () => {
    removeGeolocation()
    const user = setupTimers()
    render(<App />)
    await startTodayRun(user)

    expect(screen.getByText('此瀏覽器不支援 GPS 定位，仍可使用計時功能。')).toBeInTheDocument()
    tick(3_000)
    expect(metric('時間')).toBe('00:00:03')
  })

  it('AC-09-1: 暫停期間不計入運動時間，繼續後恢復計時', async () => {
    mockGeolocation()
    const user = setupTimers()
    render(<App />)
    await startTodayRun(user)
    tick(10_000)
    await user.click(screen.getByRole('button', { name: '暫停' }))
    tick(20_000)
    expect(metric('時間')).toBe('00:00:10')
    await user.click(screen.getByRole('button', { name: '繼續' }))
    tick(5_000)
    await user.click(screen.getByRole('button', { name: '完成跑步' }))

    expect(stored().runs[0].duration).toBe(15)
  })

  it('AC-09-2: 暫停期間的移動不計入距離', async () => {
    const gps = mockGeolocation()
    const user = setupTimers()
    render(<App />)
    await startTodayRun(user)
    act(() => gps.emit(25.0, 121.5))
    act(() => gps.emit(25.009, 121.5)) // ≈ 1 km
    tick(60_000)
    await user.click(screen.getByRole('button', { name: '暫停' }))
    act(() => gps.emit(25.05, 121.5)) // 暫停期間移動 ≈ 4.5 km

    expect(metric('距離')).toBe('1.00km')
  })

  it('AC-09-3: 繼續後不把暫停地點到繼續地點的直線距離算進去', async () => {
    const gps = mockGeolocation()
    const user = setupTimers()
    render(<App />)
    await startTodayRun(user)
    act(() => gps.emit(25.0, 121.5))
    act(() => gps.emit(25.009, 121.5)) // ≈ 1 km
    tick(60_000)
    await user.click(screen.getByRole('button', { name: '暫停' }))
    await user.click(screen.getByRole('button', { name: '繼續' }))
    act(() => gps.emit(25.1, 121.5)) // 搭車到遠處後繼續：第一個點不計距離
    act(() => gps.emit(25.109, 121.5)) // 再跑 ≈ 1 km

    expect(metric('距離')).toBe('2.00km')
  })

  it('AC-10-1: 完成跑步後儲存路線、距離、時間、配速，排在第一筆並開啟詳情', async () => {
    const gps = mockGeolocation()
    const user = setupTimers()
    render(<App />)
    await startTodayRun(user)
    act(() => gps.emit(25.0, 121.5))
    act(() => gps.emit(25.009, 121.5)) // ≈ 1.0008 km
    tick(300_000)
    await user.click(screen.getByRole('button', { name: '完成跑步' }))

    const data = stored()
    expect(data.runs).toHaveLength(2)
    expect(data.runs[0]).toMatchObject({
      distance: 1,
      duration: 300,
      pace: '5\'00"',
      route: [{ lat: 25.0, lng: 121.5 }, { lat: 25.009, lng: 121.5 }],
    })
    expect(data.runs[1].id).toBe('old-run')
    expect(screen.getByRole('heading', { name: /跑步紀錄/ })).toBeInTheDocument()
    const detail = screen.getByRole('heading', { name: '跑步詳情' }).closest('aside') as HTMLElement
    expect(within(detail).getByText('1.00 km')).toBeInTheDocument()
  })

  it('AC-10-2: 計時 0 秒就按完成，不建立紀錄並提示', async () => {
    mockGeolocation()
    const user = setupTimers()
    render(<App />)
    await startTodayRun(user)
    await user.click(screen.getByRole('button', { name: '完成跑步' }))

    expect(stored().runs.map((run) => run.id)).toEqual(['old-run'])
    expect(screen.getByText('跑步時間太短，未儲存紀錄。')).toBeInTheDocument()
    expect(screen.getByText('準備開始')).toBeInTheDocument()
  })

  it('AC-10-3: 沒有 GPS 距離但有計時，仍儲存 0 km 與配速「--」', async () => {
    const gps = mockGeolocation()
    const user = setupTimers()
    render(<App />)
    await startTodayRun(user)
    act(() => gps.deny())
    tick(60_000)
    await user.click(screen.getByRole('button', { name: '完成跑步' }))

    expect(stored().runs[0]).toMatchObject({ distance: 0, duration: 60, pace: '--' })
  })

  it('AC-10-4: 儲存的跑步紀錄在重新開啟 App 後仍存在', async () => {
    mockGeolocation()
    const user = setupTimers()
    const { unmount } = render(<App />)
    await startTodayRun(user)
    tick(42_000)
    await user.click(screen.getByRole('button', { name: '完成跑步' }))
    const savedId = stored().runs[0].id
    unmount()

    render(<App />)
    await user.click(nav('跑步紀錄'))
    expect(stored().runs[0].id).toBe(savedId)
    expect(screen.getByRole('heading', { name: /跑步紀錄/ })).toHaveTextContent('跑步紀錄 2')
    expect(screen.getByText('00:00:42')).toBeInTheDocument()
  })

  it('AC-10-5: 保存的資料不是合法 JSON 時先備份原文，再使用預設資料、不崩潰，並留下警告', () => {
    localStorage.setItem(STORAGE_KEY, '{not valid json')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    render(<App />)

    expect(screen.getByRole('heading', { name: /早安，跑者/ })).toBeInTheDocument()
    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0][0])).toContain('本機資料')
    expect(stored().runs).toHaveLength(createInitialData().runs.length)
    const backups = JSON.parse(localStorage.getItem('runnn-backups') ?? '[]')
    expect(backups).toHaveLength(1)
    expect(backups[0].issues).toEqual([{ status: 'rejected', original: '{not valid json', problems: [expect.stringContaining('JSON')] }])
  })
})

// ---------------------------------------------------------------------------
describe('US-10 舊紀錄備份 → 修復 → 排除', () => {
  const rawWithIssues = () => ({
    profile: { name: '跑者', avatar: '跑', bio: '' },
    runs: [
      makeRun({ id: 'ok', distance: 3 }),
      { ...makeRun({ id: 'fixable' }), distance: '5' },
      { ...makeRun({ id: 'broken' }), distance: -1 },
    ],
  })

  it('AC-10-13: 開啟 App 時，先把原始紀錄備份到 runnn-backups，再覆寫本機資料', () => {
    const raw = rawWithIssues()
    localStorage.setItem(STORAGE_KEY, JSON.stringify(raw))
    const setItem = vi.spyOn(Storage.prototype, 'setItem')

    render(<App />)

    const keys = setItem.mock.calls.map(([key]) => key)
    expect(keys.indexOf('runnn-backups')).toBeGreaterThanOrEqual(0)
    expect(keys.indexOf('runnn-backups')).toBeLessThan(keys.indexOf(STORAGE_KEY))

    const backups = JSON.parse(localStorage.getItem('runnn-backups') ?? '[]')
    expect(backups).toHaveLength(1)
    expect(backups[0].source).toBe('local')
    expect(backups[0].issues.map((issue: { status: string; original: unknown }) => [issue.status, issue.original])).toEqual([
      ['repaired', raw.runs[1]],
      ['rejected', raw.runs[2]],
    ])

    expect(stored().runs.map((run) => [run.id, run.distance])).toEqual([['ok', 3], ['fixable', 5]])
  })

  it('AC-10-13: 同一批異常資料重複開啟 App 不會重複備份', () => {
    const raw = JSON.stringify(rawWithIssues())
    localStorage.setItem(STORAGE_KEY, raw)
    const first = render(<App />)
    first.unmount()
    localStorage.setItem(STORAGE_KEY, raw)
    render(<App />)

    expect(JSON.parse(localStorage.getItem('runnn-backups') ?? '[]')).toHaveLength(1)
  })

  it('AC-10-13: 資料沒有異常時不建立備份', () => {
    seed({ runs: [makeRun({ id: 'ok' })] })
    render(<App />)
    expect(localStorage.getItem('runnn-backups')).toBeNull()
  })

  it('AC-10-16: 在個人檔案匯出備份，下載含原始內容的 JSON 檔', async () => {
    const raw = rawWithIssues()
    localStorage.setItem(STORAGE_KEY, JSON.stringify(raw))
    const blobs: Blob[] = []
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn<(blob: Blob) => string>((blob) => { blobs.push(blob); return 'blob:runnn-test' }) })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn<(url: string) => void>() })
    const downloads: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { downloads.push(this.download) })
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('個人檔案'))
    await user.click(screen.getByRole('button', { name: /匯出資料備份/ }))

    expect(downloads).toHaveLength(1)
    expect(downloads[0]).toMatch(/^runnn-backup-\d{8}-\d{4}\.json$/)
    const exported = JSON.parse(await blobs[0].text())
    expect(exported.backups).toEqual(JSON.parse(localStorage.getItem('runnn-backups') ?? '[]'))
    expect(exported.backups[0].issues[1].original).toEqual(raw.runs[2])
  })

  it('AC-10-16: 沒有任何備份時提示，不下載', async () => {
    seed()
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {})
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('個人檔案'))
    await user.click(screen.getByRole('button', { name: /匯出資料備份/ }))

    expect(alert).toHaveBeenCalledWith('目前沒有任何資料備份。')
    expect(click).not.toHaveBeenCalled()
  })
})

// ---------------------------------------------------------------------------
describe('US-11 個人資料管理', () => {
  const nameInput = () => screen.getByRole('textbox', { name: '暱稱' })
  const bioInput = () => screen.getByRole('textbox', { name: '個人簡介' })

  it('AC-11-1: 儲存後顯示新暱稱與簡介並保存', async () => {
    seed()
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('個人檔案'))
    await user.clear(nameInput())
    await user.type(nameInput(), '小跑')
    await user.clear(bioInput())
    await user.type(bioInput(), '週末跑者')
    await user.click(screen.getByRole('button', { name: '儲存變更' }))

    expect(stored().profile).toMatchObject({ name: '小跑', bio: '週末跑者' })
    expect(screen.getByRole('heading', { level: 2, name: '小跑' })).toBeInTheDocument()
    expect(screen.getByText('週末跑者', { selector: '.profile-card-body p' })).toBeInTheDocument()
    expect(screen.getByText('小跑', { selector: '.profile-mini-copy strong' })).toBeInTheDocument()
  })

  it('AC-11-2: 更換頭像被保存，頁首頭像更新，重新開啟仍是新頭像', async () => {
    seed()
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await user.click(nav('個人檔案'))
    await user.click(screen.getByRole('button', { name: '🌱' }))

    expect(stored().profile.avatar).toBe('🌱')
    expect(screen.getByRole('button', { name: '開啟個人檔案' })).toHaveTextContent('🌱')
    unmount()
    render(<App />)
    expect(screen.getByRole('button', { name: '開啟個人檔案' })).toHaveTextContent('🌱')
  })

  it('AC-11-3: 暱稱清空或只有空白時保留原暱稱', async () => {
    seed({ profile: { name: '原本的名字', avatar: '跑', bio: '' } })
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('個人檔案'))
    await user.clear(nameInput())
    await user.type(nameInput(), '   ')
    await user.click(screen.getByRole('button', { name: '儲存變更' }))

    expect(stored().profile.name).toBe('原本的名字')
  })

  it('AC-11-4: 暱稱最多 24 字、簡介最多 120 字', async () => {
    seed()
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('個人檔案'))
    await user.clear(nameInput())
    await user.type(nameInput(), 'a'.repeat(30))
    await user.clear(bioInput())
    await user.type(bioInput(), 'b'.repeat(130))
    await user.click(screen.getByRole('button', { name: '儲存變更' }))

    expect(stored().profile.name).toBe('a'.repeat(24))
    expect(stored().profile.bio).toBe('b'.repeat(120))
  })
})

// ---------------------------------------------------------------------------
describe('US-12 個人運動統計', () => {
  it('AC-12-1: 我的頁面顯示累積距離、次數與總時間', async () => {
    seed({ runs: [makeRun({ distance: 5.5, duration: 3600 }), makeRun({ distance: 4.5, duration: 5400 })] })
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('個人檔案'))

    expect(tile('累積距離')).toBe('10.0km')
    expect(tile('跑步次數')).toBe('2')
    expect(tile('運動時間')).toBe('2h')
  })

  it('AC-12-2: 沒有紀錄時顯示 0', async () => {
    seed({ runs: [] })
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('個人檔案'))

    expect(tile('累積距離')).toBe('0.0km')
    expect(tile('跑步次數')).toBe('0')
    expect(tile('運動時間')).toBe('0h')
  })

  it('AC-12-3: 可修復的紀錄修復後計入、無法修復的不計入，統計正確且不崩潰', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      runs: [
        makeRun({ id: 'ok', distance: 3, duration: 3600 }),
        { ...makeRun({ id: 'string-distance', duration: 1800 }), distance: '5' },
        { ...makeRun({ id: 'negative' }), distance: -1 },
      ],
    }))
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('個人檔案'))

    expect(tile('累積距離')).toBe('8.0km')
    expect(tile('跑步次數')).toBe('2')
    expect(tile('運動時間')).toBe('1h')
  })

  it('AC-12-5: 本週超過 20 km 時顯示達成，進度條為 100%', () => {
    seed({ runs: [makeRun({ distance: 15 }), makeRun({ distance: 10 })] })
    const { container } = render(<App />)

    expect(screen.getByText('太棒了，目標已達成！')).toBeInTheDocument()
    expect((container.querySelector('.weekly-card .progress-track span') as HTMLElement).style.width).toBe('100%')
  })
})

// ---------------------------------------------------------------------------
describe('US-14 累積成就', () => {
  const locked = (title: string) => screen.getByText(title).closest('.achievement-row')?.classList.contains('locked')

  it.each([
    [0, true],
    [1, false],
  ])('AC-14-1: %i 筆紀錄時「初次出發」locked = %s', async (count, isLocked) => {
    seed({ runs: Array.from({ length: count }, () => makeRun({ distance: 1 })) })
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('數據成就'))

    expect(locked('初次出發')).toBe(isLocked)
  })

  it.each([
    [9.99, true],
    [10, false],
  ])('AC-14-2: 累積 %s km 時「累積 10 公里」locked = %s', async (distance, isLocked) => {
    seed({ runs: [makeRun({ distance })] })
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('數據成就'))

    expect(locked('累積 10 公里')).toBe(isLocked)
  })

  it.each([
    [9, true],
    [10, false],
  ])('AC-14-3: %i 次跑步時「持續前進」locked = %s', async (count, isLocked) => {
    seed({ runs: Array.from({ length: count }, () => makeRun({ distance: 0.1 })) })
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('數據成就'))

    expect(locked('持續前進')).toBe(isLocked)
  })
})

// ---------------------------------------------------------------------------
describe('US-16 年度回顧 / US-17 分享年度回顧', () => {
  const thisYear = new Date().getFullYear()
  const yearRuns = () => [
    makeRun({ date: new Date(thisYear, 2, 10, 8).toISOString(), distance: 5, duration: 1800 }),
    makeRun({ date: new Date(thisYear, 5, 1, 8).toISOString(), distance: 8.5, duration: 5400 }),
    makeRun({ date: new Date(thisYear - 1, 5, 1, 8).toISOString(), distance: 42, duration: 14400 }),
  ]

  afterEach(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
  })

  it('AC-16-1: 年度統計只計入該年紀錄', async () => {
    seed({ runs: yearRuns() })
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('數據成就'))

    expect(tile('年度總距離')).toBe('13.5km')
    expect(tile('完成跑步')).toBe('2次')
    expect(tile('累積運動時間')).toBe('2hr')
    expect(tile('最長單次距離')).toBe('8.5km')
  })

  it('AC-16-2: 沒有紀錄的年份顯示 0', async () => {
    seed({ runs: yearRuns() })
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('數據成就'))
    await user.click(screen.getByRole('button', { name: '前一年' }))
    await user.click(screen.getByRole('button', { name: '前一年' }))

    expect(screen.getByText(`${thisYear - 2} 年`, { exact: false })).toBeInTheDocument()
    expect(tile('年度總距離')).toBe('0.0km')
    expect(tile('完成跑步')).toBe('0次')
    expect(tile('最長單次距離')).toBe('0.0km')
  })

  it('AC-16-3: 每月趨勢為各月份距離加總', async () => {
    seed({ runs: yearRuns() })
    const user = userEvent.setup()
    const { container } = render(<App />)
    await user.click(nav('數據成就'))

    const months = [...container.querySelectorAll('.annual-chart title')].map((el) => el.textContent)
    expect(months).toEqual([
      '1月: 0 km', '2月: 0 km', '3月: 5 km', '4月: 0 km', '5月: 0 km', '6月: 8.5 km',
      '7月: 0 km', '8月: 0 km', '9月: 0 km', '10月: 0 km', '11月: 0 km', '12月: 0 km',
    ])
  })

  it('AC-16-4: 跨年邊界各自計入當年', async () => {
    seed({
      runs: [
        makeRun({ date: new Date(thisYear - 1, 11, 31, 23, 59, 0).toISOString(), distance: 2 }),
        makeRun({ date: new Date(thisYear, 0, 1, 0, 0, 0).toISOString(), distance: 3 }),
      ],
    })
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('數據成就'))
    expect(tile('年度總距離')).toBe('3.0km')
    expect(tile('完成跑步')).toBe('1次')

    await user.click(screen.getByRole('button', { name: '前一年' }))
    expect(tile('年度總距離')).toBe('2.0km')
    expect(tile('完成跑步')).toBe('1次')
  })

  it('AC-17-1: 支援系統分享時開啟分享，內容含年份、總距離與次數', async () => {
    seed({ runs: yearRuns() })
    const share = vi.fn<(data?: ShareData) => Promise<void>>().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { configurable: true, value: share })
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('數據成就'))
    await user.click(screen.getByRole('button', { name: /分享年度回顧/ }))

    expect(share).toHaveBeenCalledWith({
      title: `${thisYear} 跑步回顧`,
      text: `${thisYear} 年我在 Runnn 跑了 13.5 公里，完成 2 次跑步！`,
    })
  })

  it('AC-17-2: 不支援系統分享時複製到剪貼簿並提示', async () => {
    seed({ runs: yearRuns() })
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, 'writeText')
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {})
    render(<App />)
    await user.click(nav('數據成就'))
    await user.click(screen.getByRole('button', { name: /分享年度回顧/ }))

    expect(writeText).toHaveBeenCalledWith(`${thisYear} 年我在 Runnn 跑了 13.5 公里，完成 2 次跑步！`)
    expect(alert).toHaveBeenCalledWith('年度成果已複製，可以分享給好友了！')
  })

  it('AC-17-3: 使用者取消分享時不顯示錯誤', async () => {
    seed({ runs: yearRuns() })
    Object.defineProperty(navigator, 'share', { configurable: true, value: vi.fn<(data?: ShareData) => Promise<void>>().mockRejectedValue(new DOMException('cancel', 'AbortError')) })
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {})
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('數據成就'))
    await user.click(screen.getByRole('button', { name: /分享年度回顧/ }))

    expect(alert).not.toHaveBeenCalled()
  })

  it.each([
    ['Error 物件', new Error('boom')],
    ['非 Error 的拒絕值', { reason: 'unknown' }],
  ])('AC-17-4: 分享失敗（%s）時提示分享失敗', async (_label, failure) => {
    seed({ runs: yearRuns() })
    Object.defineProperty(navigator, 'share', { configurable: true, value: vi.fn<(data?: ShareData) => Promise<void>>().mockRejectedValue(failure) })
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {})
    const user = userEvent.setup()
    render(<App />)
    await user.click(nav('數據成就'))
    await user.click(screen.getByRole('button', { name: /分享年度回顧/ }))

    expect(alert).toHaveBeenCalledWith('分享失敗，請稍後再試。')
  })
})
