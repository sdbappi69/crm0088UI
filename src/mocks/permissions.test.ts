import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Permission, Role } from '../api/types'
import { deniedReason, PERMISSION_VERB, permissionsFor, rolesWith, ROLES } from './permissions'

const here = dirname(fileURLToPath(import.meta.url))
const backendDir = resolve(here, '../../../tax0088API/src/main/java/com/tax0088/security')

/** The permission names in one EnumSet.of(...) block of RolePermissions.java. */
function javaSet(src: string, name: string): string[] {
  const m = src.match(new RegExp(`${name}\\s*=\\s*EnumSet\\.of\\(([^)]*)\\)`))
  return m ? m[1].split(',').map((s) => s.trim()).filter(Boolean) : []
}

describe('role matrix', () => {
  it('is cumulative by seniority', () => {
    for (let i = 1; i < ROLES.length; i++) {
      const senior = permissionsFor(ROLES[i - 1])
      for (const p of permissionsFor(ROLES[i])) expect(senior).toContain(p)
    }
  })

  it('gives viewers read access only', () => {
    expect(permissionsFor('VIEWER')).toEqual(['AI_USE', 'DASHBOARD_VIEW', 'NOTES_VIEW', 'SETTINGS_VIEW'])
    expect(rolesWith('NOTES_EDIT')).toEqual(['OWNER', 'ADMIN', 'MANAGER'])
    expect(rolesWith('BILLING_MANAGE')).toEqual(['OWNER'])
  })

  it('explains a denial in plain language', () => {
    expect(deniedReason('VIEWER', 'NOTES_EDIT')).toBe("Your role (Viewer) can't add, edit or delete notes. An Owner, Admin or Manager can.")
  })

  it.skipIf(!existsSync(backendDir))('matches the backend RolePermissions.java and Permission.java', () => {
    const roles = readFileSync(resolve(backendDir, 'RolePermissions.java'), 'utf8')
    const perms = readFileSync(resolve(backendDir, 'Permission.java'), 'utf8')
    const view = javaSet(roles, 'VIEW')
    const operate = javaSet(roles, 'OPERATE')
    const manage = javaSet(roles, 'MANAGE')
    const expected: Record<Role, string[]> = {
      VIEWER: view,
      MANAGER: [...view, ...operate],
      ADMIN: [...view, ...operate, ...manage],
      OWNER: [...view, ...operate, ...manage, 'BILLING_MANAGE'],
    }
    for (const r of ROLES) expect(permissionsFor(r)).toEqual([...expected[r]].sort())
    // Every backend permission has a verb here, with the same wording.
    const verbs = [...perms.matchAll(/^\s+([A-Z_]+)\("([^"]+)"\)/gm)].map((m) => [m[1], m[2]] as const)
    expect(verbs.length).toBeGreaterThan(0)
    for (const [name, verb] of verbs) expect(PERMISSION_VERB[name as Permission]).toBe(verb)
    expect(Object.keys(PERMISSION_VERB).sort()).toEqual(verbs.map(([n]) => n).sort())
  })
})
