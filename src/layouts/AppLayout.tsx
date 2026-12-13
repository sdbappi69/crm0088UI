import { Suspense, useEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { Avatar, Button, Drawer, Dropdown, Grid, Layout, Menu, Skeleton, Space, Tooltip } from 'antd'
import { LogoutOutlined, MenuFoldOutlined, MenuOutlined, MenuUnfoldOutlined, SettingOutlined, SkinOutlined, UserOutlined } from '@ant-design/icons'
import { Logo } from '../components/Logo'
import { ThemeSwitcher } from '../components/ThemeSwitcher'
import { useAuth } from '../auth/AuthProvider'
import { usePrefs } from '../theme/PreferencesProvider'
import { buildNav, selectedKey } from './nav'
import { AssistantProvider } from '../assistant/AssistantProvider'
import { clearAssistantSessions } from '../assistant/session'
import { useAiActive } from '../ai/useAiActive'
import { useTerms } from '../features/terms/useTerm'
import { NotificationBell } from '../features/notifications/NotificationBell'
import { GlobalClientSearch } from '../features/clients/GlobalClientSearch'
import { IdleTimeout } from '../features/session/IdleTimeout'
import { SupportBanner } from './SupportBanner'
import { canOpenUrl } from '../auth/routePermissions'
import { useCan } from '../auth/permissions'

const { Sider, Header, Content } = Layout

/**
 * The signed-in staff shell: menu exactly as X1 (items the user cannot open are hidden), global client search,
 * notifications bell, user menu, idle timeout. The assistant mounts only while AI is active (never in Phase 1).
 */
export function AppLayout() {
  const { me } = useAuth()
  const assistantOn = useAiActive('assistant')
  const wasOn = useRef(assistantOn)
  useEffect(() => {
    if (wasOn.current && !assistantOn) clearAssistantSessions()
    wasOn.current = assistantOn
  }, [assistantOn])
  return (
    <>
      <AppShell />
      <IdleTimeout />
      {assistantOn && <AssistantProvider key={me?.user.id ?? 'anon'} />}
    </>
  )
}

function AppShell() {
  const screens = Grid.useBreakpoint()
  const canSearchClients = useCan('CLIENTS_VIEW')
  const isMobile = !screens.lg
  const { prefs, save } = usePrefs()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const { me, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const t = useTerms()
  const collapsed = prefs.sidebarCollapsed
  const held = me?.permissions ?? []
  const items = buildNav(held, t)
  const selected = selectedKey(location.pathname)
  const firmName = me?.firm?.name

  const menu = (
    <Menu
      mode="inline"
      items={items}
      selectedKeys={[selected]}
      aria-label="Main menu"
      onClick={({ key }) => {
        navigate(key)
        setDrawerOpen(false)
      }}
      style={{ borderInlineEnd: 0, paddingTop: 8 }}
    />
  )

  const userMenu = {
    items: [
      {
        key: 'who',
        disabled: true,
        label: (
          <div style={{ padding: '4px 0', maxWidth: 240 }}>
            <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{me?.user.name}</div>
            <div className="p-muted" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{me?.user.email}</div>
            {firmName && <div className="p-muted" style={{ fontSize: 12, whiteSpace: 'normal' }}>{firmName}</div>}
          </div>
        ),
      },
      { type: 'divider' as const },
      { key: '/account', icon: <UserOutlined />, label: 'Profile' },
      { key: '/account?tab=preferences', icon: <SkinOutlined />, label: 'UI preferences' },
      ...(canOpenUrl('/settings', held) ? [{ key: '/settings', icon: <SettingOutlined />, label: 'Firm settings' }] : []),
      { type: 'divider' as const },
      { key: 'signout', icon: <LogoutOutlined />, label: 'Sign out', danger: true },
    ],
    onClick: async ({ key }: { key: string }) => {
      if (key === 'signout') {
        await signOut()
        navigate('/signin')
      } else navigate(key)
    },
  }

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {!isMobile && (
        <Sider
          width={248}
          collapsedWidth={72}
          collapsed={collapsed}
          className={collapsed ? 'p-sider-collapsed' : ''}
          style={{ borderInlineEnd: '1px solid var(--p-border)', position: 'sticky', top: 0, height: '100vh', overflow: 'auto' }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <div className="p-sider-logo p-clickable" onClick={() => navigate('/dashboard')}>
              <Logo size={30} showText={!collapsed} />
            </div>
            <nav style={{ flex: 1 }}>{menu}</nav>
            {!collapsed && firmName && (
              <div className="p-sider-footer p-muted" style={{ fontSize: 12 }}>
                {firmName}
              </div>
            )}
          </div>
        </Sider>
      )}
      <Drawer open={isMobile && drawerOpen} onClose={() => setDrawerOpen(false)} placement="left" size={280} styles={{ body: { padding: 0 } }} title={<Logo size={28} />}>
        <nav>{menu}</nav>
      </Drawer>
      <Layout>
        <SupportBanner />
        <Header className="p-header">
          {isMobile ? (
            <Button type="text" icon={<MenuOutlined />} onClick={() => setDrawerOpen(true)} aria-label="Open menu" />
          ) : (
            <Tooltip title={collapsed ? 'Expand menu' : 'Collapse menu'}>
              <Button type="text" icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />} onClick={() => save({ sidebarCollapsed: !collapsed })} aria-label="Toggle menu" />
            </Tooltip>
          )}
          {isMobile && <Logo size={26} showText={!!screens.sm} />}
          {canSearchClients && screens.md && <GlobalClientSearch />}
          <div className="p-header-spacer" />
          <Space size={4}>
            <NotificationBell allLink="/notifications" />
            <ThemeSwitcher />
            <Dropdown menu={userMenu} trigger={['click']} placement="bottomRight">
              <Button type="text" style={{ height: 40, paddingInline: 6 }}>
                <Space size={8}>
                  <Avatar size={30} className="p-initial" data-initial={me?.user.name?.[0] ?? 'U'} style={{ background: 'var(--p-primary)' }} />
                  {screens.xl && (
                    <span style={{ textAlign: 'left', lineHeight: 1.2, display: 'inline-block', maxWidth: 220, verticalAlign: 'middle' }}>
                      <span style={{ display: 'block', fontWeight: 600, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{me?.user.name}</span>
                      <span className="p-muted" style={{ display: 'block', fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{firmName}</span>
                    </span>
                  )}
                </Space>
                <span className="p-sr-only">{screens.xl ? ', account menu' : 'Account menu'}</span>
              </Button>
            </Dropdown>
          </Space>
        </Header>
        <Content className="p-app-content">
          <main className="p-content" id="main">
            <Suspense fallback={<Skeleton className="p-route-fallback" active paragraph={{ rows: 8 }} />}>
              <Outlet />
            </Suspense>
          </main>
        </Content>
      </Layout>
    </Layout>
  )
}
