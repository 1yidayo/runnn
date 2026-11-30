import { useEffect, useRef, useState } from 'react'
import { formatPace, type AppData, type RoutePoint, type RunRecord } from './data'

export type RunState = 'idle' | 'running' | 'paused'

const haversine = (a: RoutePoint, b: RoutePoint) => {
  const radians = (value: number) => value * Math.PI / 180
  const dLat = radians(b.lat - a.lat)
  const dLon = radians(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

export function useRunTracker(data: AppData, saveData: (next: AppData) => void) {
  const [elapsed, setElapsed] = useState(0)
  const [distance, setDistance] = useState(0)
  const [routePoints, setRoutePoints] = useState<RoutePoint[]>([])
  const [runState, setRunState] = useState<RunState>('idle')
  const [gpsMessage, setGpsMessage] = useState('')
  const [runNotice, setRunNotice] = useState('')
  const timer = useRef<number | null>(null)
  const gpsWatch = useRef<number | null>(null)
  const previousPosition = useRef<RoutePoint | null>(null)

  const stopTracking = () => {
    if (timer.current !== null) window.clearInterval(timer.current)
    if (gpsWatch.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(gpsWatch.current)
    timer.current = null
    gpsWatch.current = null
  }

  useEffect(() => {
    if (runState !== 'running') return
    timer.current = window.setInterval(() => setElapsed((value) => value + 1), 1000)
    if (navigator.geolocation) {
      gpsWatch.current = navigator.geolocation.watchPosition((position) => {
        const point: RoutePoint = { lat: position.coords.latitude, lng: position.coords.longitude }
        const previous = previousPosition.current
        if (previous) setDistance((value) => value + haversine(previous, point))
        previousPosition.current = point
        setRoutePoints((points) => [...points, point])
        setGpsMessage('')
      }, (error) => {
        setGpsMessage(error.code === error.PERMISSION_DENIED
          ? '未開放定位權限，仍可使用計時功能。'
          : '目前無法取得定位，請確認裝置定位服務。')
      }, { enableHighAccuracy: true, maximumAge: 3000 })
    }
    return stopTracking
  }, [runState])

  useEffect(() => () => stopTracking(), [])

  const startRun = () => {
    setElapsed(0)
    setDistance(0)
    setRoutePoints([])
    previousPosition.current = null
    setGpsMessage(navigator.geolocation ? '' : '此瀏覽器不支援 GPS 定位，仍可使用計時功能。')
    setRunNotice('')
    setRunState('running')
  }

  const pauseRun = () => {
    stopTracking()
    setRunState('paused')
  }

  const resumeRun = () => {
    previousPosition.current = null
    setRunState('running')
  }

  const finishRun = (): RunRecord | null => {
    stopTracking()
    if (elapsed <= 0) {
      setRunState('idle')
      setDistance(0)
      setRoutePoints([])
      setGpsMessage('')
      setRunNotice('跑步時間太短，未儲存紀錄。')
      return null
    }
    const record: RunRecord = {
      id: crypto.randomUUID(),
      date: new Date().toISOString(),
      distance: Number(distance.toFixed(2)),
      duration: elapsed,
      pace: formatPace(distance, elapsed),
      route: routePoints,
      mood: '',
      note: '',
      visibility: 'friends',
    }
    saveData({
      ...data,
      runs: [record, ...data.runs],
      challenges: data.challenges.map((challenge) => challenge.joined
        ? { ...challenge, progress: Number((challenge.progress + record.distance).toFixed(1)) }
        : challenge),
    })
    setRunState('idle')
    setElapsed(0)
    setDistance(0)
    setRoutePoints([])
    return record
  }

  return {
    elapsed,
    distance,
    routePoints,
    runState,
    gpsMessage,
    runNotice,
    startRun,
    pauseRun,
    resumeRun,
    finishRun,
  }
}
