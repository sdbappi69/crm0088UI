import { defineConfig, devices } from '@playwright/test'

/**
 * Dev servers of their own, so a developer's .env.local (live backend) never changes what the tests see. Ports
 * follow the app's dev port (UI_PORT, see vite.config.ts) so two projects from the seed can run side by side:
 *   - UI_PORT + 10: mock mode (VITE_USE_MOCKS=true wins over .env.local), desktop and mobile projects
 *   - UI_PORT + 11: mock mode with VITE_DEMO_FEATURES=false, VITE_AI_ENABLED=false and a custom brand
 *     (flags-off project, flags-off.spec.ts)
 *   - UI_PORT + 12: live mode against the Spring Boot backend, only with E2E_LIVE=1 (live project, live.spec.ts)
 * --bypass-lock: Vite 8 otherwise refuses to start next to a developer's own dev server.
 */
const UI_PORT = 5174
const live = process.env.E2E_LIVE === '1'
const MOCK_URL = `http://localhost:${UI_PORT + 10}`
const FLAGS_OFF_URL = `http://localhost:${UI_PORT + 11}`
const LIVE_URL = `http://localhost:${UI_PORT + 12}`
// The development server (mock mode): the only one with /dev/style-guide. Used by the a11y and visual projects.
const DEV_URL = `http://localhost:${UI_PORT + 13}`
// Visual regression only when asked for (npm run test:visual), so normal runs never depend on font rasterization.
const visual = process.env.VISUAL === '1'

const server = (port: number, env: Record<string, string>) => ({
  // A production build served by vite preview: far lighter than a dev server under parallel load, and it is
  // what users get. VITE_E2E_HOOKS keeps the test hooks (request log, mock store) in this build only.
  // --mode e2e: an explicit local mode, so the deploy guard (src/config/deployGuard.ts) allows mock sign-in and data.
  command: `npx vite build --mode e2e --outDir node_modules/.e2e-dist-${port} --emptyOutDir --logLevel warn && npx vite preview --outDir node_modules/.e2e-dist-${port} --port ${port} --strictPort --bypass-lock`,
  url: `http://localhost:${port}`,
  reuseExistingServer: !process.env.CI,
  timeout: 240_000,
  env: { VITE_AUTH_PROVIDER: 'mock', VITE_DASHBOARD_REFRESH_MS: '1500', VITE_E2E_HOOKS: 'true', ...env },
})

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // Three Vite dev servers share the machine: keep the load bounded and give first-time chunk compiles room.
  workers: 2,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: MOCK_URL,
    trace: 'retain-on-failure',
  },
  webServer: [
    server(UI_PORT + 10, { VITE_USE_MOCKS: 'true' }),
    server(UI_PORT + 11, { VITE_USE_MOCKS: 'true', VITE_DEMO_FEATURES: 'false', VITE_AI_ENABLED: 'false', VITE_APP_NAME: 'Acme Desk', VITE_BRAND_COLOR: '#1d4ed8' }),
    {
      command: `npx vite --port ${UI_PORT + 13} --strictPort --bypass-lock`,
      url: DEV_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 240_000,
      env: { VITE_AUTH_PROVIDER: 'mock', VITE_USE_MOCKS: 'true', VITE_E2E_HOOKS: 'true' },
    },
    ...(live ? [server(UI_PORT + 12, { VITE_USE_MOCKS: 'false', VITE_MOCK_FALLBACK: 'false', VITE_API_BASE_URL: '/api' })] : []),
  ],
  projects: [
    {
      name: 'desktop',
      testIgnore: /(live|flags-off|portal|a11y|visual)\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'mobile',
      testMatch: /(foundation|portal|mobile)\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    {
      name: 'flags-off',
      testMatch: /flags-off\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, baseURL: FLAGS_OFF_URL },
    },
    {
      name: 'a11y',
      testMatch: /a11y\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: DEV_URL },
    },
    ...(visual
      ? [
          {
            name: 'visual',
            testMatch: /visual\.spec\.ts/,
            use: { ...devices['Desktop Chrome'], baseURL: DEV_URL, deviceScaleFactor: 1 },
          },
        ]
      : []),
    // Only with E2E_LIVE=1, so the default run never points tests at a live server that was not started.
    ...(live
      ? [
          {
            name: 'live',
            testMatch: /live\.spec\.ts/,
            fullyParallel: false,
            use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, baseURL: LIVE_URL },
          },
        ]
      : []),
  ],
})
