# Tax0088 UI

A reusable React front end to start new multi-tenant business apps from. It has the app shell, mock and Microsoft
Entra sign-in, roles and permissions, Light/Dark/System theme, an API layer that runs against a mock API or the
real backend, Settings (users and roles, audit log, AI), an optional AI assistant, and one example module,
**Notes**, to copy when you add your own.

The matching backend is `../tax0088API` (Spring Boot, MongoDB).

## Run it

Needs Node 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5174. Mock mode is the default: no backend needed, data lives in the browser. Sign in with
any password; pick **Demo as** on the sign-in page to try each role (`owner@`, `admin@`, `manager@`,
`viewer@tax0088.test`).

Checks:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run check:assistant
npx playwright test
```

`npm test` runs the Vitest unit tests (`src/**/*.test.ts`). `npx playwright test` starts its own dev servers
(the dev port plus 10 and plus 11, whatever `.env.local` says) and runs `e2e/` in mock mode, including a phone-sized run of the
Notes test and a build with every flag off. `E2E_LIVE=1 npx playwright test --project=live` is reserved for tests
against a running backend (add `e2e/live.spec.ts`).

## Architecture

```
src/
  api/            types.ts (DTO contract), endpoints.ts (one function per endpoint), hooks.ts (TanStack Query),
                  http.ts (fetch, errors, mock routing), liveRoutes.ts (routes the backend has), adapters/
  mocks/          mock API (handlers.ts), seed data, permission matrix copy, browser-side store
  auth/           AuthAdapter interface, mock and Entra adapters, route guards, permissions (useCan, Can, Guard, 403)
  config/         env.ts (VITE_* settings), brand.ts (name, color, logo), availability.ts (demo-only controls)
  ai/             AI on/off per feature (useAiActive, AiOnly, AiGate), AI error and outage messages
  assistant/      AI chat: intent registry, local matcher, provider (main bundle) and panel (lazy)
  theme/          Ant Design tokens, Light/Dark/System provider, preference sync with the API
  layouts/        app shell (menu, header, mobile drawer) and sign-in layout
  components/     logo, page header, stat card, AI badge and panel, API status banner, theme switcher
  forms/          Paper (printable sheet) and PdfView (pdfjs-dist viewer) for modules that show documents
  pages/          one folder per feature, each page lazy-loaded
scripts/check-assistant-contract.mjs   checks src/assistant/intents.ts against the backend intents.yml
scripts/rename.sh                      starts a new project from this one
```

## Configuration

All settings are `VITE_*` variables (build time). `.env.example` documents each one; copy it to `.env.local`.

- `VITE_USE_MOCKS` (default `true`): mock API in the browser, or `false` for the real backend.
- `VITE_MOCK_FALLBACK` (default `true`): in live mode, routes the backend does not have yet are answered by the
  mock API and marked "Demo data". `false` makes them fail with 501.
- `VITE_API_BASE_URL` (default `/api`): in dev, Vite forwards `/api` to http://localhost:8081
  (`API_PROXY_TARGET` overrides it).
- `VITE_AUTH_PROVIDER` (default `mock`): `mock` or `entra`, see Auth.
- `VITE_ENTRA_CLIENT_ID`, `VITE_ENTRA_AUTHORITY`, `VITE_ENTRA_API_SCOPE`: only for Entra.
- `VITE_APP_NAME` (default `Tax0088`), `VITE_BRAND_COLOR` (default `#0d9488`), `VITE_LOGO_URL` (optional):
  branding. The name is used in the header, the sign-in page, the browser tab and the assistant ("<name> AI").
  The color drives the antd primary color and the app's accents (a lighter shade is derived for dark mode).
  Without a logo URL the header shows a letter mark.
- `VITE_AI_ENABLED` (default `true`): `false` removes every AI feature, see AI.
- `VITE_DEMO_FEATURES` (default `true`): demo-only controls (profile edit, demo reset). Set `false` for production.
- `VITE_DASHBOARD_REFRESH_MS` (default `60000`): background refresh of the dashboard.

## Auth

- `mock`: local sign-in with any password. The signed-in email is sent to the backend as `X-User-Email`.
  **The backend trusts that header in its dev mode, so mock sign-in and a dev-mode backend are for your own machine
  only. Switch both to Entra before any deployment.**
- `entra`: Microsoft Entra External ID with the self-service sign-up user flow (`src/auth/adapters/entraAuth.ts`,
  downloaded only in Entra mode). The header is never sent with Entra sign-in.

To switch to Entra:

1. In the Entra admin center create an external tenant and a "Sign up and sign in" user flow (email with password).
2. Register this SPA (platform: single-page application) with redirect URIs `http://localhost:5174` and your
   hosting URL.
3. Register the API, expose a scope (for example `access_as_user`) and grant it to the SPA.
4. Associate the SPA with the user flow, then set `VITE_AUTH_PROVIDER=entra` and the three `VITE_ENTRA_*`
   values in `.env.local`.
5. Finish the backend's `EntraAuthProvider` (see the API README).

Sign-up has two parts on purpose: identity (Entra) and workspace onboarding (our `/onboarding` screen,
`POST /api/onboarding`). Workspaces and roles live in the backend database, so one Entra tenant serves every customer.

## Permissions

`GET /me` returns the user's permissions (the backend matrix in `RolePermissions.java`; mock mode computes them
from the copy in `src/mocks/permissions.ts`, and a unit test checks the copy against the Java file). Every route
needs its permissions (`src/auth/routePermissions.ts`), so a typed URL shows "You don't have access to this page.
Ask an Owner or Admin." Menu items the user cannot open are hidden; action buttons are disabled with a tooltip
naming the role they need (`Guard`). The backend enforces all of it; the UI only avoids offering what would fail.

## AI

AI is optional at three levels:

- **Build:** `VITE_AI_ENABLED=false` removes every AI feature and the UI never calls an AI route.
- **Server:** when the backend runs with AI off, `GET /api/ai/status` says so and the UI hides AI.
- **Workspace:** AI stays hidden until an Owner or Admin adds an OpenAI key in **Settings > AI** and turns it on.
  Each feature (note summaries, assistant) can be switched off there.

The key goes to the backend once (`PUT /api/settings/ai/key`), is encrypted there and never comes back: the browser
only sees `sk-...` plus the last 4 characters. It is not kept in React Query, storage, the URL or logs (an e2e test
checks this). While AI is active but failing (daily limit, provider down, offline), AI controls stay visible but
disabled with the reason, and the chat falls back to a local matcher over the intent catalog.

The assistant navigates and explains; it never changes data. After changing the backend's `assistant/intents.yml`
or `src/assistant/intents.ts`, run `npm run check:assistant`: it checks ids, permissions, `data-assist` targets and
routes, and regenerates `src/assistant/catalog.generated.json` (committed, used by mock mode).

## How to add a module (copy Notes)

Say you want **Clients**, after adding it to the backend (see the API README).

1. **Types and API.** Add `Client` and `ClientInput` to `src/api/types.ts`, the backend DTO to
   `src/api/adapters/backend.ts` with a mapper like `adapters/notes.ts`, and `clientsApi` to `src/api/endpoints.ts`.
   Add query keys and hooks (`useClients`, `useClient`, `useClientMutations`) to `src/api/hooks.ts`.
2. **Live routes.** List the new backend routes in `src/api/liveRoutes.ts`; anything not listed is answered by the
   mock API.
3. **Mock API.** Add demo records to `src/mocks/seed.ts` and handlers to `src/mocks/handlers.ts` that follow the
   backend rules (permission checks, validation, paging, audit), like the notes handlers.
4. **Permissions.** Add the new permissions to `Permission` in `types.ts` and to `src/mocks/permissions.ts`
   (with the verb used in "Your role can't ..."). Add the routes to `src/auth/routePermissions.ts`.
5. **Pages.** Copy `src/pages/notes/` (list with search and paging in the URL, detail, form) and add the routes
   to `src/router.tsx` and the menu item to `src/layouts/nav.tsx`. Wrap edit and delete buttons in
   `<Guard p="CLIENTS_EDIT">`.
6. **AI (optional).** Wrap AI parts in `<AiOnly feature="...">` and AI buttons in `<AiGate feature="...">`.
7. **Assistant (optional).** Add the intents to `src/assistant/intents.ts` (path and context), mark targets with
   `data-assist="..."`, then run `npm run check:assistant`.
8. **Tests.** Unit tests next to the code (`*.test.ts`, see `src/mocks/notes.test.ts`) and an e2e spec in `e2e/`
   (see `e2e/notes.spec.ts`).

## Start a new project from the seed

`scripts/rename.sh` copies this repo to a new folder and renames everything: names, brand, storage keys, ports,
the backend path used by the contract check, and demo emails. It never changes this repo. Run it from this
folder with the same values you give the API's copy:

```bash
scripts/rename.sh --name acme --display Acme --package-segment acme --db acme_db --api-port 8082 --ui-port 5176 --dest ../../acme/acmeUI
```

Then `cd ../../acme/acmeUI && npm install`, and `git init`. Keep the UI folder next to the API folder
(`../acmeAPI`) so `npm run check:assistant` and the permission unit test find the backend.

## Hosting

The build is a static site. `public/staticwebapp.config.json` has the SPA fallback for Azure Static Web Apps
(free plan). `.env.production` keeps mock data on for a demo build; set `VITE_USE_MOCKS=false` when the backend is
live, and use Entra sign-in.
