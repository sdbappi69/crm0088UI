import { useNavigate } from 'react-router'
import { Button, Card, List, Steps, Tag, Typography } from 'antd'
import { CheckSquareOutlined, EditOutlined, MessageOutlined } from '@ant-design/icons'
import { useAuth } from '../../auth/AuthProvider'
import { useFmt } from '../../utils/format'
import { CLIENT_STAGE_LABEL, CLIENT_STAGES } from '../engagements/workflow'
import { useTerms } from '../terms/useTerm'
import { portalApi, usePortal } from './api'
import { usePortalProfile } from './profileContext'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatCard } from '../../components/ui/StatCard'

/** R6.2: what needs the client's attention, and where their work stands. */
export default function PortalHome() {
  const { me } = useAuth()
  const { active } = usePortalProfile()
  const navigate = useNavigate()
  const f = useFmt()
  const t = useTerms()
  const engagements = usePortal('engagements', portalApi.engagements)
  const requests = usePortal('requests', portalApi.requests, { poll: true })
  const signatures = usePortal('signatures', portalApi.signatures, { poll: true })
  const conversations = usePortal('conversations', portalApi.conversations, { poll: true })
  const onboarding = usePortal('onboarding', portalApi.onboarding)
  const openRequests = (requests.data ?? []).filter((r) => r.status === 'OPEN' || r.status === 'PARTIAL')
  const toSign = (signatures.data ?? []).filter((s) => s.myTurn)
  const unread = (conversations.data ?? []).reduce((n, c) => n + c.unreadCount, 0)
  const intake = (onboarding.data ?? []).find((o) => !o.submitted && o.questionnaireId)
  const current = (engagements.data ?? []).filter((e) => e.clientStage !== 'COMPLETED')
  return (
    <div className="p-portal-page">
      <PageHeader eyebrow={active?.displayName} title={`Hello, ${me?.user.name.split(' ')[0] ?? ''}`} description="Here is what needs your attention." />
      {intake && (
        <Card className="p-portal-intake app-mb-4">
          <Typography.Text strong>Please complete your intake questionnaire.</Typography.Text>
          <div className="app-mt-2"><Button type="primary" onClick={() => navigate(`/portal/onboarding/${intake.id}`)}>Continue</Button></div>
        </Card>
      )}
      <div className="p-portal-stats app-mb-4">
        <StatCard featured={openRequests.length > 0} icon={<CheckSquareOutlined />} label="Documents requested" value={openRequests.length} onClick={() => navigate('/portal/requests')} />
        <StatCard icon={<EditOutlined />} label="Waiting for your signature" value={toSign.length} tone={toSign.length ? 'warning' : undefined} onClick={() => navigate('/portal/signatures')} />
        <StatCard icon={<MessageOutlined />} label="Unread messages" value={unread} onClick={() => navigate('/portal/messages')} />
      </div>
      <h2 className="app-h3">Your {t.lc.engagements}</h2>
      {current.length === 0 ? (
        <Card><EmptyState compact title={`No open ${t.lc.engagements} right now.`} /></Card>
      ) : (
        current.map((e) => (
          <Card key={e.id} className="app-mb-3" title={<span className="p-truncate">{e.title} <Typography.Text type="secondary">{e.year}</Typography.Text></span>} extra={e.dueDate && <Tag className="tabular">Due {f.date(e.dueDate)}</Tag>}>
            <Steps
              size="small"
              responsive={false}
              current={CLIENT_STAGES.indexOf(e.clientStage)}
              status={e.clientStage === 'WAITING_ON_YOU' ? 'error' : 'process'}
              items={CLIENT_STAGES.map((s) => ({ title: <span className="p-stage-label">{CLIENT_STAGE_LABEL[s]}</span> }))}
              aria-label={`Progress: ${CLIENT_STAGE_LABEL[e.clientStage]}`}
            />
            <Typography.Paragraph className="app-mt-2 app-mb-0">Now: <strong>{CLIENT_STAGE_LABEL[e.clientStage]}</strong></Typography.Paragraph>
          </Card>
        ))
      )}
      {toSign.length > 0 && (
        <>
          <h2 className="app-h3 app-mt-4">To sign</h2>
          <List bordered dataSource={toSign} renderItem={(s) => <List.Item actions={[<Button key="s" type="primary" size="small" onClick={() => navigate(`/portal/signatures/${s.id}`)}>Review and sign</Button>]}>{s.title}</List.Item>} />
        </>
      )}
    </div>
  )
}
