import { lazy, Suspense, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { App, Button, Descriptions, Input, List, Modal, Popconfirm, Progress, Result, Select, Space, Switch, Table, Tag, Typography } from 'antd'
import { BellOutlined, CheckOutlined, CloseOutlined, FileOutlined, FileSearchOutlined, PlusOutlined } from '@ant-design/icons'
import { PageHeader } from '../../components/ui/PageHeader'
import { FilterBar } from '../../components/ui/FilterBar'
import { EmptyState } from '../../components/ui/EmptyState'
import { DueDate } from '../../components/ui/DueDate'
import { useCan } from '../../auth/permissions'
import { useApiError } from '../../api/errors'
import { useMut } from '../../api/useMut'
import { useFmt } from '../../utils/format'
import { ClientPicker } from '../clients/ClientPicker'
import { useTerms } from '../terms/useTerm'
import { ITEM_STATUS, REQUEST_STATUS, reqKeys, requestsApi, useRequest, useRequests, type RequestQuery } from './api'
import { RequestForm } from './RequestForm'
import type { DocumentRequest, RequestItem, RequestStatus } from '../../api/types'
import { StatusTag } from '../../components/ui/StatusTag'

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
      <PageHeader eyebrow={list.data ? `Client exchange · ${list.data.total} ${list.data.total === 1 ? 'request' : 'requests'}` : 'Client exchange'} title="Document Requests" description={`Ask ${t.lc.clients} for documents and track what came in.`} />
      <FilterBar
        label="Filter requests"
        search={<Input.Search allowClear defaultValue={query.q} placeholder={`Title or ${t.lc.client}`} aria-label="Search requests" onSearch={(v) => set('q', v || undefined)} className="app-search" />}
        actions={canManage && <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>New request</Button>}
      >
        <Select allowClear placeholder="Any status" aria-label="Status" className="app-w-150" value={query.status} onChange={(v) => set('status', v)} options={Object.entries(REQUEST_STATUS).map(([k, v]) => ({ value: k, label: v.label }))} />
        <ClientPicker value={query.clientId} onChange={(v) => set('clientId', v)} className="app-w-260" placeholder={`Any ${t.lc.client}`} />
        <Space size={4}><Switch size="small" checked={!!query.overdue} onChange={(v) => set('overdue', v ? 'true' : undefined)} aria-label="Overdue only" /><span>Overdue only</span></Space>
      </FilterBar>
      <Table<DocumentRequest>
        rowKey="id"
        loading={list.isPending}
        dataSource={list.data?.items ?? []}
        scroll={{ x: 820 }}
        rowClassName={() => 'p-clickable'}
        onRow={(r) => ({ onClick: () => navigate(`/requests/${r.id}`) })}
        locale={{
          emptyText: list.isPending ? <span /> : query.q || query.status || query.clientId || query.overdue ? (
            <EmptyState compact title="No requests match these filters" onClear={() => setParams({}, { replace: true })} />
          ) : (
            <EmptyState compact art="inbox" title="No document requests yet" description={`Ask a ${t.lc.client} for the documents you need; their uploads land here.`} />
          ),
        }}
        pagination={{ current: (query.page ?? 0) + 1, pageSize: 25, total: list.data?.total ?? 0, showSizeChanger: false, onChange: (p) => set('page', String(p - 1)) }}
        columns={[
          { title: 'Request', render: (_, r) => <span className="app-cell-two"><span className="dash-row-icon" aria-hidden><FileSearchOutlined /></span><span><Link to={`/requests/${r.id}`} onClick={(e) => e.stopPropagation()} className="app-strong">{r.title}</Link><span className="app-cell-sub tabular">{r.items.length} {r.items.length === 1 ? "item" : "items"}</span></span></span> },
          { title: t.client, dataIndex: 'clientName' },
          { title: 'Status', width: 140, render: (_, r) => <StatusTag kind="request" status={r.status}>{REQUEST_STATUS[r.status].label}</StatusTag> },
          { title: 'Received', width: 150, render: (_, r) => <Progress size="small" aria-label={`${r.items.filter((i) => i.status === 'ACCEPTED').length} of ${r.items.length} accepted`} percent={progress(r)} format={() => `${r.items.filter((i) => i.status === 'ACCEPTED').length}/${r.items.length}`} /> },
          { title: 'Due', width: 150, render: (_, r) => (r.dueDate ? <DueDate overdue={isOverdue(r)}>{f.date(r.dueDate)}</DueDate> : '') },
        ]}
      />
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
      <div className="p-card app-mb-4">
        <Descriptions size="small" column={{ xs: 1, sm: 2, lg: 3 }}>
          <Descriptions.Item label={t.client}><Link to={`/clients/${r.clientId}`}>{r.clientName}</Link></Descriptions.Item>
          <Descriptions.Item label="Status"><StatusTag kind="request" status={r.status}>{REQUEST_STATUS[r.status].label}</StatusTag>{isOverdue(r) && <StatusTag tone="danger">Overdue</StatusTag>}</Descriptions.Item>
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
                title={<Space wrap size={6}><span>{i.name}</span><StatusTag kind="requestItem" status={i.status}>{ITEM_STATUS[i.status].label}</StatusTag>{!i.required && <Tag>Optional</Tag>}</Space>}
                description={
                  <>
                    {i.description && <div>{i.description}</div>}
                    {i.rejectionReason && <Typography.Text type="danger">Rejected: {i.rejectionReason}</Typography.Text>}
                    {i.documentIds.length > 0 && (
                      <div className="app-mt-1">
                        {i.documentIds.map((d, n) => <Button key={d} size="small" icon={<FileOutlined />} className="app-me-1 app-mt-1" onClick={() => setViewing(d)}>File {n + 1}</Button>)}
                        {i.receivedAt && <Typography.Text type="secondary" className="app-small">Received {f.dateTime(i.receivedAt)}</Typography.Text>}
                      </div>
                    )}
                  </>
                }
              />
            </List.Item>
          )}
          locale={{ emptyText: <EmptyState compact title="No items" /> }}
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
