# Runnn 期末檢核證據

## 開發環境

- React 19、TypeScript、Vite 8
- Firebase 13、Firestore、Anonymous Authentication
- Vitest、Testing Library、jsdom
- Playwright Chromium
- Firebase Emulator Suite（Auth、Firestore）
- GitHub Actions

## 指令檔與 Skill

- 指令檔：`scripts/check.ps1`
- 用途：依序執行 lint、單元／元件測試、建置、Firestore Emulator 測試與 E2E。
- Skill：`.github/skills/runnn-final-check/SKILL.md`
- 用途：統一 AC 對齊、測試執行、CI 與重構驗證流程。

## 測試範圍

- 單元／元件測試檔：5 個（`src/*.test.ts`、`src/*.test.tsx`）
- E2E 測試檔：2 個（`e2e/*.spec.ts`）
- Emulator 測試檔：2 個（`tests/*.test.ts`）

各測試名稱均以 `AC-` 編號起頭或與 `docs/acceptance-criteria.md` 直接對應。正常路徑、異常路徑、邊界值與例外情況均納入驗證。

## PR Review — 四關

1. **需求與 AC**：17 個 User Story 的正式需求已整理；AC 使用 Given-When-Then 格式，並區分正常、異常與邊界路徑。
2. **測試對齊**：測試案例對應具名 AC；單元測試包含邊界與例外；E2E／Emulator 驗證本機與雲端真實資料流。
3. **測試真實性**：`.github/workflows/ci.yml` 執行 lint、build、unit、Firestore Emulator 和 E2E；未使用手動 Skip。
4. **合併裁決**：所有檢核通過後 Approve，准許整合至 `main`。

## Code Refactoring

重構前保留既有測試與核心操作驗證；重構後重新執行 lint、build、unit、rules 與 E2E，並以 GitHub Actions 作為最終證據。

主要重構／修正證據：

- 路線資料由巢狀陣列改為 `{ lat, lng }`，並保留舊格式備份與修復流程。
- 資料讀取加入正式的備份報告與不可回改的備份規則。
- 修正假時鐘與 flaky E2E，凍結時計後才明確推進時間。
- 補齊單元、Emulator、E2E 與 CI。
