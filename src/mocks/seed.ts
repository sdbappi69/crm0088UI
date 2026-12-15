/**
 * Demo data for mock mode, shaped like the backend's dev seeder: the Prime Point demo firm with one user per role,
 * 12 clients with folders and sample files, engagements in every stage of the "Tax preparation" workflow, requests,
 * conversations, signatures, onboarding, notifications, plus a small second firm (Harbor Law Group) so firm
 * isolation is visible. Dates are relative to today so the dashboard always has overdue and upcoming work.
 * All people, companies and numbers are fictional.
 */
import type {
  AiSettings,
  Client,
  ClientType,
  DocTypeDef,
  EntityType,
  FolderTemplateNode,
  Industry,
  Permission,
  Questionnaire,
  ScanStatus,
  TaskStatus,
  UserKind,
  UserPreferences,
  Visibility,
  WorkflowTemplate,
} from '../api/types'
import { setSeeder, type Db, type DocRec, type FirmRec, type SeedFile, type UserRec } from './db'
import { DEFAULT_MATRIX, SYSTEM_ROLE_KEYS, SYSTEM_ROLE_NAME, type SystemRoleKey } from './permissions'
import { blindIndex, createClientFolders, createEngagement, digits, displayNameOf, ensureYearFolder, newItem, record, rollUp, roleIdByKey, sealTin, setEngagementState, stageTask, templateFor } from './domain'
import { contentTypeOf, sha256Hex } from './files'
import { fixed } from '../theme/tokens'
import { DEMO_FIRM_NAME, SECOND_FIRM_NAME } from './demoUsers'

const DAY = 86_400_000
const now = () => Date.now()
const ago = (days: number, hour = 15) => {
  const d = new Date(now() - days * DAY)
  d.setUTCHours(hour, 0, 0, 0)
  return d.toISOString()
}
const dateIn = (days: number) => new Date(now() + days * DAY).toISOString().slice(0, 10)
const thisYear = () => new Date().getUTCFullYear()

export const defaultPreferences: UserPreferences = { themeMode: 'system', compact: false, sidebarCollapsed: false, dateFormat: 'MM/DD/YYYY' }

export const DOC_TYPES: DocTypeDef[] = [
  ['W2', 'W-2'], ['1099_NEC', '1099-NEC'], ['1099_MISC', '1099-MISC'], ['1099_INT', '1099-INT'], ['1099_DIV', '1099-DIV'], ['1099_B', '1099-B'],
  ['1099_R', '1099-R'], ['1099_G', '1099-G'], ['1099_K', '1099-K'], ['SSA_1099', 'SSA-1099'], ['1098', '1098'], ['1098_T', '1098-T'], ['1098_E', '1098-E'],
  ['K1', 'K-1'], ['1095_A', '1095-A'], ['ID', 'Identification'], ['PRIOR_RETURN', 'Prior return'], ['ENGAGEMENT_LETTER', 'Engagement letter'],
  ['FORM_8879', 'Form 8879'], ['IRS_NOTICE', 'IRS notice'], ['BANK_STATEMENT', 'Bank statement'], ['RECEIPT', 'Receipt'], ['OTHER', 'Other'],
].map(([key, label]) => ({ key, label }))

export function defaultAiSettings(): AiSettings {
  return {
    enabled: false,
    model: null,
    visionModel: null,
    features: { assistant: false },
    dailyRequestLimit: 300,
    hasKey: false,
    apiKeyLast4: null,
    keyUpdatedAt: null,
    keyUpdatedByName: null,
    lastTestOk: null,
    lastTestAt: null,
    mode: 'OPENAI_TENANT_KEY',
    recommendedModels: ['gpt-4.1-mini', 'gpt-4o-mini'],
  }
}

const node = (name: string, visibility: Visibility = 'CLIENT', children: FolderTemplateNode[] = []): FolderTemplateNode => ({ name, visibility, children })

/** The default folder tree from the contract. */
export const DEFAULT_TREE: FolderTemplateNode[] = [
  node('Permanent', 'CLIENT', [node('Identification'), node('Entity documents'), node('Prior returns')]),
  node('{year}', 'CLIENT', [
    node('Source documents', 'CLIENT', [node('W-2s'), node('1099s'), node('1098s'), node('K-1s'), node('Other')]),
    node('Workpapers', 'INTERNAL'),
    node('Correspondence'),
    node('Signed documents'),
    node('Final returns'),
  ]),
]

export function taxPrepTemplate(id: string): Omit<WorkflowTemplate, 'id'> & { id: string } {
  return {
    id,
    name: 'Tax preparation',
    serviceTypeKey: 'INDIVIDUAL_TAX',
    stages: [
      { key: 'ONBOARDING', name: 'Client onboarding and engagement signature', defaultRoleKey: 'OFFICE_ADMIN', requiresApproval: false, clientStage: 'RECEIVED', checklist: [{ text: 'Engagement letter signed', required: true }] },
      { key: 'DOCS_UPLOAD', name: 'Client uploads documents', defaultRoleKey: 'OFFICE_ADMIN', requiresApproval: false, clientStage: 'WAITING_ON_YOU', checklist: [{ text: 'Document request sent', required: false }] },
      { key: 'VERIFY_DOCS', name: 'Verify documents', defaultRoleKey: 'INTERN', requiresApproval: false, clientStage: 'IN_PROGRESS', checklist: [{ text: 'All requested documents accepted', required: true }] },
      { key: 'ASSIGN', name: 'Assign caseworker', defaultRoleKey: 'OFFICE_ADMIN', requiresApproval: false, clientStage: 'IN_PROGRESS', checklist: [] },
      { key: 'PREPARE', name: 'Prepare return or deliverable', defaultRoleKey: 'CASEWORKER', requiresApproval: false, clientStage: 'IN_PROGRESS', checklist: [{ text: 'Return prepared', required: true }, { text: 'Workpapers saved', required: false }] },
      { key: 'REVIEW', name: 'Supervisor review', defaultRoleKey: 'SUPERVISOR', requiresApproval: true, clientStage: 'REVIEW', checklist: [{ text: 'Review notes cleared', required: true }] },
      { key: 'FINALIZE', name: 'Finalization: signature, delivery or filing', defaultRoleKey: 'OFFICE_ADMIN', requiresApproval: false, clientStage: 'READY_TO_SIGN', checklist: [{ text: 'Form 8879 signed', required: true }, { text: 'Return filed or delivered', required: true }] },
      { key: 'DONE', name: 'Completed and archived', defaultRoleKey: null, requiresApproval: false, clientStage: 'COMPLETED', checklist: [] },
    ],
  }
}

function standardTemplate(id: string): WorkflowTemplate {
  return {
    id,
    name: 'Standard engagement',
    serviceTypeKey: null,
    stages: [
      { key: 'INTAKE', name: 'Intake', defaultRoleKey: 'OFFICE_ADMIN', requiresApproval: false, clientStage: 'RECEIVED', checklist: [] },
      { key: 'WORK', name: 'Work in progress', defaultRoleKey: 'CASEWORKER', requiresApproval: false, clientStage: 'IN_PROGRESS', checklist: [{ text: 'Work completed', required: true }] },
      { key: 'REVIEW', name: 'Review', defaultRoleKey: 'SUPERVISOR', requiresApproval: true, clientStage: 'REVIEW', checklist: [] },
      { key: 'DONE', name: 'Completed', defaultRoleKey: null, requiresApproval: false, clientStage: 'COMPLETED', checklist: [] },
    ],
  }
}

function questionnaires(firmId: string): (Questionnaire & { firmId: string })[] {
  const q = (key: string, label: string, type: Questionnaire['questions'][number]['type'], required: boolean, mapsTo: string | null, options: string[] = []) => ({ key, label, type, required, mapsTo, options })
  return [
    {
      id: `qn-${firmId}-ind`,
      firmId,
      name: 'Individual intake',
      appliesTo: 'INDIVIDUAL',
      questions: [
        q('firstName', 'First name', 'TEXT', true, 'individual.firstName'),
        q('lastName', 'Last name', 'TEXT', true, 'individual.lastName'),
        q('dateOfBirth', 'Date of birth', 'DATE', false, 'individual.dateOfBirth'),
        q('ssn', 'Social Security number', 'SSN', false, 'ssn'),
        q('email', 'Email', 'EMAIL', true, 'emails'),
        q('phone', 'Phone', 'PHONE', false, 'phones'),
        q('address', 'Home address', 'ADDRESS', false, 'addresses'),
        q('filingStatus', 'Filing status', 'SELECT', false, 'customFields.filing_status', ['Single', 'Married filing jointly', 'Married filing separately', 'Head of household']),
        q('dependents', 'Number of dependents', 'NUMBER', false, null),
        q('changes', 'Anything new this year (job, home, children)?', 'TEXTAREA', false, null),
      ],
    },
    {
      id: `qn-${firmId}-bus`,
      firmId,
      name: 'Business intake',
      appliesTo: 'BUSINESS',
      questions: [
        q('legalName', 'Legal business name', 'TEXT', true, 'business.legalName'),
        q('dba', 'Doing business as (DBA)', 'TEXT', false, 'business.dba'),
        q('entityType', 'Entity type', 'SELECT', true, 'business.entityType', ['SOLE_PROP', 'SINGLE_MEMBER_LLC', 'LLC', 'S_CORP', 'C_CORP', 'PARTNERSHIP', 'TRUST', 'ESTATE', 'NONPROFIT', 'OTHER']),
        q('ein', 'EIN', 'EIN', false, 'ein'),
        q('stateOfFormation', 'State of formation', 'TEXT', false, 'business.stateOfFormation'),
        q('email', 'Business email', 'EMAIL', true, 'emails'),
        q('phone', 'Business phone', 'PHONE', false, 'phones'),
        q('address', 'Business address', 'ADDRESS', false, 'addresses'),
        q('fiscalYearEnd', 'Fiscal year end', 'TEXT', false, 'customFields.fiscal_year_end'),
        q('payroll', 'Do you run payroll?', 'BOOLEAN', false, null),
      ],
    },
  ]
}

function firmConfig(d: Db, f: FirmRec) {
  const fid = f.id
  for (const key of SYSTEM_ROLE_KEYS) d.roles.push({ id: `r-${fid}-${key.toLowerCase()}`, firmId: fid, key, name: SYSTEM_ROLE_NAME[key], system: true, permissions: [...DEFAULT_MATRIX[key]] as Permission[] })
  const tpl = taxPrepTemplate(`wt-${fid}-tax`)
  d.workflowTemplates.push({ ...tpl, firmId: fid }, { ...standardTemplate(`wt-${fid}-std`), firmId: fid })
  d.folderTemplates.push({ id: `ft-${fid}-default`, firmId: fid, name: 'Standard client folders', serviceTypeKey: null, isDefault: true, tree: DEFAULT_TREE })
  const st = (key: string, name: string, wf: string | null) => ({ id: `st-${fid}-${key.toLowerCase()}`, firmId: fid, key, name, workflowTemplateId: wf, folderTemplateId: `ft-${fid}-default` })
  d.serviceTypes.push(
    st('INDIVIDUAL_TAX', 'Individual tax (1040)', tpl.id),
    st('BUSINESS_TAX', 'Business tax (1120, 1120-S, 1065)', tpl.id),
    st('BOOKKEEPING', 'Bookkeeping', `wt-${fid}-std`),
    st('PAYROLL_SERVICE', 'Payroll service', `wt-${fid}-std`),
    st('TAX_PLANNING', 'Tax planning', `wt-${fid}-std`),
    st('IRS_NOTICE', 'IRS notice', `wt-${fid}-std`),
    st('OTHER', 'Other', `wt-${fid}-std`),
  )
  d.customFields.push(
    { id: `cf-${fid}-fs`, firmId: fid, key: 'filing_status', label: 'Filing status', type: 'SELECT', options: ['Single', 'Married filing jointly', 'Married filing separately', 'Head of household'], appliesTo: 'INDIVIDUAL', required: false },
    { id: `cf-${fid}-fye`, firmId: fid, key: 'fiscal_year_end', label: 'Fiscal year end', type: 'TEXT', options: [], appliesTo: 'BUSINESS', required: false },
    { id: `cf-${fid}-ref`, firmId: fid, key: 'referral_source', label: 'Referral source', type: 'TEXT', options: [], appliesTo: 'ALL', required: false },
    { id: `cf-${fid}-efile`, firmId: fid, key: 'efile_authorized', label: 'E-file authorized', type: 'BOOLEAN', options: [], appliesTo: 'ALL', required: false },
  )
  d.requestTemplates.push(
    {
      id: `rt-${fid}-ind`,
      firmId: fid,
      name: 'Individual return checklist',
      serviceTypeKey: 'INDIVIDUAL_TAX',
      items: [
        { name: 'W-2 forms from every employer', description: null, docType: 'W2', required: true },
        { name: '1099 forms (interest, dividends, brokerage)', description: 'Include 1099-INT, 1099-DIV and 1099-B.', docType: '1099_INT', required: true },
        { name: 'Mortgage interest statement (1098)', description: null, docType: '1098', required: false },
        { name: 'Photo ID', description: 'Driver license or passport, front side.', docType: 'ID', required: true },
        { name: 'Last year\'s tax return', description: 'Only if we did not prepare it.', docType: 'PRIOR_RETURN', required: false },
      ],
    },
    {
      id: `rt-${fid}-bus`,
      firmId: fid,
      name: 'Business return checklist',
      serviceTypeKey: 'BUSINESS_TAX',
      items: [
        { name: 'Bank statements, all 12 months', description: null, docType: 'BANK_STATEMENT', required: true },
        { name: 'Profit and loss statement', description: null, docType: 'OTHER', required: true },
        { name: 'Payroll reports (941, W-3)', description: null, docType: 'OTHER', required: false },
        { name: '1099s you issued', description: null, docType: '1099_NEC', required: false },
        { name: 'Prior year business return', description: null, docType: 'PRIOR_RETURN', required: false },
      ],
    },
  )
  d.messageTemplates.push(
    { id: `mt-${fid}-recv`, firmId: fid, name: 'Documents received', body: 'Hi {{client.name}}, thank you. We received your documents for {{engagement.number}} and will let you know if anything else is needed.\n\n{{firm.name}}' },
    { id: `mt-${fid}-sign`, firmId: fid, name: 'Ready to sign', body: 'Hi {{client.name}}, your documents for {{engagement.number}} are ready to sign in the portal under Signatures.\n\n{{firm.name}}' },
    { id: `mt-${fid}-missing`, firmId: fid, name: 'Missing documents', body: 'Hi {{client.name}}, we are still missing a few documents. Please check Requests in the portal.\n\n{{firm.name}}' },
  )
  d.questionnaires.push(...questionnaires(fid))
  d.ai[fid] = defaultAiSettings()
}

function firm(id: string, name: string, industry: Industry, color: string | null, conflict: boolean): FirmRec {
  return {
    id,
    name,
    industry,
    terminologyOverrides: {},
    branding: { logoUrl: null, brandColor: color },
    idleTimeoutMinutes: 15,
    retention: { years: 7, recycleBinDays: 30 },
    conflictCheckEnabled: conflict,
    upload: { maxFileMb: 100, maxFiles: 50 },
    docTypes: DOC_TYPES,
    createdAt: ago(400),
  }
}

function user(id: string, email: string, name: string, firmId: string | null, kind: UserKind, roleKeys: SystemRoleKey[], status: UserRec['status'] = 'ACTIVE'): UserRec {
  return {
    id,
    email,
    name,
    status,
    roleIds: firmId ? roleKeys.map((k) => `r-${firmId}-${k.toLowerCase()}`) : [],
    firmId,
    kind,
    preferences: defaultPreferences,
    createdAt: ago(300),
    lastActiveAt: ago(1),
  }
}

interface ClientSeed {
  id: string
  type: ClientType
  first?: string
  last?: string
  legal?: string
  dba?: string
  entity?: EntityType
  tin?: string
  status?: Client['status']
  assigned: string[]
  tags?: string[]
  services: string[]
  email: string
  phone: string
  city: string
  custom?: Client['customFields']
  dob?: string
  portal?: string[]
  createdDaysAgo?: number
}

function addClient(d: Db, fid: string, s: ClientSeed) {
  const n = (d.counters[`client:${fid}`] = (d.counters[`client:${fid}`] ?? 0) + 1)
  const base: Omit<Client, 'displayName'> = {
    id: s.id,
    clientNumber: `C-${String(n).padStart(6, '0')}`,
    type: s.type,
    status: s.status ?? 'ACTIVE',
    individual: s.type === 'INDIVIDUAL' ? { firstName: s.first!, middleName: null, lastName: s.last!, dateOfBirth: s.dob ?? null, ssnLast4: s.tin ? digits(s.tin).slice(-4) : null } : null,
    business: s.type === 'BUSINESS' ? { legalName: s.legal!, dba: s.dba ?? null, entityType: s.entity ?? 'LLC', einLast4: s.tin ? digits(s.tin).slice(-4) : null, stateOfFormation: 'GA' } : null,
    emails: [{ label: s.type === 'BUSINESS' ? 'Work' : 'Personal', value: s.email, primary: true }],
    phones: [{ label: 'Mobile', value: s.phone, primary: true }],
    addresses: [{ label: 'Home', line1: `${100 + n * 7} Peachtree St`, line2: null, city: s.city, state: 'GA', zip: `30${300 + n}`, country: 'US' }],
    assignedUserIds: s.assigned,
    tags: s.tags ?? [],
    serviceTypeKeys: s.services,
    customFields: s.custom ?? {},
    caseNumber: null,
    portalUserIds: s.portal ?? [],
    createdAt: ago(s.createdDaysAgo ?? 200),
    updatedAt: ago(Math.min(s.createdDaysAgo ?? 200, 20)),
  }
  d.clients.push({
    ...base,
    displayName: displayNameOf(base),
    firmId: fid,
    tinSecret: s.tin ? sealTin(s.tin) : null,
    tinHash: s.tin ? blindIndex(fid, s.tin) : null,
    conflict: null,
  })
  createClientFolders(fid, s.id, s.services[0])
  ensureYearFolder(fid, s.id, thisYear() - 1, s.services[0])
}

function folderByPath(d: Db, clientId: string, path: string) {
  const f = d.folders.find((x) => x.clientId === clientId && x.path === path)
  if (!f) throw new Error(`Seed folder missing: ${clientId} ${path}`)
  return f
}

let docSeq = 0
function addDoc(
  d: Db,
  fid: string,
  clientId: string,
  path: string,
  name: string,
  spec: SeedFile | { contentType: string; size: number },
  opts: { by: UserRec; daysAgo: number; docType?: string; visibility?: Visibility; tags?: string[]; scan?: ScanStatus; released?: boolean; engagementId?: string; id?: string; versions?: number },
): DocRec {
  const folder = folderByPath(d, clientId, path)
  const contentType = 'kind' in spec ? contentTypeOf(spec) : spec.contentType
  const size = 'kind' in spec ? 18_000 + ((docSeq * 7919) % 240_000) : spec.size
  docSeq++
  const id = opts.id ?? `d-${clientId}-${docSeq}`
  const versions = Array.from({ length: opts.versions ?? 1 }, (_, i) => ({
    version: i + 1,
    sizeBytes: size + i * 1200,
    sha256: `seed${String(docSeq).padStart(4, '0')}${i}`.padEnd(64, '0'),
    uploadedBy: opts.by.id,
    uploadedByName: opts.by.name,
    uploadedAt: ago(opts.daysAgo - i, 14 + i),
    scanStatus: opts.scan ?? 'CLEAN',
  }))
  const rec: DocRec = {
    id,
    firmId: fid,
    clientId,
    folderId: folder.id,
    engagementId: opts.engagementId ?? null,
    requestItemId: null,
    name,
    contentType,
    sizeBytes: versions[versions.length - 1].sizeBytes,
    docType: opts.docType ?? null,
    tags: opts.tags ?? [],
    visibility: opts.visibility ?? folder.visibility,
    currentVersion: versions.length,
    versions,
    duplicateOfId: null,
    releasedToClient: opts.released ?? false,
    deletedAt: null,
    deletedBy: null,
    commentsCount: 0,
    blobKeys: {},
    seed: 'kind' in spec ? Object.fromEntries(versions.map((v) => [v.version, spec])) : {},
  }
  d.documents.push(rec)
  return rec
}

/** Walks an engagement forward to a stage: earlier stage tasks completed with checklists done, history kept. */
function advance(_d: Db, fid: string, e: ReturnType<typeof createEngagement>, to: string, status: TaskStatus, assignee: UserRec | null, actors: UserRec[], startDaysAgo: number) {
  const tpl = templateFor(e.workflowTemplateId)!
  const target = tpl.stages.findIndex((s) => s.key === to)
  let day = startDaysAgo
  for (let i = 0; i < target; i++) {
    const s = tpl.stages[i]
    const t = stageTask(e.id, s.key)!
    const actor = actors[i % actors.length]
    t.checklist.forEach((c) => Object.assign(c, { done: true, doneBy: actor.id, doneAt: ago(day) }))
    t.status = 'COMPLETED'
    // The person who finished the stage stays its assignee (the completed-by-me chart counts it).
    t.assigneeUserId = actor.id
    t.assigneeRoleId = null
    t.updatedAt = ago(day)
    const next = tpl.stages[i + 1]
    record(fid, { engagementId: e.id, actorId: actor.id, actorName: actor.name, action: 'FORWARDED', fromStage: s.key, toStage: next.key, fromStatus: 'IN_PROGRESS', toStatus: 'ASSIGNED', toRoleId: roleIdByKey(fid, next.defaultRoleKey), at: ago(day) })
    day = Math.max(0, day - 2)
  }
  const stage = tpl.stages[target]
  setEngagementState(e, { stageKey: to, status, assigneeUserId: assignee?.id ?? null, assigneeRoleId: assignee ? null : roleIdByKey(fid, stage.defaultRoleKey) })
  if (status === 'COMPLETED' || status === 'ARCHIVED') {
    const last = stageTask(e.id, to)!
    last.status = status
    // Finished on the same day as the engagement, not at seed time.
    last.updatedAt = ago(day)
    e.completedAt = ago(day)
  }
}

async function seed(d: Db) {
  docSeq = 0
  const year = thisYear()
  const prev = year - 1
  // Prime Point uses the default brand (null: the build's VITE_BRAND_COLOR); Harbor has its own so branding shows.
  const prime = firm('f-prime', DEMO_FIRM_NAME, 'ACCOUNTING', null, false)
  const harbor = firm('f-harbor', SECOND_FIRM_NAME, 'LAW', fixed.demoFirmBrand.harbor, true)
  d.firms.push(prime, harbor)
  firmConfig(d, prime)
  firmConfig(d, harbor)

  const P = prime.id
  const owner = user('u-owner', 'owner@demo.local', 'Morgan Reyes', P, 'STAFF', ['FIRM_OWNER'])
  const admin = user('u-admin', 'admin@demo.local', 'Dana Brooks', P, 'STAFF', ['OFFICE_ADMIN'])
  const sup = user('u-super', 'supervisor@demo.local', 'Sam Patel', P, 'STAFF', ['SUPERVISOR'])
  const cw = user('u-case', 'caseworker@demo.local', 'Chris Nguyen', P, 'STAFF', ['CASEWORKER'])
  const cw2 = user('u-case2', 'caseworker2@demo.local', 'Jordan Lee', P, 'STAFF', ['CASEWORKER', 'ASSOCIATE'])
  const assoc = user('u-assoc', 'associate@demo.local', 'Alex Kim', P, 'STAFF', ['ASSOCIATE'])
  const intern = user('u-intern', 'intern@demo.local', 'Taylor Ross', P, 'STAFF', ['INTERN'])
  const invited = user('u-invited', 'new.hire@demo.local', 'Casey Morgan', P, 'STAFF', ['ASSOCIATE'], 'INVITED')
  const former = user('u-former', 'former@demo.local', 'Robin Hale', P, 'STAFF', ['CASEWORKER'], 'DEACTIVATED')
  const clientUser = user('u-client', 'client@demo.local', 'Jamie Carter', P, 'CLIENT', ['CLIENT'])
  const priyaUser = user('u-client-priya', 'priya@example.com', 'Priya Shah', P, 'CLIENT', ['CLIENT'])
  const platform = user('u-platform', 'platform@demo.local', 'Pat Quinn', null, 'PLATFORM', [])
  const H = harbor.id
  const hOwner = user('u-h-owner', 'owner@harbor.local', 'Riley Stone', H, 'STAFF', ['FIRM_OWNER'])
  const hAtty = user('u-h-atty', 'attorney@harbor.local', 'Quinn Avery', H, 'STAFF', ['CASEWORKER'])
  const hClient = user('u-h-client', 'client@harbor.local', 'Avery Stone', H, 'CLIENT', ['CLIENT'])
  d.users.push(owner, admin, sup, cw, cw2, assoc, intern, invited, former, clientUser, priyaUser, platform, hOwner, hAtty, hClient)
  invited.lastActiveAt = null

  const C = (s: ClientSeed) => addClient(d, P, s)
  C({ id: 'c-jamie', type: 'INDIVIDUAL', first: 'Jamie', last: 'Carter', tin: '412-55-0198', assigned: [cw.id], tags: ['returning', 'e-file'], services: ['INDIVIDUAL_TAX'], email: 'jamie.carter@example.com', phone: '(404) 555-0142', city: 'Atlanta', custom: { filing_status: 'Single', referral_source: 'Website', efile_authorized: true }, dob: '1986-03-14', portal: [clientUser.id], createdDaysAgo: 720 })
  C({ id: 'c-carter-llc', type: 'BUSINESS', legal: 'Carter Landscaping LLC', dba: 'Carter Green', entity: 'LLC', tin: '82-4417730', assigned: [cw.id, assoc.id], tags: ['bookkeeping'], services: ['BUSINESS_TAX', 'BOOKKEEPING'], email: 'office@carterlandscaping.example', phone: '(404) 555-0177', city: 'Decatur', custom: { fiscal_year_end: 'December' }, portal: [clientUser.id], createdDaysAgo: 650 })
  C({ id: 'c-priya', type: 'INDIVIDUAL', first: 'Priya', last: 'Shah', tin: '509-22-4810', assigned: [cw2.id], tags: ['new'], services: ['INDIVIDUAL_TAX'], email: 'priya@example.com', phone: '(678) 555-0110', city: 'Marietta', custom: { filing_status: 'Married filing jointly' }, portal: [priyaUser.id], createdDaysAgo: 90 })
  C({ id: 'c-arjun', type: 'INDIVIDUAL', first: 'Arjun', last: 'Shah', tin: '509-22-4877', assigned: [cw2.id], services: ['INDIVIDUAL_TAX'], email: 'arjun@example.com', phone: '(678) 555-0111', city: 'Marietta', createdDaysAgo: 90 })
  C({ id: 'c-dental', type: 'BUSINESS', legal: 'Northside Dental PC', entity: 'S_CORP', tin: '58-2219904', assigned: [cw.id], tags: ['s-corp'], services: ['BUSINESS_TAX', 'PAYROLL_SERVICE'], email: 'admin@northsidedental.example', phone: '(770) 555-0190', city: 'Roswell', custom: { fiscal_year_end: 'December' }, createdDaysAgo: 500 })
  C({ id: 'c-elena', type: 'INDIVIDUAL', first: 'Elena', last: 'Morales', status: 'PROSPECTIVE', assigned: [], tags: ['prospect'], services: ['INDIVIDUAL_TAX'], email: 'elena.morales@example.com', phone: '(470) 555-0133', city: 'Smyrna', createdDaysAgo: 6 })
  C({ id: 'c-bakery', type: 'BUSINESS', legal: 'Blue Ridge Bakery Inc', entity: 'C_CORP', tin: '61-3385520', assigned: [cw2.id], services: ['BUSINESS_TAX'], email: 'books@blueridgebakery.example', phone: '(706) 555-0155', city: 'Athens', createdDaysAgo: 300 })
  C({ id: 'c-marcus', type: 'INDIVIDUAL', first: 'Marcus', last: 'Johnson', tin: '600-14-2231', status: 'INACTIVE', assigned: [cw.id], services: ['INDIVIDUAL_TAX'], email: 'marcus.j@example.com', phone: '(404) 555-0163', city: 'East Point', createdDaysAgo: 1100 })
  C({ id: 'c-greenway', type: 'BUSINESS', legal: 'Greenway Partners', entity: 'PARTNERSHIP', tin: '46-7782105', assigned: [sup.id], services: ['BUSINESS_TAX', 'TAX_PLANNING'], email: 'partners@greenway.example', phone: '(404) 555-0108', city: 'Atlanta', createdDaysAgo: 420 })
  C({ id: 'c-linda', type: 'INDIVIDUAL', first: 'Linda', last: 'Okafor', tin: '233-90-5512', assigned: [cw2.id], services: ['INDIVIDUAL_TAX'], email: 'linda.okafor@example.com', phone: '(678) 555-0124', city: 'Alpharetta', createdDaysAgo: 260 })
  C({ id: 'c-trust', type: 'BUSINESS', legal: 'Okafor Family Trust', entity: 'TRUST', tin: '88-1043396', assigned: [cw.id], services: ['BUSINESS_TAX'], email: 'linda.okafor@example.com', phone: '(678) 555-0124', city: 'Alpharetta', createdDaysAgo: 260 })
  C({ id: 'c-alliance', type: 'BUSINESS', legal: 'Peachtree Nonprofit Alliance', entity: 'NONPROFIT', tin: '27-5501987', status: 'ARCHIVED', assigned: [], services: ['OTHER'], email: 'info@ptalliance.example', phone: '(404) 555-0199', city: 'Atlanta', createdDaysAgo: 3500 })
  d.clients.find((c) => c.id === 'c-alliance')!.updatedAt = ago(8 * 365)

  addClient(d, H, { id: 'c-h-avery', type: 'INDIVIDUAL', first: 'Avery', last: 'Stone', tin: '318-44-9021', assigned: [hAtty.id], services: ['OTHER'], email: 'avery.stone@example.com', phone: '(912) 555-0101', city: 'Savannah', portal: [hClient.id] })
  addClient(d, H, { id: 'c-h-holdings', type: 'BUSINESS', legal: 'Stone Holdings LLC', entity: 'LLC', tin: '59-1120034', assigned: [hAtty.id], services: ['OTHER'], email: 'legal@stoneholdings.example', phone: '(912) 555-0102', city: 'Savannah' })

  // Relationships (R2.4), mirrored on both clients.
  const rel = (clientId: string, relatedClientId: string | null, type: import('../api/types').RelationshipType, pct: number | null = null, relatedName: string | null = null, firmId = P) =>
    d.relationships.push({ id: `rl-${clientId}-${relatedClientId ?? relatedName}`, firmId, clientId, relatedClientId, relatedName, type, ownershipPct: pct, notes: null })
  rel('c-jamie', 'c-carter-llc', 'OWNER', 100)
  rel('c-priya', 'c-arjun', 'SPOUSE')
  rel('c-priya', null, 'DEPENDENT', null, 'Maya Shah')
  rel('c-linda', 'c-trust', 'OTHER', null)
  rel('c-greenway', null, 'PARTNER', 50, 'Daniel Brooks')
  rel('c-h-avery', 'c-h-holdings', 'OWNER', 80, null, H)

  d.clientNotes.push(
    { id: 'cn-1', firmId: P, clientId: 'c-jamie', body: 'Prefers email. Bought a rental property this year: ask for the closing statement.', pinned: true, authorId: cw.id, createdAt: ago(40), updatedAt: ago(40) },
    { id: 'cn-2', firmId: P, clientId: 'c-jamie', body: 'Called about the estimated payments for Q4.', pinned: false, authorId: admin.id, createdAt: ago(12), updatedAt: ago(12) },
    { id: 'cn-3', firmId: P, clientId: 'c-dental', body: 'Payroll moved to a new provider in July.', pinned: false, authorId: cw.id, createdAt: ago(30), updatedAt: ago(30) },
  )

  // Documents (R3), across folders, visibilities and file types.
  const pdf = (title: string, lines: string[], pages = 1): SeedFile => ({ kind: 'pdf', title, lines, pages })
  addDoc(d, P, 'c-jamie', `${prev} / Source documents / W-2s`, `W-2 Acme Logistics ${prev}.pdf`, pdf(`Form W-2 Wage and Tax Statement ${prev}`, ['Employer: Acme Logistics Inc', 'Employee: Jamie Carter', 'Box 1 Wages: 68,420.00', 'Box 2 Federal tax withheld: 7,310.00', 'Box 16 State wages: 68,420.00']), { by: clientUser, daysAgo: 60, docType: 'W2', tags: ['wages'] })
  addDoc(d, P, 'c-jamie', `${prev} / Source documents / 1099s`, `1099-INT Peach State Bank ${prev}.pdf`, pdf(`Form 1099-INT ${prev}`, ['Payer: Peach State Bank', 'Box 1 Interest income: 412.88']), { by: clientUser, daysAgo: 58, docType: '1099_INT' })
  addDoc(d, P, 'c-jamie', `${prev} / Source documents / Other`, `Brokerage transactions ${prev}.csv`, { kind: 'csv', rows: [['Date', 'Symbol', 'Action', 'Quantity', 'Price', 'Proceeds'], ...Array.from({ length: 60 }, (_, i) => [`${prev}-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 27)).padStart(2, '0')}`, ['VTI', 'AAPL', 'MSFT', 'BND', 'VXUS'][i % 5], i % 3 ? 'Sell' : 'Buy', String(5 + (i % 9)), (40 + i * 3.17).toFixed(2), ((5 + (i % 9)) * (40 + i * 3.17)).toFixed(2)])] }, { by: clientUser, daysAgo: 55, docType: '1099_B' })
  addDoc(d, P, 'c-jamie', 'Permanent / Identification', 'Driver license front.png', { kind: 'png', label: 'Driver license Jamie Carter', hue: 200 }, { by: clientUser, daysAgo: 300, docType: 'ID' })
  addDoc(d, P, 'c-jamie', 'Permanent / Prior returns', `Form 1040 ${prev - 1} filed.pdf`, pdf(`Form 1040 U.S. Individual Income Tax Return ${prev - 1}`, ['Filing status: Single', 'Adjusted gross income: 64,902', 'Total tax: 6,880', 'Refund: 412'], 3), { by: cw, daysAgo: 280, docType: 'PRIOR_RETURN', released: true })
  addDoc(d, P, 'c-jamie', `${prev} / Workpapers`, `Tax workpapers ${prev}.xlsx`, { kind: 'xlsx', sheets: [{ name: 'Summary', rows: [['Line', 'Description', 'Amount'], [1, 'Wages', 68420], [2, 'Interest', 412.88], [3, 'Capital gains', 1844.5], [4, 'Standard deduction', -14600], [5, 'Taxable income', 56077.38]] }, { name: 'Estimates', rows: [['Quarter', 'Due', 'Paid'], ['Q1', `${year}-04-15`, 500], ['Q2', `${year}-06-15`, 500], ['Q3', `${year}-09-15`, 500], ['Q4', `${year + 1}-01-15`, 0]] }] }, { by: cw, daysAgo: 20, visibility: 'INTERNAL', tags: ['workpaper'], versions: 2 })
  addDoc(d, P, 'c-jamie', `${prev} / Workpapers`, 'Preparer notes.docx', { kind: 'docx', title: 'Preparer notes', paragraphs: ['Client bought a rental property in May. Depreciation schedule needed.', 'Confirm estimated tax payments with the client before filing.', 'Review notes: check the Schedule E allocation.'] }, { by: cw, daysAgo: 18, visibility: 'INTERNAL' })
  addDoc(d, P, 'c-jamie', `${prev} / Correspondence`, 'Phone call summary.txt', { kind: 'text', text: 'Call with Jamie Carter\n\nDiscussed the rental property purchase and the documents still needed.\nNext step: upload the closing statement through the portal.\n' }, { by: admin, daysAgo: 15 })
  addDoc(d, P, 'c-jamie', `${prev} / Correspondence`, 'Old ledger.xls', { contentType: 'application/vnd.ms-excel', size: 48_128 }, { by: cw, daysAgo: 150 })
  addDoc(d, P, 'c-jamie', `${prev} / Source documents / Other`, 'Invoice from unknown sender.pdf', pdf('Invoice', ['This file failed the malware scan.']), { by: clientUser, daysAgo: 3, scan: 'INFECTED' })
  addDoc(d, P, 'c-carter-llc', `${prev} / Source documents / Other`, `Bank statements ${prev}.pdf`, pdf(`Business checking statements ${prev}`, ['Account ending 4471', 'Opening balance: 18,220.10', 'Closing balance: 26,904.55'], 4), { by: clientUser, daysAgo: 25, docType: 'BANK_STATEMENT' })
  addDoc(d, P, 'c-carter-llc', `${prev} / Workpapers`, `Profit and loss ${prev}.xlsx`, { kind: 'xlsx', sheets: [{ name: 'P&L', rows: [['Account', 'Amount'], ['Revenue', 248000], ['Cost of goods', -96000], ['Payroll', -71000], ['Fuel', -12400], ['Net income', 68600]] }] }, { by: assoc, daysAgo: 10, visibility: 'INTERNAL' })
  addDoc(d, P, 'c-dental', `${prev} / Source documents / Other`, 'Payroll summary Q3.pdf', pdf('Payroll summary Q3', ['Employees: 9', 'Gross wages: 182,400.00']), { by: cw, daysAgo: 9 })
  addDoc(d, P, 'c-priya', `${prev} / Source documents / 1099s`, `1099-DIV Fidelity ${prev}.pdf`, pdf(`Form 1099-DIV ${prev}`, ['Payer: Fidelity Investments', 'Box 1a Ordinary dividends: 1,208.40']), { by: priyaUser, daysAgo: 4, docType: '1099_DIV' })
  addDoc(d, P, 'c-priya', 'Permanent / Identification', 'Passport photo page.png', { kind: 'png', label: 'Passport Priya Shah', hue: 330 }, { by: priyaUser, daysAgo: 4, docType: 'ID' })
  addDoc(d, P, 'c-greenway', `${prev} / Final returns`, `Form 1065 ${prev}.pdf`, pdf(`Form 1065 U.S. Return of Partnership Income ${prev}`, ['Ordinary business income: 184,220', 'Partners: 2'], 2), { by: sup, daysAgo: 30, released: true, docType: 'PRIOR_RETURN' })
  addDoc(d, P, 'c-alliance', 'Permanent / Entity documents', 'Articles of incorporation.pdf', pdf('Articles of incorporation', ['Peachtree Nonprofit Alliance', 'Filed with the Georgia Secretary of State']), { by: owner, daysAgo: 3000 })
  addDoc(d, H, 'c-h-avery', 'Permanent / Identification', 'Retainer agreement.pdf', pdf('Retainer agreement', ['Harbor Law Group', 'Client: Avery Stone']), { by: hAtty, daysAgo: 20 })
  // A deleted document in the recycle bin.
  const binned = addDoc(d, P, 'c-jamie', `${prev} / Correspondence`, 'Duplicate scan.pdf', pdf('Duplicate scan', ['Scanned twice by mistake.']), { by: assoc, daysAgo: 7 })
  binned.deletedAt = ago(2)
  binned.deletedBy = assoc.id
  d.docComments.push({ id: 'dc-1', firmId: P, documentId: d.documents.find((x) => x.name.startsWith('Tax workpapers'))!.id, body: 'Q4 estimate still unpaid: confirm with the client.', authorId: sup.id, authorName: sup.name, createdAt: ago(5) })

  // Engagements across every stage (R8).
  const mk = (clientId: string, service: string, title: string, due: number, priority: import('../api/types').Priority = 'NORMAL', daysAgo = 40) =>
    createEngagement(prime, owner, { clientId, serviceTypeKey: service, year: prev, title, dueDate: dateIn(due), priority }, ago(daysAgo))
  const eElena = mk('c-elena', 'INDIVIDUAL_TAX', `${prev} Individual return (1040)`, 30, 'NORMAL', 5)
  advance(d, P, eElena, 'ONBOARDING', 'IN_PROGRESS', admin, [admin], 5)
  const ePriya = mk('c-priya', 'INDIVIDUAL_TAX', `${prev} Individual return (1040)`, 21, 'NORMAL', 30)
  advance(d, P, ePriya, 'DOCS_UPLOAD', 'WAITING_FOR_CLIENT', admin, [admin], 30)
  const eLinda = mk('c-linda', 'INDIVIDUAL_TAX', `${prev} Individual return (1040)`, 12, 'NORMAL', 35)
  advance(d, P, eLinda, 'VERIFY_DOCS', 'ASSIGNED', null, [admin, admin], 35)
  const eBakery = mk('c-bakery', 'BUSINESS_TAX', `${prev} Corporate return (1120)`, -3, 'HIGH', 50)
  advance(d, P, eBakery, 'ASSIGN', 'ASSIGNED', admin, [admin, admin, intern], 50)
  const eJamie = mk('c-jamie', 'INDIVIDUAL_TAX', `${prev} Individual return (1040)`, 9, 'HIGH', 60)
  advance(d, P, eJamie, 'PREPARE', 'IN_PROGRESS', cw, [admin, admin, intern, admin], 60)
  const eDental = mk('c-dental', 'BUSINESS_TAX', `${prev} S corporation return (1120-S)`, 5, 'URGENT', 70)
  advance(d, P, eDental, 'REVIEW', 'READY_FOR_REVIEW', sup, [admin, admin, intern, admin, cw], 70)
  const eCarter = mk('c-carter-llc', 'BUSINESS_TAX', `${prev} Partnership return (1065)`, 2, 'HIGH', 80)
  advance(d, P, eCarter, 'FINALIZE', 'READY_FOR_FINALIZATION', admin, [admin, admin, intern, admin, cw, sup], 80)
  const eGreen = mk('c-greenway', 'BUSINESS_TAX', `${prev} Partnership return (1065)`, -40, 'NORMAL', 120)
  advance(d, P, eGreen, 'DONE', 'COMPLETED', null, [admin, admin, intern, admin, cw, sup, admin], 120)
  const eTrust = mk('c-trust', 'BUSINESS_TAX', `${prev} Trust return (1041)`, -1, 'HIGH', 45)
  advance(d, P, eTrust, 'PREPARE', 'RETURNED_FOR_CORRECTION', cw, [admin, admin, intern, admin], 45)
  record(P, { engagementId: eTrust.id, actorId: sup.id, actorName: sup.name, action: 'REJECTED', fromStage: 'REVIEW', toStage: 'PREPARE', fromStatus: 'READY_FOR_REVIEW', toStatus: 'RETURNED_FOR_CORRECTION', toUserId: cw.id, reason: 'Distribution deduction does not match the K-1s. Please recheck.', at: ago(2) })
  const eBooks = createEngagement(prime, owner, { clientId: 'c-carter-llc', serviceTypeKey: 'BOOKKEEPING', year, title: `${year} Monthly bookkeeping`, dueDate: dateIn(18), priority: 'LOW' }, ago(200))
  advance(d, P, eBooks, 'WORK', 'IN_PROGRESS', assoc, [admin], 200)
  const eMarcus = mk('c-marcus', 'INDIVIDUAL_TAX', `${prev - 1} Amended return (1040-X)`, -200, 'LOW', 400)
  advance(d, P, eMarcus, 'DONE', 'ARCHIVED', null, [admin, admin, intern, admin, cw, sup, admin], 400)
  createEngagement(harbor, hOwner, { clientId: 'c-h-avery', serviceTypeKey: 'OTHER', year, title: 'Estate planning', dueDate: dateIn(45), caseNumber: 'HLG-2026-014', assigneeUserId: hAtty.id }, ago(20))
  // Work finished in the last weeks, so the dashboard charts (completed per week, on time) have history. Created
  // after every open engagement above so their numbers stay the same; due dates make two of them finish late.
  const done = (clientId: string, service: string, y: number, title: string, startDaysAgo: number, due: number, actors: UserRec[]) => {
    const e = createEngagement(prime, owner, { clientId, serviceTypeKey: service, year: y, title, dueDate: dateIn(due) }, ago(startDaysAgo))
    advance(d, P, e, 'DONE', 'COMPLETED', null, actors, startDaysAgo)
  }
  done('c-trust', 'BUSINESS_TAX', prev - 1, `${prev - 1} Trust return (1041)`, 19, 10, [admin, admin, intern, admin, cw, sup, admin])
  done('c-arjun', 'INDIVIDUAL_TAX', prev, `${prev} Individual return (1040)`, 26, 20, [admin, admin, intern, admin, cw2, sup, admin])
  done('c-dental', 'PAYROLL_SERVICE', year, `${year} Q3 payroll filings`, 32, -20, [admin, cw, sup])
  done('c-carter-llc', 'BOOKKEEPING', year, `${year} Q3 bookkeeping close`, 46, -30, [admin, assoc, sup])
  done('c-greenway', 'TAX_PLANNING', year, `${year} Year-end tax planning`, 60, -40, [admin, sup, sup])
  done('c-linda', 'INDIVIDUAL_TAX', prev - 1, `${prev - 1} Amended return (1040-X)`, 82, -75, [admin, admin, intern, admin, cw2, sup, admin])
  // A standalone task with a subtask (R8.1).
  const now0 = ago(3)
  d.tasks.push(
    { id: 'tk-call', firmId: P, engagementId: eJamie.id, clientId: 'c-jamie', parentTaskId: stageTask(eJamie.id, 'PREPARE')!.id, title: 'Call client about the rental closing statement', description: 'Ask for the HUD-1 or closing disclosure.', status: 'ASSIGNED', priority: 'NORMAL', dueDate: dateIn(1), assigneeUserId: cw.id, assigneeRoleId: null, stageKey: null, checklist: [{ id: 'ck-call-1', text: 'Left a voicemail', required: false, done: false, doneBy: null, doneAt: null }], attachmentDocumentIds: [], requiresReview: false, reviewerUserId: null, createdBy: admin.id, createdAt: now0, updatedAt: now0 },
    { id: 'tk-q4', firmId: P, engagementId: null, clientId: 'c-dental', parentTaskId: null, title: 'Prepare Q4 payroll filings', description: null, status: 'IN_PROGRESS', priority: 'HIGH', dueDate: dateIn(-2), assigneeUserId: cw.id, assigneeRoleId: null, stageKey: null, checklist: [{ id: 'ck-q4-1', text: 'Form 941 drafted', required: true, done: true, doneBy: cw.id, doneAt: ago(1) }, { id: 'ck-q4-2', text: 'State withholding return drafted', required: true, done: false, doneBy: null, doneAt: null }], attachmentDocumentIds: [], requiresReview: false, reviewerUserId: null, createdBy: admin.id, createdAt: ago(10), updatedAt: ago(1) },
  )
  d.engagementComments.push({ id: 'ec-1', firmId: P, engagementId: eJamie.id, body: 'Rental property: depreciation starts in May. Instructions: use straight line over 27.5 years.', authorId: sup.id, authorName: sup.name, createdAt: ago(8) })
  eJamie.instructions = 'Check the rental property basis and the Q4 estimated payment before filing.'

  // Document requests (R12).
  const req = (id: string, clientId: string, engagementId: string | null, title: string, due: number, items: { name: string; docType?: string; required?: boolean; description?: string }[], daysAgo: number, by: UserRec) => {
    const r = { id, firmId: P, clientId, engagementId, title, instructions: 'Upload each document against its line. Photos from your phone are fine if they are readable.', dueDate: dateIn(due), status: 'OPEN' as const, items: items.map(newItem), reminder: { enabled: true, everyDays: 7, afterDueEveryDays: 3, max: 6, sentCount: 1, lastSentAt: ago(Math.max(0, daysAgo - 7)) }, createdBy: by.id, createdAt: ago(daysAgo) }
    d.requests.push(r)
    return r
  }
  const rPriya = req('rq-priya', 'c-priya', ePriya.id, `${prev} tax documents`, 14, [{ name: 'W-2 forms', docType: 'W2' }, { name: '1099 forms', docType: '1099_DIV' }, { name: 'Photo ID', docType: 'ID' }, { name: 'Childcare receipts', docType: 'RECEIPT', required: false }], 20, admin)
  const pDocs = d.documents.filter((x) => x.clientId === 'c-priya')
  Object.assign(rPriya.items[1], { status: 'RECEIVED', documentIds: [pDocs[0].id], receivedAt: ago(4) })
  Object.assign(rPriya.items[2], { status: 'ACCEPTED', documentIds: [pDocs[1].id], receivedAt: ago(4), reviewedBy: intern.id, reviewedAt: ago(3) })
  pDocs[0].requestItemId = rPriya.items[1].id
  pDocs[1].requestItemId = rPriya.items[2].id
  rollUp(rPriya)
  const rJamie = req('rq-jamie', 'c-jamie', eJamie.id, 'Rental property documents', 6, [{ name: 'Closing statement for the rental purchase', docType: 'OTHER' }, { name: 'Property tax bill', docType: 'RECEIPT', required: false }], 10, cw)
  Object.assign(rJamie.items[1], { status: 'REJECTED', rejectionReason: 'The photo is cut off at the bottom. Please upload the full page.', receivedAt: ago(5), reviewedBy: cw.id, reviewedAt: ago(4) })
  rollUp(rJamie)
  const rBakery = req('rq-bakery', 'c-bakery', eBakery.id, `${prev} business records`, -4, [{ name: 'Bank statements, all 12 months', docType: 'BANK_STATEMENT' }, { name: 'Profit and loss statement' }], 30, admin)
  rollUp(rBakery)

  // Messaging (R7).
  const conv = (id: string, kind: 'CLIENT' | 'INTERNAL', clientId: string | null, subject: string, assigned: string | null, participants: string[], engagementId: string | null = null) => {
    d.conversations.push({ id, firmId: P, kind, clientId, engagementId, year: clientId ? prev : null, subject, assignedUserId: assigned, participantUserIds: participants, lastMessageAt: null, lastMessagePreview: null })
  }
  const msg = (conversationId: string, sender: UserRec, body: string, daysAgo: number, hour: number, attachments: { documentId: string; name: string }[] = []) => {
    const c = d.conversations.find((x) => x.id === conversationId)!
    const m = { id: `m-${conversationId}-${d.messages.length}`, firmId: P, conversationId, senderId: sender.id, senderName: sender.name, senderKind: sender.kind === 'CLIENT' ? ('CLIENT' as const) : ('STAFF' as const), body, attachments, createdAt: ago(daysAgo, hour) }
    d.messages.push(m)
    c.lastMessageAt = m.createdAt
    c.lastMessagePreview = body.slice(0, 120)
    // The sender has read their own message.
    const r = d.reads.find((x) => x.userId === sender.id && x.conversationId === conversationId)
    if (r) r.messageIds.push(m.id)
    else d.reads.push({ userId: sender.id, conversationId, messageIds: [m.id] })
  }
  const markRead = (userId: string, conversationId: string) => {
    const ids = d.messages.filter((m) => m.conversationId === conversationId).map((m) => m.id)
    const r = d.reads.find((x) => x.userId === userId && x.conversationId === conversationId)
    if (r) r.messageIds = ids
    else d.reads.push({ userId, conversationId, messageIds: ids })
  }
  conv('cv-jamie', 'CLIENT', 'c-jamie', `${prev} tax return`, cw.id, [cw.id], eJamie.id)
  msg('cv-jamie', cw, 'Hi Jamie, we started on your return. Could you upload the closing statement for the rental property?', 9, 14)
  msg('cv-jamie', clientUser, 'Sure, I will find it this week. Do you also need the property tax bill?', 8, 16)
  markRead(cw.id, 'cv-jamie')
  msg('cv-jamie', cw, 'Yes please, the property tax bill too. Thank you!', 8, 17)
  msg('cv-jamie', clientUser, 'I uploaded the tax bill photo. The closing statement is coming.', 1, 15)
  conv('cv-carter', 'CLIENT', 'c-carter-llc', 'Bookkeeping questions', assoc.id, [assoc.id])
  msg('cv-carter', clientUser, 'Should fuel cards go under vehicle expenses or supplies?', 3, 10)
  msg('cv-carter', assoc, 'Vehicle expenses. I have recategorized them for October.', 2, 11)
  markRead(clientUser.id, 'cv-carter')
  conv('cv-priya', 'CLIENT', 'c-priya', 'Welcome', cw2.id, [cw2.id])
  msg('cv-priya', cw2, 'Welcome to Prime Point. Your document checklist is under Requests in the portal.', 20, 10)
  msg('cv-priya', priyaUser, 'Thanks! I uploaded my 1099 and passport.', 4, 18)
  conv('cv-internal', 'INTERNAL', 'c-jamie', 'Carter rental depreciation', null, [cw.id, sup.id, owner.id])
  msg('cv-internal', cw, 'Sam, can you look at the depreciation approach for the Carter rental before I finish?', 6, 9)
  msg('cv-internal', sup, 'Straight line over 27.5 years, mid-month convention. Land is not depreciable.', 6, 10)
  conv('cv-team', 'INTERNAL', null, 'Year-end workload', null, [owner.id, admin.id, sup.id, cw.id, cw2.id])
  msg('cv-team', owner, 'Reminder: everything for business clients should be in review by the 20th.', 2, 8)

  // E-signatures (R10): one completed with certificate, one sent and waiting for the client.
  const letter = addDoc(d, P, 'c-greenway', 'Permanent / Entity documents', 'Engagement letter.pdf', pdf('Engagement letter', ['Prime Point Tax and Accounting agrees to prepare the partnership return.', 'Fees are described in the attached schedule.', '', 'Client signature:', '', 'Date:']), { by: sup, daysAgo: 115, docType: 'ENGAGEMENT_LETTER' })
  const signedDoc = addDoc(d, P, 'c-greenway', `${prev} / Signed documents`, 'Engagement letter (signed).pdf', pdf('Engagement letter (signed)', ['Signed electronically by Daniel Brooks.', 'See the completion certificate for the audit trail.']), { by: owner, daysAgo: 110, visibility: 'INTERNAL', released: true, docType: 'ENGAGEMENT_LETTER' })
  const cert = addDoc(d, P, 'c-greenway', `${prev} / Signed documents`, 'Completion certificate.pdf', pdf('Completion certificate', ['Request: Engagement letter', 'Signer: Daniel Brooks', 'Consent, view and sign times recorded with IP and user agent.']), { by: owner, daysAgo: 110, visibility: 'INTERNAL', released: true })
  const chain = async (events: { at: string; type: string; actorName: string; detail: string }[]) => {
    let prevHash = '0'.repeat(64)
    const out = []
    for (const e of events) {
      const hash = await sha256Hex(new TextEncoder().encode(prevHash + JSON.stringify(e)))
      out.push({ ...e, prevHash, hash })
      prevHash = hash
    }
    return out
  }
  d.signatures.push({
    id: 'sg-greenway',
    firmId: P,
    clientId: 'c-greenway',
    engagementId: eGreen.id,
    title: 'Engagement letter',
    message: 'Please review and sign the engagement letter.',
    sourceDocumentId: letter.id,
    sourceVersion: 1,
    sourceSha256: letter.versions[0].sha256,
    status: 'COMPLETED',
    signers: [{ id: 'sgr-g1', name: 'Daniel Brooks', email: 'partners@greenway.example', clientUserId: null, order: 1, status: 'SIGNED', consentAt: ago(111, 10), viewedAt: ago(111, 10), signedAt: ago(110, 11), declinedAt: null, declineReason: null, ip: '203.0.113.24', userAgent: 'Mozilla/5.0 (Macintosh)', authMethod: 'PORTAL_DEV_AUTH', identityVerification: 'Portal sign-in (dev auth); email on file' }],
    fields: [{ id: 'sf-g1', signerId: 'sgr-g1', type: 'SIGNATURE', page: 0, x: 0.08, y: 0.78, width: 0.32, height: 0.06, required: true, value: 'Daniel Brooks' }],
    sequential: false,
    expiresAt: ago(80),
    remindersSent: 0,
    signedDocumentId: signedDoc.id,
    certificateDocumentId: cert.id,
    createdBy: sup.id,
    createdAt: ago(112),
    images: {},
    audit: await chain([
      { at: ago(112), type: 'CREATED', actorName: sup.name, detail: 'Request created' },
      { at: ago(112, 16), type: 'SENT', actorName: sup.name, detail: `Sent to 1 signer; source SHA-256 ${letter.versions[0].sha256.slice(0, 12)}` },
      { at: ago(111, 10), type: 'CONSENTED', actorName: 'Daniel Brooks', detail: 'Agreed to sign electronically' },
      { at: ago(110, 11), type: 'SIGNED', actorName: 'Daniel Brooks', detail: 'Signed 1 field from 203.0.113.24' },
      { at: ago(110, 11), type: 'COMPLETED', actorName: 'System', detail: 'Signed PDF and certificate saved to Signed documents' },
    ]),
  })
  const jamieLetter = addDoc(d, P, 'c-jamie', `${prev} / Final returns`, `Form 8879 ${prev}.pdf`, pdf(`Form 8879 IRS e-file Signature Authorization ${prev}`, ['Taxpayer: Jamie Carter', 'Adjusted gross income: 70,677', 'Total tax: 7,104', 'Refund: 206', '', 'Taxpayer signature:', '', 'Date:']), { by: cw, daysAgo: 2, docType: 'FORM_8879' })
  d.signatures.push({
    id: 'sg-jamie',
    firmId: P,
    clientId: 'c-jamie',
    engagementId: eJamie.id,
    title: `Form 8879 for ${prev}`,
    message: 'Please review and sign so we can e-file your return.',
    sourceDocumentId: jamieLetter.id,
    sourceVersion: 1,
    sourceSha256: jamieLetter.versions[0].sha256,
    status: 'SENT',
    signers: [{ id: 'sgr-j1', name: 'Jamie Carter', email: 'jamie.carter@example.com', clientUserId: clientUser.id, order: 1, status: 'PENDING', consentAt: null, viewedAt: null, signedAt: null, declinedAt: null, declineReason: null, ip: null, userAgent: null, authMethod: null, identityVerification: null }],
    fields: [
      { id: 'sf-j1', signerId: 'sgr-j1', type: 'SIGNATURE', page: 0, x: 0.08, y: 0.8, width: 0.3, height: 0.055, required: true, value: null },
      { id: 'sf-j2', signerId: 'sgr-j1', type: 'DATE', page: 0, x: 0.08, y: 0.86, width: 0.2, height: 0.035, required: true, value: null },
    ],
    sequential: false,
    expiresAt: new Date(now() + 14 * DAY).toISOString(),
    remindersSent: 0,
    signedDocumentId: null,
    certificateDocumentId: null,
    createdBy: cw.id,
    createdAt: ago(1),
    images: {},
    audit: await chain([
      { at: ago(1, 13), type: 'CREATED', actorName: cw.name, detail: 'Request created' },
      { at: ago(1, 14), type: 'SENT', actorName: cw.name, detail: `Sent to 1 signer; source SHA-256 ${jamieLetter.versions[0].sha256.slice(0, 12)}` },
    ]),
  })

  // Onboarding (R11): a prospective client mid-intake and an open invitation.
  d.onboardings.push({
    id: 'ob-elena',
    firmId: P,
    clientId: 'c-elena',
    clientName: 'Elena Morales',
    status: 'INTAKE_SUBMITTED',
    steps: [
      { key: 'INVITED', done: true, at: ago(6) },
      { key: 'REGISTERED', done: true, at: ago(6) },
      { key: 'INTAKE_SUBMITTED', done: true, at: ago(5) },
      { key: 'LETTER_SIGNED', done: false, at: null },
      { key: 'DOCS_REQUESTED', done: false, at: null },
      { key: 'COMPLETED', done: false, at: null },
    ],
    conflictCheck: { status: 'NOT_REQUIRED' },
    invitationId: 'iv-elena',
    questionnaireId: `qn-${P}-ind`,
    createdAt: ago(6),
    answers: { firstName: 'Elena', lastName: 'Morales', email: 'elena.morales@example.com' },
    submitted: true,
    userId: null,
    engagementId: eElena.id,
    requestId: null,
    signatureId: null,
  })
  d.invitations.push(
    { id: 'iv-elena', firmId: P, email: 'elena.morales@example.com', name: 'Elena Morales', type: 'INDIVIDUAL', questionnaireId: `qn-${P}-ind`, requestTemplateId: `rt-${P}-ind`, engagementLetterDocumentId: null, serviceTypeKey: 'INDIVIDUAL_TAX', status: 'ACCEPTED', expiresAt: new Date(now() + 8 * DAY).toISOString(), createdAt: ago(6), createdBy: admin.id, tokenHash: 'used', token: 'used-elena', onboardingId: 'ob-elena' },
    { id: 'iv-open', firmId: P, email: 'sam.rivera@example.com', name: 'Sam Rivera', type: 'INDIVIDUAL', questionnaireId: `qn-${P}-ind`, requestTemplateId: `rt-${P}-ind`, engagementLetterDocumentId: null, serviceTypeKey: 'INDIVIDUAL_TAX', status: 'PENDING', expiresAt: new Date(now() + 12 * DAY).toISOString(), createdAt: ago(2), createdBy: admin.id, tokenHash: 'h-demo-invite', token: 'demo-invite-token', onboardingId: null },
  )

  // Notifications (R13).
  const note = (u: UserRec, type: import('../api/types').NotificationType, title: string, link: string, daysAgo: number, read = false) =>
    d.notifications.push({ id: `nt-${d.notifications.length}`, userId: u.id, firmId: u.firmId, type, title, body: '', link, createdAt: ago(daysAgo, 12), readAt: read ? ago(daysAgo, 13) : null })
  note(cw, 'CLIENT_MESSAGE', 'Jamie Carter sent a message', '/messages/cv-jamie', 1)
  note(cw, 'TASK_ASSIGNED', `${eJamie.engagementNumber} assigned to you`, `/engagements/${eJamie.id}`, 6, true)
  note(cw, 'TASK_OVERDUE', 'Prepare Q4 payroll filings is overdue', '/tasks', 1)
  note(sup, 'REVIEW_REQUESTED', `${eDental.engagementNumber} is ready for review`, `/engagements/${eDental.id}`, 2)
  note(admin, 'REQUESTED_DOCUMENT_RECEIVED', 'Priya Shah uploaded a requested document', `/requests/${rPriya.id}`, 4)
  note(owner, 'SUSPICIOUS_LOGIN', 'Unusual sign-in for intern@demo.local', '/settings?tab=security', 3)
  note(owner, 'CLIENT_REGISTERED', 'Elena Morales registered through an invitation', '/onboarding', 6, true)
  note(clientUser, 'SIGNATURE_REQUESTED', `Form 8879 for ${prev} is ready to sign`, '/portal/signatures', 1)
  note(clientUser, 'DOCUMENT_REQUESTED', 'New document request: Rental property documents', '/portal/requests', 10, true)

  // Audit and sign-in history (R14.4, R14.6).
  const ev = (u: UserRec, action: string, entity: string, daysAgo: number, extra: { clientId?: string; documentId?: string; detail?: string } = {}) =>
    d.audit.push({ id: `ae-seed-${d.audit.length}`, firmId: u.firmId ?? P, at: ago(daysAgo, 9 + (d.audit.length % 8)), actorId: u.id, actorName: u.name, action, entity, entityId: null, clientId: extra.clientId ?? null, documentId: extra.documentId ?? null, detail: extra.detail ?? '', ip: '10.0.0.12' })
  const w2 = d.documents.find((x) => x.name.startsWith('W-2'))!
  ev(owner, 'LOGIN', 'session', 0.2)
  ev(cw, 'DOCUMENT_VIEW', w2.name, 1, { clientId: 'c-jamie', documentId: w2.id })
  ev(cw, 'DOCUMENT_DOWNLOAD', w2.name, 1, { clientId: 'c-jamie', documentId: w2.id })
  ev(clientUser, 'DOCUMENT_UPLOAD', w2.name, 60, { clientId: 'c-jamie', documentId: w2.id })
  ev(assoc, 'DOCUMENT_DELETE', binned.name, 2, { clientId: 'c-jamie', documentId: binned.id })
  ev(cw, 'TIN_REVEAL', 'Jamie Carter', 7, { clientId: 'c-jamie', detail: 'SSN revealed for 30 seconds' })
  ev(admin, 'CLIENT_CREATED', 'Elena Morales', 6, { clientId: 'c-elena' })
  ev(owner, 'ROLE_CHANGED', 'Associate', 30, { detail: 'Permissions updated' })
  ev(owner, 'USER_STATUS_CHANGED', former.email, 25, { detail: 'ACTIVE -> DEACTIVATED: left the firm' })
  ev(hOwner, 'LOGIN', 'session', 1)
  d.audit.sort((a, b) => b.at.localeCompare(a.at))
  const login = (u: UserRec | null, email: string, daysAgo: number, success: boolean, flagged = false, reason: string | null = null, ua = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) Chrome/131', ip = '10.0.0.12') =>
    d.logins.push({ id: `lg-${d.logins.length}`, firmId: u?.firmId ?? P, at: ago(daysAgo, 8 + (d.logins.length % 9)), userId: u?.id ?? null, email, ip, userAgent: ua, success, flagged, reason })
  login(owner, owner.email, 0.2, true)
  login(cw, cw.email, 1, true)
  login(intern, intern.email, 3, true, true, 'New device or location', 'Mozilla/5.0 (Windows NT 10.0) Firefox/133', '198.51.100.77')
  for (let i = 0; i < 5; i++) login(null, 'unknown@demo.local', 3, false, i === 4, i === 4 ? '5 failed sign-ins in 15 minutes' : 'Unknown email', 'curl/8.4', '198.51.100.9')
  login(clientUser, clientUser.email, 1, true)
  d.logins.sort((a, b) => b.at.localeCompare(a.at))

  d.supportGrants.push({ id: 'sgt-harbor', firmId: H, grantedBy: hOwner.id, grantedByName: hOwner.name, expiresAt: new Date(now() + 24 * 3_600_000).toISOString(), reason: 'Help setting up folder templates', createdAt: ago(0.1) })
}

setSeeder(seed)
