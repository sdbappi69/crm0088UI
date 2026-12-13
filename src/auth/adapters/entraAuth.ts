/**
 * Microsoft Entra External ID adapter (production identity).
 *
 * Azure setup (free tier covers small apps):
 *   1. Create an external tenant (Entra admin center > External Identities).
 *   2. Create a "Sign up and sign in" user flow with Email + password. Collect "Display name".
 *   3. App registration for this SPA: platform "Single-page application",
 *      redirect URIs http://localhost:5173 and your Azure Static Web Apps URL.
 *   4. App registration for the Spring Boot API: expose scope "access_as_user".
 *      Grant the SPA permission to that scope.
 *   5. Associate the SPA app with the user flow.
 *   6. Set VITE_AUTH_PROVIDER=entra, VITE_ENTRA_CLIENT_ID, VITE_ENTRA_AUTHORITY, VITE_ENTRA_API_SCOPE.
 *
 * The Spring Boot API validates the access token (spring-boot-starter-oauth2-resource-server)
 * and maps the token's "oid" claim to our users collection. Tenant membership lives in MongoDB,
 * not in Entra, so one Entra tenant serves every customer workspace.
 *
 * This file is loaded only when VITE_AUTH_PROVIDER=entra (dynamic import), so it does not
 * add to the demo bundle.
 */
import {
  BrowserCacheLocation,
  createStandardPublicClientApplication,
  InteractionRequiredAuthError,
  type AccountInfo,
  type IPublicClientApplication,
} from '@azure/msal-browser'
import { env } from '../../config/env'
import type { AuthAdapter, AuthUser } from '../types'

let pca: IPublicClientApplication | null = null

async function client() {
  if (pca) return pca
  pca = await createStandardPublicClientApplication({
    auth: {
      clientId: env.entra.clientId,
      authority: env.entra.authority,
      redirectUri: window.location.origin,
      postLogoutRedirectUri: window.location.origin,
    },
    cache: { cacheLocation: BrowserCacheLocation.LocalStorage },
  })
  return pca
}

const scopes = () => ['openid', 'profile', 'offline_access', ...(env.entra.apiScope ? [env.entra.apiScope] : [])]

function toUser(a: AccountInfo): AuthUser {
  return { id: a.localAccountId || a.homeAccountId, name: a.name || a.username, email: a.username }
}

export const entraAuthAdapter: AuthAdapter = {
  kind: 'entra',
  interaction: 'redirect',

  async init() {
    const app = await client()
    const result = await app.handleRedirectPromise()
    if (result?.account) app.setActiveAccount(result.account)
    const account = app.getActiveAccount() ?? app.getAllAccounts()[0]
    if (account) {
      app.setActiveAccount(account)
      return toUser(account)
    }
    return null
  },

  async signIn() {
    const app = await client()
    await app.loginRedirect({ scopes: scopes() })
    return null // browser navigates away
  },

  async signUp() {
    const app = await client()
    // prompt=create opens the sign-up page of the External ID user flow directly
    await app.loginRedirect({ scopes: scopes(), prompt: 'create' })
    return null
  },

  async resetPassword() {
    // Self-service password reset is part of the External ID sign-in page ("Forgot password?").
    const app = await client()
    await app.loginRedirect({ scopes: scopes() })
  },

  async signOut() {
    const app = await client()
    await app.logoutRedirect({ account: app.getActiveAccount() ?? undefined })
  },

  async getAccessToken() {
    if (!env.entra.apiScope) return null
    const app = await client()
    const account = app.getActiveAccount()
    if (!account) return null
    try {
      const res = await app.acquireTokenSilent({ scopes: [env.entra.apiScope], account })
      return res.accessToken
    } catch (e) {
      if (e instanceof InteractionRequiredAuthError) {
        await app.acquireTokenRedirect({ scopes: [env.entra.apiScope], account })
      }
      throw e
    }
  },
}
