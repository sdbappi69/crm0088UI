import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { App as AntApp, ConfigProvider } from 'antd'
import enUS from 'antd/locale/en_US'
import type { UserPreferences } from '../api/types'
import { buildTheme } from './tokens'
import { brand } from '../config/brand'

/**
 * Preferences are stored per user (tax0088.prefs.<userId>). tax0088.prefs.active mirrors whatever is applied right
 * now, so the early script in index.html can set the theme before React loads; signed out it holds the
 * defaults (theme System). tax0088.prefs is the old shared entry, moved to the next user who signs in.
 */
const ACTIVE_KEY = 'tax0088.prefs.active'
const LEGACY_KEY = 'tax0088.prefs'
const userKey = (userId: string) => `tax0088.prefs.${userId}`
const SAVE_DEBOUNCE_MS = 500

export const defaultPrefs: UserPreferences = {
  themeMode: 'system',
  compact: false,
  sidebarCollapsed: false,
  dateFormat: 'MM/DD/YYYY',
}

function read(key: string): UserPreferences | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? { ...defaultPrefs, ...JSON.parse(raw) } : null
  } catch {
    return null
  }
}

/** Preferences applied right now, and whose they are (null = signed out). Changed together, never apart. */
interface Applied {
  owner: string | null
  prefs: UserPreferences
}

type ServerSaver = (p: UserPreferences) => Promise<unknown>

interface PrefsContextValue {
  prefs: UserPreferences
  isDark: boolean
  /** Apply instantly and keep in this browser. */
  update: (patch: Partial<UserPreferences>) => void
  /** Apply and save to the user's profile on the server (no-op when signed out). */
  save: (patch?: Partial<UserPreferences>) => Promise<void>
  /** Replace everything, used when server preferences load after sign-in. */
  hydrate: (p: UserPreferences) => void
  /**
   * Switch whose preferences are applied: the signed-in user's saved ones (System until the server answers),
   * or the defaults when signed out (null).
   */
  bindUser: (userId: string | null) => void
  setServerSaver: (fn: ServerSaver | null) => void
}

const PrefsContext = createContext<PrefsContextValue | null>(null)

function useSystemDark() {
  const query = '(prefers-color-scheme: dark)'
  const [dark, setDark] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const onChange = (e: MediaQueryListEvent) => setDark(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return dark
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  // Until the session is known, keep what index.html already applied (the last active preferences).
  const [applied, setApplied] = useState<Applied>(() => ({ owner: null, prefs: read(ACTIVE_KEY) ?? defaultPrefs }))
  const prefs = applied.prefs
  const setPrefs = useCallback(
    (fn: UserPreferences | ((p: UserPreferences) => UserPreferences)) =>
      setApplied((a) => ({ ...a, prefs: typeof fn === 'function' ? fn(a.prefs) : fn })),
    [],
  )
  const systemDark = useSystemDark()
  const saver = useRef<ServerSaver | null>(null)
  const isDark = prefs.themeMode === 'dark' || (prefs.themeMode === 'system' && systemDark)

  useEffect(() => {
    localStorage.setItem(ACTIVE_KEY, JSON.stringify(applied.prefs))
    if (applied.owner) localStorage.setItem(userKey(applied.owner), JSON.stringify(applied.prefs))
  }, [applied])

  const bindUser = useCallback((userId: string | null) => {
    setApplied((cur) => {
      if (cur.owner === userId && userId !== null) return cur
      if (!userId) return { owner: null, prefs: defaultPrefs }
      // One-time move of the old shared entry to the first user who signs in after the upgrade.
      const legacy = read(LEGACY_KEY)
      if (legacy) {
        if (!localStorage.getItem(userKey(userId))) localStorage.setItem(userKey(userId), JSON.stringify(legacy))
        localStorage.removeItem(LEGACY_KEY)
      }
      return { owner: userId, prefs: read(userKey(userId)) ?? defaultPrefs }
    })
  }, [])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark ? '#0b1116' : brand.color)
  }, [isDark])

  const update = useCallback((patch: Partial<UserPreferences>) => setPrefs((p) => ({ ...p, ...patch })), [setPrefs])
  /** True once the user changed a preference since signing in: a slower server answer must not undo it. */
  const edited = useRef(false)
  // Server preferences: applied only when they differ, so an unchanged theme never re-renders the app.
  const hydrate = useCallback(
    (p: UserPreferences) => {
      if (edited.current) return
      setPrefs((cur) => {
        const next = { ...defaultPrefs, ...p }
        return (Object.keys(next) as (keyof UserPreferences)[]).every((k) => next[k] === cur[k]) ? cur : next
      })
    },
    [setPrefs],
  )
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const setServerSaver = useCallback((fn: ServerSaver | null) => {
    saver.current = fn
    edited.current = false
    // Signed out or switched user: a pending save must not go out under the next identity.
    if (!fn && timer.current) {
      clearTimeout(timer.current)
      timer.current = null
    }
  }, [])
  const latest = useRef(prefs)
  latest.current = prefs
  /**
   * Optimistic: applied (and kept in localStorage) right away. The server PUT is debounced by 500 ms
   * so a burst of toggles is one request. If it fails (offline, backend down) the local value stays.
   */
  const save = useCallback(async (patch: Partial<UserPreferences> = {}) => {
    const next = { ...latest.current, ...patch }
    latest.current = next
    edited.current = true
    setPrefs(next)
    if (!saver.current) return
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      timer.current = null
      saver.current?.(latest.current).catch(() => undefined)
    }, SAVE_DEBOUNCE_MS)
  }, [setPrefs])

  const themeConfig = useMemo(() => buildTheme(isDark, prefs.compact), [isDark, prefs.compact])
  const value = useMemo(() => ({ prefs, isDark, update, save, hydrate, bindUser, setServerSaver }), [prefs, isDark, update, save, hydrate, bindUser, setServerSaver])

  return (
    <PrefsContext.Provider value={value}>
      <ConfigProvider theme={themeConfig} locale={enUS}>
        <AntApp>{children}</AntApp>
      </ConfigProvider>
    </PrefsContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePrefs() {
  const ctx = useContext(PrefsContext)
  if (!ctx) throw new Error('usePrefs must be used inside PreferencesProvider')
  return ctx
}
