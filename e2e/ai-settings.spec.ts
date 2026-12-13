import { expect, test, type Page } from '@playwright/test'
import { MANAGER, OWNER, recorded, signInAs, startRecording, type DevWindow } from './helpers/auth.ts'

/**
 * Settings > AI (mock mode). The key goes to PUT /settings/ai/key once and is never kept in the browser:
 * not in localStorage, sessionStorage, the React Query cache, the DOM or any other request body.
 */

const KEY = 'sk-test-0000000000000000abcd'

/** Every place in the browser the key could have been left behind. */
async function leftovers(page: Page) {
  return page.evaluate((key) => {
    const w = window as DevWindow
    const dump = (s: Storage) => Object.keys(s).map((k) => `${k}=${s.getItem(k)}`).join('\n')
    const qc = w.__tax0088QueryClient
    return {
      localStorage: dump(localStorage).includes(key),
      sessionStorage: dump(sessionStorage).includes(key),
      queryCache: JSON.stringify(qc?.getQueryCache().getAll().map((q) => q.state) ?? []).includes(key),
      mutationCache: JSON.stringify(qc?.getMutationCache().getAll().map((m) => m.state) ?? []).includes(key),
      dom: document.documentElement.outerHTML.includes(key),
      inputs: [...document.querySelectorAll('input')].some((i) => i.value.includes(key)),
      url: location.href.includes(key),
      requests: (w.__tax0088Requests ?? []).filter((r) => r.body?.includes(key)).map((r) => `${r.method} ${r.path}`),
    }
  }, KEY)
}

test('save, mask, remove a key; the key never stays in the browser', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.goto('/settings?tab=ai')
  await startRecording(page)

  // The mock workspace starts with a demo key; replace it with a new one.
  await expect(page.getByText('Connected')).toBeVisible()
  await page.getByRole('button', { name: 'Replace key' }).click()
  const input = page.getByLabel('OpenAI API key')
  await expect(input).toHaveAttribute('autocomplete', 'off')
  await expect(input).toHaveAttribute('name', 'tax0088-ai-credential')
  await expect(input).toHaveAttribute('type', 'password')
  await input.fill(KEY)
  await page.getByRole('button', { name: 'Save and test' }).click()

  await expect(page.getByLabel('Saved key')).toHaveText('sk-...abcd')
  await expect(page.getByText(/Connection OK/)).toBeVisible()
  await expect(page.getByText('Key saved', { exact: true })).toBeVisible()

  const after = await leftovers(page)
  expect(after).toEqual({ localStorage: false, sessionStorage: false, queryCache: false, mutationCache: false, dom: false, inputs: false, url: false, requests: [] })
  expect((await recorded(page)).some((r) => r.method === 'PUT' && r.path === '/settings/ai/key')).toBe(true)

  // Help link opens OpenAI in a new tab without an opener.
  const link = page.getByRole('link', { name: 'platform.openai.com/api-keys' })
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer')

  // Remove the key: the Popconfirm warns everyone loses AI.
  await page.getByRole('button', { name: 'Remove key' }).click()
  await expect(page.getByText('AI features will stop working for everyone in your workspace.')).toBeVisible()
  await page.getByRole('button', { name: 'Remove key' }).last().click()
  await expect(page.getByText('Not set up')).toBeVisible()
  await expect(page.getByLabel('OpenAI API key')).toHaveValue('')
  expect((await leftovers(page)).requests).toEqual([])
})

test('turning one feature off is saved and hides it', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.goto('/settings?tab=ai')
  await startRecording(page)
  await page.getByRole('switch', { name: 'Note summaries' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('AI settings saved')).toBeVisible()
  const put = (await recorded(page)).find((r) => r.method === 'PUT' && r.path === '/settings/ai')
  expect(JSON.parse(put!.body!)).toMatchObject({ features: { noteSummary: false, assistant: true } })

  await page.goto('/notes/n-welcome')
  await expect(page.getByRole('heading', { name: 'Welcome to Tax0088' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Summarize' })).toHaveCount(0)
})

test('MANAGER: no AI tab, and the URL shows the 403 page', async ({ page }) => {
  await signInAs(page, MANAGER)
  await page.goto('/settings')
  await expect(page.getByRole('tab', { name: 'Workspace' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'AI', exact: true })).toHaveCount(0)
  await page.goto('/settings?tab=ai')
  await expect(page.getByText("You don't have access to this page. Ask an Owner or Admin.")).toBeVisible()
  await expect(page.getByLabel('OpenAI API key')).toHaveCount(0)
})

test('Test connection tests the model selected in the form, even before it is saved', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.goto('/settings?tab=ai')
  await startRecording(page)
  await page.getByLabel('Model').click()
  await page.locator('.ant-select-item-option').filter({ hasText: /^gpt-4o$/ }).click()
  await page.getByRole('button', { name: 'Test connection' }).click()
  await expect(page.getByText(/Connection OK\. gpt-4o answered in \d+ ms\./)).toBeVisible()
  const sent = (await recorded(page)).filter((r) => r.path === '/settings/ai/test')
  expect(sent.map((r) => JSON.parse(r.body!))).toEqual([{ model: 'gpt-4o' }])
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeEnabled()
})

/** A new workspace from self sign-up: AI is not set up there (no key, no model), like a fresh backend tenant. */
async function signUpNewWorkspace(page: Page) {
  await page.goto('/signin')
  await page.evaluate(() => {
    localStorage.clear()
    sessionStorage.clear()
  })
  await page.goto('/signup')
  await page.getByLabel('Full name').fill('New Owner')
  await page.getByLabel('Work email').fill('new.owner@example.com')
  await page.getByLabel('Password').fill('Str0ng!Passw0rd#2026')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/onboarding$/)
  await page.getByText('My own business').click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByLabel('Business name').fill('New Workspace LLC')
  await page.getByRole('button', { name: 'Create workspace' }).click()
  await page.getByRole('button', { name: 'Go to dashboard' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

test('a new workspace: no model, Test connection disabled; a new key gets an auto-picked model and is tested', async ({ page }) => {
  await signUpNewWorkspace(page)
  await page.goto('/settings?tab=ai')
  await expect(page.getByText('Not set up')).toBeVisible()
  const modelField = page.locator('[data-assist="settings.ai.model"]')
  await expect(modelField).toContainText('Choose a model')

  const test = page.getByRole('button', { name: 'Test connection' })
  await expect(test).toBeDisabled()
  await test.locator('xpath=..').hover()
  await expect(page.getByRole('tooltip')).toHaveText('Choose a model first')

  await startRecording(page)
  await page.getByLabel('OpenAI API key').fill(KEY)
  await page.getByRole('button', { name: 'Save and test' }).click()
  await expect(page.getByText(/Connection OK\. gpt-4\.1-mini answered/)).toBeVisible()
  await expect(modelField).toContainText('gpt-4.1-mini')
  const sent = (await recorded(page)).filter((r) => r.path === '/settings/ai/test')
  expect(sent.map((r) => JSON.parse(r.body!))).toEqual([{ model: 'gpt-4.1-mini' }])
  await expect(page.getByRole('button', { name: 'Test connection' })).toBeEnabled()
})
