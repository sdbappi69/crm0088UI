import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig, loadEnv, type UserConfig } from 'vite'
import { assertDeployableBuild } from './src/config/deployGuard.ts'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

/** Where /api is forwarded in dev. Override with API_PROXY_TARGET when the backend runs elsewhere. */
const API_TARGET = process.env.API_PROXY_TARGET || 'http://localhost:8081'

const config: UserConfig = {
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  // Each e2e dev server sets its own cache (E2E_VITE_CACHE_DIR), so several servers on this project never
  // invalidate each other's optimized dependencies mid-run ("Failed to fetch dynamically imported module").
  cacheDir: process.env.E2E_VITE_CACHE_DIR || 'node_modules/.vite',
  // Pre-bundle the lazily imported libraries (mock files, viewers, the d3 modules of the dashboard charts) so the dev server never re-optimizes and
  // reloads open pages in the middle of a session or an e2e run.
  optimizeDeps: { include: ['pdf-lib', 'xlsx', 'jszip', 'docx-preview', 'signature_pad', 'papaparse', 'dayjs', 'd3-array', 'd3-scale', 'd3-shape'] },
  server: {
    port: 5174,
    // When the Spring Boot backend runs locally (VITE_USE_MOCKS=false),
    // calls to /api are forwarded to it, so there are no CORS issues in dev.
    proxy: {
      '/api': {
        target: API_TARGET,
        changeOrigin: true,
        // The proxy is a server-to-server call, so CORS does not apply. Dropping the browser's Origin header
        // keeps Spring's CORS check (app.cors.allowed-origins) from rejecting POST/PUT when the dev server runs
        // on another port, for example the e2e servers.
        configure: (proxy) => {
          proxy.on('proxyReq', (req) => req.removeHeader('origin'))
        },
      },
    },
  },
  build: {
    // antd + React core is about 320 KB gzipped; pages and the mock API load on demand.
    chunkSizeWarningLimit: 1100,
  },
}

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  // Every build checks it may be deployed (mock sign-in only behind Easy Auth, never the mock API); local modes are exempt.
  // loadEnv merges the .env files of the mode with VITE_* variables of the process (which win), like the build does.
  if (command === 'build') assertDeployableBuild(mode, loadEnv(mode, process.cwd(), 'VITE_'))
  return config
})
