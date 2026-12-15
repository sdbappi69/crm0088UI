import { describe, expect, it, vi } from 'vitest'
import { emailFromMe, fetchMicrosoftAccount, isMicrosoftSessionProblem, loginUrl, logoutUrl, redirectToMicrosoftLogin, REDIRECT_GUARD_KEY } from './easyAuth'

function deps(now: number, storage: Storage = new (sessionStorage.constructor as { new (): Storage })()) {
  const navigate = vi.fn<(url: string) => void>()
  return { now: () => now, storage, currentPath: () => '/clients/42?tab=documents', navigate }
}

describe('Easy Auth', () => {
  it('builds the sign-in and sign-out URLs with a same-site return path', () => {
    expect(loginUrl('/clients/42?tab=documents')).toBe('/.auth/login/aad?post_login_redirect_uri=%2Fclients%2F42%3Ftab%3Ddocuments')
    expect(loginUrl('https://evil.example/x')).toBe('/.auth/login/aad?post_login_redirect_uri=%2F')
    expect(loginUrl('//evil.example')).toBe('/.auth/login/aad?post_login_redirect_uri=%2F')
    expect(logoutUrl()).toBe('/.auth/logout?post_logout_redirect_uri=%2F')
  })

  it('treats the platform 401 and a bare 401 as an expired Microsoft session, never the persona 401', () => {
    expect(isMicrosoftSessionProblem(401, undefined)).toBe(true)
    expect(isMicrosoftSessionProblem(401, '/problems/platform-sign-in-required')).toBe(true)
    expect(isMicrosoftSessionProblem(401, '/problems/unauthorized')).toBe(false)
    expect(isMicrosoftSessionProblem(403, undefined)).toBe(false)
  })

  it('redirects to the Microsoft sign-in at most once per 30 seconds', () => {
    sessionStorage.clear()
    const first = deps(1_000_000, sessionStorage)
    expect(redirectToMicrosoftLogin(first)).toBe(true)
    expect(first.navigate).toHaveBeenCalledWith('/.auth/login/aad?post_login_redirect_uri=%2Fclients%2F42%3Ftab%3Ddocuments')
    expect(sessionStorage.getItem(REDIRECT_GUARD_KEY)).toBe('1000000')

    const again = deps(1_000_000 + 29_999, sessionStorage)
    expect(redirectToMicrosoftLogin(again)).toBe(false)
    expect(again.navigate).not.toHaveBeenCalled()

    const later = deps(1_000_000 + 30_000, sessionStorage)
    expect(redirectToMicrosoftLogin(later)).toBe(true)
    expect(later.navigate).toHaveBeenCalledOnce()
  })

  it('reads the Microsoft email from /.auth/me', () => {
    const claims = (list: [string, string][]) => [{ user_id: 'uid@contoso.example', provider_name: 'aad', user_claims: list.map(([typ, val]) => ({ typ, val })) }]
    expect(emailFromMe(claims([['name', 'Vic'], ['preferred_username', 'vic@contoso.example']]))).toBe('vic@contoso.example')
    expect(emailFromMe(claims([['preferred_username', 'p@contoso.example'], ['email', 'e@contoso.example']]))).toBe('e@contoso.example')
    expect(emailFromMe(claims([]))).toBe('uid@contoso.example')
    expect(emailFromMe([])).toBeNull()
    expect(emailFromMe({ not: 'an array' })).toBeNull()
  })

  it('never throws when /.auth/me is missing or broken', async () => {
    expect(await fetchMicrosoftAccount(vi.fn(async () => new Response('nope', { status: 404 })) as typeof fetch)).toBeNull()
    expect(await fetchMicrosoftAccount(vi.fn(async () => Promise.reject(new TypeError('offline'))) as typeof fetch)).toBeNull()
    const ok = vi.fn(async () => new Response(JSON.stringify([{ user_id: 'a@b.example', user_claims: [] }]), { status: 200 }))
    expect(await fetchMicrosoftAccount(ok as typeof fetch)).toBe('a@b.example')
    expect(ok).toHaveBeenCalledWith('/.auth/me', expect.objectContaining({ headers: expect.objectContaining({ 'X-Requested-With': 'XMLHttpRequest' }) }))
  })
})
