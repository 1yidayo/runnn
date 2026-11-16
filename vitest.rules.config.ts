import { defineConfig } from 'vitest/config'

// Firestore 安全規則測試：在 Node 環境對 Firestore Emulator 執行（npm run test:rules）。
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.rules.test.ts'],
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
})
