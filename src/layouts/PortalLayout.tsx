import { Suspense } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { Avatar, Button, Dropdown, Grid, Layout, Menu, Result, Select, Skeleton, Space } from 'antd'
import { CheckSquareOutlined, EditOutlined, FolderOpenOutlined, HomeOutlined, LogoutOutlined, MessageOutlined, UserOutlined } from '@ant-design/icons'
import { useAuth } from '../auth/AuthProvider'
import { ThemeSwitcher } from '../components/ThemeSwitcher'
import { LogoMark } from '../components/Logo'
import { IdleTimeout } from '../features/session/IdleTimeout'
import { NotificationBell } from '../features/notifications/NotificationBell'
import { PortalProfileProvider } from '../features/portal/profile'
import { usePortalProfile } from '../features/portal/profileContext'

const { Header, Content } = Layout

/** X1 portal menu: Home, Documents, Requests, Messages, Signatures, Profile. */
const PORTAL_NAV = [
  { key: '/portal', label: 'Home', icon: <HomeOutlined /> },
  { key: '/portal/documents', label: 'Documents', icon: <FolderOpenOutlined /> },
  { key: '/portal/requests', label: 'Requests', icon: <CheckSquareOutlined /> },
  { key: '/portal/messages', label: 'Messages', icon: <MessageOutlined /> },
  { key: '/portal/signatures', label: 'Signatures', icon: <EditOutlined /> },
  { key: '/portal/profile', label: 'Profile', icon: <UserOutlined /> },
]

function selected(pathname: string) {
  const hit = [...PORTAL_NAV].reverse().find((i) => i.key !== '/portal' && pathname.startsWith(i.key))
  return hit?.key ?? '/portal'
}

/** The client portal shell, in the firm's branding. Under 768 px the menu becomes a bottom bar. */
export function PortalLayout() {
  return (
    <PortalProfileProvider>
      <PortalShell />
      <IdleTimeout />
    </PortalProfileProvider>
  )
}

function ProfileSwitcher() {
  const { profiles, active, setActive } = usePortalProfile()
  if (profiles.length < 2) return null
  return (
    <Select
      aria-label="Profile"
      size="middle"
      value={active?.clientId}
      onChange={setActive}
      style={{ minWidth: 160, maxWidth: 240 }}
      options={profiles.map((p) => ({ value: p.clientId, label: p.displayName }))}
    />
  )
}

function PortalShell() {
  const { me, signOut } = useAuth()
  const { active } = usePortalProfile()
  const navigate = useNavigate()
  const location = useLocation()
  const screens = Grid.useBreakpoint()
  const mobile = !screens.md
  const firm = me?.firm
  const key = selected(location.pathname)
  const logo = firm?.branding.logoUrl ? <img src={firm.branding.logoUrl} alt="" height={30} style={{ display: 'block' }} /> : <LogoMark size={30} />

  return (
    <Layout style={{ minHeight: '100vh' }} className="p-portal">
      <Header className="p-header p-portal-header" style={firm?.branding.brandColor ? { borderTop: `3px solid ${firm.branding.brandColor}` } : undefined}>
        <div className="p-clickable" style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }} onClick={() => navigate('/portal')}>
          {logo}
          {!mobile && <b className="p-truncate" style={{ maxWidth: 260 }}>{firm?.name}</b>}
        </div>
        {!mobile && (
          <Menu
            mode="horizontal"
            aria-label="Portal menu"
            selectedKeys={[key]}
            items={PORTAL_NAV}
            onClick={({ key: k }) => navigate(k)}
            style={{ flex: 1, minWidth: 0, borderBottom: 0, background: 'transparent' }}
          />
        )}
        {mobile && <div className="p-header-spacer" />}
        <Space size={4}>
          <ProfileSwitcher />
          <NotificationBell allLink="/portal" />
          {!mobile && <ThemeSwitcher />}
          <Dropdown
            trigger={['click']}
            placement="bottomRight"
            menu={{
              items: [
                { key: 'who', disabled: true, label: <div><b>{me?.user.name}</b><div className="p-muted" style={{ fontSize: 12 }}>{me?.user.email}</div></div> },
                { type: 'divider' },
                { key: 'profile', icon: <UserOutlined />, label: 'Profile' },
                { key: 'signout', icon: <LogoutOutlined />, label: 'Sign out', danger: true },
              ],
              onClick: async ({ key: k }) => {
                if (k === 'profile') navigate('/portal/profile')
                else {
                  await signOut()
                  navigate('/signin')
                }
              },
            }}
          >
            <Button type="text" style={{ paddingInline: 4 }}>
              <span className="p-sr-only">Account menu</span>
              <Avatar size={30} className="p-initial" data-initial={me?.user.name?.[0] ?? ''} style={{ background: firm?.branding.brandColor ?? 'var(--p-primary)' }} />
            </Button>
          </Dropdown>
        </Space>
      </Header>
      <Content className="p-app-content">
        <main className={`p-content p-portal-content ${mobile ? 'p-has-bottom-nav' : ''}`} id="main">
          {active ? (
            <Suspense fallback={<Skeleton active paragraph={{ rows: 8 }} />}>
              <Outlet />
            </Suspense>
          ) : (
            <Result status="info" title="Your sign-in is not linked to a client profile yet" subTitle="Contact your firm. They can link your account to your profile." />
          )}
        </main>
      </Content>
      {mobile && (
        <nav className="p-bottom-nav" aria-label="Portal menu">
          {PORTAL_NAV.map((i) => (
            <button key={i.key} type="button" className={i.key === key ? 'active' : ''} aria-current={i.key === key ? 'page' : undefined} onClick={() => navigate(i.key)}>
              {i.icon}
              <span>{i.label}</span>
            </button>
          ))}
        </nav>
      )}
    </Layout>
  )
}
