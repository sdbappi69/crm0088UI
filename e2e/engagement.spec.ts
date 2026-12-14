import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'
import { CLIENT, HARBOR_OWNER, mockDb, OWNER, signInAs, signOut } from './helpers/auth.ts'

const fixture = (name: string) => path.join(import.meta.dirname, 'fixtures', name)

async function switchTo(page: Page, email: string) {
  await signOut(page)
  await signInAs(page, email, { keepStorage: true })
}

/** Runs a workflow action from the toolbar and confirms its dialog. */
async function act(page: Page, name: string, fill?: (dialog: ReturnType<Page['getByRole']>) => Promise<void>) {
  await page.getByRole('toolbar', { name: 'Workflow actions' }).getByRole('button', { name, exact: true }).click()
  const dialog = page.getByRole('dialog', { name })
  if (fill) await fill(dialog)
  await dialog.getByRole('button', { name, exact: true }).click()
  await expect(dialog).toBeHidden()
}

async function tick(page: Page, item: string) {
  // The checkbox follows the server, so it turns on after the save returns.
  const box = page.getByRole('checkbox', { name: new RegExp(`^${item}`) })
  await box.click()
  await expect(box).toBeChecked()
}
const expectState = async (page: Page, stage: string, status: string) => {
  await expect(page.getByTestId('eng-stage')).toHaveText(stage)
  await expect(page.getByTestId('eng-status')).toHaveText(status)
}

test('engagement moves through all 8 stages with one return for correction and one document request loop (R8)', async ({ page }) => {
  test.setTimeout(120_000)
  await signInAs(page, OWNER)
  await page.goto('/engagements')
  await page.getByRole('button', { name: /New engagement/ }).click()
  const drawer = page.getByRole('dialog', { name: 'New engagement' })
  await drawer.getByLabel(/Choose a client/).click()
  await drawer.getByLabel(/Choose a client/).fill('Jamie')
  await page.locator('.ant-select-item-option', { hasText: 'Jamie Carter' }).click()
  await drawer.getByLabel('Service').click()
  await page.locator('.ant-select-item-option', { hasText: 'Individual tax (1040)' }).click()
  await drawer.getByLabel('Title').fill('Workflow e2e return')
  await drawer.getByRole('button', { name: 'Create' }).click()
  await expect(page.getByRole('heading', { name: /E-\d{4}-\d+ Workflow e2e return/ })).toBeVisible()
  const number = (await page.getByRole('heading', { level: 1 }).innerText()).match(/E-\d{4}-\d+/)![0]
  const url = page.url()

  // 1. Onboarding: forward is hidden until the required checklist item is done.
  await expectState(page, 'Client onboarding and engagement signature', 'Assigned')
  await expect(page.getByRole('toolbar', { name: 'Workflow actions' }).getByRole('button', { name: 'Forward', exact: true })).toHaveCount(0)
  await tick(page, 'Engagement letter signed')
  await act(page, 'Forward')

  // 2. Client uploads documents: request documents, the client uploads, staff accepts and resumes.
  await expectState(page, 'Client uploads documents', 'Assigned')
  await act(page, 'Request documents', (d) => d.getByLabel('Documents to request (one per line)').fill('Corrected 1099-B'))
  await expectState(page, 'Client uploads documents', 'Waiting for client')

  await switchTo(page, CLIENT)
  await page.goto('/portal/requests')
  const card = page.locator('.ant-card', { hasText: `Documents for ${number}` })
  await card.locator('input[type=file]').first().setInputFiles(fixture('w2-acme.pdf'))
  await expect(page.getByText('Uploaded. Your firm will review it.')).toBeVisible()

  await switchTo(page, OWNER)
  await page.goto(url)
  await page.getByRole('link', { name: `Documents for ${number}` }).click()
  await page.locator('.ant-list-item', { hasText: 'Corrected 1099-B' }).getByRole('button', { name: 'Accept' }).click()
  await expect(page.locator('.ant-list-item', { hasText: 'Corrected 1099-B' }).getByText('Accepted')).toBeVisible()
  await page.goto(url)
  await act(page, 'Resume')
  await expectState(page, 'Client uploads documents', 'In progress')
  await act(page, 'Forward')

  // 3 and 4. Verify documents, assign caseworker.
  await expectState(page, 'Verify documents', 'Assigned')
  await tick(page, 'All requested documents accepted')
  await act(page, 'Forward')
  await expectState(page, 'Assign caseworker', 'Assigned')
  await act(page, 'Forward')

  // 5 and 6. Prepare, submit for review, reject with a reason, fix and resubmit, approve.
  await expectState(page, 'Prepare return or deliverable', 'Assigned')
  await expect(page.getByRole('toolbar', { name: 'Workflow actions' }).getByRole('button', { name: 'Forward', exact: true })).toHaveCount(0)
  await tick(page, 'Return prepared')
  await act(page, 'Submit for review')
  await expectState(page, 'Supervisor review', 'Ready for review')
  await act(page, 'Reject', (d) => d.getByLabel('Reason').fill('Schedule D is missing the corrected basis'))
  await expectState(page, 'Prepare return or deliverable', 'Returned for correction')
  await act(page, 'Submit for review')
  await act(page, 'Approve')
  await expectState(page, 'Supervisor review', 'Approved')
  await tick(page, 'Review notes cleared')
  await act(page, 'Forward')

  // 7 and 8. Finalize, complete, archive.
  await expectState(page, 'Finalization: signature, delivery or filing', 'Assigned')
  await tick(page, 'Form 8879 signed')
  await tick(page, 'Return filed or delivered')
  await act(page, 'Complete')
  await expectState(page, 'Completed and archived', 'Completed')
  await act(page, 'Archive')
  await expectState(page, 'Completed and archived', 'Archived')

  const history = page.getByRole('region', { name: 'History' })
  await expect(history.getByText('rejected the review')).toBeVisible()
  await expect(history.getByText('Schedule D is missing the corrected basis')).toBeVisible()
  await expect(history.getByText('resumed the work')).toBeVisible()
})

test('My Tasks groups work by due date and the dashboard shows firm tiles (R9, R13)', async ({ page }) => {
  await signInAs(page, OWNER)
  await page.goto('/dashboard')
  await expect(page.getByRole('link', { name: /Open engagements/ })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Workload' }).getByRole('link', { name: /open tasks/ })).not.toHaveCount(0)
  await page.getByRole('radiogroup', { name: 'Dashboard' }).getByText('My work').click()
  await expect(page.getByRole('link', { name: /My open tasks/ })).toBeVisible()

  await page.goto('/tasks')
  await page.getByRole('button', { name: 'New task' }).click()
  const dialog = page.getByRole('dialog', { name: 'New task' })
  await dialog.getByLabel('Title').fill('Call the bank about the 1098')
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(dialog).toBeHidden()
  const row = page.locator('.task-item', { hasText: 'Call the bank about the 1098' })
  await expect(row).toBeVisible()
  await row.getByLabel('Status of Call the bank about the 1098').click()
  await page.locator('.ant-select-item-option', { hasText: 'Move to In progress' }).click()
  await expect(row.getByText('In progress')).toBeVisible()
  await row.getByRole('button', { name: /Show details/ }).click()
  await row.getByLabel('New subtask').fill('Find the account number')
  await row.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(row.getByText('Find the account number')).toBeVisible()
})

test('another firm cannot read or change an engagement or task by id (tenant isolation)', async ({ page }) => {
  await signInAs(page, HARBOR_OWNER)
  const ids = await mockDb<{ eng: string; task: string }>(page, `(db) => { const e = db.engagements.find((x) => x.clientId === 'c-jamie'); return { eng: e.id, task: db.tasks.find((t) => t.engagementId === e.id).id } }`)
  const outcome = await page.evaluate(async ({ eng, task }) => {
    type Http = { get: (p: string, q?: object) => Promise<unknown>; post: (p: string, b?: object) => Promise<unknown> }
    const http = (window as unknown as { __tax0088Http: Http }).__tax0088Http
    const status = (p: Promise<unknown>) => p.then(() => 'ok', (e: { status?: number }) => e.status ?? 'error')
    const list = (await http.get('/engagements', { size: 500 })) as { items: { id: string }[] }
    return {
      listed: list.items.some((x) => x.id === eng),
      get: await status(http.get(`/engagements/${eng}`)),
      history: await status(http.get(`/engagements/${eng}/history`)),
      action: await status(http.post(`/engagements/${eng}/actions/hold`, {})),
      task: await status(http.get(`/tasks/${task}`)),
      move: await status(http.post(`/tasks/${task}/status`, { status: 'IN_PROGRESS' })),
    }
  }, ids)
  expect(outcome.listed).toBe(false)
  for (const k of ['get', 'history', 'action', 'task', 'move'] as const) expect([403, 404]).toContain(outcome[k])
})
