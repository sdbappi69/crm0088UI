import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { Button, Checkbox, Drawer, Grid, Input, Space, Tag, Tooltip, Typography } from 'antd'
import type { TextAreaRef } from 'antd/es/input/TextArea'
import { CloseOutlined, DeleteOutlined, LockOutlined, SendOutlined } from '@ant-design/icons'
import { aiApi } from '../api/endpoints'
import { useAssistantCatalog } from '../api/hooks'
import { compileRoute, matchRoute } from '../api/routes'
import type { AssistantCatalogEntry, AssistantChatMessage, AssistantChatResponse, AssistantParams, AssistantSuggestion, Permission } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { usePermissionCheck } from '../auth/permissions'
import { permissionsForUrl, routePatternFor } from '../auth/routePermissions'
import { demoKeysForUrl, isAvailable, isDemo, unavailableKeyForUrl } from '../config/availability'
import { aiProblemKind, type AiProblemKind } from '../ai/errors'
import { outageText, useAiOutage, type AiOutage } from '../ai/outage'
import { AiBadge, AiIcon } from '../components/Ai'
import { deniedReason } from '../mocks/permissions'
import { usePrefs } from '../theme/PreferencesProvider'
import { useAssistant, type ChatMessage } from './AssistantProvider'
import { catalogFor } from './catalog'
import { ASSISTANT_NAME } from '../config/brand'
import { highlightTargets } from './highlight'
import { contextFor, INTENTS } from './intents'
import { HELP_SUGGESTIONS, localTurn } from './local'

/** Desktop panel width. The docked layout reserves the same space (--p-assist-width in global.css). */
const PANEL_WIDTH = 400
const SEND_LAST = 12
const MAX_CHARS = 1000
const MAX_TOTAL = 8000
const id = () => Math.random().toString(36).slice(2, 10)

/**
 * Navigation-only mode is only for temporary failures while AI is active: the daily limit, the provider not
 * answering, or no connection. (Without AI the panel is not mounted at all.)
 */
const KIND_NOTE: Partial<Record<AiProblemKind, string>> = {
  limit: "Your workspace reached today's AI limit, so I matched your words to a page myself.",
  unavailable: 'AI is not responding right now, so I matched your words to a page myself.',
  offline: 'You are offline, so I matched your words to a page myself.',
}
/** Hint at the top of the panel during an outage: the reason (with the reset time when known), then what still works. */
const hint = (o: AiOutage) => `${outageText(o)} I can still take you to pages.`

/** Plain text with numbered lists. No HTML and no markdown: every line is a text node. */
function PlainText({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[] }[] = []
  for (const line of text.split('\n')) {
    const item = /^\s*\d+[.)]\s+(.*)$/.exec(line)
    const last = blocks[blocks.length - 1]
    if (item) {
      if (last?.list) last.lines.push(item[1])
      else blocks.push({ list: true, lines: [item[1]] })
    } else if (line.trim()) blocks.push({ list: false, lines: [line] })
  }
  return (
    <>
      {blocks.map((b, i) =>
        b.list ? (
          <ol key={i} className="p-assist-ol">{b.lines.map((l, j) => <li key={j}>{l}</li>)}</ol>
        ) : (
          <p key={i} className="p-assist-p">{b.lines[0]}</p>
        ),
      )}
    </>
  )
}

const NOT_AVAILABLE = "That isn't available yet."

/**
 * An intent is offered only when everything it depends on is available (src/config/availability.ts): its
 * required keys and, for a concrete URL, the page or tab it opens.
 */
function intentAvailable(intentId: string | null | undefined, url?: string | null): boolean {
  if (!intentId) return true
  const def = INTENTS[intentId]
  if (def?.requires?.some((k) => !isAvailable(k))) return false
  return !url || !unavailableKeyForUrl(url)
}

/** Only chips for intents the user may run and that are available. */
function offered(list: AssistantSuggestion[] | undefined): AssistantSuggestion[] | undefined {
  return list?.filter((s) => s.kind !== 'INTENT' || intentAvailable(s.intent, s.intent ? INTENTS[s.intent]?.path?.(s.params ?? {}) : null))
}

/** Suggestion chips for where the user is, computed locally from the catalog. Only permitted ones. */
function contextChips(intent: string | null, params: AssistantParams, byId: Map<string, AssistantCatalogEntry>): AssistantSuggestion[] {
  const chip = (label: string, intentId: string, p: AssistantParams = {}): AssistantSuggestion | null => {
    const e = byId.get(intentId)
    return e && e.permitted && e.available && intentAvailable(intentId, INTENTS[intentId]?.path?.(p)) ? { label, kind: 'INTENT', intent: intentId, params: p } : null
  }
  let list: (AssistantSuggestion | null)[]
  switch (intent) {
    case 'notes.open':
      list = [chip('Edit this note', 'notes.edit', { noteId: params.noteId }), chip('Back to notes', 'notes.list')]
      break
    case 'notes.list':
      list = [chip('Write a new note', 'notes.new')]
      break
    default:
      list = [chip('Show my notes', 'notes.list'), chip('Write a new note', 'notes.new'), chip('Open settings', 'settings.open')]
  }
  const out = list.filter((x): x is AssistantSuggestion => !!x)
  return out.length ? out : HELP_SUGGESTIONS
}

export default function AssistantPanel() {
  const a = useAssistant()
  const { me } = useAuth()
  const screens = Grid.useBreakpoint()
  const isMobile = !screens.lg
  // 1200 px and up: the open panel docks and the page makes room for it (see .p-app-content in global.css).
  // Narrower desktops keep the overlay; mobile stays full screen.
  const docked = !!screens.xl && a.open
  const navigate = useNavigate()
  const location = useLocation()
  const can = usePermissionCheck()
  const { save: savePrefs } = usePrefs()
  const outage = useAiOutage()
  const catalogQ = useAssistantCatalog()
  const [headerH, setHeaderH] = useState(64)
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState('')
  const inputRef = useRef<TextAreaRef>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const pendingHighlight = useRef<{ url: string; targets: string[]; params: AssistantParams } | null>(null)

  useEffect(() => {
    document.body.classList.toggle('p-assist-docked', docked)
    return () => document.body.classList.remove('p-assist-docked')
  }, [docked])

  // Desktop: the panel starts below the app header, so the account menu and theme button stay usable.
  useEffect(() => {
    const header = document.querySelector('.p-header')
    if (!header) return
    const measure = () => setHeaderH(Math.round(header.getBoundingClientRect().height))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(header)
    return () => ro.disconnect()
  }, [])

  const aiOn = !outage
  const catalog = useMemo(
    () => catalogQ.data ?? (me ? catalogFor({ role: me.role, permissions: me.permissions, tenantType: me.tenant?.type ?? null }) : []),
    [catalogQ.data, me],
  )
  const byId = useMemo(() => new Map(catalog.map((e) => [e.id, e])), [catalog])

  // Where the user is: ids and enum values only.
  const pattern = routePatternFor(location.pathname)
  const routeParams = pattern ? (matchRoute(compileRoute('GET', pattern), 'GET', location.pathname) ?? {}) : {}
  const tab = new URLSearchParams(location.search).get('tab')
  const ctx = contextFor(pattern, routeParams, tab)

  // Focus the input when the panel opens (button, Cmd/Ctrl+K, header search).
  useEffect(() => {
    if (a.open && a.focusNonce) setTimeout(() => inputRef.current?.focus(), 50)
  }, [a.open, a.focusNonce])

  // Keep the newest message in view.
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [a.messages.length, a.open])

  // Highlights run once the navigation they belong to has landed.
  useEffect(() => {
    const p = pendingHighlight.current
    if (!p) return
    const here = location.pathname + location.search
    if (here === p.url || location.pathname === p.url.split('?')[0]) {
      pendingHighlight.current = null
      highlightTargets(p.targets, p.params)
    }
  }, [location])

  const say = useCallback((m: Omit<ChatMessage, 'id'>) => a.setMessages((list) => [...list, { ...m, id: id() }]), [a])

  /** Runs the actions of one response: NAVIGATE (checked again here), HIGHLIGHT, SET_THEME, steps. */
  const apply = useCallback(
    (res: AssistantChatResponse, note?: string) => {
      if (res.denied) {
        say({ role: 'assistant', text: res.reply, denied: res.denied.reason, suggestions: offered(res.suggestions), note })
        return
      }
      let navigated: { url: string; params: AssistantParams; demo: boolean } | null = null
      let denied: string | null = null
      let unavailable = false
      for (const act of res.actions ?? []) {
        if (act.type === 'NAVIGATE' && act.intent) {
          const def = INTENTS[act.intent]
          const url = def?.path?.(act.params ?? {})
          if (!def || !url) continue
          // Never navigate to (or highlight on) a page or action that is not available.
          if (!intentAvailable(act.intent, url)) {
            unavailable = true
            break
          }
          const needed: Permission[] = [...def.permissions, ...permissionsForUrl(url)]
          const missing = needed.find((p) => !can([p]))
          if (missing) {
            denied = deniedReason(me?.role ?? 'VIEWER', missing)
            break
          }
          // Guiding to a demo action (src/config/availability.ts) says so.
          navigated = { url, params: act.params ?? {}, demo: !!def.requires?.some((k) => isDemo(k)) || demoKeysForUrl(url).length > 0 }
        }
        if (act.type === 'SET_THEME' && act.mode) void savePrefs({ themeMode: act.mode.toLowerCase() as 'light' | 'dark' | 'system' })
      }
      if (denied) {
        say({ role: 'assistant', text: '', denied, note })
        return
      }
      if (unavailable) {
        say({ role: 'assistant', text: NOT_AVAILABLE, note })
        return
      }
      say({ role: 'assistant', text: navigated?.demo ? `${res.reply}\nThis step runs in demo mode.` : res.reply, suggestions: offered(res.suggestions), note })
      if (navigated) {
        const targets = (res.actions ?? []).filter((x) => x.type === 'HIGHLIGHT').flatMap((x) => x.targets ?? [])
        const intent = (res.actions ?? []).find((x) => x.type === 'NAVIGATE')?.intent ?? ''
        if (res.steps?.length) a.setSteps({ title: byId.get(intent)?.title ?? 'Steps', items: res.steps, done: res.steps.map(() => false) })
        const here = location.pathname + location.search
        if (targets.length) {
          if (here === navigated.url) highlightTargets(targets, navigated.params)
          else pendingHighlight.current = { url: navigated.url, targets, params: navigated.params }
        }
        if (here !== navigated.url) navigate(navigated.url)
        if (isMobile) a.collapse()
      }
    },
    [a, byId, can, isMobile, location.pathname, location.search, me?.role, navigate, say, savePrefs],
  )

  const local = useCallback(
    (t: string) => localTurn(t, { catalog, context: ctx, currentQuarter: `${new Date().getFullYear()}-Q${Math.floor(new Date().getMonth() / 3) + 1}` }),
    [catalog, ctx],
  )

  const send = useCallback(
    async (raw: string) => {
      const t = raw.trim().slice(0, MAX_CHARS)
      if (!t || busy) return
      say({ role: 'user', text: t })
      setText('')
      if (!aiOn) {
        apply(local(t))
        return
      }
      // The last 12 messages, each at most 1000 characters and 8000 in total. Only what was typed and answered.
      const history: AssistantChatMessage[] = [...a.messages, { id: '', role: 'user' as const, text: t }]
        .map((m) => ({ role: m.role, content: (m.denied ?? m.text).slice(0, MAX_CHARS) }))
        .filter((m) => m.content)
        .slice(-SEND_LAST)
      while (history.reduce((n, m) => n + m.content.length, 0) > MAX_TOTAL) history.shift()
      setBusy(true)
      try {
        const res = await aiApi.assistantChat({ messages: history, context: { route: location.pathname, intent: ctx.intent, params: ctx.params } })
        apply(res)
      } catch (e) {
        // A limit or provider failure is recorded as an AI outage by the API listener (AuthProvider), which also
        // switches this panel to navigation-only mode until it passes.
        const kind: AiProblemKind = aiProblemKind(e)
        if (KIND_NOTE[kind]) {
          apply(local(t), KIND_NOTE[kind])
        } else {
          say({ role: 'assistant', text: 'Something went wrong. Try again, or use the menu.' })
        }
      } finally {
        setBusy(false)
      }
    },
    [a.messages, aiOn, apply, busy, ctx.intent, ctx.params, local, location.pathname, say],
  )

  // Text queued by the header search ("Ask <name> AI: ...").
  useEffect(() => {
    if (!a.open) return
    const t = a.takePending()
    if (!t) return
    const timer = window.setTimeout(() => void send(t), 0)
    return () => window.clearTimeout(timer)
  }, [a, send])

  /** INTENT chips with complete params run locally (no AI call); MESSAGE chips send their text. */
  const runChip = (s: AssistantSuggestion) => {
    const e = s.intent ? byId.get(s.intent) : undefined
    const params = s.params ?? {}
    if (s.kind === 'INTENT' && e && e.params.every((p) => !p.required || params[p.name] !== undefined)) {
      say({ role: 'user', text: s.label })
      if (!e.permitted) return apply({ reply: '', actions: [], steps: [], suggestions: [], denied: { intent: e.id, title: e.title, reason: e.deniedReason ?? '' } })
      apply({
        reply: `Taking you there: ${e.title}.`,
        actions: [{ type: 'NAVIGATE', intent: e.id, params }, ...(e.highlights?.length ? [{ type: 'HIGHLIGHT' as const, targets: e.highlights }] : [])],
        steps: e.guide ?? [],
        suggestions: [],
        denied: null,
      })
      return
    }
    void send(s.label)
  }

  const chips = contextChips(ctx.intent, ctx.params, byId)
  const last = a.messages[a.messages.length - 1]
  const firstName = me?.name?.split(' ')[0] ?? ''

  const header = (
    <div className="p-assist-head">
      <Space size={8}>
        <AiIcon size={18} />
        <Typography.Text strong>{ASSISTANT_NAME}</Typography.Text>
        <Tag color={aiOn ? 'purple' : undefined} className="p-assist-mode">{aiOn ? 'AI' : 'Navigation only'}</Tag>
      </Space>
      <Space size={2}>
        <Tooltip title="Clear conversation">
          <Button type="text" size="small" icon={<DeleteOutlined />} aria-label="Clear conversation" onClick={a.clear} />
        </Tooltip>
        <Tooltip title="Close">
          <Button type="text" size="small" icon={<CloseOutlined />} aria-label={`Close ${ASSISTANT_NAME}`} onClick={a.closePanel} />
        </Tooltip>
      </Space>
    </div>
  )

  return (
    <Drawer
      open={a.open}
      onClose={a.closePanel}
      placement="right"
      size={isMobile ? '100%' : PANEL_WIDTH}
      mask={false}
      keyboard
      closable={false}
      title={null}
      destroyOnHidden={false}
      rootClassName="p-assist-root"
      rootStyle={isMobile ? undefined : { top: headerH }}
      styles={{ body: { padding: 0, display: 'flex', flexDirection: 'column' } }}
      aria-label={ASSISTANT_NAME}
    >
      {/* The Drawer is the dialog (role="dialog", aria-label is the assistant name, Esc closes it). */}
      <section className="p-assist">
        {header}
        {outage && (
          <div className="p-assist-hint" data-testid="assistant-hint">
            <span>{hint(outage)}</span>
          </div>
        )}
        {a.steps && (
          <div className="p-assist-steps" aria-label="Steps">
            <div className="p-assist-steps-head">
              <Typography.Text strong>{a.steps.title}</Typography.Text>
              <Button type="text" size="small" icon={<CloseOutlined />} aria-label="Dismiss steps" onClick={() => a.setSteps(null)} />
            </div>
            {a.steps.items.map((s, i) => (
              <Checkbox
                key={i}
                checked={a.steps!.done[i]}
                onChange={(e) => a.setSteps({ ...a.steps!, done: a.steps!.done.map((d, j) => (j === i ? e.target.checked : d)) })}
                className="p-assist-step"
              >
                {s}
              </Checkbox>
            ))}
          </div>
        )}
        <div className="p-assist-list" ref={listRef} aria-live="polite" role="log" aria-label="Conversation">
          {a.messages.length === 0 && (
            <div className="p-assist-empty">
              <p>Hi {firstName}, I'm {ASSISTANT_NAME}. Tell me what you want to do and I'll take you there.</p>
            </div>
          )}
          {a.messages.map((m) => (
            <div key={m.id} className={`p-assist-msg p-assist-${m.role}`}>
              {m.denied ? (
                <div className="p-assist-denied" role="note">
                  <LockOutlined /> <span>{m.denied}</span>
                </div>
              ) : (
                <PlainText text={m.text} />
              )}
              {m.note && <div className="p-assist-note">{m.note}</div>}
              {m.role === 'assistant' && !m.denied && aiOn && m.text && <AiBadge label="AI" tip="AI suggests; a person confirms" />}
            </div>
          ))}
          {busy && <div className="p-assist-msg p-assist-assistant p-muted">Thinking...</div>}
        </div>
        <div className="p-assist-chips">
          {(last?.role === 'assistant' && last.suggestions?.length ? last.suggestions : a.messages.length === 0 ? chips : []).map((s, i) => (
            <Fragment key={`${s.label}-${i}`}>
              <Button size="small" shape="round" onClick={() => runChip(s)} disabled={busy}>{s.label}</Button>
            </Fragment>
          ))}
        </div>
        <form
          className="p-assist-input"
          onSubmit={(e) => {
            e.preventDefault()
            void send(text)
          }}
        >
          <Input.TextArea
            ref={inputRef}
            aria-label={`Message ${ASSISTANT_NAME}`}
            placeholder="Ask me where to go or how to do something"
            autoSize={{ minRows: 1, maxRows: 4 }}
            maxLength={MAX_CHARS}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void send(text)
              }
            }}
          />
          <Button type="primary" htmlType="submit" icon={<SendOutlined />} aria-label="Send" loading={busy} disabled={!text.trim()} />
        </form>
      </section>
    </Drawer>
  )
}
