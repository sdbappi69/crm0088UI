import { expect, test, type Page } from '@playwright/test'
import { ADMIN, OWNER, signInAs, signOut, INTERN } from './helpers/auth.ts'

/**
 * Theme defaults (mock mode). Preferences are per user (crm0088.prefs.<userId>); crm0088.prefs.active mirrors what is
 * applied and holds the defaults (System) when signed out.
 */

const theme = (page: Page) => page.locator('html')
const active = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('crm0088.prefs.active') ?? '{}').themeMode)

async function pickTheme(page: Page, label: 'Light' | 'Dark' | 'System') {
  await page.getByRole('button', { name: 'Theme' }).click()
  await page.getByRole('menuitem', { name: label }).click()
}

/** The debounced PUT /me/preferences reached the (mock) server. */
async function savedOnServer(page: Page, email: string, mode: string) {
  await expect
    .poll(() => page.evaluate((e) => ((window as unknown as { __crm0088MockDb?: () => { users: { email: string; preferences?: { themeMode?: string } }[] } }).__crm0088MockDb?.().users.find((u) => u.email === e)?.preferences?.themeMode), email), { timeout: 15_000 })
    .toBe(mode)
}

test('a new user gets System, and the theme follows the device setting', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await signInAs(page, ADMIN)
  await expect(theme(page)).toHaveAttribute('data-theme', 'dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(theme(page)).toHaveAttribute('data-theme', 'light')

  // Header switcher and the preferences form both show System selected.
  await page.getByRole('button', { name: 'Theme' }).click()
  await expect(page.locator('.ant-dropdown-menu-item-selected')).toHaveText('System')
  await page.keyboard.press('Escape')
  await page.goto('/account?tab=preferences')
  await expect(page.locator('.p-theme-card[aria-pressed="true"]')).toContainText('System')
})

test('a choice stays with its user: sign-out and other users get System again', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await signInAs(page, OWNER)
  await pickTheme(page, 'Dark')
  await expect(theme(page)).toHaveAttribute('data-theme', 'dark')
  await savedOnServer(page, OWNER, 'dark')

  // Signed out: the sign-in page follows the system again, also after a reload (index.html early script).
  await signOut(page)
  await expect(theme(page)).toHaveAttribute('data-theme', 'light')
  expect(await active(page)).toBe('system')
  await page.reload()
  await expect(theme(page)).toHaveAttribute('data-theme', 'light')

  // Another user on the same browser gets System, not the Owner's Dark.
  await signInAs(page, INTERN, { keepStorage: true })
  await expect(theme(page)).toHaveAttribute('data-theme', 'light')
  await page.getByRole('button', { name: 'Theme' }).click()
  await expect(page.locator('.ant-dropdown-menu-item-selected')).toHaveText('System')
  await page.keyboard.press('Escape')

  // The Owner comes back to Dark.
  await signOut(page)
  await signInAs(page, OWNER, { keepStorage: true })
  await expect(theme(page)).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(theme(page)).toHaveAttribute('data-theme', 'dark')
})

test('Reset to defaults sets System', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await signInAs(page, OWNER)
  await pickTheme(page, 'Dark')
  await expect(theme(page)).toHaveAttribute('data-theme', 'dark')
  // The save is debounced; after a reload the server's copy wins, so wait until it has the choice.
  await savedOnServer(page, OWNER, 'dark')
  await page.goto('/account?tab=preferences')
  await expect(page.locator('.p-theme-card[aria-pressed="true"]')).toContainText('Dark')
  await page.getByRole('button', { name: 'Reset to defaults' }).click()
  await expect(page.locator('.p-theme-card[aria-pressed="true"]')).toContainText('System')
  await expect(theme(page)).toHaveAttribute('data-theme', 'light')
  await savedOnServer(page, OWNER, 'system')
  await expect(page.getByRole('button', { name: 'Reset to defaults' })).toBeDisabled()
})

test('the old shared crm0088.prefs entry moves to the next user who signs in, then is deleted', async ({ page }) => {
  await page.goto('/signin')
  await page.evaluate(() => {
    localStorage.clear()
    sessionStorage.clear()
    localStorage.setItem('crm0088.prefs', JSON.stringify({ themeMode: 'dark', compact: false, sidebarCollapsed: false, dateFormat: 'MM/DD/YYYY' }))
  })
  await signInAs(page, OWNER, { keepStorage: true })
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('crm0088.prefs')).sort())
  expect(keys).toEqual(['crm0088.prefs.active', 'crm0088.prefs.u-owner'])
  // The server's preferences (System for this user) win over the migrated local copy.
  await expect.poll(() => active(page)).toBe('system')
})

test('storage from before the rename (tax0088.*) moves once: still signed in, saved theme on the first paint', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  // A real session value, then the browser as the old build left it: only tax0088.* keys, dark theme saved.
  await signInAs(page, OWNER)
  const session = await page.evaluate(() => localStorage.getItem('crm0088.session'))
  expect(session).toBeTruthy()
  await page.addInitScript((s) => {
    const w = window as unknown as { __firstTheme?: string | null }
    // The theme the index.html early script applied, before React or the migration could change it.
    new MutationObserver((_m, o) => {
      if (w.__firstTheme === undefined) w.__firstTheme = document.documentElement.getAttribute('data-theme')
      o.disconnect()
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-theme'] })
    if (sessionStorage.getItem('e2e.legacySeeded')) return
    localStorage.clear()
    sessionStorage.clear()
    sessionStorage.setItem('e2e.legacySeeded', '1')
    localStorage.setItem('tax0088.session', s as string)
    localStorage.setItem('tax0088.prefs.active', JSON.stringify({ themeMode: 'dark' }))
    localStorage.setItem('tax0088.mock.gen', '1')
  }, session)

  await page.goto('/dashboard')
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByRole('button', { name: /account menu/i })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __firstTheme?: string | null }).__firstTheme)).toBe('dark')
  const left = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)].filter((k) => k.startsWith('tax0088.')))
  expect(left).toEqual([])
  expect(await page.evaluate(() => localStorage.getItem('crm0088.session'))).toBe(session)
  expect(await page.evaluate(() => localStorage.getItem('crm0088.migratedFrom'))).toBe('tax0088')
})
