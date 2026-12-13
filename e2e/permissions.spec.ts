import { expect, test } from '@playwright/test'
import { ADMIN, ASSOCIATE, CASEWORKER, INTERN, OWNER, signInAs, SUPERVISOR } from './helpers/auth.ts'

/**
 * Menus and settings tabs per demo role (mock mode). Expected values follow the default matrix of the shared
 * contract (RolePermissions.java, mirrored in src/mocks/permissions.ts).
 */
const FORBIDDEN = "You don't have access to this page. Ask your firm administrator."
const ALL = ['Dashboard', 'Clients', 'Engagements', 'My Tasks', 'Documents', 'Messages', 'Document Requests', 'E-Signatures', 'Onboarding', 'Employees', 'Notifications', 'Settings']

const ROLES: { email: string; role: string; hidden: string[]; tabs?: string[]; noTabs?: string[] }[] = [
  { email: OWNER, role: 'Firm owner', hidden: [], tabs: ['Firm', 'Roles', 'Audit log', 'Support access'] },
  { email: ADMIN, role: 'Office administrator', hidden: [], tabs: ['Firm', 'Audit log'], noTabs: ['roles', 'support'] },
  { email: SUPERVISOR, role: 'Supervisor', hidden: ['Onboarding', 'Employees'], tabs: ['Folder templates', 'Audit log'], noTabs: ['firm', 'roles'] },
  { email: CASEWORKER, role: 'Caseworker', hidden: ['Onboarding', 'Employees', 'Settings'], noTabs: ['firm', 'audit'] },
  { email: ASSOCIATE, role: 'Associate', hidden: ['E-Signatures', 'Onboarding', 'Employees', 'Settings'], noTabs: ['firm'] },
  { email: INTERN, role: 'Intern', hidden: ['E-Signatures', 'Onboarding', 'Employees', 'Settings'], noTabs: ['firm'] },
]

for (const r of ROLES) {
  test(`${r.role}: menu and settings tabs match the matrix`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'the side menu is a drawer on phones')
    await signInAs(page, r.email)
    const menu = page.getByRole('menu', { name: 'Main menu' })
    const visible = ALL.filter((i) => !r.hidden.includes(i))
    await expect(menu.getByRole('menuitem')).toHaveText(visible)
    for (const tab of r.tabs ?? []) {
      await page.goto('/settings')
      await expect(page.getByRole('tab', { name: tab, exact: true })).toBeVisible()
    }
    for (const tab of r.noTabs ?? []) {
      await page.goto(`/settings?tab=${tab}`)
      await expect(page.getByText(FORBIDDEN), tab).toBeVisible()
    }
    if (r.hidden.includes('Employees')) {
      await page.goto('/employees')
      await expect(page.getByText(FORBIDDEN)).toBeVisible()
    }
  })
}
