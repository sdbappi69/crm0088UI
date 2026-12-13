import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button, Checkbox, Descriptions, Empty, Input, List, Result, Space, Steps, Tag, Timeline, Tooltip, Typography } from 'antd'
import { CheckCircleFilled, FileOutlined } from '@ant-design/icons'
import { PageHeader } from '../../components/ui/PageHeader'
import { usePermissionCheck, useCan } from '../../auth/permissions'
import { useMut } from '../../api/useMut'
import { useFmt } from '../../utils/format'
import { useRoles, useServiceTypes, useUsers, useWorkflowTemplates } from '../admin/api'
import { useDocuments } from '../documents/api'
import { REQUEST_STATUS, useRequests } from '../requests/api'
import { useTerms } from '../terms/useTerm'
import { engagementsApi, engKeys, tasksApi, useEngagement, useEngagementComments, useEngagementHistory, useTasks, WORK_KEYS } from './api'
import { ActionDialog } from './ActionDialog'
import { useWorkflowError } from './useWorkflowError'
import { PRIORITY } from './work'
import { ACTION_LABEL, ACTION_PERMISSION, ALL_ACTIONS, actionState, STATUS_COLOR, STATUS_LABEL } from './workflow'
import type { EngagementAction, HistoryEntry, Task } from '../../api/types'

/** Primary actions first; the rest follow in contract order. */
const ORDER: EngagementAction[] = ['forward', 'submit-review', 'approve', 'complete', 'resume', 'reject', 'return', 'request-documents', 'hold', 'reassign', 'archive', 'override']
const PRIMARY: EngagementAction[] = ['forward', 'submit-review', 'approve', 'complete', 'resume']

const HISTORY_TEXT: Record<HistoryEntry['action'], string> = {
  CREATED: 'created the work',
  ASSIGNED: 'reassigned the work',
  TRANSFERRED: 'transferred the task',
  FORWARDED: 'forwarded the work',
  RETURNED: 'returned the work for correction',
  REVIEW_REQUESTED: 'submitted the work for review',
  APPROVED: 'approved the review',
  REJECTED: 'rejected the review',
  HOLD: 'put the work on hold',
  RESUMED: 'resumed the work',
  OVERRIDE: 'overrode the workflow',
  STATUS_CHANGED: 'changed the status',
}

export default function EngagementDetail({ id }: { id: string }) {
  const navigate = useNavigate()
  const t = useTerms()
  const f = useFmt()
  const eng = useEngagement(id)
  const templates = useWorkflowTemplates()
  const services = useServiceTypes()
  const users = useUsers({ size: 200 })
  const roles = useRoles()
  const tasks = useTasks({ engagementId: id, size: 200 })
  const check = usePermissionCheck()
  const canEditTasks = useCan('TASKS_EDIT')
  const [action, setAction] = useState<EngagementAction | null>(null)
  const showError = useWorkflowError()
  const toggle = useMut((v: { taskId: string; itemId: string; done: boolean }) => tasksApi.check(v.taskId, v.itemId, v.done), ...WORK_KEYS)

  if (eng.isError) return <Result status="404" title={`This ${t.lc.engagement} is not available`} extra={<Button onClick={() => navigate('/engagements')}>Back to {t.lc.engagements}</Button>} />
  const e = eng.data
  if (!e) return null
  const template = templates.data?.find((x) => x.id === e.workflowTemplateId) ?? null
  const stages = template?.stages ?? []
  const here = stages.findIndex((s) => s.key === e.stageKey)
  const stageTasks = (tasks.data?.items ?? []).filter((x) => x.stageKey && !x.parentTaskId)
  const current = stageTasks.find((x) => x.stageKey === e.stageKey)
  const ctx = { engagement: e, template, checklist: current?.checklist ?? [] }
  const allowed = ORDER.filter((a) => ALL_ACTIONS.includes(a) && check([ACTION_PERMISSION[a]]) && actionState(a, ctx).ok)
  const userName = (uid: string | null) => users.data?.items.find((u) => u.id === uid)?.name
  const roleName = (rid: string | null) => roles.data?.find((r) => r.id === rid)?.name
  const assignee = userName(e.assigneeUserId) ?? (e.assigneeRoleId ? `${roleName(e.assigneeRoleId) ?? 'Role'} (role)` : 'Unassigned')
  const finished = e.status === 'COMPLETED' || e.status === 'ARCHIVED'

  return (
    <>
      <PageHeader
        title={<>{e.engagementNumber} <Typography.Text type="secondary" style={{ fontSize: 'inherit', fontWeight: 400 }}>{e.title}</Typography.Text></>}
        breadcrumbs={[{ title: t.engagements, to: '/engagements' }, { title: e.engagementNumber }]}
      />
      <div className="p-card" style={{ marginBottom: 16 }}>
        <Descriptions size="small" column={{ xs: 1, sm: 2, lg: 4 }}>
          <Descriptions.Item label={t.client}><Link to={`/clients/${e.clientId}`}>{e.clientName}</Link></Descriptions.Item>
          <Descriptions.Item label="Service">{services.data?.find((s) => s.key === e.serviceTypeKey)?.name ?? e.serviceTypeKey}</Descriptions.Item>
          <Descriptions.Item label={t.year}>{e.year}</Descriptions.Item>
          <Descriptions.Item label="Status"><Tag color={STATUS_COLOR[e.status]} data-testid="eng-status">{STATUS_LABEL[e.status]}</Tag></Descriptions.Item>
          <Descriptions.Item label="Stage"><span data-testid="eng-stage">{e.stageName}</span></Descriptions.Item>
          <Descriptions.Item label="Assigned to">{assignee}</Descriptions.Item>
          <Descriptions.Item label="Due">{e.dueDate ? f.date(e.dueDate) : 'No due date'}</Descriptions.Item>
          <Descriptions.Item label="Priority"><Tag color={PRIORITY[e.priority].color}>{PRIORITY[e.priority].label}</Tag></Descriptions.Item>
          {e.caseNumber && <Descriptions.Item label="Reference">{e.caseNumber}</Descriptions.Item>}
        </Descriptions>
        {e.instructions && <Typography.Paragraph style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>{e.instructions}</Typography.Paragraph>}
      </div>

      {stages.length > 0 && (
        <div className="p-card eng-steps" style={{ marginBottom: 16 }}>
          <Steps
            size="small"
            current={here}
            status={e.status === 'RETURNED_FOR_CORRECTION' ? 'error' : finished ? 'finish' : e.status === 'ON_HOLD' || e.status === 'WAITING_FOR_CLIENT' ? 'wait' : 'process'}
            items={stages.map((s, i) => ({ title: s.name, description: i === here ? STATUS_LABEL[e.status] : undefined }))}
            aria-label="Stages"
          />
        </div>
      )}

      <div className="p-card" style={{ marginBottom: 16 }}>
        <Space wrap aria-label="Workflow actions" role="toolbar">
          {allowed.length === 0 && <Typography.Text type="secondary">{finished ? 'This work is finished.' : 'No workflow action is available to you at this point.'}</Typography.Text>}
          {allowed.map((a) => (
            <Button key={a} type={PRIMARY.includes(a) ? 'primary' : 'default'} danger={a === 'reject' || a === 'override'} onClick={() => setAction(a)}>{ACTION_LABEL[a]}</Button>
          ))}
        </Space>
      </div>

      <div className="eng-grid">
        <div>
          <section className="p-card" style={{ marginBottom: 16 }} aria-labelledby="eng-tasks">
            <Typography.Title level={5} id="eng-tasks" style={{ marginTop: 0 }}>Stage tasks</Typography.Title>
            <List
              loading={tasks.isPending}
              dataSource={[...stageTasks].sort((a, b) => stages.findIndex((s) => s.key === a.stageKey) - stages.findIndex((s) => s.key === b.stageKey))}
              renderItem={(task) => <StageTask task={task} current={task.stageKey === e.stageKey && !finished} canEdit={canEditTasks} assignee={userName(task.assigneeUserId) ?? (task.assigneeRoleId ? `${roleName(task.assigneeRoleId)} (role)` : '')} onToggle={(itemId, done) => toggle.mutateAsync({ taskId: task.id, itemId, done }).catch(showError)} />}
            />
          </section>
          <Comments id={e.id} />
        </div>
        <div>
          <Linked clientId={e.clientId} engagementId={e.id} />
          <History id={e.id} />
        </div>
      </div>
      {action && <ActionDialog engagement={e} template={template} action={action} onClose={() => setAction(null)} />}
    </>
  )
}

function StageTask({ task, current, canEdit, assignee, onToggle }: { task: Task; current: boolean; canEdit: boolean; assignee: string; onToggle: (itemId: string, done: boolean) => void }) {
  const done = task.status === 'COMPLETED'
  return (
    <List.Item className={current ? 'eng-task-current' : undefined} aria-current={current ? 'step' : undefined}>
      <div style={{ width: '100%' }}>
        <Space wrap size={6}>
          {done && <CheckCircleFilled style={{ color: 'var(--p-success, #16a34a)' }} aria-hidden />}
          <Typography.Text strong={current}>{task.title}</Typography.Text>
          <Tag color={STATUS_COLOR[task.status]}>{STATUS_LABEL[task.status]}</Tag>
          {assignee && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{assignee}</Typography.Text>}
        </Space>
        {task.checklist.length > 0 && (
          <ul className="eng-checklist" aria-label={`${task.title} checklist`}>
            {task.checklist.map((c) => (
              <li key={c.id}>
                <Checkbox checked={c.done} disabled={!current || !canEdit} onChange={(ev) => onToggle(c.id, ev.target.checked)}>
                  {c.text}{c.required && <Typography.Text type="secondary"> (required)</Typography.Text>}
                </Checkbox>
              </li>
            ))}
          </ul>
        )}
      </div>
    </List.Item>
  )
}

function History({ id }: { id: string }) {
  const h = useEngagementHistory(id)
  const f = useFmt()
  return (
    <section className="p-card" style={{ marginBottom: 16 }} aria-labelledby="eng-history">
      <Typography.Title level={5} id="eng-history" style={{ marginTop: 0 }}>History</Typography.Title>
      {(h.data ?? []).length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No history yet" /> : (
        <Timeline
          items={(h.data ?? []).map((x, i) => ({
            key: i,
            color: x.action === 'RETURNED' || x.action === 'REJECTED' ? 'red' : x.action === 'OVERRIDE' ? 'orange' : x.action === 'APPROVED' ? 'green' : 'blue',
            children: (
              <>
                <div><strong>{x.actorName}</strong> {HISTORY_TEXT[x.action]}</div>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {f.dateTime(x.at)}
                  {x.fromStage !== x.toStage && x.toStage ? `, stage ${x.fromStage ?? ''} to ${x.toStage}` : ''}
                  {x.toStatus && x.fromStatus !== x.toStatus ? `, ${STATUS_LABEL[x.toStatus]}` : ''}
                </Typography.Text>
                {x.reason && <div style={{ fontStyle: 'italic' }}>{x.reason}</div>}
              </>
            ),
          }))}
        />
      )}
    </section>
  )
}

function Comments({ id }: { id: string }) {
  const c = useEngagementComments(id)
  const f = useFmt()
  const [text, setText] = useState('')
  const add = useMut((body: string) => engagementsApi.comment(id, body), engKeys.sub(id, 'comments'))
  return (
    <section className="p-card" style={{ marginBottom: 16 }} aria-labelledby="eng-comments">
      <Typography.Title level={5} id="eng-comments" style={{ marginTop: 0 }}>Internal comments</Typography.Title>
      <List
        dataSource={c.data ?? []}
        locale={{ emptyText: 'No comments yet' }}
        renderItem={(x) => <List.Item><List.Item.Meta title={<Space size={8}><span>{x.authorName}</span><Typography.Text type="secondary" style={{ fontSize: 12 }}>{f.dateTime(x.createdAt)}</Typography.Text></Space>} description={<span style={{ whiteSpace: 'pre-wrap' }}>{x.body}</span>} /></List.Item>}
      />
      <Space.Compact block style={{ marginTop: 8 }}>
        <Input.TextArea value={text} onChange={(ev) => setText(ev.target.value)} autoSize={{ minRows: 1, maxRows: 6 }} placeholder="Add a comment for the team" aria-label="Comment" maxLength={4000} />
        <Button type="primary" disabled={!text.trim()} loading={add.isPending} onClick={() => add.mutateAsync(text.trim()).then(() => setText(''))}>Post</Button>
      </Space.Compact>
    </section>
  )
}

function Linked({ clientId, engagementId }: { clientId: string; engagementId: string }) {
  const docs = useDocuments({ clientId, engagementId, size: 50 })
  const reqs = useRequests({ engagementId, size: 50 })
  const f = useFmt()
  return (
    <section className="p-card" style={{ marginBottom: 16 }} aria-labelledby="eng-linked">
      <Typography.Title level={5} id="eng-linked" style={{ marginTop: 0 }}>Documents and requests</Typography.Title>
      <List
        size="small"
        header={<Typography.Text type="secondary">Requests</Typography.Text>}
        dataSource={reqs.data?.items ?? []}
        locale={{ emptyText: 'No requests' }}
        renderItem={(r) => <List.Item><Link to={`/requests/${r.id}`}>{r.title}</Link><Tag color={REQUEST_STATUS[r.status].color}>{REQUEST_STATUS[r.status].label}</Tag></List.Item>}
      />
      <List
        size="small"
        header={<Typography.Text type="secondary">Documents</Typography.Text>}
        dataSource={docs.data?.items ?? []}
        locale={{ emptyText: 'No documents linked' }}
        renderItem={(d) => <List.Item><Tooltip title={`Uploaded ${f.dateTime(d.versions[0]?.uploadedAt)}`}><Link to={`/documents/${d.id}`}><FileOutlined /> {d.name}</Link></Tooltip></List.Item>}
      />
    </section>
  )
}
