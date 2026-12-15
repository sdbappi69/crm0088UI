/**
 * The mock server's database: what the Spring Boot backend keeps in MongoDB, one array per collection, every
 * tenant-owned record carrying firmId. Loaded once per page from IndexedDB (in memory under unit tests) and written
 * back after every request that changes data, so a reload keeps the demo state.
 *
 * Clearing localStorage resets the demo: the generation key below lives there, and a missing or different key
 * means "start from the seed again" (the e2e helpers clear storage before each test).
 */
import type {
  AiSettings,
  AppNotification,
  AuditEvent,
  Client,
  ClientNote,
  ConflictCheckResult,
  CustomField,
  DocComment,
  Doc,
  DocTypeDef,
  DocumentRequest,
  Engagement,
  EngagementComment,
  ExportJob,
  FirmSettings,
  Folder,
  FolderTemplate,
  HistoryEntry,
  Industry,
  Invitation,
  LoginRecord,
  Message,
  MessageTemplate,
  NotificationPreferences,
  OnboardingRecord,
  Questionnaire,
  Relationship,
  RequestTemplate,
  Role,
  ServiceType,
  SignatureAuditEvent,
  SignatureRequest,
  SupportGrant,
  Task,
  Terminology,
  UserKind,
  UserPreferences,
  UserStatus,
  Conversation,
} from '../api/types'
import { idb } from './idb'
import { clearBlobMemory } from './files'
import { MOCK_SCHEMA_VERSION } from './version'
import { key } from '../config/storageKeys'

type Tenant<T> = T & { firmId: string }

export interface FirmRec extends Omit<FirmSettings, 'terminology'> {
  id: string
  /** Labels the firm changed; the rest come from the industry preset. */
  terminologyOverrides: Partial<Terminology>
  industry: Industry
  docTypes: DocTypeDef[]
  createdAt: string
}

export interface UserRec {
  id: string
  email: string
  name: string
  phone?: string
  status: UserStatus
  roleIds: string[]
  firmId: string | null
  kind: UserKind
  preferences: UserPreferences
  createdAt: string
  lastActiveAt: string | null
  /** PLATFORM users inside a firm through a support grant. */
  support?: { firmId: string; expiresAt: string } | null
}

/** Stored client: the DTO plus the TIN secret and its blind index, never serialized to the UI. */
export interface ClientRec extends Tenant<Client> {
  tinSecret?: string | null
  tinHash?: string | null
  conflict?: ConflictCheckResult | null
}

export interface RelationshipRec extends Tenant<Relationship> {
  clientId: string
}

/** A stored file version: the DTO fields plus where its bytes live. seed = generated on first read. */
export interface DocRec extends Tenant<Doc> {
  blobKeys: Record<number, string>
  seed?: Record<number, SeedFile>
  printCount?: number
}

export type SeedFile =
  | { kind: 'pdf'; title: string; lines: string[]; pages?: number }
  | { kind: 'png'; label: string; hue: number }
  | { kind: 'text'; text: string }
  | { kind: 'csv'; rows: string[][] }
  | { kind: 'xlsx'; sheets: { name: string; rows: (string | number)[][] }[] }
  | { kind: 'docx'; title: string; paragraphs: string[] }

export interface ReadRec {
  userId: string
  conversationId: string
  messageIds: string[]
}

export interface SignatureRec extends Tenant<SignatureRequest> {
  audit: SignatureAuditEvent[]
  /** Signature images per field id (PNG data URLs), for the stamped PDF. */
  images: Record<string, string>
}

export interface InvitationRec extends Tenant<Invitation> {
  tokenHash: string
  /** Kept only in mock mode so the demo can show the link again; the backend keeps only the hash. */
  token: string
  onboardingId: string | null
}

export interface OnboardingRec extends Tenant<OnboardingRecord> {
  answers: Record<string, unknown>
  submitted: boolean
  userId: string | null
  engagementId: string | null
  requestId: string | null
  signatureId: string | null
}

export interface Db {
  version: number
  gen: string
  firms: FirmRec[]
  users: UserRec[]
  roles: Tenant<Role>[]
  customFields: Tenant<CustomField>[]
  serviceTypes: Tenant<ServiceType>[]
  folderTemplates: Tenant<FolderTemplate>[]
  workflowTemplates: Tenant<import('../api/types').WorkflowTemplate>[]
  requestTemplates: Tenant<RequestTemplate>[]
  messageTemplates: Tenant<MessageTemplate>[]
  questionnaires: Tenant<Questionnaire>[]
  supportGrants: Tenant<SupportGrant>[]
  counters: Record<string, number>
  clients: ClientRec[]
  relationships: RelationshipRec[]
  clientNotes: Tenant<ClientNote & { clientId: string }>[]
  folders: Tenant<Folder>[]
  documents: DocRec[]
  docComments: Tenant<DocComment>[]
  engagements: Tenant<Engagement>[]
  tasks: Tenant<Task>[]
  history: Tenant<HistoryEntry & { id: string; engagementId: string | null; taskId: string | null }>[]
  engagementComments: Tenant<EngagementComment & { engagementId: string }>[]
  requests: Tenant<DocumentRequest>[]
  conversations: Tenant<Omit<Conversation, 'unreadCount' | 'clientName'>>[]
  messages: Tenant<Omit<Message, 'readByMe'>>[]
  reads: ReadRec[]
  signatures: SignatureRec[]
  invitations: InvitationRec[]
  onboardings: OnboardingRec[]
  notifications: (AppNotification & { userId: string; firmId: string | null })[]
  notificationPrefs: Record<string, NotificationPreferences>
  /** Emails the mock "sent" (the outbox). Bodies follow R13.5: event type, firm name and a link only. */
  outbox: { id: string; to: string; subject: string; body: string; createdAt: string; firmId: string | null }[]
  audit: Tenant<AuditEvent>[]
  logins: (LoginRecord & { firmId: string | null })[]
  exports: Tenant<ExportJob>[]
  ai: Record<string, AiSettings>
}

const GEN_KEY = key('mock.gen')

let current: Db | null = null
let loading: Promise<Db> | null = null
let seeder: ((d: Db) => void | Promise<void>) | null = null

/** Registered by seed.ts (keeps this file free of seed imports). The seeder fills an empty database in place. */
export function setSeeder(fn: (d: Db) => void | Promise<void>) {
  seeder = fn
}

export function emptyDb(): Db {
  return {
    version: MOCK_SCHEMA_VERSION,
    gen: '',
    firms: [],
    users: [],
    roles: [],
    customFields: [],
    serviceTypes: [],
    folderTemplates: [],
    workflowTemplates: [],
    requestTemplates: [],
    messageTemplates: [],
    questionnaires: [],
    supportGrants: [],
    counters: {},
    clients: [],
    relationships: [],
    clientNotes: [],
    folders: [],
    documents: [],
    docComments: [],
    engagements: [],
    tasks: [],
    history: [],
    engagementComments: [],
    requests: [],
    conversations: [],
    messages: [],
    reads: [],
    signatures: [],
    invitations: [],
    onboardings: [],
    notifications: [],
    notificationPrefs: {},
    outbox: [],
    audit: [],
    logins: [],
    exports: [],
    ai: {},
  }
}

function readGen(): string | null {
  try {
    return localStorage.getItem(GEN_KEY)
  } catch {
    return null
  }
}

async function fresh(): Promise<Db> {
  if (!seeder) throw new Error('Mock seed not registered')
  const gen = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  const db = emptyDb()
  current = db
  await seeder(db)
  db.gen = gen
  db.version = MOCK_SCHEMA_VERSION
  try {
    localStorage.setItem(GEN_KEY, gen)
  } catch {
    /* ignore */
  }
  return db
}

/** The database for this request. Re-seeds when localStorage was cleared since the last load. */
export async function ready(): Promise<Db> {
  const gen = readGen()
  if (current && gen && current.gen === gen) return current
  if (current && !gen) {
    // Storage was cleared (a new demo session): start over.
    current = await fresh()
    clearBlobMemory()
    await idb.clear('blobs')
    await idb.put('kv', 'db', current)
    return current
  }
  loading ??= (async () => {
    const stored = gen ? await idb.get<Db>('kv', 'db') : undefined
    if (stored && stored.gen === gen && stored.version === MOCK_SCHEMA_VERSION) return stored
    const db = await fresh()
    clearBlobMemory()
    await idb.clear('blobs')
    await idb.put('kv', 'db', db)
    return db
  })()
  try {
    current = await loading
  } finally {
    loading = null
  }
  return current
}

/** The loaded database (call ready() first; the router does). */
export function db(): Db {
  if (!current) throw new Error('Mock database not loaded')
  return current
}

/** Write the database back (after a request that changed data). */
export async function persist() {
  if (current) await idb.put('kv', 'db', current)
}

/** Unit tests: drop everything and start from the seed. */
export function resetDb() {
  clearBlobMemory()
  current = null
  loading = null
  try {
    localStorage.removeItem(GEN_KEY)
  } catch {
    /* ignore */
  }
}

let seq = 0
/** A new id: prefix plus a time-ordered suffix, unique within this page. */
export function newId(prefix: string): string {
  seq = (seq + 1) % 1_000_000
  return `${prefix}-${Date.now().toString(36)}${seq.toString(36).padStart(3, '0')}${Math.random().toString(36).slice(2, 5)}`
}

/** Atomic counter per firm (D10): C-000123 and E-2026-00042. */
export function nextCounter(key: string): number {
  const d = db()
  d.counters[key] = (d.counters[key] ?? 0) + 1
  return d.counters[key]
}

export const nowIso = () => new Date().toISOString()
