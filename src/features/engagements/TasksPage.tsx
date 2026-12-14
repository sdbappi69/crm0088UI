import { useState } from 'react'
import { Link } from 'react-router'
import { Button, Checkbox, DatePicker, Form, Input, List, Modal, Segmented, Select, Space, Tag, Typography } from 'antd'
import { ClockCircleOutlined, DownOutlined, PlusOutlined, RightOutlined, SwapOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusTag } from '../../components/ui/StatusTag'
import { EmptyState } from '../../components/ui/EmptyState'
import { DueDate } from '../../components/ui/DueDate'
import { useCan } from '../../auth/permissions'
import { useApiError } from '../../api/errors'
import { useMut } from '../../api/useMut'
import { useFmt } from '../../utils/format'
import { useTerms } from '../terms/useTerm'
import { AssigneeSelect } from './ActionDialog'
import { tasksApi, useTask, useTasks, WORK_KEYS, type TaskRow } from './api'
import { useWorkflowError } from './useWorkflowError'
import { DUE_GROUPS, groupByDue, PRIORITY, splitAssignee, STATUS_NEEDS_REASON } from './work'
import { nextTaskStatuses, STATUS_LABEL } from './workflow'
import type { TaskStatus } from '../../api/types'

const todayIso = () => dayjs().format('YYYY-MM-DD')

/** R9: my open tasks grouped by due date, with quick status changes, checklists, subtasks and transfer. */
export default function TasksPage() {
  const canTeam = useCan('TASKS_ASSIGN')
  const canEdit = useCan('TASKS_EDIT')
  const [scope, setScope] = useState<'mine' | 'team'>('mine')
  const [creating, setCreating] = useState(false)
  const list = useTasks({ mine: scope === 'mine' || undefined, size: 500 })
  const [today] = useState(todayIso)
  const rows = list.data?.items ?? []
  const ids = new Set(rows.map((r) => r.id))
  // Subtasks show under their parent when the parent is in the list too.
  const top = rows.filter((r) => !r.parentTaskId || !ids.has(r.parentTaskId))
  const groups = groupByDue(top, today)
  return (
    <>
      <PageHeader
        eyebrow={list.data ? `Practice · ${top.length} open` : 'Practice'}
        title="My Tasks"
        subtitle="Open work, soonest first."
        actions={
          <Space>
            {canTeam && <Segmented aria-label="Whose tasks" value={scope} onChange={(v) => setScope(v as 'mine' | 'team')} options={[{ value: 'mine', label: 'Mine' }, { value: 'team', label: 'Everyone' }]} />}
            {canEdit && <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>New task</Button>}
          </Space>
        }
      />
      {!list.isPending && top.length === 0 && <div className="p-card"><EmptyState art="inbox" title="Nothing open" description="Nice work. New tasks assigned to you show up here." /></div>}
      {DUE_GROUPS.filter((g) => groups[g.key].length > 0).map((g) => (
        <section key={g.key} className="p-card app-mb-4" aria-labelledby={`tg-${g.key}`}>
          <Typography.Title level={5} id={`tg-${g.key}`} className={`task-group-title${g.key === 'overdue' ? ' task-group-overdue' : ''}`}>
            {g.key === 'overdue' && <ClockCircleOutlined aria-hidden />} {g.label} <Tag>{groups[g.key].length}</Tag>
          </Typography.Title>
          <List dataSource={groups[g.key]} renderItem={(t) => <TaskItem task={t} today={today} />} />
        </section>
      ))}
      {creating && <NewTask onClose={() => setCreating(false)} />}
    </>
  )
}

function StatusMenu({ task }: { task: TaskRow }) {
  const showError = useWorkflowError()
  const canEdit = useCan('TASKS_EDIT')
  const [asking, setAsking] = useState<TaskStatus | null>(null)
  const [reason, setReason] = useState('')
  const move = useMut((v: { status: TaskStatus; reason?: string }) => tasksApi.status(task.id, v.status, v.reason), ...WORK_KEYS)
  const next = nextTaskStatuses(task)
  const go = (status: TaskStatus, why?: string) => move.mutateAsync({ status, reason: why }).then(() => setAsking(null)).catch(showError)
  return (
    <>
      <Select<TaskStatus>
        size="small"
        aria-label={`Status of ${task.title}`}
        value={task.status}
        disabled={!canEdit || next.length === 0}
        loading={move.isPending}
        style={{ minWidth: 170 }}
        onChange={(s) => (STATUS_NEEDS_REASON.includes(s) ? (setReason(''), setAsking(s)) : go(s))}
        options={[{ value: task.status, label: STATUS_LABEL[task.status], disabled: true }, ...next.map((s) => ({ value: s, label: `Move to ${STATUS_LABEL[s]}` }))]}
        labelRender={() => <StatusTag kind="task" status={task.status}>{STATUS_LABEL[task.status]}</StatusTag>}
      />
      <Modal open={!!asking} title={asking ? `Move to ${STATUS_LABEL[asking]}` : ''} okText="Move" okButtonProps={{ disabled: !reason.trim() }} confirmLoading={move.isPending} onOk={() => asking && go(asking, reason.trim())} onCancel={() => setAsking(null)} destroyOnHidden>
        <Input.TextArea aria-label="Reason" placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} autoSize={{ minRows: 2 }} />
      </Modal>
    </>
  )
}

function TaskItem({ task, today, nested }: { task: TaskRow; today: string; nested?: boolean }) {
  const f = useFmt()
  const t = useTerms()
  const [open, setOpen] = useState(false)
  const [transfer, setTransfer] = useState(false)
  const late = !!task.dueDate && task.dueDate < today
  return (
    <List.Item className="task-item" actions={[<Button key="t" size="small" icon={<SwapOutlined />} onClick={() => setTransfer(true)}>Transfer</Button>]}>
      <div style={{ width: '100%', minWidth: 0 }}>
        <Space wrap size={8} align="center">
          {!nested && <Button type="text" size="small" aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} details of ${task.title}`} icon={open ? <DownOutlined /> : <RightOutlined />} onClick={() => setOpen(!open)} />}
          <Typography.Text strong>{task.title}</Typography.Text>
          <StatusMenu task={task} />
          {task.priority !== 'NORMAL' && <StatusTag kind="priority" status={task.priority}>{PRIORITY[task.priority].label}</StatusTag>}
          {task.dueDate && <span className={`app-small${late ? '' : ' app-muted'}`}><DueDate overdue={late}>Due {f.date(task.dueDate)}</DueDate></span>}
        </Space>
        <div className={`app-small${nested ? '' : ' task-sub'}`}>
          {task.engagementId && <Link to={`/engagements/${task.engagementId}`}>{task.engagementNumber ?? t.engagement}</Link>}
          {task.engagementId && task.clientName && ', '}
          {task.clientName && task.clientId && <Link to={`/clients/${task.clientId}`}>{task.clientName}</Link>}
          {!!task.subtaskCount && <Typography.Text type="secondary">{task.engagementId || task.clientName ? ', ' : ''}{task.subtaskCount} subtask{task.subtaskCount === 1 ? '' : 's'}</Typography.Text>}
        </div>
        {open && <TaskDetails id={task.id} today={today} />}
      </div>
      {transfer && <TransferDialog task={task} onClose={() => setTransfer(false)} />}
    </List.Item>
  )
}

function TaskDetails({ id, today }: { id: string; today: string }) {
  const task = useTask(id)
  const showError = useWorkflowError()
  const canEdit = useCan('TASKS_EDIT')
  const [title, setTitle] = useState('')
  const check = useMut((v: { itemId: string; done: boolean }) => tasksApi.check(id, v.itemId, v.done), ...WORK_KEYS)
  const addSub = useMut((v: string) => tasksApi.create({ title: v, parentTaskId: id }), ...WORK_KEYS)
  const x = task.data
  if (!x) return null
  return (
    <div className="task-details">
      {x.description && <Typography.Paragraph className="app-pre">{x.description}</Typography.Paragraph>}
      {x.checklist.length > 0 && (
        <ul className="eng-checklist" aria-label={`${x.title} checklist`}>
          {x.checklist.map((c) => (
            <li key={c.id}>
              <Checkbox checked={c.done} disabled={!canEdit} onChange={(e) => check.mutateAsync({ itemId: c.id, done: e.target.checked }).catch(showError)}>
                {c.text}{c.required && <Typography.Text type="secondary"> (required)</Typography.Text>}
              </Checkbox>
            </li>
          ))}
        </ul>
      )}
      <Typography.Text type="secondary">Subtasks</Typography.Text>
      <List size="small" dataSource={x.subtasks ?? []} locale={{ emptyText: 'No subtasks' }} renderItem={(s) => <TaskItem task={s} today={today} nested />} />
      {canEdit && (
        <Space.Compact style={{ marginTop: 6, maxWidth: 420, width: '100%' }}>
          <Input size="small" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a subtask" aria-label="New subtask" onPressEnter={() => title.trim() && addSub.mutateAsync(title.trim()).then(() => setTitle('')).catch(showError)} />
          <Button size="small" disabled={!title.trim()} loading={addSub.isPending} onClick={() => addSub.mutateAsync(title.trim()).then(() => setTitle('')).catch(showError)}>Add</Button>
        </Space.Compact>
      )}
    </div>
  )
}

function TransferDialog({ task, onClose }: { task: TaskRow; onClose: () => void }) {
  const [form] = Form.useForm()
  const showError = useApiError()
  const run = useMut((v: { assignee: string; reason?: string }) => tasksApi.transfer(task.id, { ...splitAssignee(v.assignee), reason: v.reason?.trim() || undefined }), ...WORK_KEYS)
  return (
    <Modal open title={`Transfer "${task.title}"`} okText="Transfer" confirmLoading={run.isPending} onCancel={onClose} destroyOnHidden
      onOk={async () => {
        const v = await form.validateFields().catch(() => null)
        if (v) await run.mutateAsync(v).then(onClose).catch((e) => showError(e, { form }))
      }}>
      <Form form={form} layout="vertical" preserve={false} requiredMark="optional">
        <Form.Item name="assignee" label="Transfer to" rules={[{ required: true, message: 'Pick a person or a role' }]}><AssigneeSelect placeholder="Pick a person or a role" label="Transfer to" /></Form.Item>
        <Form.Item name="reason" label="Note (optional)"><Input.TextArea autoSize={{ minRows: 2 }} maxLength={2000} /></Form.Item>
      </Form>
    </Modal>
  )
}

function NewTask({ onClose }: { onClose: () => void }) {
  const [form] = Form.useForm()
  const showError = useApiError()
  const create = useMut(tasksApi.create, ...WORK_KEYS)
  return (
    <Modal open title="New task" okText="Create" confirmLoading={create.isPending} onCancel={onClose} destroyOnHidden
      onOk={async () => {
        const v = await form.validateFields().catch(() => null)
        if (!v) return
        await create.mutateAsync({ title: v.title, description: v.description || null, priority: v.priority, dueDate: v.dueDate ? dayjs(v.dueDate).format('YYYY-MM-DD') : null, ...(v.assignee ? { assigneeUserId: splitAssignee(v.assignee).toUserId ?? null, assigneeRoleId: splitAssignee(v.assignee).toRoleId ?? null } : {}) })
          .then(onClose).catch((e) => showError(e, { form }))
      }}>
      <Form form={form} layout="vertical" preserve={false} requiredMark="optional" initialValues={{ priority: 'NORMAL' }}>
        <Form.Item name="title" label="Title" rules={[{ required: true, whitespace: true, message: 'Enter a title' }]}><Input maxLength={200} /></Form.Item>
        <Form.Item name="description" label="Details"><Input.TextArea autoSize={{ minRows: 2 }} maxLength={4000} /></Form.Item>
        <Space wrap size={16}>
          <Form.Item name="dueDate" label="Due date"><DatePicker /></Form.Item>
          <Form.Item name="priority" label="Priority"><Select style={{ width: 140 }} options={Object.entries(PRIORITY).map(([k, v]) => ({ value: k, label: v.label }))} /></Form.Item>
        </Space>
        <Form.Item name="assignee" label="Assign to" extra="Leave empty to keep it yourself."><AssigneeSelect placeholder="Me" /></Form.Item>
      </Form>
    </Modal>
  )
}
