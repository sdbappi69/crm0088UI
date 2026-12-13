import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { App, Button, Card, Descriptions, Popconfirm, Result, Skeleton, Space, Tag, Typography } from 'antd'
import { DeleteOutlined, EditOutlined } from '@ant-design/icons'
import { PageHeader } from '../../components/PageHeader'
import { Guard } from '../../auth/RequirePermission'
import { useCan } from '../../auth/permissions'
import { useNote, useNoteMutations } from '../../api/hooks'
import { useApiError } from '../../api/errors'
import { aiApi } from '../../api/endpoints'
import { ApiError } from '../../api/http'
import { AiOnly } from '../../ai/AiOnly'
import { AiGate } from '../../ai/AiGate'
import { AiIcon, AiPanel } from '../../components/Ai'
import { aiErrorMessage } from '../../ai/errors'
import { useAiCanManage } from '../../ai/useAiActive'
import { useFmt } from '../../utils/format'

/** AI summary of one note. Shown only while AI and the noteSummary feature are on. */
function NoteSummaryPanel({ id }: { id: string }) {
  const [summary, setSummary] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const canManage = useAiCanManage()
  const run = async () => {
    setBusy(true)
    setError(null)
    try {
      setSummary((await aiApi.summarizeNote(id)).summary)
    } catch (e) {
      setError(aiErrorMessage(e, canManage))
    } finally {
      setBusy(false)
    }
  }
  return (
    <AiPanel
      title="Summary"
      extra={
        <AiGate feature="noteSummary">
          <Button size="small" icon={<AiIcon />} loading={busy} onClick={run}>
            {summary ? 'Summarize again' : 'Summarize'}
          </Button>
        </AiGate>
      }
    >
      {error ? <Typography.Text type="danger">{error}</Typography.Text> : summary ? <Typography.Paragraph style={{ margin: 0 }}>{summary}</Typography.Paragraph> : <Typography.Text type="secondary">Get a short summary of this note.</Typography.Text>}
    </AiPanel>
  )
}

export default function NoteDetail() {
  const { id = '' } = useParams()
  const { data: note, isLoading, error } = useNote(id)
  const { remove } = useNoteMutations()
  const canEdit = useCan('NOTES_EDIT')
  const navigate = useNavigate()
  const showError = useApiError()
  const { message } = App.useApp()
  const f = useFmt()

  if (isLoading) return <Skeleton active paragraph={{ rows: 6 }} />
  if (!note) {
    const notFound = error instanceof ApiError && error.status === 404
    return <Result status={notFound ? '404' : 'error'} title={notFound ? 'Note not found' : 'Could not load the note'} extra={<Button onClick={() => navigate('/notes')}>Back to notes</Button>} />
  }

  return (
    <>
      <PageHeader
        title={note.title}
        breadcrumbs={[{ title: 'Notes', to: '/notes' }, { title: note.title }]}
        actions={
          <Space>
            <Guard p="NOTES_EDIT">
              <Button icon={<EditOutlined />} onClick={() => navigate(`/notes/${note.id}/edit`)}>
                Edit
              </Button>
            </Guard>
            {/* Popconfirm needs the button as its direct child, so the permission check picks the branch. */}
            {canEdit ? (
              <Popconfirm
                title="Delete this note?"
                description="This cannot be undone."
                okText="Delete"
                okButtonProps={{ danger: true }}
                onConfirm={() =>
                  remove.mutateAsync(note.id).then(
                    () => {
                      message.success('Note deleted')
                      navigate('/notes')
                    },
                    (e) => showError(e),
                  )
                }
              >
                <Button danger icon={<DeleteOutlined />}>
                  Delete
                </Button>
              </Popconfirm>
            ) : (
              <Guard p="NOTES_EDIT">
                <Button danger icon={<DeleteOutlined />}>
                  Delete
                </Button>
              </Guard>
            )}
          </Space>
        }
      />
      <Space orientation="vertical" size={16} style={{ width: '100%' }}>
        <Card>
          <Typography.Paragraph style={{ whiteSpace: 'pre-wrap', marginBottom: 16 }}>{note.body || <span className="p-muted">No text.</span>}</Typography.Paragraph>
          <Descriptions
            size="small"
            column={{ xs: 1, md: 3 }}
            items={[
              { label: 'Tags', children: note.tags.length ? note.tags.map((t) => <Tag key={t}>{t}</Tag>) : '-' },
              { label: 'Created', children: `${f.dateTime(note.createdAt)} by ${note.createdByName || '-'}` },
              { label: 'Updated', children: `${f.dateTime(note.updatedAt)} by ${note.updatedByName || '-'}` },
            ]}
          />
        </Card>
        <AiOnly feature="noteSummary">
          <NoteSummaryPanel id={note.id} />
        </AiOnly>
      </Space>
    </>
  )
}
