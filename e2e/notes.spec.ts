import { expect, test } from '@playwright/test'
import { OWNER, signInAs, VIEWER } from './helpers/auth.ts'

/** Notes, the example module (mock mode): list, search, create, edit, delete and permission gating. */

test('OWNER: write, find, edit and delete a note', async ({ page, isMobile }) => {
  await signInAs(page, OWNER)
  await page.goto('/notes')
  await expect(page.getByRole('heading', { name: 'Notes' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Welcome to Tax0088' })).toBeVisible()

  // Create
  await page.getByRole('button', { name: 'New note' }).click()
  await expect(page).toHaveURL(/\/notes\/new$/)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Enter a title')).toBeVisible()
  await page.getByLabel('Title', { exact: true }).fill('Quarterly plan')
  await page.getByRole('textbox', { name: /^Text/ }).fill('Ship the seed. Then build on it.')
  await page.getByLabel('Tags').fill('planning')
  await page.getByLabel('Tags').press('Enter')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page).toHaveURL(/\/notes\/n-\d+$/)
  await expect(page.getByRole('heading', { name: 'Quarterly plan' })).toBeVisible()
  await expect(page.getByText('Ship the seed. Then build on it.')).toBeVisible()
  await expect(page.getByText('planning', { exact: true })).toBeVisible()

  // Search finds it by tag; the search lives in the URL.
  await page.goto('/notes')
  await page.getByLabel('Search notes', { exact: true }).fill('planning')
  await page.getByLabel('Search notes', { exact: true }).press('Enter')
  await expect(page).toHaveURL(/\/notes\?q=planning$/)
  await expect(page.locator('.ant-table-row')).toHaveCount(1)
  await page.getByRole('link', { name: 'Quarterly plan' }).click()
  await expect(page).toHaveURL(/\/notes\/n-\d+$/)

  // Edit
  await page.getByRole('button', { name: 'Edit' }).click()
  await expect(page).toHaveURL(/\/edit$/)
  await page.getByLabel('Title', { exact: true }).fill('Quarterly plan v2')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: 'Quarterly plan v2' })).toBeVisible()

  // Delete
  await page.getByRole('button', { name: /Delete$/ }).click()
  await page.locator('.ant-popconfirm').getByRole('button', { name: 'Delete' }).click()
  await expect(page).toHaveURL(/\/notes$/)
  await expect(page.getByRole('link', { name: 'Quarterly plan v2' })).toHaveCount(0)

  // Every change is in the audit log (desktop only: the table is wide).
  if (!isMobile) {
    await page.goto('/settings?tab=audit')
    for (const action of ['NOTE_CREATED', 'NOTE_UPDATED', 'NOTE_DELETED']) await expect(page.getByText(action, { exact: true })).toBeVisible()
  }
})

test('VIEWER: reads notes, edit controls are disabled and edit URLs show 403', async ({ page }) => {
  await signInAs(page, VIEWER)
  await page.goto('/notes')
  await expect(page.getByRole('link', { name: 'Welcome to Tax0088' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'New note' })).toBeDisabled()
  await page.locator('[data-needs-permission="NOTES_EDIT"]').first().hover()
  await expect(page.getByRole('tooltip')).toContainText('Owner, Admin or Manager')

  await page.getByRole('link', { name: 'Welcome to Tax0088' }).click()
  await expect(page).toHaveURL(/\/notes\/n-welcome$/)
  await expect(page.getByRole('heading', { name: 'Welcome to Tax0088' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Edit$/ })).toBeDisabled()
  await expect(page.getByRole('button', { name: /Delete$/ })).toBeDisabled()

  for (const url of ['/notes/new', '/notes/n-welcome/edit']) {
    await page.goto(url)
    await expect(page.getByText("You don't have access to this page. Ask an Owner or Admin."), url).toBeVisible()
    await expect(page.getByLabel('Title', { exact: true })).toHaveCount(0)
  }
})
