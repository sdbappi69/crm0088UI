import { key } from '../config/storageKeys'

/** sessionStorage prefix for saved assistant conversations (one key per user id). */
export const ASSISTANT_SESSION_PREFIX = key('assistant.')

/** Removes every saved conversation. Called on sign-out and when a different user signs in. */
export function clearAssistantSessions() {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i)
      if (k?.startsWith(ASSISTANT_SESSION_PREFIX)) sessionStorage.removeItem(k)
    }
  } catch {
    /* storage unavailable */
  }
}
