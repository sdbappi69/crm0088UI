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

const server = (port: number, env: Record<string, string>) => ({
  command: `npm run dev -- --port ${port} --strictPort --bypass-lock`,
  url: `http://localhost:${port}`,
  reuseExistingServer: !process.env.CI,
  env: { VITE_AUTH_PROVIDER: 'mock', VITE_DASHBOARD_REFRESH_MS: '1500', E2E_VITE_CACHE_DIR: `node_modules/.vite-e2e-${port}`, ...env },
})

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: MOCK_URL,
    trace: 'retain-on-failure',
  },
  webServer: [
    server(UI_PORT + 10, { VITE_USE_MOCKS: 'true' }),
    server(UI_PORT + 11, { VITE_USE_MOCKS: 'true', VITE_DEMO_FEATURES: 'false', VITE_AI_ENABLED: 'false', VITE_APP_NAME: 'Acme Desk', VITE_BRAND_COLOR: '#1d4ed8' }),
    ...(live ? [server(UI_PORT + 12, { VITE_USE_MOCKS: 'false', VITE_MOCK_FALLBACK: 'false', VITE_API_BASE_URL: '/api' })] : []),
  ],
  projects: [
    {
      name: 'desktop',
      testIgnore: /(live|flags-off)\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'mobile',
      testMatch: /notes\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    {
      name: 'flags-off',
      testMatch: /flags-off\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, baseURL: FLAGS_OFF_URL },
    },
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
