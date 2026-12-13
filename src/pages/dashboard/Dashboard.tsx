import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button, Card, Col, List, Row, Space, Tag, Typography } from 'antd'
import { FileTextOutlined, PlusOutlined, SettingOutlined, TeamOutlined } from '@ant-design/icons'
import { PageHeader } from '../../components/PageHeader'
import { StatCard } from '../../components/StatCard'
import { RefreshStatus } from '../../components/RefreshStatus'
import { AiIcon } from '../../components/Ai'
import { useAiStatus, useRecentNotes, useTeam } from '../../api/hooks'
import { useAuth } from '../../auth/AuthProvider'
import { Can, useCan } from '../../auth/permissions'
import { Guard } from '../../auth/RequirePermission'
import { useAiActive } from '../../ai/useAiActive'
import { useFmt } from '../../utils/format'

/** The home page: a few counts and the most recent notes. Add a card per module. */
export default function Dashboard() {
  const { me } = useAuth()
  const navigate = useNavigate()
  const f = useFmt()
  const canNotes = useCan('NOTES_VIEW')
  const canTeam = useCan('TEAM_MANAGE')
  const notes = useRecentNotes()
  const team = useTeam(canTeam)
  const ai = useAiStatus()
  const aiActive = useAiActive()
  const [hour] = useState(() => new Date().getHours())
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  return (
    <>
      <PageHeader
        title={`${greet}, ${me?.name?.split(' ')[0] ?? ''}`}
        subtitle={me?.tenant?.name}
        actions={
          <Space>
            {canNotes && <RefreshStatus updatedAt={notes.dataUpdatedAt} fetching={notes.isFetching} />}
            <Guard p="NOTES_EDIT" hide>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/notes/new')}>
                New note
              </Button>
            </Guard>
          </Space>
        }
      />
      <Row gutter={[16, 16]}>
        <Can p="NOTES_VIEW">
          <Col xs={24} sm={12} lg={8}>
            <StatCard label="Notes" value={notes.data?.total ?? 0} loading={notes.isPending} icon={<FileTextOutlined />} onClick={() => navigate('/notes')} />
          </Col>
        </Can>
        {canTeam && (
          <Col xs={24} sm={12} lg={8}>
            <StatCard label="Team members" value={team.data?.length ?? 0} loading={team.isPending} icon={<TeamOutlined />} onClick={() => navigate('/settings?tab=team')} />
          </Col>
        )}
        {/* Nothing AI is shown until AI is set up and on; Owners and Admins set it up in Settings > AI. */}
        {aiActive && ai.data && (
          <Col xs={24} sm={12} lg={8}>
            <StatCard
              label="AI"
              tone="ai"
              value="On"
              hint={ai.data.model}
              icon={<AiIcon size={18} />}
              onClick={ai.data.canManage ? () => navigate('/settings?tab=ai') : undefined}
            />
          </Col>
        )}
      </Row>
      <Can p="NOTES_VIEW">
        <Card
          title="Recent notes"
          style={{ marginTop: 16 }}
          extra={<Link to="/notes">All notes</Link>}
        >
          <List
            loading={notes.isPending}
            dataSource={notes.data?.items ?? []}
            locale={{ emptyText: 'No notes yet.' }}
            renderItem={(n) => (
              <List.Item key={n.id} actions={[<span key="d" className="p-muted">{f.date(n.updatedAt)}</span>]}>
                <List.Item.Meta
                  style={{ minWidth: 0 }}
                  title={<Link to={`/notes/${n.id}`}>{n.title}</Link>}
                  description={
                    <Typography.Text type="secondary" ellipsis style={{ display: 'block', maxWidth: 640 }}>
                      {n.tags.map((t) => (
                        <Tag key={t}>{t}</Tag>
                      ))}
                      {n.body}
                    </Typography.Text>
                  }
                />
              </List.Item>
            )}
          />
        </Card>
      </Can>
      <Can p="SETTINGS_VIEW">
        <Card size="small" style={{ marginTop: 16 }}>
          <Space wrap>
            <SettingOutlined className="p-muted" />
            <Typography.Text type="secondary">Manage your workspace, team and AI in</Typography.Text>
            <Link to="/settings">Settings</Link>
          </Space>
        </Card>
      </Can>
    </>
  )
}
