import { useState, type KeyboardEvent } from 'react'
import { IDLE_FLAG } from '../../features/session/IdleTimeout'
import { Link, useLocation, useNavigate } from 'react-router'
import { Alert, Button, Checkbox, Divider, Form, Input, Select, Typography } from 'antd'
import { LockOutlined, MailOutlined, WindowsFilled } from '@ant-design/icons'
import { useAuth } from '../../auth/AuthProvider'
import { DEMO_USER, DEMO_USERS } from '../../mocks/demoUsers'
import { useAvailable } from '../../config/availability'
import { brand } from '../../config/brand'
import { StatusTag } from '../../components/ui/StatusTag'

interface Values {
  email: string
  password?: string
  remember?: boolean
}

export default function SignIn() {
  const { signIn, adapter } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [capsLock, setCapsLock] = useState(false)
  const [form] = Form.useForm()
  const resetOn = useAvailable('auth.passwordReset')
  // Development sign-in (the mock adapter) checks no password, so the field waits for a real provider.
  const passwordOn = adapter.kind !== 'mock'
  const from = (location.state as { from?: string } | null)?.from
  const [idleMinutes] = useState(() => {
    const v = sessionStorage.getItem(IDLE_FLAG)
    sessionStorage.removeItem(IDLE_FLAG)
    return v
  })

  const submit = async (values?: Values) => {
    setLoading(true)
    setError(null)
    try {
      await signIn(values)
      // Without a deep link, RedirectIfSignedIn sends each kind of user home (staff, portal or platform).
      if (from) navigate(from, { replace: true })
    } catch (e) {
      setError((e as Error).message || 'Sign-in failed. Try again.')
    } finally {
      setLoading(false)
    }
  }
  const watchCaps = (e: KeyboardEvent) => setCapsLock(e.getModifierState?.('CapsLock') ?? false)

  return (
    <div className="p-signin">
      <span className="app-eyebrow">Welcome back</span>
      <h1 className="app-h1">Sign in</h1>
      <Typography.Paragraph type="secondary" className="p-signin-lede">Welcome to {brand.name}.</Typography.Paragraph>
      {idleMinutes && <Alert type="warning" showIcon className="app-mb-4" title={`You were signed out after ${idleMinutes} minutes without activity.`} />}
      {error && <Alert type="error" showIcon role="alert" className="app-mb-4" title={error} />}

      {adapter.interaction === 'redirect' ? (
        <Button type="primary" size="large" block className="p-auth-submit" icon={<WindowsFilled />} loading={loading} onClick={() => submit()}>
          Continue to secure sign-in
        </Button>
      ) : (
        <>
          <div className="p-auth-demo-as">
            <Typography.Text type="secondary" className="app-small">Demo as</Typography.Text>
            <Select
              aria-label="Demo role"
              className="app-grow"
              defaultValue={DEMO_USER.email}
              onChange={(email: string) => form.setFieldValue('email', email)}
              options={DEMO_USERS.map((u) => ({ value: u.email, label: `${u.label}: ${u.name}` }))}
            />
          </div>
          <Form form={form} layout="vertical" requiredMark={false} onFinish={submit} initialValues={{ email: DEMO_USER.email, remember: true }}>
            <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email', message: 'Enter a valid email' }]}>
              {/* The first field of the page: focused so the keyboard can start right away. */}
              <Input size="large" prefix={<MailOutlined className="p-muted" />} autoComplete="username" autoFocus onKeyDown={watchCaps} onKeyUp={watchCaps} />
            </Form.Item>
            {passwordOn && (
              <Form.Item name="password" label="Password" rules={[{ required: true, message: 'Enter your password' }]}>
                <Input.Password size="large" prefix={<LockOutlined className="p-muted" />} autoComplete="current-password" onKeyDown={watchCaps} onKeyUp={watchCaps} />
              </Form.Item>
            )}
            {capsLock && (
              <p className="p-signin-caps" role="status">
                Caps Lock is on.
              </p>
            )}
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
          <Divider plain className="p-signin-or">
            <span className="p-muted app-small">or</span>
          </Divider>
          {/* Microsoft Entra ID sign-in comes at go-live (VITE_AUTH_PROVIDER=entra). */}
          <Button size="large" block disabled icon={<WindowsFilled />} className="p-signin-ms">
            Continue with Microsoft
            <StatusTag tone="neutral">Coming soon</StatusTag>
          </Button>
        </>
      )}

      <div className="p-signin-links">
        <Link to="/portal">Client? Open the client portal</Link>
        <Link to="/signup">Create your firm account</Link>
      </div>
      <p className="p-auth-note">
        {adapter.interaction === 'redirect' ? '' : 'This is development sign-in: any email works and nothing is checked against a directory. '}
        Accounts are created by your firm. Clients join through the invitation link in their email.
      </p>
    </div>
  )
}
