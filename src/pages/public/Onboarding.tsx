import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, Card, Col, Form, Input, Result, Row, Steps, Typography } from 'antd'
import { BankOutlined, ShopOutlined } from '@ant-design/icons'
import { Logo } from '../../components/Logo'
import { ThemeSegmented } from '../../components/ThemeSwitcher'
import { useAuth } from '../../auth/AuthProvider'
import { meApi } from '../../api/endpoints'
import type { OnboardingRequest, TenantType } from '../../api/types'
import { parseFieldErrors, useApiError } from '../../api/errors'
import { brand } from '../../config/brand'

function TypeCard({ active, icon, title, text, onClick }: { active: boolean; icon: React.ReactNode; title: string; text: string; onClick: () => void }) {
  return (
    <Card
      hoverable
      onClick={onClick}
      style={{ borderColor: active ? 'var(--p-primary)' : undefined, borderWidth: 2, height: '100%' }}
      styles={{ body: { padding: 20 } }}
    >
      <div style={{ fontSize: 26, color: 'var(--p-primary)', marginBottom: 8 }}>{icon}</div>
      <Typography.Title level={5} style={{ margin: 0 }}>{title}</Typography.Title>
      <Typography.Text type="secondary">{text}</Typography.Text>
    </Card>
  )
}

/** First sign-in of a new user: create the workspace (POST /onboarding). The user becomes its Owner. */
export default function Onboarding() {
  const { me, setMe, signOut } = useAuth()
  const navigate = useNavigate()
  const showError = useApiError()
  const [step, setStep] = useState(0)
  const [type, setType] = useState<TenantType>('BUSINESS')
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm()

  const finish = async () => {
    await form.validateFields()
    const v = form.getFieldsValue(true)
    const req: OnboardingRequest = { type, legalName: v.legalName, phone: v.phone }
    setSaving(true)
    try {
      const updated = await meApi.onboard(req)
      setMe(updated)
      setStep(2)
    } catch (e) {
      if (parseFieldErrors(e).length) setStep(1)
      showError(e, { form })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', padding: '24px 16px' }}>
      <div style={{ maxWidth: 760, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28 }}>
          <Logo size={32} />
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <ThemeSegmented />
            <Button type="link" onClick={async () => { await signOut(); navigate('/signin') }}>Sign out</Button>
          </div>
        </div>
        <Typography.Title level={2} style={{ marginBottom: 4 }}>Welcome{me?.name ? `, ${me.name.split(' ')[0]}` : ''}. Let's set up your workspace.</Typography.Title>
        <Typography.Paragraph type="secondary">You can change any of this later in Settings.</Typography.Paragraph>
        <Steps current={step} style={{ margin: '24px 0' }} responsive items={[{ title: 'Workspace type' }, { title: 'Details' }, { title: 'Done' }]} />
        <Card>
          <Form form={form} layout="vertical" requiredMark="optional">
            {step === 0 && (
              <>
                <Typography.Title level={5}>How will you use {brand.name}?</Typography.Title>
                <Row gutter={[16, 16]}>
                  <Col xs={24} md={12}>
                    <TypeCard active={type === 'BUSINESS'} icon={<ShopOutlined />} title="My own business" text="One workspace for my team." onClick={() => setType('BUSINESS')} />
                  </Col>
                  <Col xs={24} md={12}>
                    <TypeCard active={type === 'FIRM'} icon={<BankOutlined />} title="A firm with clients" text="One workspace for a firm that serves many clients." onClick={() => setType('FIRM')} />
                  </Col>
                </Row>
              </>
            )}
            {step === 1 && (
              <Row gutter={16}>
                <Col xs={24} md={16}>
                  <Form.Item name="legalName" label={type === 'FIRM' ? 'Firm name' : 'Business name'} rules={[{ required: true, whitespace: true }, { max: 200 }]}>
                    <Input placeholder="Acme LLC" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name="phone" label="Phone">
                    <Input placeholder="(555) 555-0100" />
                  </Form.Item>
                </Col>
              </Row>
            )}
            {step === 2 && (
              <Result
                status="success"
                title="Your workspace is ready"
                subTitle="Next: write your first note or invite your team."
                extra={<Button type="primary" size="large" onClick={() => navigate('/dashboard', { replace: true })}>Go to dashboard</Button>}
              />
            )}
          </Form>
          {step < 2 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
              <Button disabled={step === 0} onClick={() => setStep(step - 1)}>Back</Button>
              <Button type="primary" loading={saving} onClick={() => (step === 1 ? finish() : setStep(step + 1))}>
                {step === 1 ? 'Create workspace' : 'Continue'}
              </Button>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
