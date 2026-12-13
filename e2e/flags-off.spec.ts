import { expect, test } from '@playwright/test'
import { OWNER, recorded, signInAs } from './helpers/auth.ts'

/**
 * Build flags (flags-off project): VITE_AI_ENABLED=false, VITE_DEMO_FEATURES=false and a custom brand
 * (VITE_APP_NAME=Acme Desk, VITE_BRAND_COLOR=#1d4ed8). See playwright.config.ts.
 */

test('the brand comes from the build settings', async ({ page }) => {
  await page.goto('/signin')
  await expect(page).toHaveTitle('Acme Desk')
  await expect(page.getByText('Welcome to Acme Desk.')).toBeVisible()
  const primary = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--brand-light').trim())
  expect(primary).toBe('#1d4ed8')
})

test('VITE_AI_ENABLED=false: no AI anywhere, and no AI requests, even with a workspace key', async ({ page }) => {
  // Record every API call (mock or live) from the first page load on.
  await page.addInitScript(() => ((window as Window & { __tax0088Requests?: unknown[] }).__tax0088Requests = []))
  await signInAs(page, OWNER)
  await expect(page.getByRole('button', { name: 'Acme Desk AI', exact: true })).toHaveCount(0)
  await page.keyboard.press('Control+k')
  await expect(page.locator('section.p-assist')).toHaveCount(0)
  // In-app navigation from here on, so the request log covers every page.
  const menu = page.locator('.ant-layout-sider')
  await menu.getByRole('menuitem', { name: 'Notes' }).click()
  await page.getByRole('link', { name: 'Welcome to Tax0088' }).click()
  await expect(page.getByRole('heading', { name: 'Welcome to Tax0088' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Summarize' })).toHaveCount(0)
  await menu.getByRole('menuitem', { name: 'Settings' }).click()
  await expect(page.getByRole('tab', { name: 'Workspace' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'AI', exact: true })).toHaveCount(0)
  await expect(page.locator('.p-ai-tag, .p-ai-icon, .p-ai-panel')).toHaveCount(0)
  const calls = (await recorded(page)).map((r) => r.path)
  expect(calls.some((p) => p.startsWith('/notes'))).toBe(true)
  expect(calls.filter((p) => p.startsWith('/ai') || p.startsWith('/settings/ai'))).toEqual([])
})

test('VITE_DEMO_FEATURES=false: demo-only controls are hidden', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.goto('/account')
  await expect(page.getByRole('heading', { name: 'My account' })).toBeVisible()
  for (const name of ['Edit profile', 'Reset demo data']) await expect(page.getByRole('button', { name })).toHaveCount(0)
  await expect(page.locator('.p-demo-tag')).toHaveCount(0)
})
