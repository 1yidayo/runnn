---
name: runnn-final-check
description: 使用 Runnn 專案的完整期末檢核流程，包含 AC 對齊、單元／E2E／Emulator 測試、CI 與重構驗證。
---

# Runnn 期末檢核

執行前先確認工作目錄是 `C:\xampp\htdocs\runnn`。

1. 檢查 `docs/acceptance-criteria.md` 是否為每條需求提供 Given-When-Then AC。
2. 執行 `.\scripts\check.ps1`，不得跳過失敗項目。
3. 確認單元／元件測試檔位於 `src/**/*.test.tsx`、`src/**/*.test.ts`，E2E 檔位於 `e2e/**/*.spec.ts`。
4. 確認 Emulator 測試會驗證真實 Auth／Firestore 資料流，而不是 mock Firebase。
5. 確認 `.github/workflows\ci.yml` 的 lint、build、unit、rules、E2E jobs 都已啟用。
6. 重構前後都執行完整檢核；只在功能驗證全綠時准許合併。
