/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_USE_MOCKS?: string
  /** Keeps the e2e test hooks in a production build (playwright.config.ts only). */
  readonly VITE_E2E_HOOKS?: string
  readonly VITE_API_BASE_URL?: string
  readonly VITE_AUTH_PROVIDER?: string
  readonly VITE_ENTRA_CLIENT_ID?: string
  readonly VITE_ENTRA_AUTHORITY?: string
  readonly VITE_ENTRA_API_SCOPE?: string
  readonly VITE_MOCK_FALLBACK?: string
  readonly VITE_DEMO_FEATURES?: string
  readonly VITE_DASHBOARD_REFRESH_MS?: string
  readonly VITE_AI_ENABLED?: string
  readonly VITE_APP_NAME?: string
  readonly VITE_BRAND_COLOR?: string
  readonly VITE_LOGO_URL?: string
  /** Address behind "Contact us" on the sign-up placeholder page. Empty hides the button. */
  readonly VITE_CONTACT_EMAIL?: string
}

/** package.json version, set by vite.config.ts (define). */
declare const __APP_VERSION__: string

interface ImportMeta {
  readonly env: ImportMetaEnv
}
