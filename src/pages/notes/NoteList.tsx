import { Link, useNavigate, useSearchParams } from 'react-router'
import { App, Button, Card, Input, Popconfirm, Space, Table, Tag, Typography } from 'antd'
import { DeleteOutlined, EditOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons'
import { PageHeader } from '../../components/PageHeader'
import { Guard } from '../../auth/RequirePermission'
import { useCan } from '../../auth/permissions'
import { useNoteMutations, useNotes } from '../../api/hooks'
import { useApiError } from '../../api/errors'
import { useFmt } from '../../utils/format'
import type { Note } from '../../api/types'

const PAGE_SIZE = 20

/**
 * Notes, the example module: a searchable, paged list. The search text and page live in the URL (?q=, ?page=),
 * so the assistant and links can open a filtered list.
 */
export default function NoteList() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const page = Math.max(1, Number(params.get('page') ?? 1) || 1)
  const { data, isFetching } = useNotes({ q: q || undefined, page: page - 1, size: PAGE_SIZE })
  const { remove } = useNoteMutations()
  const canEdit = useCan('NOTES_EDIT')
  const navigate = useNavigate()
  const showError = useApiError()
  const { message } = App.useApp()
  const f = useFmt()

  const search = (value: string) => {
    const next = new URLSearchParams()
    if (value.trim()) next.set('q', value.trim())
    setParams(next)
  }

  return (
    <>
      <PageHeader
        title="Notes"
        subtitle="Short notes for your workspace. Everyone with access can read them."
        actions={
          <Guard p="NOTES_EDIT">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/notes/new')}>
              New note
            </Button>
          </Guard>
        }
      />
      <Card>
        <div style={{ marginBottom: 16, maxWidth: 420 }} data-assist="notes.search">
          {/* Keyed by the URL value, so Back and assistant links reset the box. */}
          <Input.Search
            key={q}
            allowClear
            defaultValue={q}
            onSearch={search}
            prefix={<SearchOutlined className="p-muted" />}
            placeholder="Search title, text or tag"
            aria-label="Search notes"
          />
        </div>
        <Table<Note>
          rowKey="id"
          loading={isFetching && !data}
          dataSource={data?.items}
          scroll={{ x: 760 }}
          locale={{ emptyText: q ? `No notes match "${q}".` : 'No notes yet.' }}
          pagination={{
            current: page,
            pageSize: PAGE_SIZE,
            total: data?.total ?? 0,
            showSizeChanger: false,
            hideOnSinglePage: true,
            onChange: (p) => {
              const next = new URLSearchParams(params)
              next.set('page', String(p))
              setParams(next)
            },
          }}
          columns={[
            {
              title: 'Title',
              dataIndex: 'title',
              render: (v: string, n) => (
                <>
                  <Link to={`/notes/${n.id}`}>
                    <b>{v}</b>
                  </Link>
                  <Typography.Paragraph type="secondary" ellipsis={{ rows: 1 }} style={{ margin: 0, fontSize: 12, maxWidth: 520 }}>
                    {n.body}
                  </Typography.Paragraph>
                </>
              ),
            },
            { title: 'Tags', dataIndex: 'tags', width: 220, render: (tags: string[]) => tags.map((t) => <Tag key={t}>{t}</Tag>) },
            { title: 'Updated', dataIndex: 'updatedAt', width: 150, render: f.date },
            { title: 'By', dataIndex: 'updatedByName', width: 150 },
            {
              title: '',
              width: 110,
              render: (_, n) => (
                <Space size={4}>
                  <Guard p="NOTES_EDIT">
                    <Button size="small" type="text" icon={<EditOutlined />} aria-label={`Edit ${n.title}`} onClick={() => navigate(`/notes/${n.id}/edit`)} />
                  </Guard>
                  {/* Popconfirm needs the button as its direct child, so the permission check picks the branch. */}
                  {canEdit ? (
                    <Popconfirm
                      title={`Delete "${n.title}"?`}
                      description="This cannot be undone."
                      okText="Delete"
                      okButtonProps={{ danger: true }}
                      onConfirm={() =>
                        remove.mutateAsync(n.id).then(
                          () => message.success('Note deleted'),
                          (e) => showError(e),
                        )
                      }
                    >
                      <Button size="small" type="text" danger icon={<DeleteOutlined />} aria-label={`Delete ${n.title}`} />
                    </Popconfirm>
                  ) : (
                    <Guard p="NOTES_EDIT">
                      <Button size="small" type="text" danger icon={<DeleteOutlined />} aria-label={`Delete ${n.title}`} />
                    </Guard>
                  )}
                </Space>
              ),
            },
          ]}
        />
      </Card>
    </>
  )
}
