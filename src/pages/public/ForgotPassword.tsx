import { useState } from 'react'
import { Link } from 'react-router'
import { Button, Form, Input, Result, Typography } from 'antd'
import { MailOutlined } from '@ant-design/icons'
import { useAuth } from '../../auth/AuthProvider'
import { isDemo, useAvailable } from '../../config/availability'
import { DemoTitle } from '../../demo/Demo'

export default function ForgotPassword() {
  const { resetPassword } = useAuth()
  const [sent, setSent] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const available = useAvailable('auth.passwordReset')
  const demo = isDemo('auth.passwordReset')

  // With demo features off and no Entra ID, there is no reset to offer (auth.passwordReset).
  if (!available)
    return (
      <div>
        <Typography.Title level={2} style={{ marginBottom: 4 }}>Reset your password</Typography.Title>
        <Typography.Paragraph type="secondary">Password reset isn't available yet. Ask an Owner or Admin for help.</Typography.Paragraph>
        <Link to="/signin">Back to sign in</Link>
      </div>
    )

  if (sent)
    return (
      <Result
        status="success"
        title={demo ? <DemoTitle>Check your email</DemoTitle> : 'Check your email'}
        subTitle={demo ? `Demo: with Microsoft Entra ID connected, ${sent} would get a reset link. No email is sent in the demo.` : `If an account exists for ${sent}, we sent a link to reset your password.`}
        extra={<Link to="/signin"><Button type="primary">Back to sign in</Button></Link>}
      />
    )

  return (
    <div>
      <Typography.Title level={2} style={{ marginBottom: 4 }}>Reset your password</Typography.Title>
      <Typography.Paragraph type="secondary">Enter your work email and we will send you a reset link.</Typography.Paragraph>
      <Form
        layout="vertical"
        requiredMark={false}
        onFinish={async ({ email }) => {
          setLoading(true)
          await resetPassword(email)
          setLoading(false)
          setSent(email)
        }}
      >
        <Form.Item name="email" label="Work email" rules={[{ required: true, type: 'email' }]}>
          <Input size="large" prefix={<MailOutlined className="p-muted" />} />
        </Form.Item>
        <Button type="primary" htmlType="submit" size="large" block loading={loading}>Send reset link</Button>
      </Form>
      <Typography.Paragraph style={{ marginTop: 24, textAlign: 'center' }}>
        <Link to="/signin">Back to sign in</Link>
      </Typography.Paragraph>
    </div>
  )
}
