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
      <h1 className="app-h1">Sign in</h1>
      <Typography.Paragraph type="secondary">Welcome to {brand.name}.</Typography.Paragraph>
      {idleMinutes && <Alert type="warning" showIcon className="app-mb-4" title={`You were signed out after ${idleMinutes} minutes without activity.`} />}

      {adapter.interaction === 'redirect' ? (
        <Button type="primary" size="large" block className="p-auth-submit" icon={<WindowsFilled />} loading={loading} onClick={() => submit()}>
          Continue to secure sign-in
        </Button>
      ) : (
        <>
          <Alert
            type="info"
            showIcon
            className="p-auth-demo"
            title="Demo mode"
            description="Any password works. Pick a demo user to see what each role, a client or the platform administrator can do."
          />
          <div className="p-auth-demo-as">
            <Typography.Text type="secondary">Demo as:</Typography.Text>
            <Select
              aria-label="Demo role"
              className="app-grow"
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
              label="Password"
              rules={[{ required: true, message: 'Enter your password' }]}
            >
              <Input.Password size="large" prefix={<LockOutlined className="p-muted" />} autoComplete="current-password" />
            </Form.Item>
            <div className="p-auth-row">
              <Form.Item name="remember" valuePropName="checked" noStyle>
                <Checkbox>Keep me signed in</Checkbox>
              </Form.Item>
              {resetOn && <Link to="/forgot-password">Forgot password?</Link>}
            </div>
            <Button type="primary" htmlType="submit" size="large" block className="p-auth-submit" loading={loading}>
              Sign in
            </Button>
          </Form>
          {microsoftOn && (
            <>
              <Divider plain>
                <span className="p-muted app-small">or</span>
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

      <p className="p-auth-note">
        {adapter.interaction === 'redirect' ? '' : 'This is development sign-in: any password works and nothing is checked against a directory. '}
        Accounts are created by your firm. Clients join through the invitation link in their email.
      </p>
    </div>
  )
}
