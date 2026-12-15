CRM0088 PHASE 1 FRONTEND REPORT
Date: 2026-12-13   Commit: 4c476fa   Run: continue from milestone 3
Overall: done   Milestones done: 1, 2, 3, 4, 5   Resume from: none

REQUIREMENTS
R1.1 DONE - roles in src/mocks/permissions.ts (DEFAULT_MATRIX), CASEWORKER label from terminology; Settings > Roles; e2e permissions.spec (menu and tabs per role)
R1.2 DONE - Settings > Roles: create, edit, delete custom roles from the permission matrix, system roles locked; e2e foundation "roles matrix saves a change"
R1.3 N/A other side - backend scoping; the UI shows only what the API returns and the mock mirrors it (accessibleClientIds in src/mocks/server.ts)
R1.4 DONE - DOCS_VIEW, DOCS_UPLOAD, DOCS_EDIT, DOCS_DOWNLOAD, DOCS_DELETE, DOCS_PRINT, DOCS_VIEW_INTERNAL gate each viewer and browser action; e2e "print needs the print permission"
R1.5 DONE - /employees: status ACTIVE, DEACTIVATED, SUSPENDED, INVITED, several roles per person; e2e foundation "invites an employee with two roles, then suspends them"
R1.6 DONE - /employees/:id activity tab from GET /api/users/{id}/activity
R2.1 DONE - /clients create form (individual or business, contacts, entity type), number C-000123; e2e "an individual client is created"
R2.2 DONE - assigned employees and status in the client form and profile header
R2.3 DONE - /clients/:id tabs: overview, engagements, notes, documents, messages, timeline
R2.4 DONE - relationships panel with ownership percent; portal profile switcher for several linked profiles
R2.5 DONE - custom fields in Settings and the client form; list search and filters, last 4 and exact TIN search; e2e "the global search finds a client by the last four digits only"
R2.6 DONE - TinField shows last 4 only; reveal via POST /api/clients/{id}/reveal-tin with a 30 second auto-hide (useTinReveal), audited; unit tin.test.tsx
R3.1 DONE - UploadDialog: drag and drop, multi-file, firm limits from settings; e2e "two files upload into a year folder"
R3.2 DONE - rename, move, type and tags, VersionsDrawer, duplicate warning with a link to the existing file; e2e "the same content uploaded again is flagged as a copy"
R3.3 DONE - recycle bin view and restore, uploader and upload time in the details panel
R3.4 DONE - visibility per document and folder; e2e "a client never gets an internal document, even by id"
R3.5 DONE - single and bulk ZIP download, storage usage in Documents and the client profile
R3.6 DONE - Settings > Data "Due for disposal" list with a confirm that needs the firm name typed exactly, audited; e2e hardening "disposal of records past retention"
R4.1 N/A other side - folders are created by the backend; the UI shows them (e2e checks the default folders after creating a client)
R4.2 DONE - folder tree with year folders and subfolders (DocumentsBrowser)
R4.3 DONE - Permanent folder shown at the top of the tree
R4.4 DONE - Settings > Folder templates per service type; "Create next year from prior year" action
R4.5 DONE - folder permission editor (allowed roles); hidden folders never reach the tree
R4.6 DONE - ENGAGEMENT folders named by engagement or case number for LAW and GENERIC firms (mock createEngagement); terminology changes labels
R5.1 DONE - DocumentViewer previews PDF, JPEG, PNG, text, CSV, .docx, .xlsx in the browser; e2e "Word and Excel files preview"
R5.2 DONE - zoom, page navigation, full screen, rotate in PdfDocView and ImageView
R5.3 DONE - FindBar in PDF, text, CSV, docx and xlsx; unit find.test.ts
R5.4 DONE - internal comments in the viewer side panel, staff only
R5.5 DONE - download and print gated by permission, print audited through POST print-audit before printing; details panel with versions and history
R6.1 DONE - /portal mobile-first: documents by year, upload; e2e portal.spec at 375 px
R6.2 DONE - profile switcher in the portal header
R6.3 DONE - portal home shows client-facing stage and outstanding requests
R6.4 DONE - portal messages and signing (ESIGN consent, draw or type); e2e "signature: staff sends a Form 8879, the client consents and signs"
R6.5 DONE - /portal/profile edits contacts; changes appear in the staff timeline
R6.6 DONE - portal notifications bell and released documents
R6.7 DONE - portal screens use /api/portal/* only; e2e checks an internal document by id returns 404 and the staff URL redirects to the portal
R7.1 DONE - /messages threads with attachments, read state and search
R7.2 DONE - reassign a conversation; new message notifications
R7.3 DONE - MESSAGES_ADMIN_ACCESS sees all client conversations
R7.4 DONE - internal threads with a banner "Internal, never visible to the client"; e2e "internal threads never reach the portal"
R7.5 DONE - filters by client, year and engagement in the URL
R7.6 DONE - Settings > Message templates with placeholders; Insert template in the composer
R8.1 DONE - /engagements create form, detail with stage tasks and checklists; /tasks subtasks, due dates and priorities
R8.2 DONE - assign to a person or role, transfer (My Tasks), Return and Reject need a reason; e2e engagement.spec
R8.3 DONE - Request documents action creates a request and sets WAITING_FOR_CLIENT; linked documents and requests panel; instructions on the engagement
R8.4 DONE - Submit for review, Approve, Reject; Forward hidden until required checklist items are done; e2e checks Forward is absent before ticking
R8.5 DONE - history timeline on the engagement; notifications to the next assignee (mock)
R8.6 DONE - Override and Reassign with a required reason, override audited WORKFLOW_OVERRIDE; Settings > Workflow templates
R8.7 DONE - statuses and transitions in src/features/engagements/workflow.ts; buttons shown only when allowed; 409 shown as "From here it can move to ..."; unit workflow.test.ts and work.test.ts (buttons per status)
R8.8 DONE - default 8-stage Tax preparation template (seed); missing documents route to the office admin, rejected review returns to the preparer; e2e "engagement moves through all 8 stages with one return for correction and one document request loop"
R9.1 DONE - /dashboard tiles: active clients, open engagements, new documents (7 days)
R9.2 DONE - tiles for outstanding requests, unread client messages, pending signatures
R9.3 DONE - workload table per employee (assigned, in progress, awaiting review, overdue, total)
R9.4 DONE - awaiting review, overdue tasks, deadlines in 14 days (tiles and lists)
R9.5 DONE - completed engagements and recent activity lists
R9.6 DONE - filter bar: employee, client, service type, date range, tax year, status; staff without DASHBOARD_ADMIN see My work; e2e "My Tasks groups work ... dashboard shows firm tiles"
R10.1 DONE - /signatures/new wizard with FieldPlacer (signature, initials, date, text per signer); unit placement.test.ts
R10.2 DONE - several signers with optional order; sent through the portal
R10.3 DONE - status tags for every state, manual remind; automatic reminders are backend jobs
R10.4 N/A other side - recorded by the backend; the UI shows consent, viewed, signed, IP, user agent and auth method in the signer panel
R10.5 N/A other side - hash chain built by the backend; the UI shows "Audit trail verified" (testid trail-valid)
R10.6 N/A other side - stamping and certificate by the backend (the mock does it with pdf-lib)
R10.7 DONE - download signed PDF and certificate from the signature detail; e2e checks the certificate download
R10.8 DONE - Form 8879 note in the wizard with an identity acknowledgement checkbox that must be ticked
R11.1 DONE - /onboarding invite dialog, link shown once, revoke and resend
R11.2 DONE - /onboard/:token registration (dev auth) then the portal; e2e onboarding
R11.3 DONE - questionnaires in Settings; portal questionnaire with mapped fields
R11.4 DONE - the engagement letter is signed through the signature flow; a completed signature ticks the onboarding "Engagement letter" step (letterSigned in src/mocks/handlers/onboarding.ts)
R11.5 DONE - initial request from the template on submit
R11.6 N/A other side - created by the backend on submit (mirrored in the mock)
R11.7 DONE - onboarding "In progress" tab with steps per client
R11.8 DONE - conflict check panel on the client profile with match list and a decision
R12.1 DONE - /requests with templates, due dates and instructions; requests linked on the engagement
R12.2 DONE - per item upload in the portal, statuses with reject reason; e2e "document request loop"
R12.3 DONE - reject asks for a replacement; reminder settings default every 7 days, then every 3 after due, at most 6
R12.4 N/A other side - backend notifies staff (the mock does too)
R12.5 DONE - outstanding requests tile and list on the dashboard; request detail links to the engagement
R13.1 DONE - notification bell and /notifications (in-app); email is sent by the backend
R13.2 N/A other side - events produced by the backend
R13.3 DONE - preferences table per event type with in-app and email switches
R13.4 DONE - unread badge, mark read, mark all read
R13.5 N/A other side - email bodies built by the backend; the mock outbox holds only event, firm name and link
R14.1 N/A other side - HTTPS at deploy and encryption at rest are backend and hosting
R14.2 DEFERRED - MFA and password management wait for the real identity provider at go-live (D1)
R14.3 DONE - route and tab guards (routePermissions.ts), nav and button gating; e2e permissions.spec per role, cross-firm checks in foundation, clients-documents and engagement specs
R14.4 DONE - idle timeout from firm settings with a warning one minute before; e2e "idle timeout warns a minute early and signs out"; unit idleTimer.test.ts; Settings > Sign-ins list
R14.5 N/A other side - scanning on the backend; the UI blocks preview and download until CLEAN and shows quarantined files
R14.6 DONE - Settings > Audit log filters: person, action, client, document, date range; e2e hardening "the audit log filters by client"
R14.7 N/A other side - backup and restore scripts are backend
R14.8 DONE - retention settings in Firm settings and the disposal flow (see R3.6)
R14.9 DONE - no public links; clients get files only in the portal; support access grants in Settings and the platform enter and exit flow; e2e foundation "platform administrator ... enters one with a grant"
R14.10 DONE - npm run audit:prod (npm audit --omit=dev): 0 vulnerabilities; full npm audit: 0
R14.11 DONE - Settings > Data: start export, progress, download while valid (24 hours), audited EXPORT_STARTED, EXPORT_READY, EXPORT_DOWNLOADED; e2e hardening "the owner exports all firm data"
X1 DONE - staff and portal navigation as specified (src/layouts/nav.tsx); unit nav.test.ts
X2 DONE - terminology labels by industry and firm branding (name, logo, color); e2e "changing the industry changes the words in the menu"
X3 DONE - responsive layout; portal bottom menu at 375 px; e2e portal.spec on a 375 px viewport
X4 N/A other side - OpenAPI is served by the backend; the UI uses only documented /api routes (src/api/liveRoutes.ts)

CONTRACT
- Endpoints implemented: 191 of 191 contract routes this side calls are wired to the backend in live mode (src/api/liveRoutes.ts) and answered by the mock in mock mode (every one has a mock handler)
- Differences from the shared contract:
  - ExportJob matches the backend ExportDto (id, status, requestedByName, sizeBytes, recordCount, fileCount, error, createdAt, completedAt, expiresAt) instead of the shorter shape in the prompt.
  - Upload multipart field name is "files" (as the backend).
  - Task list rows may carry engagementNumber, clientName and subtaskCount; the UI works without them.
  - Mock-only routes the UI uses that the backend does not have: GET /api/conversations/{id}, PUT /api/me/profile, POST /api/platform/exit (and supportSession in /me).
  - Audit action names for export follow the backend (EXPORT_STARTED, EXPORT_READY, EXPORT_DOWNLOADED).

TESTS
- npm run lint (oxlint): pass, 0 errors, 4 warnings in seed files
- npm run typecheck (tsc -b): pass
- npm test (Vitest): pass, 14 files, 75 tests
- npm run build: pass
- npm run check:assistant: Contract OK
- npx playwright test (desktop, mobile 390 and 375 px, flags-off; production preview builds): pass, 52 passed and 2 skipped per run, 3 runs in a row, about 2.5 minutes each
- Isolation and permission tests: e2e permissions.spec (menus and settings tabs for each of 6 staff roles), foundation "firms are isolated", clients-documents "a client never gets an internal document, even by id", engagement "another firm cannot read or change an engagement or task by id" (5 calls, all 403 or 404), portal redirects for staff URLs; unit permissions.test.ts (matrix against the backend), nav.test.ts, work.test.ts (buttons per role and status)

SECURITY CHECKS
- TIN never in responses, logs or emails: list and detail show last 4 only (TinField); full value only from reveal-tin with a timed hide and an audit event (unit tin.test.tsx; e2e checks the stored data has no plain SSN); export leaves SSN and EIN out; the mock outbox has no client details
- Client never sees internal data: portal uses /api/portal/* only; e2e opens an internal document by id as the client (404) and by staff URL (redirect); internal threads never listed in the portal (e2e)
- Dependency scan: npm audit --omit=dev 0 vulnerabilities; npm audit (all) 0
- Accessibility: axe-core (free) on 13 staff and portal screens in light and dark themes, no serious or critical findings (e2e hardening)
- Backup restore test: N/A other side

DECISIONS I MADE
- E2E runs on production preview builds with VITE_E2E_HOOKS=true, 2 workers: stable under load (3 green runs per milestone)
- Workflow buttons are computed in the browser from the shared workflow rules (workflow.ts) instead of a separate "allowed actions" call: no extra endpoint, and the server still answers 409 with allowedNextStatuses
- Resume after a document request goes back to the person who asked (stored on the history entry)
- Form 8879 signature requests need an identity acknowledgement tick (R10.8)
- Invite links are shown only on create and resend; resend makes a new token
- Portal uploads go to the current year's Source documents folder
- Client-visible documents: CLIENT visibility, clean, not in an internal folder, and released or uploaded by the client
- Request templates are managed with SETTINGS_MANAGE
- Brand colors are adjusted at runtime to reach 5:1 contrast in both themes (accessiblePrimary); dark theme buttons use dark text on the light primary
- Reminder default maximum is 6 (R12.3)
- Data tab needs SETTINGS_MANAGE; export inside it needs DATA_EXPORT
- A disposed client leaves the "due for disposal" list once no documents remain
- Removed the seed's Notes module and the Placeholder pages

KNOWN ISSUES AND LIMITATIONS
- The default INTERN role cannot accept request items (needs REQUESTS_MANAGE), so the Verify documents stage needs an office admin or a role change
- Signature fields assume US Letter pages when converting to PDF points
- The mock idle timeout cannot go below 2 minutes
- Two antd internals are left out of the axe scan: the tab bar (its overflow button sits inside the tab list) and the hidden table measure row
- The engagement board loads up to 500 engagements at once
- Data export in mock mode builds the ZIP in the browser; real exports run on the backend
- E2E ran in mock mode only; no run against a live backend on 8081 in this session

NEEDS OTHER SIDE
- Backend: GET /api/conversations/{id} (the thread header uses it; live mode falls back to the mock unless VITE_MOCK_FALLBACK=false)
- Backend: PUT /api/me/profile and POST /api/platform/exit with supportSession in /me, or confirm the replacements
- Backend: optional engagementNumber, clientName and subtaskCount on task list rows for My Tasks
- Backend: request item review for the Verify documents stage role, or a matrix change (R8.8 with INTERN)

DEFERRED TO GO-LIVE
- MFA, passwords and the real identity provider (R14.2, D1); dev auth stays for local use only
- Live e2e run against the deployed backend (E2E_LIVE=1 with e2e/live.spec.ts)
- Paid e-signature or identity verification for Form 8879 if the firm needs IRS-approved identity proofing (SignatureProvider interface ready)

FILES OF NOTE
- src/features/engagements/ (api.ts, workflow.ts, work.ts, EngagementsPage.tsx, EngagementDetail.tsx, ActionDialog.tsx, TasksPage.tsx)
- src/pages/dashboard/Dashboard.tsx
- src/features/settings/DataTab.tsx and dataApi.ts; src/features/settings/AdminTabs.tsx (audit filters)
- src/features/documents/viewer/ (viewer, find, Office previews)
- src/features/portal/, src/features/signatures/, src/features/messages/, src/features/requests/, src/features/onboarding/
- src/mocks/handlers/ (one file per area, firm and client scoped)
- src/api/liveRoutes.ts (backend routes), src/auth/routePermissions.ts (permissions per screen)
- src/theme/tokens.ts (accessible colors)
- e2e/engagement.spec.ts, e2e/hardening.spec.ts, e2e/interaction.spec.ts, e2e/portal.spec.ts, e2e/clients-documents.spec.ts
- README.md "Phase 1 screens"
