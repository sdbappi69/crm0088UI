import { db, newId, nowIso, type Db, type DocRec } from '../db'
import { letterSigned } from './onboarding'
import { accessibleClientIds, audit, firm, firmId, invalid, notFound, notify, paged, requirePerm, route, rule, scopedClient, str, user, BinaryResult, type Ctx } from '../server'
import { ensureYearFolder, yearSubfolder } from '../domain'
import { sha256Hex } from '../files'
import { bytesOf, storeGenerated } from './documents'
import { fixed } from '../../theme/tokens'
import { portalClient, portalClientIds } from './portalAccess'
import type { PortalSignature, SignatureAuditEvent, SignatureAuditTrail, SignatureField, SignatureRequest, Signer } from '../../api/types'

type SigRec = Db['signatures'][number]
const TYPES = ['SIGNATURE', 'INITIALS', 'DATE', 'TEXT'] as const

/** R10.7: each event hashes the previous hash plus its own content; any edit breaks the chain. */
async function addEvent(s: SigRec, type: string, actorName: string, detail: string) {
  const prevHash = s.audit[s.audit.length - 1]?.hash ?? ''
  const e = { at: nowIso(), type, actorName, detail }
  const hash = await sha256Hex(new TextEncoder().encode(prevHash + JSON.stringify(e)))
  s.audit.push({ ...e, prevHash, hash })
}

async function verify(events: SignatureAuditEvent[]): Promise<boolean> {
  let prev = ''
  for (const { prevHash, hash, ...e } of events) {
    if (prevHash !== prev) return false
    if ((await sha256Hex(new TextEncoder().encode(prev + JSON.stringify({ at: e.at, type: e.type, actorName: e.actorName, detail: e.detail })))) !== hash) return false
    prev = hash
  }
  return true
}

const toSig = (s: SigRec): SignatureRequest => {
  const { audit: _a, images: _i, firmId: _f, ...rest } = s
  void _a; void _i; void _f
  return { ...rest, clientName: db().clients.find((c) => c.id === s.clientId)?.displayName }
}

function scopedSig(id: string): SigRec {
  const s = db().signatures.find((x) => x.id === id && x.firmId === firmId())
  if (!s || !accessibleClientIds().has(s.clientId)) notFound('Signature request')
  return s!
}

/** Validates signers and fields (fractions 0..1, top-left origin) against the source PDF. */
function shape(b: Record<string, unknown>, clientId: string) {
  const errors: string[] = []
  const title = str(b?.title)
  if (!title) errors.push('title: must not be blank')
  const doc = db().documents.find((d) => d.id === b?.sourceDocumentId && d.clientId === clientId && !d.deletedAt)
  if (!doc) errors.push('sourceDocumentId: pick a PDF of this client')
  else if (doc.contentType !== 'application/pdf') errors.push('sourceDocumentId: only PDF documents can be signed')
  const client = db().clients.find((c) => c.id === clientId)!
  const signers: Signer[] = (Array.isArray(b?.signers) ? b.signers : []).map((x: Record<string, unknown>, i: number) => {
    const linked = x.clientUserId ? db().users.find((u) => u.id === x.clientUserId && client.portalUserIds.includes(u.id)) : null
    if (x.clientUserId && !linked) errors.push(`signers[${i}].clientUserId: not a portal user of this client`)
    const email = str(x.email || linked?.email)
    if (!str(x.name || linked?.name)) errors.push(`signers[${i}].name: must not be blank`)
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.push(`signers[${i}].email: enter a valid email`)
    return { id: str(x.id) || newId('sgr'), name: str(x.name || linked?.name), email, clientUserId: linked?.id ?? null, order: Number(x.order ?? i + 1), status: 'PENDING', consentAt: null, viewedAt: null, signedAt: null, declinedAt: null, declineReason: null, ip: null, userAgent: null, authMethod: null, identityVerification: null }
  })
  if (!signers.length) errors.push('signers: add at least one signer')
  const fields: SignatureField[] = (Array.isArray(b?.fields) ? b.fields : []).map((f: Record<string, unknown>, i: number) => {
    const n = (k: string) => Number(f[k])
    if (!signers.some((s) => s.id === f.signerId)) errors.push(`fields[${i}].signerId: unknown signer`)
    if (!TYPES.includes(f.type as (typeof TYPES)[number])) errors.push(`fields[${i}].type: unknown type`)
    const [x, y, w, h] = [n('x'), n('y'), n('width'), n('height')]
    if (![x, y, w, h].every((v) => Number.isFinite(v) && v >= 0 && v <= 1) || x + w > 1.0001 || y + h > 1.0001 || w <= 0 || h <= 0) errors.push(`fields[${i}]: must lie inside the page`)
    return { id: str(f.id) || newId('sf'), signerId: String(f.signerId), type: f.type as SignatureField['type'], page: Math.max(0, Math.floor(n('page') || 0)), x, y, width: w, height: h, required: f.required === undefined ? true : !!f.required, value: null }
  })
  for (const s of signers) if (!fields.some((f) => f.signerId === s.id && f.type === 'SIGNATURE')) errors.push(`fields: ${s.name || 'each signer'} needs a signature field`)
  const expiresAt = str(b?.expiresAt) || null
  if (expiresAt && expiresAt < nowIso()) errors.push('expiresAt: must be in the future')
  if (errors.length) invalid(errors)
  return { title, doc: doc!, signers, fields, expiresAt, message: str(b?.message) || null, sequential: !!b?.sequential, engagementId: str(b?.engagementId) || null }
}

/** Signers whose turn it is (all at once, or the lowest pending order when sequential). */
function currentSigners(s: SigRec): Signer[] {
  const open = s.signers.filter((x) => x.status === 'PENDING' || x.status === 'VIEWED')
  if (!s.sequential) return open
  const min = Math.min(...open.map((x) => x.order))
  return open.filter((x) => x.order === min)
}

function invite(s: SigRec, signers: Signer[]) {
  const ids = signers.map((x) => x.clientUserId).filter(Boolean) as string[]
  notify(ids, 'SIGNATURE_REQUESTED', { title: 'A document is waiting for your signature', link: '/portal/signatures' }, { firmId: s.firmId })
}

function expire(s: SigRec) {
  if (s.expiresAt && s.expiresAt < nowIso() && ['SENT', 'PARTIALLY_SIGNED'].includes(s.status)) s.status = 'EXPIRED'
}

route('GET', '/signatures', ({ query }: Ctx) => {
  requirePerm('SIGNATURES_MANAGE')
  const ids = accessibleClientIds()
  let list = db().signatures.filter((s) => s.firmId === firmId() && ids.has(s.clientId))
  list.forEach(expire)
  if (query.clientId) list = list.filter((s) => s.clientId === query.clientId)
  if (query.status) list = list.filter((s) => String(query.status).split(',').includes(s.status))
  return paged(list.map(toSig).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), query)
})

route('POST', '/signatures', async ({ body }: Ctx) => {
  requirePerm('SIGNATURES_MANAGE')
  const c = scopedClient(body?.clientId)
  const v = shape(body, c.id)
  const cur = v.doc.versions.find((x) => x.version === v.doc.currentVersion)!
  const s: SigRec = {
    id: newId('sg'), firmId: c.firmId, clientId: c.id, engagementId: v.engagementId, title: v.title, message: v.message, sourceDocumentId: v.doc.id,
    sourceVersion: v.doc.currentVersion, sourceSha256: cur.sha256, status: 'DRAFT', signers: v.signers, fields: v.fields, sequential: v.sequential,
    expiresAt: v.expiresAt, remindersSent: 0, signedDocumentId: null, certificateDocumentId: null, createdBy: user().id, createdAt: nowIso(), images: {}, audit: [],
  }
  db().signatures.push(s)
  await addEvent(s, 'CREATED', user().name, 'Request created')
  audit('SIGNATURE_CREATED', s.title, { entityId: s.id, clientId: c.id })
  return toSig(s)
})

route('GET', '/signatures/:id', ({ params }) => {
  const s = scopedSig(params.id)
  expire(s)
  return toSig(s)
})

route('PUT', '/signatures/:id', ({ params, body }: Ctx) => {
  requirePerm('SIGNATURES_MANAGE')
  const s = scopedSig(params.id)
  if (s.status !== 'DRAFT') rule('Only drafts can be changed. Cancel and create a new request instead.')
  const v = shape({ ...toSig(s), ...body }, s.clientId)
  Object.assign(s, { title: v.title, message: v.message, sourceDocumentId: v.doc.id, sourceVersion: v.doc.currentVersion, sourceSha256: v.doc.versions.find((x) => x.version === v.doc.currentVersion)!.sha256, signers: v.signers, fields: v.fields, sequential: v.sequential, expiresAt: v.expiresAt, engagementId: v.engagementId })
  return toSig(s)
})

route('POST', '/signatures/:id/send', async ({ params }) => {
  requirePerm('SIGNATURES_MANAGE')
  const s = scopedSig(params.id)
  if (s.status !== 'DRAFT') rule('This request was already sent.')
  s.status = 'SENT'
  s.expiresAt ??= new Date(Date.now() + 14 * 86_400_000).toISOString()
  await addEvent(s, 'SENT', user().name, `Sent to ${s.signers.length} signer${s.signers.length === 1 ? '' : 's'}; source SHA-256 ${(s.sourceSha256 ?? '').slice(0, 12)}`)
  invite(s, currentSigners(s))
  audit('SIGNATURE_SENT', s.title, { entityId: s.id, clientId: s.clientId })
  return toSig(s)
})

route('POST', '/signatures/:id/remind', async ({ params }) => {
  requirePerm('SIGNATURES_MANAGE')
  const s = scopedSig(params.id)
  expire(s)
  if (!['SENT', 'PARTIALLY_SIGNED'].includes(s.status)) rule('Only open requests can be reminded.')
  s.remindersSent += 1
  invite(s, currentSigners(s))
  await addEvent(s, 'REMINDED', user().name, `Reminder ${s.remindersSent}`)
  return toSig(s)
})

route('POST', '/signatures/:id/cancel', async ({ params }) => {
  requirePerm('SIGNATURES_MANAGE')
  const s = scopedSig(params.id)
  if (['COMPLETED', 'CANCELLED'].includes(s.status)) rule('This request is already closed.')
  s.status = 'CANCELLED'
  await addEvent(s, 'CANCELLED', user().name, 'Request cancelled')
  audit('SIGNATURE_CANCELLED', s.title, { entityId: s.id, clientId: s.clientId })
  return toSig(s)
})

route('GET', '/signatures/:id/audit-trail', async ({ params }): Promise<SignatureAuditTrail> => {
  const s = scopedSig(params.id)
  return { valid: await verify(s.audit), events: s.audit }
})

/* ---------- portal ---------- */

function portalSig(id: string) {
  const u = user()
  const s = db().signatures.find((x) => x.id === id && portalClientIds(u).has(x.clientId) && x.status !== 'DRAFT')
  if (!s) notFound('Signature request')
  expire(s!)
  const me = s!.signers.find((x) => x.clientUserId === u.id) ?? null
  return { s: s!, me, u }
}

function toPortalSig(s: SigRec, me: Signer | null): PortalSignature {
  return {
    id: s.id, title: s.title, message: s.message, status: s.status, mySignerId: me?.id ?? null, myStatus: me?.status ?? null,
    myTurn: !!me && ['SENT', 'PARTIALLY_SIGNED'].includes(s.status) && currentSigners(s).some((x) => x.id === me.id),
    consentAt: me?.consentAt ?? null, expiresAt: s.expiresAt, fields: s.fields.filter((f) => f.signerId === me?.id), signedDocumentId: s.status === 'COMPLETED' ? s.signedDocumentId : null, createdAt: s.createdAt,
  }
}

route('GET', '/portal/clients/:clientId/signatures', ({ params }) => {
  const c = portalClient(params.clientId)
  const u = user()
  return db().signatures
    .filter((s) => s.clientId === c.id && s.status !== 'DRAFT')
    .map((s) => (expire(s), toPortalSig(s, s.signers.find((x) => x.clientUserId === u.id) ?? null)))
    .sort((a, b) => Number(b.myTurn) - Number(a.myTurn) || b.createdAt.localeCompare(a.createdAt))
}, 'client')

route('GET', '/portal/signatures/:id', async ({ params }) => {
  const { s, me } = portalSig(params.id)
  if (me && me.status === 'PENDING' && me.consentAt) {
    me.status = 'VIEWED'
    me.viewedAt = nowIso()
    await addEvent(s, 'VIEWED', me.name, 'Opened the document')
  }
  return toPortalSig(s, me)
}, 'client')

route('GET', '/portal/signatures/:id/document', async ({ params }) => {
  const { s } = portalSig(params.id)
  const doc = db().documents.find((d) => d.id === (s.status === 'COMPLETED' && s.signedDocumentId ? s.signedDocumentId : s.sourceDocumentId))
  if (!doc) notFound('Document')
  return new BinaryResult(await bytesOf(doc!, s.status === 'COMPLETED' ? doc!.currentVersion : s.sourceVersion), doc!.name, 'application/pdf')
}, 'client')

route('POST', '/portal/signatures/:id/consent', async ({ params }) => {
  const { s, me } = portalSig(params.id)
  if (!me) notFound('Signer')
  if (!['SENT', 'PARTIALLY_SIGNED'].includes(s.status)) rule('This request is closed.')
  if (!me!.consentAt) {
    me!.consentAt = nowIso()
    await addEvent(s, 'CONSENTED', me!.name, 'Agreed to sign electronically')
  }
  return toPortalSig(s, me)
}, 'client')

route('POST', '/portal/signatures/:id/sign', async ({ params, body }: Ctx) => {
  const { s, me, u } = portalSig(params.id)
  if (!me) notFound('Signer')
  if (!['SENT', 'PARTIALLY_SIGNED'].includes(s.status)) rule('This request is closed.')
  if (!currentSigners(s).some((x) => x.id === me!.id)) rule('It is not your turn to sign yet.')
  if (!me!.consentAt) rule('Agree to sign electronically first.')
  const values = new Map<string, string>((Array.isArray(body?.fields) ? body.fields : []).map((f: { id: string; value: string }) => [f.id, str(f.value)]))
  const image = str(body?.signatureImage)
  const mine = s.fields.filter((f) => f.signerId === me!.id)
  const errors: string[] = []
  for (const f of mine) {
    const v = f.type === 'DATE' ? (values.get(f.id) || new Date().toISOString().slice(0, 10)) : values.get(f.id) ?? ''
    if ((f.type === 'SIGNATURE' || f.type === 'INITIALS') && !image.startsWith('data:image/png;base64,') && !v) errors.push(`fields: ${f.type.toLowerCase()} is required`)
    if (f.required && f.type === 'TEXT' && !v) errors.push('fields: fill every required field')
    f.value = f.type === 'SIGNATURE' || f.type === 'INITIALS' ? v || str(body?.typedName) || me!.name : v
    if ((f.type === 'SIGNATURE' || f.type === 'INITIALS') && image) s.images[f.id] = str(body?.[f.type === 'INITIALS' ? 'initialsImage' : 'signatureImage']) || image
  }
  if (errors.length) invalid(errors)
  me!.status = 'SIGNED'
  me!.signedAt = nowIso()
  me!.ip = '127.0.0.1'
  me!.userAgent = navigator.userAgent.slice(0, 200)
  me!.authMethod = 'PORTAL_DEV_AUTH'
  me!.identityVerification = 'Portal sign-in (dev auth); email on file'
  await addEvent(s, 'SIGNED', me!.name, `Signed ${mine.length} field${mine.length === 1 ? '' : 's'} from ${me!.ip}`)
  const left = s.signers.filter((x) => x.status !== 'SIGNED')
  if (left.length) {
    s.status = 'PARTIALLY_SIGNED'
    invite(s, currentSigners(s))
  } else {
    await complete(s)
  }
  void u
  return toPortalSig(s, me)
}, 'client')

route('POST', '/portal/signatures/:id/decline', async ({ params, body }: Ctx) => {
  const { s, me } = portalSig(params.id)
  if (!me) notFound('Signer')
  if (!['SENT', 'PARTIALLY_SIGNED'].includes(s.status)) rule('This request is closed.')
  const reason = str(body?.reason)
  if (!reason) invalid(['reason: tell the firm why you decline'])
  me!.status = 'DECLINED'
  me!.declinedAt = nowIso()
  me!.declineReason = reason
  s.status = 'DECLINED'
  await addEvent(s, 'DECLINED', me!.name, `Declined: ${reason}`)
  notify([s.createdBy], 'SIGNATURE_COMPLETED', { title: `${me!.name} declined to sign ${s.title}`, link: `/signatures/${s.id}` }, { firmId: s.firmId })
  return toPortalSig(s, me)
}, 'client')

/** Stamps every field onto the source PDF, adds the completion certificate and files both in "Signed documents". */
async function complete(s: SigRec) {
  letterSigned(s.clientId, s.id)
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const src = db().documents.find((d) => d.id === s.sourceDocumentId) as DocRec
  const pdf = await PDFDocument.load(await (await bytesOf(src, s.sourceVersion)).arrayBuffer())
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const pages = pdf.getPages()
  for (const f of s.fields) {
    const page = pages[f.page]
    if (!page) continue
    const { width, height } = page.getSize()
    const x = f.x * width
    const y = height - (f.y + f.height) * height
    const w = f.width * width
    const h = f.height * height
    const img = s.images[f.id]
    if (img) {
      const png = await pdf.embedPng(img)
      const scale = Math.min(w / png.width, h / png.height)
      page.drawImage(png, { x, y, width: png.width * scale, height: png.height * scale })
    } else if (f.value) {
      page.drawText(f.value, { x: x + 2, y: y + h * 0.25, size: Math.min(14, h * 0.6), font, color: rgb(...fixed.mockPdf.signature) })
    }
  }
  const signedBytes = await pdf.save()
  const cert = await PDFDocument.create()
  const cp = cert.addPage([612, 792])
  const bold = await cert.embedFont(StandardFonts.HelveticaBold)
  const reg = await cert.embedFont(StandardFonts.Helvetica)
  let y = 740
  const line = (t: string, f = reg, size = 10) => { cp.drawText(t.slice(0, 110), { x: 48, y, size, font: f }); y -= size + 6 }
  line('Certificate of completion', bold, 18)
  line(`Firm: ${firm().name}`)
  line(`Request: ${s.title}`)
  line(`Source document SHA-256: ${s.sourceSha256 ?? ''}`)
  line(`Signed document SHA-256: ${await sha256Hex(signedBytes)}`)
  y -= 8
  for (const g of s.signers) {
    line(`${g.name} <${g.email}>`, bold, 11)
    line(`Consent ${g.consentAt ?? ''}; viewed ${g.viewedAt ?? ''}; signed ${g.signedAt ?? ''}`)
    line(`IP ${g.ip ?? ''}; ${g.identityVerification ?? ''}`)
  }
  y -= 8
  line('Audit trail', bold, 12)
  for (const e of s.audit) line(`${e.at} ${e.type} ${e.actorName}: ${e.detail} (${e.hash.slice(0, 16)})`, reg, 8)
  const certBytes = await cert.save()
  const year = new Date().getUTCFullYear()
  ensureYearFolder(s.firmId, s.clientId, year)
  const folder = yearSubfolder(s.firmId, s.clientId, year, 'Signed documents')
  const base = src.name.replace(/\.pdf$/i, '')
  const signed = await storeGenerated(s.clientId, folder.id, `${base} (signed).pdf`, signedBytes, { released: true, docType: src.docType, engagementId: s.engagementId })
  const certificate = await storeGenerated(s.clientId, folder.id, `${base} completion certificate.pdf`, certBytes, { released: true, engagementId: s.engagementId })
  s.signedDocumentId = signed.id
  s.certificateDocumentId = certificate.id
  s.status = 'COMPLETED'
  await addEvent(s, 'COMPLETED', 'System', 'Signed PDF and certificate saved to Signed documents')
  audit('SIGNATURE_COMPLETED', s.title, { entityId: s.id, clientId: s.clientId, firmId: s.firmId })
  notify([s.createdBy], 'SIGNATURE_COMPLETED', { title: `${s.title} is signed`, link: `/signatures/${s.id}` }, { firmId: s.firmId })
}
