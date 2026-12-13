import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { http } from '../../api/http'
import { enc, q } from '../../api/endpoints'
import type { Invitation, InvitationInput, InvitationStatus, OnboardingRecord, OnboardingStatus, Page, PublicOnboarding } from '../../api/types'

/** Onboarding (R11). Invitation links are shown only when created or resent: the server keeps only a hash. */
export const onboardingApi = {
  invitations: (p: { status?: InvitationStatus; page?: number; size?: number }) => http.get<Page<Invitation>>('/onboarding/invitations', q(p)),
  invite: (b: InvitationInput) => http.post<Invitation & { link: string }>('/onboarding/invitations', b),
  revoke: (id: string) => http.post<Invitation>(`/onboarding/invitations/${enc(id)}/revoke`),
  resend: (id: string) => http.post<Invitation & { link: string }>(`/onboarding/invitations/${enc(id)}/resend`),
  records: (p: { status?: OnboardingStatus; page?: number; size?: number }) => http.get<Page<OnboardingRecord>>('/onboarding', q(p)),
  complete: (id: string) => http.post<OnboardingRecord>(`/onboarding/${enc(id)}/complete`),
  cancel: (id: string) => http.post<OnboardingRecord>(`/onboarding/${enc(id)}/cancel`),
  publicGet: (token: string) => http.get<PublicOnboarding>(`/public/onboarding/${enc(token)}`),
  register: (token: string, b: { name: string; email: string }) => http.post<{ email: string; clientId: string }>(`/public/onboarding/${enc(token)}/register`, b),
}

export const obKeys = { all: ['onboarding'] as const, inv: (p: object) => ['onboarding', 'inv', p] as const, rec: (p: object) => ['onboarding', 'rec', p] as const }
export const useInvitations = (p: { status?: InvitationStatus }) => useQuery({ queryKey: obKeys.inv(p), queryFn: () => onboardingApi.invitations({ ...p, size: 100 }), placeholderData: keepPreviousData })
export const useOnboardingRecords = (p: { status?: OnboardingStatus }) => useQuery({ queryKey: obKeys.rec(p), queryFn: () => onboardingApi.records({ ...p, size: 100 }), placeholderData: keepPreviousData })

export const INVITATION_STATUS: Record<InvitationStatus, { label: string; color: string }> = { PENDING: { label: 'Waiting', color: 'blue' }, ACCEPTED: { label: 'Registered', color: 'green' }, EXPIRED: { label: 'Expired', color: 'orange' }, REVOKED: { label: 'Revoked', color: 'default' } }
export const STEP_LABEL: Record<string, string> = { INVITED: 'Invited', REGISTERED: 'Registered', INTAKE_SUBMITTED: 'Questionnaire', LETTER_SIGNED: 'Engagement letter', DOCS_REQUESTED: 'Documents requested', COMPLETED: 'Completed' }
export const CONFLICT_STATUS = { NOT_REQUIRED: { label: 'Not required', color: 'default' }, PENDING: { label: 'Check pending', color: 'gold' }, CLEARED: { label: 'Cleared', color: 'green' }, CONFLICT: { label: 'Conflict', color: 'red' } } as const
