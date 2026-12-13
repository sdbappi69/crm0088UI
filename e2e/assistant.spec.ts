import { expect, test, type Page } from '@playwright/test'
import { ASSISTANT, OWNER, recorded, signInAs, signOut, startRecording, VIEWER } from './helpers/auth.ts'

/** The AI chat (mock mode). Asserts URLs and UI states only, never the wording of answers. */

const panel = (page: Page) => page.locator('section.p-assist')
const input = (page: Page) => page.getByRole('textbox', { name: `Message ${ASSISTANT}` })
const steps = (page: Page) => panel(page).getByLabel('Steps', { exact: true })

async function openPanel(page: Page) {
  await page.getByRole('button', { name: ASSISTANT, exact: true }).click()
  await expect(panel(page)).toBeVisible()
}

async function ask(page: Page, text: string) {
  await input(page).fill(text)
  await input(page).press('Enter')
}

test('OWNER: "write a new note" opens the form, pins the steps and highlights the form', async ({ page }) => {
  await signInAs(page, OWNER)
  // Load the form's code once: under parallel load the dev server's first compile can outlast the highlight wait.
  await page.goto('/notes/new')
  await expect(page.locator('[data-assist="notes.form"]')).toBeVisible()
  await page.goto('/dashboard')
  await openPanel(page)
  await expect(page.getByRole('dialog', { name: ASSISTANT })).toBeVisible()
  await expect(panel(page).getByRole('log')).toHaveAttribute('aria-live', 'polite')
  await expect(panel(page).locator('.p-assist-mode')).toHaveText('AI')
  await expect(input(page)).toBeFocused()

  await ask(page, 'I want to write a new note')
  await expect(page).toHaveURL(/\/notes\/new$/)
  await expect(steps(page)).toBeVisible()
  await expect(steps(page).getByRole('checkbox')).toHaveCount(2)
  await expect(page.locator('[data-assist="notes.form"]')).toHaveClass(/p-assist-pulse/)
  await steps(page).getByRole('checkbox').first().check()
  await expect(steps(page).getByRole('checkbox').first()).toBeChecked()
})

test('OWNER: "open the meeting note" opens that note', async ({ page }) => {
  await signInAs(page, OWNER)
  await openPanel(page)
  await ask(page, 'open the meeting note')
  await expect(page).toHaveURL(/\/notes\/n-meeting$/)
  await expect(page.getByRole('heading', { name: 'Weekly meeting' })).toBeVisible()
  // On a note, a fresh conversation offers this note's actions.
  await page.getByRole('button', { name: 'Clear conversation' }).click()
  await expect(panel(page).getByRole('button', { name: 'Edit this note' })).toBeVisible()
})

test('VIEWER: "write a new note" is denied and the URL does not change', async ({ page }) => {
  await signInAs(page, VIEWER)
  await openPanel(page)
  await ask(page, 'write a new note')
  const denied = panel(page).locator('.p-assist-denied')
  await expect(denied).toBeVisible()
  await expect(denied.locator('.anticon-lock')).toBeVisible()
  await expect(page).toHaveURL(/\/dashboard$/)
  // The viewer's chips never offer what the role cannot do.
  await page.getByRole('button', { name: 'Clear conversation' }).click()
  await expect(panel(page).getByRole('button', { name: 'Show my notes' })).toBeVisible()
  await expect(panel(page).getByRole('button', { name: 'Write a new note' })).toHaveCount(0)
})

test('a suggestion chip navigates without typing', async ({ page }) => {
  await signInAs(page, OWNER)
  await openPanel(page)
  await panel(page).getByRole('button', { name: 'Show my notes' }).click()
  await expect(page).toHaveURL(/\/notes$/)
  await expect(page.locator('[data-assist="notes.search"]')).toHaveClass(/p-assist-pulse/)
})

test('daily limit (429): navigation-only mode, and other AI controls are disabled with the reason', async ({ page }) => {
  test.setTimeout(90_000)
  await signInAs(page, OWNER)
  await page.goto('/settings?tab=ai')
  await page.getByLabel('Daily request limit').fill('1')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('AI settings saved')).toBeVisible()
  await page.goto('/dashboard')
  await openPanel(page)
  await ask(page, 'show my notes') // the one allowed AI request
  await expect(page).toHaveURL(/\/notes$/)
  await expect(panel(page).locator('.p-assist-mode')).toHaveText('AI')

  await ask(page, 'write a new note') // 429 ai-limit: answered locally
  await expect(page).toHaveURL(/\/notes\/new$/)
  await expect(panel(page).locator('.p-assist-mode')).toHaveText('Navigation only')
  await expect(panel(page).getByTestId('assistant-hint')).toContainText("today's AI limit")

  // In-app navigation only: a reload would reset the mock's in-memory usage counter.
  await page.getByRole('button', { name: `Close ${ASSISTANT}` }).click()
  await page.locator('.ant-layout-sider').getByRole('menuitem', { name: 'Notes' }).click()
  await page.getByRole('link', { name: 'Welcome to Tax0088' }).click()
  await expect(page.getByRole('button', { name: 'Summarize' })).toBeDisabled()
  await page.locator('[data-ai-outage="limit"]').hover()
  await expect(page.getByRole('tooltip')).toContainText(/reached today's AI limit\. It resets at .+\./)
})

test('the conversation survives navigation and a reload, and is cleared on sign-out', async ({ page }) => {
  await signInAs(page, OWNER)
  await openPanel(page)
  await ask(page, 'show my notes')
  await expect(page).toHaveURL(/\/notes$/)
  await page.getByRole('button', { name: `Close ${ASSISTANT}` }).click()
  await page.getByRole('menuitem', { name: 'Settings' }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await openPanel(page)
  await expect(panel(page).locator('.p-assist-user')).toHaveText(['show my notes'])

  await page.reload()
  await openPanel(page)
  await expect(panel(page).locator('.p-assist-user')).toHaveText(['show my notes'])
  await page.keyboard.press('Escape')

  await signOut(page)
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('tax0088.assistant.')))).toEqual([])
  await signInAs(page, OWNER, { keepStorage: true })
  await openPanel(page)
  await expect(panel(page).locator('.p-assist-user')).toHaveCount(0)
  await expect(panel(page).locator('.p-assist-empty')).toContainText(`I'm ${ASSISTANT}`)
})

test('Ctrl+K, Esc and the header search open and close the panel', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.keyboard.press('Control+k')
  await expect(panel(page)).toBeVisible()
  await expect(input(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(panel(page)).toBeHidden()

  const search = page.getByRole('combobox', { name: 'Search' })
  await search.fill('new note')
  await page.locator('.ant-select-item-option', { hasText: `Ask ${ASSISTANT}: new note` }).click()
  await expect(panel(page)).toBeVisible()
  await expect(page).toHaveURL(/\/notes\/new$/)
})

test('the chat request carries only messages and ids, never page content', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.goto('/notes/n-checklist')
  await expect(page.getByRole('heading', { name: 'Onboarding checklist' })).toBeVisible()
  await startRecording(page)

  await openPanel(page)
  await ask(page, 'show my notes')
  await expect(page).toHaveURL(/\/notes$/)
  const chat = (await recorded(page)).filter((r) => r.path === '/ai/assistant/chat')
  expect(chat).toHaveLength(1)
  const body = JSON.parse(chat[0].body!)
  expect(Object.keys(body).sort()).toEqual(['context', 'messages'])
  expect(body.context).toEqual({ route: '/notes/n-checklist', intent: 'notes.open', params: { noteId: 'n-checklist' } })
  expect(body.messages).toEqual([{ role: 'user', content: 'show my notes' }])
  expect(chat[0].body).not.toContain('Onboarding checklist')
})

test('at 1440 px the open panel docks: the page makes room and every Settings tab stays clear of it', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.goto('/settings')
  const content = page.locator('.p-app-content')
  const before = (await content.boundingBox())!.width
  await openPanel(page)
  await expect(page.locator('body')).toHaveClass(/p-assist-docked/)
  await expect.poll(async () => Math.round(before - (await content.boundingBox())!.width)).toBe(400)
  const panelLeft = (await panel(page).boundingBox())!.x
  const last = (await page.getByRole('tab').last().boundingBox())!
  expect(last.x + last.width).toBeLessThan(panelLeft)
  await page.getByRole('tab').last().click()
  await expect(page).toHaveURL(/\/settings\?tab=ai$/)
  await page.getByRole('button', { name: `Close ${ASSISTANT}` }).click()
  await expect(page.locator('body')).not.toHaveClass(/p-assist-docked/)
})

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('full screen, then a Steps pill after it navigates', async ({ page }) => {
    await signInAs(page, OWNER)
    // Nothing on the dashboard is wider than the phone (a wide element makes the browser zoom out).
    expect(await page.evaluate(() => window.innerWidth)).toBe(390)
    await openPanel(page)
    const box = await panel(page).boundingBox()
    expect(Math.round(box!.width)).toBe(390)
    await ask(page, 'write a new note')
    await expect(page).toHaveURL(/\/notes\/new$/)
    await expect(panel(page)).toBeHidden()
    await page.getByRole('button', { name: 'Show steps' }).click()
    await expect(steps(page)).toBeVisible()
  })
})
