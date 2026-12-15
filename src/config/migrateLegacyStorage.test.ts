import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MIGRATION_MARKER, migrateLegacyStorage } from './migrateLegacyStorage'

const keys = (s: Storage) => Object.keys(s).sort()

/** A Storage whose methods can throw (jsdom's own localStorage ignores spies on Storage.prototype). */
function failingStorage(items: Record<string, string>, fail: { get?: boolean; set?: boolean }): Storage {
  const data = new Map(Object.entries(items))
  return {
    get length() {
      return data.size
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => {
      if (fail.get) throw new DOMException('denied', 'SecurityError')
      return data.get(k) ?? null
    },
    setItem: (k: string, v: string) => {
      if (fail.set) throw new DOMException('quota', 'QuotaExceededError')
      data.set(k, v)
    },
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
  }
}

describe('migrateLegacyStorage', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('moves tax0088.* keys to crm0088.* and removes the old ones', () => {
    localStorage.setItem('tax0088.session', '{"email":"owner@demo.local"}')
    localStorage.setItem('tax0088.portal.profile.u-client', 'p-1')
    sessionStorage.setItem('tax0088.session', '{"email":"intern@demo.local"}')
    sessionStorage.setItem('tax0088.assistant.u-owner', '[]')
    localStorage.setItem('unrelated', 'x')

    migrateLegacyStorage()

    expect(localStorage.getItem('crm0088.session')).toBe('{"email":"owner@demo.local"}')
    expect(localStorage.getItem('crm0088.portal.profile.u-client')).toBe('p-1')
    expect(sessionStorage.getItem('crm0088.session')).toBe('{"email":"intern@demo.local"}')
    expect(sessionStorage.getItem('crm0088.assistant.u-owner')).toBe('[]')
    expect(keys(localStorage).filter((k) => k.startsWith('tax0088.'))).toEqual([])
    expect(keys(sessionStorage).filter((k) => k.startsWith('tax0088.'))).toEqual([])
    expect(localStorage.getItem('unrelated')).toBe('x')
    expect(localStorage.getItem(MIGRATION_MARKER)).toBe('tax0088')
  })

  it('never overwrites an existing new key, and still removes the old one', () => {
    localStorage.setItem('tax0088.prefs.active', '{"themeMode":"dark"}')
    localStorage.setItem('crm0088.prefs.active', '{"themeMode":"light"}')

    migrateLegacyStorage()

    expect(localStorage.getItem('crm0088.prefs.active')).toBe('{"themeMode":"light"}')
    expect(localStorage.getItem('tax0088.prefs.active')).toBeNull()
  })

  it('drops mock.gen and demo.store instead of copying them', () => {
    localStorage.setItem('tax0088.mock.gen', '7')
    sessionStorage.setItem('tax0088.demo.store', '{"profiles":{}}')

    migrateLegacyStorage()

    expect(localStorage.getItem('crm0088.mock.gen')).toBeNull()
    expect(localStorage.getItem('tax0088.mock.gen')).toBeNull()
    expect(sessionStorage.getItem('crm0088.demo.store')).toBeNull()
    expect(sessionStorage.getItem('tax0088.demo.store')).toBeNull()
  })

  it('is a no-op once the marker is set', () => {
    migrateLegacyStorage()
    localStorage.setItem('tax0088.session', 'late')

    migrateLegacyStorage()

    expect(localStorage.getItem('tax0088.session')).toBe('late')
    expect(localStorage.getItem('crm0088.session')).toBeNull()
  })

  it('does not throw when storage throws', () => {
    const full = failingStorage({ 'tax0088.session': 's' }, { set: true })
    vi.stubGlobal('localStorage', full)

    expect(() => migrateLegacyStorage()).not.toThrow()
    // Nothing was lost: the old key stays and no marker was written, so the next load tries again.
    expect(full.getItem('tax0088.session')).toBe('s')
    expect(full.getItem(MIGRATION_MARKER)).toBeNull()
  })

  it('does not throw when storage itself is unavailable', () => {
    vi.stubGlobal('localStorage', failingStorage({}, { get: true }))
    expect(() => migrateLegacyStorage()).not.toThrow()
  })

  it('brings per-user and the shared legacy preferences across for PreferencesProvider', () => {
    localStorage.setItem('tax0088.prefs.u-owner', '{"themeMode":"dark"}')
    localStorage.setItem('tax0088.prefs', '{"themeMode":"light","compact":true}')

    migrateLegacyStorage()

    expect(localStorage.getItem('crm0088.prefs.u-owner')).toBe('{"themeMode":"dark"}')
    expect(localStorage.getItem('crm0088.prefs')).toBe('{"themeMode":"light","compact":true}')
  })

  it('deletes the old mock IndexedDB, best effort', () => {
    const deleteDatabase = vi.fn(() => {
      throw new Error('blocked')
    })
    vi.stubGlobal('indexedDB', { deleteDatabase })

    expect(() => migrateLegacyStorage()).not.toThrow()
    expect(deleteDatabase).toHaveBeenCalledWith('tax0088-mock')
    expect(localStorage.getItem(MIGRATION_MARKER)).toBe('tax0088')
  })
})
