import { env } from '../config/env'
import { isLiveRoute } from './liveRoutes'

/**
 * Single entry point for every backend call.
 *
 * - Mock mode (VITE_USE_MOCKS=true): every request is answered by src/mocks/handlers.ts.
 * - Live mode (VITE_USE_MOCKS=false): routes listed in liveRoutes.ts go to the Spring Boot API at
 *   VITE_API_BASE_URL. Routes the backend does not have yet fall back to the mock API while
 *   VITE_MOCK_FALLBACK is not 'false' (otherwise they fail with 501).
 *
 * The mock module is loaded lazily, so it is not downloaded when nothing needs it.
 * Screens never call fetch directly; they use the functions in endpoints.ts through the hooks.
 */

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
export type Query = Record<string, string | number | boolean | undefined | null>

export class ApiError extends Error {
  status: number
  /** RFC 9457 title, for example "Validation failed" or "Conflict". */
  title?: string
  /** RFC 9457 type, for example "/problems/ai-limit". */
  type?: string
  /** The Retry-After response header, when the server sent one (seconds or an HTTP date). */
  retryAfter?: string
  /** The ProblemDetail "errors" list: "field: message" for 400 validation, details for 409. */
  errors: string[]
  /** true when the API could not be reached at all (status 0). */
  network: boolean
  details?: unknown
  constructor(status: number, message: string, details?: unknown, opts: { title?: string; type?: string; retryAfter?: string; errors?: string[]; network?: boolean } = {}) {
    super(message)
    this.status = status
    this.details = details
    this.title = opts.title
    this.type = opts.type
    this.retryAfter = opts.retryAfter
    this.errors = opts.errors ?? []
    this.network = opts.network ?? false
  }
}

export type Transport = 'mock' | 'live' | 'unavailable'

/** AI endpoints. In live mode they never fall back to mock answers, because made-up AI output looks real. */
const AI_PATH = /^\/(ai|settings\/ai)(\/|\?|$)/

/** Where a request goes in the current configuration. */
export function transportFor(method: HttpMethod, path: string): Transport {
  if (env.useMocks) return 'mock'
  if (isLiveRoute(method, path)) return 'live'
  if (AI_PATH.test(path)) return 'unavailable'
  // Routes the backend does not have: the mock store answers (fallback data, and demo actions while
  // VITE_DEMO_FEATURES is on). These never reach the backend, so a demo action cannot change real data.
  return env.mockFallback || env.demoFeatures ? 'mock' : 'unavailable'
}

type TokenProvider = () => Promise<string | null>

const context: { tokenProvider: TokenProvider; tenantId: string | null; userEmail: string | null } = {
  tokenProvider: async () => null,
  tenantId: null,
  userEmail: null,
}

export function setTokenProvider(fn: TokenProvider) {
  context.tokenProvider = fn
}

export function setTenantId(tenantId: string | null) {
  context.tenantId = tenantId
}

/** Local backend identity (X-User-Email). Only sent with the mock auth provider, never with Entra. */
export function setUserEmail(email: string | null) {
  context.userEmail = email
}

/* ---------- API reachability (drives the "cannot reach the API" banner) ---------- */
type NetworkListener = (reachable: boolean) => void
const networkListeners = new Set<NetworkListener>()
let reachable = true

export function onNetworkStatus(fn: NetworkListener) {
  networkListeners.add(fn)
  return () => {
    networkListeners.delete(fn)
  }
}

function setReachable(next: boolean) {
  if (next === reachable) return
  reachable = next
  networkListeners.forEach((fn) => fn(next))
}

function buildQuery(query?: Query): string {
  if (!query) return ''
  const params = new URLSearchParams()
  Object.entries(query).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v))
  })
  const s = params.toString()
  return s ? `?${s}` : ''
}

async function baseHeaders(accept: string): Promise<Record<string, string>> {
  const headers: Record<string, string> = { Accept: accept }
  const token = await context.tokenProvider()
  if (token) headers.Authorization = `Bearer ${token}`
  if (context.tenantId) headers['X-Tenant-Id'] = context.tenantId
  if (env.authProvider === 'mock' && context.userEmail) headers['X-User-Email'] = context.userEmail
  return headers
}

async function send(path: string, init: RequestInit): Promise<Response> {
  let res: Response
  try {
    res = await fetch(`${env.apiBaseUrl}${path}`, init)
  } catch (e) {
    setReachable(false)
    throw new ApiError(0, `Cannot reach the API at ${env.apiBaseUrl}.`, e, { network: true })
  }
  // The Vite proxy answers 502/503/504 when the backend is not running. The backend itself also uses 502 and 503
  // for AI problems (ai-unavailable, ai-not-configured), always with a JSON problem body, so those are not outages.
  const problemBody = /json/i.test(res.headers.get('Content-Type') ?? '')
  if ((res.status === 502 || res.status === 503 || res.status === 504) && !problemBody) {
    setReachable(false)
    throw new ApiError(0, `Cannot reach the API at ${env.apiBaseUrl}.`, undefined, { network: true })
  }
  setReachable(true)
  if (!res.ok) throw await problemError(res)
  return res
}

/** Spring Boot ProblemDetail (RFC 9457): { type, title, status, detail, instance, errors? }. */
async function problemError(res: Response): Promise<ApiError> {
  let problem: { type?: string; title?: string; detail?: string; errors?: unknown } | undefined
  try {
    const text = await res.text()
    problem = text ? JSON.parse(text) : undefined
  } catch {
    /* not JSON */
  }
  const errors = Array.isArray(problem?.errors) ? problem!.errors.map(String) : []
  return new ApiError(res.status, problem?.detail ?? problem?.title ?? res.statusText, problem, { title: problem?.title, type: problem?.type, retryAfter: res.headers.get('Retry-After') ?? undefined, errors })
}

function unavailable(method: HttpMethod, path: string): never {
  throw new ApiError(501, 'Not available yet', { method, path })
}

async function mock<T>(method: HttpMethod, path: string, body: unknown, query?: Query): Promise<T> {
  const { handleMockRequest } = await import('../mocks/handlers')
  return handleMockRequest<T>(method, path, { body, query: query ?? {} })
}

/**
 * Dev-only, opt-in hook for the e2e privacy checks: when a test sets window.__tax0088Requests = [], every API
 * call is appended (method, path, JSON body). The body of PUT /settings/ai/key is never recorded.
 */
function recordForTests(method: HttpMethod, path: string, body: unknown) {
  if (!import.meta.env.DEV) return
  const log = (window as unknown as { __tax0088Requests?: { method: string; path: string; body?: string }[] }).__tax0088Requests
  if (!log) return
  const secret = method === 'PUT' && path.startsWith('/settings/ai/key')
  log.push({ method, path, body: body === undefined ? undefined : secret ? '[not recorded]' : JSON.stringify(body) })
}

/* ---------- API problems (lets the app react to AI problems from any call) ---------- */
type ProblemListener = (err: ApiError, path: string) => void
const problemListeners = new Set<ProblemListener>()

/** Called with every ApiError (live or mock), for example to refetch the AI status after ai-not-configured. */
export function onApiProblem(fn: ProblemListener) {
  problemListeners.add(fn)
  return () => {
    problemListeners.delete(fn)
  }
}

async function watched<T>(path: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (e) {
    if (e instanceof ApiError) problemListeners.forEach((fn) => fn(e, path))
    throw e
  }
}

export function request<T>(method: HttpMethod, path: string, options: { body?: unknown; query?: Query } = {}): Promise<T> {
  return watched(path, () => requestRaw<T>(method, path, options))
}

async function requestRaw<T>(method: HttpMethod, path: string, options: { body?: unknown; query?: Query } = {}): Promise<T> {
  const { body, query } = options
  recordForTests(method, path, body)
  const t = transportFor(method, path)
  if (t === 'mock') return mock<T>(method, path, body, query)
  if (t === 'unavailable') unavailable(method, path)

  const headers = await baseHeaders('application/json')
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await send(`${path}${buildQuery(query)}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  if (res.status === 204) return undefined as T
  const text = await res.text()
  return (text ? JSON.parse(text) : undefined) as T
}

/** multipart/form-data upload (Spring: @RequestParam("file") MultipartFile file). */
export function upload<T>(path: string, file: File, fields: Record<string, string> = {}): Promise<T> {
  return watched(path, () => uploadRaw<T>(path, file, fields))
}

async function uploadRaw<T>(path: string, file: File, fields: Record<string, string>): Promise<T> {
  const t = transportFor('POST', path)
  if (t === 'mock') return mock<T>('POST', path, { fileName: file.name, size: file.size, file, ...fields })
  if (t === 'unavailable') unavailable('POST', path)

  const form = new FormData()
  form.append('file', file)
  Object.entries(fields).forEach(([k, v]) => form.append(k, v))
  const res = await send(path, { method: 'POST', headers: await baseHeaders('application/json'), body: form })
  return (await res.json()) as T
}

/** File name from Content-Disposition (RFC 6266 filename* first, then filename). */
export function fileNameFrom(disposition: string | null, fallback: string): string {
  if (!disposition) return fallback
  const star = disposition.match(/filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i)
  if (star) {
    try {
      return decodeURIComponent(star[1].trim().replace(/^"|"$/g, ''))
    } catch {
      /* fall through */
    }
  }
  const plain = disposition.match(/filename\s*=\s*"?([^";]+)"?/i)
  return plain ? plain[1].trim() : fallback
}

/** GET a file. The mock API answers { fileName, content } for the same route. */
export async function download(path: string, fallbackName: string): Promise<{ blob: Blob; fileName: string }> {
  const t = transportFor('GET', path)
  if (t === 'mock') {
    const r = await mock<{ fileName?: string; content: string; contentType?: string }>('GET', path, undefined)
    return { blob: new Blob([r.content], { type: r.contentType ?? 'text/plain' }), fileName: r.fileName ?? fallbackName }
  }
  if (t === 'unavailable') unavailable('GET', path)
  const res = await send(path, { method: 'GET', headers: await baseHeaders('*/*') })
  return { blob: await res.blob(), fileName: fileNameFrom(res.headers.get('Content-Disposition'), fallbackName) }
}

/** Save a Blob through the browser's download prompt. */
export function saveBlob(blob: Blob, fileName: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export const http = {
  get: <T>(path: string, query?: Query) => request<T>('GET', path, { query }),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, { body }),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, { body }),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, { body }),
  delete: <T>(path: string) => request<T>('DELETE', path),
  upload,
  download,
}
export { isLiveRoute } from './liveRoutes'
