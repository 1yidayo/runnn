import type { BackupEntry } from './backup'
import type { AppData } from './data'

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export const firebaseEnabled = Object.values(config).every(Boolean)

let servicesPromise: Promise<{
  auth: import('firebase/auth').Auth
  db: import('firebase/firestore/lite').Firestore
}> | null = null

function getFirebaseServices() {
  if (!servicesPromise) {
    servicesPromise = Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
      import('firebase/firestore/lite'),
    ]).then(([appSdk, authSdk, firestoreSdk]) => {
      const app = appSdk.getApps().length ? appSdk.getApp() : appSdk.initializeApp(config)
      return { auth: authSdk.getAuth(app), db: firestoreSdk.getFirestore(app) }
    })
  }
  return servicesPromise
}

async function currentUser() {
  if (!firebaseEnabled) throw new Error('Firebase 尚未完成設定')
  const { auth, db } = await getFirebaseServices()
  const { signInAnonymously } = await import('firebase/auth')
  const credential = auth.currentUser ? null : await signInAnonymously(auth)
  const user = credential?.user ?? auth.currentUser
  if (!user) throw new Error('Firebase 使用者驗證失敗')
  return { db, uid: user.uid }
}

async function userDataDocument() {
  const { db, uid } = await currentUser()
  const { doc } = await import('firebase/firestore/lite')
  return doc(db, 'users', uid, 'appData', 'main')
}

/**
 * 把異常紀錄的原始內容備份到 users/{uid}/backups/{backupId}（AC-10-14）。
 * 原始內容可能含 Firestore 不支援的值（例如巢狀陣列、undefined），因此以 JSON 字串保存。
 * 規則只允許新增、不允許修改或刪除（AC-10-17）。
 */
export async function backupCloudData(entry: BackupEntry) {
  const { db, uid } = await currentUser()
  const { doc, setDoc } = await import('firebase/firestore/lite')
  await setDoc(doc(db, 'users', uid, 'backups', entry.id), {
    createdAt: entry.createdAt,
    source: entry.source,
    payload: JSON.stringify(entry.issues),
  })
}

export async function loadCloudData(): Promise<Partial<AppData> | null> {
  const { getDoc } = await import('firebase/firestore/lite')
  const snapshot = await getDoc(await userDataDocument())
  return snapshot.exists() ? snapshot.data() as Partial<AppData> : null
}

export async function saveCloudData(data: AppData) {
  const { setDoc } = await import('firebase/firestore/lite')
  await setDoc(await userDataDocument(), data)
}
