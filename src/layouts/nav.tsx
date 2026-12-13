import type { ReactNode } from 'react'
import type { MenuProps } from 'antd'
import {
  AppstoreOutlined,
  BellOutlined,
  CheckSquareOutlined,
  EditOutlined,
  FileSearchOutlined,
  FolderOpenOutlined,
  IdcardOutlined,
  MessageOutlined,
  ProjectOutlined,
  SettingOutlined,
  TeamOutlined,
  UserAddOutlined,
} from '@ant-design/icons'
import { canOpenUrl } from '../auth/routePermissions'
import { unavailableKeyForUrl } from '../config/availability'
import type { Permission, Terminology } from '../api/types'

type Item = NonNullable<MenuProps['items']>[number]

/** The staff menu in the exact order of X1. Client and engagement labels follow the firm's terminology (D8). */
export const NAV_ORDER = ['/dashboard', '/clients', '/engagements', '/tasks', '/documents', '/messages', '/requests', '/signatures', '/onboarding', '/employees', '/notifications', '/settings'] as const

export function navItems(t: Pick<Terminology, 'clients' | 'engagements'>): { key: (typeof NAV_ORDER)[number]; label: string; icon: ReactNode }[] {
  return [
    { key: '/dashboard', label: 'Dashboard', icon: <AppstoreOutlined /> },
    { key: '/clients', label: t.clients, icon: <TeamOutlined /> },
    { key: '/engagements', label: t.engagements, icon: <ProjectOutlined /> },
    { key: '/tasks', label: 'My Tasks', icon: <CheckSquareOutlined /> },
    { key: '/documents', label: 'Documents', icon: <FolderOpenOutlined /> },
    { key: '/messages', label: 'Messages', icon: <MessageOutlined /> },
    { key: '/requests', label: 'Document Requests', icon: <FileSearchOutlined /> },
    { key: '/signatures', label: 'E-Signatures', icon: <EditOutlined /> },
    { key: '/onboarding', label: 'Onboarding', icon: <UserAddOutlined /> },
    { key: '/employees', label: 'Employees', icon: <IdcardOutlined /> },
    { key: '/notifications', label: 'Notifications', icon: <BellOutlined /> },
    { key: '/settings', label: 'Settings', icon: <SettingOutlined /> },
  ]
}

/** The menu for this user: items they cannot open are hidden (src/auth/routePermissions.ts). */
export function buildNav(held: readonly Permission[], t: Pick<Terminology, 'clients' | 'engagements'>): Item[] {
  return navItems(t)
    .filter((i) => canOpenUrl(i.key, held) && !unavailableKeyForUrl(i.key))
    .map((i) => ({ key: i.key, icon: i.icon, label: i.label }))
}

/** Which menu item to highlight for a given URL. */
export function selectedKey(pathname: string) {
  return NAV_ORDER.find((k) => pathname === k || pathname.startsWith(`${k}/`)) ?? '/dashboard'
}

