import { describe, expect, it } from 'vitest'
import { ApiError } from '../../api/http'
import { permissionsFor } from '../../mocks/permissions'
import { dueGroup, groupByDue, splitAssignee, workflowConflict } from './work'
import { availableActions } from './workflow'
import type { EngagementAction, TaskStatus, WorkflowStage } from '../../api/types'

const stage = (key: string, requiresApproval = false): WorkflowStage => ({ key, name: key, defaultRoleKey: null, requiresApproval, clientStage: 'IN_PROGRESS', checklist: [] })
const template = { stages: [stage('INTAKE'), stage('PREPARE'), stage('REVIEW', true), stage('FINALIZE'), stage('DONE')] }
const buttons = (stageKey: string, status: TaskStatus, role: Parameters<typeof permissionsFor>[0] = 'FIRM_OWNER') => availableActions({ engagement: { stageKey, status }, template, checklist: [] }, permissionsFor(role)).sort()
const set = (...a: EngagementAction[]) => [...a].sort()

describe('engagement action buttons per status (R8.7)', () => {
  it.each<[string, TaskStatus, EngagementAction[]]>([
    ['PREPARE', 'ASSIGNED', ['submit-review', 'return', 'request-documents', 'hold', 'reassign', 'override']],
    ['PREPARE', 'ON_HOLD', ['resume', 'reassign', 'override']],
    ['PREPARE', 'WAITING_FOR_CLIENT', ['return', 'request-documents', 'hold', 'resume', 'reassign', 'override']],
    ['REVIEW', 'READY_FOR_REVIEW', ['approve', 'reject', 'return', 'request-documents', 'hold', 'reassign', 'override']],
    ['REVIEW', 'APPROVED', ['forward', 'return', 'request-documents', 'hold', 'reassign', 'override']],
    ['FINALIZE', 'ASSIGNED', ['complete', 'return', 'request-documents', 'hold', 'reassign', 'override']],
    ['DONE', 'COMPLETED', ['archive', 'override']],
    ['DONE', 'ARCHIVED', ['override']],
  ])('%s %s shows %j', (stageKey, status, expected) => {
    expect(buttons(stageKey, status)).toEqual(set(...expected))
  })

  it('shows a caseworker no review, override or archive buttons', () => {
    expect(buttons('REVIEW', 'READY_FOR_REVIEW', 'CASEWORKER')).not.toContain('approve')
    expect(buttons('REVIEW', 'READY_FOR_REVIEW', 'CASEWORKER')).not.toContain('reject')
    expect(buttons('PREPARE', 'ASSIGNED', 'CASEWORKER')).not.toContain('override')
  })
})

describe('My Tasks due groups (R9.3)', () => {
  const today = '2026-03-10'
  it('puts each due date in one group', () => {
    expect(dueGroup('2026-03-09', today)).toBe('overdue')
    expect(dueGroup('2026-03-10', today)).toBe('today')
    expect(dueGroup('2026-03-17', today)).toBe('week')
    expect(dueGroup('2026-03-18', today)).toBe('later')
    expect(dueGroup(null, today)).toBe('later')
  })
  it('sorts each group by due date', () => {
    const g = groupByDue([{ dueDate: '2026-03-15' }, { dueDate: '2026-03-12' }, { dueDate: null }, { dueDate: '2026-01-01' }], today)
    expect(g.week.map((x) => x.dueDate)).toEqual(['2026-03-12', '2026-03-15'])
    expect(g.overdue).toHaveLength(1)
    expect(g.later).toHaveLength(1)
  })
})

describe('workflow conflicts', () => {
  it('names the statuses the work can move to', () => {
    const err = new ApiError(409, 'Assigned cannot move to Completed.', { allowedNextStatuses: ['IN_PROGRESS', 'ON_HOLD'] })
    expect(workflowConflict(err)).toEqual({ message: 'Assigned cannot move to Completed.', next: 'From here it can move to In progress or On hold.' })
    expect(workflowConflict(new ApiError(409, 'x', { allowedNextStatuses: ['IN_PROGRESS'] }))?.next).toBe('From here it can only move to In progress.')
    expect(workflowConflict(new ApiError(400, 'bad'))).toBeNull()
  })
  it('splits the assignee picker value', () => {
    expect(splitAssignee('u:1')).toEqual({ toUserId: '1' })
    expect(splitAssignee('r:2')).toEqual({ toRoleId: '2' })
    expect(splitAssignee(undefined)).toEqual({})
  })
})
