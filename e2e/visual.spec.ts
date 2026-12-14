import { expect, test } from '@playwright/test'
import { DESKTOP, openScreen, PHONE, SCREENS } from './helpers/screens.ts'

/**
 * Visual regression (npm run test:visual). Baselines are per OS (the -darwin suffix): another platform needs its
 * own, made with npm run test:visual:update. Deterministic: mock data, a fixed clock, no animations, fonts loaded.
 */
const NOW = new Date('2026-12-14T10:00:00')
const SIGNIN_PHONE = { name: 'signin-375', path: '/signin', phone: true }

for (const theme of ['light', 'dark'] as const) {
  for (const s of [...SCREENS, SIGNIN_PHONE]) {
    test(`${s.name} (${theme})`, async ({ page }) => {
      test.setTimeout(90_000)
      await page.clock.setFixedTime(NOW)
      await page.setViewportSize(s.phone ? PHONE : DESKTOP)
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
      await openScreen(page, s)
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`${s.name}-${theme}.png`, {
        animations: 'disabled',
        caret: 'hide',
        maxDiffPixelRatio: 0.01,
        // The style guide shows the live contrast text, which is stable; nothing here is truly dynamic but the bell count.
        mask: [page.locator('.app-bell-count, .ant-badge-count')],
      })
    })
  }
}
