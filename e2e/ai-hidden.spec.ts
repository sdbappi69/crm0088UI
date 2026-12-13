import { expect, test, type Page } from '@playwright/test'
import { ADMIN, ASSISTANT, MANAGER, OWNER, signInAs, signOut, VIEWER } from './helpers/auth.ts'

/**
 * Without AI for the workspace, nothing AI is rendered: no chat, no AI badges or icons, no note summaries.
 * Mock mode starts with a demo key; the Owner removes it, then every role is checked. Turning AI back on (and
 * off again) must take effect without a page reload.
 */

const KEY = 'sk-test-0000000000000000wxyz'
const aiMarks = (page: Page) => page.locator('.p-ai-tag, .p-ai-icon, .p-ai-panel')
const launcher = (page: Page) => page.getByRole('button', { name: ASSISTANT, exact: true })

async function removeKey(page: Page) {
  await page.goto('/settings?tab=ai')
  await page.getByRole('button', { name: 'Remove key' }).click()
  await page.getByRole('button', { name: 'Remove key' }).last().click()
  await expect(page.getByText('Not set up')).toBeVisible()
}

/** Every place that shows AI when it is on, for one signed-in user. */
async function expectNoAi(page: Page) {
  await page.goto('/dashboard')
  await expect(page.getByText('Recent notes')).toBeVisible()
  await expect(launcher(page)).toHaveCount(0)
  await expect(aiMarks(page)).toHaveCount(0)

  // Cmd/Ctrl+K does nothing.
  await page.keyboard.press('Control+k')
  await page.keyboard.press('Meta+k')
  await page.waitForTimeout(300)
  await expect(page.locator('section.p-assist')).toHaveCount(0)

  // Header search offers only the note search.
  await page.getByRole('combobox', { name: 'Search' }).fill('plan')
  await expect(page.locator('.ant-select-item-option', { hasText: 'Search notes for "plan"' })).toBeVisible()
  await expect(page.locator('.ant-select-item-option', { hasText: `Ask ${ASSISTANT}` })).toHaveCount(0)
  await page.keyboard.press('Escape')

  await page.goto('/notes/n-welcome')
  await expect(page.getByRole('heading', { name: 'Welcome to Tax0088' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Summarize' })).toHaveCount(0)
  await expect(aiMarks(page)).toHaveCount(0)
}

test('no workspace AI: every AI feature is hidden for every role', async ({ page }) => {
  test.setTimeout(90_000)
  await signInAs(page, OWNER)
  await removeKey(page)
  await expectNoAi(page)
  for (const email of [ADMIN, MANAGER, VIEWER]) {
    await signOut(page)
    await signInAs(page, email, { keepStorage: true })
    await expectNoAi(page)
  }
})

test('turning AI on shows everything without a reload; removing the key with the chat open hides it all', async ({ page }) => {
  await signInAs(page, OWNER)
  await removeKey(page)
  await expect(launcher(page)).toHaveCount(0)
  // Same document from here on: a reload would drop this marker.
  await page.evaluate(() => ((window as Window & { __sameDocument?: boolean }).__sameDocument = true))

  await page.getByLabel('OpenAI API key').fill(KEY)
  await page.getByRole('button', { name: 'Save and test' }).click()
  await expect(page.getByText('Key saved, AI turned off')).toBeVisible()
  await expect(launcher(page)).toHaveCount(0)
  await page.getByRole('switch', { name: 'Enable AI' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Connected')).toBeVisible()
  await expect(launcher(page)).toBeVisible()

  // A note now offers a summary.
  await page.locator('.ant-layout-sider').getByRole('menuitem', { name: 'Notes' }).click()
  await page.getByRole('link', { name: 'Welcome to Tax0088' }).click()
  await page.getByRole('button', { name: 'Summarize' }).click()
  await expect(page.locator('.p-ai-panel')).toBeVisible()

  // Open the chat and talk, then remove the key while it is open.
  await launcher(page).click()
  const input = page.getByRole('textbox', { name: `Message ${ASSISTANT}` })
  await input.fill('show my notes')
  await input.press('Enter')
  await expect(page).toHaveURL(/\/notes$/)
  expect(await page.evaluate(() => Object.keys(sessionStorage).some((k) => k.startsWith('tax0088.assistant.')))).toBe(true)
  await page.locator('.ant-layout-sider').getByRole('menuitem', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: 'AI', exact: true }).click()
  await expect(page).toHaveURL(/\/settings\?tab=ai$/)
  await expect(page.locator('section.p-assist')).toBeVisible()
  await page.getByRole('button', { name: 'Remove key' }).click()
  await page.getByRole('button', { name: 'Remove key' }).last().click()
  await expect(page.getByText('Not set up')).toBeVisible()

  await expect(page.locator('section.p-assist')).toHaveCount(0)
  await expect(launcher(page)).toHaveCount(0)
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('tax0088.assistant.')))).toEqual([])
  expect(await page.evaluate(() => (window as Window & { __sameDocument?: boolean }).__sameDocument)).toBe(true)
})
