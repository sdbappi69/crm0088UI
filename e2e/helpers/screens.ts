import { expect, type Page } from '@playwright/test'
import { CLIENT, OWNER, signInAs } from './auth.ts'

/** The screens the design is checked on (axe and visual regression), per the Tidewater redesign. */
export interface Screen {
  name: string
  path: string
  /** Signed-in user; none for public screens. */
  user?: string
  /** Phone width (375 x 812) instead of 1440 x 900. */
  phone?: boolean
  /** Steps after the page loads (for screens reached by a click). */
  open?: (page: Page) => Promise<void>
}

export const SCREENS: Screen[] = [
  { name: 'signin', path: '/signin' },
  { name: 'dashboard', path: '/dashboard', user: OWNER },
  { name: 'clients', path: '/clients', user: OWNER },
  { name: 'client-profile', path: '/clients/c-jamie', user: OWNER },
  { name: 'documents', path: '/documents?clientId=c-jamie', user: OWNER },
  { name: 'engagements', path: '/engagements', user: OWNER },
  {
    name: 'engagement-detail',
    path: '/engagements',
    user: OWNER,
    open: async (page) => {
      await page.locator('.ant-table-row a').first().click()
      await expect(page.getByTestId('eng-status')).toBeVisible()
    },
  },
  { name: 'settings-firm', path: '/settings?tab=firm', user: OWNER },
  // My Tasks is empty for the owner in the demo data: the empty state screen.
  { name: 'empty-tasks', path: '/tasks', user: OWNER },
  { name: 'style-guide', path: '/dev/style-guide', user: OWNER },
  { name: 'portal-home-375', path: '/portal', user: CLIENT, phone: true },
]

export const PHONE = { width: 375, height: 812 }
export const DESKTOP = { width: 1440, height: 900 }

/** Signs in (or out), opens the screen and waits until data, fonts and images settle. */
export async function openScreen(page: Page, s: Screen) {
  if (s.user) await signInAs(page, s.user)
  else {
    await page.goto('/signin')
    await page.evaluate(() => localStorage.clear())
  }
  await page.goto(s.path)
  await page.waitForLoadState('networkidle')
  if (s.open) {
    await s.open(page)
    await page.waitForLoadState('networkidle')
  }
  await page.evaluate(() => document.fonts.ready)
  await expect(page.locator('.ant-skeleton, .ant-spin-spinning')).toHaveCount(0, { timeout: 15_000 })
}
