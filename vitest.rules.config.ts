import { defineConfig } from 'vitest/config'

// Firestore Emulator 測試（npm run test:rules）：安全規則（*.rules.test.ts）與真實雲端同步（*.emulator.test.ts），在 Node 環境執行。
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.rules.test.ts', 'tests/**/*.emulator.test.ts'],
    testTimeout: 20_000,
    hookTimeout: 60_000,
    // 規則測試與同步測試共用同一個 Emulator 專案，且各自會 clearFirestore()；平行執行會互相清掉對方剛寫入的資料。
    fileParallelism: false,
  },
})
