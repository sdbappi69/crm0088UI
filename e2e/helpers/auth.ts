import { expect, type Page } from '@playwright/test'

/** The demo users (src/mocks/demoUsers.ts and the backend's DemoDataSeeder). */
export const OWNER = 'owner@demo.local'
export const ADMIN = 'admin@demo.local'
export const SUPERVISOR = 'supervisor@demo.local'
export const CASEWORKER = 'caseworker@demo.local'
export const ASSOCIATE = 'associate@demo.local'
export const INTERN = 'intern@demo.local'
export const CLIENT = 'client@demo.local'
export const PLATFORM = 'platform@demo.local'
export const HARBOR_OWNER = 'owner@harbor.local'

const HOME: Record<string, RegExp> = { [CLIENT]: /\/portal$/, [PLATFORM]: /\/platform$/ }

/** Fresh mock session for one demo user: storage cleared, then the sign-in form with that email. */
export async function signInAs(page: Page, email: string, opts: { keepStorage?: boolean } = {}) {
  await page.goto('/signin')
  if (!opts.keepStorage) {
    await page.evaluate(() => {
      localStorage.clear()
      sessionStorage.clear()
    })
    await page.goto('/signin')
  }
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(HOME[email] ?? /\/dashboard$/, { timeout: 15_000 })
}

/** Account menu > Sign out. Retried: a dropdown that is still closing can swallow the first click under load. */
export async function signOut(page: Page) {
  await expect(async () => {
    if (!/\/signin$/.test(page.url())) {
      const plain = page.getByRole('button', { name: 'Sign out' })
      if (await plain.isVisible()) await plain.click({ timeout: 3000 })
      else {
        await page.getByRole('button', { name: /account menu/i }).click({ timeout: 3000 })
        await page.getByRole('menuitem', { name: 'Sign out' }).click({ timeout: 3000 })
      }
    }
    await expect(page).toHaveURL(/\/signin$/, { timeout: 3000 })
  }).toPass({ timeout: 20_000 })
}

/** The assistant's name in the default build (VITE_APP_NAME unset). */
export const ASSISTANT = 'CRM0088 AI'

/** Dev-only request log and query client (src/api/http.ts, src/App.tsx). */
export type Rec = { method: string; path: string; body?: string }
export type DevWindow = Window & {
  __tax0088Requests?: Rec[]
  __tax0088QueryClient?: { getQueryCache: () => { getAll: () => { state: unknown }[] }; getMutationCache: () => { getAll: () => { state: unknown }[] } }
}

export async function startRecording(page: Page) {
  await page.evaluate(() => ((window as DevWindow).__tax0088Requests = []))
}

export const recorded = (page: Page) => page.evaluate(() => (window as DevWindow).__tax0088Requests ?? [])

/** The staff side menu. */
export const sideMenu = (page: Page) => page.getByRole('navigation').getByRole('menu', { name: 'Main menu' })

/** Reads the mock store with a function given as source text (E2E hooks builds only). */
export const mockDb = <T,>(page: Page, fn: string) => page.evaluate((src) => new Function('db', `return (${src})(db)`)((window as unknown as { __tax0088MockDb: () => unknown }).__tax0088MockDb()), fn) as Promise<T>
