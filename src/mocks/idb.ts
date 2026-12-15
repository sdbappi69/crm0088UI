import { MOCK_IDB_NAME } from '../config/storageKeys'

/**
 * A very small IndexedDB key-value wrapper for the mock server. Two stores: "kv" (the mock database object) and
 * "blobs" (file bytes). Under unit tests (jsdom, no indexedDB) every call is a no-op and the mock lives in memory.
 */
const DB_NAME = MOCK_IDB_NAME
const STORES = ['kv', 'blobs'] as const
type Store = (typeof STORES)[number]

let opening: Promise<IDBDatabase | null> | null = null

function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  opening ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => STORES.forEach((s) => req.result.objectStoreNames.contains(s) || req.result.createObjectStore(s))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
      req.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
  return opening
}

function run<T>(store: Store, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T | undefined> {
  return open().then(
    (db) =>
      new Promise<T | undefined>((resolve) => {
        if (!db) return resolve(undefined)
        try {
          const tx = db.transaction(store, mode)
          const req = fn(tx.objectStore(store))
          tx.oncomplete = () => resolve(req ? (req.result as T) : undefined)
          tx.onerror = () => resolve(undefined)
          tx.onabort = () => resolve(undefined)
        } catch {
          resolve(undefined)
        }
      }),
  )
}

export const idb = {
  available: () => typeof indexedDB !== 'undefined',
  get: <T>(store: Store, key: string) => run<T>(store, 'readonly', (s) => s.get(key)),
  put: (store: Store, key: string, value: unknown) => run(store, 'readwrite', (s) => s.put(value, key)),
  del: (store: Store, key: string) => run(store, 'readwrite', (s) => s.delete(key)),
  clear: (store: Store) => run(store, 'readwrite', (s) => s.clear()),
}
