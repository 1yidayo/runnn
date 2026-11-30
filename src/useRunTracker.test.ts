import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { haversine, useRunTracker } from './useRunTracker'

type Success = (position: { coords: { latitude: number; longitude: number } }) => void

/** 假的 geolocation：測試自己決定什麼時候送出 GPS 點。 */
function fakeGeolocation() {
  let onPosition: Success | null = null
  const geolocation = {
    watchPosition: vi.fn((success: Success) => { onPosition = success; return 1 }),
    clearWatch: vi.fn(() => { onPosition = null }),
  }
  vi.stubGlobal('navigator', { ...navigator, geolocation })
  const send = (latitude: number, longitude: number) => act(() => { onPosition?.({ coords: { latitude, longitude } }) })
  return { geolocation, send }
}

describe('haversine', () => {
  it('同一點距離為 0', () => {
    expect(haversine({ lat: 25, lng: 121.5 }, { lat: 25, lng: 121.5 })).toBe(0)
  })

  it('緯度差 0.009 度約 1.0008 km（E2E AC-08-1 使用的數值）', () => {
    expect(haversine({ lat: 25, lng: 121.5 }, { lat: 25.009, lng: 121.5 })).toBeCloseTo(1.0008, 4)
  })
})

describe('useRunTracker', () => {
  it('開始後每秒計時，GPS 點累積成路線與距離', () => {
    vi.useFakeTimers()
    const gps = fakeGeolocation()
    const { result } = renderHook(() => useRunTracker())

    act(() => result.current.start())
    expect(result.current.runState).toBe('running')
    gps.send(25, 121.5)
    gps.send(25.009, 121.5)
    act(() => { vi.advanceTimersByTime(3000) })

    expect(result.current.elapsed).toBe(3)
    expect(result.current.distance).toBeCloseTo(1.0008, 4)
    expect(result.current.routePoints).toEqual([{ lat: 25, lng: 121.5 }, { lat: 25.009, lng: 121.5 }])
  })

  it('暫停時停止計時與 GPS；繼續後暫停期間的位移不計入距離', () => {
    vi.useFakeTimers()
    const gps = fakeGeolocation()
    const { result } = renderHook(() => useRunTracker())

    act(() => result.current.start())
    gps.send(25, 121.5)
    act(() => { vi.advanceTimersByTime(2000) })
    act(() => result.current.pause())
    act(() => { vi.advanceTimersByTime(5000) })
    expect(result.current.runState).toBe('paused')
    expect(result.current.elapsed).toBe(2)
    expect(gps.geolocation.clearWatch).toHaveBeenCalled()

    act(() => result.current.resume())
    gps.send(25.009, 121.5) // 繼續後的第一個點重新當起點
    gps.send(25.018, 121.5)
    expect(result.current.distance).toBeCloseTo(1.0008, 4)
    expect(result.current.routePoints).toHaveLength(3)
  })

  it('AC-10-2: 0 秒就完成 → 回傳 null、回到 idle 並顯示提示', () => {
    fakeGeolocation()
    const { result } = renderHook(() => useRunTracker())

    act(() => result.current.start())
    let finished: ReturnType<typeof result.current.finish> = { elapsed: -1, distance: -1, routePoints: [] }
    act(() => { finished = result.current.finish() })

    expect(finished).toBeNull()
    expect(result.current.runState).toBe('idle')
    expect(result.current.runNotice).toBe('跑步時間太短，未儲存紀錄。')
  })

  it('完成時回傳這一趟的結果，並把狀態歸零', () => {
    vi.useFakeTimers()
    const gps = fakeGeolocation()
    const { result } = renderHook(() => useRunTracker())

    act(() => result.current.start())
    gps.send(25, 121.5)
    gps.send(25.009, 121.5)
    act(() => { vi.advanceTimersByTime(300_000) })
    let finished: ReturnType<typeof result.current.finish> = null
    act(() => { finished = result.current.finish() })

    expect(finished).toEqual({ elapsed: 300, distance: expect.closeTo(1.0008, 4), routePoints: [{ lat: 25, lng: 121.5 }, { lat: 25.009, lng: 121.5 }] })
    expect(result.current).toMatchObject({ runState: 'idle', elapsed: 0, distance: 0, routePoints: [] })
  })

  it('瀏覽器不支援定位時仍可計時，並提示', () => {
    vi.stubGlobal('navigator', { ...navigator, geolocation: undefined })
    const { result } = renderHook(() => useRunTracker())

    act(() => result.current.start())
    expect(result.current.gpsMessage).toBe('此瀏覽器不支援 GPS 定位，仍可使用計時功能。')
  })
})
