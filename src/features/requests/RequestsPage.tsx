import { lazy, Suspense, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { App, Button, Descriptions, Empty, Input, List, Modal, Popconfirm, Progress, Result, Select, Space, Switch, Table, Tag, Typography } from 'antd'
import { BellOutlined, CheckOutlined, CloseOutlined, FileOutlined, PlusOutlined } from '@ant-design/icons'
import { PageHeader } from '../../components/ui/PageHeader'
import { useCan } from '../../auth/permissions'
import { useApiError } from '../../api/errors'
import { useMut } from '../../api/useMut'
import { useFmt } from '../../utils/format'
import { ClientPicker } from '../clients/ClientPicker'
import { useTerms } from '../terms/useTerm'
import { ITEM_STATUS, REQUEST_STATUS, reqKeys, requestsApi, useRequest, useRequests, type RequestQuery } from './api'
import { RequestForm } from './RequestForm'
import type { DocumentRequest, RequestItem, RequestStatus } from '../../api/types'

const Viewer = lazy(() => import('../documents/viewer/DocumentViewer'))

const isOverdue = (r: DocumentRequest) => !!r.dueDate && r.dueDate < new Date().toISOString().slice(0, 10) && (r.status === 'OPEN' || r.status === 'PARTIAL')
const progress = (r: DocumentRequest) => Math.round((r.items.filter((i) => i.status === 'ACCEPTED').length / Math.max(1, r.items.length)) * 100)

/** R12: document requests. /requests/:id shows one request. */
export default function RequestsPage() {
  const { id } = useParams()
  return id ? <RequestDetail id={id} /> : <RequestsList />
}

function RequestsList() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const t = useTerms()
  const f = useFmt()
  const [creating, setCreating] = useState(false)
  const canManage = useCan('REQUESTS_MANAGE')
  const query: RequestQuery = {
    status: (params.get('status') as RequestStatus) || undefined,
    clientId: params.get('clientId') || undefined,
    overdue: params.get('overdue') === 'true' || undefined,
    q: params.get('q') || undefined,
    page: Number(params.get('page') ?? 0),
    size: 25,
  }
  const list = useRequests(query)
  const set = (k: string, v: string | undefined) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    if (k !== 'page') next.delete('page')
    setParams(next, { replace: true })
  }
  return (
    <>
      <PageHeader title="Document Requests" subtitle={`Ask ${t.lc.clients} for documents and track what came in.`} actions={canManage && <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>New request</Button>} />
      <div className="p-card">
        <Space wrap style={{ marginBottom: 12 }}>
          <Input.Search allowClear defaultValue={query.q} placeholder={`Title or ${t.lc.client}`} aria-label="Search requests" onSearch={(v) => set('q', v || undefined)} style={{ width: 240 }} />
          <Select allowClear placeholder="Any status" aria-label="Status" style={{ width: 150 }} value={query.status} onChange={(v) => set('status', v)} options={Object.entries(REQUEST_STATUS).map(([k, v]) => ({ value: k, label: v.label }))} />
          <ClientPicker value={query.clientId} onChange={(v) => set('clientId', v)} style={{ width: 260 }} placeholder={`Any ${t.lc.client}`} />
          <Space size={4}><Switch size="small" checked={!!query.overdue} onChange={(v) => set('overdue', v ? 'true' : undefined)} aria-label="Overdue only" /><span>Overdue only</span></Space>
        </Space>
        <Table<DocumentRequest>
          rowKey="id"
          loading={list.isPending}
          dataSource={list.data?.items ?? []}
          scroll={{ x: 760 }}
          onRow={(r) => ({ onClick: () => navigate(`/requests/${r.id}`), style: { cursor: 'pointer' } })}
          pagination={{ current: (query.page ?? 0) + 1, pageSize: 25, total: list.data?.total ?? 0, showSizeChanger: false, onChange: (p) => set('page', String(p - 1)) }}
          columns={[
            { title: 'Request', render: (_, r) => <Link to={`/requests/${r.id}`} onClick={(e) => e.stopPropagation()}>{r.title}</Link> },
            { title: t.client, dataIndex: 'clientName' },
            { title: 'Status', width: 130, render: (_, r) => <Tag color={REQUEST_STATUS[r.status].color}>{REQUEST_STATUS[r.status].label}</Tag> },
            { title: 'Received', width: 150, render: (_, r) => <Progress size="small" aria-label={`${r.items.filter((i) => i.status === 'ACCEPTED').length} of ${r.items.length} accepted`} percent={progress(r)} format={() => `${r.items.filter((i) => i.status === 'ACCEPTED').length}/${r.items.length}`} /> },
            { title: 'Due', width: 130, render: (_, r) => (r.dueDate ? <span style={{ color: isOverdue(r) ? 'var(--p-danger, #dc2626)' : undefined }}>{f.date(r.dueDate)}{isOverdue(r) && <Tag color="red" style={{ marginInlineStart: 6 }}>Overdue</Tag>}</span> : '') },
          ]}
        />
      </div>
      {creating && <RequestForm clientId={query.clientId} onClose={() => setCreating(false)} onSaved={(r) => { setCreating(false); navigate(`/requests/${r.id}`) }} />}
    </>
  )
}

function RequestDetail({ id }: { id: string }) {
  const req = useRequest(id)
  const f = useFmt()
  const t = useTerms()
  const navigate = useNavigate()
  const showError = useApiError()
  const { message } = App.useApp()
  const canManage = useCan('REQUESTS_MANAGE')
  const [viewing, setViewing] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState<RequestItem | null>(null)
  const review = useMut((v: { itemId: string; decision: 'ACCEPT' | 'REJECT'; reason?: string }) => requestsApi.review(id, v.itemId, v), reqKeys.all)
  const remind = useMut(() => requestsApi.remind(id), reqKeys.all)
  const cancel = useMut(() => requestsApi.cancel(id), reqKeys.all)
  if (req.isError) return <Result status="404" title="This request is not available" extra={<Button onClick={() => navigate('/requests')}>Back to requests</Button>} />
  const r = req.data
  if (!r) return null
  const open = r.status === 'OPEN' || r.status === 'PARTIAL'
  return (
    <>
      <PageHeader
        title={r.title}
        breadcrumbs={[{ title: 'Document Requests', to: '/requests' }, { title: r.title }]}
        actions={canManage && open && (
          <Space>
            <Button icon={<BellOutlined />} loading={remind.isPending} onClick={() => remind.mutateAsync(undefined).then(() => message.success('Reminder sent')).catch((e) => showError(e))}>Remind now</Button>
            <Popconfirm title="Cancel this request? The client will no longer see it." okText="Cancel request" okButtonProps={{ danger: true }} cancelText="Keep it" onConfirm={() => cancel.mutateAsync(undefined).catch((e) => showError(e))}>
              <Button danger>Cancel request</Button>
            </Popconfirm>
          </Space>
        )}
      />
      <div className="p-card" style={{ marginBottom: 16 }}>
        <Descriptions size="small" column={{ xs: 1, sm: 2, lg: 3 }}>
          <Descriptions.Item label={t.client}><Link to={`/clients/${r.clientId}`}>{r.clientName}</Link></Descriptions.Item>
          <Descriptions.Item label="Status"><Tag color={REQUEST_STATUS[r.status].color}>{REQUEST_STATUS[r.status].label}</Tag>{isOverdue(r) && <Tag color="red">Overdue</Tag>}</Descriptions.Item>
          <Descriptions.Item label="Due">{r.dueDate ? f.date(r.dueDate) : 'No due date'}</Descriptions.Item>
          <Descriptions.Item label="Reminders">{r.reminder.enabled ? `Every ${r.reminder.everyDays} days, then every ${r.reminder.afterDueEveryDays} after the due date, at most ${r.reminder.max}` : 'Off'}; {r.reminder.sentCount} sent</Descriptions.Item>
          <Descriptions.Item label="Created">{f.dateTime(r.createdAt)}</Descriptions.Item>
        </Descriptions>
        {r.instructions && <Typography.Paragraph style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>{r.instructions}</Typography.Paragraph>}
      </div>
      <div className="p-card">
        <List
          dataSource={r.items}
          renderItem={(i) => (
            <List.Item
              actions={canManage && open && (i.status === 'RECEIVED' || i.status === 'REJECTED' || i.status === 'ACCEPTED') ? [
                <Button key="a" size="small" icon={<CheckOutlined />} disabled={i.status === 'ACCEPTED'} onClick={() => review.mutateAsync({ itemId: i.id, decision: 'ACCEPT' }).catch((e) => showError(e))}>Accept</Button>,
                <Button key="r" size="small" danger icon={<CloseOutlined />} disabled={i.status === 'REJECTED'} onClick={() => setRejecting(i)}>Reject</Button>,
              ] : []}
            >
              <List.Item.Meta
                title={<Space wrap size={6}><span>{i.name}</span><Tag color={ITEM_STATUS[i.status].color}>{ITEM_STATUS[i.status].label}</Tag>{!i.required && <Tag>Optional</Tag>}</Space>}
                description={
                  <>
                    {i.description && <div>{i.description}</div>}
                    {i.rejectionReason && <Typography.Text type="danger">Rejected: {i.rejectionReason}</Typography.Text>}
                    {i.documentIds.length > 0 && (
                      <div style={{ marginTop: 4 }}>
                        {i.documentIds.map((d, n) => <Button key={d} size="small" icon={<FileOutlined />} style={{ marginInlineEnd: 4, marginTop: 4 }} onClick={() => setViewing(d)}>File {n + 1}</Button>)}
                        {i.receivedAt && <Typography.Text type="secondary" style={{ fontSize: 12 }}>Received {f.dateTime(i.receivedAt)}</Typography.Text>}
                      </div>
                    )}
                  </>
                }
              />
            </List.Item>
          )}
          locale={{ emptyText: <Empty description="No items" /> }}
        />
      </div>
      {rejecting && <RejectDialog item={rejecting} onClose={() => setRejecting(null)} onReject={(reason) => review.mutateAsync({ itemId: rejecting.id, decision: 'REJECT', reason }).then(() => setRejecting(null))} />}
      {viewing && <Suspense fallback={null}><Viewer id={viewing} onClose={() => setViewing(null)} /></Suspense>}
    </>
  )
}

function RejectDialog({ item, onClose, onReject }: { item: RequestItem; onClose: () => void; onReject: (reason: string) => Promise<unknown> }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const showError = useApiError()
  return (
    <Modal
      open
      title={`Reject ${item.name}?`}
      okText="Reject"
      okButtonProps={{ danger: true, disabled: !reason.trim(), loading: busy }}
      onCancel={onClose}
      onOk={() => { setBusy(true); onReject(reason.trim()).catch((e) => showError(e)).finally(() => setBusy(false)) }}
    >
      <Typography.Paragraph>The client sees this reason in the portal and can upload again.</Typography.Paragraph>
      <Input.TextArea autoFocus value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} autoSize={{ minRows: 2 }} aria-label="Reason" placeholder="For example: the page with the totals is missing" />
    </Modal>
  )
}
