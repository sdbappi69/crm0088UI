import { Button, Col, DatePicker, Drawer, Form, Input, InputNumber, Row, Select, Space, Switch, Typography } from 'antd'
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { useApiError } from '../../api/errors'
import { useMut } from '../../api/useMut'
import { useDocTypes, useRequestTemplates } from '../admin/api'
import { ClientPicker } from '../clients/ClientPicker'
import { useTerms } from '../terms/useTerm'
import { reqKeys, requestsApi } from './api'
import type { DocumentRequest } from '../../api/types'

/** R12.1, R12.2: create a request from a template or blank, with items, due date, instructions and reminders. */
export function RequestForm({ onClose, onSaved, clientId, engagementId }: { onClose: () => void; onSaved: (r: DocumentRequest) => void; clientId?: string; engagementId?: string | null }) {
  const [form] = Form.useForm()
  const t = useTerms()
  const templates = useRequestTemplates()
  const types = useDocTypes()
  const showError = useApiError()
  const create = useMut(requestsApi.create, reqKeys.all)
  const reminderOn = Form.useWatch(['reminder', 'enabled'], form)
  const submit = async () => {
    const v = await form.validateFields().catch(() => null)
    if (!v) return
    try {
      const r = await create.mutateAsync({ ...v, engagementId: engagementId ?? null, dueDate: v.dueDate ? dayjs(v.dueDate).format('YYYY-MM-DD') : null })
      onSaved(r)
    } catch (e) {
      showError(e, { form })
    }
  }
  return (
    <Drawer open onClose={onClose} title="New document request" size={640} destroyOnHidden extra={<Space><Button onClick={onClose}>Cancel</Button><Button type="primary" loading={create.isPending} onClick={submit}>Send request</Button></Space>}>
      <Form form={form} layout="vertical" preserve={false} requiredMark="optional" initialValues={{ clientId, items: [{ name: '', required: true }], reminder: { enabled: true, everyDays: 7, afterDueEveryDays: 3, max: 5 } }}>
        <Form.Item name="clientId" label={t.client} rules={[{ required: true, message: `Pick a ${t.lc.client}` }]}>
          <ClientPicker onChange={(v) => form.setFieldValue('clientId', v)} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item label="Start from a template">
          <Select
            allowClear
            placeholder="Blank request"
            aria-label="Template"
            options={(templates.data ?? []).map((x) => ({ value: x.id, label: x.name }))}
            onChange={(id) => {
              const tpl = templates.data?.find((x) => x.id === id)
              if (!tpl) return
              form.setFieldsValue({ title: form.getFieldValue('title') || tpl.name, items: tpl.items.map((i) => ({ ...i })) })
            }}
          />
        </Form.Item>
        <Form.Item name="title" label="Title" rules={[{ required: true, whitespace: true, message: 'Enter a title' }]}><Input maxLength={200} /></Form.Item>
        <Form.Item name="instructions" label="Instructions for the client"><Input.TextArea autoSize={{ minRows: 2 }} maxLength={4000} /></Form.Item>
        <Form.Item name="dueDate" label="Due date"><DatePicker disabledDate={(d) => d.isBefore(dayjs(), 'day')} /></Form.Item>
        <Typography.Text strong>Items</Typography.Text>
        <Form.List name="items">
          {(fields, { add, remove, move }) => (
            <>
              {fields.map((f, i) => (
                <div key={f.key} className="p-card" style={{ padding: 10, marginTop: 8 }}>
                  <Row gutter={8} align="middle">
                    <Col flex="auto"><Form.Item name={[f.name, 'name']} rules={[{ required: true, whitespace: true, message: 'Name the item' }]} style={{ marginBottom: 6 }}><Input placeholder="For example: W-2 from each employer" aria-label={`Item ${i + 1} name`} /></Form.Item></Col>
                    <Col><Space size={0}>
                      <Button type="text" size="small" icon={<ArrowUpOutlined />} aria-label="Move up" disabled={i === 0} onClick={() => move(i, i - 1)} />
                      <Button type="text" size="small" icon={<ArrowDownOutlined />} aria-label="Move down" disabled={i === fields.length - 1} onClick={() => move(i, i + 1)} />
                      <Button type="text" size="small" danger icon={<DeleteOutlined />} aria-label={`Remove item ${i + 1}`} disabled={fields.length === 1} onClick={() => remove(f.name)} />
                    </Space></Col>
                  </Row>
                  <Row gutter={8}>
                    <Col xs={24} sm={12}><Form.Item name={[f.name, 'description']} style={{ marginBottom: 0 }}><Input placeholder="Details (optional)" aria-label={`Item ${i + 1} details`} /></Form.Item></Col>
                    <Col xs={14} sm={7}><Form.Item name={[f.name, 'docType']} style={{ marginBottom: 0 }}><Select allowClear placeholder="Type" aria-label={`Item ${i + 1} type`} options={(types.data ?? []).map((x) => ({ value: x.key, label: x.label }))} /></Form.Item></Col>
                    <Col xs={10} sm={5}><Form.Item name={[f.name, 'required']} valuePropName="checked" style={{ marginBottom: 0 }}><Switch checkedChildren="Required" unCheckedChildren="Optional" /></Form.Item></Col>
                  </Row>
                </div>
              ))}
              <Button icon={<PlusOutlined />} onClick={() => add({ name: '', required: true })} style={{ marginTop: 8 }}>Add item</Button>
            </>
          )}
        </Form.List>
        <Typography.Paragraph strong style={{ marginTop: 16, marginBottom: 4 }}>Reminders</Typography.Paragraph>
        <Space wrap align="start">
          <Form.Item name={['reminder', 'enabled']} valuePropName="checked" label="Automatic"><Switch /></Form.Item>
          <Form.Item name={['reminder', 'everyDays']} label="Every (days)"><InputNumber min={1} max={30} disabled={!reminderOn} /></Form.Item>
          <Form.Item name={['reminder', 'afterDueEveryDays']} label="After due, every"><InputNumber min={1} max={30} disabled={!reminderOn} /></Form.Item>
          <Form.Item name={['reminder', 'max']} label="At most"><InputNumber min={0} max={20} disabled={!reminderOn} /></Form.Item>
        </Space>
        <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>Reminder emails say only that documents are needed and link to the portal.</Typography.Paragraph>
      </Form>
    </Drawer>
  )
}
