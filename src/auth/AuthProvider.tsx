import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { env } from '../config/env'
import { setTenantId, setTokenProvider, setUserEmail } from '../api/http'
import { meApi } from '../api/endpoints'
import type { Me } from '../api/types'
import type { AuthAdapter, AuthUser, SignInInput, SignUpInput } from './types'
import { mockAuthAdapter } from './adapters/mockAuth'
import { clearAssistantSessions } from '../assistant/session'
import { aiStatusQuery, qk } from '../api/hooks'
import { ApiError, onApiProblem } from '../api/http'
import { reportAiOutage } from '../ai/outage'
import { microsoftAccountQuery } from './easyAuth'

type Status = 'loading' | 'signedOut' | 'signedIn'

/**
 * When a 429 ai-limit ends (epoch ms): the problem's resetsAt, then the Retry-After header (seconds or an HTTP
 * date), else undefined (the outage store then keeps AI disabled until local midnight).
 */
function limitResetsAt(err: ApiError): number | undefined {
  const resetsAt = (err.details as { resetsAt?: unknown } | undefined)?.resetsAt
  if (typeof resetsAt === 'string' && !Number.isNaN(Date.parse(resetsAt))) return Date.parse(resetsAt)
  const ra = err.retryAfter?.trim()
  if (!ra) return undefined
  if (/^\d+$/.test(ra)) return Date.now() + Number(ra) * 1000
  const date = Date.parse(ra)
  return Number.isNaN(date) ? undefined : date
}

interface AuthContextValue {
  status: Status
  user: AuthUser | null
  me: Me | null
  adapter: AuthAdapter
  signIn: (input?: SignInInput) => Promise<void>
  signUp: (input?: SignUpInput) => Promise<void>
  signOut: () => Promise<void>
  resetPassword: (email?: string) => Promise<void>
  setMe: (me: Me) => void
  /** Reload GET /me (after a support session starts, firm settings change, roles change). */
  refreshMe: () => Promise<Me | null>
  /** Names of the user's roles, for "Your role (...) can't ..." messages. */
  roleNames: string[]
}

const AuthContext = createContext<AuthContextValue | null>(null)

/** The local backend identifies the user by X-User-Email. Only for mock sign-in against the real API, never Entra. */
const sendsEmailHeader = env.authProvider === 'mock' && !env.useMocks

async function loadAdapter(): Promise<AuthAdapter> {
  if (env.authProvider === 'entra') {
    const mod = await import('./adapters/entraAuth')
    return mod.entraAuthAdapter
  }
  return mockAuthAdapter
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [adapter, setAdapter] = useState<AuthAdapter>(mockAuthAdapter)
  const [status, setStatus] = useState<Status>('loading')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [me, setMeState] = useState<Me | null>(null)
  /** Who the cached query data belongs to; a different user means the cache is dropped. */
  const cacheOwner = useRef<string | null>(null)

  const [roleNames, setRoleNames] = useState<string[]>([])

  const setMe = useCallback((m: Me) => {
    setMeState(m)
    setTenantId(m.supportSession?.firmId ?? null)
  }, [])

  const refreshMe = useCallback(async () => {
    try {
      const m = await meApi.get()
      setMe(m)
      return m
    } catch {
      return null
    }
  }, [setMe])

  // Role names for denial messages: fetched once per user for staff (GET /roles); clients and platform users have none.
  useEffect(() => {
    if (!me || me.kind !== 'STAFF' || !me.firm) {
      setRoleNames([])
      return
    }
    let alive = true
    import('../features/admin/api')
      .then(({ rolesApi }) => rolesApi.list())
      .then((roles) => alive && setRoleNames(roles.filter((r) => me.user.roleIds.includes(r.id)).map((r) => r.name)))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [me])

  const afterSignIn = useCallback(
    async (u: AuthUser | null) => {
      if (!u) {
        if (sendsEmailHeader) setUserEmail(null)
        setTenantId(null)
        setUser(null)
        setMeState(null)
        setStatus('signedOut')
        return
      }
      const owner = u.email.toLowerCase()
      if (cacheOwner.current !== owner) {
        // Never show one user's data to the next one.
        qc.clear()
        if (cacheOwner.current !== null) clearAssistantSessions()
        setTenantId(null)
        cacheOwner.current = owner
      }
      if (sendsEmailHeader) setUserEmail(u.email)
      setUser(u)
      // The AI status loads with /me, so AI features appear (or stay hidden) together with the app.
      const [m] = await Promise.all([meApi.get(), qc.prefetchQuery(aiStatusQuery)])
      setMe(m)
      setStatus('signedIn')
    },
    [setMe, qc],
  )

  // AI problems from any call: not set up or switched off -> refresh the status (which hides AI);
  // daily limit or provider down -> a temporary outage (controls stay, disabled).
  useEffect(
    () =>
      onApiProblem((err) => {
        const type = err.type ?? ''
        if (type.endsWith('/ai-not-configured') || type.endsWith('/ai-feature-off')) void qc.invalidateQueries({ queryKey: qk.aiStatus })
        else if (type.endsWith('/ai-limit')) reportAiOutage('limit', limitResetsAt(err))
        else if (type.endsWith('/ai-unavailable')) reportAiOutage('unavailable')
      }),
    [qc],
  )

  useEffect(() => {
    let cancelled = false
    // Azure demo: ask App Service Authentication once who is signed in with Microsoft (shown in the user menu).
    if (env.platformAuth === 'easyauth') void qc.prefetchQuery(microsoftAccountQuery)
    ;(async () => {
      const a = await loadAdapter()
      if (cancelled) return
      setAdapter(a)
      setTokenProvider(() => a.getAccessToken())
      try {
        await afterSignIn(await a.init())
      } catch {
        setStatus('signedOut')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [afterSignIn, qc])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      me,
      adapter,
      setMe,
      refreshMe,
      roleNames,
      signIn: async (input) => {
        const u = await adapter.signIn(input)
        try {
          await afterSignIn(u)
        } catch (e) {
          // No account or not active (GET /me answered 403): do not keep a half-signed-in session.
          await adapter.signOut()
          cacheOwner.current = null
          setUser(null)
          setMeState(null)
          setStatus('signedOut')
          throw e
        }
      },
      signUp: async (input) => afterSignIn(await adapter.signUp(input)),
      resetPassword: (email) => adapter.resetPassword(email),
      signOut: async () => {
        await adapter.signOut()
        qc.clear()
        clearAssistantSessions()
        cacheOwner.current = null
        setTenantId(null)
        if (sendsEmailHeader) setUserEmail(null)
        setUser(null)
        setMeState(null)
        setStatus('signedOut')
      },
    }),
    [status, user, me, adapter, afterSignIn, qc, setMe, refreshMe, roleNames],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
