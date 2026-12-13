import { useEffect, useRef, useState } from 'react'
import { fixed } from '../../theme/tokens'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router'
import { Alert, App, Button, Card, Checkbox, Empty, Input, List, Modal, Result, Segmented, Space, Spin, Tag, Typography } from 'antd'
import type SignaturePadType from 'signature_pad'
import { useAuth } from '../../auth/AuthProvider'
import { saveBlob } from '../../api/http'
import { useApiError } from '../../api/errors'
import { useFmt } from '../../utils/format'
import { PdfView } from '../../forms/PdfView'
import { loadPdfjs } from '../../forms/pdfjs'
import { SIG_STATUS } from '../signatures/api'
import { toPdfRect } from '../signatures/placement'
import { pk, portalApi, usePortal } from './api'
import { useClientId } from './profileContext'
import type { PortalSignature } from '../../api/types'

/** R10.5, R10.6: the client's signature requests and the signing ceremony. */
export default function PortalSignatures() {
  const { id } = useParams()
  return id ? <SignFlow id={id} /> : <SignatureList />
}

function SignatureList() {
  const list = usePortal('signatures', portalApi.signatures, { poll: true })
  const navigate = useNavigate()
  const f = useFmt()
  return (
    <div className="p-portal-page">
      <Typography.Title level={3} style={{ marginTop: 0 }}>Signatures</Typography.Title>
      <List
        bordered
        loading={list.isPending}
        dataSource={list.data ?? []}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nothing to sign." /> }}
        renderItem={(s) => (
          <List.Item onClick={() => navigate(`/portal/signatures/${s.id}`)} style={{ cursor: 'pointer' }} actions={[s.myTurn ? <Button key="s" type="primary" size="small">Sign</Button> : <Tag key="t" color={SIG_STATUS[s.status].color}>{s.myStatus === 'SIGNED' && s.status !== 'COMPLETED' ? 'You signed' : SIG_STATUS[s.status].label}</Tag>]}>
            <List.Item.Meta title={s.title} description={s.expiresAt && s.myTurn ? `Please sign by ${f.date(s.expiresAt)}` : f.date(s.createdAt)} />
          </List.Item>
        )}
      />
    </div>
  )
}

const ESIGN_TEXT = [
  'You agree to use electronic records and signatures for this document. Your electronic signature has the same legal effect as a handwritten one (ESIGN Act and UETA).',
  'You can ask your firm for a paper copy at no charge, and you can withdraw this consent before you sign by declining. Withdrawing does not affect documents you already signed.',
  'To view and keep these records you need a device with a current web browser and a PDF viewer. You can download the signed document after everyone has signed.',
]

function SignFlow({ id }: { id: string }) {
  const clientId = useClientId()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { me } = useAuth()
  const showError = useApiError()
  const { message } = App.useApp()
  const sig = useQuery({ queryKey: pk(clientId, 'signature', id), queryFn: () => portalApi.signature(id), retry: false })
  const doc = useQuery({
    queryKey: pk(clientId, 'signature-pdf', id, sig.data?.status === 'COMPLETED'),
    enabled: !!sig.data && !!sig.data.consentAt,
    staleTime: Infinity,
    queryFn: async () => {
      const r = await portalApi.signatureDocument(id)
      const data = new Uint8Array(await r.blob.arrayBuffer())
      const lib = await loadPdfjs()
      const pages = (await lib.getDocument({ data: data.slice() }).promise).numPages
      return { data, pages, blob: r.blob, name: r.fileName }
    },
  })
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<'draw' | 'type'>('draw')
  const [typed, setTyped] = useState(me?.user.name ?? '')
  const [image, setImage] = useState<string | null>(null)
  const [initials, setInitials] = useState<string | null>(null)
  const [padFor, setPadFor] = useState<'SIGNATURE' | 'INITIALS' | null>(null)
  const [texts, setTexts] = useState<Record<string, string>>({})
  const [declining, setDeclining] = useState(false)
  const [today] = useState(() => new Date().toISOString().slice(0, 10))

  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: pk(clientId) })])
  if (sig.isError) return <div className="p-portal-page"><Result status="404" title="This request is not available" extra={<Button onClick={() => navigate('/portal/signatures')}>Back</Button>} /></div>
  const s = sig.data
  if (!s) return <div className="p-portal-page"><Spin /></div>
  const typedImage = typed.trim() ? textToPng(typed.trim()) : null
  const sigImage = mode === 'draw' ? image : typedImage
  const initialsImage = mode === 'draw' ? initials : typed.trim() ? textToPng(typed.trim().split(/\s+/).map((w) => w[0]).join('').toUpperCase()) : null
  const needsInitials = s.fields.some((f) => f.type === 'INITIALS')
  const missingText = s.fields.filter((f) => f.type === 'TEXT' && f.required && !texts[f.id]?.trim())
  const ready = !!sigImage && (!needsInitials || !!initialsImage) && missingText.length === 0

  const consent = async () => {
    setBusy(true)
    try {
      await portalApi.consent(id)
      await refresh()
    } catch (e) {
      showError(e)
    } finally {
      setBusy(false)
    }
  }
  const sign = async () => {
    setBusy(true)
    try {
      await portalApi.sign(id, {
        fields: s.fields.map((f) => ({ id: f.id, value: f.type === 'DATE' ? today : f.type === 'TEXT' ? texts[f.id] ?? '' : typed.trim() || me?.user.name || '' })),
        signatureImage: sigImage!,
        initialsImage: initialsImage ?? undefined,
        typedName: typed.trim() || me?.user.name || '',
      })
      await refresh()
      message.success('Signed. Thank you.')
    } catch (e) {
      showError(e)
    } finally {
      setBusy(false)
    }
  }

  const done = s.myStatus === 'SIGNED'
  return (
    <div className="p-portal-page">
      <Button size="small" onClick={() => navigate('/portal/signatures')} style={{ marginBottom: 8 }}>Back</Button>
      <Typography.Title level={3} style={{ marginTop: 0 }}>{s.title}</Typography.Title>
      {s.message && <Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>{s.message}</Typography.Paragraph>}

      {s.status === 'COMPLETED' && (
        <Result status="success" title="Everyone has signed" extra={doc.data && <Button type="primary" onClick={() => saveBlob(doc.data!.blob, doc.data!.name)}>Download the signed copy</Button>} />
      )}
      {done && s.status !== 'COMPLETED' && <Alert type="success" showIcon title="You signed. We will let you know when everyone has signed." style={{ marginBottom: 12 }} />}
      {(s.status === 'DECLINED' || s.status === 'EXPIRED' || s.status === 'CANCELLED') && <Alert type="warning" showIcon title={`This request is ${SIG_STATUS[s.status].label.toLowerCase()}.`} style={{ marginBottom: 12 }} />}
      {!s.myTurn && !done && (s.status === 'SENT' || s.status === 'PARTIALLY_SIGNED') && <Alert type="info" showIcon title="Someone else signs first. We will tell you when it is your turn." style={{ marginBottom: 12 }} />}

      {s.myTurn && !s.consentAt && (
        <Card title="Before you sign" data-testid="esign-consent">
          {ESIGN_TEXT.map((p) => <Typography.Paragraph key={p}>{p}</Typography.Paragraph>)}
          <Checkbox checked={agree} onChange={(e) => setAgree(e.target.checked)}>I agree to sign electronically</Checkbox>
          <Space style={{ marginTop: 12, width: '100%' }} direction="vertical">
            <Button type="primary" block disabled={!agree} loading={busy} onClick={consent}>Continue</Button>
            <Button block danger type="text" onClick={() => setDeclining(true)}>Decline to sign</Button>
          </Space>
        </Card>
      )}

      {s.consentAt && (
        <>
          {doc.data ? (
            <div className="p-portal-pdf">
              <PdfView
                data={doc.data.data}
                pages={Array.from({ length: doc.data.pages }, (_, i) => i)}
                label={s.title}
                overlay={(page, place) => s.status === 'COMPLETED' || done ? null : s.fields.filter((f) => f.page === page).map((f) => {
                  const filled = f.type === 'DATE' || (f.type === 'SIGNATURE' && !!sigImage) || (f.type === 'INITIALS' && !!initialsImage) || (f.type === 'TEXT' && !!texts[f.id])
                  const img = f.type === 'SIGNATURE' ? sigImage : f.type === 'INITIALS' ? initialsImage : null
                  return (
                    <button
                      key={f.id}
                      type="button"
                      className={`p-sig-mine${filled ? ' p-done' : ''}`}
                      style={place(toPdfRect(f, 612, 792))}
                      onClick={() => (f.type === 'SIGNATURE' || f.type === 'INITIALS') && mode === 'draw' && setPadFor(f.type)}
                      aria-label={`Your ${f.type.toLowerCase()} field${filled ? ', filled' : ''}`}
                    >
                      {img ? <img src={img} alt="" /> : f.type === 'DATE' ? today : f.type === 'TEXT' ? texts[f.id] || 'Text' : f.type === 'SIGNATURE' ? 'Sign here' : 'Initials'}
                    </button>
                  )
                })}
              />
            </div>
          ) : doc.isError ? <Alert type="error" title="The document could not be loaded." /> : <Spin />}

          {s.myTurn && !done && (
            <Card title="Your signature" style={{ marginTop: 16 }}>
              <Segmented block value={mode} onChange={(v) => setMode(v as 'draw' | 'type')} options={[{ value: 'draw', label: 'Draw' }, { value: 'type', label: 'Type' }]} style={{ marginBottom: 12 }} aria-label="Signature method" />
              {mode === 'type' ? (
                <>
                  <Input value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={80} aria-label="Type your full name" placeholder="Your full name" />
                  {typedImage && <img src={typedImage} alt="Typed signature preview" style={{ marginTop: 8, maxWidth: '100%', height: 56 }} />}
                </>
              ) : (
                <Space direction="vertical" style={{ width: '100%' }}>
                  <Button block onClick={() => setPadFor('SIGNATURE')}>{image ? 'Redraw signature' : 'Draw your signature'}</Button>
                  {image && <img src={image} alt="Your signature" style={{ maxHeight: 60, maxWidth: '100%' }} />}
                  {needsInitials && <Button block onClick={() => setPadFor('INITIALS')}>{initials ? 'Redraw initials' : 'Draw your initials'}</Button>}
                  {needsInitials && initials && <img src={initials} alt="Your initials" style={{ maxHeight: 40 }} />}
                </Space>
              )}
              {s.fields.filter((f) => f.type === 'TEXT').map((f) => (
                <Input key={f.id} style={{ marginTop: 8 }} placeholder={`Text field${f.required ? '' : ' (optional)'}`} value={texts[f.id] ?? ''} onChange={(e) => setTexts({ ...texts, [f.id]: e.target.value })} aria-label="Text field" />
              ))}
              <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginTop: 8 }}>The date fields fill in with today's date. We record the time, your device and your sign-in with your signature.</Typography.Paragraph>
              <Space direction="vertical" style={{ width: '100%' }}>
                <Button type="primary" block size="large" disabled={!ready} loading={busy} onClick={sign}>Sign</Button>
                <Button block danger type="text" onClick={() => setDeclining(true)}>Decline to sign</Button>
              </Space>
            </Card>
          )}
        </>
      )}
      {padFor && <PadDialog title={padFor === 'SIGNATURE' ? 'Draw your signature' : 'Draw your initials'} onClose={() => setPadFor(null)} onDone={(png) => { if (padFor === 'SIGNATURE') setImage(png); else setInitials(png); setPadFor(null) }} />}
      {declining && <DeclineDialog s={s} onClose={() => setDeclining(false)} onDone={async () => { setDeclining(false); await refresh() }} />}
    </div>
  )
}

/** signature_pad (MIT) on a canvas sized to the device pixel ratio so strokes stay sharp. */
function PadDialog({ title, onClose, onDone }: { title: string; onClose: () => void; onDone: (png: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const pad = useRef<SignaturePadType | null>(null)
  const [empty, setEmpty] = useState(true)
  useEffect(() => {
    let alive = true
    void import('signature_pad').then(({ default: SignaturePad }) => {
      const c = canvas.current
      if (!alive || !c) return
      const ratio = Math.max(window.devicePixelRatio || 1, 1)
      c.width = c.offsetWidth * ratio
      c.height = c.offsetHeight * ratio
      c.getContext('2d')?.scale(ratio, ratio)
      pad.current = new SignaturePad(c, { penColor: fixed.signatureInk, backgroundColor: fixed.transparent })
      pad.current.addEventListener('endStroke', () => setEmpty(pad.current?.isEmpty() ?? true))
    })
    return () => {
      alive = false
      pad.current?.off()
    }
  }, [])
  return (
    <Modal open title={title} onCancel={onClose} destroyOnHidden footer={
      <Space>
        <Button onClick={() => { pad.current?.clear(); setEmpty(true) }}>Clear</Button>
        <Button type="primary" disabled={empty} onClick={() => pad.current && onDone(pad.current.toDataURL('image/png'))}>Use this</Button>
      </Space>
    }>
      <canvas ref={canvas} className="p-sig-pad" aria-label="Signature drawing area. Draw with your finger, pen or mouse." data-testid="signature-pad" />
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>Draw with your finger, pen or mouse. If you cannot draw, choose Type instead.</Typography.Text>
    </Modal>
  )
}

function DeclineDialog({ s, onClose, onDone }: { s: PortalSignature; onClose: () => void; onDone: () => Promise<unknown> }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const showError = useApiError()
  return (
    <Modal open title={`Decline to sign ${s.title}?`} okText="Decline" okButtonProps={{ danger: true, disabled: !reason.trim(), loading: busy }} onCancel={onClose} onOk={async () => {
      setBusy(true)
      try {
        await portalApi.decline(s.id, reason.trim())
        await onDone()
      } catch (e) {
        showError(e)
      } finally {
        setBusy(false)
      }
    }}>
      <Typography.Paragraph>Your firm will see your reason and contact you.</Typography.Paragraph>
      <Input.TextArea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} autoSize={{ minRows: 2 }} aria-label="Reason" />
    </Modal>
  )
}

/** Renders a typed name in a script-like font to a PNG data URL, so typed and drawn signatures stamp the same way. */
function textToPng(text: string): string {
  const c = document.createElement('canvas')
  c.width = 600
  c.height = 120
  const ctx = c.getContext('2d')
  if (!ctx) return ''
  ctx.fillStyle = fixed.signatureInk
  ctx.font = 'italic 56px "Brush Script MT", "Segoe Script", "Snell Roundhand", cursive'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 12, 64, 576)
  return c.toDataURL('image/png')
}
