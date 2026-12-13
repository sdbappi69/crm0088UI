import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { App, Button, Checkbox, Form, Input, Progress, Typography } from 'antd'
import { LockOutlined, MailOutlined, UserOutlined, WindowsFilled } from '@ant-design/icons'
import { useAuth } from '../../auth/AuthProvider'

function strength(pw: string) {
  let s = 0
  if (pw.length >= 8) s++
  if (pw.length >= 12) s++
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++
  if (/\d/.test(pw)) s++
  if (/[^A-Za-z0-9]/.test(pw)) s++
  return s
}

export default function SignUp() {
  const { signUp, adapter } = useAuth()
  const navigate = useNavigate()
  const { message } = App.useApp()
  const [loading, setLoading] = useState(false)
  const [pw, setPw] = useState('')
  const score = strength(pw)

  const submit = async (values?: { name: string; email: string; password: string }) => {
    setLoading(true)
    try {
      await signUp(values)
      navigate('/onboarding', { replace: true })
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <Typography.Title level={2} style={{ marginBottom: 4, letterSpacing: '-0.02em' }}>
        Create your account
      </Typography.Title>
      <Typography.Paragraph type="secondary">Free trial. No credit card. Set up your workspace in a minute.</Typography.Paragraph>

      {adapter.interaction === 'redirect' ? (
        <Button type="primary" size="large" block icon={<WindowsFilled />} loading={loading} onClick={() => submit()}>
          Continue to secure sign-up
        </Button>
      ) : (
        <Form layout="vertical" requiredMark={false} onFinish={submit}>
          <Form.Item name="name" label="Full name" rules={[{ required: true, message: 'Enter your name' }]}>
            <Input size="large" prefix={<UserOutlined className="p-muted" />} autoComplete="name" placeholder="Jane Smith" />
          </Form.Item>
          <Form.Item name="email" label="Work email" rules={[{ required: true, type: 'email', message: 'Enter a valid email' }]}>
            <Input size="large" prefix={<MailOutlined className="p-muted" />} autoComplete="email" placeholder="jane@example.com" />
          </Form.Item>
          <Form.Item
            name="password"
            label="Password"
            extra={pw ? <Progress percent={score * 20} showInfo={false} size="small" strokeColor={score < 3 ? '#ef4444' : score < 4 ? '#f59e0b' : '#16a34a'} /> : 'At least 12 characters. Mix letters, numbers and symbols.'}
            rules={[{ required: true, min: 8, message: 'Use at least 8 characters' }]}
          >
            <Input.Password size="large" prefix={<LockOutlined className="p-muted" />} autoComplete="new-password" onChange={(e) => setPw(e.target.value)} />
          </Form.Item>
          <Form.Item name="terms" valuePropName="checked" rules={[{ validator: (_, v) => (v ? Promise.resolve() : Promise.reject(new Error('Please accept the terms'))) }]}>
            <Checkbox>
              I agree to the <a>Terms of Service</a> and <a>Privacy Policy</a>
            </Checkbox>
          </Form.Item>
          <Button type="primary" htmlType="submit" size="large" block loading={loading}>
            Create account
          </Button>
        </Form>
      )}
      <Typography.Paragraph style={{ marginTop: 24, textAlign: 'center' }}>
        Already have an account? <Link to="/signin">Sign in</Link>
      </Typography.Paragraph>
    </div>
  )
}
