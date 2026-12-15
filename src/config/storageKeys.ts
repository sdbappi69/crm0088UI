/**
 * Every browser storage name the app uses, in one place. localStorage and sessionStorage keys all start with
 * STORAGE_PREFIX; the mock API keeps its data in the IndexedDB database MOCK_IDB_NAME.
 *
 * The project was called tax0088 until Dec 2026. The LEGACY_* names are only read by migrateLegacyStorage.ts (and
 * cleaned up by Account > Reset demo data); nothing else may use them.
 */
export const STORAGE_PREFIX = 'crm0088.'
export const LEGACY_STORAGE_PREFIX = 'tax0088.'
export const MOCK_IDB_NAME = 'crm0088-mock'
export const LEGACY_MOCK_IDB_NAME = 'tax0088-mock'

/** The full storage key for a name, for example key('session') is 'crm0088.session'. */
export const key = (name: string) => STORAGE_PREFIX + name
