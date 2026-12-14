import { useState, type CSSProperties } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router'
import { Alert, App, Button, Checkbox, DatePicker, Form, Input, InputNumber, List, Radio, Select, Space, Spin, Steps, Switch, Tag, Typography } from 'antd'
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import dayjs, { type Dayjs } from 'dayjs'
import { PageHeader } from '../../components/ui/PageHeader'
import { useApiError } from '../../api/errors'
import { useMut } from '../../api/useMut'
import { loadPdfjs } from '../../forms/pdfjs'
import { ClientPicker } from '../clients/ClientPicker'
import { usePortalUsers } from '../clients/api'
import { documentsApi, useDocuments } from '../documents/api'
import { useTerms } from '../terms/useTerm'
import { FIELD_LABEL, isForm8879, sigKeys, signaturesApi, SIGNER_COLORS } from './api'
import { FieldPlacer } from './FieldPlacer'
import { newField, type DraftField } from './placement'
import type { Doc, FieldType } from '../../api/types'
import { StatusTag } from '../../components/ui/StatusTag'
import { EmptyState } from '../../components/ui/EmptyState'

interface DraftSigner { id: string; name: string; email: string; clientUserId: string | null; order: number }
const sid = () => `sgr-${Math.random().toString(36).slice(2, 10)}`

/** R10.1 to R10.4, R10.8: pick a PDF, add signers, place fields, set expiry, send. */
export default function SignatureWizard() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const t = useTerms()
  const showError = useApiError()
  const { message } = App.useApp()
  const [step, setStep] = useState(0)
  const [clientId, setClientId] = useState<string | undefined>(params.get('clientId') ?? undefined)
  const [docId, setDocId] = useState<string | undefined>(params.get('documentId') ?? undefined)
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [signers, setSigners] = useState<DraftSigner[]>([])
  const [sequential, setSequential] = useState(false)
  const [fields, setFields] = useState<DraftField[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [activeSigner, setActiveSigner] = useState<string | null>(null)
  const [page, setPage] = useState(0)
  const [expires, setExpires] = useState<Dayjs>(() => dayjs().add(14, 'day'))
  const [ack8879, setAck8879] = useState(false)

  const docs = useDocuments({ clientId, size: 500 }, !!clientId)
  const pdfs = (docs.data?.items ?? []).filter((d) => d.contentType === 'application/pdf' && d.versions.find((v) => v.version === d.currentVersion)?.scanStatus === 'CLEAN')
  const doc: Doc | undefined = pdfs.find((d) => d.id === docId)
  const pdf = useQuery({
    queryKey: ['signature-source', docId, doc?.currentVersion],
    enabled: !!doc,
    staleTime: Infinity,
    queryFn: async () => {
      const r = await documentsApi.content(doc!.id)
      const data = new Uint8Array(await r.blob.arrayBuffer())
      const lib = await loadPdfjs()
      const p = await lib.getDocument({ data: data.slice() }).promise
      return { data, pages: p.numPages }
    },
  })
  const portalUsers = usePortalUsers(clientId)
  const create = useMut(async (send: boolean) => {
    const s = await signaturesApi.create({ clientId: clientId!, title: title.trim(), message: note.trim() || null, sourceDocumentId: docId!, signers, fields, sequential, expiresAt: expires.endOf('day').toISOString() })
    return send ? signaturesApi.send(s.id) : s
  }, sigKeys.all)
  const needs8879 = !!doc && isForm8879(doc.name, doc.docType)
  const missingSig = signers.filter((s) => !fields.some((f) => f.signerId === s.id && f.type === 'SIGNATURE'))

  const canNext = [
    !!clientId && !!doc && !!title.trim(),
    signers.length > 0 && signers.every((s) => s.name.trim() && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.email)),
    missingSig.length === 0 && fields.length > 0,
    !needs8879 || ack8879,
  ][step]

  const addField = (type: FieldType) => {
    const signer = activeSigner ?? signers[0]?.id
    if (!signer) return
    const f = newField(type, signer, page, fields.filter((x) => x.page === page).length)
    setFields([...fields, f])
    setSelected(f.id)
  }

  const finish = async (send: boolean) => {
    try {
      const s = await create.mutateAsync(send)
      message.success(send ? 'Sent for signature' : 'Draft saved')
      navigate(`/signatures/${s.id}`)
    } catch (e) {
      showError(e)
    }
  }

  return (
    <>
      <PageHeader title="New signature request" breadcrumbs={[{ title: 'E-Signatures', to: '/signatures' }, { title: 'New' }]} />
      <div className="p-card">
        <Steps current={step} size="small" style={{ marginBottom: 20 }} items={[{ title: 'Document' }, { title: 'Signers' }, { title: 'Fields' }, { title: 'Review and send' }]} />

        {step === 0 && (
          <Form layout="vertical" style={{ maxWidth: 560 }}>
            <Form.Item label={t.client} required>
              <ClientPicker value={clientId} onChange={(v) => { setClientId(v); setDocId(undefined); setSigners([]); setFields([]) }} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item label="PDF to sign" required extra={clientId && !docs.isPending && !pdfs.length ? 'This client has no PDF files yet. Upload one in Documents first.' : 'Only clean PDF files can be signed.'}>
              <Select
                showSearch={{ optionFilterProp: 'label' }}
                disabled={!clientId}
                value={docId}
                loading={docs.isFetching}
                aria-label="PDF to sign"
                onChange={(v) => { setDocId(v); setFields([]); const d = pdfs.find((x) => x.id === v); if (d && !title) setTitle(d.name.replace(/\.pdf$/i, '')) }}
                options={pdfs.map((d) => ({ value: d.id, label: d.name }))}
              />
            </Form.Item>
            <Form.Item label="Title" required><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} aria-label="Title" /></Form.Item>
            <Form.Item label="Message to signers"><Input.TextArea value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} autoSize={{ minRows: 2 }} aria-label="Message to signers" /></Form.Item>
            {needs8879 && <Form8879Note />}
          </Form>
        )}

        {step === 1 && (
          <div style={{ maxWidth: 720 }}>
            <Space wrap style={{ marginBottom: 12 }}>
              <Select
                placeholder="Add a portal user"
                style={{ width: 280 }}
                aria-label="Add a portal user"
                value={null}
                options={(portalUsers.data?.items ?? []).filter((u) => !signers.some((s) => s.clientUserId === u.id)).map((u) => ({ value: u.id, label: `${u.name} (${u.email})` }))}
                onChange={(id) => { const u = portalUsers.data?.items.find((x) => x.id === id); if (u) setSigners([...signers, { id: sid(), name: u.name, email: u.email, clientUserId: u.id, order: signers.length + 1 }]) }}
                notFoundContent="No portal users left. Add someone by name and email."
              />
              <Button icon={<PlusOutlined />} onClick={() => setSigners([...signers, { id: sid(), name: '', email: '', clientUserId: null, order: signers.length + 1 }])}>Add by name and email</Button>
            </Space>
            <div style={{ marginBottom: 12 }}><Switch checked={sequential} onChange={setSequential} aria-label="Sign in order" /> <span style={{ marginInlineStart: 8 }}>Sign in order (each signer gets it after the one before has signed)</span></div>
            <List
              bordered
              dataSource={signers}
              locale={{ emptyText: <EmptyState compact title="Add at least one signer" /> }}
              renderItem={(s, i) => (
                <List.Item actions={[
                  <Button key="u" size="small" type="text" icon={<ArrowUpOutlined />} aria-label="Move up" disabled={i === 0} onClick={() => { const n = [...signers]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; setSigners(n.map((x, k) => ({ ...x, order: k + 1 }))) }} />,
                  <Button key="d" size="small" type="text" icon={<ArrowDownOutlined />} aria-label="Move down" disabled={i === signers.length - 1} onClick={() => { const n = [...signers]; [n[i + 1], n[i]] = [n[i], n[i + 1]]; setSigners(n.map((x, k) => ({ ...x, order: k + 1 }))) }} />,
                  <Button key="x" size="small" type="text" danger icon={<DeleteOutlined />} aria-label={`Remove signer ${i + 1}`} onClick={() => { setSigners(signers.filter((x) => x.id !== s.id).map((x, k) => ({ ...x, order: k + 1 }))); setFields(fields.filter((f) => f.signerId !== s.id)) }} />,
                ]}>
                  <Space wrap>
                    <Tag color={SIGNER_COLORS[i % SIGNER_COLORS.length]}>{sequential ? `${i + 1}.` : 'Signer'}</Tag>
                    <Input value={s.name} disabled={!!s.clientUserId} placeholder="Full name" aria-label={`Signer ${i + 1} name`} style={{ width: 200 }} onChange={(e) => setSigners(signers.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)))} />
                    <Input value={s.email} disabled={!!s.clientUserId} placeholder="Email" aria-label={`Signer ${i + 1} email`} style={{ width: 240 }} onChange={(e) => setSigners(signers.map((x) => (x.id === s.id ? { ...x, email: e.target.value.trim() } : x)))} />
                    {s.clientUserId ? <StatusTag tone="success">Portal user</StatusTag> : <Tag>Signs after joining the portal</Tag>}
                  </Space>
                </List.Item>
              )}
            />
          </div>
        )}

        {step === 2 && (
          <div className="p-sig-editor">
            <div className="p-sig-tools">
              <Typography.Text strong>Signer</Typography.Text>
              <Radio.Group value={activeSigner ?? signers[0]?.id} onChange={(e) => setActiveSigner(e.target.value)} className="p-sig-signers">
                {signers.map((s, i) => <Radio key={s.id} value={s.id}><span className="p-signer-name" style={{ '--sig-color': SIGNER_COLORS[i % SIGNER_COLORS.length] } as CSSProperties}>{s.name || `Signer ${i + 1}`}</span></Radio>)}
              </Radio.Group>
              <Typography.Text strong>Add to page</Typography.Text>
              <Space style={{ margin: '6px 0' }}>
                <InputNumber size="small" min={1} max={pdf.data?.pages ?? 1} value={page + 1} onChange={(v) => setPage(Math.max(0, Number(v ?? 1) - 1))} aria-label="Page for new fields" />
                <Typography.Text type="secondary">of {pdf.data?.pages ?? '...'}</Typography.Text>
              </Space>
              <Space direction="vertical" style={{ width: '100%' }}>
                {(['SIGNATURE', 'INITIALS', 'DATE', 'TEXT'] as FieldType[]).map((type) => <Button key={type} block onClick={() => addField(type)}>{FIELD_LABEL[type]}</Button>)}
              </Space>
              {selected && fields.find((f) => f.id === selected) && (
                <Checkbox style={{ marginTop: 12 }} checked={fields.find((f) => f.id === selected)!.required} onChange={(e) => setFields(fields.map((f) => (f.id === selected ? { ...f, required: e.target.checked } : f)))}>Selected field is required</Checkbox>
              )}
              <Typography.Paragraph type="secondary" className="app-small app-mt-3">Drag a field to move it and its corner to resize it. With the keyboard: Tab to a field, arrows move it, Delete removes it.</Typography.Paragraph>
              {missingSig.length > 0 && <Alert type="info" showIcon title={`Each signer needs a signature field: ${missingSig.map((s) => s.name || 'unnamed').join(', ')}`} />}
            </div>
            <div className="p-sig-doc">
              {pdf.data ? (
                <FieldPlacer data={pdf.data.data} pages={pdf.data.pages} fields={fields} signerIds={signers.map((s) => s.id)} onChange={setFields} selected={selected} onSelect={setSelected} />
              ) : pdf.isError ? <Alert type="error" title="The PDF could not be loaded." /> : <Spin />}
            </div>
          </div>
        )}

        {step === 3 && (
          <div style={{ maxWidth: 640 }}>
            <Typography.Paragraph><strong>{title}</strong> for {signers.length} signer{signers.length === 1 ? '' : 's'}{sequential ? ', in order' : ''}, {fields.length} field{fields.length === 1 ? '' : 's'}.</Typography.Paragraph>
            <Form layout="vertical">
              <Form.Item label="Expires on" extra="Unsigned requests close at the end of this day.">
                <DatePicker value={expires} onChange={(d) => d && setExpires(d)} disabledDate={(d) => d.isBefore(dayjs().add(1, 'day'), 'day') || d.isAfter(dayjs().add(90, 'day'))} aria-label="Expires on" />
              </Form.Item>
            </Form>
            {needs8879 && (
              <>
                <Form8879Note />
                <Checkbox checked={ack8879} onChange={(e) => setAck8879(e.target.checked)} style={{ marginTop: 8 }}>I confirmed the taxpayer's identity as the IRS requires for Form 8879.</Checkbox>
              </>
            )}
            <Typography.Paragraph type="secondary" style={{ marginTop: 12 }}>Signers get an email that a document is waiting, with a link to the portal. The email has no document details.</Typography.Paragraph>
          </div>
        )}

        <Space style={{ marginTop: 20 }}>
          {step > 0 && <Button onClick={() => setStep(step - 1)}>Back</Button>}
          {step < 3 && <Button type="primary" disabled={!canNext} onClick={() => setStep(step + 1)}>Next</Button>}
          {step === 3 && (
            <>
              <Button onClick={() => finish(false)} loading={create.isPending}>Save as draft</Button>
              <Button type="primary" disabled={!canNext} onClick={() => finish(true)} loading={create.isPending}>Send for signature</Button>
            </>
          )}
        </Space>
      </div>
    </>
  )
}

/** R10.8: the legal note shown for Form 8879. */
function Form8879Note() {
  return (
    <Alert
      type="warning"
      showIcon
      title="Form 8879 (IRS e-file signature authorization)"
      description="The IRS accepts electronic signatures on Form 8879 only after the taxpayer's identity is verified (IRS Publication 1345). In this phase signers are identified by their portal sign-in; record how you verified identity before you send. Keep the signed form and the completion certificate for three years."
    />
  )
}
