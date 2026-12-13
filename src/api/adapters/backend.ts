/**
 * Response shapes of the Spring Boot API where Java null can arrive in place of an array or object. Only the
 * adapters in this folder use these types; screens keep using src/api/types.ts.
 */
import type { Me } from '../types'

export type N<T> = T | null

export interface BeMe extends Omit<Me, 'portalProfiles' | 'permissions' | 'user'> {
  user: Omit<Me['user'], 'roleIds'> & { roleIds: N<string[]> }
  permissions: N<string[]>
  portalProfiles: N<Me['portalProfiles']>
}
export interface BeUserPreferences {
  themeMode: N<string>
  compact: boolean
  sidebarCollapsed: boolean
  dateFormat: N<string>
}
