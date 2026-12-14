import { expect, test } from '@playwright/test'
import { CASEWORKER, OWNER, signInAs } from './helpers/auth.ts'

/** The chart dashboard: every chart renders from the insights data, marks navigate, and the table view works by keyboard. */
const FIRM = ['Throughput', 'On time', 'Return pipeline', 'Service mix', 'Documents received', 'Clients', 'Deadlines, next 14 days', 'Workload']
const MINE = ['My tasks by status', 'Completed per week', 'Due in the next 14 days', 'On time']

test('Firm view renders every chart with a sentence built from the data', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.goto('/dashboard')
  for (const title of FIRM) {
    const card = page.getByRole('region', { name: title, exact: true })
    await expect(card, title).toBeVisible()
    await expect(card.getByRole('img').first(), title).toHaveAttribute('aria-label', /\d/)
  }
  // Tiles carry the trend line next to the figure.
  await expect(page.locator('.app-stat .app-sparkline')).not.toHaveCount(0)
})

test('My work renders the personal charts', async ({ page }) => {
  await signInAs(page, CASEWORKER)
  await page.goto('/dashboard')
  await expect(page.getByText('Completed (8 weeks)')).toBeVisible()
  for (const title of MINE) {
    const card = page.getByRole('region', { name: title, exact: true })
    await expect(card, title).toBeVisible()
    await expect(card.locator('svg[role="img"], .app-empty').first(), title).toBeVisible()
  }
})

test('a pipeline bar opens the engagements in that phase', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.goto('/dashboard')
  const pipeline = page.getByRole('region', { name: 'Return pipeline' })
  await pipeline.getByRole('link', { name: /^Preparing: \d+/ }).click()
  await expect(page).toHaveURL(/\/engagements\?status=IN_PROGRESS/)
})

test('the Chart | Table switch works with the keyboard', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.goto('/dashboard')
  const card = page.getByRole('region', { name: 'Throughput' })
  await expect(card.getByRole('img').first()).toBeVisible()
  await card.getByRole('radio', { name: 'Chart' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(card.getByRole('table')).toBeVisible()
  await expect(card.getByRole('columnheader', { name: 'Engagements opened' })).toBeVisible()
  await expect(card.locator('svg[role="img"]')).toHaveCount(0)
  await page.keyboard.press('ArrowLeft')
  await expect(card.locator('svg[role="img"]')).toBeVisible()
  // Focus on a mark shows its tooltip.
  await card.locator('.app-chart-hit').last().focus()
  await expect(card.getByRole('tooltip')).toBeVisible()
})
