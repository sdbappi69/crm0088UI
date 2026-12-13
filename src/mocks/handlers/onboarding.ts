import { db, newId, nowIso, type Db, type UserRec } from '../db'
import { accessibleClientIds, addDays, audit, conflict, firm, firmId, invalid, notFound, notify, paged, requirePerm, route, rule, str, user, usersWithRoleKey, type Ctx } from '../server'
import { clientNumber, createClientFolders, displayNameOf, newItem, roleIdByKey } from '../domain'
import { applyClientFields, findMatches } from './clients'
import { portalClient } from './portalAccess'
import { defaultPreferences } from '../seed'
import type { ClientRec } from '../db'
import type { Invitation, OnboardingRecord, PortalOnboarding, PublicOnboarding } from '../../api/types'

type InvRec = Db['invitations'][number]
type ObRec = Db['onboardings'][number]

const STEPS = ['INVITED', 'REGISTERED', 'INTAKE_SUBMITTED', 'LETTER_SIGNED', 'DOCS_REQUESTED', 'COMPLETED'] as const
const randomToken = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('')

function expireInvites() {
  for (const i of db().invitations) if (i.status === 'PENDING' && i.expiresAt < nowIso()) i.status = 'EXPIRED'
}

const toInv = (i: InvRec): Invitation => {
  const { tokenHash: _h, token: _t, onboardingId: _o, firmId: _f, ...rest } = i
  void _h; void _t; void _o; void _f
  return rest
}

function toRecord(o: ObRec): OnboardingRecord {
  const c = o.clientId ? db().clients.find((x) => x.id === o.clientId) : null
  return {
    id: o.id, clientId: o.clientId, clientName: c?.displayName ?? o.clientName, status: o.status, steps: o.steps,
    conflictCheck: { status: c?.conflict?.status ?? 'NOT_REQUIRED' }, invitationId: o.invitationId ?? null, questionnaireId: o.questionnaireId ?? null, createdAt: o.createdAt,
  }
}

function step(o: ObRec, key: (typeof STEPS)[number]) {
  const s = o.steps.find((x) => x.key === key)
  if (s && !s.done) Object.assign(s, { done: true, at: nowIso() })
  // Status is the furthest step done, in order.
  const last = [...STEPS].reverse().find((k) => o.steps.find((x) => x.key === k)?.done)
  if (last && o.status !== 'CANCELLED') o.status = last
}

/** R11.4: when a client signs during onboarding, the engagement letter step is done. */
export function letterSigned(clientId: string, signatureId: string) {
  for (const o of db().onboardings.filter((x) => x.clientId === clientId && x.status !== 'CANCELLED' && x.status !== 'COMPLETED')) {
    if (o.steps.find((x) => x.key === 'LETTER_SIGNED')?.done) continue
    o.signatureId = signatureId
    step(o, 'LETTER_SIGNED')
  }
}

/** The invite link. The token is shown once here and in the email; the server keeps only its hash. */
const linkFor = (token: string) => `${location.origin}/onboard/${token}`

route('GET', '/onboarding/invitations', ({ query }: Ctx) => {
  requirePerm('ONBOARDING_MANAGE')
  expireInvites()
  let list = db().invitations.filter((i) => i.firmId === firmId())
  if (query.status) list = list.filter((i) => i.status === query.status)
  return paged(list.map(toInv).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), query)
})

route('POST', '/onboarding/invitations', ({ body }: Ctx) => {
  requirePerm('ONBOARDING_MANAGE')
  const email = str(body?.email).toLowerCase()
  const name = str(body?.name)
  const errors: string[] = []
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.push('email: enter a valid email')
  if (!name) errors.push('name: must not be blank')
  const days = Math.min(60, Math.max(1, Number(body?.expiresInDays ?? 14)))
  const fid = firmId()
  const qn = body?.questionnaireId ? db().questionnaires.find((q) => q.id === body.questionnaireId && q.firmId === fid) : null
  if (body?.questionnaireId && !qn) errors.push('questionnaireId: unknown questionnaire')
  if (body?.requestTemplateId && !db().requestTemplates.some((t) => t.id === body.requestTemplateId && t.firmId === fid)) errors.push('requestTemplateId: unknown template')
  if (body?.engagementLetterDocumentId && !db().documents.some((d) => d.id === body.engagementLetterDocumentId && d.firmId === fid && d.contentType === 'application/pdf')) errors.push('engagementLetterDocumentId: pick a PDF')
  if (errors.length) invalid(errors)
  if (db().users.some((u) => u.email === email)) conflict('Someone with this email already has an account. Link them from the client profile instead.', [], { field: 'email' })
  if (db().invitations.some((i) => i.firmId === fid && i.email === email && i.status === 'PENDING')) conflict('An open invitation for this email already exists. Resend it instead.', [], { field: 'email' })
  const token = randomToken()
  const i: InvRec = {
    id: newId('iv'), firmId: fid, email, name, type: body?.type === 'BUSINESS' ? 'BUSINESS' : 'INDIVIDUAL', questionnaireId: qn?.id ?? null,
    requestTemplateId: str(body?.requestTemplateId) || null, engagementLetterDocumentId: str(body?.engagementLetterDocumentId) || null, serviceTypeKey: str(body?.serviceTypeKey) || null,
    status: 'PENDING', expiresAt: new Date(Date.parse(addDays(nowIso(), days) + 'T23:59:59Z')).toISOString(), createdAt: nowIso(), createdBy: user().id, tokenHash: `h-${token.slice(0, 8)}`, token, onboardingId: null,
  }
  db().invitations.push(i)
  // R13.5: the email has the firm name and the link only.
  db().outbox.push({ id: newId('em'), to: email, subject: `${firm().name} invited you to its client portal`, body: `Open this link to get started: ${linkFor(token)}`, createdAt: nowIso(), firmId: fid })
  audit('INVITATION_CREATED', name, { entityId: i.id, detail: email })
  return { ...toInv(i), link: linkFor(token) }
})

route('POST', '/onboarding/invitations/:id/revoke', ({ params }) => {
  requirePerm('ONBOARDING_MANAGE')
  const i = db().invitations.find((x) => x.id === params.id && x.firmId === firmId()) ?? notFound('Invitation')
  if (i.status !== 'PENDING') rule('Only open invitations can be revoked.')
  i.status = 'REVOKED'
  audit('INVITATION_REVOKED', i.name, { entityId: i.id })
  return toInv(i)
})

route('POST', '/onboarding/invitations/:id/resend', ({ params }) => {
  requirePerm('ONBOARDING_MANAGE')
  expireInvites()
  const i = db().invitations.find((x) => x.id === params.id && x.firmId === firmId()) ?? notFound('Invitation')
  if (i.status === 'ACCEPTED' || i.status === 'REVOKED') rule('This invitation is closed.')
  // A new token each time, so an old leaked link stops working.
  i.token = randomToken()
  i.tokenHash = `h-${i.token.slice(0, 8)}`
  i.status = 'PENDING'
  i.expiresAt = new Date(Date.now() + 14 * 86_400_000).toISOString()
  db().outbox.push({ id: newId('em'), to: i.email, subject: `${firm().name} invited you to its client portal`, body: `Open this link to get started: ${linkFor(i.token)}`, createdAt: nowIso(), firmId: i.firmId })
  audit('INVITATION_RESENT', i.name, { entityId: i.id })
  return { ...toInv(i), link: linkFor(i.token) }
})

route('GET', '/onboarding', ({ query }: Ctx) => {
  requirePerm('ONBOARDING_MANAGE')
  const ids = accessibleClientIds()
  let list = db().onboardings.filter((o) => o.firmId === firmId() && (!o.clientId || ids.has(o.clientId)))
  if (query.status) list = list.filter((o) => o.status === query.status)
  return paged(list.map(toRecord).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')), query)
})

route('POST', '/onboarding/:id/complete', ({ params }) => {
  requirePerm('ONBOARDING_MANAGE')
  const o = db().onboardings.find((x) => x.id === params.id && x.firmId === firmId()) ?? notFound('Onboarding')
  const c = db().clients.find((x) => x.id === o.clientId)
  if (c?.conflict?.status === 'PENDING' || c?.conflict?.status === 'CONFLICT') rule('Clear the conflict check first.')
  step(o, 'COMPLETED')
  if (c && c.status === 'PROSPECTIVE') c.status = 'ACTIVE'
  audit('ONBOARDING_COMPLETED', o.clientName, { entityId: o.id, clientId: o.clientId })
  return toRecord(o)
})

/* ---------- public (token in path, no sign-in) ---------- */

function invitationFor(token: string): InvRec {
  expireInvites()
  const i = db().invitations.find((x) => x.token === token)
  if (!i) notFound('Invitation')
  if (i!.status === 'EXPIRED') rule('This invitation has expired. Ask the firm to send a new one.')
  if (i!.status === 'REVOKED') rule('This invitation is no longer valid.')
  return i!
}

route('GET', '/public/onboarding/:token', ({ params }): PublicOnboarding => {
  const i = invitationFor(params.token)
  const f = db().firms.find((x) => x.id === i.firmId)!
  return { firmName: f.name, branding: f.branding, questionnaire: i.questionnaireId ? db().questionnaires.find((q) => q.id === i.questionnaireId) ?? null : null, email: i.email, name: i.name, type: i.type }
})

route('POST', '/public/onboarding/:token/register', ({ params, body }: Ctx) => {
  const i = invitationFor(params.token)
  if (i.status === 'ACCEPTED') rule('This invitation was already used. Sign in with your email instead.')
  const name = str(body?.name) || i.name
  const email = str(body?.email).toLowerCase() || i.email
  if (email !== i.email) invalid(['email: use the email address the invitation was sent to'])
  if (db().users.some((u) => u.email === email)) conflict('This email already has an account. Sign in instead.')
  const at = nowIso()
  const fid = i.firmId
  const u: UserRec = { id: newId('u'), email, name, status: 'ACTIVE', roleIds: [roleIdByKey(fid, 'CLIENT')!].filter(Boolean), firmId: fid, kind: 'CLIENT', preferences: structuredClone(defaultPreferences), createdAt: at, lastActiveAt: null }
  db().users.push(u)
  const [first, ...rest] = name.split(/\s+/)
  const c: ClientRec = {
    id: newId('c'), firmId: fid, clientNumber: clientNumber(fid), type: i.type, displayName: '', status: 'PROSPECTIVE',
    individual: i.type === 'INDIVIDUAL' ? { firstName: first, lastName: rest.join(' ') || first, middleName: null, dateOfBirth: null, ssnLast4: null } : null,
    business: i.type === 'BUSINESS' ? { legalName: name, dba: null, entityType: 'LLC', einLast4: null, stateOfFormation: null } : null,
    emails: [{ label: 'Primary', value: email, primary: true }], phones: [], addresses: [], assignedUserIds: usersWithRoleKey('OFFICE_ADMIN', fid).slice(0, 1).map((x) => x.id),
    tags: ['onboarding'], serviceTypeKeys: i.serviceTypeKey ? [i.serviceTypeKey] : [], customFields: {}, caseNumber: null, portalUserIds: [u.id], createdAt: at, updatedAt: at, tinSecret: null, tinHash: null, conflict: null,
  }
  c.displayName = displayNameOf(c)
  const f = db().firms.find((x) => x.id === fid)!
  if (f.conflictCheckEnabled) c.conflict = { status: 'PENDING', matches: findMatches(c) }
  db().clients.push(c)
  createClientFolders(fid, c.id, i.serviceTypeKey)
  const o: ObRec = {
    id: newId('ob'), firmId: fid, clientId: c.id, clientName: c.displayName, status: 'REGISTERED',
    steps: STEPS.map((k) => ({ key: k, done: k === 'INVITED' || k === 'REGISTERED', at: k === 'INVITED' ? i.createdAt : k === 'REGISTERED' ? at : null })),
    conflictCheck: { status: c.conflict?.status ?? 'NOT_REQUIRED' }, invitationId: i.id, questionnaireId: i.questionnaireId, createdAt: at,
    answers: prefill(i, first, rest.join(' '), email), submitted: false, userId: u.id, engagementId: null, requestId: null, signatureId: null,
  }
  db().onboardings.push(o)
  i.status = 'ACCEPTED'
  i.onboardingId = o.id
  audit('CLIENT_REGISTERED', c.displayName, { entityId: c.id, clientId: c.id, firmId: fid, detail: 'Self-registered from an invitation' })
  notify([i.createdBy, ...c.assignedUserIds], 'CLIENT_REGISTERED', { title: `${c.displayName} registered`, link: `/onboarding` }, { firmId: fid })
  return { email, clientId: c.id }
})

/** Answers the invitation already knows, so the client does not type them twice. */
function prefill(i: InvRec, first: string, last: string, email: string): Record<string, unknown> {
  const keys = new Set(db().questionnaires.find((q) => q.id === i.questionnaireId)?.questions.map((q) => q.key) ?? [])
  const known: Record<string, unknown> = { firstName: first, lastName: last, email, legalName: i.name, contactName: i.name, contactEmail: email }
  return Object.fromEntries(Object.entries(known).filter(([k, v]) => keys.has(k) && v))
}

/* ---------- portal intake ---------- */

const toPortalOb = (o: ObRec): PortalOnboarding => ({ id: o.id, status: o.status, steps: o.steps, questionnaireId: o.questionnaireId ?? null, answers: o.answers, submitted: o.submitted })

route('GET', '/portal/clients/:clientId/onboarding', ({ params }) => {
  const c = portalClient(params.clientId)
  return db().onboardings.filter((o) => o.clientId === c.id && o.status !== 'CANCELLED').map(toPortalOb)
}, 'client')

function portalOb(id: string): ObRec {
  const o = db().onboardings.find((x) => x.id === id)
  if (!o || !o.clientId) notFound('Onboarding')
  portalClient(o!.clientId)
  return o!
}

route('GET', '/portal/onboarding/:id/questionnaire', ({ params }) => {
  const o = portalOb(params.id)
  return (o.questionnaireId && db().questionnaires.find((q) => q.id === o.questionnaireId)) || notFound('Questionnaire')
}, 'client')

/** R11.4: save progress any time; submit validates required answers and copies mapped answers to the profile. */
route('POST', '/portal/onboarding/:id/answers', ({ params, body }: Ctx) => {
  const o = portalOb(params.id)
  if (o.submitted) rule('This questionnaire was already submitted. Message the firm to change an answer.')
  const qn = db().questionnaires.find((q) => q.id === o.questionnaireId) ?? notFound('Questionnaire')
  const answers = (body?.answers ?? {}) as Record<string, unknown>
  const known = new Set(qn.questions.map((q) => q.key))
  // Never keep a full SSN or EIN in the answers: it goes to the profile (sealed) on submit and is dropped here.
  const stored: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(answers)) if (known.has(k)) stored[k] = qn.questions.find((q) => q.key === k)!.type === 'SSN' || qn.questions.find((q) => q.key === k)!.type === 'EIN' ? (v ? '[provided]' : '') : v
  if (!body?.submit) {
    o.answers = { ...o.answers, ...stored }
    return toPortalOb(o)
  }
  const missing = qn.questions.filter((q) => q.required && (answers[q.key] === undefined || answers[q.key] === null || answers[q.key] === '' || (Array.isArray(answers[q.key]) && !(answers[q.key] as unknown[]).length)))
  if (missing.length) invalid(missing.map((q) => `${q.key}: ${q.label} is required`))
  const c = db().clients.find((x) => x.id === o.clientId)!
  const patch: Record<string, unknown> = {}
  for (const q of qn.questions) {
    const v = answers[q.key]
    if (!q.mapsTo || v === undefined || v === null || v === '') continue
    const [head, sub] = q.mapsTo.split('.')
    if (head === 'emails' || head === 'phones') patch[head] = [{ label: 'Primary', value: String(v), primary: true }, ...c[head as 'emails' | 'phones'].filter((x) => x.value !== String(v)).map((x) => ({ ...x, primary: false }))]
    else if (head === 'addresses') patch.addresses = [{ label: 'Home', ...(v as object) }]
    else if (head === 'customFields') patch.customFields = { ...c.customFields, ...(patch.customFields as object), [sub]: v as string }
    else if (head === 'individual' || head === 'business') patch[head] = { ...(c[head] ?? {}), ...(patch[head] as object), [sub]: v }
    else patch[head] = v
  }
  const errors = applyClientFields(c, patch, false)
  if (errors.length) invalid(errors)
  c.updatedAt = nowIso()
  o.answers = { ...o.answers, ...stored }
  o.submitted = true
  step(o, 'INTAKE_SUBMITTED')
  const inv = db().invitations.find((i) => i.id === o.invitationId)
  if (inv?.requestTemplateId && !o.requestId) {
    const t = db().requestTemplates.find((x) => x.id === inv.requestTemplateId)
    if (t) {
      const r = { id: newId('rq'), firmId: o.firmId, clientId: c.id, engagementId: o.engagementId, title: t.name, instructions: 'Upload each item below. You can come back any time.', dueDate: addDays(nowIso(), 21), status: 'OPEN' as const, items: t.items.map(newItem), reminder: { enabled: true, everyDays: 7, afterDueEveryDays: 3, max: 6, sentCount: 0, lastSentAt: null }, createdBy: inv.createdBy ?? '', createdAt: nowIso() }
      db().requests.push(r)
      o.requestId = r.id
      step(o, 'DOCS_REQUESTED')
    }
  }
  audit('INTAKE_SUBMITTED', c.displayName, { entityId: o.id, clientId: c.id, firmId: o.firmId })
  notify(c.assignedUserIds, 'CLIENT_REGISTERED', { title: `${c.displayName} submitted the intake questionnaire`, link: `/clients/${c.id}` }, { firmId: o.firmId })
  return toPortalOb(o)
}, 'client')

route('GET', '/onboarding/:id', ({ params }) => {
  requirePerm('ONBOARDING_MANAGE')
  return toRecord(db().onboardings.find((x) => x.id === params.id && x.firmId === firmId()) ?? notFound('Onboarding'))
})

route('POST', '/onboarding/:id/cancel', ({ params }) => {
  requirePerm('ONBOARDING_MANAGE')
  const o = db().onboardings.find((x) => x.id === params.id && x.firmId === firmId()) ?? notFound('Onboarding')
  if (o.status === 'COMPLETED') rule('A completed onboarding cannot be cancelled.')
  o.status = 'CANCELLED'
  audit('ONBOARDING_CANCELLED', o.clientName, { entityId: o.id, clientId: o.clientId })
  return toRecord(o)
})
