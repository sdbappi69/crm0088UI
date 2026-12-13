import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { http } from '../../api/http'
import { enc, q } from '../../api/endpoints'
import type { Page, SignatureAuditTrail, SignatureRequest, SignatureRequestInput, SignatureStatus } from '../../api/types'

/** E-signatures (R10). The in-house provider (D2) sits behind the same API a paid provider would use. */
export const signaturesApi = {
  list: (p: { clientId?: string; status?: SignatureStatus; page?: number; size?: number }) => http.get<Page<SignatureRequest>>('/signatures', q(p)),
  get: (id: string) => http.get<SignatureRequest>(`/signatures/${enc(id)}`),
  create: (b: SignatureRequestInput) => http.post<SignatureRequest>('/signatures', b),
  update: (id: string, b: Partial<SignatureRequestInput>) => http.put<SignatureRequest>(`/signatures/${enc(id)}`, b),
  send: (id: string) => http.post<SignatureRequest>(`/signatures/${enc(id)}/send`),
  remind: (id: string) => http.post<SignatureRequest>(`/signatures/${enc(id)}/remind`),
  cancel: (id: string) => http.post<SignatureRequest>(`/signatures/${enc(id)}/cancel`),
  auditTrail: (id: string) => http.get<SignatureAuditTrail>(`/signatures/${enc(id)}/audit-trail`),
}

export const sigKeys = { all: ['signatures'] as const, list: (p: object) => ['signatures', 'list', p] as const, one: (id: string) => ['signatures', 'one', id] as const, trail: (id: string) => ['signatures', 'trail', id] as const }
export const useSignatures = (p: { clientId?: string; status?: SignatureStatus; page?: number; size?: number }) => useQuery({ queryKey: sigKeys.list(p), queryFn: () => signaturesApi.list(p), placeholderData: keepPreviousData })
export const useSignature = (id: string | undefined) => useQuery({ queryKey: sigKeys.one(id ?? ''), queryFn: () => signaturesApi.get(id!), enabled: !!id, retry: false, refetchInterval: 15_000 })
export const useAuditTrail = (id: string) => useQuery({ queryKey: sigKeys.trail(id), queryFn: () => signaturesApi.auditTrail(id) })

export const SIG_STATUS: Record<SignatureStatus, { label: string; color: string }> = {
  DRAFT: { label: 'Draft', color: 'default' },
  SENT: { label: 'Waiting for signers', color: 'blue' },
  PARTIALLY_SIGNED: { label: 'Partly signed', color: 'gold' },
  COMPLETED: { label: 'Signed', color: 'green' },
  DECLINED: { label: 'Declined', color: 'red' },
  EXPIRED: { label: 'Expired', color: 'orange' },
  CANCELLED: { label: 'Cancelled', color: 'default' },
}
export const SIGNER_STATUS = { PENDING: { label: 'Not opened', color: 'default' }, VIEWED: { label: 'Opened', color: 'blue' }, SIGNED: { label: 'Signed', color: 'green' }, DECLINED: { label: 'Declined', color: 'red' } } as const
export const FIELD_LABEL = { SIGNATURE: 'Signature', INITIALS: 'Initials', DATE: 'Date', TEXT: 'Text' } as const
/** One color per signer, used for their fields. */
export const SIGNER_COLORS = ['#0d9488', '#7c3aed', '#d97706', '#2563eb', '#db2777', '#059669']

/** Form 8879 needs extra care (R10.8). */
export const isForm8879 = (name: string, docType: string | null) => docType === 'FORM_8879' || /8879/.test(name)
