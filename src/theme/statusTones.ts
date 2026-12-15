import type {
  ClientStage,
  ClientStatus,
  InvitationStatus,
  OnboardingStatus,
  Priority,
  RequestItemStatus,
  RequestStatus,
  ScanStatus,
  SignatureStatus,
  SignerStatus,
  TaskStatus,
  UserStatus,
} from '../api/types'
import type { Tone } from './tokens'

/**
 * The one status-to-tone map of the app. Every status value in src/api/types.ts has a tone here (a unit test reads
 * the types file to check it). Tone names: neutral, brand, info, success, warning, danger, review.
 */
export const STATUS_TONES = {
  task: {
    NOT_STARTED: 'neutral',
    ASSIGNED: 'info',
    IN_PROGRESS: 'brand',
    WAITING_FOR_CLIENT: 'warning',
    ON_HOLD: 'neutral',
    READY_FOR_REVIEW: 'review',
    RETURNED_FOR_CORRECTION: 'danger',
    APPROVED: 'success',
    READY_FOR_FINALIZATION: 'brand',
    COMPLETED: 'success',
    ARCHIVED: 'neutral',
  } satisfies Record<TaskStatus, Tone>,
  clientStage: {
    RECEIVED: 'info',
    IN_PROGRESS: 'brand',
    WAITING_ON_YOU: 'warning',
    REVIEW: 'review',
    READY_TO_SIGN: 'brand',
    COMPLETED: 'success',
  } satisfies Record<ClientStage, Tone>,
  client: { PROSPECTIVE: 'info', ACTIVE: 'success', INACTIVE: 'neutral', ARCHIVED: 'neutral' } satisfies Record<ClientStatus, Tone>,
  user: { ACTIVE: 'success', INVITED: 'info', SUSPENDED: 'warning', DEACTIVATED: 'neutral' } satisfies Record<UserStatus, Tone>,
  request: { OPEN: 'info', PARTIAL: 'warning', COMPLETE: 'success', CANCELLED: 'neutral' } satisfies Record<RequestStatus, Tone>,
  requestItem: { PENDING: 'neutral', RECEIVED: 'info', ACCEPTED: 'success', REJECTED: 'danger' } satisfies Record<RequestItemStatus, Tone>,
  signature: {
    DRAFT: 'neutral',
    SENT: 'info',
    PARTIALLY_SIGNED: 'warning',
    COMPLETED: 'success',
    DECLINED: 'danger',
    EXPIRED: 'warning',
    CANCELLED: 'neutral',
  } satisfies Record<SignatureStatus, Tone>,
  signer: { PENDING: 'neutral', VIEWED: 'info', SIGNED: 'success', DECLINED: 'danger' } satisfies Record<SignerStatus, Tone>,
  scan: { PENDING: 'info', CLEAN: 'success', INFECTED: 'danger', ERROR: 'warning' } satisfies Record<ScanStatus, Tone>,
  invitation: { PENDING: 'info', ACCEPTED: 'success', EXPIRED: 'warning', REVOKED: 'neutral' } satisfies Record<InvitationStatus, Tone>,
  onboarding: {
    INVITED: 'info',
    REGISTERED: 'brand',
    INTAKE_SUBMITTED: 'review',
    LETTER_SIGNED: 'brand',
    DOCS_REQUESTED: 'warning',
    COMPLETED: 'success',
    CANCELLED: 'neutral',
  } satisfies Record<OnboardingStatus, Tone>,
  conflict: { NOT_REQUIRED: 'neutral', PENDING: 'warning', CLEARED: 'success', CONFLICT: 'danger' },
  exportJob: { QUEUED: 'neutral', RUNNING: 'info', READY: 'success', EXPIRED: 'neutral', FAILED: 'danger' },
  priority: { LOW: 'neutral', NORMAL: 'info', HIGH: 'warning', URGENT: 'danger' } satisfies Record<Priority, Tone>,
} as const

export type StatusKind = keyof typeof STATUS_TONES

/** Which type in src/api/types.ts each kind covers (checked by statusTones.test.ts). */
export const STATUS_TYPES: Partial<Record<StatusKind, string>> = {
  task: 'TaskStatus',
  clientStage: 'ClientStage',
  client: 'ClientStatus',
  user: 'UserStatus',
  request: 'RequestStatus',
  requestItem: 'RequestItemStatus',
  signature: 'SignatureStatus',
  signer: 'SignerStatus',
  scan: 'ScanStatus',
  invitation: 'InvitationStatus',
  onboarding: 'OnboardingStatus',
  priority: 'Priority',
}

export function toneOf(kind: StatusKind, status: string): Tone {
  return (STATUS_TONES[kind] as Record<string, Tone>)[status] ?? 'neutral'
}
