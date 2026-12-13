import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ASSISTANT_NAME } from '../config/brand'
import { FloatButton } from 'antd'
import { UnorderedListOutlined } from '@ant-design/icons'
import { useAuth } from '../auth/AuthProvider'
import { useCan } from '../auth/permissions'
import { AiIcon } from '../components/Ai'
import type { AssistantSuggestion } from '../api/types'
import { ASSISTANT_SESSION_PREFIX } from './session'
import { assistantBridge } from './bridge'

/**
 * Assistant chat state, launcher and panel. AppLayout mounts it next to the app shell (above the router
 * Outlet, so the conversation survives navigation) and only while AI and the assistant feature are active.
 * Kept in sessionStorage under a key with the user id; cleared on sign-out, on user switch and when AI turns off.
 * The panel itself is a separate chunk, loaded the first time it opens.
 */

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  /** Neutral "your role can't" answer: no navigation happened. */
  denied?: string
  suggestions?: AssistantSuggestion[]
  /** Small grey note, for example "Answered in navigation-only mode". */
  note?: string
}

export interface StepsCard {
  title: string
  items: string[]
  done: boolean[]
}

interface Persisted {
  messages: ChatMessage[]
  steps: StepsCard | null
}

interface AssistantContextValue extends Persisted {
  open: boolean
  /** Mobile: panel closed after a navigation, with a "Steps" pill to reopen it. */
  collapsed: boolean
  openPanel: (opts?: { focus?: boolean }) => void
  closePanel: () => void
  collapse: () => void
  /** Open the panel and send this text (header search "Ask <name> AI"). */
  ask: (text: string) => void
  /** Text waiting for the panel to send it; the panel takes it once. */
  takePending: () => string | null
  focusNonce: number
  setMessages: (fn: (m: ChatMessage[]) => ChatMessage[]) => void
  setSteps: (s: StepsCard | null) => void
  clear: () => void
}

const MAX_KEPT = 30
const PREFIX = ASSISTANT_SESSION_PREFIX
const Ctx = createContext<AssistantContextValue | null>(null)

const AssistantPanel = lazy(() => import('./AssistantPanel'))

function load(key: string): Persisted {
  try {
    const raw = sessionStorage.getItem(key)
    if (raw) {
      const p = JSON.parse(raw) as Persisted
      if (Array.isArray(p.messages)) return { messages: p.messages.slice(-MAX_KEPT), steps: p.steps ?? null }
    }
  } catch {
    /* ignore */
  }
  return { messages: [], steps: null }
}

/** Removes every saved conversation except the one for keepKey. */
function dropOthers(keepKey: string | null) {
  for (let i = sessionStorage.length - 1; i >= 0; i--) {
    const k = sessionStorage.key(i)
    if (k?.startsWith(PREFIX) && k !== keepKey) sessionStorage.removeItem(k)
  }
}

export function AssistantProvider() {
  const { me, status } = useAuth()
  const canUse = useCan('AI_USE')
  const key = me ? `${PREFIX}${me.user.id}` : null
  const [state, setState] = useState<Persisted>(() => (key ? load(key) : { messages: [], steps: null }))
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [everOpened, setEverOpened] = useState(false)
  const [focusNonce, setFocusNonce] = useState(0)
  const pending = useRef<string | null>(null)
  const trigger = useRef<HTMLElement | null>(null)

  // Sign-out or another user: forget every saved conversation that is not this user's.
  useEffect(() => {
    if (status === 'signedOut') dropOthers(null)
    else if (key) dropOthers(key)
  }, [status, key])

  useEffect(() => {
    if (key) sessionStorage.setItem(key, JSON.stringify({ messages: state.messages.slice(-MAX_KEPT), steps: state.steps }))
  }, [key, state])

  const openPanel = useCallback((opts: { focus?: boolean } = {}) => {
    if (!trigger.current && document.activeElement instanceof HTMLElement) trigger.current = document.activeElement
    setEverOpened(true)
    setOpen(true)
    setCollapsed(false)
    if (opts.focus !== false) setFocusNonce((n) => n + 1)
  }, [])

  const closePanel = useCallback(() => {
    setOpen(false)
    setCollapsed(false)
    // Focus goes back to whatever opened the panel.
    const t = trigger.current
    trigger.current = null
    if (t && document.contains(t)) setTimeout(() => t.focus(), 0)
  }, [])

  // Cmd/Ctrl+K opens the panel with the cursor in the input.
  useEffect(() => {
    if (!canUse) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        openPanel()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [canUse, openPanel])

  const pendingAsk = useCallback(
    (text: string) => {
      pending.current = text
      openPanel()
    },
    [openPanel],
  )
  useEffect(() => {
    assistantBridge.ask = pendingAsk
    return () => {
      assistantBridge.ask = null
    }
  }, [pendingAsk])

  const value = useMemo<AssistantContextValue>(
    () => ({
      ...state,
      open,
      collapsed,
      openPanel,
      closePanel,
      collapse: () => {
        setOpen(false)
        setCollapsed(true)
      },
      ask: pendingAsk,
      takePending: () => {
        const t = pending.current
        pending.current = null
        return t
      },
      focusNonce,
      setMessages: (fn) => setState((s) => ({ ...s, messages: fn(s.messages).slice(-MAX_KEPT) })),
      setSteps: (steps) => setState((s) => ({ ...s, steps })),
      clear: () => setState({ messages: [], steps: null }),
    }),
    [state, open, collapsed, openPanel, closePanel, focusNonce, pendingAsk],
  )

  return (
    <Ctx.Provider value={value}>
      {canUse && !open && !collapsed && (
        <FloatButton
          className="p-assistant-launcher"
          type="primary"
          icon={<AiIcon size={18} />}
          tooltip={ASSISTANT_NAME}
          aria-label={ASSISTANT_NAME}
          onClick={(e) => {
            trigger.current = e.currentTarget as HTMLElement
            openPanel()
          }}
        />
      )}
      {canUse && collapsed && (
        <FloatButton
          className="p-assistant-pill"
          shape="square"
          type="primary"
          icon={<UnorderedListOutlined />}
          content="Steps"
          aria-label="Show steps"
          onClick={(e) => {
            trigger.current = e.currentTarget as HTMLElement
            openPanel({ focus: false })
          }}
        />
      )}
      {canUse && everOpened && (
        <Suspense fallback={null}>
          <AssistantPanel />
        </Suspense>
      )}
    </Ctx.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAssistant() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAssistant must be used inside AssistantProvider')
  return c
}
