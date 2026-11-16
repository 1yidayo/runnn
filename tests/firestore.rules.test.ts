import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

// AC-10-11：雲端資料只有本人可以讀寫；他人與未登入者一律被拒絕。
// 透過 Firestore Emulator 對真正的 firestore.rules 做讀寫驗證（npm run test:rules）。

let env: RulesTestEnvironment
const userDoc = (uid: string) => `users/${uid}/appData/main`
const backupDoc = (uid: string, id: string) => `users/${uid}/backups/${id}`
const backup = { createdAt: '2026-11-16T00:00:00.000Z', source: 'cloud', payload: '[]' }

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-runnn',
    firestore: { rules: readFileSync(resolve(import.meta.dirname, '../firestore.rules'), 'utf8') },
  })
})

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), userDoc('bob')), { profile: { name: 'Bob' } })
    await setDoc(doc(context.firestore(), backupDoc('alice', 'existing')), backup)
    await setDoc(doc(context.firestore(), backupDoc('bob', 'existing')), backup)
  })
})

afterAll(async () => {
  await env.cleanup()
})

describe('AC-10-11 Firestore 規則：只有本人可以讀寫自己的資料', () => {
  it('使用者可以寫入並讀回自己的文件', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(setDoc(doc(alice, userDoc('alice')), { profile: { name: 'Alice' } }))
    const snapshot = await assertSucceeds(getDoc(doc(alice, userDoc('alice'))))
    expect(snapshot.data()).toEqual({ profile: { name: 'Alice' } })
  })

  it('使用者不能讀取別人的文件（permission-denied）', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const error = await assertFails(getDoc(doc(alice, userDoc('bob'))))
    expect(error.code).toBe('permission-denied')
  })

  it('使用者不能寫入別人的文件，且別人的資料不被改動', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const error = await assertFails(setDoc(doc(alice, userDoc('bob')), { profile: { name: 'hacked' } }))
    expect(error.code).toBe('permission-denied')

    await env.withSecurityRulesDisabled(async (context) => {
      const snapshot = await getDoc(doc(context.firestore(), userDoc('bob')))
      expect(snapshot.data()).toEqual({ profile: { name: 'Bob' } })
    })
  })

  it('未登入者不能讀取任何文件', async () => {
    const guest = env.unauthenticatedContext().firestore()
    const error = await assertFails(getDoc(doc(guest, userDoc('bob'))))
    expect(error.code).toBe('permission-denied')
  })

  it('未登入者不能寫入任何文件', async () => {
    const guest = env.unauthenticatedContext().firestore()
    const error = await assertFails(setDoc(doc(guest, userDoc('bob')), { profile: { name: 'hacked' } }))
    expect(error.code).toBe('permission-denied')
  })

  it('規則以外的路徑一律拒絕（例如 users/{uid} 本身）', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const error = await assertFails(setDoc(doc(alice, 'users/alice'), { anything: true }))
    expect(error.code).toBe('permission-denied')
  })
})

describe('AC-10-17 Firestore 規則：備份只有本人能新增與讀取，任何人都不能修改或刪除', () => {
  it('本人可以新增自己的備份並讀回', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    await assertSucceeds(setDoc(doc(alice, backupDoc('alice', 'new-backup')), backup))
    const snapshot = await assertSucceeds(getDoc(doc(alice, backupDoc('alice', 'new-backup'))))
    expect(snapshot.data()).toEqual(backup)
  })

  it('本人不能修改已存在的備份', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const error = await assertFails(updateDoc(doc(alice, backupDoc('alice', 'existing')), { payload: 'tampered' }))
    expect(error.code).toBe('permission-denied')
  })

  it('本人不能以 setDoc 覆寫已存在的備份', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const error = await assertFails(setDoc(doc(alice, backupDoc('alice', 'existing')), { ...backup, payload: 'tampered' }))
    expect(error.code).toBe('permission-denied')
  })

  it('本人不能刪除備份', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    const error = await assertFails(deleteDoc(doc(alice, backupDoc('alice', 'existing'))))
    expect(error.code).toBe('permission-denied')
  })

  it('他人不能讀取或新增別人的備份', async () => {
    const alice = env.authenticatedContext('alice').firestore()
    expect((await assertFails(getDoc(doc(alice, backupDoc('bob', 'existing'))))).code).toBe('permission-denied')
    expect((await assertFails(setDoc(doc(alice, backupDoc('bob', 'planted')), backup))).code).toBe('permission-denied')
  })

  it('未登入者不能讀取或新增任何備份', async () => {
    const guest = env.unauthenticatedContext().firestore()
    expect((await assertFails(getDoc(doc(guest, backupDoc('bob', 'existing'))))).code).toBe('permission-denied')
    expect((await assertFails(setDoc(doc(guest, backupDoc('bob', 'planted')), backup))).code).toBe('permission-denied')
  })
})
