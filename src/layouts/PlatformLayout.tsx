import { Suspense } from 'react'
import { Outlet, useNavigate } from 'react-router'
import { Button, Layout, Skeleton } from 'antd'
import { LogoutOutlined } from '@ant-design/icons'
import { AppLogo } from '../components/ui/AppLogo'
import { ThemeSwitcher } from '../components/ThemeSwitcher'
import { useAuth } from '../auth/AuthProvider'
import { IdleTimeout } from '../features/session/IdleTimeout'

/** The platform administrator's shell (R14.9): no firm data, only the firm list. */
export default function PlatformLayout() {
  const { me, signOut } = useAuth()
  const navigate = useNavigate()
  return (
    <Layout className="app-shell">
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
