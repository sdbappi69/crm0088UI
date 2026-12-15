import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { STATUS_TONES, STATUS_TYPES, toneOf, type StatusKind } from './statusTones'
import { TONES } from './tokens'

const types = readFileSync(resolve(__dirname, '../api/types.ts'), 'utf8')

/** The string members of `export type Name = 'A' | 'B' ...` in src/api/types.ts (one or more lines). */
function members(name: string): string[] {
  const m = types.match(new RegExp(`export type ${name}\\s*=([^;]*?)(?:\\n(?=export|\\/\\*\\*|interface|type )|;|$)`, 's'))
  if (!m) throw new Error(`type ${name} not found in src/api/types.ts`)
  return [...m[1].matchAll(/'([A-Z0-9_]+)'/g)].map((x) => x[1])
}

/** The members of the `status:` field of `export interface Name { ... }`. */
function fieldMembers(iface: string): string[] {
  const body = types.match(new RegExp(`export interface ${iface} \\{([\\s\\S]*?)\\n\\}`))
  if (!body) throw new Error(`interface ${iface} not found`)
  const line = body[1].match(/\n\s*status: ([^\n]*)/)
  return [...(line?.[1] ?? '').matchAll(/'([A-Z0-9_]+)'/g)].map((x) => x[1])
}

const FIELD_TYPES: [StatusKind, string][] = [['conflict', 'ConflictCheckResult'], ['exportJob', 'ExportJob']]

describe('status tones', () => {
  for (const [kind, iface] of FIELD_TYPES) {
    it(`every ${iface}.status value has a tone (${kind})`, () => {
      const values = fieldMembers(iface)
      expect(values.length).toBeGreaterThan(1)
      expect(values.filter((v) => !(v in STATUS_TONES[kind])).sort()).toEqual([])
      expect(Object.keys(STATUS_TONES[kind]).filter((v) => !values.includes(v))).toEqual([])
    })
  }

  it('covers every kind', () => {
    const covered = new Set<string>([...Object.keys(STATUS_TYPES), ...FIELD_TYPES.map(([k]) => k)])
    expect(Object.keys(STATUS_TONES).filter((k) => !covered.has(k))).toEqual([])
  })

  for (const [kind, typeName] of Object.entries(STATUS_TYPES) as [StatusKind, string][]) {
    it(`every ${typeName} value has a tone (${kind})`, () => {
      const values = members(typeName)
      expect(values.length).toBeGreaterThan(1)
      const mapped = Object.keys(STATUS_TONES[kind])
      expect(values.filter((v) => !mapped.includes(v))).toEqual([])
      expect(mapped.filter((v) => !values.includes(v))).toEqual([])
    })
  }

  it('only uses known tones', () => {
    for (const map of Object.values(STATUS_TONES)) for (const t of Object.values(map)) expect(TONES).toContain(t)
  })

  it('falls back to neutral for an unknown value', () => {
    expect(toneOf('task', 'SOMETHING_NEW')).toBe('neutral')
  })
})
