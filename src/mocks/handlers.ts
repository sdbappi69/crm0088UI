/**
 * Mock API entry point. Each module in ./handlers registers routes that match src/api/liveRoutes.ts and follow the
 * same rules as the Spring Boot controllers (permissions, tenant and client scoping, validation, audit). With
 * VITE_USE_MOCKS=false this file is not loaded, except for routes the backend does not have yet.
 */
import type { HttpMethod, Query } from '../api/http'
import { handle } from './server'
import { db } from './db'
import './seed'
import './handlers/identity'
import './handlers/notifications'
import './handlers/clients'
import './handlers/documents'
import './handlers/messages'
import './handlers/requests'
import './handlers/signatures'
import './handlers/onboarding'
import './handlers/portal'
import './handlers/engagements'
import './handlers/exports'
import './handlers/ai'

export function handleMockRequest<T>(method: HttpMethod, path: string, opts: { body?: unknown; query: Query }): Promise<T> {
  return handle<T>(method, path, opts)
}

export { BinaryResult } from './server'

// Dev and e2e only: read the mock store (never in a production build, where mocks are not bundled for live use).
if ((import.meta.env.DEV || import.meta.env.VITE_E2E_HOOKS === 'true') && typeof window !== 'undefined') (window as Window & { __crm0088MockDb?: () => unknown }).__crm0088MockDb = () => db()
