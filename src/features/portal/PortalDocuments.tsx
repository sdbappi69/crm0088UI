import { lazy, Suspense, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { App, Button, Empty, List, Progress, Segmented, Typography, Upload } from 'antd'
import { FileOutlined, UploadOutlined } from '@ant-design/icons'
import { useApiError } from '../../api/errors'
import { useFmt } from '../../utils/format'
import { formatBytes } from '../documents/folders'
import { pk, portalApi, usePortal } from './api'
import { useClientId } from './profileContext'
import type { PortalDocument } from '../../api/types'

const Viewer = lazy(() => import('./PortalViewer'))

/** R6.3: the client's documents by year, including prior years, and uploads to the current year. */
export default function PortalDocuments() {
  const clientId = useClientId()
  const qc = useQueryClient()
  const f = useFmt()
  const showError = useApiError()
  const { message } = App.useApp()
  const folders = usePortal('folders', portalApi.folders)
  const docs = usePortal('documents', portalApi.documents)
  const [viewing, setViewing] = useState<PortalDocument | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const years = useMemo(() => [...new Set((folders.data ?? []).filter((x) => x.year).map((x) => x.year!))].sort((a, b) => b - a), [folders.data])
  const [picked, setPicked] = useState<number | 'PERMANENT' | null>(null)
  // Open on the newest year that has files (a new year folder is often still empty).
  const withFiles = years.find((y) => (docs.data ?? []).some((d) => d.year === y))
  const year = picked ?? withFiles ?? years[0] ?? 'PERMANENT'
  const folderName = (id: string) => (folders.data ?? []).find((x) => x.id === id)?.path ?? ''
  const shown = (docs.data ?? []).filter((d) => (year === 'PERMANENT' ? d.year === null : d.year === year))

  const upload = async (files: File[]) => {
    setProgress(0)
    try {
      const r = await portalApi.upload(clientId, files, setProgress)
      message.success(`${r.items.length} ${r.items.length === 1 ? 'file' : 'files'} uploaded. Your firm has been told.`)
      await qc.invalidateQueries({ queryKey: pk(clientId) })
    } catch (e) {
      showError(e)
    } finally {
      setProgress(null)
    }
  }

  return (
    <div className="p-portal-page">
      <Typography.Title level={3} style={{ marginTop: 0 }}>Documents</Typography.Title>
      <Upload.Dragger multiple showUploadList={false} disabled={progress !== null} beforeUpload={(file, list) => { if (file === list[0]) void upload(list as File[]); return false }} aria-label="Upload documents" style={{ marginBottom: 16 }}>
        <p className="ant-upload-drag-icon"><UploadOutlined /></p>
        <p className="ant-upload-text">Tap or drop files to send them to your firm</p>
        <p className="ant-upload-hint">They go to this year's Source documents folder.</p>
      </Upload.Dragger>
      {progress !== null && <Progress percent={Math.round(progress * 100)} style={{ marginBottom: 12 }} />}
      <Segmented
        block
        value={year}
        onChange={(v) => setPicked(v as number | 'PERMANENT')}
        options={[...years.map((y) => ({ value: y, label: String(y) })), { value: 'PERMANENT', label: 'Permanent' }]}
        aria-label="Year"
        style={{ marginBottom: 12, overflowX: 'auto' }}
      />
      <List
        bordered
        loading={docs.isPending}
        dataSource={shown}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No documents here yet." /> }}
        renderItem={(d) => (
          <List.Item onClick={() => setViewing(d)} style={{ cursor: 'pointer' }}>
            <List.Item.Meta
              avatar={<FileOutlined style={{ fontSize: 20 }} />}
              title={<Button type="link" style={{ padding: 0, height: 'auto', whiteSpace: 'normal', textAlign: 'left' }}>{d.name}</Button>}
              description={<span style={{ fontSize: 12 }}>{folderName(d.folderId)}, {formatBytes(d.sizeBytes)}, {f.date(d.uploadedAt)}{d.uploadedByMe ? ', uploaded by you' : ''}</span>}
            />
          </List.Item>
        )}
      />
      {viewing && <Suspense fallback={null}><Viewer doc={viewing} onClose={() => setViewing(null)} /></Suspense>}
    </div>
  )
}
