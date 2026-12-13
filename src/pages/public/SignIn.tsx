import { useState } from 'react'
import { IDLE_FLAG } from '../../features/session/IdleTimeout'
import { Link, useLocation, useNavigate } from 'react-router'
import { Alert, App, Button, Checkbox, Divider, Form, Input, Select, Typography } from 'antd'
import { LockOutlined, MailOutlined, WindowsFilled } from '@ant-design/icons'
import { useAuth } from '../../auth/AuthProvider'
import { DEMO_USER, DEMO_USERS } from '../../mocks/demoUsers'
import { useAvailable } from '../../config/availability'
import { brand } from '../../config/brand'

export default function SignIn() {
  const { signIn, adapter } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { message, modal } = App.useApp()
  const [loading, setLoading] = useState(false)
  const [form] = Form.useForm()
  const resetOn = useAvailable('auth.passwordReset')
  const microsoftOn = useAvailable('auth.microsoftSignIn')
  const from = (location.state as { from?: string } | null)?.from
  const [idleMinutes] = useState(() => {
    const v = sessionStorage.getItem(IDLE_FLAG)
    sessionStorage.removeItem(IDLE_FLAG)
    return v
  })

  const submit = async (values?: { email: string; password: string; remember?: boolean }) => {
    setLoading(true)
    try {
      await signIn(values)
      // Without a deep link, RedirectIfSignedIn sends each kind of user home (staff, portal or platform).
      if (from) navigate(from, { replace: true })
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <Typography.Title level={2} style={{ marginBottom: 4, letterSpacing: '-0.02em' }}>
        Welcome back
      </Typography.Title>
      <Typography.Paragraph type="secondary">Sign in to {brand.name}.</Typography.Paragraph>
      {idleMinutes && <Alert type="warning" showIcon style={{ marginBottom: 16 }} title={`You were signed out after ${idleMinutes} minutes without activity.`} />}

      {adapter.interaction === 'redirect' ? (
        <Button type="primary" size="large" block icon={<WindowsFilled />} loading={loading} onClick={() => submit()}>
          Continue to secure sign-in
        </Button>
      ) : (
        <>
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 20 }}
            title="Demo mode"
            description="Any password works. Pick a demo user to see what each role, a client or the platform administrator can do."
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
            <Typography.Text type="secondary">Demo as:</Typography.Text>
            <Select
              aria-label="Demo role"
              size="small"
              style={{ width: 280 }}
              defaultValue={DEMO_USER.email}
              onChange={(email: string) => form.setFieldValue('email', email)}
              options={DEMO_USERS.map((u) => ({ value: u.email, label: `${u.label}: ${u.name}` }))}
            />
          </div>
          <Form form={form} layout="vertical" requiredMark={false} onFinish={submit} initialValues={{ email: DEMO_USER.email, password: 'demo-password', remember: true }}>
            <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email', message: 'Enter a valid email' }]}>
              <Input size="large" prefix={<MailOutlined className="p-muted" />} autoComplete="email" />
            </Form.Item>
            <Form.Item
              name="password"
              label={
                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                  <span>Password</span>
                </div>
              }
              rules={[{ required: true, message: 'Enter your password' }]}
            >
              <Input.Password size="large" prefix={<LockOutlined className="p-muted" />} autoComplete="current-password" />
            </Form.Item>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <Form.Item name="remember" valuePropName="checked" noStyle>
                <Checkbox>Keep me signed in</Checkbox>
              </Form.Item>
              {resetOn && <Link to="/forgot-password">Forgot password?</Link>}
            </div>
            <Button type="primary" htmlType="submit" size="large" block loading={loading}>
              Sign in
            </Button>
          </Form>
          {microsoftOn && (
            <>
              <Divider plain>
                <span className="p-muted" style={{ fontSize: 12 }}>or</span>
              </Divider>
              {/* Without Entra ID (VITE_AUTH_PROVIDER=entra) this only explains, in a real dialog. */}
              <Button
                size="large"
                block
                icon={<WindowsFilled />}
                onClick={() => modal.info({ title: 'Sign in with Microsoft', content: 'Microsoft sign-in will be enabled when Entra ID is connected.', okText: 'OK' })}
              >
                Sign in with Microsoft
              </Button>
            </>
          )}
        </>
      )}

      <Typography.Paragraph type="secondary" style={{ marginTop: 24, textAlign: 'center', fontSize: 13 }}>
        Accounts are created by your firm. Clients join through the invitation link in their email.
      </Typography.Paragraph>
    </div>
  )
}
