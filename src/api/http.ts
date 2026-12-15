import { env } from '../config/env'
import { isLiveRoute } from './liveRoutes'
import { isMicrosoftSessionProblem, redirectToMicrosoftLogin } from '../auth/easyAuth'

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
  // Easy Auth answers an expired session with 401 instead of a redirect fetch cannot follow.
  if (env.platformAuth === 'easyauth') headers['X-Requested-With'] = 'XMLHttpRequest'
  return headers
}

/* ---------- Azure App Service Authentication (VITE_PLATFORM_AUTH=easyauth) ---------- */
const sameOriginApi = () => env.apiBaseUrl.startsWith('/') && !env.apiBaseUrl.startsWith('//')

/** A same-origin API call that failed at the network level: behind Easy Auth that is a swallowed 302 to Microsoft. */
function onNetworkFailure(e: unknown) {
  if (env.platformAuth === 'easyauth' && sameOriginApi() && e instanceof TypeError) redirectToMicrosoftLogin()
}

/** A 401 without the API's own persona problem: the Microsoft session expired. Other modes are unchanged. */
function onProblem(err: ApiError) {
  if (env.platformAuth === 'easyauth' && isMicrosoftSessionProblem(err.status, err.type)) redirectToMicrosoftLogin()
}

async function send(path: string, init: RequestInit): Promise<Response> {
  let res: Response
  try {
    res = await fetch(`${env.apiBaseUrl}${path}`, init)
  } catch (e) {
    onNetworkFailure(e)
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
  if (!res.ok) {
    const err = await problemError(res)
    onProblem(err)
    throw err
  }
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
 * Dev-only, opt-in hook for the e2e privacy checks: when a test sets window.__crm0088Requests = [], every API
 * call is appended (method, path, JSON body). The body of PUT /settings/ai/key is never recorded.
 */
function recordForTests(method: HttpMethod, path: string, body: unknown) {
  if (!(import.meta.env.DEV || import.meta.env.VITE_E2E_HOOKS === 'true')) return
  const log = (window as unknown as { __crm0088Requests?: { method: string; path: string; body?: string }[] }).__crm0088Requests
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

/** A file answer from the mock server (src/mocks/server.ts BinaryResult): passed through untouched. */
interface MockBinary {
  blob: Blob
  fileName: string
  contentType: string
}
const isBinary = (x: unknown): x is MockBinary => !!x && typeof x === 'object' && (x as MockBinary).blob instanceof Blob

/** multipart/form-data upload of one file (Spring: @RequestParam("file") MultipartFile file). */
export function upload<T>(path: string, file: File, fields: Record<string, string> = {}): Promise<T> {
  return uploadFiles<T>(path, [file], fields, { field: 'file' })
}

export interface UploadOptions {
  /** Form field name for the files: "files" (repeated) for POST /documents, "file" for single uploads. */
  field?: string
  /** 0 to 1 for the whole request. */
  onProgress?: (fraction: number) => void
  signal?: AbortSignal
}

/**
 * multipart/form-data upload of several files with progress (XMLHttpRequest, because fetch has no upload
 * progress). In mock mode the File objects go to the mock handler as they are, with synthetic progress.
 */
export function uploadFiles<T>(path: string, files: File[], fields: Record<string, string | undefined | null> = {}, opts: UploadOptions = {}): Promise<T> {
  return watched(path, async () => {
    const field = opts.field ?? 'files'
    const clean = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined && v !== null && v !== '')) as Record<string, string>
    recordForTests('POST', path, { files: files.map((f) => f.name), ...clean })
    const t = transportFor('POST', path)
    if (t === 'unavailable') unavailable('POST', path)
    if (t === 'mock') {
      opts.onProgress?.(0.3)
      const res = await mock<T>('POST', path, { ...clean, [field]: files })
      opts.onProgress?.(1)
      return res
    }
    const form = new FormData()
    files.forEach((f) => form.append(field, f, f.name))
    Object.entries(clean).forEach(([k, v]) => form.append(k, v))
    const headers = await baseHeaders('application/json')
    return new Promise<T>((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', `${env.apiBaseUrl}${path}`)
      Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v))
      xhr.upload.onprogress = (e) => e.lengthComputable && opts.onProgress?.(e.loaded / e.total)
      xhr.onerror = () => {
        onNetworkFailure(new TypeError('Network request failed'))
        setReachable(false)
        reject(new ApiError(0, `Cannot reach the API at ${env.apiBaseUrl}.`, undefined, { network: true }))
      }
      xhr.onload = async () => {
        setReachable(true)
        const res = new Response(xhr.responseText, { status: xhr.status, headers: { 'Content-Type': xhr.getResponseHeader('Content-Type') ?? '' } })
        if (!res.ok) {
          const err = await problemError(res)
          onProblem(err)
          return reject(err)
        }
        resolve((xhr.responseText ? JSON.parse(xhr.responseText) : undefined) as T)
      }
      opts.signal?.addEventListener('abort', () => xhr.abort())
      xhr.send(form)
    })
  })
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

/** GET (or POST with a JSON body) a file. The mock API answers with a BinaryResult for the same route. */
export async function download(path: string, fallbackName: string, opts: { query?: Query; method?: HttpMethod; body?: unknown } = {}): Promise<{ blob: Blob; fileName: string }> {
  return watched(path, async () => {
    const method = opts.method ?? 'GET'
    recordForTests(method, path, opts.body)
    const t = transportFor(method, path)
    if (t === 'mock') {
      const r = await mock<MockBinary | { fileName?: string; content: string; contentType?: string }>(method, path, opts.body, opts.query)
      if (isBinary(r)) return { blob: r.blob, fileName: r.fileName || fallbackName }
      return { blob: new Blob([r.content], { type: r.contentType ?? 'text/plain' }), fileName: r.fileName ?? fallbackName }
    }
    if (t === 'unavailable') unavailable(method, path)
    const headers = await baseHeaders('*/*')
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
    const res = await send(`${path}${buildQuery(opts.query)}`, { method, headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined })
    return { blob: await res.blob(), fileName: fileNameFrom(res.headers.get('Content-Disposition'), fallbackName) }
  })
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
  uploadFiles,
  download,
}
export { isLiveRoute } from './liveRoutes'

// Dev and e2e only: lets privacy tests call the API as the signed-in user, for example to prove a client gets 404
// for an internal document id. Never in a production build without VITE_E2E_HOOKS.
if ((import.meta.env.DEV || import.meta.env.VITE_E2E_HOOKS === 'true') && typeof window !== 'undefined') (window as Window & { __crm0088Http?: typeof http }).__crm0088Http = http
