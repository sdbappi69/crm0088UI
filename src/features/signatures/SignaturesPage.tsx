import { useNavigate, useParams, useSearchParams, Link } from 'react-router'
import { App, Button, Descriptions, Popconfirm, Result, Select, Space, Table, Timeline, Tooltip, Typography } from 'antd'
import { BellOutlined, CheckCircleOutlined, CloseCircleOutlined, CloudDownloadOutlined, PlusOutlined } from '@ant-design/icons'
import { PageHeader } from '../../components/ui/PageHeader'
import { useCan } from '../../auth/permissions'
import { useApiError } from '../../api/errors'
import { saveBlob } from '../../api/http'
import { useMut } from '../../api/useMut'
import { useFmt } from '../../utils/format'
import { ClientPicker } from '../clients/ClientPicker'
import { documentsApi } from '../documents/api'
import { useTerms } from '../terms/useTerm'
import { SIG_STATUS, sigKeys, signaturesApi, SIGNER_STATUS, useAuditTrail, useSignature, useSignatures } from './api'
import type { SignatureRequest, SignatureStatus, Signer } from '../../api/types'
import { StatusTag } from '../../components/ui/StatusTag'

/** R10: signature requests list (/signatures) and detail (/signatures/:id). */
export default function SignaturesPage() {
  const { id } = useParams()
  return id ? <SignatureDetail id={id} /> : <SignaturesList />
}

function SignaturesList() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const t = useTerms()
  const f = useFmt()
  const status = (params.get('status') as SignatureStatus) || undefined
  const clientId = params.get('clientId') || undefined
  const page = Number(params.get('page') ?? 0)
  const list = useSignatures({ status, clientId, page, size: 25 })
  const set = (k: string, v: string | undefined) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    if (k !== 'page') next.delete('page')
    setParams(next, { replace: true })
  }
  return (
    <>
      <PageHeader eyebrow="Client exchange" title="E-Signatures" subtitle="Send PDFs for signature and keep the signed copy with its audit trail." actions={<Button type="primary" icon={<PlusOutlined />} onClick={() => navigate(`/signatures/new${clientId ? `?clientId=${clientId}` : ''}`)}>New request</Button>} />
      <div className="p-card">
        <Space wrap className="app-mb-3">
          <Select allowClear placeholder="Any status" aria-label="Status" className="app-w-190" value={status} onChange={(v) => set('status', v)} options={Object.entries(SIG_STATUS).map(([k, v]) => ({ value: k, label: v.label }))} />
          <ClientPicker value={clientId} onChange={(v) => set('clientId', v)} style={{ width: 280 }} placeholder={`Any ${t.lc.client}`} />
        </Space>
        <Table<SignatureRequest>
          rowKey="id"
          loading={list.isPending}
          dataSource={list.data?.items ?? []}
          scroll={{ x: 720 }}
          onRow={(r) => ({ onClick: () => navigate(`/signatures/${r.id}`), style: { cursor: 'pointer' } })}
          pagination={{ current: page + 1, pageSize: 25, total: list.data?.total ?? 0, showSizeChanger: false, onChange: (p) => set('page', String(p - 1)) }}
          columns={[
            { title: 'Request', render: (_, r) => <Link to={`/signatures/${r.id}`} onClick={(e) => e.stopPropagation()}>{r.title}</Link> },
            { title: t.client, dataIndex: 'clientName' },
            { title: 'Status', width: 170, render: (_, r) => <StatusTag kind="signature" status={r.status}>{SIG_STATUS[r.status].label}</StatusTag> },
            { title: 'Signed', width: 90, render: (_, r) => `${r.signers.filter((s) => s.status === 'SIGNED').length}/${r.signers.length}` },
            { title: 'Created', width: 130, render: (_, r) => f.date(r.createdAt) },
          ]}
        />
      </div>
    </>
  )
}

function SignatureDetail({ id }: { id: string }) {
  const sig = useSignature(id)
  const trail = useAuditTrail(id)
  const f = useFmt()
  const t = useTerms()
  const navigate = useNavigate()
  const showError = useApiError()
  const { message } = App.useApp()
  const canManage = useCan('SIGNATURES_MANAGE')
  const canDownload = useCan('DOCS_DOWNLOAD')
  const send = useMut(() => signaturesApi.send(id), sigKeys.all)
  const remind = useMut(() => signaturesApi.remind(id), sigKeys.all)
  const cancel = useMut(() => signaturesApi.cancel(id), sigKeys.all)
  if (sig.isError) return <Result status="404" title="This signature request is not available" extra={<Button onClick={() => navigate('/signatures')}>Back</Button>} />
  const s = sig.data
  if (!s) return null
  const open = s.status === 'SENT' || s.status === 'PARTIALLY_SIGNED'
  const download = (docId: string, name: string) => documentsApi.content(docId, { attachment: true }).then((r) => saveBlob(r.blob, r.fileName || name)).catch((e) => showError(e))
  return (
    <>
      <PageHeader
        eyebrow="Client exchange"
        title={s.title}
        breadcrumbs={[{ title: 'E-Signatures', to: '/signatures' }, { title: s.title }]}
        actions={
          <Space wrap>
            {s.status === 'COMPLETED' && canDownload && s.signedDocumentId && <Button icon={<CloudDownloadOutlined />} onClick={() => download(s.signedDocumentId!, `${s.title} (signed).pdf`)}>Signed PDF</Button>}
            {s.status === 'COMPLETED' && canDownload && s.certificateDocumentId && <Button icon={<CloudDownloadOutlined />} onClick={() => download(s.certificateDocumentId!, `${s.title} certificate.pdf`)}>Certificate</Button>}
            {canManage && s.status === 'DRAFT' && <Button type="primary" loading={send.isPending} onClick={() => send.mutateAsync(undefined).then(() => message.success('Sent for signature')).catch((e) => showError(e))}>Send</Button>}
            {canManage && open && <Button icon={<BellOutlined />} loading={remind.isPending} onClick={() => remind.mutateAsync(undefined).then(() => message.success('Reminder sent')).catch((e) => showError(e))}>Remind</Button>}
            {canManage && (open || s.status === 'DRAFT') && (
              <Popconfirm title="Cancel this request? Signers can no longer sign it." okText="Cancel request" okButtonProps={{ danger: true }} cancelText="Keep it" onConfirm={() => cancel.mutateAsync(undefined).catch((e) => showError(e))}>
                <Button danger>Cancel</Button>
              </Popconfirm>
            )}
          </Space>
        }
      />
      <div className="p-card app-mb-4">
        <Descriptions size="small" column={{ xs: 1, sm: 2, lg: 3 }}>
          <Descriptions.Item label={t.client}><Link to={`/clients/${s.clientId}`}>{s.clientName}</Link></Descriptions.Item>
          <Descriptions.Item label="Status"><StatusTag kind="signature" status={s.status}>{SIG_STATUS[s.status].label}</StatusTag></Descriptions.Item>
          <Descriptions.Item label="Expires">{s.expiresAt ? f.dateTime(s.expiresAt) : 'Not set'}</Descriptions.Item>
          <Descriptions.Item label="Order">{s.sequential ? 'One after another' : 'All at once'}</Descriptions.Item>
          <Descriptions.Item label="Reminders sent">{s.remindersSent}</Descriptions.Item>
          <Descriptions.Item label="Source"><Typography.Text code copyable={s.sourceSha256 ? { text: s.sourceSha256 } : false}>{s.sourceSha256 ? `SHA-256 ${s.sourceSha256.slice(0, 16)}...` : 'n/a'}</Typography.Text> v{s.sourceVersion}</Descriptions.Item>
        </Descriptions>
        {s.message && <Typography.Paragraph type="secondary" style={{ whiteSpace: 'pre-wrap', marginTop: 8 }}>{s.message}</Typography.Paragraph>}
      </div>
      <div className="p-card app-mb-4">
        <Typography.Title level={5}>Signers</Typography.Title>
        <Table<Signer>
          rowKey="id"
          size="small"
          pagination={false}
          dataSource={[...s.signers].sort((a, b) => a.order - b.order)}
          scroll={{ x: 720 }}
          columns={[
            ...(s.sequential ? [{ title: '#', dataIndex: 'order', width: 40 }] : []),
            { title: 'Name', render: (_: unknown, g: Signer) => <span>{g.name}<Typography.Text type="secondary" className="app-block app-small">{g.email}</Typography.Text></span> },
            { title: 'Status', width: 120, render: (_: unknown, g: Signer) => <StatusTag kind="signer" status={g.status}>{SIGNER_STATUS[g.status].label}</StatusTag> },
            { title: 'Consent', width: 160, render: (_: unknown, g: Signer) => (g.consentAt ? f.dateTime(g.consentAt) : '') },
            { title: 'Signed', width: 160, render: (_: unknown, g: Signer) => (g.signedAt ? f.dateTime(g.signedAt) : g.declinedAt ? <Tooltip title={g.declineReason}>Declined {f.date(g.declinedAt)}</Tooltip> : '') },
            { title: 'Verification', render: (_: unknown, g: Signer) => <Typography.Text type="secondary" className="app-small">{[g.identityVerification, g.ip].filter(Boolean).join(', ')}</Typography.Text> },
          ]}
        />
      </div>
      <div className="p-card">
        <Space className="app-mb-3">
          <Typography.Title level={5} className="app-m-0">Audit trail</Typography.Title>
          {trail.data && (trail.data.valid
            ? <StatusTag tone="success" icon={<CheckCircleOutlined />} data-testid="trail-valid">Verified: no event was changed</StatusTag>
            : <StatusTag tone="danger" icon={<CloseCircleOutlined />} data-testid="trail-valid">Broken: the trail was changed</StatusTag>)}
        </Space>
        <Timeline
          items={(trail.data?.events ?? []).map((e) => ({
            children: (
              <div>
                <Typography.Text strong>{e.type.charAt(0) + e.type.slice(1).toLowerCase().replace(/_/g, ' ')}</Typography.Text> <Typography.Text type="secondary">{f.dateTime(e.at)}, {e.actorName}</Typography.Text>
                <div>{e.detail}</div>
                <Typography.Text type="secondary" className="app-small" code>{e.hash.slice(0, 24)}</Typography.Text>
              </div>
            ),
          }))}
        />
      </div>
    </>
  )
}
