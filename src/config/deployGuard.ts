/**
 * Build-time deploy guard, called by vite.config.ts for every `vite build`. Mock sign-in trusts any email, so a
 * build meant for a server must never contain it unless Azure App Service Authentication ("Easy Auth") guards the
 * whole site (VITE_PLATFORM_AUTH=easyauth, the Azure demo). The mock API (VITE_USE_MOCKS) never ships to a server.
 *
 * Exempt: the explicit local modes below. `development` and `test` are Vite's own; `e2e` is the Playwright
 * build (playwright.config.ts); `mock-demo` is the self-contained mock demo (`npm run build:mock-demo`, no backend,
 * every answer from the in-browser mock store).
 *
 * Pure (no Node or browser APIs) so the unit test and the Vite config share it.
 */
export const LOCAL_MODES = ['development', 'test', 'e2e', 'mock-demo'] as const

type Env = Record<string, string | undefined>

/** Every problem with this build's settings; empty when it may be deployed. */
export function deployEnvProblems(mode: string, env: Env): string[] {
  if ((LOCAL_MODES as readonly string[]).includes(mode)) return []
  const problems: string[] = []
  // Same defaults as src/config/env.ts: no VITE_AUTH_PROVIDER means mock, no VITE_USE_MOCKS means mocks on.
  const mockSignIn = env.VITE_AUTH_PROVIDER !== 'entra'
  const easyAuth = env.VITE_PLATFORM_AUTH === 'easyauth'
  if (mockSignIn && !easyAuth) {
    problems.push(
      `VITE_AUTH_PROVIDER is mock (any email signs in) but VITE_PLATFORM_AUTH is '${env.VITE_PLATFORM_AUTH ?? ''}'. ` +
        'A deployable build needs VITE_AUTH_PROVIDER=entra, or VITE_PLATFORM_AUTH=easyauth behind Azure App Service Authentication (npm run build:azure-demo).',
    )
  }
  if (env.VITE_USE_MOCKS !== 'false') {
    problems.push(
      `VITE_USE_MOCKS is '${env.VITE_USE_MOCKS ?? '(unset, defaults to true)'}'. A deployable build must call the API (VITE_USE_MOCKS=false); ` +
        'for a self-contained mock demo use npm run build:mock-demo.',
    )
  }
  return problems
}

/** Throws one readable error listing every problem (the build stops). */
export function assertDeployableBuild(mode: string, env: Env): void {
  const problems = deployEnvProblems(mode, env)
  if (problems.length) {
    throw new Error(`Refusing to build mode '${mode}':\n  - ${problems.join('\n  - ')}`)
  }
}
