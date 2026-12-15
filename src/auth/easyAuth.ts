import { key } from '../config/storageKeys'

/**
 * Azure App Service Authentication ("Easy Auth", Microsoft Entra ID) in front of the whole site (VITE_PLATFORM_AUTH=
 * easyauth, the Azure demo). Every visitor signed in with Microsoft before the app loaded; this module handles what
 * the app sees of that session. Endpoints (learn.microsoft.com/azure/app-service/configure-authentication-customize-sign-in-out):
 *   sign in   /.auth/login/aad?post_login_redirect_uri=<path>
 *   sign out  /.auth/logout?post_logout_redirect_uri=/
 *   who       GET /.auth/me (needs the token store; a JSON array with user_id and user_claims)
 *
 * An expired session answers an API call with a redirect to login.microsoftonline.com, which fetch cannot follow
 * across origins (a TypeError), or with 401 when the request says X-Requested-With: XMLHttpRequest. Either way the page
 * goes to the Microsoft sign-in and comes back to where it was. At most once per 30 seconds, so a broken setup never
 * loops.
 */
export const LOGIN_PATH = '/.auth/login/aad'
export const LOGOUT_PATH = '/.auth/logout'
export const ME_PATH = '/.auth/me'
/** The API's own 401 when the Easy Auth principal header is missing (PlatformPrincipalFilter). */
export const PLATFORM_PROBLEM = '/problems/platform-sign-in-required'
export const REDIRECT_GUARD_KEY = key('easyauth.redirectAt')
export const REDIRECT_GUARD_MS = 30_000

/** Microsoft sign-in that returns to `returnTo` (a same-site path, for example the current path and query). */
export function loginUrl(returnTo: string): string {
  const path = returnTo.startsWith('/') && !returnTo.startsWith('//') ? returnTo : '/'
  return `${LOGIN_PATH}?post_login_redirect_uri=${encodeURIComponent(path)}`
}

export function logoutUrl(): string {
  return `${LOGOUT_PATH}?post_logout_redirect_uri=${encodeURIComponent('/')}`
}

/**
 * True when an API 401 means the Microsoft session is gone: the API's platform problem, or a 401 that is not one of
 * the API's own ProblemDetails (Easy Auth answers with no problem type). The API's persona 401
 * (/problems/unauthorized: no or unknown X-User-Email) keeps its normal handling: the person is still signed in with
 * Microsoft and only picks a persona again.
 */
export function isMicrosoftSessionProblem(status: number, problemType: string | undefined): boolean {
  if (status !== 401) return false
  return !problemType || problemType === PLATFORM_PROBLEM
}

interface RedirectDeps {
  now: () => number
  storage: Pick<Storage, 'getItem' | 'setItem'>
  currentPath: () => string
  navigate: (url: string) => void
}

const browserDeps = (): RedirectDeps => ({
  now: () => Date.now(),
  storage: sessionStorage,
  currentPath: () => `${window.location.pathname}${window.location.search}`,
  navigate: (url) => window.location.assign(url),
})

/**
 * Full-page navigation to the Microsoft sign-in, back to the current page afterwards. Returns false (and does
 * nothing) when it already happened in the last 30 seconds.
 */
export function redirectToMicrosoftLogin(deps: RedirectDeps = browserDeps()): boolean {
  const now = deps.now()
  const last = Number(deps.storage.getItem(REDIRECT_GUARD_KEY))
  if (Number.isFinite(last) && last > 0 && now - last < REDIRECT_GUARD_MS) return false
  deps.storage.setItem(REDIRECT_GUARD_KEY, String(now))
  deps.navigate(loginUrl(deps.currentPath()))
  return true
}

/* ---------- GET /.auth/me ---------- */

interface Claim {
  typ?: string
  val?: string
}
interface MeEntry {
  user_id?: string
  provider_name?: string
  user_claims?: Claim[]
}

const EMAIL_CLAIMS = ['email', 'preferred_username', 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress', 'upn']

/** The Microsoft account's email from a /.auth/me answer, or null. */
export function emailFromMe(body: unknown): string | null {
  const entry = (Array.isArray(body) ? body[0] : null) as MeEntry | null
  if (!entry) return null
  const claims = Array.isArray(entry.user_claims) ? entry.user_claims : []
  for (const typ of EMAIL_CLAIMS) {
    const val = claims.find((c) => c?.typ === typ && typeof c.val === 'string' && c.val.trim())?.val
    if (val) return val.trim()
  }
  return typeof entry.user_id === 'string' && entry.user_id.trim() ? entry.user_id.trim() : null
}

/** Who is signed in with Microsoft (null when unknown). Never throws: the menu simply shows nothing. */
export async function fetchMicrosoftAccount(fetcher: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await fetcher(ME_PATH, { headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' })
    if (!res.ok) return null
    return emailFromMe(await res.json())
  } catch {
    return null
  }
}

/** TanStack Query options: called once per page load, no retry. */
export const microsoftAccountQuery = {
  queryKey: ['easyauth', 'me'] as const,
  queryFn: () => fetchMicrosoftAccount(),
  retry: false,
  staleTime: Infinity,
  gcTime: Infinity,
}
