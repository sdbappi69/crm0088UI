import { describe, expect, it } from 'vitest'
import { assertDeployableBuild, deployEnvProblems, LOCAL_MODES } from './deployGuard'

const azureDemo = {
  VITE_USE_MOCKS: 'false',
  VITE_MOCK_FALLBACK: 'false',
  VITE_AUTH_PROVIDER: 'mock',
  VITE_PLATFORM_AUTH: 'easyauth',
  VITE_DEMO_BANNER: 'true',
}

describe('deploy guard', () => {
  it('allows the Azure demo build: mock sign-in behind Easy Auth, real API', () => {
    expect(deployEnvProblems('azure-demo', azureDemo)).toEqual([])
    expect(() => assertDeployableBuild('azure-demo', azureDemo)).not.toThrow()
  })

  it('allows an Entra build against the API', () => {
    expect(deployEnvProblems('production', { VITE_USE_MOCKS: 'false', VITE_AUTH_PROVIDER: 'entra' })).toEqual([])
  })

  it('refuses mock sign-in without Easy Auth in any deployable mode', () => {
    for (const env of [{ ...azureDemo, VITE_PLATFORM_AUTH: undefined }, { ...azureDemo, VITE_PLATFORM_AUTH: 'none' }, { VITE_USE_MOCKS: 'false' }]) {
      const problems = deployEnvProblems('production', env)
      expect(problems).toHaveLength(1)
      expect(problems[0]).toContain('VITE_PLATFORM_AUTH')
    }
  })

  it('refuses the mock API in a deployable build, set or by default', () => {
    expect(deployEnvProblems('azure-demo', { ...azureDemo, VITE_USE_MOCKS: 'true' })[0]).toContain('VITE_USE_MOCKS')
    expect(deployEnvProblems('production', { VITE_AUTH_PROVIDER: 'entra' })[0]).toContain('unset, defaults to true')
  })

  it('lists every problem in one error', () => {
    expect(() => assertDeployableBuild('production', {})).toThrow(/Refusing to build mode 'production'[\s\S]*VITE_PLATFORM_AUTH[\s\S]*VITE_USE_MOCKS/)
  })

  it('leaves the explicit local modes alone (dev server, unit tests, Playwright e2e, the mock demo)', () => {
    expect(LOCAL_MODES).toEqual(['development', 'test', 'e2e', 'mock-demo'])
    for (const mode of LOCAL_MODES) expect(deployEnvProblems(mode, { VITE_USE_MOCKS: 'true', VITE_AUTH_PROVIDER: 'mock' })).toEqual([])
  })
})
