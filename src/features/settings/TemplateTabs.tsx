import { useRef } from 'react'
import { Button, Col, Dropdown, Form, Input, Row, Select, Space, Switch, Tag, Typography, type FormInstance } from 'antd'
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import type { TextAreaRef } from 'antd/es/input/TextArea'
import { CrudTab } from './CrudTab'
import {
  customFieldsApi,
  messageTemplatesApi,
  questionnairesApi,
  requestTemplatesApi,
  serviceTypesApi,
  useCrud,
  useCustomFields,
  useDocTypes,
  useFolderTemplates,
  useMessageTemplates,
  useQuestionnaires,
  useRequestTemplates,
  useRoles,
  useServiceTypes,
  useWorkflowTemplates,
  workflowTemplatesApi,
} from '../admin/api'
import { PLACEHOLDERS } from './placeholders'
import { CLIENT_STAGES, CLIENT_STAGE_LABEL } from '../engagements/workflow'
import { useTerms } from '../terms/useTerm'
import type { CustomField, MessageTemplate, Question, Questionnaire, RequestTemplate, ServiceType, WorkflowTemplate } from '../../api/types'

const KEY_RULE = { pattern: /^[a-z][a-z0-9_]*$/, message: 'Lower case letters, digits and _ only' }
const lines = (v: string | string[] | undefined) => (Array.isArray(v) ? v : (v ?? '').split('\n').map((s) => s.trim()).filter(Boolean))

function RemoveButton({ onClick, label }: { onClick: () => void; label: string }) {
  return <Button type="text" danger icon={<DeleteOutlined />} aria-label={label} onClick={onClick} />
}

/** R2.6: extra fields on client profiles. */
export function CustomFieldsTab() {
  const q = useCustomFields()
  return (
    <CrudTab<CustomField>
      noun="Custom field"
      intro="Extra fields shown on client profiles. Keys are used in exports and cannot contain spaces."
      query={q}
      crud={useCrud(customFieldsApi, 'custom-fields')}
      empty={{ key: '', label: '', type: 'TEXT', options: [], appliesTo: 'ALL', required: false }}
      toBody={(v) => ({ ...v, options: v.type === 'SELECT' ? lines(v.options) : [] })}
      columns={[
        { title: 'Label', dataIndex: 'label' },
        { title: 'Key', dataIndex: 'key', render: (v) => <code>{v}</code> },
        { title: 'Type', dataIndex: 'type' },
        { title: 'Applies to', dataIndex: 'appliesTo', render: (v) => (v === 'ALL' ? 'All clients' : v === 'INDIVIDUAL' ? 'Individuals' : 'Businesses') },
        { title: 'Required', dataIndex: 'required', render: (v) => (v ? 'Yes' : 'No') },
      ]}
      fields={(form) => (
        <>
          <Row gutter={12}>
            <Col span={12}><Form.Item name="label" label="Label" rules={[{ required: true, whitespace: true }]}><Input /></Form.Item></Col>
            <Col span={12}><Form.Item name="key" label="Key" rules={[{ required: true }, KEY_RULE]}><Input /></Form.Item></Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="type" label="Type">
                <Select options={['TEXT', 'NUMBER', 'DATE', 'SELECT', 'BOOLEAN'].map((t) => ({ value: t, label: t.charAt(0) + t.slice(1).toLowerCase() }))} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="appliesTo" label="Applies to">
                <Select options={[{ value: 'ALL', label: 'All clients' }, { value: 'INDIVIDUAL', label: 'Individuals' }, { value: 'BUSINESS', label: 'Businesses' }]} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item noStyle shouldUpdate={(a, b) => a.type !== b.type}>
            {() =>
              form.getFieldValue('type') === 'SELECT' && (
                <Form.Item name="options" label="Options, one per line" getValueProps={(v) => ({ value: Array.isArray(v) ? v.join('\n') : v })} rules={[{ required: true }]}>
                  <Input.TextArea rows={4} />
                </Form.Item>
              )
            }
          </Form.Item>
          <Form.Item name="required" label="Required" valuePropName="checked"><Switch /></Form.Item>
        </>
      )}
    />
  )
}

/** R5.1: service types pick the workflow and folder templates for a new engagement. */
export function ServiceTypesTab() {
  const q = useServiceTypes()
  const wf = useWorkflowTemplates()
  const ft = useFolderTemplates()
  const name = (list: { id: string; name: string }[] | undefined, id: string | null) => list?.find((x) => x.id === id)?.name ?? <span className="p-muted">Default</span>
  return (
    <CrudTab<ServiceType>
      noun="Service type"
      intro="Kinds of work the firm does. Each new engagement copies its workflow."
      query={q}
      crud={useCrud(serviceTypesApi, 'service-types')}
      empty={{ key: '', name: '', workflowTemplateId: null, folderTemplateId: null }}
      columns={[
        { title: 'Name', dataIndex: 'name' },
        { title: 'Key', dataIndex: 'key', render: (v) => <code>{v}</code> },
        { title: 'Workflow', dataIndex: 'workflowTemplateId', render: (v) => name(wf.data, v) },
        { title: 'Folders', dataIndex: 'folderTemplateId', render: (v) => name(ft.data, v) },
      ]}
      fields={() => (
        <>
          <Form.Item name="name" label="Name" rules={[{ required: true, whitespace: true }]}><Input /></Form.Item>
          <Form.Item name="key" label="Key" rules={[{ required: true }, { pattern: /^[A-Z][A-Z0-9_]*$/, message: 'Upper case letters, digits and _ only' }]}><Input /></Form.Item>
          <Form.Item name="workflowTemplateId" label="Workflow template"><Select allowClear placeholder="Default" options={(wf.data ?? []).map((w) => ({ value: w.id, label: w.name }))} /></Form.Item>
          <Form.Item name="folderTemplateId" label="Folder template"><Select allowClear placeholder="Default" options={(ft.data ?? []).map((w) => ({ value: w.id, label: w.name }))} /></Form.Item>
        </>
      )}
    />
  )
}

/** R5.2, R5.3: stages with default role, approval step, client-facing stage and checklist. */
export function WorkflowTemplatesTab() {
  const q = useWorkflowTemplates()
  const roles = useRoles()
  const st = useServiceTypes()
  const t = useTerms()
  const roleOptions = (roles.data ?? []).filter((r) => r.key !== 'CLIENT').map((r) => ({ value: r.key, label: r.name }))
  return (
    <CrudTab<WorkflowTemplate>
      noun="Workflow template"
      intro={`Stages an ${t.lc.engagement} moves through. Changing a template affects new ${t.lc.engagements} only.`}
      width={900}
      query={q}
      crud={useCrud(workflowTemplatesApi, 'workflow-templates')}
      empty={{ name: '', serviceTypeKey: null, stages: [{ key: 'INTAKE', name: 'Intake', defaultRoleKey: null, requiresApproval: false, clientStage: 'RECEIVED', checklist: [] }] }}
      columns={[
        { title: 'Name', dataIndex: 'name' },
        { title: 'Service type', dataIndex: 'serviceTypeKey', render: (v) => st.data?.find((s) => s.key === v)?.name ?? <span className="p-muted">Any</span> },
        { title: 'Stages', dataIndex: 'stages', render: (s: WorkflowTemplate['stages']) => <span>{s.map((x) => x.name).join(' > ')}</span> },
      ]}
      fields={() => (
        <>
          <Row gutter={12}>
            <Col xs={24} md={14}><Form.Item name="name" label="Name" rules={[{ required: true, whitespace: true }]}><Input /></Form.Item></Col>
            <Col xs={24} md={10}><Form.Item name="serviceTypeKey" label="Service type"><Select allowClear placeholder="Any" options={(st.data ?? []).map((s) => ({ value: s.key, label: s.name }))} /></Form.Item></Col>
          </Row>
          <Form.List name="stages" rules={[{ validator: async (_, v) => (v?.length ? undefined : Promise.reject(new Error('Add at least one stage'))) }]}>
            {(fields, { add, remove, move }, { errors }) => (
              <>
                {fields.map((f, i) => (
                  <div key={f.key} className="p-card" style={{ padding: 12, marginBottom: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Typography.Text strong>Stage {i + 1}</Typography.Text>
                      <Space size={0}>
                        <Button size="small" type="text" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label="Move up">Up</Button>
                        <Button size="small" type="text" disabled={i === fields.length - 1} onClick={() => move(i, i + 1)} aria-label="Move down">Down</Button>
                        <RemoveButton label={`Remove stage ${i + 1}`} onClick={() => remove(f.name)} />
                      </Space>
                    </div>
                    <Row gutter={12}>
                      <Col xs={24} md={8}><Form.Item name={[f.name, 'name']} label="Name" rules={[{ required: true, whitespace: true }]}><Input /></Form.Item></Col>
                      <Col xs={24} md={8}><Form.Item name={[f.name, 'key']} label="Key" rules={[{ required: true }, { pattern: /^[A-Z][A-Z0-9_]*$/, message: 'Upper case and _' }]}><Input /></Form.Item></Col>
                      <Col xs={24} md={8}><Form.Item name={[f.name, 'defaultRoleKey']} label="Default role"><Select allowClear options={roleOptions} /></Form.Item></Col>
                      <Col xs={24} md={8}><Form.Item name={[f.name, 'clientStage']} label="Client sees"><Select options={CLIENT_STAGES.map((c) => ({ value: c, label: CLIENT_STAGE_LABEL[c] }))} /></Form.Item></Col>
                      <Col xs={24} md={8}><Form.Item name={[f.name, 'requiresApproval']} label="Review stage (needs approval)" valuePropName="checked"><Switch /></Form.Item></Col>
                    </Row>
                    <Form.List name={[f.name, 'checklist']}>
                      {(items, ops) => (
                        <div>
                          <Typography.Text type="secondary">Checklist</Typography.Text>
                          {items.map((it) => (
                            <Space key={it.key} align="baseline" style={{ display: 'flex' }}>
                              <Form.Item name={[it.name, 'text']} rules={[{ required: true, whitespace: true, message: 'Enter the item' }]} style={{ flex: 1, minWidth: 260 }}><Input placeholder="Checklist item" /></Form.Item>
                              <Form.Item name={[it.name, 'required']} valuePropName="checked"><Switch checkedChildren="Required" unCheckedChildren="Optional" /></Form.Item>
                              <RemoveButton label="Remove item" onClick={() => ops.remove(it.name)} />
                            </Space>
                          ))}
                          <Button size="small" icon={<PlusOutlined />} onClick={() => ops.add({ text: '', required: true })}>Add checklist item</Button>
                        </div>
                      )}
                    </Form.List>
                  </div>
                ))}
                <Button icon={<PlusOutlined />} onClick={() => add({ key: '', name: '', defaultRoleKey: null, requiresApproval: false, clientStage: 'IN_PROGRESS', checklist: [] })}>Add stage</Button>
                <Form.ErrorList errors={errors} />
              </>
            )}
          </Form.List>
        </>
      )}
    />
  )
}

/** R8.2: reusable document request lists. */
export function RequestTemplatesTab() {
  const q = useRequestTemplates()
  const st = useServiceTypes()
  const dt = useDocTypes()
  return (
    <CrudTab<RequestTemplate>
      noun="Request template"
      intro="Lists of documents you often ask clients for."
      width={820}
      query={q}
      crud={useCrud(requestTemplatesApi, 'request-templates')}
      empty={{ name: '', serviceTypeKey: null, items: [{ name: '', description: null, docType: null, required: true }] }}
      columns={[
        { title: 'Name', dataIndex: 'name' },
        { title: 'Items', dataIndex: 'items', render: (i: RequestTemplate['items']) => `${i.length} ${i.length === 1 ? 'item' : 'items'}` },
      ]}
      fields={() => (
        <>
          <Row gutter={12}>
            <Col xs={24} md={14}><Form.Item name="name" label="Name" rules={[{ required: true, whitespace: true }]}><Input /></Form.Item></Col>
            <Col xs={24} md={10}><Form.Item name="serviceTypeKey" label="Service type"><Select allowClear placeholder="Any" options={(st.data ?? []).map((s) => ({ value: s.key, label: s.name }))} /></Form.Item></Col>
          </Row>
          <Form.List name="items" rules={[{ validator: async (_, v) => (v?.length ? undefined : Promise.reject(new Error('Add at least one item'))) }]}>
            {(fields, { add, remove }, { errors }) => (
              <>
                {fields.map((f) => (
                  <Row key={f.key} gutter={8} align="top">
                    <Col xs={24} md={7}><Form.Item name={[f.name, 'name']} rules={[{ required: true, whitespace: true, message: 'Name the document' }]}><Input placeholder="Document" /></Form.Item></Col>
                    <Col xs={24} md={8}><Form.Item name={[f.name, 'description']}><Input placeholder="Note for the client (optional)" /></Form.Item></Col>
                    <Col xs={14} md={5}><Form.Item name={[f.name, 'docType']}><Select allowClear placeholder="Type" options={(dt.data ?? []).map((d) => ({ value: d.key, label: d.label }))} /></Form.Item></Col>
                    <Col xs={8} md={3}><Form.Item name={[f.name, 'required']} valuePropName="checked"><Switch checkedChildren="Required" unCheckedChildren="Optional" /></Form.Item></Col>
                    <Col xs={2} md={1}><RemoveButton label="Remove item" onClick={() => remove(f.name)} /></Col>
                  </Row>
                ))}
                <Button icon={<PlusOutlined />} onClick={() => add({ name: '', description: null, docType: null, required: true })}>Add item</Button>
                <Form.ErrorList errors={errors} />
              </>
            )}
          </Form.List>
        </>
      )}
    />
  )
}

/** Inserts a placeholder at the cursor of the body field. */
function PlaceholderPicker({ form, area }: { form: FormInstance; area: React.RefObject<TextAreaRef | null> }) {
  return (
    <Dropdown
      trigger={['click']}
      menu={{
        items: PLACEHOLDERS.map((p) => ({ key: p.token, label: <span>{p.label} <code className="p-muted">{p.token}</code></span> })),
        onClick: ({ key }) => {
          const el = area.current?.resizableTextArea?.textArea
          const body: string = form.getFieldValue('body') ?? ''
          const at = el ? el.selectionStart : body.length
          const end = el ? el.selectionEnd : body.length
          form.setFieldValue('body', body.slice(0, at) + key + body.slice(end))
          requestAnimationFrame(() => {
            el?.focus()
            el?.setSelectionRange(at + key.length, at + key.length)
          })
        },
      }}
    >
      <Button size="small" icon={<PlusOutlined />}>Insert placeholder</Button>
    </Dropdown>
  )
}

/** R7.9: message templates with placeholders. */
export function MessageTemplatesTab() {
  const q = useMessageTemplates()
  const area = useRef<TextAreaRef>(null)
  return (
    <CrudTab<MessageTemplate>
      noun="Message template"
      intro="Ready-made messages. Placeholders are filled in for the client when you use the template."
      width={720}
      query={q}
      crud={useCrud(messageTemplatesApi, 'message-templates')}
      empty={{ name: '', body: '' }}
      columns={[
        { title: 'Name', dataIndex: 'name', width: 240 },
        { title: 'Message', dataIndex: 'body', render: (v: string) => <Typography.Paragraph ellipsis={{ rows: 2 }} style={{ margin: 0 }}>{v}</Typography.Paragraph> },
      ]}
      fields={(form) => (
        <>
          <Form.Item name="name" label="Name" rules={[{ required: true, whitespace: true }]}><Input /></Form.Item>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <label htmlFor="mt-body">Message</label>
            <PlaceholderPicker form={form} area={area} />
          </div>
          <Form.Item name="body" rules={[{ required: true, whitespace: true, message: 'Write the message' }]}>
            <Input.TextArea id="mt-body" ref={area} rows={7} maxLength={4000} showCount />
          </Form.Item>
          <Space wrap size={4}>
            {PLACEHOLDERS.map((p) => <Tag key={p.token}>{p.token}</Tag>)}
          </Space>
        </>
      )}
    />
  )
}

const Q_TYPES: Question['type'][] = ['TEXT', 'TEXTAREA', 'NUMBER', 'DATE', 'SELECT', 'MULTISELECT', 'BOOLEAN', 'SSN', 'EIN', 'EMAIL', 'PHONE', 'ADDRESS']
const MAPS_TO = ['firstName', 'lastName', 'businessName', 'email', 'phone', 'dateOfBirth', 'tin', 'address', 'entityType']

/** R10.2: onboarding questionnaires for individuals and businesses. */
export function QuestionnairesTab() {
  const q = useQuestionnaires()
  const fields = useCustomFields()
  const mapOptions = [...MAPS_TO.map((m) => ({ value: m, label: `Profile: ${m}` })), ...(fields.data ?? []).map((f) => ({ value: `custom.${f.key}`, label: `Custom: ${f.label}` }))]
  return (
    <CrudTab<Questionnaire>
      noun="Questionnaire"
      intro="Questions new clients answer during onboarding. Answers can fill profile fields."
      width={900}
      query={q}
      crud={useCrud(questionnairesApi, 'questionnaires')}
      empty={{ name: '', appliesTo: 'INDIVIDUAL', questions: [] }}
      toBody={(v) => ({ ...v, questions: v.questions.map((x) => ({ ...x, options: ['SELECT', 'MULTISELECT'].includes(x.type) ? lines(x.options) : [] })) })}
      columns={[
        { title: 'Name', dataIndex: 'name' },
        { title: 'For', dataIndex: 'appliesTo', render: (v) => (v === 'INDIVIDUAL' ? 'Individuals' : 'Businesses') },
        { title: 'Questions', dataIndex: 'questions', render: (v: Question[]) => v.length },
      ]}
      fields={(form) => (
        <>
          <Row gutter={12}>
            <Col xs={24} md={14}><Form.Item name="name" label="Name" rules={[{ required: true, whitespace: true }]}><Input /></Form.Item></Col>
            <Col xs={24} md={10}><Form.Item name="appliesTo" label="For"><Select options={[{ value: 'INDIVIDUAL', label: 'Individuals' }, { value: 'BUSINESS', label: 'Businesses' }]} /></Form.Item></Col>
          </Row>
          <Form.List name="questions">
            {(items, { add, remove, move }) => (
              <>
                {items.map((f, i) => (
                  <div key={f.key} className="p-card" style={{ padding: 12, marginBottom: 8 }}>
                    <Row gutter={8}>
                      <Col xs={24} md={9}><Form.Item name={[f.name, 'label']} label={`Question ${i + 1}`} rules={[{ required: true, whitespace: true }]}><Input /></Form.Item></Col>
                      <Col xs={12} md={5}><Form.Item name={[f.name, 'key']} label="Key" rules={[{ required: true }, { pattern: /^[a-zA-Z][a-zA-Z0-9_]*$/, message: 'Letters, digits, _' }]}><Input /></Form.Item></Col>
                      <Col xs={12} md={5}><Form.Item name={[f.name, 'type']} label="Answer"><Select options={Q_TYPES.map((t) => ({ value: t, label: t.charAt(0) + t.slice(1).toLowerCase() }))} /></Form.Item></Col>
                      <Col xs={24} md={5}><Form.Item name={[f.name, 'mapsTo']} label="Fills"><Select allowClear placeholder="Nothing" options={mapOptions} /></Form.Item></Col>
                    </Row>
                    <Form.Item noStyle shouldUpdate>
                      {() =>
                        ['SELECT', 'MULTISELECT'].includes(form.getFieldValue(['questions', f.name, 'type'])) && (
                          <Form.Item name={[f.name, 'options']} label="Options, one per line" getValueProps={(v) => ({ value: Array.isArray(v) ? v.join('\n') : v })}>
                            <Input.TextArea rows={3} />
                          </Form.Item>
                        )
                      }
                    </Form.Item>
                    <Space>
                      <Form.Item name={[f.name, 'required']} valuePropName="checked" noStyle><Switch checkedChildren="Required" unCheckedChildren="Optional" /></Form.Item>
                      <Button size="small" type="text" disabled={i === 0} onClick={() => move(i, i - 1)}>Up</Button>
                      <Button size="small" type="text" disabled={i === items.length - 1} onClick={() => move(i, i + 1)}>Down</Button>
                      <RemoveButton label={`Remove question ${i + 1}`} onClick={() => remove(f.name)} />
                    </Space>
                  </div>
                ))}
                <Button icon={<PlusOutlined />} onClick={() => add({ key: '', label: '', type: 'TEXT', required: false, options: [], mapsTo: null })}>Add question</Button>
              </>
            )}
          </Form.List>
        </>
      )}
    />
  )
}
