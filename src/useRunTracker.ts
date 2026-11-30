import { useEffect, useRef, useState } from 'react'
import type { RoutePoint } from './data'

export type RunState = 'idle' | 'running' | 'paused'

/** 跑步結束時交給呼叫端保存的結果。 */
export type FinishedRun = { elapsed: number; distance: number; routePoints: RoutePoint[] }

/** 兩個 GPS 點之間的大圓距離（公里）。 */
export function haversine(a: RoutePoint, b: RoutePoint) {
  const radians = (value: number) => value * Math.PI / 180
  const dLat = radians(b.lat - a.lat)
  const dLon = radians(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

/**
 * 跑步追蹤：計時、GPS 路線與距離、開始／暫停／繼續／完成。
 * 只管「這一趟跑步進行中」的狀態；怎麼保存紀錄由呼叫端決定（finish 回傳結果，0 秒時回傳 null，AC-10-2）。
 */
export function useRunTracker() {
  const [elapsed, setElapsed] = useState(0)
  const [distance, setDistance] = useState(0)
  const [routePoints, setRoutePoints] = useState<RoutePoint[]>([])
  const [runState, setRunState] = useState<RunState>('idle')
  const [gpsMessage, setGpsMessage] = useState('')
  const [runNotice, setRunNotice] = useState('')
  const timer = useRef<number | null>(null)
  const gpsWatch = useRef<number | null>(null)
  const previousPosition = useRef<RoutePoint | null>(null)

  useEffect(() => {
    if (runState !== 'running') return
    timer.current = window.setInterval(() => setElapsed((value) => value + 1), 1000)
    if (navigator.geolocation) {
      gpsWatch.current = navigator.geolocation.watchPosition((position) => {
        // 路線點一律存成 { lat, lng }：Firestore 不接受巢狀陣列（AC-10-18）。
        const point: RoutePoint = { lat: position.coords.latitude, lng: position.coords.longitude }
        // 先算出這一步的距離再交給 updater；updater 是延遲執行的，
        // 若在 updater 內讀 previousPosition.current，會讀到已被下一行覆寫的 point，距離永遠是 0（AC-08-1）。
        const previous = previousPosition.current
        if (previous) {
          const step = haversine(previous, point)
          setDistance((value) => value + step)
        }
        previousPosition.current = point
        setRoutePoints((points) => [...points, point])
        setGpsMessage('')
      }, (error) => {
        setGpsMessage(error.code === error.PERMISSION_DENIED ? '未開放定位權限，仍可使用計時功能。' : '目前無法取得定位，請確認裝置定位服務。')
      }, { enableHighAccuracy: true, maximumAge: 3000 })
    }
    return stopTracking
  }, [runState])

  useEffect(() => () => stopTracking(), [])

  function stopTracking() {
    if (timer.current !== null) window.clearInterval(timer.current)
    if (gpsWatch.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(gpsWatch.current)
    timer.current = null
    gpsWatch.current = null
  }

  const reset = () => {
    setRunState('idle')
    setElapsed(0)
    setDistance(0)
    setRoutePoints([])
  }

  const start = () => {
    setElapsed(0)
    setDistance(0)
    setRoutePoints([])
    previousPosition.current = null
    setGpsMessage(navigator.geolocation ? '' : '此瀏覽器不支援 GPS 定位，仍可使用計時功能。')
    setRunNotice('')
    setRunState('running')
  }

  const pause = () => {
    stopTracking()
    setRunState('paused')
  }

  const resume = () => {
    // 暫停期間移動的距離不計入：繼續後的第一個點重新當起點。
    previousPosition.current = null
    setRunState('running')
  }

  /** 結束這一趟。0 秒視為誤觸（AC-10-2）：不回傳結果，並顯示提示。 */
  const finish = (): FinishedRun | null => {
    stopTracking()
    if (elapsed <= 0) {
      reset()
      setGpsMessage('')
      setRunNotice('跑步時間太短，未儲存紀錄。')
      return null
    }
    const result = { elapsed, distance, routePoints }
    reset()
    return result
  }

  return { runState, elapsed, distance, routePoints, gpsMessage, runNotice, start, pause, resume, finish }
}
