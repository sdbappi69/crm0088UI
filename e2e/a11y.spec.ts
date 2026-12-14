import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { DESKTOP, openScreen, PHONE, reduceTransparency, SCREENS } from './helpers/screens.ts'

/**
 * WCAG 2.2 AA with axe on the redesigned screens, light and dark, with the glass layer and again with Reduce
 * transparency on (solid surfaces). No rule is disabled and nothing is excluded: every finding counts. Runs against
 * the mock-mode dev server, the only one that has /dev/style-guide.
 */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

const VARIANTS = (['light', 'dark'] as const).flatMap((theme) => [false, true].map((solid) => ({ theme, solid })))

for (const { theme, solid } of VARIANTS) {
  for (const s of SCREENS) {
    test(`${s.name} has no WCAG A/AA violations (${theme}${solid ? ', reduced transparency' : ''})`, async ({ page }) => {
      test.setTimeout(90_000)
      if (solid) await reduceTransparency(page)
      await page.setViewportSize(s.phone ? PHONE : DESKTOP)
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
      await openScreen(page, s)
      const r = await new AxeBuilder({ page }).withTags(TAGS).analyze()
      const found = r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 4).map((n) => `${n.target.join(' ')} ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`).join(' | ')}`)
      if (solid) await expect(page.locator('html')).toHaveAttribute('data-transparency', 'reduce')
      expect(found).toEqual([])
    })
  }
}
