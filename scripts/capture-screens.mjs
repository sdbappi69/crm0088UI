#!/usr/bin/env node
/**
 * Captures the design review screen set in mock mode: staff screens at 1440x900 and portal home at 375x812, each in
 * light and dark (the theme follows the emulated system setting, the default preference).
 *
 *   node scripts/capture-screens.mjs <base-url> <out-dir> [set]
 *
 * set: review (default, the screen set above) or polish (sign-in, dashboard, Clients and the New client modal).
 *
 * Start a mock-mode server first, for example: npx vite --port 5190 --strictPort
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const [base = 'http://localhost:5190', out = 'docs/design/after', set = 'review'] = process.argv.slice(2)
const polish = set === 'polish'
mkdirSync(out, { recursive: true })

const STAFF = polish ? [['dashboard', '/dashboard'], ['clients', '/clients']] : [
  ['dashboard', '/dashboard'],
  ['clients', '/clients'],
  ['client-profile', '/clients/c-jamie'],
  ['documents', '/documents'],
  ['engagements', '/engagements'],
  ['settings-firm', '/settings?tab=firm'],
]

async function signIn(page, email) {
  await page.goto(`${base}/signin`)
  await page.evaluate(() => {
    localStorage.clear()
    sessionStorage.clear()
  })
  await page.goto(`${base}/signin`)
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL(/\/(dashboard|portal)$/, { timeout: 30_000 })
}

async function settle(page) {
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(600)
}

const browser = await chromium.launch()
for (const scheme of ['light', 'dark']) {
  const desk = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: scheme })
  const page = await desk.newPage()
  await page.goto(`${base}/signin`)
  await page.evaluate(() => localStorage.clear())
  await page.goto(`${base}/signin`)
  await settle(page)
  await page.screenshot({ path: join(out, `signin-${scheme}.png`) })
  await signIn(page, 'owner@demo.local')
  for (const [name, path] of STAFF) {
    await page.goto(`${base}${path}`)
    await settle(page)
    await page.screenshot({ path: join(out, `${name}-${scheme}.png`) })
  }
  if (polish) {
    await page.goto(`${base}/clients`)
    await settle(page)
    await page.getByRole('button', { name: /New client/ }).first().click()
    await page.getByRole('dialog').waitFor()
    await settle(page)
    await page.screenshot({ path: join(out, `modal-new-client-${scheme}.png`) })
  }
  await desk.close()
  if (polish) continue

  const phone = await browser.newContext({ viewport: { width: 375, height: 812 }, colorScheme: scheme, isMobile: true, hasTouch: true })
  const p2 = await phone.newPage()
  await signIn(p2, 'client@demo.local')
  await settle(p2)
  await p2.screenshot({ path: join(out, `portal-home-375-${scheme}.png`) })
  await phone.close()
}
await browser.close()
console.log(`Saved screenshots to ${out}`)
