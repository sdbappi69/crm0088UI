/**
 * Identity is pluggable. The app only talks to AuthAdapter, so swapping the demo login
 * for Microsoft Entra External ID is a config change (VITE_AUTH_PROVIDER=entra).
 *
 * Self sign-up has two parts:
 *   1. Identity: create the user account (email + password, verification). Entra's
 *      sign-up user flow does this in production; the mock adapter fakes it.
 *   2. Tenant onboarding: create the workspace in OUR database (POST /onboarding).
 *      This always happens in our own UI (/onboarding), after the first sign-in.
 */

export interface AuthUser {
  id: string
  name: string
  email: string
}

export interface SignInInput {
  email?: string
  password?: string
  /** Keep me signed in: false keeps the session for this browser tab only. */
  remember?: boolean
}

export interface SignUpInput {
  name?: string
  email?: string
  password?: string
}

export interface AuthAdapter {
  readonly kind: 'mock' | 'entra'
  /** 'form' = our own email/password form; 'redirect' = hosted page (Entra). */
  readonly interaction: 'form' | 'redirect'
  /** Restore the session on page load (also handles the Entra redirect response). */
  init(): Promise<AuthUser | null>
  signIn(input?: SignInInput): Promise<AuthUser | null>
  signUp(input?: SignUpInput): Promise<AuthUser | null>
  resetPassword(email?: string): Promise<void>
  signOut(): Promise<void>
  /** Bearer token for the Spring Boot API (null in mock mode). */
  getAccessToken(): Promise<string | null>
}
