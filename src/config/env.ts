export type AuthProviderKind = 'mock' | 'entra'

export const env = {
  /** When true, every API call is answered by src/mocks (no backend needed). */
  useMocks: import.meta.env.VITE_USE_MOCKS !== 'false',
  /**
   * Only when useMocks is false: routes the backend does not implement are answered by the mock API
   * (screens show a "Demo data" tag). Set to 'false' to make them fail with 501 instead.
   */
  mockFallback: import.meta.env.VITE_MOCK_FALLBACK !== 'false',
  /**
   * VITE_DEMO_FEATURES (default true): actions the backend does not support run as clearly marked demos in the
   * browser (src/config/availability.ts). Set to 'false' for production to hide every demo action in one switch.
   */
  demoFeatures: import.meta.env.VITE_DEMO_FEATURES !== 'false',
  /**
   * VITE_AI_ENABLED (default true). 'false' removes every AI surface from the build: no AI status call, no
   * assistant, no AI settings tab. AI is also hidden at runtime while the workspace has no AI configured.
   */
  aiEnabled: import.meta.env.VITE_AI_ENABLED !== 'false',
  /** Dashboard background refresh interval (VITE_DASHBOARD_REFRESH_MS), default 60 seconds. */
  dashboardRefreshMs: Number(import.meta.env.VITE_DASHBOARD_REFRESH_MS) > 0 ? Number(import.meta.env.VITE_DASHBOARD_REFRESH_MS) : 60_000,
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/$/, ''),
  authProvider: (import.meta.env.VITE_AUTH_PROVIDER === 'entra' ? 'entra' : 'mock') as AuthProviderKind,
  /** VITE_CONTACT_EMAIL: the "Contact us" address on /signup (self-signup is Phase 2). Empty hides the button. */
  contactEmail: (import.meta.env.VITE_CONTACT_EMAIL ?? '').trim(),
  /** The app version (package.json), shown on the sign-in page. */
  version: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev',
  entra: {
    clientId: import.meta.env.VITE_ENTRA_CLIENT_ID ?? '',
    authority: import.meta.env.VITE_ENTRA_AUTHORITY ?? '',
    apiScope: import.meta.env.VITE_ENTRA_API_SCOPE ?? '',
  },
}

export { brand } from './brand'
