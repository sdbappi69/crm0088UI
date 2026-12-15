import type { AuthAdapter, AuthUser, SignInInput, SignUpInput } from '../types'
import { DEMO_USER, DEMO_USERS } from '../../mocks/demoUsers'
import { MOCK_SCHEMA_VERSION } from '../../mocks/version'
import { key } from '../../config/storageKeys'

const SESSION_KEY = key('session')
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

function toUser(s: { email: string; name: string }): AuthUser {
  return { id: s.email, email: s.email, name: s.name }
}

function nameFromEmail(email: string) {
  const local = email.split('@')[0].replace(/[._-]+/g, ' ')
  return local.replace(/\b\w/g, (c) => c.toUpperCase())
}

/** Demo-only adapter. Any email/password works; the session is kept in localStorage. */
export const mockAuthAdapter: AuthAdapter = {
  kind: 'mock',
  interaction: 'form',

  async init() {
    const raw = localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    try {
      const parsed = JSON.parse(raw)
      if (parsed?.v === MOCK_SCHEMA_VERSION && parsed.email) return toUser(parsed)
    } catch {
      /* fall through */
    }
    localStorage.removeItem(SESSION_KEY)
    sessionStorage.removeItem(SESSION_KEY)
    return null
  },

  async signIn(input?: SignInInput) {
    await wait(500)
    const email = (input?.email || DEMO_USER.email).trim().toLowerCase()
    const demo = DEMO_USERS.find((u) => u.email === email)
    const name = demo ? demo.name : nameFromEmail(email)
    const session = { email, name, v: MOCK_SCHEMA_VERSION }
    // Keep me signed in: localStorage survives closing the browser; otherwise only this tab keeps the session.
    const keep = input?.remember !== false
    ;(keep ? localStorage : sessionStorage).setItem(SESSION_KEY, JSON.stringify(session))
    ;(keep ? sessionStorage : localStorage).removeItem(SESSION_KEY)
    return toUser(session)
  },

  async signUp(input?: SignUpInput) {
    await wait(700)
    const email = (input?.email ?? '').trim().toLowerCase()
    const session = { email, name: input?.name?.trim() || nameFromEmail(email), v: MOCK_SCHEMA_VERSION }
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    return toUser(session)
  },

  async resetPassword() {
    await wait(600)
  },

  async signOut() {
    localStorage.removeItem(SESSION_KEY)
    sessionStorage.removeItem(SESSION_KEY)
  },

  async getAccessToken() {
    return null
  },
}
