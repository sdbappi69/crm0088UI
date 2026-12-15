import { expect, test } from '@playwright/test'
import { CLIENT, HARBOR_OWNER, OWNER, PLATFORM, signInAs, signOut } from './helpers/auth.ts'

/** Milestone 1: routing by kind, firm isolation, support sessions, employees, roles, terminology, idle timeout. */

test('a client lands in the portal and cannot open staff pages', async ({ page }) => {
  await signInAs(page, CLIENT)
  await expect(page.getByLabel('Portal menu').first()).toBeVisible()
  await page.goto('/dashboard')
  await expect(page).toHaveURL(/\/portal$/)
  await page.goto('/settings')
  await expect(page).toHaveURL(/\/portal$/)
})

test('the platform administrator sees firms, enters one with a grant, and leaves', async ({ page, isMobile }) => {
  await signInAs(page, PLATFORM)
  const harbor = page.locator('.ant-table-row', { hasText: 'Harbor Law Group' })
  const prime = page.locator('.ant-table-row', { hasText: 'Prime Point' })
  await expect(prime.getByRole('button', { name: 'Enter firm' })).toBeDisabled()
  await harbor.getByRole('button', { name: 'Enter firm' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByText(/Support session in Harbor Law Group/)).toBeVisible()
  if (!isMobile) await expect(page.getByRole('menu', { name: 'Main menu' }).getByRole('menuitem', { name: 'Matters' })).toBeVisible()
  await page.getByRole('button', { name: 'Leave firm' }).click()
  await expect(page).toHaveURL(/\/platform$/)
})

test('firms are isolated: the second firm sees only its own people', async ({ page }) => {
  await signInAs(page, HARBOR_OWNER)
  await page.goto('/employees')
  await expect(page.getByText('owner@harbor.local')).toBeVisible()
  await expect(page.getByText('owner@demo.local')).toHaveCount(0)
})

test('the owner invites an employee with two roles, then suspends them with a reason', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.goto('/employees')
  await page.getByRole('button', { name: 'Invite employee' }).click()
  const dialog = page.getByRole('dialog', { name: 'Invite an employee' })
  await dialog.getByLabel('Email').fill('riley.park@example.com')
  await dialog.getByLabel('Full name').fill('Riley Park')
  await dialog.getByLabel('Roles').click()
  await page.locator('.ant-select-item-option', { hasText: 'Associate' }).click()
  await page.locator('.ant-select-item-option', { hasText: 'Intern' }).click()
  await page.keyboard.press('Escape')
  await dialog.getByRole('button', { name: 'Send invitation' }).click()
  const row = page.locator('.ant-table-row', { hasText: 'riley.park@example.com' })
  await expect(row).toContainText('Invited')
  await expect(row).toContainText('Associate')
  await expect(row).toContainText('Intern')

  await page.getByRole('link', { name: 'Riley Park' }).click()
  await page.getByRole('button', { name: 'Deactivate' }).click()
  const confirm = page.getByRole('dialog', { name: 'Deactivate Riley Park?' })
  await confirm.getByRole('button', { name: 'Deactivate' }).click()
  await expect(confirm.getByText('Enter a reason')).toBeVisible()
  await confirm.getByLabel('Reason').fill('Left the firm')
  await confirm.getByRole('button', { name: 'Deactivate' }).click()
  await expect(page.getByText('Deactivated').first()).toBeVisible()

  await page.goto('/settings?tab=audit')
  await expect(page.getByText('Employee status changed').first()).toBeVisible()
})

test('the roles matrix saves a change and keeps the owner able to manage roles', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the matrix is a wide table meant for desktop')
  await signInAs(page, OWNER)
  await page.goto('/settings?tab=roles')
  const box = page.getByRole('checkbox', { name: 'Intern: download documents' })
  await expect(box).not.toBeChecked()
  await box.check()
  await page.getByRole('button', { name: /Save \(1\)/ }).click()
  await expect(page.getByText(/Roles saved/)).toBeVisible()
  await page.reload()
  await expect(page.getByRole('checkbox', { name: 'Intern: download documents' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Firm owner: manage roles' })).toBeDisabled()
})

test('changing the industry changes the words in the menu (D8)', async ({ page, isMobile }) => {
  test.skip(isMobile, 'checks the desktop side menu')
  await signInAs(page, OWNER)
  await page.goto('/settings?tab=firm')
  await expect(page.getByText('Dashboard, Clients, Engagements, My Tasks')).toBeVisible()
  await page.getByLabel('Industry').click()
  await page.locator('.ant-select-item-option', { hasText: 'Law firm' }).click()
  await expect(page.getByText('Dashboard, Clients, Matters, My Tasks')).toBeVisible()
  await page.getByRole('button', { name: 'Save firm settings' }).click()
  await expect(page.getByRole('menu', { name: 'Main menu' }).getByRole('menuitem', { name: 'Matters' })).toBeVisible()
})

test('idle timeout warns a minute early and signs out (R14.4)', async ({ page }) => {
  await page.clock.install()
  await signInAs(page, OWNER)
  // The shell (and its idle timer) must be up before time jumps.
  await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening)/ })).toBeVisible()
  await page.mouse.move(10, 10)
  await page.clock.fastForward('14:01')
  const dialog = page.getByRole('dialog', { name: /Are you still there/ })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Stay signed in' }).click()
  await expect(dialog).toBeHidden()
  await page.clock.fastForward('15:01')
  await expect(page).toHaveURL(/\/signin$/)
  await expect(page.getByText('You were signed out after 15 minutes without activity.')).toBeVisible()
})

test('signing out clears the session', async ({ page }) => {
  await signInAs(page, OWNER)
  await signOut(page)
  await page.goto('/employees')
  await expect(page).toHaveURL(/\/signin$/)
})
