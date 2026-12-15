import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { PortalProfileContext } from './profileContext'
import { useAuth } from '../../auth/AuthProvider'
import { key } from '../../config/storageKeys'

/**
 * The client profile the portal shows (R6.6): a client login may be linked to several profiles (for example
 * personal and a business). The choice is kept per user in this browser; every portal call names the profile.
 */
const keyFor = (userId: string) => key(`portal.profile.${userId}`)

export function PortalProfileProvider({ children }: { children: ReactNode }) {
  const { me } = useAuth()
  const profiles = useMemo(() => me?.portalProfiles ?? [], [me?.portalProfiles])
  const userId = me?.user.id ?? ''
  const [chosen, setChosen] = useState<string | null>(() => (userId ? localStorage.getItem(keyFor(userId)) : null))
  const active = profiles.find((p) => p.clientId === chosen) ?? profiles[0] ?? null
  const setActive = useCallback(
    (clientId: string) => {
      setChosen(clientId)
      if (userId) localStorage.setItem(keyFor(userId), clientId)
    },
    [userId],
  )
  const value = useMemo(() => ({ profiles, active, setActive }), [profiles, active, setActive])
  return <PortalProfileContext.Provider value={value}>{children}</PortalProfileContext.Provider>
}
