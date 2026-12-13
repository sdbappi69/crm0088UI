import { expect, test, type Page } from '@playwright/test'
import { ASSISTANT, CASEWORKER, CLIENT, INTERN, OWNER, recorded, signInAs, signOut } from './helpers/auth.ts'

/** Phase 1 keeps AI switched off: no chat, no AI marks, no AI settings tab and no AI calls beyond the status check. */
const aiMarks = (page: Page) => page.locator('.p-ai-tag, .p-ai-icon, .p-ai-panel')

for (const email of [OWNER, CASEWORKER, INTERN]) {
  test(`${email}: nothing AI is rendered`, async ({ page }) => {
    await page.addInitScript(() => ((window as Window & { __tax0088Requests?: unknown[] }).__tax0088Requests = []))
    await signInAs(page, email)
    await expect(page.getByRole('button', { name: ASSISTANT, exact: true })).toHaveCount(0)
    await page.keyboard.press('Control+k')
    await page.waitForTimeout(200)
    await expect(page.locator('section.p-assist')).toHaveCount(0)
    await expect(aiMarks(page)).toHaveCount(0)
    if (email === OWNER) {
      await page.goto('/settings')
      await expect(page.getByRole('tab', { name: 'Firm' })).toBeVisible()
      await expect(page.getByRole('tab', { name: 'AI', exact: true })).toHaveCount(0)
      await page.goto('/settings?tab=ai')
      await expect(page.getByText("You don't have access to this page.")).toBeVisible()
    }
    const calls = (await recorded(page)).map((r) => r.path)
    expect(calls.filter((p) => (p.startsWith('/ai') && p !== '/ai/status') || p.startsWith('/settings/ai'))).toEqual([])
    await signOut(page)
  })
}

test('the portal has no AI either', async ({ page }) => {
  await signInAs(page, CLIENT)
  await expect(page.getByRole('button', { name: ASSISTANT, exact: true })).toHaveCount(0)
  await expect(aiMarks(page)).toHaveCount(0)
})
