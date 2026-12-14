import { expect, test, type Page } from '@playwright/test'
import { CLIENT, signInAs } from './helpers/auth.ts'

// R6.8: every portal screen works on a 375 px phone.
test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })

async function noSideScroll(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(over, 'page scrolls sideways').toBeLessThanOrEqual(1)
}

const SCREENS: [string, RegExp | string][] = [
  ['/portal', /Hello, Jamie/],
  ['/portal/documents', 'Documents'],
  ['/portal/requests', 'Requests'],
  ['/portal/messages', 'Messages'],
  ['/portal/signatures', 'Signatures'],
  ['/portal/profile', 'Profile'],
]

test('every portal screen fits a 375 px screen and uses the bottom menu', async ({ page }) => {
  await signInAs(page, CLIENT)
  for (const [path, heading] of SCREENS) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Portal menu' })).toBeVisible()
    await noSideScroll(page)
  }
})

test('on a phone the client opens a document, reads a request and opens the signing screen', async ({ page }) => {
  await signInAs(page, CLIENT)
  await page.getByRole('navigation', { name: 'Portal menu' }).getByRole('button', { name: /Documents/ }).click()
  await expect(page).toHaveURL(/\/portal\/documents$/)
  await page.locator('.ant-list-item').first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await noSideScroll(page)
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()

  await page.goto('/portal/requests')
  await expect(page.locator('.ant-card').first()).toBeVisible()
  await noSideScroll(page)

  await page.goto('/portal/signatures')
  await page.getByText(/Form 8879/).first().click()
  await expect(page.getByTestId('esign-consent')).toBeVisible()
  await noSideScroll(page)
  await page.getByText('I agree to sign electronically').click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Draw your signature' }).click()
  const pad = page.getByTestId('signature-pad')
  const b = (await pad.boundingBox())!
  await page.mouse.move(b.x + 20, b.y + 80)
  await page.mouse.down()
  for (let i = 1; i <= 8; i++) await page.mouse.move(b.x + 20 + i * 30, b.y + 80 + (i % 2 ? -25 : 25))
  await page.mouse.up()
  await page.getByRole('button', { name: 'Use this' }).click()
  await expect(page.getByRole('img', { name: 'Your signature' })).toBeVisible()
  await noSideScroll(page)
})
