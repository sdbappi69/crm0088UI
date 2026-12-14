import { Button, Drawer, Space, Table, Tag, Typography, Upload } from 'antd'
import { UploadOutlined } from '@ant-design/icons'
import { useCan } from '../../auth/permissions'
import { useApiError } from '../../api/errors'
import { saveBlob } from '../../api/http'
import { useFmt } from '../../utils/format'
import { documentsApi, useDocMutation, useDocument } from './api'
import { formatBytes } from './folders'
import type { Doc, DocumentVersion } from '../../api/types'
import { StatusTag } from '../../components/ui/StatusTag'

/** R3.6: every version of a file. Upload a new one, download or restore an old one. */
export function VersionsDrawer({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const live = useDocument(doc.id)
  const d = live.data ?? doc
  const f = useFmt()
  const showError = useApiError()
  const canUpload = useCan('DOCS_UPLOAD')
  const canEdit = useCan('DOCS_EDIT')
  const canDownload = useCan('DOCS_DOWNLOAD')
  const add = useDocMutation((file: File) => documentsApi.newVersion(d.id, file))
  const restore = useDocMutation((v: number) => documentsApi.restoreVersion(d.id, v))
  return (
    <Drawer open onClose={onClose} title={`Versions of ${d.name}`} size={620}>
      {canUpload && (
        <Upload showUploadList={false} beforeUpload={(file) => { add.mutateAsync(file).catch((e) => showError(e)); return false }}>
          <Button icon={<UploadOutlined />} loading={add.isPending} style={{ marginBottom: 12 }}>Upload a new version</Button>
        </Upload>
      )}
      <Table<DocumentVersion>
        rowKey="version"
        size="small"
        pagination={false}
        dataSource={[...d.versions].sort((a, b) => b.version - a.version)}
        columns={[
          { title: 'Version', dataIndex: 'version', render: (v: number) => <span>v{v} {v === d.currentVersion && <StatusTag tone="success">Current</StatusTag>}</span> },
          { title: 'Uploaded', render: (_, v) => <span>{f.dateTime(v.uploadedAt)}<Typography.Text type="secondary" className="app-block app-small">{v.uploadedByName}</Typography.Text></span> },
          { title: 'Size', dataIndex: 'sizeBytes', render: (n: number) => formatBytes(n) },
          { title: 'Scan', dataIndex: 'scanStatus', render: (s: string) => <Tag color={s === 'CLEAN' ? 'green' : 'red'}>{s === 'CLEAN' ? 'Clean' : s.toLowerCase()}</Tag> },
          {
            title: '',
            align: 'right',
            render: (_, v) => (
              <Space size={0}>
                {canDownload && v.scanStatus === 'CLEAN' && (
                  <Button size="small" type="link" onClick={() => documentsApi.content(d.id, { version: v.version, attachment: true }).then((r) => saveBlob(r.blob, d.name)).catch((e) => showError(e))}>Download</Button>
                )}
                {canEdit && v.version !== d.currentVersion && <Button size="small" type="link" onClick={() => restore.mutateAsync(v.version).catch((e) => showError(e))}>Make current</Button>}
              </Space>
            ),
          },
        ]}
      />
    </Drawer>
  )
}
