import { useQuery } from '@tanstack/react-query'
import { download, http } from '../../api/http'
import { enc } from '../../api/endpoints'
import type { ExportJob, Page, RetentionDue } from '../../api/types'

/** Firm data export (R14.11) and retention disposal (R14.8). */
export const dataApi = {
  exports: () => http.get<Page<ExportJob>>('/exports'),
  startExport: () => http.post<ExportJob>('/exports'),
  download: (id: string) => download(`/exports/${enc(id)}/download`, 'export.zip'),
  retentionDue: () => http.get<RetentionDue[]>('/retention/due'),
  dispose: (clientIds: string[]) => http.post<{ disposedDocuments: number }>('/retention/dispose', { clientIds, confirm: true }),
}

export const dataKeys = { exports: ['exports'] as const, retention: ['retention', 'due'] as const }
export const useExports = (enabled: boolean) =>
  useQuery({
    queryKey: dataKeys.exports,
    queryFn: dataApi.exports,
    enabled,
    // Poll while a job runs.
    refetchInterval: (q) => (q.state.data?.items.some((j) => j.status === 'QUEUED' || j.status === 'RUNNING') ? 1500 : false),
  })
export const useRetentionDue = () => useQuery({ queryKey: dataKeys.retention, queryFn: dataApi.retentionDue })
