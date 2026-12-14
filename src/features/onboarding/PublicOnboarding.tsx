import { useState, type CSSProperties } from 'react'
import { resolveBrand } from '../../theme/brandColors'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router'
import { Alert, Button, Card, Form, Input, Result, Spin, Typography } from 'antd'
import { useAuth } from '../../auth/AuthProvider'
import { ApiError } from '../../api/http'
import { useApiError } from '../../api/errors'
import { onboardingApi } from './api'

/** R11.2: the page behind the invitation link. Firm branding, then registration; with dev auth we sign in right away. */
export default function PublicOnboarding() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const { signIn } = useAuth()
  const showError = useApiError()
  const [busy, setBusy] = useState(false)
  const info = useQuery({ queryKey: ['public-onboarding', token], queryFn: () => onboardingApi.publicGet(token), retry: false })

  if (info.isPending) return <div className="p-onboard"><Spin /></div>
  if (info.isError) {
    const msg = info.error instanceof ApiError ? info.error.message || info.error.title : 'This link does not work.'
    return (
      <div className="p-onboard">
        <Result status="warning" title="This invitation link cannot be used" subTitle={msg} extra={<Button onClick={() => navigate('/signin')}>Go to sign in</Button>} />
      </div>
    )
  }
  const d = info.data
  const brandVars = { '--app-gradient-base': resolveBrand('light', d.branding.brandColor).gradientBase } as CSSProperties
  return (
    <div className="p-onboard">
      <Card className="p-onboard-card" style={brandVars}>
        <div className="app-gradient-bar" aria-hidden />
        {d.branding.logoUrl ? <img src={d.branding.logoUrl} alt={d.firmName} className="p-onboard-logo" /> : <div className="app-eyebrow">{d.firmName}</div>}
        <Typography.Title level={3} className="app-mt-2">Welcome, {d.name.split(' ')[0]}</Typography.Title>
        <Typography.Paragraph>{d.firmName} invited you to its secure client portal. Create your account to {d.questionnaire ? 'answer a few questions and ' : ''}share documents safely.</Typography.Paragraph>
        <Form
          layout="vertical"
          requiredMark={false}
          initialValues={{ name: d.name, email: d.email }}
          onFinish={async (v: { name: string; email: string }) => {
            setBusy(true)
            try {
              const r = await onboardingApi.register(token, { name: v.name.trim(), email: d.email })
              // Dev auth (D1): sign in as the new user. With a real identity provider this becomes a password or magic-link step.
              await signIn({ email: r.email })
              navigate('/portal/onboarding', { replace: true })
            } catch (e) {
              showError(e)
            } finally {
              setBusy(false)
            }
          }}
        >
          <Form.Item name="name" label="Your name" rules={[{ required: true, whitespace: true, message: 'Enter your name' }]}><Input autoComplete="name" /></Form.Item>
          <Form.Item name="email" label="Email" extra="The address the invitation was sent to."><Input disabled /></Form.Item>
          <Button type="primary" htmlType="submit" block loading={busy}>Create my account</Button>
        </Form>
        <Alert type="info" showIcon style={{ marginTop: 16 }} title="Your information is encrypted in transit and stored securely. The firm will never ask for your password by email." />
      </Card>
    </div>
  )
}
