import { expect, type Page } from '@playwright/test'
import { CASEWORKER, CLIENT, OWNER, signInAs } from './auth.ts'

/** The screens the design is checked on (axe and visual regression), per the Tidewater redesign. */
export interface Screen {
  name: string
  path: string
  /** Signed-in user; none for public screens. */
  user?: string
  /** Phone width (375 x 812) instead of 1440 x 900. */
  phone?: boolean
  /** Another viewport (the dashboard at 390 x 844). */
  size?: { width: number; height: number }
  /** Steps after the page loads (for screens reached by a click). */
  open?: (page: Page) => Promise<void>
}

export const SCREENS: Screen[] = [
  { name: 'signin', path: '/signin' },
  { name: 'signup', path: '/signup' },
  { name: 'dashboard', path: '/dashboard', user: OWNER },
  // My work, as a caseworker (no firm view), and both dashboard views on a 390 px phone.
  { name: 'dashboard-me', path: '/dashboard', user: CASEWORKER },
  { name: 'dashboard-390', path: '/dashboard', user: OWNER, size: { width: 390, height: 844 } },
  { name: 'dashboard-me-390', path: '/dashboard', user: CASEWORKER, size: { width: 390, height: 844 } },
  { name: 'clients', path: '/clients', user: OWNER },
  {
    name: 'new-client-drawer',
    path: '/clients',
    user: OWNER,
    open: async (page) => {
      await page.getByRole('button', { name: /New client/ }).click()
      await expect(page.getByRole('dialog', { name: 'New client' })).toBeVisible()
      // Let the drawer finish sliding in.
      await page.waitForTimeout(400)
    },
  },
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

/**
 * Emulates the system "Reduce transparency" setting (Playwright has no emulateMedia option for it): matchMedia
 * answers true for prefers-reduced-transparency, so index.html and ThemeProvider take their real code path.
 */
export const reduceTransparency = (page: Page) =>
  page.addInitScript(() => {
    const real = window.matchMedia.bind(window)
    window.matchMedia = (q: string) => {
      const m = real(q)
      if (!q.includes('prefers-reduced-transparency')) return m
      const noop = () => undefined
      return { matches: true, media: q, onchange: null, addEventListener: noop, removeEventListener: noop, addListener: noop, removeListener: noop, dispatchEvent: () => false } as MediaQueryList
    }
  })

export const PHONE = { width: 375, height: 812 }
export const DESKTOP = { width: 1440, height: 900 }
export const viewportOf = (s: Screen) => s.size ?? (s.phone ? PHONE : DESKTOP)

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
  await expect(page.locator('.ant-skeleton, .ant-spin-spinning, .app-chart-skel:not(.p-sg-static .app-chart-skel)')).toHaveCount(0, { timeout: 15_000 })
}
