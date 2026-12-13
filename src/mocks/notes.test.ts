import { beforeEach, describe, expect, it } from 'vitest'
import { ApiError } from '../api/http'
import type { AuditEvent, Note, Page } from '../api/types'
import { handleMockRequest } from './handlers'
import { MOCK_SCHEMA_VERSION } from './version'
import { DEMO_ROLE_USERS, DEMO_USER, SEED_NOTES } from './seed'

/** Signs a demo user in, the way src/auth/adapters/mockAuth.ts stores the session. */
function signIn(email: string, name = 'Test') {
  localStorage.setItem('tax0088.session', JSON.stringify({ email, name, v: MOCK_SCHEMA_VERSION }))
}

const api = <T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown, query: Record<string, string | number> = {}) =>
  handleMockRequest<T>(method, path, { body, query })

async function status(p: Promise<unknown>): Promise<number> {
  try {
    await p
    return 200
  } catch (e) {
    return e instanceof ApiError ? e.status : -1
  }
}

describe('mock notes API', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    signIn(DEMO_USER.email, DEMO_USER.name)
  })

  it('lists the seed notes newest first', async () => {
    const page = await api<Page<Note>>('GET', '/notes')
    expect(page.total).toBe(SEED_NOTES.length)
    expect(page.items[0].title).toBe('Ideas')
  })

  it('searches title, text and tags and pages the result', async () => {
    const hits = await api<Page<Note>>('GET', '/notes', undefined, { q: 'checklist' })
    expect(hits.items.map((n) => n.title)).toEqual(['Onboarding checklist'])
    const byTag = await api<Page<Note>>('GET', '/notes', undefined, { q: 'meetings' })
    expect(byTag.items.map((n) => n.title)).toEqual(['Weekly meeting'])
    const second = await api<Page<Note>>('GET', '/notes', undefined, { page: 1, size: 2 })
    expect(second.items).toHaveLength(2)
    expect(second.total).toBe(SEED_NOTES.length)
  })

  it('creates, updates and deletes a note, and audits each change', async () => {
    const created = await api<Note>('POST', '/notes', { title: '  Plan  ', body: 'Draft', tags: ['Q1', 'q1', ' x '] })
    expect(created).toMatchObject({ title: 'Plan', tags: ['q1', 'x'], createdByName: DEMO_USER.name })
    const updated = await api<Note>('PUT', `/notes/${created.id}`, { title: 'Plan v2', body: 'Final', tags: [] })
    expect(updated.title).toBe('Plan v2')
    await api('DELETE', `/notes/${created.id}`)
    expect(await status(api('GET', `/notes/${created.id}`))).toBe(404)
    const audit = await api<AuditEvent[]>('GET', '/settings/audit-log')
    expect(audit.map((a) => a.action)).toEqual(['NOTE_DELETED', 'NOTE_UPDATED', 'NOTE_CREATED'])
  })

  it('rejects a blank title with a field error', async () => {
    try {
      await api('POST', '/notes', { title: ' ' })
      expect.unreachable()
    } catch (e) {
      expect((e as ApiError).status).toBe(400)
      expect((e as ApiError).errors).toContain('title: must not be blank')
    }
  })

  it('lets a viewer read but not edit, like the backend', async () => {
    const viewer = DEMO_ROLE_USERS.find((u) => u.role === 'VIEWER')!
    signIn(viewer.email, viewer.name)
    expect(await status(api('GET', '/notes'))).toBe(200)
    expect(await status(api('POST', '/notes', { title: 'Nope' }))).toBe(403)
    expect(await status(api('DELETE', `/notes/${SEED_NOTES[0].id}`))).toBe(403)
    expect(await status(api('GET', '/settings/audit-log'))).toBe(403)
  })
})
