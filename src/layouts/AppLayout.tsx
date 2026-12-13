import { Suspense, useEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { AutoComplete, Avatar, Button, Drawer, Dropdown, Grid, Input, Layout, Menu, Skeleton, Space, Tag, Tooltip } from 'antd'
import {
  LogoutOutlined,
  MenuFoldOutlined,
  MenuOutlined,
  MenuUnfoldOutlined,
  SearchOutlined,
  SettingOutlined,
  SkinOutlined,
  UserOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { Logo } from '../components/Logo'
import { ThemeSwitcher } from '../components/ThemeSwitcher'
import { useAuth } from '../auth/AuthProvider'
import { usePrefs } from '../theme/PreferencesProvider'
import { buildNav, selectedKey } from './nav'
import { usePermissionCheck } from '../auth/permissions'
import { AssistantProvider } from '../assistant/AssistantProvider'
import { assistantBridge } from '../assistant/bridge'
import { clearAssistantSessions } from '../assistant/session'
import { useAiActive } from '../ai/useAiActive'
import { AiIcon } from '../components/Ai'
import { ASSISTANT_NAME } from '../config/brand'

const { Sider, Header, Content } = Layout

/** Header search: Enter searches notes; the last option hands the text to the assistant. */
function HeaderSearch() {
  const navigate = useNavigate()
  // "Ask <name> AI" only while the assistant is active (its feature flag includes AI_USE).
  const canAsk = useAiActive('assistant')
  const [value, setValue] = useState('')
  const q = value.trim()
  const options = q
    ? [
        { value: 'search', label: `Search notes for "${q}"` },
        ...(canAsk ? [{ value: 'ask', label: <span><AiIcon /> Ask {ASSISTANT_NAME}: {q}</span> }] : []),
      ]
    : []
  // The header sets a 64px line-height; reset it so the search box keeps the normal input height.
  return (
    <div className="p-hide-mobile" style={{ lineHeight: 'normal', display: 'flex', alignItems: 'center' }}>
    <AutoComplete
      value={value}
      options={options}
      onChange={(v: string) => setValue(v)}
      onSelect={(key: string) => {
        if (key === 'ask') assistantBridge.ask?.(q)
        else navigate(`/notes?q=${encodeURIComponent(q)}`)
        setValue('')
      }}
      style={{ width: 320, maxWidth: 320 }}
      popupMatchSelectWidth={360}
    >
      <Input prefix={<SearchOutlined className="p-muted" />} placeholder="Search notes" aria-label="Search" />
    </AutoComplete>
    </div>
  )
}

/**
 * The signed-in shell. The assistant mounts next to it (above the Outlet, so the chat survives navigation),
 * only while AI and the assistant feature are active. When AI turns off, the chat unmounts and its saved
 * conversation is cleared.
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
      {assistantOn && <AssistantProvider key={me?.id ?? 'anon'} />}
    </>
  )
}

function AppShell() {
  const screens = Grid.useBreakpoint()
  const isMobile = !screens.lg
  const { prefs, save } = usePrefs()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const { me, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const collapsed = prefs.sidebarCollapsed
  const can = usePermissionCheck()
  const canSearch = can(['NOTES_VIEW'])
  const items = buildNav(can)
  const selected = selectedKey(location.pathname)
  const trialDays = me?.tenant?.trialEndsOn ? Math.max(0, dayjs(me.tenant.trialEndsOn).diff(dayjs(), 'day')) : null

  const menu = (
    <Menu
      mode="inline"
      items={items}
      selectedKeys={[selected]}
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
            <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{me?.name}</div>
            <div className="p-muted" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{me?.email}</div>
            {me?.tenant?.name && <div className="p-muted" style={{ fontSize: 12, whiteSpace: 'normal' }}>{me.tenant.name}</div>}
          </div>
        ),
      },
      { type: 'divider' as const },
      { key: '/account', icon: <UserOutlined />, label: 'Profile' },
      { key: '/account?tab=preferences', icon: <SkinOutlined />, label: 'UI preferences' },
      { key: '/settings', icon: <SettingOutlined />, label: 'Workspace settings' },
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
            <div style={{ flex: 1 }}>{menu}</div>
            {!collapsed && trialDays !== null && (
              <div className="p-sider-footer">
                <Tag color="cyan" style={{ marginBottom: 6 }}>Free trial</Tag>
                <div className="p-muted" style={{ fontSize: 12 }}>{trialDays} days left. No card needed.</div>
              </div>
            )}
          </div>
        </Sider>
      )}
      <Drawer open={isMobile && drawerOpen} onClose={() => setDrawerOpen(false)} placement="left" size={280} styles={{ body: { padding: 0 } }} title={<Logo size={28} />}>
        {menu}
      </Drawer>
      <Layout>
        <Header className="p-header">
          {isMobile ? (
            <Button type="text" icon={<MenuOutlined />} onClick={() => setDrawerOpen(true)} aria-label="Open menu" />
          ) : (
            <Tooltip title={collapsed ? 'Expand menu' : 'Collapse menu'}>
              <Button
                type="text"
                icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                onClick={() => save({ sidebarCollapsed: !collapsed })}
                aria-label="Toggle menu"
              />
            </Tooltip>
          )}
          {isMobile && <Logo size={26} showText={!!screens.sm} />}
          {!isMobile && canSearch && <HeaderSearch />}
          <div className="p-header-spacer" />
          <Space size={4}>
            <ThemeSwitcher />
            <Dropdown menu={userMenu} trigger={['click']} placement="bottomRight">
              <Button type="text" style={{ height: 40, paddingInline: 6 }} aria-label="Account menu">
                <Space size={8}>
                  <Avatar size={30} style={{ background: 'var(--p-primary)' }}>{me?.name?.[0] ?? 'U'}</Avatar>
                  {screens.xl && (
                    <Tooltip title={me?.tenant?.name} placement="bottomLeft">
                      <span style={{ textAlign: 'left', lineHeight: 1.2, display: 'inline-block', maxWidth: 220, verticalAlign: 'middle' }}>
                        <span style={{ display: 'block', fontWeight: 600, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{me?.name}</span>
                        <span className="p-muted" style={{ display: 'block', fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{me?.tenant?.name}</span>
                      </span>
                    </Tooltip>
                  )}
                </Space>
              </Button>
            </Dropdown>
          </Space>
        </Header>
        {/* Makes room for the docked assistant panel (body.p-assist-docked, 1200 px and up). */}
        <Content className="p-app-content">
          <div className="p-content">
            {/* React Router runs navigations as transitions, so this shows on a first load only, never in place of the current page. */}
            <Suspense fallback={<Skeleton className="p-route-fallback" active paragraph={{ rows: 8 }} />}>
              <Outlet />
            </Suspense>
          </div>
        </Content>
      </Layout>
    </Layout>
  )
}
