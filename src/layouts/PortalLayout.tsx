import { Suspense } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { Button, Dropdown, Grid, Layout, Menu, Result, Select, Skeleton } from 'antd'
import { CheckSquareOutlined, EditOutlined, FolderOpenOutlined, HomeOutlined, LogoutOutlined, MessageOutlined, UserOutlined } from '@ant-design/icons'
import { useAuth } from '../auth/AuthProvider'
import { DemoBanner } from '../components/DemoBanner'
import { MS_SIGNOUT_KEY, microsoftMenuItems, signOutOfMicrosoft, useMicrosoftAccount } from '../auth/microsoftAccount'
import { ThemeSwitcher } from '../components/ThemeSwitcher'
import { AppLogo } from '../components/ui/AppLogo'
import { UserAvatar } from '../components/ui/UserAvatar'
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
      className="p-portal-profile"
      options={profiles.map((p) => ({ value: p.clientId, label: p.displayName }))}
    />
  )
}

function PortalShell() {
  const { me, signOut } = useAuth()
  const microsoftAccount = useMicrosoftAccount()
  const { active } = usePortalProfile()
  const navigate = useNavigate()
  const location = useLocation()
  const screens = Grid.useBreakpoint()
  const mobile = !screens.md
  const firm = me?.firm
  const key = selected(location.pathname)

  return (
    <Layout className="p-portal app-shell">
      <DemoBanner />
      <Header className="p-portal-header">
        <button type="button" className="p-portal-home" onClick={() => navigate('/portal')}>
          <AppLogo name={firm?.name} logoUrl={firm?.branding.logoUrl ?? undefined} size="sm" showName={!mobile} />
          <span className="p-sr-only"> home</span>
        </button>
        {!mobile && (
          <Menu
            mode="horizontal"
            aria-label="Portal menu"
            selectedKeys={[key]}
            items={PORTAL_NAV}
            onClick={({ key: k }) => navigate(k)}
            className="p-portal-menu"
          />
        )}
        {mobile && <div className="app-header-spacer" />}
        <div className="app-header-tools">
          <ProfileSwitcher />
          <NotificationBell allLink="/portal" />
          {!mobile && <ThemeSwitcher />}
          <Dropdown
            trigger={['click']}
            placement="bottomRight"
            menu={{
              items: [
                { key: 'who', disabled: true, label: <div className="app-user-menu-who"><span className="app-block app-strong">{me?.user.name}</span><span className="app-block app-small app-muted">{me?.user.email}</span></div> },
                { type: 'divider' },
                { key: 'profile', icon: <UserOutlined />, label: 'Profile' },
                { key: 'signout', icon: <LogoutOutlined />, label: 'Sign out', danger: true },
                ...microsoftMenuItems(microsoftAccount),
              ],
              onClick: async ({ key: k }) => {
                if (k === 'profile') navigate('/portal/profile')
                else if (k === MS_SIGNOUT_KEY) await signOutOfMicrosoft(signOut)
                else if (k === 'signout') {
                  await signOut()
                  navigate('/signin')
                }
              },
            }}
          >
            <Button type="text" className="app-account-btn">
              <span className="p-sr-only">Account menu</span>
              <UserAvatar id={me?.user.id ?? 'me'} name={me?.user.name ?? ''} size="md" />
            </Button>
          </Dropdown>
        </div>
      </Header>
      <Content className="p-app-content">
        <main className={`p-portal-content ${mobile ? 'p-has-bottom-nav' : ''}`} id="main">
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
              <span className="p-bottom-nav-icon" aria-hidden>{i.icon}</span>
              <span>{i.label}</span>
            </button>
          ))}
        </nav>
      )}
    </Layout>
  )
}
