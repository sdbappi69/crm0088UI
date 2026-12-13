import { expect, type Page } from '@playwright/test'

/** The demo users, one per role (src/mocks/seed.ts and DemoDataSeeder.java on the backend). */
export const OWNER = 'owner@tax0088.test'
export const ADMIN = 'admin@tax0088.test'
export const MANAGER = 'manager@tax0088.test'
export const VIEWER = 'viewer@tax0088.test'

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
  await page.getByLabel('Work email').fill(email)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

/** Account menu > Sign out. Retried: a dropdown that is still closing can swallow the first click under load. */
export async function signOut(page: Page) {
  await expect(async () => {
    if (!/\/signin$/.test(page.url())) {
      await page.getByRole('button', { name: 'Account menu' }).click({ timeout: 3000 })
      await page.getByRole('menuitem', { name: 'Sign out' }).click({ timeout: 3000 })
    }
    await expect(page).toHaveURL(/\/signin$/, { timeout: 3000 })
  }).toPass({ timeout: 20_000 })
}

/** The assistant's name in the default build (VITE_APP_NAME unset). */
export const ASSISTANT = 'Tax0088 AI'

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
