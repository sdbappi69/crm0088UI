import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'
import { ASSOCIATE, CLIENT, OWNER, signInAs } from './helpers/auth.ts'

const fixture = (name: string) => path.join(import.meta.dirname, 'fixtures', name)
const YEAR = String(new Date().getUTCFullYear())

/** Reads the mock store in the page (dev and e2e builds only). */
const mockDb = <T,>(page: Page, fn: string) => page.evaluate((src) => new Function('db', `return (${src})(db)`)((window as unknown as { __tax0088MockDb: () => unknown }).__tax0088MockDb()), fn) as Promise<T>

test('an individual client is created with a masked SSN and gets the default folders (R2.1, R2.3, R4.2)', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.goto('/clients')
  await page.getByRole('button', { name: /New client/ }).click()
  const drawer = page.getByRole('dialog', { name: 'New client' })
  await drawer.getByLabel('First name').fill('Morgan')
  await drawer.getByLabel('Last name').fill('Ellis')
  await drawer.getByLabel('SSN').fill('123')
  await drawer.getByRole('button', { name: 'Create client' }).click()
  await expect(drawer.getByText('An SSN has 9 digits')).toBeVisible()
  await drawer.getByLabel('SSN').fill('123456789')
  await drawer.getByRole('button', { name: 'Create client' }).click()

  await expect(page).toHaveURL(/\/clients\/[^/?]+/)
  await expect(page.getByRole('heading', { name: 'Morgan Ellis' })).toBeVisible()
  await expect(page.getByTestId('tin-value')).toHaveText('***-**-6789')
  await expect(page.getByText('123-45-6789')).toHaveCount(0)

  // The full SSN shows only after a confirmed, audited reveal, then hides again.
  await page.getByRole('button', { name: 'Reveal' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Reveal' }).click()
  await expect(page.getByTestId('tin-value')).toHaveText('123-45-6789')
  await expect(page.getByText(/Hides in \d+s/)).toBeVisible()
  await page.getByRole('button', { name: 'Hide' }).click()
  await expect(page.getByTestId('tin-value')).toHaveText('***-**-6789')
  const clientId = new URL(page.url()).pathname.split('/').pop()!
  const reveals = await mockDb<number>(page, `(db) => db.audit.filter((a) => a.action === 'TIN_REVEAL' && a.clientId === '${clientId}').length`)
  expect(reveals).toBe(1)

  // The SSN is stored sealed: never in plain text in the store.
  const plain = await mockDb<boolean>(page, `(db) => JSON.stringify(db.clients).includes('123456789') || JSON.stringify(db.clients).includes('123-45-6789')`)
  expect(plain).toBe(false)

  await page.getByRole('tab', { name: 'Documents' }).click()
  const tree = page.getByRole('tree', { name: 'Folders' }).or(page.locator('.p-docs-side .ant-tree'))
  await expect(tree.getByText('Permanent', { exact: true })).toBeVisible()
  await expect(tree.getByText(new RegExp(YEAR))).toBeVisible()
})

test('two files upload into a year folder, then the PDF and the image open in the viewer (R3.1, R5.2, R5.3)', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.goto('/clients/c-jamie?tab=documents')
  const side = page.locator('.p-docs-side')
  await side.getByText(new RegExp(`${YEAR}$`)).first().click()
  await page.locator('.p-docs-main').getByRole('button', { name: 'upload Upload', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: new RegExp(`Upload to ${YEAR}`) })
  await dialog.locator('input[type=file]').setInputFiles([fixture('w2-acme.pdf'), fixture('receipt.png')])
  await expect(dialog.getByText('w2-acme.pdf')).toBeVisible()
  await expect(dialog.getByText('receipt.png')).toBeVisible()
  await dialog.getByRole('button', { name: 'Upload 2' }).click()
  await expect(page.getByText('2 files uploaded')).toBeVisible()

  const main = page.locator('.p-docs-main')
  await main.getByRole('button', { name: 'w2-acme.pdf', exact: true }).click()
  const viewer = page.getByRole('dialog').filter({ hasText: 'w2-acme.pdf' })
  await expect(viewer.getByTestId('pdf-pages')).toHaveText('of 2')
  await expect(viewer.locator('[data-rendered="true"]')).toBeVisible()
  await viewer.getByLabel('Find in document').fill('acme')
  await expect(viewer.getByTestId('find-count')).toHaveText('1 match')
  await viewer.getByLabel('Next match').click()
  await expect(viewer.getByTestId('find-count')).toHaveText('1 of 1')
  await expect(viewer.getByLabel('Page', { exact: true })).toHaveValue('2')
  await expect(viewer.getByLabel('Document details').getByText('2 KB').or(viewer.getByLabel('Document details').getByText(/\d+(\.\d)? KB|\d+ B/)).first()).toBeVisible()
  await viewer.getByRole('button', { name: 'Close' }).click()

  await main.getByRole('button', { name: 'receipt.png', exact: true }).click()
  const img = page.getByRole('dialog').filter({ hasText: 'receipt.png' }).getByTestId('image-preview')
  await expect(img).toBeVisible()
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(2)
})

test('the same content uploaded again is flagged as a copy (R3.4)', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.goto('/clients/c-jamie?tab=documents')
  await page.locator('.p-docs-side').getByText('Permanent', { exact: true }).click()
  for (const round of [1, 2]) {
    await page.locator('.p-docs-main').getByRole('button', { name: 'upload Upload', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: /Upload to Permanent/ })
    await dialog.locator('input[type=file]').setInputFiles([fixture('receipt.png')])
    if (round === 2) await expect(dialog.getByText(/Already in this folder: receipt.png/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Upload 1' }).click()
    if (round === 1) await expect(page.getByText('1 file uploaded')).toBeVisible()
    else {
      await expect(dialog.getByText('Uploaded, but some files look like copies')).toBeVisible()
      await dialog.getByRole('button', { name: 'Done' }).click()
    }
  }
})

test('a client never gets an internal document, even by id (R6.7)', async ({ page }) => {
  await signInAs(page, CLIENT)
  const internalId = await mockDb<string>(page, `(db) => db.documents.find((d) => d.clientId === 'c-jamie' && d.visibility === 'INTERNAL').id`)
  const outcome = await page.evaluate(async (id) => {
    const http = (window as unknown as { __tax0088Http: { get: (p: string, q?: object) => Promise<unknown> } }).__tax0088Http
    const tryGet = (p: string, q?: object) => http.get(p, q).then(() => 'ok', (e: { status?: number }) => e.status ?? 'error')
    const list = (await http.get('/portal/documents', { clientId: 'c-jamie' }).catch(() => ({ items: [] }))) as { items?: { id: string }[] } | { id: string }[]
    const items = Array.isArray(list) ? list : list.items ?? []
    return { one: await tryGet(`/documents/${id}`), content: await tryGet(`/documents/${id}/content`), listed: items.some((d) => d.id === id) }
  }, internalId)
  expect(outcome.listed).toBe(false)
  expect([403, 404]).toContain(outcome.one)
  expect([403, 404]).toContain(outcome.content)

  // The staff URL itself sends a client back to the portal.
  await page.goto(`/documents/${internalId}`)
  await expect(page).toHaveURL(/\/portal/)
})

test('the global search finds a client by the last four digits only (R2.6)', async ({ page }) => {
  await signInAs(page, OWNER)
  const search = page.getByLabel('Search clients')
  await search.fill('0198')
  const option = page.locator('.ant-select-item-option', { hasText: 'Jamie Carter' })
  await expect(option).toBeVisible()
  await expect(option).toHaveText('C-000001 Jamie Carter  ***-**-0198')
  await option.click()
  await expect(page).toHaveURL(/\/clients\/c-jamie/)
})

test('Word and Excel files preview in the browser with find; old .xls is download only (R5.4, R5.5, D7)', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.goto('/clients/c-jamie?tab=documents')
  const main = page.locator('.p-docs-main')

  await main.getByRole('button', { name: 'Preparer notes.docx', exact: true }).click()
  let viewer = page.getByRole('dialog').filter({ hasText: 'Preparer notes.docx' })
  await expect(viewer.getByTestId('docx-preview')).toContainText('rental property')
  await viewer.getByLabel('Find in document').fill('schedule')
  await expect(viewer.getByTestId('find-count')).toHaveText('2 matches')
  await viewer.getByLabel('Next match').click()
  await expect(viewer.locator('mark.p-find-current')).toHaveText(/schedule/i)
  await viewer.getByRole('button', { name: 'Close' }).click()

  await main.getByRole('button', { name: /^Tax workpapers \d{4}\.xlsx$/ }).click()
  viewer = page.getByRole('dialog').filter({ hasText: 'Tax workpapers' })
  await expect(viewer.getByRole('table', { name: /^Sheet / })).toContainText('Taxable income')
  await viewer.getByRole('radiogroup', { name: 'Sheets' }).getByText('Estimates', { exact: true }).click()
  await expect(viewer.getByRole('table', { name: /^Sheet / })).toContainText('Quarter')
  await viewer.getByLabel('Find in document').fill('q4')
  await expect(viewer.getByTestId('find-count')).toHaveText('1 match')
  await viewer.getByRole('button', { name: 'Close' }).click()

  await main.getByRole('button', { name: 'Old ledger.xls', exact: true }).click()
  viewer = page.getByRole('dialog').filter({ hasText: 'Old ledger.xls' })
  await expect(viewer.getByText('Preview not available')).toBeVisible()
  await expect(viewer.getByRole('button', { name: /Download/ }).first()).toBeVisible()
})

test('print needs the print permission: an associate can download but not print (R5.8)', async ({ page }) => {
  await signInAs(page, ASSOCIATE)
  await page.goto('/clients/c-carter-llc?tab=documents')
  await page.locator('.p-docs-main').getByRole('button', { name: /^Profit and loss \d{4}\.xlsx$/ }).click()
  const viewer = page.getByRole('dialog').filter({ hasText: 'Profit and loss' })
  await expect(viewer.getByRole('table', { name: /^Sheet / })).toContainText('Net income')
  await expect(viewer.getByRole('button', { name: /Download/ })).toBeVisible()
  await expect(viewer.getByRole('button', { name: /Print/ })).toHaveCount(0)
})
