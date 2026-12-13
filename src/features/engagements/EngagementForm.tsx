import { Button, DatePicker, Drawer, Form, Input, InputNumber, Select, Space } from 'antd'
import dayjs from 'dayjs'
import { useApiError } from '../../api/errors'
import { useMut } from '../../api/useMut'
import { useAuth } from '../../auth/AuthProvider'
import { useServiceTypes, useWorkflowTemplates } from '../admin/api'
import { ClientPicker } from '../clients/ClientPicker'
import { useTerms } from '../terms/useTerm'
import { engagementsApi, WORK_KEYS } from './api'
import { PRIORITY } from './work'
import type { Engagement } from '../../api/types'

/** R8.1: create an engagement. The server creates the stage tasks from the workflow template. */
export function EngagementForm({ clientId, onClose, onSaved }: { clientId?: string; onClose: () => void; onSaved: (e: Engagement) => void }) {
  const [form] = Form.useForm()
  const t = useTerms()
  const { me } = useAuth()
  const services = useServiceTypes()
  const templates = useWorkflowTemplates()
  const showError = useApiError()
  const create = useMut(engagementsApi.create, ...WORK_KEYS)
  const legal = me?.firm?.industry !== undefined && me.firm.industry !== 'ACCOUNTING'
  const submit = async () => {
    const v = await form.validateFields().catch(() => null)
    if (!v) return
    try {
      onSaved(await create.mutateAsync({ ...v, dueDate: v.dueDate ? dayjs(v.dueDate).format('YYYY-MM-DD') : null }))
    } catch (e) {
      showError(e, { form })
    }
  }
  return (
    <Drawer open onClose={onClose} title={`New ${t.lc.engagement}`} size={560} destroyOnHidden extra={<Space><Button onClick={onClose}>Cancel</Button><Button type="primary" loading={create.isPending} onClick={submit}>Create</Button></Space>}>
      <Form form={form} layout="vertical" preserve={false} requiredMark="optional" initialValues={{ clientId, year: new Date().getFullYear() - 1, priority: 'NORMAL' }}>
        <Form.Item name="clientId" label={t.client} rules={[{ required: true, message: `Pick a ${t.lc.client}` }]}>
          <ClientPicker onChange={(v) => form.setFieldValue('clientId', v)} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="serviceTypeKey" label="Service" rules={[{ required: true, message: 'Pick a service' }]}>
          <Select
            placeholder="Choose a service"
            options={(services.data ?? []).map((s) => ({ value: s.key, label: s.name }))}
            onChange={(key) => {
              const s = services.data?.find((x) => x.key === key)
              if (!form.getFieldValue('title') && s) form.setFieldValue('title', `${s.name} ${form.getFieldValue('year') ?? ''}`.trim())
              if (s?.workflowTemplateId) form.setFieldValue('workflowTemplateId', s.workflowTemplateId)
            }}
          />
        </Form.Item>
        <Space.Compact block>
          <Form.Item name="year" label={t.year} rules={[{ required: true, message: `Enter the ${t.lc.year}` }]} style={{ width: 140 }}>
            <InputNumber min={1990} max={2100} style={{ width: '100%' }} />
          </Form.Item>
        </Space.Compact>
        <Form.Item name="title" label="Title" rules={[{ required: true, whitespace: true, message: 'Enter a title' }]}><Input maxLength={200} /></Form.Item>
        <Form.Item name="workflowTemplateId" label="Workflow" extra="Defaults to the service's workflow.">
          <Select allowClear placeholder="Service default" options={(templates.data ?? []).map((x) => ({ value: x.id, label: `${x.name} (${x.stages.length} stages)` }))} />
        </Form.Item>
        <Space wrap size={16}>
          <Form.Item name="dueDate" label="Due date"><DatePicker /></Form.Item>
          <Form.Item name="priority" label="Priority"><Select style={{ width: 140 }} options={Object.entries(PRIORITY).map(([k, v]) => ({ value: k, label: v.label }))} /></Form.Item>
        </Space>
        <Form.Item name="caseNumber" label={legal ? 'Case or matter number' : 'Reference number'}><Input maxLength={60} /></Form.Item>
        <Form.Item name="instructions" label="Instructions for the team"><Input.TextArea autoSize={{ minRows: 2 }} maxLength={4000} /></Form.Item>
      </Form>
    </Drawer>
  )
}
