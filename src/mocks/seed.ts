/**
 * Static seed for mock mode. Same people and notes as the backend seed
 * (../tax0088API/src/main/java/com/tax0088/config/DemoDataSeeder.java), so mock and live mode look alike.
 * All people are fictional.
 */
import type { Note, Role } from '../api/types'

export const DEMO_TENANT_NAME = 'Tax0088 Demo Workspace'

/** Default demo account: the workspace owner. */
export const DEMO_USER = { name: 'Demo Owner', email: 'owner@tax0088.test' }

/** One demo teammate per other role, to try role behavior in mock and live mode. */
export const DEMO_ROLE_USERS: { email: string; name: string; role: Role }[] = [
  { email: 'admin@tax0088.test', name: 'Demo Admin', role: 'ADMIN' },
  { email: 'manager@tax0088.test', name: 'Demo Manager', role: 'MANAGER' },
  { email: 'viewer@tax0088.test', name: 'Demo Viewer', role: 'VIEWER' },
]

const day = (n: number) => new Date(Date.UTC(2026, 10, 1 + n, 15, 0, 0)).toISOString()

const note = (id: string, title: string, body: string, tags: string[], n: number): Note => ({
  id,
  title,
  body,
  tags,
  createdByName: DEMO_USER.name,
  updatedByName: DEMO_USER.name,
  createdAt: day(n),
  updatedAt: day(n),
})

/** Newest last; the list sorts by updatedAt. */
export const SEED_NOTES: Note[] = [
  note('n-welcome', 'Welcome to Tax0088', 'This workspace comes with a few notes so every screen has something to show. Notes is the example module: copy it when you add your own.', ['welcome'], 0),
  note('n-checklist', 'Onboarding checklist', '1. Invite your team in Settings > Users & roles.\n2. Add an OpenAI key in Settings > AI if you want the assistant.\n3. Pick your theme in your preferences.', ['onboarding', 'setup'], 1),
  note('n-roles', 'Roles at a glance', 'Owners and Admins manage the team, the audit log and AI. Managers add and edit notes. Viewers can read everything they are allowed to see.', ['team'], 2),
  note('n-meeting', 'Weekly meeting', 'Agenda: wins, blockers, next steps. Keep it to 30 minutes.', ['meetings'], 3),
  note('n-ideas', 'Ideas', 'A place to collect ideas. Ask the assistant to open the onboarding note.', ['ideas'], 4),
]
