import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { download, http } from '../../api/http'
import { enc, q } from '../../api/endpoints'
import type { AuditEvent, Doc, DocComment, DocumentQuery, Folder, Page, StorageUsage, UploadResult, Visibility } from '../../api/types'

/** Folders and documents (R3, R4, R5). */
export const documentsApi = {
  folders: (clientId: string) => http.get<Folder[]>(`/clients/${enc(clientId)}/folders`),
  createFolder: (clientId: string, body: { parentId: string | null; name: string; visibility: Visibility }) => http.post<Folder>(`/clients/${enc(clientId)}/folders`, body),
  updateFolder: (id: string, body: Partial<Pick<Folder, 'name' | 'parentId' | 'visibility' | 'allowedRoleIds'>>) => http.put<Folder>(`/folders/${enc(id)}`, body),
  deleteFolder: (id: string) => http.delete<void>(`/folders/${enc(id)}`),
  copyYear: (clientId: string, body: { fromYear: number; toYear: number }) => http.post<Folder>(`/clients/${enc(clientId)}/folders/copy-year`, body),
  list: (p: DocumentQuery & { recursive?: boolean }) => http.get<Page<Doc>>('/documents', q(p)),
  recycleBin: (clientId?: string) => http.get<Doc[]>('/documents/recycle-bin', q({ clientId })),
  upload: (fields: { clientId: string; folderId: string; docType?: string | null; visibility?: Visibility; engagementId?: string | null; requestItemId?: string | null }, files: File[], onProgress?: (fraction: number) => void) =>
    http.uploadFiles<UploadResult>('/documents', files, fields, { onProgress }),
  get: (id: string) => http.get<Doc>(`/documents/${enc(id)}`),
  update: (id: string, body: Partial<Pick<Doc, 'name' | 'folderId' | 'docType' | 'tags' | 'visibility' | 'releasedToClient'>>) => http.put<Doc>(`/documents/${enc(id)}`, body),
  newVersion: (id: string, file: File, onProgress?: (f: number) => void) => http.uploadFiles<Doc>(`/documents/${enc(id)}/versions`, [file], {}, { field: 'file', onProgress }),
  restoreVersion: (id: string, v: number) => http.post<Doc>(`/documents/${enc(id)}/versions/${v}/restore`),
  content: (id: string, opts: { version?: number; attachment?: boolean } = {}) =>
    download(`/documents/${enc(id)}/content`, 'document', { query: { version: opts.version, disposition: opts.attachment ? 'attachment' : 'inline' } }),
  printAudit: (id: string) => http.post<void>(`/documents/${enc(id)}/print-audit`),
  bulkDownload: (documentIds: string[]) => download('/documents/bulk-download', 'documents.zip', { method: 'POST', body: { documentIds } }),
  remove: (id: string) => http.delete<void>(`/documents/${enc(id)}`),
  restore: (id: string) => http.post<Doc>(`/documents/${enc(id)}/restore`),
  comments: (id: string) => http.get<DocComment[]>(`/documents/${enc(id)}/comments`),
  addComment: (id: string, body: string) => http.post<DocComment>(`/documents/${enc(id)}/comments`, { body }),
  removeComment: (id: string, commentId: string) => http.delete<void>(`/documents/${enc(id)}/comments/${enc(commentId)}`),
  history: (id: string) => http.get<AuditEvent[]>(`/documents/${enc(id)}/history`),
  storage: (clientId?: string) => http.get<StorageUsage>('/storage/usage', q({ clientId })),
}

export const docKeys = {
  all: ['documents'] as const,
  folders: (clientId: string) => ['documents', 'folders', clientId] as const,
  list: (p: object) => ['documents', 'list', p] as const,
  bin: (clientId?: string) => ['documents', 'bin', clientId ?? null] as const,
  one: (id: string) => ['documents', 'one', id] as const,
  sub: (id: string, what: string) => ['documents', 'one', id, what] as const,
  storage: (clientId?: string) => ['documents', 'storage', clientId ?? null] as const,
}

export const useFolders = (clientId: string) => useQuery({ queryKey: docKeys.folders(clientId), queryFn: () => documentsApi.folders(clientId), enabled: !!clientId })
export const useDocuments = (p: DocumentQuery & { recursive?: boolean }, enabled = true) => useQuery({ queryKey: docKeys.list(p), queryFn: () => documentsApi.list(p), placeholderData: keepPreviousData, enabled })
export const useRecycleBin = (clientId: string | undefined, enabled: boolean) => useQuery({ queryKey: docKeys.bin(clientId), queryFn: () => documentsApi.recycleBin(clientId), enabled })
export const useDocument = (id: string) => useQuery({ queryKey: docKeys.one(id), queryFn: () => documentsApi.get(id), enabled: !!id, retry: false })
export const useDocComments = (id: string) => useQuery({ queryKey: docKeys.sub(id, 'comments'), queryFn: () => documentsApi.comments(id) })
export const useDocHistory = (id: string, enabled = true) => useQuery({ queryKey: docKeys.sub(id, 'history'), queryFn: () => documentsApi.history(id), enabled })
export const useStorage = (clientId?: string) => useQuery({ queryKey: docKeys.storage(clientId), queryFn: () => documentsApi.storage(clientId), staleTime: 60_000 })

/** A documents mutation that refreshes folders, lists, the recycle bin, storage and the audit log. */
export function useDocMutation<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: docKeys.all })
      void qc.invalidateQueries({ queryKey: ['audit'] })
      void qc.invalidateQueries({ queryKey: ['clients'] })
    },
  })
}
