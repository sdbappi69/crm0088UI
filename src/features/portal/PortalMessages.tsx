import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router'
import { App, Badge, Button, Form, Input, List, Modal, Typography } from 'antd'
import { FileOutlined, PlusOutlined } from '@ant-design/icons'
import { useAuth } from '../../auth/AuthProvider'
import { useApiError } from '../../api/errors'
import { useFmt } from '../../utils/format'
import { pk, POLL_MS, portalApi, usePortal } from './api'
import { useClientId } from './profileContext'
import { EmptyState } from '../../components/ui/EmptyState'

const Viewer = lazy(() => import('./PortalViewer'))

/** R7: the client's conversations with the firm. Internal threads never appear here. */
export default function PortalMessages() {
  const { id } = useParams()
  const navigate = useNavigate()
  const f = useFmt()
  const convs = usePortal('conversations', portalApi.conversations, { poll: true })
  const [creating, setCreating] = useState(false)
  if (id) return <PortalThread id={id} subject={convs.data?.find((c) => c.id === id)?.subject} onBack={() => navigate('/portal/messages')} />
  return (
    <div className="p-portal-page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 className="app-h1 p-portal-title">Messages</h1>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>New message</Button>
      </div>
      <List
        bordered
        loading={convs.isPending}
        dataSource={convs.data ?? []}
        locale={{ emptyText: <EmptyState compact title="No messages yet." /> }}
        renderItem={(c) => (
          <List.Item onClick={() => navigate(`/portal/messages/${c.id}`)} style={{ cursor: 'pointer' }} extra={c.unreadCount > 0 && <Badge count={c.unreadCount} />}>
            <List.Item.Meta title={<span className={c.unreadCount ? 'app-unread' : 'app-regular'}>{c.subject}</span>} description={<><div className="p-truncate">{c.lastMessagePreview}</div><Typography.Text type="secondary" className="app-small">{c.lastMessageAt ? f.dateTime(c.lastMessageAt) : ''}</Typography.Text></>} />
          </List.Item>
        )}
      />
      {creating && <NewMessage onClose={() => setCreating(false)} onCreated={(cid) => navigate(`/portal/messages/${cid}`)} />}
    </div>
  )
}

function PortalThread({ id, subject, onBack }: { id: string; subject?: string; onBack: () => void }) {
  const clientId = useClientId()
  const qc = useQueryClient()
  const { me } = useAuth()
  const f = useFmt()
  const showError = useApiError()
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [viewing, setViewing] = useState<{ id: string; name: string } | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const thread = useQuery({ queryKey: pk(clientId, 'thread', id), queryFn: () => portalApi.messages(id), refetchInterval: POLL_MS })
  const msgs = thread.data?.items ?? []
  const unread = msgs.some((m) => !m.readByMe)
  useEffect(() => {
    if (unread) portalApi.read(id).then(() => qc.invalidateQueries({ queryKey: pk(clientId, 'conversations') })).catch(() => undefined)
  }, [id, unread, clientId, qc])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [msgs.length])
  const send = async () => {
    if (!text.trim()) return
    setSending(true)
    try {
      await portalApi.send(id, { body: text.trim() })
      setText('')
      await qc.invalidateQueries({ queryKey: pk(clientId) })
    } catch (e) {
      showError(e)
    } finally {
      setSending(false)
    }
  }
  if (thread.isError) return <div className="p-portal-page"><EmptyState compact title="This conversation is not available." /><Button onClick={onBack}>Back</Button></div>
  return (
    <div className="p-portal-page p-thread">
      <div className="p-thread-head">
        <Button size="small" onClick={onBack}>Back</Button>
        <Typography.Title level={5} style={{ margin: 0 }} className="p-truncate">{subject ?? 'Conversation'}</Typography.Title>
      </div>
      <div className="p-thread-body p-portal-thread" aria-live="polite">
        {msgs.map((m) => (
          <div key={m.id} className={`p-msg${m.senderId === me?.user.id ? ' p-msg-mine' : ''}`}>
            <div className="p-msg-meta">{m.senderId === me?.user.id ? 'You' : m.senderName}, {f.dateTime(m.createdAt)}</div>
            {m.body && <div className="p-msg-body">{m.body}</div>}
            {m.attachments.map((a) => <Button key={a.documentId} size="small" icon={<FileOutlined />} style={{ marginTop: 4 }} onClick={() => setViewing({ id: a.documentId, name: a.name })}>{a.name}</Button>)}
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="p-composer">
        <Input.TextArea value={text} onChange={(e) => setText(e.target.value)} autoSize={{ minRows: 2, maxRows: 6 }} maxLength={10_000} placeholder="Write a message" aria-label="Message" />
        <Button type="primary" block style={{ marginTop: 6 }} onClick={send} loading={sending} disabled={!text.trim()}>Send</Button>
      </div>
      {viewing && <Suspense fallback={null}><Viewer doc={{ ...viewing, contentType: '' }} onClose={() => setViewing(null)} /></Suspense>}
    </div>
  )
}

function NewMessage({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const clientId = useClientId()
  const qc = useQueryClient()
  const [form] = Form.useForm()
  const showError = useApiError()
  const { message } = App.useApp()
  const [busy, setBusy] = useState(false)
  return (
    <Modal open title="New message" okText="Send" okButtonProps={{ loading: busy }} onCancel={onClose} onOk={async () => {
      const v = await form.validateFields().catch(() => null)
      if (!v) return
      setBusy(true)
      try {
        const c = await portalApi.startConversation(clientId, v)
        await qc.invalidateQueries({ queryKey: pk(clientId) })
        message.success('Message sent')
        onClose()
        onCreated(c.id)
      } catch (e) {
        showError(e, { form })
      } finally {
        setBusy(false)
      }
    }}>
      <Form form={form} layout="vertical" preserve={false}>
        <Form.Item name="subject" label="Subject" rules={[{ required: true, whitespace: true, message: 'Enter a subject' }]}><Input maxLength={200} /></Form.Item>
        <Form.Item name="body" label="Message" rules={[{ required: true, whitespace: true, message: 'Write a message' }]}><Input.TextArea autoSize={{ minRows: 4 }} maxLength={10_000} /></Form.Item>
      </Form>
    </Modal>
  )
}
