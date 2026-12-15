# CRM0088 UI

The CRM0088 Phase 1 web app for accounting, law and other professional firms: a staff app (clients, engagements
and workflow, tasks, documents with an in-browser viewer, secure messages, document requests, e-signatures,
onboarding, dashboards, settings) and a mobile-first client portal. Built on the Seed0088 starter: app shell, dev
sign-in, roles and permissions, Light/Dark/System theme, and an API layer that runs against a mock API in the
browser or the real backend. The AI module from the seed is switched off for Phase 1.

The matching backend is `../crm0088API` (Spring Boot, MongoDB).

## Renamed from tax0088 (Dec 2026)

The project was called tax0088. Package `crm0088-ui`, browser storage keys `crm0088.*`, the mock IndexedDB
`crm0088-mock`, the dev and e2e window hooks `__crm0088*`, and the antd CSS variable key `crm0088`. The API repo is
`../crm0088API`.

- Storage migrates once, on the first load after the upgrade (`src/config/migrateLegacyStorage.ts`, run before
  anything else reads storage): every `tax0088.*` key moves to `crm0088.*`, so users stay signed in and keep their
  theme, compact mode, date format and portal profile. An existing `crm0088.*` key is never overwritten.
- Mock data reseeds: the old mock database (`tax0088-mock`) and its edits are dropped, and fresh sample data is
  written to `crm0088-mock`.
- All storage names live in `src/config/storageKeys.ts`; use `key('name')` rather than spelling out the prefix.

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
npm run build:azure-demo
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
  theme/          Tidewater design system: tokens.ts (every raw value), antd theme, CSS variables, contrast guard,
                  global.css, Light/Dark/System provider, preference sync with the API
  layouts/        app shell (menu, header, mobile drawer) and sign-in layout
  components/ui/  building blocks: PageHeader, SectionTray, StatCard, StatusTag, EmptyState, UserAvatar,
                  AppLogo, FilterBar, DueDate
  components/     AI badge and panel, API status banner, theme switcher, loader
  dev/            /dev/style-guide (development server only)
  forms/          Paper (printable sheet) and PdfView (pdfjs-dist viewer) for modules that show documents
  pages/          one folder per feature, each page lazy-loaded
scripts/check-assistant-contract.mjs   checks src/assistant/intents.ts against the backend intents.yml
scripts/check-raw-colors.mjs           lint:colors, no raw colors outside src/theme/tokens.ts
scripts/capture-screens.mjs            screenshots for docs/design (npm run design:screens)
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
- `VITE_APP_NAME` (default `CRM0088`), `VITE_BRAND_COLOR` (default `#0b6875`), `VITE_LOGO_URL` (optional):
  branding. The name is used in the header, the sign-in page, the browser tab and the assistant ("<name> AI").
  The color drives links, focus, active states and the gradient, through the contrast guard (see Design system).
  Without a logo URL the app shows its CRM0088 mark (`BrandMark`) on the gradient tile; a firm without a logo
  gets its initials there.
- `VITE_AI_ENABLED` (default `true`): `false` removes every AI feature, see AI.
- `VITE_DEMO_FEATURES` (default `true`): demo-only controls (profile edit, demo reset). Set `false` for production.
- `VITE_DASHBOARD_REFRESH_MS` (default `60000`): background refresh of the dashboard.
- `VITE_CONTACT_EMAIL` (default empty): the "Contact us" address on `/signup`, the placeholder for self-service
  firm signup (Phase 2, `docs/roadmap/phase2.md`). Empty hides the button.

## Design system

Tidewater: a calm, paper-and-ink look for a practice that handles taxpayer data. Deep ink (`#0D2230`) for the
sidebar and primary buttons, one teal brand color, a signature gradient from the brand to ink, soft trays on a cool
canvas, a serif for headings and figures (Fraunces) with a clean sans for everything else (Plus Jakarta Sans,
Outfit for the wordmark). Light and dark are both full themes.

**Where values live.** `src/theme/tokens.ts` is the only file with raw colors, fonts, radii, shadows, spacing and
motion. From it:
- `antdTheme.ts` builds the antd `ThemeConfig` (seed, alias and component tokens, CSS variables with key `crm0088`);
- `cssVars.ts` writes the same values as `--app-*` custom properties on `<html>` (for `global.css` and the
  building blocks); `index.html` repeats the canvas and text colors in the no-flash script (a unit test keeps
  them equal);
- `statusTones.ts` maps every API status to one of seven tones (neutral, brand, info, success, warning, danger,
  review); a test reads `src/api/types.ts` so a new status cannot ship without a tone.

**Change the palette or fonts.** Edit `tokens.ts` (both `light` and `dark`), then run `npm test`: the contrast test
checks every declared pair (5:1 for text, 3:1 for input borders and focus). Fonts are self-hosted from npm
(`@fontsource-variable/*`, OFL-1.1) and imported once in `ThemeProvider.tsx`; nothing loads from a CDN.

**Firm brand color and the contrast guard.** The color comes from the firm's branding (Settings > Firm), else
`VITE_BRAND_COLOR`. `brandColors.ts` runs it through `ensureContrast` (`contrast.ts`, OKLCH lightness steps) per
mode: darker in light mode, lighter in dark mode, until text in that color reaches 5:1 on every surface, and the
gradient keeps white text at 5:1. The default brand is used exactly as designed. When a firm color changes, the
Firm tab preview shows "Adjusted for readability" with both values.

**Glass layer.** Surfaces are frosted glass over a calm color field (three slow, soft blobs behind the page,
`body::before`). `tokens.ts` `glassLevels` has three levels, each a translucent fill of the Tidewater neutrals with
backdrop blur (12, 20, 32 px) and saturate, a lighter top edge, a sheen and a layered shadow:
- glass-1 (subtle): page header band, filter bar, stat cards, cards;
- glass-2 (standard): the ink-tinted sidebar, floating buttons;
- glass-3 (elevated): sticky header once scrolled, the Cmd K search, modals, drawers, menus, popovers, toasts, the
  portal bottom bar.

Use `<Glass level={n}>` or `glassClass(n)` (`.glass .glass-n`); antd overlays get it from their tokens. No glass on
table bodies, form inputs, the document previewer or long text: those use the near-opaque `dense` surface (alpha
0.96), and nothing rendered per list row gets a `backdrop-filter`. The fill alphas come from the contrast test, which
composites each level over its worst backdrop (the field for level 1; the field plus the darkest and lightest
content for 2 and 3) and requires 5:1 for every text color. Account > Preferences > Reduce transparency (kept per
user in this browser, never sent to the server) or the system's prefers-reduced-transparency sets
`html[data-transparency='reduce']`: every glass surface turns solid and the field is hidden. Browsers without
backdrop-filter get solid fills; the field is still under prefers-reduced-motion.

**Building blocks** (`src/components/ui`):
- `PageHeader`: eyebrow (section), serif h1, description, actions, breadcrumbs. One per page.
- `SectionTray`: a soft tray that groups related cards (dashboard greeting, style guide sections).
- `StatCard`: a KPI with label, serif figure and sub line; `featured` (gradient) for the one figure that matters
  most on a screen, `to`/`onClick` to make it a link or button.
- `StatusTag`: a status pill with a dot; give `kind` and `status` (tone from `statusTones.ts`) or a `tone`.
  Never color a status any other way.
- `EmptyState`: illustration, title, next step; `onClear` when filters hide everything, `action` for the first item.
- `UserAvatar` / `AvatarStack`: initials on a tone fixed per user id.
- `AppLogo`: firm logo or gradient initials tile plus wordmark.
- `Glass`: a glass surface (level 1 to 3, `interactive` for hover and press, `tint` for ink glass).
- `SearchInput`: the one list search (an Input with a search icon, clear, 300 ms debounce, Escape clears). Never
  `Input.Search` or a separate search button.
- `FilterBar`: the toolbar above a list (role="search", glass-1): the search grows, filters stay on one row, the
  ones that do not fit go behind "More filters" with a count of the active ones; under 768 px they open in a
  drawer. The page's primary action goes in `PageHeader`, not here.
- `DueDate`: a date that turns danger with an icon and hidden "Overdue" text when late.

**Charts** (`src/components/charts`, lazy with the dashboard chunk). Hand-built SVG on `d3-scale`, `d3-shape`
and `d3-array` (no chart library): `ChartCard` (glass-1 card with title, Chart | Table switch, skeleton, empty and
error states), `Legend`, `ChartTooltip`, `LineArea`, `Columns`, `HBars`, `Donut` (past five slices fold into
Other), `Ring` and `Sparkline` (no d3, also in `StatCard trend`). Colors come only from `tokens.ts` `chart` through
`--app-chart-1..6` (teal, blue, orange, magenta, gold, violet), `--app-chart-ord-1..6` (the phase ramp),
`--app-chart-other`, `--app-chart-grid` and `--app-chart-axis`; `chartPalette.test.ts` checks the color-blind
separation (Machado protan and deutan, OKLab Delta E), lightness bands and contrast. A slot follows the entity in a
fixed order (service catalog, document source, phase), never the rank, and status meaning (overdue, late) uses the
danger and warning tones with an icon. Every chart is a figure with a caption, an `img` role sentence built from
the data, focusable targets with the tooltip on focus and pointer, the same data as a table, a 400 ms draw-in that
reduced motion turns off, and outlines in forced colors. The numbers come from `GET /dashboard/admin/insights` and
`/dashboard/me/insights` (mock: `src/mocks/insights.ts`); made-up sample data exists only in the style guide.

**No raw colors.** Outside `tokens.ts` there are no hex, rgb() or hsl() values and no inline `style` colors or
backgrounds: use a class from `global.css` or a token. `npm run lint` includes `lint:colors`
(`scripts/check-raw-colors.mjs`). Per-item colors (signer colors) go through a CSS custom property such as
`--sig-color`.

**Style guide.** `npm run dev`, then open `/dev/style-guide`: tokens with live contrast ratios, type scale, controls,
every status tone, stat cards, the chart palette with its numbers and every chart on sample data, avatars, empty
states, a table and a modal, in the current theme. It exists only on
the development server.

**Accessibility.** The `a11y` Playwright project (part of `npm run test:e2e`) runs axe with the WCAG 2.0, 2.1 and
2.2 A/AA tags on the main screens in light and dark and the portal at 375 px, with no rule disabled.
`src/theme/a11yPatches.ts` fixes two antd markup issues axe reports. Motion respects `prefers-reduced-motion`.

**Visual regression.** `npm run test:visual` compares the same screens (both themes, 1440x900, plus sign-in and
portal home at 375x812) with baselines in `e2e/visual.spec.ts-snapshots/`, against the mock-mode dev server with a
fixed clock, animations off and fonts loaded (`maxDiffPixelRatio` 0.01). It is a separate project, so the normal
e2e run never depends on font rendering. After an intended visual change run `npm run test:visual:update` and
review the new images. Baselines were made on macOS (`-darwin` files); Linux or Windows renders fonts differently
and needs its own baselines, made the same way on that platform.

**Screenshots.** `docs/design/before` and `docs/design/after` hold the screens before and after the redesign
(`npm run design:screens -- <base url> <folder>`).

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
- Live API: start `../crm0088API` on port 8081, then run with `VITE_USE_MOCKS=false npm run dev`. Vite forwards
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

The build is a static site. Three build modes, each with its own `.env.<mode>` file:

- `npm run build` (`.env.production`): the real API (`VITE_USE_MOCKS=false`) and Entra sign-in
  (`VITE_AUTH_PROVIDER=entra`; set the `VITE_ENTRA_*` values first).
- `npm run build:azure-demo` (`.env.azure-demo`): the Azure demo, see below.
- `npm run build:mock-demo` (`.env.mock-demo`): the self-contained mock demo (in-browser mock data, no backend), for
  example on Azure Static Web Apps (`public/staticwebapp.config.json` has the SPA fallback). This used to be the plain
  `npm run build`.

**Deploy guard.** Every `vite build` runs `src/config/deployGuard.ts` (from `vite.config.ts`). Outside the explicit
local modes (`development`, `test`, `e2e` for Playwright, `mock-demo`) the build stops when sign-in is the mock
(any email works) without `VITE_PLATFORM_AUTH=easyauth`, or when the mock API is on (`VITE_USE_MOCKS` not `false`).

## Azure demo build

```bash
npm run build:azure-demo
```

A client demo on Azure App Service with fictional data only. The API jar serves this build at `/` and the API at
`/api` (same origin, no CORS): the API repo's `scripts/package-with-ui.sh ../crm0088UI` runs `npm ci` and this
build, copies `dist/` into the jar and packages it (see the API README, "Deploying to Azure (demo)").

`.env.azure-demo` sets:

| Variable | Value | Why |
|---|---|---|
| `VITE_USE_MOCKS`, `VITE_MOCK_FALLBACK` | `false` | every screen talks to the real API |
| `VITE_API_BASE_URL` | `/api` | same origin as the UI |
| `VITE_AUTH_PROVIDER` | `mock` | the persona sign-in, so the demo can show every role |
| `VITE_PLATFORM_AUTH` | `easyauth` | Azure App Service Authentication guards the whole site |
| `VITE_DEMO_BANNER` | `true` | the "Demo environment. All data is fictional." banner and the demo persona picker |
| `VITE_DEMO_FEATURES`, `VITE_AI_ENABLED` | `false` | no browser-only demo actions, no AI |

**Why mock sign-in is allowed here, and only here.** Mock sign-in trusts any email, so on its own it must never be
deployed. In the Azure demo, App Service Authentication ("Easy Auth", Microsoft Entra ID with MFA, only invited and
assigned people) stands in front of every page and every API call, so only those people ever see the persona picker,
and the API refuses requests without the Easy Auth principal and records the Microsoft account on every audit event.
The deploy guard enforces the pairing at build time, and the API refuses to start dev auth on Azure without it.

**What easyauth mode changes** (`VITE_PLATFORM_AUTH=easyauth`, `src/auth/easyAuth.ts`):

- API calls send `X-Requested-With: XMLHttpRequest`, so an expired Microsoft session answers 401 instead of a
  redirect fetch cannot follow.
- A 401 that is not the API's own persona problem (the platform 401, or a bare 401 from Easy Auth), or a network
  error on a same-origin `/api` call (a swallowed redirect), sends the page to
  `/.auth/login/aad?post_login_redirect_uri=<current page>`, at most once per 30 seconds (remembered in
  sessionStorage), so a broken setup never loops. The persona 401 (no or unknown persona) stays in the app.
- `GET /.auth/me` once at startup: the user menu shows "Signed in with Microsoft as <email>".
- The user menu keeps "Sign out" (back to the persona picker) and adds "Sign out of Microsoft" (clears the app
  session, then `/.auth/logout?post_logout_redirect_uri=/`).
- The sign-in page lists the API's demo personas (`src/config/demoPersonas.ts`, from the API's
  `docs/demo/DEMO_LOGINS.md`) and hides the "Continue with Microsoft" placeholder.
