import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Navigate, useNavigate, useParams } from 'react-router'
import { Alert, App, Button, Card, Checkbox, Col, DatePicker, Form, Input, InputNumber, Result, Row, Select, Space, Spin, Switch, Typography } from 'antd'
import dayjs from 'dayjs'
import { useApiError } from '../../api/errors'
import { formatTinInput, validateEin, validateSsn } from '../clients/tin'
import { US_STATES } from '../clients/labels'
import { pk, portalApi, usePortal } from './api'
import { useClientId } from './profileContext'
import type { PortalOnboarding as Ob, Question } from '../../api/types'

/** R11.4: the intake questionnaire. Save progress and come back, then submit. */
export default function PortalOnboarding() {
  const { id } = useParams()
  const list = usePortal('onboarding', portalApi.onboarding)
  if (!id) {
    if (list.isPending) return <div className="p-portal-page"><Spin /></div>
    const next = (list.data ?? []).find((o) => !o.submitted && o.questionnaireId) ?? list.data?.[0]
    return next ? <Navigate to={`/portal/onboarding/${next.id}`} replace /> : <Navigate to="/portal" replace />
  }
  const ob = list.data?.find((o) => o.id === id)
  if (list.isPending) return <div className="p-portal-page"><Spin /></div>
  if (!ob) return <div className="p-portal-page"><Result status="404" title="Nothing to fill in here" /></div>
  return <Questionnaire key={ob.id} ob={ob} />
}

function Questionnaire({ ob }: { ob: Ob }) {
  const clientId = useClientId()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const showError = useApiError()
  const { message } = App.useApp()
  const [form] = Form.useForm()
  const [busy, setBusy] = useState<'save' | 'submit' | null>(null)
  const qn = useQuery({ queryKey: pk(clientId, 'questionnaire', ob.id), queryFn: () => portalApi.questionnaire(ob.id), enabled: !!ob.questionnaireId })
  if (ob.submitted) {
    return (
      <div className="p-portal-page">
        <Result status="success" title="Thank you, your answers were sent" subTitle="Your firm will review them. Check Requests for any documents they need." extra={<Button type="primary" onClick={() => navigate('/portal/requests')}>See requests</Button>} />
      </div>
    )
  }
  if (!qn.data) return <div className="p-portal-page"><Spin /></div>
  const initial = Object.fromEntries(Object.entries(ob.answers).filter(([, v]) => v !== '[provided]').map(([k, v]) => {
    const q = qn.data.questions.find((x) => x.key === k)
    return [k, q?.type === 'DATE' && typeof v === 'string' && v ? dayjs(v) : v]
  }))
  const values = () => {
    const v = form.getFieldsValue(true) as Record<string, unknown>
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, dayjs.isDayjs(x) ? x.format('YYYY-MM-DD') : x]))
  }
  const save = async (submit: boolean) => {
    if (submit && !(await form.validateFields().catch(() => null))) return
    setBusy(submit ? 'submit' : 'save')
    try {
      await portalApi.answers(ob.id, values(), submit)
      await qc.invalidateQueries({ queryKey: pk(clientId) })
      message.success(submit ? 'Answers sent' : 'Progress saved. You can come back any time.')
    } catch (e) {
      showError(e, { form })
    } finally {
      setBusy(null)
    }
  }
  return (
    <div className="p-portal-page">
      <Typography.Title level={3} style={{ marginTop: 0 }}>{qn.data.name}</Typography.Title>
      <Alert type="info" showIcon title="Your answers are saved securely. Tax ID numbers are never stored with your draft: enter them when you submit." style={{ marginBottom: 16 }} />
      <Card>
        <Form form={form} layout="vertical" initialValues={initial} requiredMark="optional">
          {qn.data.questions.map((q) => <QuestionField key={q.key} q={q} />)}
        </Form>
      </Card>
      <Space style={{ marginTop: 16, width: '100%' }} direction="vertical">
        <Button block onClick={() => save(false)} loading={busy === 'save'}>Save and finish later</Button>
        <Button block type="primary" onClick={() => save(true)} loading={busy === 'submit'}>Submit answers</Button>
      </Space>
    </div>
  )
}

function QuestionField({ q }: { q: Question }) {
  const rules = q.required ? [{ required: true, message: `${q.label} is required` }] : []
  const name = q.key
  switch (q.type) {
    case 'TEXTAREA': return <Form.Item name={name} label={q.label} rules={rules}><Input.TextArea autoSize={{ minRows: 3 }} maxLength={4000} /></Form.Item>
    case 'NUMBER': return <Form.Item name={name} label={q.label} rules={rules}><InputNumber style={{ width: '100%' }} /></Form.Item>
    case 'DATE': return <Form.Item name={name} label={q.label} rules={rules}><DatePicker style={{ width: '100%' }} /></Form.Item>
    case 'SELECT': return <Form.Item name={name} label={q.label} rules={rules}><Select allowClear options={q.options.map((o) => ({ value: o, label: o }))} /></Form.Item>
    case 'MULTISELECT': return <Form.Item name={name} label={q.label} rules={rules}><Checkbox.Group options={q.options} /></Form.Item>
    case 'BOOLEAN': return <Form.Item name={name} label={q.label} valuePropName="checked"><Switch /></Form.Item>
    case 'EMAIL': return <Form.Item name={name} label={q.label} rules={[...rules, { type: 'email', message: 'Enter a valid email' }]}><Input inputMode="email" autoComplete="email" /></Form.Item>
    case 'PHONE': return <Form.Item name={name} label={q.label} rules={rules}><Input inputMode="tel" autoComplete="tel" /></Form.Item>
    case 'SSN':
    case 'EIN': {
      const kind = q.type
      return (
        <Form.Item name={name} label={q.label} rules={[...rules, { validator: (_, v) => { const e = v ? (kind === 'SSN' ? validateSsn(v) : validateEin(v)) : null; return e ? Promise.reject(new Error(e)) : Promise.resolve() } }]} normalize={(v: string) => formatTinInput(v ?? '', kind)}>
          <Input.Password inputMode="numeric" autoComplete="off" visibilityToggle placeholder={kind === 'SSN' ? '123-45-6789' : '12-3456789'} />
        </Form.Item>
      )
    }
    case 'ADDRESS':
      return (
        <Form.Item label={q.label} required={q.required}>
          <Form.Item name={[name, 'line1']} rules={rules} style={{ marginBottom: 8 }}><Input placeholder="Street" autoComplete="address-line1" aria-label={`${q.label} street`} /></Form.Item>
          <Row gutter={8}>
            <Col xs={24} sm={10}><Form.Item name={[name, 'city']} style={{ marginBottom: 0 }}><Input placeholder="City" aria-label={`${q.label} city`} /></Form.Item></Col>
            <Col xs={12} sm={6}><Form.Item name={[name, 'state']} style={{ marginBottom: 0 }}><Select showSearch placeholder="State" aria-label={`${q.label} state`} options={US_STATES.map((s) => ({ value: s, label: s }))} /></Form.Item></Col>
            <Col xs={12} sm={8}><Form.Item name={[name, 'zip']} style={{ marginBottom: 0 }}><Input placeholder="ZIP" inputMode="numeric" aria-label={`${q.label} ZIP`} /></Form.Item></Col>
          </Row>
        </Form.Item>
      )
    default: return <Form.Item name={name} label={q.label} rules={rules}><Input maxLength={200} /></Form.Item>
  }
}
