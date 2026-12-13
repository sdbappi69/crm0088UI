import { Form, Input, Modal, Select, Typography } from 'antd'
import { useMut } from '../../api/useMut'
import { useRequestTemplates, useRoles, useUsers } from '../admin/api'
import { engagementsApi, WORK_KEYS } from './api'
import { ACTION_LABEL, REASON_REQUIRED, STATUS_LABEL, TASK_STATUSES } from './workflow'
import { useWorkflowError } from './useWorkflowError'
import { splitAssignee } from './work'
import type { Engagement, EngagementAction, EngagementActionBody, WorkflowTemplate } from '../../api/types'

const HELP: Partial<Record<EngagementAction, string>> = {
  forward: 'Moves the work to the next stage and assigns it to that stage\'s default role unless you pick someone.',
  'submit-review': 'Sends the work to review. The reviewer is notified.',
  approve: 'Approves the review. The work can then move to finalization.',
  reject: 'Returns the work to the preparer for correction.',
  return: 'Sends the work back to an earlier stage for correction.',
  'request-documents': 'Sends a document request to the client. The work waits for the client and goes to the office admin until it is resumed.',
  hold: 'Pauses the work. Resume it when it can continue.',
  resume: 'Puts the work back in progress with the person who paused it.',
  reassign: 'Gives the work to another person or role.',
  override: 'Moves the work to any stage or status, outside the normal flow. This is recorded in the audit log.',
  complete: 'Marks the work as completed.',
  archive: 'Archives completed work. It stays searchable.',
}

/** "u:<id>" for a person, "r:<id>" for a role. */
export function AssigneeSelect({ value, onChange, placeholder = 'Stage default', allowRoles = true, label = 'Assign to' }: { value?: string; onChange?: (v: string | undefined) => void; placeholder?: string; allowRoles?: boolean; label?: string }) {
  const users = useUsers({ status: 'ACTIVE', size: 200 })
  const roles = useRoles()
  const options = [
    { label: 'People', options: (users.data?.items ?? []).filter((u) => u.kind === 'STAFF').map((u) => ({ value: `u:${u.id}`, label: u.name })) },
    ...(allowRoles ? [{ label: 'Roles', options: (roles.data ?? []).map((r) => ({ value: `r:${r.id}`, label: `${r.name} (anyone in the role)` })) }] : []),
  ]
  return <Select allowClear showSearch={{ optionFilterProp: 'label' }} value={value} onChange={onChange} placeholder={placeholder} aria-label={label} options={options} />
}

export function ActionDialog({ engagement: e, template, action, onClose }: { engagement: Engagement; template: WorkflowTemplate | null; action: EngagementAction; onClose: () => void }) {
  const [form] = Form.useForm()
  const showError = useWorkflowError()
  const requestTemplates = useRequestTemplates()
  const run = useMut((b: EngagementActionBody) => engagementsApi.action(e.id, action, b), ...WORK_KEYS)
  const stages = template?.stages ?? []
  const here = stages.findIndex((s) => s.key === e.stageKey)
  const needsReason = REASON_REQUIRED.includes(action)
  const submit = async () => {
    const v = await form.validateFields().catch(() => null)
    if (!v) return
    const body: EngagementActionBody = { reason: v.reason?.trim() || undefined, ...splitAssignee(v.assignee), toStageKey: v.toStageKey, toStatus: v.toStatus }
    if (action === 'request-documents') {
      body.requestTemplateId = v.requestTemplateId
      if (!v.requestTemplateId) body.items = String(v.items ?? '').split('\n').map((s) => s.trim()).filter(Boolean).map((name) => ({ name, required: true }))
    }
    try {
      await run.mutateAsync(body)
      onClose()
    } catch (err) {
      showError(err)
    }
  }
  const tplId = Form.useWatch('requestTemplateId', form)
  return (
    <Modal open title={ACTION_LABEL[action]} okText={ACTION_LABEL[action]} onOk={submit} confirmLoading={run.isPending} onCancel={onClose} destroyOnHidden okButtonProps={{ danger: action === 'reject' || action === 'override' }}>
      <Typography.Paragraph type="secondary">{HELP[action]}</Typography.Paragraph>
      <Form form={form} layout="vertical" preserve={false} requiredMark="optional" initialValues={{ toStageKey: action === 'return' ? stages[here - 1]?.key : action === 'override' ? e.stageKey : undefined, toStatus: action === 'override' ? e.status : undefined }}>
        {action === 'return' && (
          <Form.Item name="toStageKey" label="Return to stage" rules={[{ required: true, message: 'Pick a stage' }]}>
            <Select options={stages.slice(0, Math.max(0, here)).map((s) => ({ value: s.key, label: s.name }))} />
          </Form.Item>
        )}
        {action === 'override' && (
          <>
            <Form.Item name="toStageKey" label="Stage" rules={[{ required: true }]}><Select options={stages.map((s) => ({ value: s.key, label: s.name }))} /></Form.Item>
            <Form.Item name="toStatus" label="Status" rules={[{ required: true }]}><Select options={TASK_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))} /></Form.Item>
          </>
        )}
        {(action === 'forward' || action === 'submit-review' || action === 'override' || action === 'resume') && (
          <Form.Item name="assignee" label="Assign to" extra={action === 'resume' ? 'Leave empty to give it back to the person who paused it.' : 'Leave empty to use the stage\'s default role.'}><AssigneeSelect placeholder={action === 'resume' ? 'Previous assignee' : 'Stage default'} /></Form.Item>
        )}
        {action === 'reassign' && (
          <Form.Item name="assignee" label="Assign to" rules={[{ required: true, message: 'Pick a person or a role' }]}><AssigneeSelect placeholder="Pick a person or a role" /></Form.Item>
        )}
        {action === 'request-documents' && (
          <>
            <Form.Item name="requestTemplateId" label="Request template"><Select allowClear placeholder="List the documents instead" options={(requestTemplates.data ?? []).map((x) => ({ value: x.id, label: x.name }))} /></Form.Item>
            {!tplId && (
              <Form.Item name="items" label="Documents to request (one per line)" rules={[{ required: true, whitespace: true, message: 'List at least one document' }]}>
                <Input.TextArea autoSize={{ minRows: 3 }} placeholder={'Corrected 1099-B\nProperty tax statement'} />
              </Form.Item>
            )}
          </>
        )}
        {(needsReason || action === 'hold' || action === 'request-documents') && (
          <Form.Item name="reason" label={action === 'request-documents' ? 'Note for the client (optional)' : needsReason ? 'Reason' : 'Reason (optional)'} rules={needsReason ? [{ required: true, whitespace: true, message: 'Give a reason' }] : []}>
            <Input.TextArea autoSize={{ minRows: 2 }} maxLength={2000} />
          </Form.Item>
        )}
      </Form>
    </Modal>
  )
}
