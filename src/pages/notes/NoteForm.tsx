import { useEffect } from 'react'
import { useNavigate, useParams } from 'react-router'
import { App, Button, Card, Form, Input, Select, Skeleton, Space } from 'antd'
import { PageHeader } from '../../components/PageHeader'
import { useNote, useNoteMutations } from '../../api/hooks'
import { useApiError } from '../../api/errors'
import type { NoteInput } from '../../api/types'

/** New note (/notes/new) and edit (/notes/:id/edit). Same limits as NoteRequest on the backend. */
export default function NoteForm() {
  const { id } = useParams()
  const editing = !!id
  const { data: note, isLoading } = useNote(id)
  const { create, update } = useNoteMutations()
  const [form] = Form.useForm<NoteInput>()
  const navigate = useNavigate()
  const showError = useApiError()
  const { message } = App.useApp()

  useEffect(() => {
    if (note) form.setFieldsValue({ title: note.title, body: note.body, tags: note.tags })
  }, [note, form])

  if (editing && isLoading) return <Skeleton active paragraph={{ rows: 6 }} />

  const busy = create.isPending || update.isPending
  const save = async (v: NoteInput) => {
    try {
      const saved = editing ? await update.mutateAsync({ id: id!, body: v }) : await create.mutateAsync(v)
      message.success(editing ? 'Note saved' : 'Note created')
      navigate(`/notes/${saved.id}`)
    } catch (e) {
      showError(e, { form })
    }
  }

  return (
    <>
      <PageHeader
        title={editing ? 'Edit note' : 'New note'}
        breadcrumbs={[{ title: 'Notes', to: '/notes' }, ...(editing && note ? [{ title: note.title, to: `/notes/${note.id}` }] : []), { title: editing ? 'Edit' : 'New' }]}
      />
      <Card style={{ maxWidth: 820 }}>
        <div data-assist="notes.form">
          <Form form={form} layout="vertical" initialValues={{ title: '', body: '', tags: [] }} onFinish={save} requiredMark="optional">
            <Form.Item name="title" label="Title" rules={[{ required: true, whitespace: true, message: 'Enter a title' }, { max: 200 }]}>
              <Input autoFocus maxLength={200} />
            </Form.Item>
            <Form.Item name="body" label="Text" rules={[{ max: 20000 }]}>
              <Input.TextArea autoSize={{ minRows: 6, maxRows: 20 }} />
            </Form.Item>
            <Form.Item
              name="tags"
              label="Tags"
              extra="Up to 10 tags. Press Enter after each one."
              rules={[{ type: 'array', max: 10, message: 'At most 10 tags' }]}
            >
              <Select mode="tags" tokenSeparators={[',']} open={false} suffixIcon={null} aria-label="Tags" />
            </Form.Item>
            <Space>
              <Button type="primary" htmlType="submit" loading={busy} data-assist="notes.save">
                Save
              </Button>
              <Button onClick={() => navigate(editing ? `/notes/${id}` : '/notes')}>Cancel</Button>
            </Space>
          </Form>
        </div>
      </Card>
    </>
  )
}
