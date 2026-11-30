import { useEffect, useRef, useState } from 'react'
import { appendLocalBackup, type BackupEntry } from './backup'
import { createInitialData, normalizeAppData, normalizeAppDataWithReport, type AppData, type RunIssue } from './data'
import { backupCloudData, firebaseEnabled, loadCloudData, saveCloudData } from './firebase'

/** 讀取本機資料並回報需要修復／排除的紀錄；資料損毀時整份原文列為「已排除」，交給備份保存（AC-10-5、AC-10-13）。 */
function loadLocalData(): { data: AppData; issues: RunIssue[] } {
  const saved = localStorage.getItem('runnn-data')
  if (saved === null) return { data: createInitialData(), issues: [] }
  try {
    return normalizeAppDataWithReport(JSON.parse(saved) as Partial<AppData>)
  } catch (error) {
    console.warn('本機資料讀取失敗，已改用預設資料（原文已保存到備份區）', error)
    return { data: createInitialData(), issues: [{ status: 'rejected', original: saved, problems: ['本機資料不是合法 JSON，無法修復'] }] }
  }
}

/**
 * App 資料的載入、保存與雲端同步（從 App 原樣搬出，行為不變）。
 * 注意：下面三個 useEffect 的宣告順序就是執行順序，「先備份、再覆寫」（AC-10-13～AC-10-15）依賴這個順序，請勿調換。
 */
export function usePersistedAppData() {
  const [initialLoad] = useState(loadLocalData)
  const [data, setData] = useState<AppData>(initialLoad.data)
  const latestData = useRef(data)
  const [syncMessage, setSyncMessage] = useState('')
  const [cloudReady, setCloudReady] = useState(!firebaseEnabled)

  // AC-10-13：必須宣告在「寫回 runnn-data」的 effect 之前 —— React 依宣告順序執行 effect，
  // 確保原始內容先進備份區，修正後的資料才覆寫本機資料。
  useEffect(() => {
    appendLocalBackup('local', initialLoad.issues)
  }, [initialLoad])

  useEffect(() => {
    latestData.current = data
    localStorage.setItem('runnn-data', JSON.stringify(data))
  }, [data])

  useEffect(() => {
    if (!firebaseEnabled) return
    let active = true
    loadCloudData().then(async (cloudData) => {
      if (!active) return
      if (!cloudData) {
        setCloudReady(true)
        setSyncMessage('已連線 Firebase')
        return
      }
      const { issues } = normalizeAppDataWithReport(cloudData)
      const merged = () => normalizeAppData({ ...latestData.current, ...cloudData })
      if (issues.length === 0) {
        setData(merged())
        setCloudReady(true)
        setSyncMessage('已連線 Firebase')
        return
      }
      // AC-10-14：雲端資料有異常 → 先備份（本機＋雲端 backups collection），成功後才把修正後的資料寫回雲端。
      const entry: BackupEntry = appendLocalBackup('cloud', issues)
        ?? { id: crypto.randomUUID(), createdAt: new Date().toISOString(), source: 'cloud', issues }
      try {
        await backupCloudData(entry)
      } catch (error) {
        // AC-10-15：沒有雲端備份就不覆寫雲端原始資料；本機照常使用。
        console.error('Firebase 備份失敗', error)
        if (active) {
          setData(merged())
          setSyncMessage('雲端備份失敗，已暫停雲端同步')
        }
        return
      }
      if (!active) return
      const repaired = merged()
      setData(repaired)
      setCloudReady(true)
      setSyncMessage('已連線 Firebase')
      await saveCloudData(repaired).then(() => { if (active) setSyncMessage('已同步 Firebase') }).catch((error: unknown) => {
        console.error('Firebase 儲存失敗', error)
        if (active) setSyncMessage('Firebase 同步失敗，資料仍保存在本機')
      })
    }).catch((error: unknown) => {
      console.error('Firebase 載入失敗', error)
      if (active) {
        setCloudReady(true)
        setSyncMessage('Firebase 連線失敗，目前使用本機資料')
      }
    })
    return () => { active = false }
  }, [])

  const saveData = (next: AppData) => {
    setData(next)
    if (firebaseEnabled && cloudReady) {
      saveCloudData(next).then(() => setSyncMessage('已同步 Firebase')).catch((error: unknown) => {
        console.error('Firebase 儲存失敗', error)
        setSyncMessage('Firebase 同步失敗，資料仍保存在本機')
      })
    }
  }

  return { data, saveData, syncMessage, setSyncMessage }
}
