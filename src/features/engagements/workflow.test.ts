import { describe, expect, it } from 'vitest'
import { actionState, availableActions, canMoveTask, nextTaskStatuses, PHASES, phaseIndex, phaseOf, TASK_STATUSES } from './workflow'
import { permissionsFor } from '../../mocks/permissions'
import type { ChecklistItem, WorkflowStage } from '../../api/types'

const stage = (key: string, requiresApproval = false): WorkflowStage => ({ key, name: key, defaultRoleKey: null, requiresApproval, clientStage: 'IN_PROGRESS', checklist: [] })
const template = { stages: [stage('INTAKE'), stage('PREPARE'), stage('REVIEW', true), stage('FINALIZE'), stage('DONE')] }
const open: ChecklistItem[] = [{ id: 'c1', text: 'Collect W-2', required: true, done: false, doneBy: null, doneAt: null }]
const ctx = (stageKey: string, status: Parameters<typeof actionState>[1]['engagement']['status'], checklist: ChecklistItem[] = []) => ({ engagement: { stageKey, status }, template, checklist })

describe('task transitions (R5.4)', () => {
  it('follows the contract graph', () => {
    expect(nextTaskStatuses({ status: 'NOT_STARTED', requiresReview: false, checklist: [] })).toEqual(['ASSIGNED'])
    expect(nextTaskStatuses({ status: 'READY_FOR_REVIEW', requiresReview: true, checklist: [] })).toEqual(['APPROVED', 'RETURNED_FOR_CORRECTION'])
    expect(nextTaskStatuses({ status: 'ARCHIVED', requiresReview: false, checklist: [] })).toEqual([])
  })

  it('sends review tasks to review and blocks completion with open required items', () => {
    expect(canMoveTask({ status: 'IN_PROGRESS', requiresReview: true, checklist: [] }, 'READY_FOR_REVIEW')).toBe(true)
    expect(canMoveTask({ status: 'IN_PROGRESS', requiresReview: true, checklist: [] }, 'COMPLETED')).toBe(false)
    expect(canMoveTask({ status: 'IN_PROGRESS', requiresReview: false, checklist: open }, 'COMPLETED')).toBe(false)
    expect(canMoveTask({ status: 'IN_PROGRESS', requiresReview: false, checklist: [] }, 'COMPLETED')).toBe(true)
  })
})

describe('engagement actions by status (R5.5 to R5.8)', () => {
  it('does not forward with an open required checklist item', () => {
    expect(actionState('forward', ctx('PREPARE', 'IN_PROGRESS', open)).ok).toBe(false)
    expect(actionState('forward', ctx('INTAKE', 'IN_PROGRESS')).ok).toBe(true)
  })

  it('offers submit for review before a review stage and approve only while ready for review', () => {
    expect(actionState('submit-review', ctx('PREPARE', 'IN_PROGRESS')).ok).toBe(true)
    expect(actionState('approve', ctx('REVIEW', 'IN_PROGRESS')).ok).toBe(false)
    expect(actionState('approve', ctx('REVIEW', 'READY_FOR_REVIEW')).ok).toBe(true)
  })

  it('archives only completed work', () => {
    expect(actionState('archive', ctx('DONE', 'COMPLETED')).ok).toBe(true)
    expect(actionState('archive', ctx('PREPARE', 'IN_PROGRESS')).ok).toBe(false)
  })

  it('hides actions the role cannot run', () => {
    const c = ctx('REVIEW', 'READY_FOR_REVIEW')
    expect(availableActions(c, permissionsFor('SUPERVISOR'))).toContain('approve')
    expect(availableActions(c, permissionsFor('CASEWORKER'))).not.toContain('approve')
    expect(availableActions(ctx('PREPARE', 'IN_PROGRESS'), permissionsFor('INTERN'))).not.toContain('override')
  })
})

describe('workflow phases', () => {
  const OPEN = TASK_STATUSES.filter((s) => s !== 'COMPLETED' && s !== 'ARCHIVED')
  it('maps every open status to exactly one of the five open phases', () => {
    for (const s of OPEN) {
      const homes = PHASES.filter((p) => p.statuses.includes(s))
      expect(homes, s).toHaveLength(1)
      expect(homes[0].key, s).not.toBe('COMPLETED')
      expect(phaseOf(s)).toBe(homes[0].key)
    }
  })
  it('lists no status twice and keeps the workflow order', () => {
    const all = PHASES.flatMap((p) => p.statuses)
    expect(new Set(all).size).toBe(all.length)
    expect(PHASES.map((p) => p.key)).toEqual(['INTAKE', 'PREPARING', 'WAITING', 'REVIEW', 'FINALIZING', 'COMPLETED'])
    expect(phaseIndex('INTAKE')).toBe(1)
    expect(phaseIndex('COMPLETED')).toBe(6)
  })
  it('puts finished work in the completed phase and uses the firm word for client', () => {
    expect(phaseOf('COMPLETED')).toBe('COMPLETED')
    expect(phaseOf('ARCHIVED')).toBe('COMPLETED')
    expect(PHASES[2].label('matter')).toBe('Waiting on matter')
  })
})
