import { Navigate, useLocation } from 'react-router'
import type { ReactNode } from 'react'
import { Button, Result } from 'antd'
import { useAuth } from './AuthProvider'
import { FullPageLoader } from '../components/FullPageLoader'
import { homeFor } from './routePermissions'
import type { UserKind } from '../api/types'

/** Guards the app: signed out -> /signin. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <FullPageLoader />
  if (status === 'signedOut') return <Navigate to="/signin" replace state={{ from: `${location.pathname}${location.search}` }} />
  return <>{children}</>
}

/**
 * Routing by kind (GET /me): STAFF use the staff app, CLIENT users the portal, PLATFORM users the platform page
 * (or the staff app during a support session). A user who opens another kind's URL lands on their own home.
 */
export function RequireKind({ kind, children }: { kind: UserKind; children: ReactNode }) {
  const { me, signOut } = useAuth()
  if (!me) return <FullPageLoader />
  const inSupport = me.kind === 'PLATFORM' && !!me.supportSession
  const effective: UserKind = inSupport ? 'STAFF' : me.kind
  if (effective !== kind) return <Navigate to={homeFor(me.kind, inSupport)} replace />
  if (kind !== 'PLATFORM' && !me.firm)
    return (
      <Result
        status="warning"
        title="Your account is not linked to a firm"
        subTitle="Ask your firm administrator to invite you."
        extra={<Button onClick={() => void signOut()}>Sign out</Button>}
      />
    )
  return <>{children}</>
}

/** For public auth pages: already signed in -> go to the user's home. */
export function RedirectIfSignedIn({ children }: { children: ReactNode }) {
  const { status, me } = useAuth()
  if (status === 'loading') return <FullPageLoader />
  if (status === 'signedIn') return <Navigate to={homeFor(me?.kind, !!me?.supportSession)} replace />
  return <>{children}</>
}

/** "/" sends each kind of user to their home. */
export function HomeRedirect() {
  const { status, me } = useAuth()
  if (status === 'loading') return <FullPageLoader />
  if (status === 'signedOut') return <Navigate to="/signin" replace />
  return <Navigate to={homeFor(me?.kind, !!me?.supportSession)} replace />
}
