import { Suspense } from 'react'
import { Outlet, useNavigate } from 'react-router'
import { Button, Layout, Skeleton, Space } from 'antd'
import { LogoutOutlined } from '@ant-design/icons'
import { Logo } from '../components/Logo'
import { ThemeSwitcher } from '../components/ThemeSwitcher'
import { useAuth } from '../auth/AuthProvider'
import { IdleTimeout } from '../features/session/IdleTimeout'

/** The platform administrator's shell (R14.9): no firm data, only the firm list. */
export default function PlatformLayout() {
  const { me, signOut } = useAuth()
  const navigate = useNavigate()
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Header className="p-header">
        <Logo size={28} />
        <span className="p-muted">Platform</span>
        <div className="p-header-spacer" />
        <Space>
          <span className="p-muted" style={{ fontSize: 13 }}>{me?.user.email}</span>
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
        </Space>
      </Layout.Header>
      <Layout.Content className="p-app-content">
        <main className="p-content" id="main">
          <Suspense fallback={<Skeleton active />}>
            <Outlet />
          </Suspense>
        </main>
      </Layout.Content>
      <IdleTimeout />
    </Layout>
  )
}
