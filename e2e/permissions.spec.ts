import { expect, test } from '@playwright/test'
import { ADMIN, MANAGER, OWNER, signInAs, VIEWER } from './helpers/auth.ts'

/**
 * Permissions in the UI, per demo role (mock mode). Expected values follow the backend matrix
 * (RolePermissions.java, copied in src/mocks/permissions.ts).
 */

const FORBIDDEN = "You don't have access to this page. Ask an Owner or Admin."

const ROLES = [
  { email: OWNER, role: 'OWNER', newNote: true, tabs: { team: true, audit: true, ai: true } },
  { email: ADMIN, role: 'ADMIN', newNote: true, tabs: { team: true, audit: true, ai: true } },
  { email: MANAGER, role: 'MANAGER', newNote: true, tabs: { team: false, audit: false, ai: false } },
  { email: VIEWER, role: 'VIEWER', newNote: false, tabs: { team: false, audit: false, ai: false } },
]

for (const r of ROLES) {
  test(`${r.role}: menu, buttons and settings tabs match the matrix`, async ({ page }) => {
    await signInAs(page, r.email)
    const menu = page.locator('.ant-layout-sider')
    for (const item of ['Dashboard', 'Notes', 'Settings']) await expect(menu.getByRole('menuitem', { name: item })).toBeVisible()

    await page.goto('/notes')
    const newNote = page.getByRole('button', { name: 'New note' })
    if (r.newNote) await expect(newNote).toBeEnabled()
    else await expect(newNote).toBeDisabled()

    await page.goto('/settings')
    await expect(page.getByRole('tab', { name: 'Workspace' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Users & roles' })).toHaveCount(r.tabs.team ? 1 : 0)
    await expect(page.getByRole('tab', { name: 'Audit log' })).toHaveCount(r.tabs.audit ? 1 : 0)
    await expect(page.getByRole('tab', { name: 'AI', exact: true })).toHaveCount(r.tabs.ai ? 1 : 0)
    for (const tab of ['team', 'audit', 'ai'] as const) {
      if (r.tabs[tab]) continue
      await page.goto(`/settings?tab=${tab}`)
      await expect(page.getByText(FORBIDDEN), tab).toBeVisible()
    }
  })
}

test('ADMIN: invites a teammate, changes the role, cannot touch the Owner, then removes the teammate', async ({ page }) => {
  await signInAs(page, ADMIN)
  await page.goto('/settings?tab=team')
  await expect(page.getByText('owner@tax0088.test')).toBeVisible()
  // An Admin cannot change or remove the Owner: the Owner row shows a plain tag.
  const ownerRow = page.locator('.ant-table-row', { hasText: 'owner@tax0088.test' })
  await expect(ownerRow.getByRole('combobox')).toHaveCount(0)
  await expect(ownerRow.getByRole('button', { name: 'Remove' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Invite user' }).click()
  const dialog = page.getByRole('dialog', { name: 'Invite user' })
  await dialog.getByLabel('Name').fill('Riley Park')
  await dialog.getByLabel('Email').fill('riley@example.com')
  await dialog.getByRole('button', { name: 'Send invite' }).click()
  const row = page.locator('.ant-table-row', { hasText: 'riley@example.com' })
  await expect(row).toBeVisible()

  await row.getByRole('combobox', { name: 'Role for Riley Park' }).click()
  await page.locator('.ant-select-item-option', { hasText: 'Viewer' }).click()
  await expect(page.getByText('Riley Park is now Viewer.')).toBeVisible()

  await row.getByRole('button', { name: 'Remove' }).click()
  await page.getByRole('button', { name: 'Remove' }).last().click()
  await expect(row).toHaveCount(0)

  await page.getByRole('tab', { name: 'Audit log' }).click()
  for (const action of ['USER_INVITED', 'USER_ROLE_CHANGED', 'USER_REMOVED']) await expect(page.getByText(action, { exact: true })).toBeVisible()
})
