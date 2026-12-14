import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Alert, App, Badge, Button, Dropdown, Form, Input, List, Modal, Segmented, Select, Space, Switch, Tag, Tooltip, Typography, Upload } from 'antd'
import { FileOutlined, LockOutlined, PaperClipOutlined, PlusOutlined, SnippetsOutlined, UserSwitchOutlined } from '@ant-design/icons'
import { PageHeader } from '../../components/ui/PageHeader'
import { useAuth } from '../../auth/AuthProvider'
import { useCan, useCanAny } from '../../auth/permissions'
import { useApiError } from '../../api/errors'
import { useMut } from '../../api/useMut'
import { useFmt } from '../../utils/format'
import { useMessageTemplates, useUsers } from '../admin/api'
import { ClientPicker } from '../clients/ClientPicker'
import { useTerms } from '../terms/useTerm'
import { documentsApi, useDocuments, useFolders } from '../documents/api'
import { messagesApi, msgKeys, useConversation, useConversations, useThread, type ConversationQuery } from './api'
import type { Conversation, Folder } from '../../api/types'
import { StatusTag } from '../../components/ui/StatusTag'
import { EmptyState } from '../../components/ui/EmptyState'
import { SearchInput } from '../../components/ui/SearchInput'

const Viewer = lazy(() => import('../documents/viewer/DocumentViewer'))

/** R7: staff messaging. The list keeps its filters in the URL; /messages/:id opens a thread. */
export default function MessagesPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const t = useTerms()
  const f = useFmt()
  const [creating, setCreating] = useState(false)
  const query: ConversationQuery = {
    kind: (params.get('kind') as ConversationQuery['kind']) || undefined,
    clientId: params.get('clientId') || undefined,
    year: params.get('year') ? Number(params.get('year')) : undefined,
    unread: params.get('unread') === 'true' || undefined,
    q: params.get('q') || undefined,
    size: 100,
  }
  const list = useConversations(query)
  const set = (k: string, v: string | undefined) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    setParams(next, { replace: true })
  }
  const [years] = useState(() => { const y = new Date().getFullYear(); return [y, y - 1, y - 2, y - 3] })
  const keep = params.toString() ? `?${params}` : ''

  return (
    <>
      <PageHeader
        eyebrow="Client exchange"
        title="Messages"
        subtitle={`Secure conversations with ${t.lc.clients} and internal threads for the team.`}
        actions={<Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>New conversation</Button>}
      />
      <div className={`p-messages${id ? ' p-messages-open' : ''}`}>
        <div className="p-card p-messages-list">
          <Space direction="vertical" className="app-w-full" size={8}>
            <SearchInput value={query.q} placeholder="Search subjects and messages" aria-label="Search messages" onSearch={(v) => set('q', v)} />
            <Segmented block size="small" value={query.kind ?? 'ALL'} onChange={(v) => set('kind', v === 'ALL' ? undefined : String(v))} options={[{ value: 'ALL', label: 'All' }, { value: 'CLIENT', label: t.client }, { value: 'INTERNAL', label: 'Internal' }]} aria-label="Conversation kind" />
            <ClientPicker value={query.clientId} onChange={(v) => set('clientId', v)} style={{ width: '100%' }} placeholder={`Any ${t.lc.client}`} />
            <Space wrap>
              <Select size="small" allowClear placeholder={t.year} className="app-w-110" value={query.year} onChange={(v) => set('year', v ? String(v) : undefined)} options={years.map((y) => ({ value: y, label: y }))} aria-label={t.year} />
              <Space size={4}><Switch size="small" checked={!!query.unread} onChange={(v) => set('unread', v ? 'true' : undefined)} aria-label="Unread only" /><Typography.Text className="app-small">Unread only</Typography.Text></Space>
            </Space>
          </Space>
          <List
            className="p-conv-list"
            loading={list.isPending}
            dataSource={list.data?.items ?? []}
            locale={{ emptyText: <EmptyState compact title="No conversations" /> }}
            renderItem={(c) => (
              <List.Item className={c.id === id ? 'p-conv-active' : undefined} onClick={() => navigate(`/messages/${c.id}${keep}`)} style={{ cursor: 'pointer' }}>
                <List.Item.Meta
                  title={
                    <Space size={6} style={{ width: '100%', justifyContent: 'space-between' }}>
                      <span className={`p-truncate app-max-220${c.unreadCount ? ' app-unread' : ''}`}>
                        {c.kind === 'INTERNAL' && <LockOutlined aria-label="Internal" className="p-internal-icon app-me-1" />}
                        {c.subject}
                      </span>
                      {c.unreadCount > 0 && <Badge count={c.unreadCount} aria-label={`${c.unreadCount} unread`} />}
                    </Space>
                  }
                  description={
                    <>
                      <Typography.Text type="secondary" className="app-small">{c.clientName ?? 'Team'}{c.lastMessageAt ? `, ${f.dateTime(c.lastMessageAt)}` : ''}</Typography.Text>
                      <div className="p-truncate app-small" >{c.lastMessagePreview}</div>
                    </>
                  }
                />
              </List.Item>
            )}
          />
        </div>
        <div className="p-card p-messages-thread">
          {id ? <Thread key={id} id={id} onBack={() => navigate(`/messages${keep}`)} /> : <EmptyState art="inbox" title="Pick a conversation" description="Choose a conversation on the left to read and reply." />}
        </div>
      </div>
      {creating && <NewConversation onClose={() => setCreating(false)} onCreated={(c) => navigate(`/messages/${c.id}`)} defaultClientId={query.clientId} />}
    </>
  )
}

function Thread({ id, onBack }: { id: string; onBack: () => void }) {
  const conv = useConversation(id)
  const thread = useThread(id)
  const { me } = useAuth()
  const f = useFmt()
  const t = useTerms()
  const showError = useApiError()
  const canReassign = useCan('MESSAGES_CLIENT')
  const staff = useUsers({ status: 'ACTIVE', size: 200 }, canReassign)
  const [viewing, setViewing] = useState<string | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const read = useMut((cid: string) => messagesApi.read(cid), msgKeys.all)
  const reassign = useMut((to: string) => messagesApi.reassign(id, to), msgKeys.all)
  const c = conv.data
  const msgs = thread.data?.items ?? []
  const unread = msgs.some((m) => !m.readByMe)

  useEffect(() => {
    if (unread) read.mutate(id)
  }, [id, unread]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [msgs.length])

  if (conv.isError) return <EmptyState compact title="This conversation is not available." />
  if (!c) return null
  return (
    <div className="p-thread">
      <div className="p-thread-head">
        <Button className="p-thread-back" size="small" onClick={onBack}>Back</Button>
        <div style={{ minWidth: 0, flex: 1 }}>
          <Typography.Title level={5} className="app-m-0 p-truncate">{c.subject}</Typography.Title>
          <Space size={6} wrap>
            {c.kind === 'INTERNAL' ? <StatusTag tone="warning" icon={<LockOutlined />}>Internal</StatusTag> : <StatusTag tone="info">{t.client}</StatusTag>}
            {c.clientId && <Link to={`/clients/${c.clientId}`}>{c.clientName}</Link>}
            {c.year && <Typography.Text type="secondary">{c.year}</Typography.Text>}
          </Space>
        </div>
        {c.kind === 'CLIENT' && canReassign && (
          <Tooltip title="Assigned staff member">
            <Select
              size="small"
              className="app-w-200"
              suffixIcon={<UserSwitchOutlined />}
              value={c.assignedUserId ?? undefined}
              placeholder="Not assigned"
              aria-label="Reassign conversation"
              options={(staff.data?.items ?? []).filter((u) => u.kind === 'STAFF').map((u) => ({ value: u.id, label: u.name }))}
              onChange={(v) => reassign.mutateAsync(v).catch((e) => showError(e))}
            />
          </Tooltip>
        )}
      </div>
      {c.kind === 'INTERNAL' && <Alert type="warning" showIcon icon={<LockOutlined />} title={`Internal, never visible to the ${t.lc.client}`} className="app-mb-2" />}
      <div className="p-thread-body" aria-live="polite">
        {msgs.length === 0 && <EmptyState compact title="No messages yet" />}
        {msgs.map((m) => (
          <div key={m.id} className={`p-msg${m.senderId === me?.user.id ? ' p-msg-mine' : ''}${m.senderKind === 'CLIENT' ? ' p-msg-client' : ''}`}>
            <div className="p-msg-meta">{m.senderName}, {f.dateTime(m.createdAt)}{!m.readByMe && <StatusTag tone="info">New</StatusTag>}</div>
            {m.body && <div className="p-msg-body">{m.body}</div>}
            {m.attachments.map((a) => (
              <Button key={a.documentId} size="small" icon={<FileOutlined />} onClick={() => setViewing(a.documentId)} style={{ marginTop: 4, marginInlineEnd: 4 }}>{a.name}</Button>
            ))}
          </div>
        ))}
        <div ref={end} />
      </div>
      <Composer conv={c} />
      {viewing && <Suspense fallback={null}><Viewer id={viewing} onClose={() => setViewing(null)} /></Suspense>}
    </div>
  )
}

function Composer({ conv }: { conv: Conversation }) {
  const [text, setText] = useState('')
  const [docs, setDocs] = useState<{ id: string; name: string }[]>([])
  const [attaching, setAttaching] = useState(false)
  const showError = useApiError()
  const templates = useMessageTemplates()
  const send = useMut((b: { body: string; documentIds: string[] }) => messagesApi.send(conv.id, b), msgKeys.all)
  const canSend = useCanAny(conv.kind === 'CLIENT' ? ['MESSAGES_CLIENT'] : ['MESSAGES_INTERNAL'])
  if (!canSend) return <Typography.Text type="secondary">You can read this conversation but not reply.</Typography.Text>
  const submit = async () => {
    if (!text.trim() && !docs.length) return
    try {
      await send.mutateAsync({ body: text.trim(), documentIds: docs.map((d) => d.id) })
      setText('')
      setDocs([])
    } catch (e) {
      showError(e)
    }
  }
  return (
    <div className="p-composer">
      {docs.length > 0 && (
        <Space wrap size={4} className="app-mb-1">
          {docs.map((d) => <Tag key={d.id} closable onClose={() => setDocs(docs.filter((x) => x.id !== d.id))} icon={<PaperClipOutlined />}>{d.name}</Tag>)}
        </Space>
      )}
      <Input.TextArea
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoSize={{ minRows: 2, maxRows: 8 }}
        maxLength={10_000}
        placeholder={conv.kind === 'INTERNAL' ? 'Write to the team' : 'Write a message'}
        aria-label="Message"
        onPressEnter={(e) => { if (e.metaKey || e.ctrlKey) void submit() }}
      />
      <Space style={{ marginTop: 6, width: '100%', justifyContent: 'space-between' }}>
        <Space size={4}>
          {conv.clientId && <Button size="small" icon={<PaperClipOutlined />} onClick={() => setAttaching(true)}>Attach</Button>}
          {conv.kind === 'CLIENT' && (templates.data?.length ?? 0) > 0 && (
            <Dropdown
              trigger={['click']}
              menu={{
                items: (templates.data ?? []).map((tpl) => ({ key: tpl.id, label: tpl.name })),
                onClick: async ({ key }) => {
                  try {
                    const r = await messagesApi.render(key, conv.clientId, conv.engagementId)
                    setText((cur) => (cur ? `${cur}\n\n${r.body}` : r.body))
                  } catch (e) {
                    showError(e)
                  }
                },
              }}
            >
              <Button size="small" icon={<SnippetsOutlined />}>Insert template</Button>
            </Dropdown>
          )}
        </Space>
        <Button type="primary" onClick={submit} loading={send.isPending} disabled={!text.trim() && !docs.length}>Send</Button>
      </Space>
      {attaching && conv.clientId && <AttachDialog clientId={conv.clientId} clientSafe={conv.kind === 'CLIENT'} onClose={() => setAttaching(false)} onPick={(d) => setDocs((cur) => [...cur.filter((x) => !d.some((n) => n.id === x.id)), ...d])} />}
    </div>
  )
}

/** Attach existing files of the client, or upload new ones to the current year's Correspondence folder. */
function AttachDialog({ clientId, clientSafe, onClose, onPick }: { clientId: string; clientSafe: boolean; onClose: () => void; onPick: (d: { id: string; name: string }[]) => void }) {
  const docs = useDocuments({ clientId, size: 500 })
  const folders = useFolders(clientId)
  const showError = useApiError()
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const options = (docs.data?.items ?? []).filter((d) => !clientSafe || d.visibility === 'CLIENT').map((d) => ({ value: d.id, label: d.name }))
  const target = pickFolder(folders.data ?? [])
  return (
    <Modal open title="Attach files" okText="Attach" onCancel={onClose} okButtonProps={{ disabled: !picked.length }} onOk={() => { onPick(picked.map((id) => ({ id, name: options.find((o) => o.value === id)?.label ?? id }))); onClose() }}>
      {clientSafe && <Typography.Paragraph type="secondary">Only files the client may see are listed. Internal files cannot be sent.</Typography.Paragraph>}
      <Form layout="vertical">
        <Form.Item label="Existing files">
          <Select mode="multiple" showSearch={{ optionFilterProp: 'label' }} value={picked} onChange={setPicked} options={options} placeholder="Search files" aria-label="Existing files" />
        </Form.Item>
        <Form.Item label={target ? `Or upload to ${target.path}` : 'Upload'}>
          <Upload
            multiple
            showUploadList={false}
            disabled={!target || busy}
            beforeUpload={(file, list) => {
              if (file !== list[0] || !target) return false
              setBusy(true)
              documentsApi.upload({ clientId, folderId: target.id }, list as File[])
                .then((r) => { onPick(r.items.map((d) => ({ id: d.id, name: d.name }))); onClose() })
                .catch((e) => showError(e))
                .finally(() => setBusy(false))
              return false
            }}
          >
            <Button icon={<PaperClipOutlined />} loading={busy}>Upload files</Button>
          </Upload>
        </Form.Item>
      </Form>
    </Modal>
  )
}

function pickFolder(folders: Folder[]): Folder | undefined {
  const years = folders.filter((x) => x.kind === 'YEAR' && !x.parentId).sort((a, b) => (b.year ?? 0) - (a.year ?? 0))
  const y = years[0]
  return (y && folders.find((x) => x.parentId === y.id && x.name === 'Correspondence')) || y || folders.find((x) => x.visibility === 'CLIENT')
}

function NewConversation({ onClose, onCreated, defaultClientId }: { onClose: () => void; onCreated: (c: Conversation) => void; defaultClientId?: string }) {
  const [form] = Form.useForm()
  const t = useTerms()
  const canClient = useCan('MESSAGES_CLIENT')
  const canInternal = useCan('MESSAGES_INTERNAL')
  const staff = useUsers({ status: 'ACTIVE', size: 200 })
  const showError = useApiError()
  const { message } = App.useApp()
  const kind = Form.useWatch('kind', form) ?? (canClient ? 'CLIENT' : 'INTERNAL')
  const create = useMut(async (v: { kind: 'CLIENT' | 'INTERNAL'; clientId?: string; subject: string; participantUserIds?: string[]; body?: string }) => {
    const c = await messagesApi.create(v)
    if (v.body?.trim()) await messagesApi.send(c.id, { body: v.body.trim() })
    return c
  }, msgKeys.all)
  return (
    <Modal
      open
      title="New conversation"
      okText="Start conversation"
      onCancel={onClose}
      okButtonProps={{ loading: create.isPending }}
      onOk={async () => {
        const v = await form.validateFields().catch(() => null)
        if (!v) return
        try {
          const c = await create.mutateAsync(v)
          message.success('Conversation started')
          onClose()
          onCreated(c)
        } catch (e) {
          showError(e, { form })
        }
      }}
    >
      <Form form={form} layout="vertical" preserve={false} initialValues={{ kind: canClient ? 'CLIENT' : 'INTERNAL', clientId: defaultClientId }}>
        <Form.Item name="kind" label="Kind">
          <Segmented options={[{ value: 'CLIENT', label: `With a ${t.lc.client}`, disabled: !canClient }, { value: 'INTERNAL', label: 'Internal', disabled: !canInternal }]} />
        </Form.Item>
        <Form.Item name="clientId" label={t.client} rules={[{ required: kind === 'CLIENT', message: `Pick a ${t.lc.client}` }]} extra={kind === 'INTERNAL' ? `Optional: link the thread to a ${t.lc.client}. It stays internal.` : undefined}>
          <ClientPicker onChange={(v) => form.setFieldValue('clientId', v)} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="subject" label="Subject" rules={[{ required: true, whitespace: true, message: 'Enter a subject' }]}><Input maxLength={200} /></Form.Item>
        {kind === 'INTERNAL' && (
          <Form.Item name="participantUserIds" label="Team members">
            <Select mode="multiple" showSearch={{ optionFilterProp: 'label' }} options={(staff.data?.items ?? []).filter((u) => u.kind === 'STAFF').map((u) => ({ value: u.id, label: u.name }))} />
          </Form.Item>
        )}
        <Form.Item name="body" label="First message"><Input.TextArea autoSize={{ minRows: 3 }} maxLength={10_000} /></Form.Item>
      </Form>
    </Modal>
  )
}
