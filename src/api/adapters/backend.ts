/**
 * Response and request shapes of the Spring Boot API where they differ from the frontend types, copied from the
 * Java records in ../tax0088API/src/main/java/com/tax0088. Java null arrives as JSON null, so optional strings
 * are `string | null`. Only the adapters in this folder use these types; screens keep using src/api/types.ts.
 */

export type N<T> = T | null

/* ---------- tenancy (TenancyService) ---------- */
export interface BeTenant {
  id: string
  name: string
  type: 'FIRM' | 'BUSINESS'
  plan: N<string>
  trialEndsOn: N<string>
  createdAt: string
}
export interface BeMe {
  id: string
  name: string
  email: string
  role: 'OWNER' | 'ADMIN' | 'MANAGER' | 'VIEWER'
  tenant: N<BeTenant>
  permissions: N<string[]>
}
export interface BeOnboardingRequest {
  type: 'FIRM' | 'BUSINESS'
  legalName: string
  phone?: string
}
export interface BeUserPreferences {
  themeMode: N<string>
  compact: boolean
  sidebarCollapsed: boolean
  dateFormat: N<string>
}

/* ---------- notes (NoteDtos) ---------- */
export interface BeNote {
  id: string
  title: string
  body: N<string>
  tags: N<string[]>
  createdByName: N<string>
  updatedByName: N<string>
  createdAt: string
  updatedAt: string
}
