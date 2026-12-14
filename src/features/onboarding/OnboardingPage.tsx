import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Alert, App, Button, Dropdown, Form, Input, InputNumber, Modal, Popconfirm, Segmented, Select, Space, Steps, Table, Tabs, Typography } from 'antd'
import { MoreOutlined, PlusOutlined } from '@ant-design/icons'
import { PageHeader } from '../../components/ui/PageHeader'
import { useApiError } from '../../api/errors'
import { useMut } from '../../api/useMut'
import { useFmt } from '../../utils/format'
import { useQuestionnaires, useRequestTemplates, useServiceTypes } from '../admin/api'
import { useTerms } from '../terms/useTerm'
import { CONFLICT_STATUS, INVITATION_STATUS, obKeys, onboardingApi, STEP_LABEL, useInvitations, useOnboardingRecords } from './api'
import type { Invitation, InvitationStatus, OnboardingRecord } from '../../api/types'
import { StatusTag } from '../../components/ui/StatusTag'

/** R11: invitations and onboarding progress. */
export default function OnboardingPage() {
  const [params, setParams] = useSearchParams()
  const t = useTerms()
  const [inviting, setInviting] = useState(false)
  const [link, setLink] = useState<{ email: string; link: string } | null>(null)
  const tab = params.get('tab') ?? 'invitations'
  return (
    <>
      <PageHeader eyebrow="Client exchange" title="Onboarding" subtitle={`Invite new ${t.lc.clients} and follow them from registration to their first documents.`} actions={<Button type="primary" icon={<PlusOutlined />} onClick={() => setInviting(true)}>Invite a {t.lc.client}</Button>} />
      <div className="p-card">
        <Tabs activeKey={tab} onChange={(k) => setParams({ tab: k }, { replace: true })} items={[
          { key: 'invitations', label: 'Invitations', children: <Invitations onLink={setLink} /> },
          { key: 'progress', label: 'In progress', children: <Records /> },
        ]} />
      </div>
      {inviting && <InviteDialog onClose={() => setInviting(false)} onCreated={(i) => { setInviting(false); setLink({ email: i.email, link: i.link }) }} />}
      <Modal open={!!link} title="Invitation sent" onCancel={() => setLink(null)} footer={<Button type="primary" onClick={() => setLink(null)}>Done</Button>}>
        <Typography.Paragraph>We emailed {link?.email} a link to register. You can also copy it and send it yourself. For security this link is shown only now.</Typography.Paragraph>
        <Typography.Paragraph copyable={{ text: link?.link }} code style={{ wordBreak: 'break-all' }} data-testid="invite-link">{link?.link}</Typography.Paragraph>
      </Modal>
    </>
  )
}

function Invitations({ onLink }: { onLink: (l: { email: string; link: string }) => void }) {
  const [status, setStatus] = useState<InvitationStatus | undefined>()
  const list = useInvitations({ status })
  const f = useFmt()
  const showError = useApiError()
  const revoke = useMut(onboardingApi.revoke, obKeys.all)
  const resend = useMut(onboardingApi.resend, obKeys.all)
  return (
    <>
      <Select allowClear placeholder="Any status" aria-label="Invitation status" className="app-w-170 app-mb-3" value={status} onChange={setStatus} options={Object.entries(INVITATION_STATUS).map(([k, v]) => ({ value: k, label: v.label }))} />
      <Table<Invitation>
        rowKey="id"
        loading={list.isPending}
        dataSource={list.data?.items ?? []}
        scroll={{ x: 700 }}
        pagination={false}
        columns={[
          { title: 'Name', render: (_, i) => <span>{i.name}<Typography.Text type="secondary" className="app-block app-small">{i.email}</Typography.Text></span> },
          { title: 'Type', width: 110, render: (_, i) => (i.type === 'BUSINESS' ? 'Business' : 'Individual') },
          { title: 'Status', width: 120, render: (_, i) => <StatusTag kind="invitation" status={i.status}>{INVITATION_STATUS[i.status].label}</StatusTag> },
          { title: 'Sent', width: 120, render: (_, i) => f.date(i.createdAt) },
          { title: 'Expires', width: 120, render: (_, i) => (i.status === 'PENDING' ? f.date(i.expiresAt) : '') },
          {
            title: '', width: 60, align: 'right', render: (_, i) => (i.status === 'PENDING' || i.status === 'EXPIRED') && (
              <Dropdown trigger={['click']} menu={{
                items: [{ key: 'resend', label: 'Resend with a new link' }, ...(i.status === 'PENDING' ? [{ key: 'revoke', label: 'Revoke', danger: true }] : [])],
                onClick: ({ key }) => {
                  if (key === 'resend') resend.mutateAsync(i.id).then((r) => onLink({ email: r.email, link: r.link })).catch((e) => showError(e))
                  else Modal.confirm({ title: `Revoke the invitation for ${i.name}?`, content: 'The link stops working right away.', okText: 'Revoke', okButtonProps: { danger: true }, onOk: () => revoke.mutateAsync(i.id).catch((e) => showError(e)) })
                },
              }}>
                <Button type="text" size="small" icon={<MoreOutlined />} aria-label={`Actions for ${i.name}`} />
              </Dropdown>
            ),
          },
        ]}
      />
    </>
  )
}

function Records() {
  const list = useOnboardingRecords({})
  const t = useTerms()
  const showError = useApiError()
  const { message } = App.useApp()
  const complete = useMut(onboardingApi.complete, obKeys.all, ['clients'])
  const cancel = useMut(onboardingApi.cancel, obKeys.all)
  const order = ['INVITED', 'REGISTERED', 'INTAKE_SUBMITTED', 'LETTER_SIGNED', 'DOCS_REQUESTED', 'COMPLETED']
  return (
    <Table<OnboardingRecord>
      rowKey="id"
      loading={list.isPending}
      dataSource={list.data?.items ?? []}
      scroll={{ x: 900 }}
      pagination={false}
      columns={[
        { title: t.client, width: 200, render: (_, r) => (r.clientId ? <Link to={`/clients/${r.clientId}`}>{r.clientName}</Link> : r.clientName) },
        {
          title: 'Progress',
          render: (_, r) => (
            <Steps
              size="small"
              progressDot
              current={Math.max(0, ...r.steps.filter((s) => s.done).map((s) => order.indexOf(s.key)))}
              status={r.status === 'CANCELLED' ? 'error' : undefined}
              items={[...r.steps].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key)).map((s) => ({ title: <span className="app-small">{STEP_LABEL[s.key] ?? s.key}</span> }))}
            />
          ),
        },
        { title: 'Conflict check', width: 140, render: (_, r) => <Link to={r.clientId ? `/clients/${r.clientId}` : '#'}><StatusTag kind="conflict" status={r.conflictCheck.status}>{CONFLICT_STATUS[r.conflictCheck.status].label}</StatusTag></Link> },
        {
          title: '', width: 210, align: 'right', render: (_, r) => r.status !== 'COMPLETED' && r.status !== 'CANCELLED' && (
            <Space size={4}>
              <Button size="small" disabled={r.conflictCheck.status === 'PENDING' || r.conflictCheck.status === 'CONFLICT'} onClick={() => complete.mutateAsync(r.id).then(() => message.success(`${r.clientName} is now an active ${t.lc.client}`)).catch((e) => showError(e))}>Mark complete</Button>
              <Popconfirm title="Cancel this onboarding?" okText="Cancel onboarding" okButtonProps={{ danger: true }} cancelText="Keep" onConfirm={() => cancel.mutateAsync(r.id).catch((e) => showError(e))}>
                <Button size="small" danger type="text">Cancel</Button>
              </Popconfirm>
            </Space>
          ),
        },
      ]}
    />
  )
}

function InviteDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (i: Invitation & { link: string }) => void }) {
  const [form] = Form.useForm()
  const t = useTerms()
  const showError = useApiError()
  const questionnaires = useQuestionnaires()
  const templates = useRequestTemplates()
  const services = useServiceTypes()
  const invite = useMut(onboardingApi.invite, obKeys.all)
  const type = Form.useWatch('type', form) ?? 'INDIVIDUAL'
  return (
    <Modal
      open
      title={`Invite a new ${t.lc.client}`}
      okText="Send invitation"
      okButtonProps={{ loading: invite.isPending }}
      onCancel={onClose}
      onOk={async () => {
        const v = await form.validateFields().catch(() => null)
        if (!v) return
        try {
          onCreated(await invite.mutateAsync(v))
        } catch (e) {
          showError(e, { form })
        }
      }}
    >
      <Form form={form} layout="vertical" preserve={false} initialValues={{ type: 'INDIVIDUAL', expiresInDays: 14 }}>
        <Form.Item name="type" label="Type"><Segmented options={[{ value: 'INDIVIDUAL', label: 'Individual' }, { value: 'BUSINESS', label: 'Business' }]} /></Form.Item>
        <Form.Item name="name" label={type === 'BUSINESS' ? 'Business or contact name' : 'Full name'} rules={[{ required: true, whitespace: true, message: 'Enter a name' }]}><Input maxLength={200} /></Form.Item>
        <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email', message: 'Enter a valid email' }]}><Input inputMode="email" autoComplete="off" /></Form.Item>
        <Form.Item name="serviceTypeKey" label="Service"><Select allowClear options={(services.data ?? []).map((s) => ({ value: s.key, label: s.name }))} /></Form.Item>
        <Form.Item name="questionnaireId" label="Questionnaire"><Select allowClear options={(questionnaires.data ?? []).filter((q) => q.appliesTo === type).map((q) => ({ value: q.id, label: q.name }))} /></Form.Item>
        <Form.Item name="requestTemplateId" label="Document request after the questionnaire"><Select allowClear options={(templates.data ?? []).map((x) => ({ value: x.id, label: x.name }))} /></Form.Item>
        <Form.Item name="expiresInDays" label="Link valid for (days)"><InputNumber min={1} max={60} /></Form.Item>
        <Alert type="info" showIcon title="The email says only that the firm invited them, with the link. No other details." />
      </Form>
    </Modal>
  )
}
