import { env } from './env'

/**
 * One registry of every control the backend does not fully support.
 *   ready  works against the live backend, or is a pure client action
 *   demo   runs in the browser against the mock store (src/mocks), with a "Demo" tag. It never calls a backend
 *          route that changes data. Shown while VITE_DEMO_FEATURES is on (the default); setting it to 'false'
 *          hides every demo control at once.
 * When you add a control that only works in the browser, add a key here and gate it with useAvailable.
 */
export type Availability = 'ready' | 'demo'

const entra = env.authProvider === 'entra'

export const AVAILABILITY = {
  // Public pages
  'auth.microsoftSignIn': entra ? 'ready' : 'demo', // without Entra: a dialog says it is not connected
  'auth.passwordReset': entra ? 'ready' : 'demo', // the demo sign-in sends no email
  'auth.keepSignedIn': 'ready', // client: keeps the session in localStorage, otherwise only for this tab

  // Account
  'account.profileSave': 'demo', // PUT /me/profile (mock store)
  'account.resetDemoData': 'demo', // clears the mock store in this browser
} as const satisfies Record<string, Availability>

export type AvailabilityKey = keyof typeof AVAILABILITY

/** ready: always. demo: while VITE_DEMO_FEATURES is on. */
export function isAvailable(key: AvailabilityKey): boolean {
  const a: Availability = AVAILABILITY[key]
  return a === 'ready' || env.demoFeatures
}

/** true for a demo control (its result carries a "Demo" tag). */
export function isDemo(key: AvailabilityKey): boolean {
  return AVAILABILITY[key] === 'demo'
}

/** Hook form of isAvailable for components (configuration is static). */
export function useAvailable(key: AvailabilityKey): boolean {
  return isAvailable(key)
}

/**
 * Pages and tabs that depend on a key: unavailable URLs are never linked or navigated to.
 * Example: { test: (p, t) => p === '/settings' && t === 'billing', key: 'settings.billing' }
 */
const URL_KEYS: { test: (path: string, tab: string | null) => boolean; key: AvailabilityKey }[] = []

/** The key that makes a URL unavailable right now, or null when the URL can be opened. */
export function unavailableKeyForUrl(url: string): AvailabilityKey | null {
  const [path, search = ''] = url.split('?')
  const tab = new URLSearchParams(search).get('tab')
  return URL_KEYS.find((u) => u.test(path, tab) && !isAvailable(u.key))?.key ?? null
}

/** Demo keys a URL depends on (for the assistant's "This step runs in demo mode." line). */
export function demoKeysForUrl(url: string): AvailabilityKey[] {
  const [path, search = ''] = url.split('?')
  const tab = new URLSearchParams(search).get('tab')
  return URL_KEYS.filter((u) => u.test(path, tab) && isDemo(u.key)).map((u) => u.key)
}
