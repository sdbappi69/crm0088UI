import type { MenuProps } from 'antd'
import { AppstoreOutlined, FileTextOutlined, SettingOutlined } from '@ant-design/icons'
import { permissionsForUrl } from '../auth/routePermissions'
import { unavailableKeyForUrl } from '../config/availability'
import type { Permission } from '../api/types'

type Item = NonNullable<MenuProps['items']>[number]

/** Drops items the user cannot open (src/auth/routePermissions.ts), then groups left empty. */
function prune(items: Item[], can: (ps: Permission[]) => boolean): Item[] {
  const out: Item[] = []
  for (const it of items) {
    if (!it) continue
    if ('type' in it && it.type === 'group') {
      const children = prune((it.children ?? []) as Item[], can)
      if (children.length) out.push({ ...it, children } as Item)
    } else if ('key' in it && typeof it.key === 'string' && it.key.startsWith('/')) {
      // Hidden without permission, and when the page is not available (src/config/availability.ts).
      if (can(permissionsForUrl(it.key)) && !unavailableKeyForUrl(it.key)) out.push(it)
    } else out.push(it)
  }
  return out
}

/** The menu for this user. Add one line per module page. */
export function buildNav(can: (ps: Permission[]) => boolean = () => true): MenuProps['items'] {
  return prune(navItems(), can)
}

function navItems(): Item[] {
  return [
    { key: '/dashboard', icon: <AppstoreOutlined />, label: 'Dashboard' },
    {
      type: 'group',
      label: 'Workspace',
      children: [{ key: '/notes', icon: <FileTextOutlined />, label: 'Notes' }],
    },
    { type: 'divider' },
    { key: '/settings', icon: <SettingOutlined />, label: 'Settings' },
  ]
}

const order = ['/notes', '/settings', '/account', '/dashboard']

/** Which menu item to highlight for a given URL. */
export function selectedKey(pathname: string) {
  return order.find((k) => pathname.startsWith(k)) ?? '/dashboard'
}
