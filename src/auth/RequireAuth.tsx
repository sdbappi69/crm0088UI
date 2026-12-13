import { Navigate, useLocation } from 'react-router'
import type { ReactNode } from 'react'
import { useAuth } from './AuthProvider'
import { FullPageLoader } from '../components/FullPageLoader'

/** Guards the app: signed out -> /signin, signed in without a workspace -> /onboarding. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, me } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <FullPageLoader />
  if (status === 'signedOut') return <Navigate to="/signin" replace state={{ from: location.pathname }} />
  if (me && !me.tenant && location.pathname !== '/onboarding') return <Navigate to="/onboarding" replace />
  return <>{children}</>
}

/** For public auth pages: already signed in -> go to the app. */
export function RedirectIfSignedIn({ children }: { children: ReactNode }) {
  const { status, me } = useAuth()
  if (status === 'loading') return <FullPageLoader />
  if (status === 'signedIn') return <Navigate to={me?.tenant ? '/app' : '/onboarding'} replace />
  return <>{children}</>
}
