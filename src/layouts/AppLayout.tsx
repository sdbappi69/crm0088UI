import { Suspense, useEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { Button, Drawer, Dropdown, Grid, Layout, Menu, Skeleton, Tooltip, type MenuProps } from 'antd'
import { LogoutOutlined, MenuFoldOutlined, MenuOutlined, MenuUnfoldOutlined, SearchOutlined, SettingOutlined, SkinOutlined, UserOutlined } from '@ant-design/icons'
import { AppLogo } from '../components/ui/AppLogo'
import { glassClass } from '../components/ui/glassClass'
import { UserAvatar } from '../components/ui/UserAvatar'
import { ThemeSwitcher } from '../components/ThemeSwitcher'
import { useAuth } from '../auth/AuthProvider'
import { usePrefs } from '../theme/PreferencesProvider'
import { buildNav, groupNav, selectedKey } from './nav'
import { AssistantProvider } from '../assistant/AssistantProvider'
import { clearAssistantSessions } from '../assistant/session'
import { useAiActive } from '../ai/useAiActive'
import { useTerms } from '../features/terms/useTerm'
import { NotificationBell } from '../features/notifications/NotificationBell'
import { GlobalClientSearch } from '../features/clients/GlobalClientSearch'
import { IdleTimeout } from '../features/session/IdleTimeout'
import { SupportBanner } from './SupportBanner'
import { DemoBanner } from '../components/DemoBanner'
import { MS_SIGNOUT_KEY, microsoftMenuItems, signOutOfMicrosoft, useMicrosoftAccount } from '../auth/microsoftAccount'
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
      <AppShell assistantOn={assistantOn} />
      <IdleTimeout />
      {assistantOn && <AssistantProvider key={me?.user.id ?? 'anon'} />}
    </>
  )
}

/** True once the page has scrolled, for the header hairline. */
function useScrolled() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  return scrolled
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

function AppShell({ assistantOn }: { assistantOn: boolean }) {
  const screens = Grid.useBreakpoint()
  const canSearchClients = useCan('CLIENTS_VIEW')
  // Before the first breakpoint measurement every screen is false: treat that as desktop to avoid a flash.
  const measured = Object.keys(screens).length > 0
  const isMobile = measured && !screens.md
  const { prefs, save } = usePrefs()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const { me, signOut, roleNames } = useAuth()
  const microsoftAccount = useMicrosoftAccount()
  const navigate = useNavigate()
  const location = useLocation()
  const t = useTerms()
  const scrolled = useScrolled()
  const collapsed = prefs.sidebarCollapsed && !isMobile
  const held = me?.permissions ?? []
  const items = groupNav(buildNav(held, t))
  const selected = selectedKey(location.pathname)
  const firmName = me?.firm?.name
  const name = me?.user.name ?? ''
  const userId = me?.user.id ?? 'me'
  const role = roleNames[0]
  const searchWrap = useRef<HTMLDivElement>(null)

  // Ctrl K / Cmd K focuses the client search (the assistant owns that shortcut when it is on, so "/" works too).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))
      const combo = !assistantOn && (e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k'
      if (!combo && !(e.key === '/' && !typing)) return
      const input = searchWrap.current?.querySelector('input')
      if (!input) {
        if (isMobile && canSearchClients) {
          e.preventDefault()
          setSearchOpen(true)
        }
        return
      }
      e.preventDefault()
      input.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [assistantOn, isMobile, canSearchClients])

  useEffect(() => {
    if (searchOpen) searchWrap.current?.querySelector('input')?.focus()
  }, [searchOpen])

  const menu = (
    <Menu
      mode="inline"
      theme="dark"
      className="app-nav"
      items={items}
      selectedKeys={[selected]}
      inlineCollapsed={collapsed}
      aria-label="Main menu"
      onClick={({ key }) => {
        navigate(key)
        setDrawerOpen(false)
      }}
    />
  )

  const userMenu: MenuProps = {
    items: [
      {
        key: 'who',
        disabled: true,
        label: (
          <div className="app-user-menu-who">
            <span className="app-block app-strong p-truncate">{name}</span>
            <span className="app-block app-small app-muted p-truncate">{me?.user.email}</span>
            {firmName && <span className="app-block app-small app-muted">{firmName}</span>}
          </div>
        ),
      },
      { type: 'divider' as const },
      { key: '/account', icon: <UserOutlined />, label: 'Profile' },
      { key: '/account?tab=preferences', icon: <SkinOutlined />, label: 'UI preferences' },
      ...(canOpenUrl('/settings', held) ? [{ key: '/settings', icon: <SettingOutlined />, label: 'Firm settings' }] : []),
      { type: 'divider' as const },
      { key: 'signout', icon: <LogoutOutlined />, label: 'Sign out', danger: true },
      ...microsoftMenuItems(microsoftAccount),
    ],
    onClick: async ({ key }: { key: string }) => {
      if (key === MS_SIGNOUT_KEY) await signOutOfMicrosoft(signOut)
      else if (key === 'signout') {
        await signOut()
        navigate('/signin')
      } else navigate(key)
    },
  }

  /** Bottom of the sidebar: the current user (opens the same user menu) and the theme switcher. */
  const siderBottom = (
    <div className="app-sider-bottom app-on-dark">
      <Dropdown menu={userMenu} trigger={['click']} placement="topLeft">
        <button type="button" className="app-user-card">
          <UserAvatar id={userId} name={name} size="md" />
          {collapsed ? (
            <span className="p-sr-only">{name} {role ?? firmName}</span>
          ) : (
            <span className="app-grow">
              <span className="app-user-card-name">{name}</span>
              <span className="app-user-card-role">{role ?? firmName}</span>
            </span>
          )}
          <span className="p-sr-only"> User options</span>
        </button>
      </Dropdown>
      <div className="app-sider-tools">
        <ThemeSwitcher className="app-sider-icon-btn" />
        {!isMobile && (
          <Tooltip title={collapsed ? 'Expand menu' : 'Collapse menu'} placement="right">
            <Button type="text" className="app-sider-icon-btn" icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />} onClick={() => save({ sidebarCollapsed: !collapsed })} aria-label="Toggle menu" />
          </Tooltip>
        )}
      </div>
    </div>
  )

  const search = canSearchClients && (!isMobile || searchOpen) && (
    <div className="app-search-wrap" ref={searchWrap}>
      <SearchOutlined className="app-search-icon" aria-hidden />
      <GlobalClientSearch onDone={() => setSearchOpen(false)} />
      {!isMobile && (
        <kbd className="app-kbd" aria-hidden>
          {assistantOn ? '/' : isMac ? '⌘ K' : 'Ctrl K'}
        </kbd>
      )}
    </div>
  )

  return (
    <Layout className="app-shell">
      {!isMobile && (
        <Sider width={248} collapsedWidth={72} collapsed={collapsed} trigger={null} className={`app-sider ${glassClass(2, { tint: true })}${collapsed ? ' app-sider-collapsed' : ''}`}>
          <div className="app-sider-top">
            <AppLogo name={firmName ?? undefined} logoUrl={me?.firm?.branding.logoUrl ?? undefined} showName={!collapsed} size={collapsed ? 'sm' : 'md'} />
          </div>
          <nav className="app-sider-nav app-on-dark" aria-label="Main">
            {menu}
          </nav>
          {siderBottom}
        </Sider>
      )}
      <Drawer
        open={isMobile && drawerOpen}
        onClose={() => setDrawerOpen(false)}
        placement="left"
        size={280}
        rootClassName="app-nav-drawer"
        styles={{ body: { padding: 0, display: 'flex', flexDirection: 'column' } }}
        title={<AppLogo name={firmName ?? undefined} logoUrl={me?.firm?.branding.logoUrl ?? undefined} size="sm" />}
      >
        <nav className="app-sider-nav app-on-dark" aria-label="Main">
          {menu}
        </nav>
        {siderBottom}
      </Drawer>
      <Layout>
        <DemoBanner />
        <SupportBanner />
        <Header className={`app-header${scrolled ? ' app-scrolled' : ''}`}>
          {isMobile && <Button type="text" icon={<MenuOutlined />} onClick={() => setDrawerOpen(true)} aria-label="Open menu" />}
          {isMobile && !searchOpen && <AppLogo name={firmName ?? undefined} logoUrl={me?.firm?.branding.logoUrl ?? undefined} size="sm" showName={!!screens.sm} />}
          {search}
          <div className="app-header-spacer" />
          <div className="app-header-tools">
            {isMobile && canSearchClients && !searchOpen && <Button className="app-round-btn" icon={<SearchOutlined />} aria-label={`Search ${t.lc.clients}`} onClick={() => setSearchOpen(true)} />}
            <NotificationBell allLink="/notifications" />
            <Dropdown menu={userMenu} trigger={['click']} placement="bottomRight">
              <Button type="text" className="app-account-btn">
                <UserAvatar id={userId} name={name} size="md" />
                <span className="p-sr-only">Account menu</span>
              </Button>
            </Dropdown>
          </div>
        </Header>
        <Content className="p-app-content">
          <main className="app-content" id="main">
            <Suspense fallback={<Skeleton className="p-route-fallback" active paragraph={{ rows: 8 }} />}>
              <Outlet />
            </Suspense>
          </main>
        </Content>
      </Layout>
    </Layout>
  )
}
