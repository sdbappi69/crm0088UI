import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { http } from '../../api/http'
import { enc, q } from '../../api/endpoints'
import type { Conversation, Message, Page } from '../../api/types'

export interface ConversationQuery {
  kind?: 'CLIENT' | 'INTERNAL'
  clientId?: string
  engagementId?: string
  year?: number
  q?: string
  unread?: boolean
  page?: number
  size?: number
}

/** Messaging (R7). Polls every 15 s (D6, no WebSockets). */
export const messagesApi = {
  list: (p: ConversationQuery) => http.get<Page<Conversation>>('/conversations', q({ ...p, unread: p.unread || undefined })),
  get: (id: string) => http.get<Conversation>(`/conversations/${enc(id)}`),
  create: (b: { kind: 'CLIENT' | 'INTERNAL'; clientId?: string | null; engagementId?: string | null; year?: number | null; subject: string; participantUserIds?: string[] }) => http.post<Conversation>('/conversations', b),
  messages: (id: string) => http.get<Page<Message>>(`/conversations/${enc(id)}/messages`, { size: 500 }),
  send: (id: string, b: { body: string; documentIds?: string[] }) => http.post<Message>(`/conversations/${enc(id)}/messages`, b),
  read: (id: string) => http.post<Conversation>(`/conversations/${enc(id)}/read`),
  reassign: (id: string, toUserId: string) => http.post<Conversation>(`/conversations/${enc(id)}/reassign`, { toUserId }),
  search: (text: string) => http.get<(Message & { conversationSubject: string })[]>('/messages/search', { q: text }),
  render: (templateId: string, clientId: string | null, engagementId?: string | null) => http.post<{ body: string }>(`/settings/message-templates/${enc(templateId)}/render`, { clientId, engagementId }),
}

export const POLL_MS = 15_000
export const msgKeys = { all: ['conversations'] as const, list: (p: object) => ['conversations', 'list', p] as const, one: (id: string) => ['conversations', 'one', id] as const, thread: (id: string) => ['conversations', 'thread', id] as const }

export const useConversations = (p: ConversationQuery) => useQuery({ queryKey: msgKeys.list(p), queryFn: () => messagesApi.list(p), placeholderData: keepPreviousData, refetchInterval: POLL_MS })
export const useConversation = (id: string | undefined) => useQuery({ queryKey: msgKeys.one(id ?? ''), queryFn: () => messagesApi.get(id!), enabled: !!id, retry: false })
export const useThread = (id: string | undefined) => useQuery({ queryKey: msgKeys.thread(id ?? ''), queryFn: () => messagesApi.messages(id!), enabled: !!id, refetchInterval: POLL_MS })
