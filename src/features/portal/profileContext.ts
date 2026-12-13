import { createContext, useContext } from 'react'
import type { PortalProfile } from '../../api/types'

interface Ctx {
  profiles: PortalProfile[]
  active: PortalProfile | null
  setActive: (clientId: string) => void
}

export const PortalProfileContext = createContext<Ctx>({ profiles: [], active: null, setActive: () => undefined })

export const usePortalProfile = () => useContext(PortalProfileContext)

/** The active profile's client id ('' while none is linked). */
export const useClientId = () => usePortalProfile().active?.clientId ?? ''
