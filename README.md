# Tax0088 UI

The Tax0088 Phase 1 web app for accounting, law and other professional firms: a staff app (clients, engagements
and workflow, tasks, documents with an in-browser viewer, secure messages, document requests, e-signatures,
onboarding, dashboards, settings) and a mobile-first client portal. Built on the Seed0088 starter: app shell, dev
sign-in, roles and permissions, Light/Dark/System theme, and an API layer that runs against a mock API in the
browser or the real backend. The AI module from the seed is switched off for Phase 1.

The matching backend is `../tax0088API` (Spring Boot, MongoDB).

## Run it

Needs Node 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5174. Mock mode is the default: no backend needed, data lives in the browser. Sign in with
any password; pick **Demo as** on the sign-in page to try each role (`owner@demo.local`, `admin@demo.local`,
`supervisor@demo.local`, `caseworker@demo.local`, `associate@demo.local`, `intern@demo.local`, the client
`client@demo.local`, and `platform@demo.local` for the platform administrator).

Checks:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run check:assistant
npm run audit:prod
npx playwright test
```

`npm test` runs the Vitest unit tests (`src/**/*.test.ts`). `npx playwright test` starts its own dev servers
(the dev port plus 10 and plus 11, whatever `.env.local` says) and runs `e2e/` in mock mode on production preview builds, including a 375 px
portal run and a build with every flag off. `E2E_LIVE=1 npx playwright test --project=live` is reserved for tests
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

## Phase 1 screens

Every staff route checks its permissions in `src/auth/routePermissions.ts` (the menu hides what a role cannot open;
the API enforces the same rules). Client portal routes need a CLIENT account and show only that client's linked
profiles, never internal items.

Staff app:

- `/dashboard`: firm dashboard (KPI tiles, workload, lists) with DASHBOARD_ADMIN; everyone else sees their own work.
- `/clients`, `/clients/:id`: CLIENTS_VIEW (only assigned clients unless CLIENTS_VIEW_ALL). Create and edit need
  CLIENTS_EDIT; revealing a full SSN or EIN needs CLIENTS_REVEAL_TIN and is audited.
- `/engagements`, `/engagements/:id`: ENGAGEMENTS_VIEW. List and board by stage; creating needs ENGAGEMENTS_EDIT.
  Workflow buttons appear only when the step is allowed now and the role has its permission (TASKS_EDIT,
  TASKS_REVIEW for approve and reject, TASKS_ASSIGN for reassign, REQUESTS_MANAGE for document requests,
  WORKFLOW_OVERRIDE for override).
- `/tasks`: TASKS_VIEW. My open tasks by due date, status changes (TASKS_EDIT), subtasks, checklists, transfer.
  "Everyone" needs TASKS_ASSIGN.
- `/documents`, `/documents/:id`: DOCS_VIEW. Internal files need DOCS_VIEW_INTERNAL; upload, edit, download,
  print and delete each have their own permission. The viewer previews PDF, images, Word, Excel, CSV and text.
- `/messages`, `/messages/:id`: MESSAGES_CLIENT, MESSAGES_INTERNAL or MESSAGES_ADMIN_ACCESS.
- `/requests`, `/requests/:id`: CLIENTS_VIEW to see; REQUESTS_MANAGE to create, review, remind and cancel.
- `/signatures`, `/signatures/new`, `/signatures/:id`: SIGNATURES_MANAGE.
- `/onboarding`: ONBOARDING_MANAGE.
- `/employees`, `/employees/:id`: USERS_MANAGE.
- `/notifications`, `/account`: any staff user.
- `/settings`: each tab has its own permission (firm, service types, document types and the Data tab:
  SETTINGS_MANAGE; roles: ROLES_MANAGE; folder templates: FOLDERS_MANAGE; workflows: WORKFLOW_TEMPLATES_MANAGE;
  message templates: MESSAGE_TEMPLATES_MANAGE; questionnaires: ONBOARDING_MANAGE; support access:
  SUPPORT_ACCESS_MANAGE; sign-ins and audit log: AUDIT_VIEW). Data export inside the Data tab needs DATA_EXPORT.

Client portal (`/portal/...`, CLIENT accounts): home, documents, requests, messages, signatures, profile and
onboarding. Public: `/onboard/:token` (invitation link, no sign-in).

### Mocks or the live API

- Mock mode (default, `VITE_USE_MOCKS=true`): `npm run dev`. The whole API runs in the browser with demo data in
  IndexedDB. Sign in as `owner@demo.local`, `admin@demo.local`, `supervisor@demo.local`, `caseworker@demo.local`,
  `associate@demo.local`, `intern@demo.local` or the client `client@demo.local` (any password).
- Live API: start `../tax0088API` on port 8081, then run with `VITE_USE_MOCKS=false npm run dev`. Vite forwards
  `/api` to http://localhost:8081. Routes listed in `src/api/liveRoutes.ts` go to the backend; with
  `VITE_MOCK_FALLBACK=false` nothing falls back to demo data.
- Dependency check of the shipped packages: `npm run audit:prod` (`npm audit --omit=dev`).

## How to add a module

Follow the engagements module (`src/features/engagements/`) as the example.

1. **Types and API.** Add the types to `src/api/types.ts` and an API object with query keys and hooks in the
   feature folder (see `features/engagements/api.ts`). Mutations use `useMut` so lists refresh.
2. **Live routes.** List the backend routes in `src/api/liveRoutes.ts`; anything not listed is answered by the mock
   API while `VITE_MOCK_FALLBACK` is not `false`.
3. **Mock API.** Add handlers in `src/mocks/handlers/` that follow the backend rules: permission checks, firm and
   client scoping (`scopedClient`, `accessibleClientIds`), validation, paging and audit.
4. **Permissions.** Add new permissions to `Permission` in `types.ts` and `src/mocks/permissions.ts`, and the routes
   to `src/auth/routePermissions.ts`.
5. **Pages.** Add the lazy page to `src/pages/lazyPages.ts`, the route to `src/router.tsx` and the menu item to
   `src/layouts/nav.tsx`.
6. **Tests.** Unit tests next to the code (`*.test.ts`) and an e2e spec in `e2e/`.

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
