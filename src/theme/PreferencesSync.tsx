import { useEffect } from 'react'
import { meApi } from '../api/endpoints'
import { useAuth } from '../auth/AuthProvider'
import { usePrefs } from './PreferencesProvider'

/**
 * After sign-in, apply the user's own saved preferences (per-user local copy first, System if none), then load
 * the server's (GET /me/preferences), which win, and register the saver used by PUT /me/preferences.
 * Signed out, the defaults apply, so the sign-in and landing pages follow the system theme.
 */
export function PreferencesSync() {
  const { status, me } = useAuth()
  const { hydrate, bindUser, setServerSaver } = usePrefs()

  useEffect(() => {
    if (status === 'signedOut') bindUser(null)
    if (status !== 'signedIn' || !me) {
      setServerSaver(null)
      return
    }
    bindUser(me.user.id)
    let cancelled = false
    setServerSaver((p) => meApi.savePreferences(p))
    meApi
      .getPreferences()
      .then((p) => {
        if (!cancelled && p) hydrate(p)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [status, me, hydrate, bindUser, setServerSaver])

  return null
}
