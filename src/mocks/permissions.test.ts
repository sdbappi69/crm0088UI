import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Permission } from '../api/types'
import { ALL_PERMISSIONS, DEFAULT_MATRIX, deniedReason, PERMISSION_VERB, permissionsFor, rolesWith, type SystemRoleKey } from './permissions'

const here = dirname(fileURLToPath(import.meta.url))
// The API repo root; CRM0088_API_DIR overrides the default sibling folder for unusual layouts.
const apiDir = process.env.CRM0088_API_DIR ? resolve(process.env.CRM0088_API_DIR) : resolve(here, '../../../crm0088API')
const backendDir = resolve(apiDir, 'src/main/java/com/crm0088/security')
const javaReady = existsSync(resolve(backendDir, 'RolePermissions.java')) && readFileSync(resolve(backendDir, 'Permission.java'), 'utf8').includes('CLIENTS_VIEW')
// CI has no API checkout, so the cross check skips there; say so, so a wrong path can never skip silently again.
if (!javaReady) console.warn(`permissions.test: backend cross check SKIPPED, no RolePermissions.java in ${backendDir} (set CRM0088_API_DIR)`)

/** The permission names in the EnumSet.of(...) assigned to a variable in RolePermissions.java. */
function javaSet(src: string, name: string): string[] {
  const m = src.match(new RegExp(`${name}\\s*=\\s*EnumSet\\.of\\(([^)]*)\\)`))
  return m ? m[1].split(',').map((s) => s.trim()).filter(Boolean) : []
}

describe('default role matrix', () => {
  it('gives the owner every staff permission and the client only the portal', () => {
    expect(permissionsFor('FIRM_OWNER')).toEqual(ALL_PERMISSIONS.filter((p) => p !== 'PORTAL_ACCESS').sort())
    expect(permissionsFor('CLIENT')).toEqual(['PORTAL_ACCESS'])
  })

  it('unions several roles (R1.5)', () => {
    const both = permissionsFor('ASSOCIATE', 'INTERN')
    expect(both).toContain('REQUESTS_MANAGE')
    expect(both).toContain('TASKS_EDIT')
    expect(new Set(both).size).toBe(both.length)
  })

  it('keeps the intern read-mostly', () => {
    expect(rolesWith('CLIENTS_DELETE')).toEqual(['FIRM_OWNER'])
    expect(DEFAULT_MATRIX.INTERN).not.toContain('DOCS_DOWNLOAD')
    expect(DEFAULT_MATRIX.INTERN).not.toContain('DOCS_VIEW_INTERNAL')
  })

  it('explains a denial in plain language', () => {
    expect(deniedReason(['Intern'], 'CLIENTS_DELETE')).toBe(`Your role (Intern) can't ${PERMISSION_VERB.CLIENTS_DELETE}. A Firm owner can.`)
  })

  it.skipIf(!javaReady)('matches the backend RolePermissions.java and Permission.java', () => {
    const roles = readFileSync(resolve(backendDir, 'RolePermissions.java'), 'utf8')
    const perms = readFileSync(resolve(backendDir, 'Permission.java'), 'utf8')
    const verbs = [...perms.matchAll(/^\s+([A-Z_]+)\("([^"]+)"\)/gm)].map((m) => [m[1], m[2]] as const)
    for (const [name, verb] of verbs) expect(PERMISSION_VERB[name as Permission], name).toBe(verb)
    expect(Object.keys(PERMISSION_VERB).sort()).toEqual(verbs.map(([n]) => n).sort())
    const sets: [SystemRoleKey, string][] = [['SUPERVISOR', 'supervisor'], ['CASEWORKER', 'caseworker'], ['ASSOCIATE', 'associate'], ['INTERN', 'intern']]
    for (const [key, v] of sets) expect(permissionsFor(key), key).toEqual(javaSet(roles, v).sort())
    const removed = javaSet(roles.replace('officeAdmin.removeAll(EnumSet.of', 'officeAdminRemoved = EnumSet.of'), 'officeAdminRemoved')
    expect(permissionsFor('OFFICE_ADMIN')).toEqual(permissionsFor('FIRM_OWNER').filter((p) => !removed.includes(p)))
  })
})
