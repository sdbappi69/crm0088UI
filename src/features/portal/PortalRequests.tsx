import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Card, List, Progress, Tag, Typography, Upload } from 'antd'
import { UploadOutlined } from '@ant-design/icons'
import { useApiError } from '../../api/errors'
import { useFmt } from '../../utils/format'
import { ITEM_STATUS } from '../requests/api'
import { pk, portalApi, usePortal } from './api'
import { useClientId } from './profileContext'
import { StatusTag } from '../../components/ui/StatusTag'
import { EmptyState } from '../../components/ui/EmptyState'

/** R12.4: upload against each requested item; rejected items show the reason and can be uploaded again. */
export default function PortalRequests() {
  const clientId = useClientId()
  const qc = useQueryClient()
  const f = useFmt()
  const showError = useApiError()
  const { message } = App.useApp()
  const requests = usePortal('requests', portalApi.requests, { poll: true })
  const [busy, setBusy] = useState<{ item: string; p: number } | null>(null)
  const upload = async (requestId: string, itemId: string, files: File[]) => {
    setBusy({ item: itemId, p: 0 })
    try {
      await portalApi.uploadItem(requestId, itemId, files, (p) => setBusy({ item: itemId, p }))
      message.success('Uploaded. Your firm will review it.')
      await qc.invalidateQueries({ queryKey: pk(clientId) })
    } catch (e) {
      showError(e)
    } finally {
      setBusy(null)
    }
  }
  const list = requests.data ?? []
  return (
    <div className="p-portal-page">
      <h1 className="app-h1 p-portal-title">Requests</h1>
      {requests.isPending ? null : list.length === 0 ? <EmptyState compact title="Your firm has not asked for anything right now." /> : list.map((r) => (
        <Card key={r.id} style={{ marginBottom: 16 }} title={<span className="p-truncate">{r.title}</span>} extra={r.status === 'COMPLETE' ? <StatusTag tone="success">Complete</StatusTag> : r.dueDate ? <Tag>Due {f.date(r.dueDate)}</Tag> : null}>
          {r.instructions && <Typography.Paragraph className="app-pre">{r.instructions}</Typography.Paragraph>}
          <List
            dataSource={r.items}
            renderItem={(i) => {
              const canUpload = r.status !== 'COMPLETE' && i.status !== 'ACCEPTED'
              return (
                <List.Item>
                  <div style={{ width: '100%' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <span><strong>{i.name}</strong>{!i.required && <Typography.Text type="secondary"> (optional)</Typography.Text>}</span>
                      <StatusTag kind="requestItem" status={i.status}>{ITEM_STATUS[i.status].label}</StatusTag>
                    </div>
                    {i.description && <Typography.Text type="secondary">{i.description}</Typography.Text>}
                    {i.status === 'REJECTED' && i.rejectionReason && <Alert type="error" showIcon style={{ marginTop: 6 }} title="Please upload this again" description={i.rejectionReason} />}
                    {i.documentNames.length > 0 && <div className="app-small app-mt-1">Sent: {i.documentNames.join(', ')}</div>}
                    {canUpload && (
                      <Upload multiple showUploadList={false} disabled={!!busy} beforeUpload={(file, files) => { if (file === files[0]) void upload(r.id, i.id, files as File[]); return false }}>
                        <Button size="small" icon={<UploadOutlined />} style={{ marginTop: 6 }} aria-label={`${i.status === 'PENDING' ? 'Upload' : 'Upload again'}: ${i.name}`}>{i.status === 'PENDING' ? 'Upload' : 'Upload again'}</Button>
                      </Upload>
                    )}
                    {busy?.item === i.id && <Progress size="small" percent={Math.round(busy.p * 100)} />}
                  </div>
                </List.Item>
              )
            }}
          />
        </Card>
      ))}
    </div>
  )
}
