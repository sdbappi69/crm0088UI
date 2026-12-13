import { useQuery } from '@tanstack/react-query'
import { download, http } from '../../api/http'
import { enc } from '../../api/endpoints'
import { useClientId } from './profileContext'
import type { Conversation, Message, Page, PortalClientProfile, PortalDocument, PortalEngagement, PortalFolder, PortalOnboarding, PortalRequest, PortalSignature, Questionnaire } from '../../api/types'

const c = (clientId: string) => `/portal/clients/${enc(clientId)}`

/** Portal API (R6). Every call names the active profile's clientId; the server checks the link. */
export const portalApi = {
  profile: (id: string) => http.get<PortalClientProfile>(`${c(id)}/profile`),
  saveProfile: (id: string, b: Partial<Pick<PortalClientProfile, 'emails' | 'phones' | 'addresses'>>) => http.put<PortalClientProfile>(`${c(id)}/profile`, b),
  folders: (id: string) => http.get<PortalFolder[]>(`${c(id)}/folders`),
  documents: (id: string) => http.get<PortalDocument[]>(`${c(id)}/documents`),
  upload: (id: string, files: File[], onProgress?: (f: number) => void) => http.uploadFiles<{ items: PortalDocument[]; duplicates: { name: string }[] }>(`${c(id)}/documents`, files, {}, { onProgress }),
  content: (docId: string, attachment = false) => download(`/portal/documents/${enc(docId)}/content`, 'document', { query: { disposition: attachment ? 'attachment' : 'inline' } }),
  engagements: (id: string) => http.get<PortalEngagement[]>(`${c(id)}/engagements`),
  requests: (id: string) => http.get<PortalRequest[]>(`${c(id)}/requests`),
  uploadItem: (requestId: string, itemId: string, files: File[], onProgress?: (f: number) => void) => http.uploadFiles<PortalRequest>(`/portal/requests/${enc(requestId)}/items/${enc(itemId)}/upload`, files, {}, { onProgress }),
  conversations: (id: string) => http.get<Conversation[]>(`${c(id)}/conversations`),
  startConversation: (id: string, b: { subject: string; body: string }) => http.post<Conversation>(`${c(id)}/conversations`, b),
  messages: (convId: string) => http.get<Page<Message>>(`/portal/conversations/${enc(convId)}/messages`),
  send: (convId: string, b: { body: string; documentIds?: string[] }) => http.post<Message>(`/portal/conversations/${enc(convId)}/messages`, b),
  read: (convId: string) => http.post<void>(`/portal/conversations/${enc(convId)}/read`),
  signatures: (id: string) => http.get<PortalSignature[]>(`${c(id)}/signatures`),
  signature: (sigId: string) => http.get<PortalSignature>(`/portal/signatures/${enc(sigId)}`),
  signatureDocument: (sigId: string) => download(`/portal/signatures/${enc(sigId)}/document`, 'document.pdf'),
  consent: (sigId: string) => http.post<PortalSignature>(`/portal/signatures/${enc(sigId)}/consent`),
  sign: (sigId: string, b: { fields: { id: string; value: string }[]; signatureImage: string; initialsImage?: string; typedName: string }) => http.post<PortalSignature>(`/portal/signatures/${enc(sigId)}/sign`, b),
  decline: (sigId: string, reason: string) => http.post<PortalSignature>(`/portal/signatures/${enc(sigId)}/decline`, { reason }),
  onboarding: (id: string) => http.get<PortalOnboarding[]>(`${c(id)}/onboarding`),
  questionnaire: (obId: string) => http.get<Questionnaire>(`/portal/onboarding/${enc(obId)}/questionnaire`),
  answers: (obId: string, answers: Record<string, unknown>, submit: boolean) => http.post<PortalOnboarding>(`/portal/onboarding/${enc(obId)}/answers`, { answers, submit }),
}

export const POLL_MS = 15_000
/** Query keys start with 'portal' and the client id, so switching profiles refetches everything. */
export const pk = (clientId: string, ...rest: unknown[]) => ['portal', clientId, ...rest]

export function usePortal<T>(what: string, fn: (clientId: string) => Promise<T>, opts: { poll?: boolean } = {}) {
  const clientId = useClientId()
  return useQuery({ queryKey: pk(clientId, what), queryFn: () => fn(clientId), enabled: !!clientId, refetchInterval: opts.poll ? POLL_MS : undefined })
}
