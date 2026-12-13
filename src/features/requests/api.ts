import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { http } from '../../api/http'
import { enc, q } from '../../api/endpoints'
import type { DocumentRequest, DocumentRequestInput, Page, RequestStatus } from '../../api/types'

export interface RequestQuery { clientId?: string; engagementId?: string; status?: RequestStatus; overdue?: boolean; q?: string; page?: number; size?: number }

/** Document requests (R12). */
export const requestsApi = {
  list: (p: RequestQuery) => http.get<Page<DocumentRequest>>('/document-requests', q({ ...p, overdue: p.overdue || undefined })),
  get: (id: string) => http.get<DocumentRequest>(`/document-requests/${enc(id)}`),
  create: (b: DocumentRequestInput) => http.post<DocumentRequest>('/document-requests', b),
  update: (id: string, b: Partial<DocumentRequestInput> & { items?: (DocumentRequestInput['items'][number] & { id?: string })[] }) => http.put<DocumentRequest>(`/document-requests/${enc(id)}`, b),
  review: (id: string, itemId: string, b: { decision: 'ACCEPT' | 'REJECT'; reason?: string }) => http.post<DocumentRequest>(`/document-requests/${enc(id)}/items/${enc(itemId)}/review`, b),
  remind: (id: string) => http.post<DocumentRequest>(`/document-requests/${enc(id)}/remind`),
  cancel: (id: string) => http.post<DocumentRequest>(`/document-requests/${enc(id)}/cancel`),
}

export const reqKeys = { all: ['requests'] as const, list: (p: object) => ['requests', 'list', p] as const, one: (id: string) => ['requests', 'one', id] as const }
export const useRequests = (p: RequestQuery) => useQuery({ queryKey: reqKeys.list(p), queryFn: () => requestsApi.list(p), placeholderData: keepPreviousData })
export const useRequest = (id: string | undefined) => useQuery({ queryKey: reqKeys.one(id ?? ''), queryFn: () => requestsApi.get(id!), enabled: !!id, retry: false, refetchInterval: 15_000 })

export const REQUEST_STATUS: Record<RequestStatus, { label: string; color: string }> = {
  OPEN: { label: 'Open', color: 'blue' },
  PARTIAL: { label: 'In progress', color: 'gold' },
  COMPLETE: { label: 'Complete', color: 'green' },
  CANCELLED: { label: 'Cancelled', color: 'default' },
}
export const ITEM_STATUS = {
  PENDING: { label: 'Waiting', color: 'default' },
  RECEIVED: { label: 'Received', color: 'blue' },
  ACCEPTED: { label: 'Accepted', color: 'green' },
  REJECTED: { label: 'Rejected', color: 'red' },
} as const
