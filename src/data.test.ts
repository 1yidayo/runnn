import { describe, expect, it } from 'vitest'
import { createInitialData, normalizeAppData } from './data'

describe('normalizeAppData', () => {
  it('fills in profile and run fields missing from older saved data', () => {
    const data = normalizeAppData({
      profile: { name: '測試跑者' },
      runs: [{
        id: 'run-1',
        date: '2026-11-09T08:00:00.000Z',
        distance: 5,
        duration: 1800,
        pace: '6\'00"',
      }],
    })

    expect(data.profile).toEqual({
      name: '測試跑者',
      avatar: '跑',
      bio: '每一步，都在成為更好的自己。',
    })
    expect(data.runs[0]).toMatchObject({
      id: 'run-1',
      route: [],
      mood: '',
      note: '',
      visibility: 'friends',
    })
  })

  it('uses the initial data when saved collections are missing', () => {
    const initialData = createInitialData()
    const data = normalizeAppData({})

    expect(data.runs).toEqual(initialData.runs)
    expect(data.feed).toEqual(initialData.feed)
  })
})
