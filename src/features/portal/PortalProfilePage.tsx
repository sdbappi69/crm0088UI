import { useQueryClient } from '@tanstack/react-query'
import { App, Button, Card, Col, Form, Input, Row, Select, Spin, Typography } from 'antd'
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import { useApiError } from '../../api/errors'
import { US_STATES } from '../clients/labels'
import { pk, portalApi, usePortal } from './api'
import { useClientId } from './profileContext'
import type { PortalClientProfile } from '../../api/types'

/** R6.5: the client keeps their contact details current. Names and tax ids change only through the firm. */
export default function PortalProfilePage() {
  const clientId = useClientId()
  const profile = usePortal('profile', portalApi.profile)
  if (!profile.data) return <div className="p-portal-page"><Spin /></div>
  return <ProfileForm key={clientId} p={profile.data} />
}

function ProfileForm({ p }: { p: PortalClientProfile }) {
  const clientId = useClientId()
  const qc = useQueryClient()
  const [form] = Form.useForm()
  const showError = useApiError()
  const { message } = App.useApp()
  const contacts = (name: 'emails' | 'phones', label: string) => (
    <Form.List name={name}>
      {(fields, { add, remove }) => (
        <>
          {fields.map((f) => (
            <Row key={f.key} gutter={8} align="middle">
              <Col flex="110px"><Form.Item name={[f.name, 'label']} style={{ marginBottom: 8 }}><Input placeholder="Label" aria-label={`${label} label`} /></Form.Item></Col>
              <Col flex="auto"><Form.Item name={[f.name, 'value']} style={{ marginBottom: 8 }} rules={[{ required: true, message: `Enter the ${label.toLowerCase()}` }, ...(name === 'emails' ? [{ type: 'email' as const, message: 'Enter a valid email' }] : [])]}><Input aria-label={label} inputMode={name === 'emails' ? 'email' : 'tel'} /></Form.Item></Col>
              <Col><Button type="text" danger icon={<DeleteOutlined />} aria-label={`Remove ${label.toLowerCase()}`} onClick={() => remove(f.name)} style={{ marginBottom: 8 }} /></Col>
            </Row>
          ))}
          <Button size="small" icon={<PlusOutlined />} onClick={() => add({ label: '', value: '', primary: fields.length === 0 })}>Add {label.toLowerCase()}</Button>
        </>
      )}
    </Form.List>
  )
  return (
    <div className="p-portal-page">
      <Typography.Title level={3} style={{ marginTop: 0 }}>Profile</Typography.Title>
      <Card style={{ marginBottom: 16 }}>
        <Typography.Text strong>{p.displayName}</Typography.Text>
        <div><Typography.Text type="secondary">Client number {p.clientNumber}</Typography.Text></div>
        <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginTop: 8, marginBottom: 0 }}>To change your name or tax ID, send your firm a message.</Typography.Paragraph>
      </Card>
      <Form
        form={form}
        layout="vertical"
        initialValues={{ emails: p.emails, phones: p.phones, addresses: p.addresses }}
        onFinish={async (v) => {
          try {
            await portalApi.saveProfile(clientId, v)
            await qc.invalidateQueries({ queryKey: pk(clientId, 'profile') })
            message.success('Saved. Your firm has been told.')
          } catch (e) {
            showError(e, { form })
          }
        }}
      >
        <Card title="Email" size="small" style={{ marginBottom: 12 }}>{contacts('emails', 'Email')}</Card>
        <Card title="Phone" size="small" style={{ marginBottom: 12 }}>{contacts('phones', 'Phone')}</Card>
        <Card title="Address" size="small" style={{ marginBottom: 12 }}>
          <Form.List name="addresses">
            {(fields, { add, remove }) => (
              <>
                {fields.map((f) => (
                  <div key={f.key} style={{ marginBottom: 12 }}>
                    <Form.Item name={[f.name, 'line1']} label="Street" rules={[{ required: true, message: 'Enter the street' }]} style={{ marginBottom: 8 }}><Input autoComplete="address-line1" /></Form.Item>
                    <Row gutter={8}>
                      <Col xs={24} sm={10}><Form.Item name={[f.name, 'city']} label="City" style={{ marginBottom: 8 }}><Input autoComplete="address-level2" /></Form.Item></Col>
                      <Col xs={12} sm={6}><Form.Item name={[f.name, 'state']} label="State" style={{ marginBottom: 8 }}><Select showSearch options={US_STATES.map((s) => ({ value: s, label: s }))} /></Form.Item></Col>
                      <Col xs={12} sm={8}><Form.Item name={[f.name, 'zip']} label="ZIP" rules={[{ pattern: /^\d{5}(-\d{4})?$/, message: '5 digits' }]} style={{ marginBottom: 8 }}><Input inputMode="numeric" autoComplete="postal-code" /></Form.Item></Col>
                    </Row>
                    <Button size="small" danger type="link" onClick={() => remove(f.name)} style={{ padding: 0 }}>Remove address</Button>
                  </div>
                ))}
                {fields.length === 0 && <Button size="small" icon={<PlusOutlined />} onClick={() => add({ label: 'Home', line1: '', country: 'US' })}>Add address</Button>}
              </>
            )}
          </Form.List>
        </Card>
        <Button type="primary" htmlType="submit" block>Save changes</Button>
      </Form>
    </div>
  )
}
