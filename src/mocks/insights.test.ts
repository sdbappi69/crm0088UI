import { beforeAll, describe, expect, it } from 'vitest'
import type { AdminDashboard, AdminInsights, MyDashboard, MyInsights } from '../api/types'
import type { Query } from '../api/http'
import { handleMockRequest } from './handlers'
import { MOCK_SCHEMA_VERSION } from './version'
import { key } from '../config/storageKeys'
import { mondayOf, onTimeOf, perDay, perWeek, plusDays, weekStartsEnding, weekStartsFor, zoneDate } from './insights'

describe('insights calendar (America/New_York)', () => {
  it('buckets Monday 02:00 UTC into the previous week (it is still Sunday in Georgia)', () => {
    expect(zoneDate('2026-12-14T02:00:00Z')).toBe('2026-12-13')
    expect(mondayOf(zoneDate('2026-12-14T02:00:00Z'))).toBe('2026-12-07')
    expect(mondayOf(zoneDate('2026-12-14T06:00:00Z'))).toBe('2026-12-14')
  })
  it('keeps weeks seven calendar days apart across the DST change on 2026-11-01', () => {
    const starts = weekStartsEnding('2026-11-04', 3)
    expect(starts).toEqual(['2026-10-19', '2026-10-26', '2026-11-02'])
    // Sunday 2026-11-01 23:30 EST is 04:30 UTC on Monday: still the week of Oct 26.
    expect(perWeek(starts, ['2026-11-02T04:30:00Z', '2026-11-02T05:30:00Z'], (x) => x)).toEqual([0, 1, 1])
  })
  it('zero-fills and drops what falls outside the window', () => {
    const starts = weekStartsEnding('2026-12-14', 12)
    expect(starts).toHaveLength(12)
    expect(starts[11]).toBe('2026-12-14')
    expect(starts[0]).toBe('2026-09-28')
    expect(perWeek(starts, ['2026-09-27T15:00:00Z', '2026-09-28T15:00:00Z', null], (x) => x)).toEqual([1, ...Array(11).fill(0)])
  })
  it('covers the weeks that touch a date range', () => {
    expect(weekStartsFor('2026-12-14', 12, '2026-11-04', '2026-11-20')).toEqual(['2026-11-02', '2026-11-09', '2026-11-16'])
  })
  it('counts deadlines for 14 days starting today', () => {
    const days = perDay('2026-12-14', 14, ['2026-12-14', '2026-12-27', '2026-12-28', null], (x) => x)
    expect(days).toHaveLength(14)
    expect(days[0]).toEqual({ date: '2026-12-14', count: 1 })
    expect(days[13]).toEqual({ date: '2026-12-27', count: 1 })
  })
  it('counts a task completed on its due day (in the zone) as on time', () => {
    const items = [
      { at: '2026-12-11T03:00:00Z', due: '2026-12-10' }, // Dec 10 22:00 in New York: on time
      { at: '2026-12-11T15:00:00Z', due: '2026-12-10' }, // late
      { at: '2026-08-01T15:00:00Z', due: '2026-07-01' }, // outside 90 days
      { at: '2026-12-01T15:00:00Z', due: null },
    ]
    expect(onTimeOf('2026-12-14', items, (x) => x.at, (x) => x.due)).toEqual({ onTime: 1, late: 1, windowDays: 90 })
    expect(plusDays('2026-12-14', -89)).toBe('2026-09-16')
  })
})

describe('mock dashboard insights agree with the dashboard counts', () => {
  const as = (email: string) => localStorage.setItem(key('session'), JSON.stringify({ email, name: email, v: MOCK_SCHEMA_VERSION }))
  const get = <T,>(path: string, query: Query = {}) => handleMockRequest<T>('GET', path, { query })
  const sum = (xs: { count: number }[]) => xs.reduce((a, x) => a + x.count, 0)

  beforeAll(() => as('owner@demo.local'))

  it.each([
    ['no filters', {}],
    ['employee plus service type', { employeeId: 'u-case', serviceType: 'BUSINESS_TAX' }],
    ['client', { clientId: 'c-jamie' }],
    ['status', { status: 'IN_PROGRESS' }],
  ] as [string, Query][])('pipeline, overdue and clients match the counts (%s)', async (_, query) => {
    const [counts, ins] = await Promise.all([get<AdminDashboard>('/dashboard/admin', query), get<AdminInsights>('/dashboard/admin/insights', query)])
    expect(sum(ins.pipeline)).toBe(counts.counts.openEngagements)
    expect(sum(ins.serviceMix)).toBe(counts.counts.openEngagements)
    expect(ins.overdue).toBe(counts.counts.overdueTasks)
    expect(ins.clients.individual + ins.clients.business).toBe(counts.counts.activeClients)
  })

  it('returns zero-filled series of the asked length, 14 deadline days and every open status in enum order', async () => {
    const ins = await get<AdminInsights>('/dashboard/admin/insights')
    expect(ins.zone).toBe('America/New_York')
    for (const series of [ins.weekStarts, ins.engagementsOpened, ins.engagementsCompleted, ins.tasksCompleted, ins.documentsBySource.CLIENT, ins.documentsBySource.STAFF, ins.documentsBySource.SYSTEM]) expect(series).toHaveLength(12)
    expect(ins.deadlines).toHaveLength(14)
    expect(ins.deadlines[0].date).toBe(ins.asOf)
    expect(ins.pipeline.map((p) => p.status)).toEqual(['NOT_STARTED', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_FOR_CLIENT', 'ON_HOLD', 'READY_FOR_REVIEW', 'RETURNED_FOR_CORRECTION', 'APPROVED', 'READY_FOR_FINALIZATION'])
    expect((await get<AdminInsights>('/dashboard/admin/insights', { weeks: 6 })).weekStarts).toHaveLength(6)
  })

  it('has history in the demo data: several weeks with activity, not one flat spike', async () => {
    const ins = await get<AdminInsights>('/dashboard/admin/insights')
    const busy = (xs: number[]) => xs.filter((x) => x > 0).length
    expect(busy(ins.engagementsOpened)).toBeGreaterThanOrEqual(5)
    expect(busy(ins.engagementsCompleted)).toBeGreaterThanOrEqual(4)
    expect(busy(ins.tasksCompleted)).toBeGreaterThanOrEqual(6)
    expect(busy(ins.documentsBySource.CLIENT.map((c, i) => c + ins.documentsBySource.STAFF[i]))).toBeGreaterThanOrEqual(5)
    expect(ins.onTime.onTime + ins.onTime.late).toBeGreaterThan(0)
    expect(ins.onTime.late).toBeGreaterThan(0)
  })

  it('keeps the service catalog order whatever the counts', async () => {
    const all = await get<AdminInsights>('/dashboard/admin/insights')
    const some = await get<AdminInsights>('/dashboard/admin/insights', { serviceType: 'BOOKKEEPING' })
    expect(some.serviceMix.map((s) => s.key)).toEqual(all.serviceMix.map((s) => s.key))
  })

  it('rejects weeks outside 4 to 26 with a 400', async () => {
    await expect(get('/dashboard/admin/insights', { weeks: 3 })).rejects.toMatchObject({ status: 400 })
    await expect(get('/dashboard/admin/insights', { weeks: 27 })).rejects.toMatchObject({ status: 400 })
    await expect(get('/dashboard/me/insights', { weeks: 27 })).rejects.toMatchObject({ status: 400 })
  })

  it.each(['owner@demo.local', 'caseworker@demo.local'])('my status mix sums to my open tasks (%s)', async (email) => {
    as(email)
    const [me, ins] = await Promise.all([get<MyDashboard>('/dashboard/me'), get<MyInsights>('/dashboard/me/insights')])
    expect(sum(ins.byStatus)).toBe(me.counts.openTasks)
    expect(ins.completedByMe).toHaveLength(8)
    expect(ins.deadlines).toHaveLength(14)
    as('owner@demo.local')
  })

  it('needs DASHBOARD_ADMIN for the firm insights and a staff account for mine', async () => {
    as('intern@demo.local')
    await expect(get('/dashboard/admin/insights')).rejects.toMatchObject({ status: 403 })
    as('client@demo.local')
    await expect(get('/dashboard/me/insights')).rejects.toMatchObject({ status: 403 })
    as('owner@demo.local')
  })
})
