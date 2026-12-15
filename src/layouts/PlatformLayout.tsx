import { Suspense } from 'react'
import { Outlet, useNavigate } from 'react-router'
import { Button, Layout, Skeleton } from 'antd'
import { LogoutOutlined } from '@ant-design/icons'
import { AppLogo } from '../components/ui/AppLogo'
import { ThemeSwitcher } from '../components/ThemeSwitcher'
import { useAuth } from '../auth/AuthProvider'
import { IdleTimeout } from '../features/session/IdleTimeout'
import { DemoBanner } from '../components/DemoBanner'
import { signOutOfMicrosoft, useMicrosoftAccount } from '../auth/microsoftAccount'
import { env } from '../config/env'

/** The platform administrator's shell (R14.9): no firm data, only the firm list. */
export default function PlatformLayout() {
  const { me, signOut } = useAuth()
  const microsoftAccount = useMicrosoftAccount()
  const navigate = useNavigate()
  return (
    <Layout className="app-shell">
      <DemoBanner />
      <Layout.Header className="p-portal-header">
        <AppLogo size="sm" />
        <span className="app-eyebrow">Platform</span>
        <div className="app-header-spacer" />
        <div className="app-header-tools">
          <span className="p-muted app-small p-hide-mobile">{me?.user.email}</span>
          <ThemeSwitcher />
          <Button
            icon={<LogoutOutlined />}
            onClick={async () => {
              await signOut()
              navigate('/signin')
            }}
          >
            Sign out
          </Button>
          {env.platformAuth === 'easyauth' && (
            <Button danger title={microsoftAccount ? `Signed in with Microsoft as ${microsoftAccount}` : undefined} onClick={() => signOutOfMicrosoft(signOut)}>
              Sign out of Microsoft
            </Button>
          )}
        </div>
      </Layout.Header>
      <Layout.Content className="p-app-content">
        <main className="app-content" id="main">
          <Suspense fallback={<Skeleton active />}>
            <Outlet />
          </Suspense>
        </main>
      </Layout.Content>
      <IdleTimeout />
    </Layout>
  )
}
