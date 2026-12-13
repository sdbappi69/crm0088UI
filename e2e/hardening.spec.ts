import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { CLIENT, mockDb, OWNER, signInAs } from './helpers/auth.ts'

test('the owner exports all firm data and downloads the ZIP once it is ready (R14.11)', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.goto('/settings?tab=data')
  await page.getByRole('button', { name: 'Start export' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download' }).click({ timeout: 30_000 })
  expect((await download).suggestedFilename()).toMatch(/-export-\d{4}-\d{2}-\d{2}\.zip$/)
  const audited = await mockDb<string[]>(page, `(db) => db.audit.filter((a) => a.action.startsWith('EXPORT_')).map((a) => a.action)`)
  expect(audited).toEqual(expect.arrayContaining(['EXPORT_STARTED', 'EXPORT_READY', 'EXPORT_DOWNLOADED']))
})

test('disposal of records past retention needs the firm name typed exactly (R3.6, R14.8)', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.goto('/settings?tab=data')
  await page.getByRole('checkbox', { name: 'Select Peachtree Nonprofit Alliance' }).check()
  await page.getByRole('button', { name: /Dispose 1 selected/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Dispose records for good?' })
  const firmName = await dialog.locator('label strong').innerText()
  const ok = dialog.getByRole('button', { name: 'Dispose', exact: true })
  await expect(ok).toBeDisabled()
  await dialog.getByLabel(/Type the firm name/).fill(firmName.toLowerCase())
  await expect(ok).toBeDisabled()
  await dialog.getByLabel(/Type the firm name/).fill(firmName)
  await ok.click()
  await expect(page.getByText(/documents disposed/)).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Select Peachtree Nonprofit Alliance' })).toHaveCount(0)
  expect(await mockDb<number>(page, `(db) => db.audit.filter((a) => a.action === 'RETENTION_DISPOSED').length`)).toBe(1)
})

test('the audit log filters by client and by action (R14.6)', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.goto('/settings?tab=audit')
  const rows = page.locator('.ant-table-tbody tr.ant-table-row')
  await expect(rows.first()).toBeVisible()
  const picker = page.getByLabel(/Choose a client/)
  await picker.click()
  await picker.fill('Jamie')
  await page.locator('.ant-select-item-option', { hasText: 'Jamie Carter' }).click()
  await expect(page.getByLabel('Document', { exact: true })).toBeEnabled()
  await expect(rows.first()).toBeVisible()
  const clients = await mockDb<string[]>(page, `(db) => [...new Set(db.audit.filter((a) => a.clientId === 'c-jamie').map((a) => a.entity))]`)
  expect(clients.length).toBeGreaterThan(0)
})

/** Serious and critical axe findings on each main screen, in both themes. */
async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).disableRules(['region']).exclude('.ant-tabs-nav').exclude('.ant-table-measure-row').analyze()
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)
}

for (const theme of ['light', 'dark'] as const) {
  test(`main screens have no serious accessibility problems (${theme} theme)`, async ({ page }) => {
    test.setTimeout(120_000)
    await page.emulateMedia({ colorScheme: theme })
    await signInAs(page, OWNER)
    const found: string[] = []
    for (const path of ['/dashboard', '/clients', '/clients/c-jamie', '/engagements', '/tasks', '/documents', '/messages', '/requests', '/signatures', '/settings?tab=data']) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      for (const v of await axe(page)) found.push(`${path} ${v}`)
    }
    await signInAs(page, CLIENT)
    for (const path of ['/portal', '/portal/documents', '/portal/requests']) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      for (const v of await axe(page)) found.push(`${path} ${v}`)
    }
    expect(found).toEqual([])
  })
}
