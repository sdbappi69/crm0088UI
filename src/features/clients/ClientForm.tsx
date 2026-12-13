import { useState } from 'react'
import { Button, Checkbox, Col, DatePicker, Divider, Drawer, Form, Input, InputNumber, Row, Segmented, Select, Space, Switch, Typography } from 'antd'
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { useCustomFields, useServiceTypes, useUsers } from '../admin/api'
import { useApiError } from '../../api/errors'
import { useTerms } from '../terms/useTerm'
import { clientsApi, useClientMutation } from './api'
import { ENTITY_LABEL, US_STATES } from './labels'
import { formatTinInput, validateEin, validateSsn } from './tin'
import type { Client, ClientInput, ClientType, CustomField, EntityType } from '../../api/types'

type Values = ClientInput & { dob?: dayjs.Dayjs | null }

const toValues = (c: Client | null): Values =>
  c
    ? { ...c, dob: c.individual?.dateOfBirth ? dayjs(c.individual.dateOfBirth) : null }
    : { type: 'INDIVIDUAL', status: 'ACTIVE', individual: { firstName: '', lastName: '' }, business: { legalName: '', entityType: 'LLC' }, emails: [{ label: 'Personal', value: '', primary: true }], phones: [{ label: 'Mobile', value: '', primary: true }], addresses: [], tags: [], serviceTypeKeys: [], assignedUserIds: [], customFields: {} }

function CustomFieldInput({ f }: { f: CustomField }) {
  const name = ['customFields', f.key]
  const rules = f.required ? [{ required: true, message: `${f.label} is required` }] : []
  switch (f.type) {
    case 'NUMBER':
      return <Form.Item name={name} label={f.label} rules={rules}><InputNumber style={{ width: '100%' }} /></Form.Item>
    case 'DATE':
      return <Form.Item name={name} label={f.label} rules={rules} getValueProps={(v) => ({ value: v ? dayjs(v) : null })} normalize={(v) => (v ? dayjs(v).format('YYYY-MM-DD') : null)}><DatePicker style={{ width: '100%' }} /></Form.Item>
    case 'SELECT':
      return <Form.Item name={name} label={f.label} rules={rules}><Select allowClear options={f.options.map((o) => ({ value: o, label: o }))} /></Form.Item>
    case 'BOOLEAN':
      return <Form.Item name={name} label={f.label} valuePropName="checked"><Switch /></Form.Item>
    default:
      return <Form.Item name={name} label={f.label} rules={rules}><Input maxLength={200} /></Form.Item>
  }
}

/** Contact list editor (emails or phones). */
function Contacts({ name, label, type }: { name: 'emails' | 'phones'; label: string; type: 'email' | 'phone' }) {
  return (
    <Form.List name={name}>
      {(fields, { add, remove }) => (
        <div>
          <Typography.Text>{label}</Typography.Text>
          {fields.map((f) => (
            <Row key={f.key} gutter={8} align="top" style={{ marginTop: 6 }}>
              <Col span={6}><Form.Item name={[f.name, 'label']} noStyle><Input aria-label={`${label} label`} placeholder="Label" /></Form.Item></Col>
              <Col span={13}>
                <Form.Item name={[f.name, 'value']} rules={type === 'email' ? [{ type: 'email', message: 'Enter a valid email' }] : []} style={{ marginBottom: 0 }}>
                  <Input aria-label={label} placeholder={type === 'email' ? 'name@example.com' : '(555) 555-0100'} inputMode={type === 'email' ? 'email' : 'tel'} />
                </Form.Item>
              </Col>
              <Col span={4}><Form.Item name={[f.name, 'primary']} valuePropName="checked" noStyle><Checkbox>Primary</Checkbox></Form.Item></Col>
              <Col span={1}><Button type="text" danger icon={<DeleteOutlined />} aria-label={`Remove ${type}`} onClick={() => remove(f.name)} /></Col>
            </Row>
          ))}
          <Button size="small" type="link" icon={<PlusOutlined />} onClick={() => add({ label: type === 'email' ? 'Work' : 'Mobile', value: '', primary: fields.length === 0 })}>Add {type}</Button>
        </div>
      )}
    </Form.List>
  )
}

/** R2.1, R2.2, R2.6: create or edit a client. SSN and EIN are write-only: the field is empty and replaces the stored number when filled. */
export function ClientForm({ open, client, onClose, onSaved }: { open: boolean; client: Client | null; onClose: () => void; onSaved?: (c: Client) => void }) {
  const [form] = Form.useForm<Values>()
  const t = useTerms()
  const showError = useApiError()
  const fields = useCustomFields()
  const services = useServiceTypes()
  const staff = useUsers({ status: 'ACTIVE', size: 100 })
  const [type, setType] = useState<ClientType>(client?.type ?? 'INDIVIDUAL')
  const save = useClientMutation((v: ClientInput) => (client ? clientsApi.update(client.id, v) : clientsApi.create(v)))
  const defs = (fields.data ?? []).filter((f) => f.appliesTo === 'ALL' || f.appliesTo === type)
  const hasTin = type === 'BUSINESS' ? !!client?.business?.einLast4 : !!client?.individual?.ssnLast4

  const submit = async () => {
    const v = await form.validateFields().catch(() => null)
    if (!v) return
    const { dob, ...rest } = v
    const body: ClientInput = {
      ...rest,
      type,
      individual: type === 'INDIVIDUAL' ? { ...rest.individual!, dateOfBirth: dob ? dob.format('YYYY-MM-DD') : null } : null,
      business: type === 'BUSINESS' ? rest.business! : null,
      emails: (rest.emails ?? []).filter((e) => e.value?.trim()),
      phones: (rest.phones ?? []).filter((p) => p.value?.trim()),
      ssn: type === 'INDIVIDUAL' && rest.ssn ? rest.ssn : undefined,
      ein: type === 'BUSINESS' && rest.ein ? rest.ein : undefined,
    }
    try {
      const saved = await save.mutateAsync(body)
      form.resetFields(['ssn', 'ein'])
      onSaved?.(saved)
      onClose()
    } catch (e) {
      showError(e, { form, fieldMap: { 'individual.firstName': 'individual.firstName' } })
    }
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={client ? `Edit ${client.displayName}` : `New ${t.lc.client}`}
      size={640}
      destroyOnHidden
      extra={
        <Space>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="primary" loading={save.isPending} onClick={submit}>{client ? 'Save' : `Create ${t.lc.client}`}</Button>
        </Space>
      }
    >
      <Form form={form} layout="vertical" requiredMark="optional" preserve={false} initialValues={toValues(client)}>
        {!client && (
          <Form.Item label="Type">
            <Segmented aria-label="Client type" value={type} onChange={(v) => setType(v as ClientType)} options={[{ value: 'INDIVIDUAL', label: 'Individual' }, { value: 'BUSINESS', label: 'Business' }]} />
          </Form.Item>
        )}
        {type === 'INDIVIDUAL' ? (
          <>
            <Row gutter={12}>
              <Col xs={24} sm={9}><Form.Item name={['individual', 'firstName']} label="First name" rules={[{ required: true, whitespace: true, message: 'Enter the first name' }]}><Input autoComplete="off" /></Form.Item></Col>
              <Col xs={24} sm={6}><Form.Item name={['individual', 'middleName']} label="Middle"><Input autoComplete="off" /></Form.Item></Col>
              <Col xs={24} sm={9}><Form.Item name={['individual', 'lastName']} label="Last name" rules={[{ required: true, whitespace: true, message: 'Enter the last name' }]}><Input autoComplete="off" /></Form.Item></Col>
            </Row>
            <Row gutter={12}>
              <Col xs={24} sm={12}><Form.Item name="dob" label="Date of birth"><DatePicker style={{ width: '100%' }} disabledDate={(d) => d.isAfter(dayjs())} /></Form.Item></Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="ssn"
                  label="SSN"
                  extra={hasTin ? `On file ending ${client?.individual?.ssnLast4}. Type a new one only to replace it.` : 'Stored encrypted. Only the last 4 digits are shown later.'}
                  normalize={(v) => formatTinInput(v ?? '', 'SSN')}
                  rules={[{ validator: async (_, v) => { const e = validateSsn(v ?? ''); if (e) throw new Error(e) } }]}
                >
                  <Input.Password autoComplete="off" placeholder="123-45-6789" inputMode="numeric" visibilityToggle />
                </Form.Item>
              </Col>
            </Row>
          </>
        ) : (
          <>
            <Row gutter={12}>
              <Col xs={24} sm={14}><Form.Item name={['business', 'legalName']} label="Legal name" rules={[{ required: true, whitespace: true, message: 'Enter the legal name' }]}><Input autoComplete="off" /></Form.Item></Col>
              <Col xs={24} sm={10}><Form.Item name={['business', 'dba']} label="Doing business as"><Input /></Form.Item></Col>
            </Row>
            <Row gutter={12}>
              <Col xs={24} sm={8}><Form.Item name={['business', 'entityType']} label="Entity type" rules={[{ required: true }]}><Select options={(Object.keys(ENTITY_LABEL) as EntityType[]).map((k) => ({ value: k, label: ENTITY_LABEL[k] }))} /></Form.Item></Col>
              <Col xs={12} sm={6}><Form.Item name={['business', 'stateOfFormation']} label="State"><Select allowClear showSearch options={US_STATES.map((s) => ({ value: s, label: s }))} /></Form.Item></Col>
              <Col xs={12} sm={10}>
                <Form.Item
                  name="ein"
                  label="EIN"
                  extra={hasTin ? `On file ending ${client?.business?.einLast4}.` : 'Stored encrypted.'}
                  normalize={(v) => formatTinInput(v ?? '', 'EIN')}
                  rules={[{ validator: async (_, v) => { const e = validateEin(v ?? ''); if (e) throw new Error(e) } }]}
                >
                  <Input.Password autoComplete="off" placeholder="12-3456789" inputMode="numeric" />
                </Form.Item>
              </Col>
            </Row>
          </>
        )}
        <Divider titlePlacement="start">Contact</Divider>
        <Contacts name="emails" label="Email" type="email" />
        <div style={{ height: 12 }} />
        <Contacts name="phones" label="Phone" type="phone" />
        <Form.List name="addresses">
          {(items, { add, remove }) => (
            <div style={{ marginTop: 12 }}>
              <Typography.Text>Addresses</Typography.Text>
              {items.map((f) => (
                <div key={f.key} className="p-card" style={{ padding: 10, marginTop: 6 }}>
                  <Row gutter={8}>
                    <Col span={18}><Form.Item name={[f.name, 'line1']} label="Street" rules={[{ required: true, message: 'Enter the street' }]}><Input /></Form.Item></Col>
                    <Col span={6}><Form.Item name={[f.name, 'label']} label="Label"><Input /></Form.Item></Col>
                    <Col xs={24} sm={10}><Form.Item name={[f.name, 'city']} label="City"><Input /></Form.Item></Col>
                    <Col xs={12} sm={6}><Form.Item name={[f.name, 'state']} label="State"><Select showSearch options={US_STATES.map((s) => ({ value: s, label: s }))} /></Form.Item></Col>
                    <Col xs={12} sm={8}><Form.Item name={[f.name, 'zip']} label="ZIP" rules={[{ pattern: /^\d{5}(-\d{4})?$/, message: '5 digits' }]}><Input inputMode="numeric" /></Form.Item></Col>
                  </Row>
                  <Button size="small" danger type="link" onClick={() => remove(f.name)}>Remove address</Button>
                </div>
              ))}
              <Button size="small" type="link" icon={<PlusOutlined />} onClick={() => add({ label: 'Home', line1: '', city: '', state: 'GA', zip: '', country: 'US' })}>Add address</Button>
            </div>
          )}
        </Form.List>
        <Divider titlePlacement="start">Work</Divider>
        <Form.Item name="assignedUserIds" label={`Assigned ${t.lc.caseworker}s and staff`}>
          <Select mode="multiple" optionFilterProp="label" options={(staff.data?.items ?? []).filter((u) => u.kind === 'STAFF').map((u) => ({ value: u.id, label: u.name }))} />
        </Form.Item>
        <Form.Item name="serviceTypeKeys" label="Services">
          <Select mode="multiple" options={(services.data ?? []).map((s) => ({ value: s.key, label: s.name }))} />
        </Form.Item>
        <Row gutter={12}>
          <Col xs={24} sm={14}><Form.Item name="tags" label="Tags"><Select mode="tags" tokenSeparators={[',']} /></Form.Item></Col>
          <Col xs={24} sm={10}><Form.Item name="caseNumber" label="Case number"><Input /></Form.Item></Col>
        </Row>
        {!client && (
          <Form.Item name="status" label="Status">
            <Select options={[{ value: 'ACTIVE', label: 'Active' }, { value: 'PROSPECTIVE', label: 'Prospective' }]} />
          </Form.Item>
        )}
        {defs.length > 0 && <Divider titlePlacement="start">More details</Divider>}
        <Row gutter={12}>
          {defs.map((f) => (
            <Col xs={24} sm={12} key={f.id}><CustomFieldInput f={f} /></Col>
          ))}
        </Row>
      </Form>
    </Drawer>
  )
}
