import { afterEach, describe, expect, it, vi } from 'vitest'

async function loadEnv(vars: Record<string, string>) {
  vi.resetModules()
  for (const [k, v] of Object.entries(vars)) vi.stubEnv(k, v)
  return (await import('./env')).env
}

describe('env: platform auth and demo banner', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('defaults to no platform auth and no banner', async () => {
    const env = await loadEnv({ VITE_PLATFORM_AUTH: '', VITE_DEMO_BANNER: '' })
    expect(env.platformAuth).toBe('none')
    expect(env.demoBanner).toBe(false)
  })

  it('reads the Azure demo settings', async () => {
    const env = await loadEnv({ VITE_PLATFORM_AUTH: 'easyauth', VITE_DEMO_BANNER: 'true', VITE_AUTH_PROVIDER: 'mock', VITE_USE_MOCKS: 'false' })
    expect(env.platformAuth).toBe('easyauth')
    expect(env.demoBanner).toBe(true)
    expect(env.authProvider).toBe('mock')
    expect(env.useMocks).toBe(false)
  })

  it('treats unknown values as off', async () => {
    const env = await loadEnv({ VITE_PLATFORM_AUTH: 'EasyAuth', VITE_DEMO_BANNER: 'yes' })
    expect(env.platformAuth).toBe('none')
    expect(env.demoBanner).toBe(false)
  })
})
