import { LEGACY_MOCK_IDB_NAME, LEGACY_STORAGE_PREFIX, key } from './storageKeys'

/** Set once the move is done; its presence makes every later call return at once. */
export const MIGRATION_MARKER = key('migratedFrom')
const MIGRATED_FROM = 'tax0088'

/**
 * Not copied: dropping mock.gen makes the mock database reseed into the new IndexedDB name, and demo.store only holds
 * demo edits that belong to that old mock data.
 */
const DROPPED = new Set(['mock.gen', 'demo.store'])

/** Moves every tax0088.* key of one storage area to crm0088.*, never overwriting a key that already exists. */
function migrateArea(area: Storage) {
  const legacy: string[] = []
  for (let i = 0; i < area.length; i++) {
    const k = area.key(i)
    if (k !== null && k.startsWith(LEGACY_STORAGE_PREFIX)) legacy.push(k)
  }
  for (const oldKey of legacy) {
    const name = oldKey.slice(LEGACY_STORAGE_PREFIX.length)
    if (!DROPPED.has(name)) {
      const value = area.getItem(oldKey)
      const newKey = key(name)
      // Throws on a full or blocked storage: the old key then stays, and the next load tries again.
      if (value !== null && area.getItem(newKey) === null) area.setItem(newKey, value)
    }
    area.removeItem(oldKey)
  }
}

/**
 * One-time move of browser storage from the tax0088 names to the crm0088 names (the Dec 2026 rename). Runs before
 * anything else reads storage (see runLegacyStorageMigration.ts), so users stay signed in and keep their theme,
 * compact mode, date format and portal profile. The old mock IndexedDB is deleted; the mock data reseeds.
 *
 * Never throws: storage can be unavailable (Safari private mode, quota), and at worst the user signs in again.
 */
export function migrateLegacyStorage() {
  try {
    if (typeof localStorage === 'undefined' || localStorage.getItem(MIGRATION_MARKER) !== null) return
    migrateArea(localStorage)
    if (typeof sessionStorage !== 'undefined') migrateArea(sessionStorage)
    try {
      if (typeof indexedDB !== 'undefined') indexedDB.deleteDatabase(LEGACY_MOCK_IDB_NAME)
    } catch {
      // best effort: an old mock database left behind does no harm
    }
    localStorage.setItem(MIGRATION_MARKER, MIGRATED_FROM)
  } catch {
    // storage unavailable or full: skip, the app must still render
  }
}
