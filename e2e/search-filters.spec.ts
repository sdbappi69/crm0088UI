import { expect, test } from '@playwright/test'
import { OWNER, signInAs } from './helpers/auth.ts'

/** The shared SearchInput and FilterBar on the lists (UI polish, Task 1). The filters still live in the URL. */

test('list search: one input, debounced into ?q=, Escape clears', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await signInAs(page, OWNER)
  await page.goto('/clients')
  const bar = page.getByRole('search', { name: 'Filter clients' })
  const search = bar.getByLabel('Search clients')
  // No search button glued to the input any more.
  await expect(bar.locator('.ant-input-search-button, .ant-input-search')).toHaveCount(0)
  await search.fill('carter')
  await expect(page).toHaveURL(/[?&]q=carter/)
  await expect(page.getByRole('link', { name: 'Jamie Carter' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Arjun Shah' })).toHaveCount(0)
  await search.press('Escape')
  await expect(search).toHaveValue('')
  await expect(page).not.toHaveURL(/[?&]q=/)
  await expect(page.getByRole('link', { name: 'Arjun Shah' })).toBeVisible()

  // The search box and the filter selects share the control height and the pill radius.
  const box = async (sel: string) => bar.locator(sel).first().evaluate((el) => ({ h: el.getBoundingClientRect().height, r: getComputedStyle(el).borderTopLeftRadius }))
  const s = await box('.app-search')
  const f = await box('.ant-select')
  expect(s.h).toBe(f.h)
  expect(s.r).toBe(f.r)
})

test('filters that do not fit go behind More filters, with a count of the active ones', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await signInAs(page, OWNER)
  const year = new Date().getFullYear()
  await page.goto(`/clients?year=${year}`)
  const bar = page.getByRole('search', { name: 'Filter clients' })
  const more = bar.getByRole('button', { name: /More filters/ })
  await expect(more).toBeVisible()
  await expect(more).toContainText('1')
  // The filters stay on one row with the search, and New client sits in the page header, not in the bar.
  const tops = await bar.locator('.app-filterbar-search, .app-filterbar-item, [data-more]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)))
  expect(new Set(tops).size).toBe(1)
  await expect(bar.getByRole('button', { name: /New client/ })).toHaveCount(0)
  await expect(page.locator('.app-page-header').getByRole('button', { name: /New client/ })).toBeVisible()

  await more.click()
  const panel = page.getByRole('group', { name: 'More filter clients' })
  await expect(panel.getByLabel('Tag')).toBeVisible()
  await panel.getByLabel('Tag').fill('returning')
  await panel.getByLabel('Tag').press('Enter')
  await expect(page).toHaveURL(/[?&]tag=returning/)
  await expect(page).toHaveURL(new RegExp(`[?&]year=${year}`))
  await expect(bar.getByRole('button', { name: /More filters/ })).toContainText('2')

  await bar.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page).toHaveURL(/\/clients$/)
})

test('on a phone the search is full width and the filters open in a drawer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signInAs(page, OWNER)
  await page.goto('/clients')
  const bar = page.getByRole('search', { name: 'Filter clients' })
  const search = bar.getByLabel('Search clients')
  const [b, s] = await Promise.all([bar.boundingBox(), search.locator('xpath=ancestor::*[contains(@class,"app-search")][1]').boundingBox()])
  expect(s!.width).toBeGreaterThan(b!.width - 40)
  await bar.getByRole('button', { name: /Filters$/ }).click()
  const drawer = page.getByRole('dialog', { name: 'Filter clients' })
  await expect(drawer.getByLabel('Status')).toBeVisible()
  await expect(drawer.getByLabel('Tag')).toBeVisible()
})

test('sign-in links to the firm sign-up placeholder', async ({ page }) => {
  await page.goto('/signin')
  await page.evaluate(() => localStorage.clear())
  await page.goto('/signin')
  await expect(page.getByLabel('Email', { exact: true })).toBeFocused()
  await expect(page.getByRole('button', { name: /Continue with Microsoft/ })).toBeDisabled()
  await page.getByRole('link', { name: 'Create your firm account' }).click()
  await expect(page).toHaveURL(/\/signup$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Create your firm account' })).toBeVisible()
  await expect(page.getByText('Coming soon')).toBeVisible()
  await page.getByRole('link', { name: 'Back to sign in' }).click()
  await expect(page).toHaveURL(/\/signin$/)
})
