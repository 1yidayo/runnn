# Runnn

Runnn is a responsive running companion built with React, TypeScript, Vite, and Firebase. The first version covers personalized training plans, GPS run tracking, run history and journals, activity statistics and achievements, friend activity, challenges, and profile management.

## Run locally

```sh
npm install
npm run dev
```

Without Firebase settings, the app runs in local mode and saves data in the browser's `localStorage`. GPS recording requires location permission and a secure context; `localhost` is supported for local development.

## Connect Firebase

1. Create a Firebase project and register a web app.
2. In Firebase Authentication, enable the **Anonymous** sign-in provider.
3. Create a Cloud Firestore database.
4. Copy `.env.example` to `.env.local` and fill in the web app's API key, auth domain, project ID, and app ID.
5. Deploy the Firestore rules and hosting config:

   ```sh
   firebase login
   firebase use YOUR_FIREBASE_PROJECT_ID
   firebase deploy --only firestore:rules
   ```

6. Build and deploy the web app when ready:

   ```sh
   npm run build
   firebase deploy --only hosting
   ```

Firebase mode signs visitors in anonymously and stores each browser user's app data in a document only that authenticated user can read or write. The initial friend feed and training recommendations are sample/demo behavior; they do not yet use a shared social backend or an external AI service.

## Available commands

- `npm run dev` — start the local development server
- `npm run build` — type-check and create the production build
- `npm run lint` — run Oxlint
- `npm run preview` — preview the production build locally
- `npm test` — run unit/component tests once
- `npm run test:watch` — run unit/component tests in watch mode
- `npm run test:e2e` — run browser-based end-to-end tests
- `npm run test:e2e:ui` — open the Playwright test UI
- `powershell -ExecutionPolicy Bypass -File .\scripts\check.ps1` — run the complete lint, unit, build, emulator, and E2E checklist
- `.github/skills/runnn-final-check/SKILL.md` — Copilot final-check workflow

### Testing

Unit and component tests use Vitest, jsdom, and Testing Library. E2E tests use Playwright and run the Vite development server automatically in local mode, so they do not connect to or modify the configured Firebase project.

Install the Playwright browser once before running E2E tests:

```sh
npx playwright install chromium
```
