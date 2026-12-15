import { useQuery } from '@tanstack/react-query'
import type { MenuProps } from 'antd'
import { WindowsOutlined } from '@ant-design/icons'
import { env } from '../config/env'
import { logoutUrl, microsoftAccountQuery, REDIRECT_GUARD_KEY } from './easyAuth'

/** The Microsoft account signed in at Azure App Service Authentication (easyauth mode only; null otherwise). */
export function useMicrosoftAccount(): string | null {
  const q = useQuery({ ...microsoftAccountQuery, enabled: env.platformAuth === 'easyauth' })
  return env.platformAuth === 'easyauth' ? (q.data ?? null) : null
}

export const MS_SIGNOUT_KEY = 'ms-signout'

/** User menu entries for easyauth mode: who is signed in with Microsoft and "Sign out of Microsoft". Empty otherwise. */
export function microsoftMenuItems(email: string | null): NonNullable<MenuProps['items']> {
  if (env.platformAuth !== 'easyauth') return []
  return [
    ...(email
      ? [{ key: 'ms-who', disabled: true, label: <span className="app-block app-small app-muted p-truncate">Signed in with Microsoft as {email}</span> }]
      : []),
    { key: MS_SIGNOUT_KEY, icon: <WindowsOutlined />, label: 'Sign out of Microsoft', danger: true },
  ]
}

/**
 * Leave the app AND the Microsoft session: clear the persona session and local auth state first (signOut), then the
 * full-page Easy Auth logout, which ends on / (and from there the Microsoft sign-in again).
 */
export async function signOutOfMicrosoft(signOut: () => Promise<void>, navigate: (url: string) => void = (u) => window.location.assign(u)) {
  await signOut()
  sessionStorage.removeItem(REDIRECT_GUARD_KEY)
  navigate(logoutUrl())
}
