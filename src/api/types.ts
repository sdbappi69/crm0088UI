/**
 * API contract (DTOs). These mirror the Spring Boot request and response bodies (../crm0088API) exactly, as agreed
 * in the shared Phase 1 contract. Keep field names identical on the backend so switching from mocks to the real API
 * needs no UI changes. Ids are strings; instants are ISO-8601 (2026-12-13T07:00:00Z), dates are 2026-04-15.
 */

export type ISODate = string // yyyy-MM-dd
export type ISODateTime = string

export type ThemeMode = 'light' | 'dark' | 'system'

/** Same names as the backend enum com.crm0088.security.Permission. */
export type Permission =
  | 'CLIENTS_VIEW'
  | 'CLIENTS_VIEW_ALL'
  | 'CLIENTS_EDIT'
  | 'CLIENTS_DELETE'
  | 'CLIENTS_REVEAL_TIN'
  | 'DOCS_VIEW'
  | 'DOCS_VIEW_INTERNAL'
  | 'DOCS_UPLOAD'
  | 'DOCS_EDIT'
  | 'DOCS_DOWNLOAD'
  | 'DOCS_PRINT'
  | 'DOCS_DELETE'
  | 'FOLDERS_MANAGE'
  | 'ENGAGEMENTS_VIEW'
  | 'ENGAGEMENTS_EDIT'
  | 'TASKS_VIEW'
  | 'TASKS_EDIT'
  | 'TASKS_ASSIGN'
  | 'TASKS_REVIEW'
  | 'WORKFLOW_OVERRIDE'
  | 'WORKFLOW_TEMPLATES_MANAGE'
  | 'MESSAGES_CLIENT'
  | 'MESSAGES_INTERNAL'
  | 'MESSAGES_ADMIN_ACCESS'
  | 'MESSAGE_TEMPLATES_MANAGE'
  | 'REQUESTS_MANAGE'
  | 'SIGNATURES_MANAGE'
  | 'ONBOARDING_MANAGE'
  | 'DASHBOARD_ADMIN'
  | 'USERS_MANAGE'
  | 'ROLES_MANAGE'
  | 'SETTINGS_MANAGE'
  | 'AUDIT_VIEW'
  | 'DATA_EXPORT'
  | 'SUPPORT_ACCESS_MANAGE'
  | 'PORTAL_ACCESS'
  // Generic seed permissions that still apply (the AI module stays off in Phase 1 but keeps compiling).
  | 'AI_USE'
  | 'AI_SETTINGS_MANAGE'

/** Paged list: `?page=&size=&sort=field,asc|desc`. page is zero-based like Spring's Pageable. */
export interface Page<T> {
  items: T[]
  page: number
  size: number
  total: number
}

export interface PageQuery {
  page?: number
  size?: number
  sort?: string
}

/* ---------- Identity, users, roles, firm settings ---------- */

export type UserKind = 'STAFF' | 'CLIENT' | 'PLATFORM'
export type UserStatus = 'ACTIVE' | 'DEACTIVATED' | 'SUSPENDED' | 'INVITED'
export type Industry = 'ACCOUNTING' | 'LAW' | 'GENERIC'

export interface Terminology {
  client: string
  clients: string
  engagement: string
  engagements: string
  caseworker: string
  year: string
}
export type TermKey = keyof Terminology

export interface Branding {
  logoUrl: string | null
  brandColor: string | null
}

export interface MeFirm {
  id: string
  name: string
  industry: Industry
  terminology: Terminology
  branding: Branding
  idleTimeoutMinutes: number
}

/** GET /api/clients/{id}/portal-users */
export interface PortalUser {
  id: string
  email: string
  name: string
  status: UserStatus
}

export interface PortalProfile {
  clientId: string
  displayName: string
  type: ClientType
}

/** GET /api/me */
export interface Me {
  user: { id: string; email: string; name: string; status: UserStatus; roleIds: string[] }
  /** null for a PLATFORM user outside a support session, or a staff user not linked to a firm. */
  firm: MeFirm | null
  permissions: Permission[]
  kind: UserKind
  /** Only for CLIENT users. */
  portalProfiles: PortalProfile[]
  /** PLATFORM users inside a firm through a support grant (frontend addition, see report). */
  supportSession?: { firmId: string; firmName: string; expiresAt: ISODateTime } | null
}

export interface UserPreferences {
  themeMode: ThemeMode
  compact: boolean
  sidebarCollapsed: boolean
  dateFormat: 'MM/DD/YYYY' | 'YYYY-MM-DD' | 'MMM D, YYYY'
}

export interface Role {
  id: string
  key: string
  name: string
  system: boolean
  permissions: Permission[]
}
export type RoleInput = Pick<Role, 'name' | 'permissions'> & { key?: string }

export interface AppUser {
  id: string
  email: string
  name: string
  status: UserStatus
  roleIds: string[]
  kind: UserKind
  lastActiveAt: ISODateTime | null
  createdAt: ISODateTime
}

export interface UserQuery extends PageQuery {
  status?: UserStatus
  roleId?: string
  q?: string
}

export interface FirmSettings {
  name: string
  industry: Industry
  terminology: Terminology
  branding: Branding
  idleTimeoutMinutes: number
  retention: { years: number; recycleBinDays: number }
  conflictCheckEnabled: boolean
  upload: { maxFileMb: number; maxFiles: number }
}

export type CustomFieldType = 'TEXT' | 'NUMBER' | 'DATE' | 'SELECT' | 'BOOLEAN'
export interface CustomField {
  id: string
  key: string
  label: string
  type: CustomFieldType
  options: string[]
  appliesTo: 'INDIVIDUAL' | 'BUSINESS' | 'ALL'
  required: boolean
}

export interface ServiceType {
  id: string
  key: string
  name: string
  workflowTemplateId: string | null
  folderTemplateId: string | null
}

export interface SupportGrant {
  id: string
  grantedBy: string
  grantedByName?: string
  expiresAt: ISODateTime
  reason: string
  createdAt?: ISODateTime
}

/* ---------- Clients ---------- */

export type ClientType = 'INDIVIDUAL' | 'BUSINESS'
export type ClientStatus = 'PROSPECTIVE' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED'
export type EntityType = 'SOLE_PROP' | 'SINGLE_MEMBER_LLC' | 'LLC' | 'S_CORP' | 'C_CORP' | 'PARTNERSHIP' | 'TRUST' | 'ESTATE' | 'NONPROFIT' | 'OTHER'

export interface ContactValue {
  label: string
  value: string
  primary: boolean
}
export interface Address {
  label: string
  line1: string
  line2?: string | null
  city: string
  state: string
  zip: string
  country: string
}

export interface Client {
  id: string
  clientNumber: string
  type: ClientType
  displayName: string
  status: ClientStatus
  individual: { firstName: string; middleName?: string | null; lastName: string; dateOfBirth?: ISODate | null; ssnLast4?: string | null } | null
  business: { legalName: string; dba?: string | null; entityType: EntityType; einLast4?: string | null; stateOfFormation?: string | null } | null
  emails: ContactValue[]
  phones: ContactValue[]
  addresses: Address[]
  assignedUserIds: string[]
  tags: string[]
  serviceTypeKeys: string[]
  customFields: Record<string, string | number | boolean | null>
  caseNumber: string | null
  portalUserIds: string[]
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

/** POST/PUT body. ssn and ein are write-only and never come back. */
export type ClientInput = Partial<Omit<Client, 'id' | 'clientNumber' | 'displayName' | 'createdAt' | 'updatedAt' | 'portalUserIds'>> & {
  type: ClientType
  ssn?: string
  ein?: string
}

export interface ClientQuery extends PageQuery {
  q?: string
  status?: ClientStatus
  type?: ClientType
  tag?: string
  assignedUserId?: string
  entityType?: EntityType
  serviceType?: string
  year?: number
}

export type RelationshipType = 'SPOUSE' | 'DEPENDENT' | 'OWNER' | 'OFFICER' | 'PARTNER' | 'PARENT_COMPANY' | 'SUBSIDIARY' | 'OTHER'
export interface Relationship {
  id: string
  relatedClientId: string | null
  relatedName: string | null
  type: RelationshipType
  ownershipPct: number | null
  notes: string | null
}

export interface ClientNote {
  id: string
  body: string
  pinned: boolean
  authorId: string
  authorName?: string
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

export interface TimelineEntry {
  at: ISODateTime
  type: 'AUDIT' | 'NOTE' | 'DOCUMENT' | 'MESSAGE' | 'ENGAGEMENT' | 'PROFILE' | (string & {})
  actorName: string
  summary: string
  link: string | null
}

export interface ConflictMatch {
  clientId: string
  displayName: string
  reason: string
}
export interface ConflictCheckResult {
  status: 'NOT_REQUIRED' | 'PENDING' | 'CLEARED' | 'CONFLICT'
  matches: ConflictMatch[]
  decidedBy?: string | null
  decidedAt?: ISODateTime | null
  note?: string | null
}

/* ---------- Folders and documents ---------- */

export type Visibility = 'INTERNAL' | 'CLIENT'
export type FolderKind = 'PERMANENT' | 'YEAR' | 'CUSTOM' | 'ENGAGEMENT' | 'SIGNED'
export type ScanStatus = 'PENDING' | 'CLEAN' | 'INFECTED' | 'ERROR'

export interface Folder {
  id: string
  clientId: string
  parentId: string | null
  name: string
  kind: FolderKind
  year: number | null
  engagementId: string | null
  visibility: Visibility
  allowedRoleIds: string[]
  path: string
}

export interface DocumentVersion {
  version: number
  sizeBytes: number
  sha256: string
  uploadedBy: string
  uploadedByName: string
  uploadedAt: ISODateTime
  scanStatus: ScanStatus
}

export interface Doc {
  id: string
  clientId: string
  folderId: string
  engagementId: string | null
  requestItemId: string | null
  name: string
  contentType: string
  sizeBytes: number
  docType: string | null
  tags: string[]
  visibility: Visibility
  currentVersion: number
  versions: DocumentVersion[]
  duplicateOfId: string | null
  releasedToClient: boolean
  deletedAt: ISODateTime | null
  deletedBy: string | null
  commentsCount: number
}

export interface DocumentQuery extends PageQuery {
  clientId?: string
  folderId?: string
  engagementId?: string
  docType?: string
  year?: number
  q?: string
  uploadedFrom?: ISODate
  uploadedTo?: ISODate
  deleted?: boolean
}

export interface UploadResult {
  items: Doc[]
  duplicates: { name: string; existingDocumentId: string }[]
}

export interface DocComment {
  id: string
  documentId: string
  body: string
  authorId: string
  authorName: string
  createdAt: ISODateTime
}

export interface StorageUsage {
  totalBytes: number
  documentCount: number
  byClient: { clientId: string; displayName: string; bytes: number }[]
}

export interface RetentionDue {
  clientId: string
  displayName: string
  clientNumber: string
  status: ClientStatus
  reason: string
  dueSince: ISODate
  documentCount: number
}

export interface FolderTemplateNode {
  name: string
  visibility: Visibility
  children: FolderTemplateNode[]
}
export interface FolderTemplate {
  id: string
  name: string
  serviceTypeKey: string | null
  isDefault: boolean
  tree: FolderTemplateNode[]
}

export interface DocTypeDef {
  key: string
  label: string
}

/* ---------- Engagements, tasks and workflow ---------- */

export type TaskStatus =
  | 'NOT_STARTED'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'WAITING_FOR_CLIENT'
  | 'ON_HOLD'
  | 'READY_FOR_REVIEW'
  | 'RETURNED_FOR_CORRECTION'
  | 'APPROVED'
  | 'READY_FOR_FINALIZATION'
  | 'COMPLETED'
  | 'ARCHIVED'
export type Priority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'
export type ClientStage = 'RECEIVED' | 'IN_PROGRESS' | 'WAITING_ON_YOU' | 'REVIEW' | 'READY_TO_SIGN' | 'COMPLETED'

export interface Engagement {
  id: string
  engagementNumber: string
  clientId: string
  clientName: string
  serviceTypeKey: string
  year: number
  caseNumber: string | null
  title: string
  status: TaskStatus
  stageKey: string
  stageName: string
  clientStage: ClientStage
  workflowTemplateId: string | null
  ownerUserId: string | null
  assigneeUserId: string | null
  assigneeRoleId: string | null
  priority: Priority
  dueDate: ISODate | null
  startedAt: ISODateTime | null
  completedAt: ISODateTime | null
  instructions: string | null
}

export interface EngagementQuery extends PageQuery {
  clientId?: string
  status?: TaskStatus
  stageKey?: string
  serviceType?: string
  year?: number
  assigneeUserId?: string
  q?: string
}

export interface ChecklistItem {
  id: string
  text: string
  required: boolean
  done: boolean
  doneBy: string | null
  doneAt: ISODateTime | null
}

export interface Task {
  id: string
  engagementId: string | null
  clientId: string | null
  parentTaskId: string | null
  title: string
  description: string | null
  status: TaskStatus
  priority: Priority
  dueDate: ISODate | null
  assigneeUserId: string | null
  assigneeRoleId: string | null
  stageKey: string | null
  checklist: ChecklistItem[]
  attachmentDocumentIds: string[]
  requiresReview: boolean
  reviewerUserId: string | null
  createdBy: string
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

export interface TaskQuery extends PageQuery {
  mine?: boolean
  status?: TaskStatus
  assigneeUserId?: string
  engagementId?: string
  clientId?: string
  dueBefore?: ISODate
  overdue?: boolean
}

export type HistoryAction =
  | 'CREATED'
  | 'ASSIGNED'
  | 'TRANSFERRED'
  | 'FORWARDED'
  | 'RETURNED'
  | 'REVIEW_REQUESTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'HOLD'
  | 'RESUMED'
  | 'OVERRIDE'
  | 'STATUS_CHANGED'

export interface HistoryEntry {
  at: ISODateTime
  actorId: string
  actorName: string
  action: HistoryAction
  fromUserId: string | null
  toUserId: string | null
  toRoleId: string | null
  fromStatus: TaskStatus | null
  toStatus: TaskStatus | null
  fromStage: string | null
  toStage: string | null
  reason: string | null
}

export type EngagementAction =
  | 'forward'
  | 'return'
  | 'request-documents'
  | 'submit-review'
  | 'approve'
  | 'reject'
  | 'hold'
  | 'resume'
  | 'reassign'
  | 'override'
  | 'complete'
  | 'archive'

export interface EngagementActionBody {
  reason?: string
  toUserId?: string
  toRoleId?: string
  toStageKey?: string
  toStatus?: TaskStatus
  requestTemplateId?: string
  items?: RequestItemInput[]
  dueDate?: ISODate
}

export interface WorkflowStage {
  key: string
  name: string
  defaultRoleKey: string | null
  requiresApproval: boolean
  clientStage: ClientStage
  checklist: { text: string; required: boolean }[]
}
export interface WorkflowTemplate {
  id: string
  name: string
  serviceTypeKey: string | null
  stages: WorkflowStage[]
}

export interface EngagementComment {
  id: string
  body: string
  authorId: string
  authorName: string
  createdAt: ISODateTime
}

/* ---------- Document requests ---------- */

export type RequestStatus = 'OPEN' | 'PARTIAL' | 'COMPLETE' | 'CANCELLED'
export type RequestItemStatus = 'PENDING' | 'RECEIVED' | 'ACCEPTED' | 'REJECTED'

export interface RequestItem {
  id: string
  name: string
  description: string | null
  docType: string | null
  required: boolean
  status: RequestItemStatus
  rejectionReason: string | null
  documentIds: string[]
  receivedAt: ISODateTime | null
  reviewedBy: string | null
  reviewedAt: ISODateTime | null
}
export type RequestItemInput = Pick<RequestItem, 'name'> & Partial<Pick<RequestItem, 'description' | 'docType' | 'required'>>

export interface ReminderSettings {
  enabled: boolean
  everyDays: number
  afterDueEveryDays: number
  max: number
  sentCount: number
  lastSentAt: ISODateTime | null
}

export interface DocumentRequest {
  id: string
  clientId: string
  clientName?: string
  engagementId: string | null
  title: string
  instructions: string | null
  dueDate: ISODate | null
  status: RequestStatus
  items: RequestItem[]
  reminder: ReminderSettings
  createdBy: string
  createdAt: ISODateTime
}

export interface DocumentRequestInput {
  clientId: string
  engagementId?: string | null
  title: string
  instructions?: string | null
  dueDate?: ISODate | null
  items: RequestItemInput[]
  reminder?: Partial<Pick<ReminderSettings, 'enabled' | 'everyDays' | 'afterDueEveryDays' | 'max'>>
}

export interface RequestTemplate {
  id: string
  name: string
  serviceTypeKey: string | null
  items: { name: string; description: string | null; docType: string | null; required: boolean }[]
}

/* ---------- Messaging ---------- */

export interface Conversation {
  id: string
  kind: 'CLIENT' | 'INTERNAL'
  clientId: string | null
  clientName: string | null
  engagementId: string | null
  year: number | null
  subject: string
  assignedUserId: string | null
  participantUserIds: string[]
  lastMessageAt: ISODateTime | null
  lastMessagePreview: string | null
  unreadCount: number
}

export interface Message {
  id: string
  conversationId: string
  senderId: string
  senderName: string
  senderKind: 'STAFF' | 'CLIENT'
  body: string
  attachments: { documentId: string; name: string }[]
  createdAt: ISODateTime
  readByMe: boolean
}

export interface MessageTemplate {
  id: string
  name: string
  body: string
}

/* ---------- E-signatures ---------- */

export type SignatureStatus = 'DRAFT' | 'SENT' | 'PARTIALLY_SIGNED' | 'COMPLETED' | 'DECLINED' | 'EXPIRED' | 'CANCELLED'
export type SignerStatus = 'PENDING' | 'VIEWED' | 'SIGNED' | 'DECLINED'
export type FieldType = 'SIGNATURE' | 'INITIALS' | 'DATE' | 'TEXT'

export interface Signer {
  id: string
  name: string
  email: string
  clientUserId: string | null
  order: number
  status: SignerStatus
  consentAt: ISODateTime | null
  viewedAt: ISODateTime | null
  signedAt: ISODateTime | null
  declinedAt: ISODateTime | null
  declineReason: string | null
  ip: string | null
  userAgent: string | null
  authMethod: string | null
  identityVerification: string | null
}

/** Coordinates are fractions (0 to 1) of the page width and height, top-left origin. page is zero-based. */
export interface SignatureField {
  id: string
  signerId: string
  type: FieldType
  page: number
  x: number
  y: number
  width: number
  height: number
  required: boolean
  value: string | null
}

export interface SignatureRequest {
  id: string
  clientId: string
  clientName?: string
  engagementId: string | null
  title: string
  message: string | null
  sourceDocumentId: string
  sourceVersion: number
  sourceSha256: string | null
  status: SignatureStatus
  signers: Signer[]
  fields: SignatureField[]
  sequential: boolean
  expiresAt: ISODateTime | null
  remindersSent: number
  signedDocumentId: string | null
  certificateDocumentId: string | null
  createdBy: string
  createdAt: ISODateTime
}

export interface SignatureRequestInput {
  clientId: string
  engagementId?: string | null
  title: string
  message?: string | null
  sourceDocumentId: string
  signers: Pick<Signer, 'id' | 'name' | 'email' | 'clientUserId' | 'order'>[]
  fields: Omit<SignatureField, 'value'>[]
  sequential: boolean
  expiresAt?: ISODateTime | null
}

export interface SignatureAuditEvent {
  at: ISODateTime
  type: string
  actorName: string
  detail: string
  prevHash: string
  hash: string
}
export interface SignatureAuditTrail {
  valid: boolean
  events: SignatureAuditEvent[]
}

/* ---------- Onboarding ---------- */

export type QuestionType = 'TEXT' | 'TEXTAREA' | 'NUMBER' | 'DATE' | 'SELECT' | 'MULTISELECT' | 'BOOLEAN' | 'SSN' | 'EIN' | 'EMAIL' | 'PHONE' | 'ADDRESS'
export interface Question {
  key: string
  label: string
  type: QuestionType
  required: boolean
  options: string[]
  mapsTo: string | null
}
export interface Questionnaire {
  id: string
  name: string
  appliesTo: ClientType
  questions: Question[]
}

export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED'
export interface Invitation {
  id: string
  email: string
  name: string
  type: ClientType
  questionnaireId: string | null
  requestTemplateId: string | null
  engagementLetterDocumentId: string | null
  serviceTypeKey: string | null
  status: InvitationStatus
  expiresAt: ISODateTime
  createdAt: ISODateTime
  createdBy?: string
}
export interface InvitationInput {
  email: string
  name: string
  type: ClientType
  questionnaireId?: string | null
  requestTemplateId?: string | null
  engagementLetterDocumentId?: string | null
  serviceTypeKey?: string | null
  expiresInDays?: number
}

export type OnboardingStatus = 'INVITED' | 'REGISTERED' | 'INTAKE_SUBMITTED' | 'LETTER_SIGNED' | 'DOCS_REQUESTED' | 'COMPLETED' | 'CANCELLED'
export interface OnboardingRecord {
  id: string
  clientId: string | null
  clientName: string
  status: OnboardingStatus
  steps: { key: string; done: boolean; at: ISODateTime | null }[]
  conflictCheck: { status: ConflictCheckResult['status'] }
  invitationId?: string | null
  questionnaireId?: string | null
  createdAt?: ISODateTime
}

export interface PublicOnboarding {
  firmName: string
  branding: Branding
  questionnaire: Questionnaire | null
  email: string
  name: string
  type: ClientType
}

/* ---------- Portal (client-safe shapes) ---------- */

export interface PortalClientProfile {
  clientId: string
  clientNumber: string
  displayName: string
  type: ClientType
  emails: ContactValue[]
  phones: ContactValue[]
  addresses: Address[]
}

export interface PortalEngagement {
  id: string
  engagementNumber: string
  title: string
  year: number
  clientStage: ClientStage
  dueDate: ISODate | null
}

export interface PortalDocument {
  id: string
  folderId: string
  name: string
  contentType: string
  sizeBytes: number
  docType: string | null
  uploadedAt: ISODateTime
  uploadedByMe: boolean
  year: number | null
}

export interface PortalFolder {
  id: string
  parentId: string | null
  name: string
  kind: FolderKind
  year: number | null
  path: string
}

export interface PortalRequest {
  id: string
  title: string
  instructions: string | null
  dueDate: ISODate | null
  status: RequestStatus
  engagementId: string | null
  items: (Pick<RequestItem, 'id' | 'name' | 'description' | 'required' | 'status' | 'rejectionReason'> & { documentNames: string[] })[]
}

export interface PortalSignature {
  id: string
  title: string
  message: string | null
  status: SignatureStatus
  mySignerId: string | null
  myStatus: SignerStatus | null
  myTurn: boolean
  consentAt: ISODateTime | null
  expiresAt: ISODateTime | null
  fields: SignatureField[]
  signedDocumentId: string | null
  createdAt: ISODateTime
}

export interface PortalOnboarding {
  id: string
  status: OnboardingStatus
  steps: OnboardingRecord['steps']
  questionnaireId: string | null
  answers: Record<string, unknown>
  submitted: boolean
}

/* ---------- Notifications ---------- */

export type NotificationType =
  | 'CLIENT_REGISTERED'
  | 'DOCUMENT_UPLOADED'
  | 'CLIENT_MESSAGE'
  | 'TASK_ASSIGNED'
  | 'TASK_TRANSFERRED'
  | 'TASK_REASSIGNED'
  | 'DEADLINE_UPCOMING'
  | 'TASK_OVERDUE'
  | 'DOCUMENT_REQUESTED'
  | 'REQUESTED_DOCUMENT_RECEIVED'
  | 'REVIEW_REQUESTED'
  | 'SIGNATURE_REQUESTED'
  | 'SIGNATURE_COMPLETED'
  | 'ENGAGEMENT_COMPLETED'
  | 'SUSPICIOUS_LOGIN'

export interface AppNotification {
  id: string
  type: NotificationType
  title: string
  body: string
  link: string | null
  createdAt: ISODateTime
  readAt: ISODateTime | null
}

export type NotificationPreferences = Partial<Record<NotificationType, { inApp: boolean; email: boolean }>>

/* ---------- Dashboard ---------- */

export interface DashboardListRow {
  id: string
  title: string
  subtitle?: string | null
  at?: ISODateTime | null
  link: string
}

export interface AdminDashboard {
  counts: {
    activeClients: number
    openEngagements: number
    newDocuments7d: number
    outstandingRequests: number
    unreadClientMessages: number
    pendingSignatures: number
    awaitingReview: number
    overdueTasks: number
    upcomingDeadlines14d: number
    completedEngagements: number
  }
  workload: { userId: string; name: string; assigned: number; inProgress: number; awaitingReview: number; overdue: number; total: number }[]
  lists: {
    newDocuments: DashboardListRow[]
    outstandingRequests: DashboardListRow[]
    awaitingReview: DashboardListRow[]
    overdueTasks: DashboardListRow[]
    upcomingDeadlines: DashboardListRow[]
    completedEngagements: DashboardListRow[]
    recentActivity: DashboardListRow[]
  }
}

export interface AdminDashboardQuery {
  employeeId?: string
  clientId?: string
  serviceType?: string
  from?: ISODate
  to?: ISODate
  year?: number
  status?: TaskStatus
}

export interface MyDashboard {
  openTasks: DashboardListRow[]
  overdue: DashboardListRow[]
  reviews: DashboardListRow[]
  unreadMessages: number
  counts: { openTasks: number; overdue: number; reviews: number; unreadMessages: number }
}

/**
 * Dashboard insights (GET /dashboard/admin/insights and /dashboard/me/insights): aggregated series for the charts,
 * per the backend contract docs/api/dashboard-insights.md. Week arrays are oldest first, zero-filled, one entry per
 * week (Monday weeks in `zone`); `weekStarts` holds each week's Monday.
 */
export interface WeekSeries {
  zone: string
  asOf: ISODate
  weekStarts: ISODate[]
}
export interface DayCount {
  date: ISODate
  count: number
}
/** Tasks completed in the last `windowDays` that had a due date: on time when completed on or before it. */
export interface OnTime {
  onTime: number
  late: number
  windowDays: number
}
export interface AdminInsights extends WeekSeries {
  engagementsOpened: number[]
  engagementsCompleted: number[]
  tasksCompleted: number[]
  documentsBySource: { CLIENT: number[]; STAFF: number[]; SYSTEM: number[] }
  /** Open engagements per status, every open status in enum order (zeros included). */
  pipeline: { status: TaskStatus; count: number }[]
  /** Open engagements per service type, in catalog order; key null is "No service" (only when above zero). */
  serviceMix: { key: string | null; name: string; count: number }[]
  clients: { individual: number; business: number; prospective: number }
  /** Open tasks due on each of the next 14 days, starting today in `zone`. */
  deadlines: DayCount[]
  overdue: number
  onTime: OnTime
}
export interface MyInsights extends WeekSeries {
  completedByMe: number[]
  byStatus: { status: TaskStatus; count: number }[]
  deadlines: DayCount[]
  onTime: OnTime
}

/* ---------- Audit, security, export, platform ---------- */

export interface AuditEvent {
  id: string
  at: ISODateTime
  actorId: string | null
  actorName: string
  action: string
  entity: string
  entityId: string | null
  clientId: string | null
  documentId: string | null
  detail: string
  ip: string
}

export interface AuditQuery extends PageQuery {
  actorId?: string
  clientId?: string
  documentId?: string
  action?: string
  from?: ISODate
  to?: ISODate
}

export interface LoginRecord {
  id?: string
  at: ISODateTime
  userId: string | null
  email: string
  ip: string
  userAgent: string
  success: boolean
  flagged: boolean
  reason: string | null
}

export interface ExportJob {
  id: string
  status: 'QUEUED' | 'RUNNING' | 'READY' | 'EXPIRED' | 'FAILED'
  requestedByName: string
  sizeBytes: number
  recordCount: number
  fileCount: number
  error: string | null
  createdAt: ISODateTime
  completedAt: ISODateTime | null
  /** The download works until this time (24 hours after completion). */
  expiresAt: ISODateTime | null
}

export interface PlatformFirm {
  id: string
  name: string
  industry: Industry
  createdAt: ISODateTime
  userCount: number
  clientCount: number
  activeGrant: { expiresAt: ISODateTime; reason: string } | null
}

export interface SupportSession {
  firmId: string
  firmName: string
  expiresAt: ISODateTime
}

/* ---------- App (GET /app-info, public) ---------- */

export interface AppInfo {
  name: string
  brandColor: string
  logoUrl: string
  aiEnabled: boolean
  authMode: 'dev' | 'entra' | (string & {})
}

/* ---------- AI (GET /ai/status, /settings/ai). Kept compiling; off in Phase 1. ---------- */

export type AiServerMode = 'OPENAI_TENANT_KEY' | 'OLLAMA_SERVER' | (string & {})
export type AiKeySource = 'TENANT' | 'PLATFORM' | 'OLLAMA' | 'NONE'

/** One flag per backend AiFeature. */
export interface AiFeatures {
  assistant: boolean
}
export type AiFeatureKey = keyof AiFeatures

export interface AiStatus {
  /** false when the server runs with app.ai.enabled=false (Phase 1): every AI surface is hidden. */
  moduleEnabled: boolean
  active: boolean
  configured: boolean
  enabled: boolean
  mode: AiServerMode
  keySource: AiKeySource
  model: string | null
  features: AiFeatures
  canManage: boolean
}

export interface AiSettings {
  enabled: boolean
  model: string | null
  visionModel: string | null
  features: AiFeatures
  dailyRequestLimit: number
  hasKey: boolean
  apiKeyLast4: string | null
  keyUpdatedAt: ISODateTime | null
  keyUpdatedByName: string | null
  lastTestOk: boolean | null
  lastTestAt: ISODateTime | null
  mode: AiServerMode
  recommendedModels: string[]
}

export interface AiSettingsUpdate {
  enabled?: boolean
  model?: string | null
  visionModel?: string | null
  features?: AiFeatures
  dailyRequestLimit?: number
}

export interface AiTestResult {
  ok: boolean
  model: string
  latencyMs: number
  message: string
}

export interface AiModelOption {
  id: string
  recommended: boolean
}

/* ---------- AI assistant (/ai/assistant) ---------- */

export type AssistantParamType = 'YEAR' | 'QUARTER' | 'ENUM' | 'TEXT'
export type AssistantParams = Record<string, string | number>

export interface AssistantCatalogEntry {
  id: string
  title: string
  description: string
  examples: string[]
  permitted: boolean
  available: boolean
  deniedReason: string | null
  params: { name: string; type: AssistantParamType; required: boolean; values: string[] | null }[]
  followUps: string[]
  guide: string[] | null
  highlights: string[] | null
}

export interface AssistantChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface AssistantChatRequest {
  messages: AssistantChatMessage[]
  context: { route: string; intent: string | null; params: AssistantParams }
}

export interface AssistantAction {
  type: 'NAVIGATE' | 'HIGHLIGHT' | 'SET_THEME'
  intent?: string | null
  params?: AssistantParams | null
  targets?: string[] | null
  mode?: 'LIGHT' | 'DARK' | 'SYSTEM' | null
}

export interface AssistantSuggestion {
  label: string
  kind: 'INTENT' | 'MESSAGE'
  intent?: string | null
  params?: AssistantParams | null
}

export interface AssistantChatResponse {
  reply: string
  actions: AssistantAction[]
  steps: string[]
  suggestions: AssistantSuggestion[]
  denied: { intent: string; title: string; reason: string } | null
}
