import { afterEach, describe, expect, it, vi } from 'vitest'

/** http.ts with the Azure demo settings, the Easy Auth redirect replaced by a spy. */
async function loadHttp(platformAuth: 'easyauth' | 'none') {
  vi.resetModules()
  vi.stubEnv('VITE_USE_MOCKS', 'false')
  vi.stubEnv('VITE_MOCK_FALLBACK', 'false')
  vi.stubEnv('VITE_API_BASE_URL', '/api')
  vi.stubEnv('VITE_AUTH_PROVIDER', 'mock')
  vi.stubEnv('VITE_PLATFORM_AUTH', platformAuth)
  const redirect = vi.fn(() => true)
  vi.doMock('../auth/easyAuth', async (orig) => ({ ...(await orig<typeof import('../auth/easyAuth')>()), redirectToMicrosoftLogin: redirect }))
  const http = await import('./http')
  return { http, redirect }
}

const problem = (status: number, type?: string) =>
  new Response(JSON.stringify({ type, title: 'Unauthorized', status, detail: 'x' }), { status, headers: { 'Content-Type': 'application/problem+json' } })

describe('http behind Easy Auth', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.doUnmock('../auth/easyAuth')
  })

  it('sends X-Requested-With so an expired session is a 401, not a redirect', async () => {
    const { http } = await loadHttp('easyauth')
    const fetchSpy = vi.fn(async () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchSpy)
    await http.http.get('/me')
    const init = (fetchSpy.mock.calls[0] as unknown as [string, RequestInit])[1]
    expect((init.headers as Record<string, string>)['X-Requested-With']).toBe('XMLHttpRequest')
  })

  it('goes to the Microsoft sign-in on the platform 401, a bare 401 and a swallowed redirect', async () => {
    const { http, redirect } = await loadHttp('easyauth')
    vi.stubGlobal('fetch', vi.fn(async () => problem(401, '/problems/platform-sign-in-required')))
    await expect(http.http.get('/me')).rejects.toMatchObject({ status: 401 })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })))
    await expect(http.http.get('/me')).rejects.toMatchObject({ status: 401 })
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    await expect(http.http.get('/me')).rejects.toMatchObject({ network: true })
    expect(redirect).toHaveBeenCalledTimes(3)
  })

  it('keeps the persona 401 in the app (pick a persona again), no Microsoft redirect', async () => {
    const { http, redirect } = await loadHttp('easyauth')
    vi.stubGlobal('fetch', vi.fn(async () => problem(401, '/problems/unauthorized')))
    await expect(http.http.get('/me')).rejects.toMatchObject({ status: 401, type: '/problems/unauthorized' })
    expect(redirect).not.toHaveBeenCalled()
  })

  it('changes nothing in other modes', async () => {
    const { http, redirect } = await loadHttp('none')
    const fetchSpy = vi.fn(async () => new Response('', { status: 401 }))
    vi.stubGlobal('fetch', fetchSpy)
    await expect(http.http.get('/me')).rejects.toMatchObject({ status: 401 })
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    await expect(http.http.get('/me')).rejects.toMatchObject({ network: true })
    expect(redirect).not.toHaveBeenCalled()
    const init = (fetchSpy.mock.calls[0] as unknown as [string, RequestInit])[1]
    expect((init.headers as Record<string, string>)['X-Requested-With']).toBeUndefined()
  })
})
