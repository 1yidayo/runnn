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

async function userDataDocument() {
  if (!firebaseEnabled) throw new Error('Firebase 尚未完成設定')
  const { auth, db } = await getFirebaseServices()
  const { signInAnonymously } = await import('firebase/auth')
  const { doc } = await import('firebase/firestore/lite')
  const credential = auth.currentUser ? null : await signInAnonymously(auth)
  const user = credential?.user ?? auth.currentUser
  if (!user) throw new Error('Firebase 使用者驗證失敗')
  return doc(db, 'users', user.uid, 'appData', 'main')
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
