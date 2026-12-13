import { useNavigate } from 'react-router'
import { Badge, Button, Card, Col, Empty, List, Row, Steps, Tag, Typography } from 'antd'
import { CheckSquareOutlined, EditOutlined, MessageOutlined } from '@ant-design/icons'
import { useAuth } from '../../auth/AuthProvider'
import { useFmt } from '../../utils/format'
import { CLIENT_STAGE_LABEL, CLIENT_STAGES } from '../engagements/workflow'
import { useTerms } from '../terms/useTerm'
import { portalApi, usePortal } from './api'
import { usePortalProfile } from './profileContext'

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
      <Typography.Title level={3} style={{ marginTop: 0 }}>Hello, {me?.user.name.split(' ')[0]}</Typography.Title>
      {active && <Typography.Paragraph type="secondary">{active.displayName}</Typography.Paragraph>}
      {intake && (
        <Card style={{ marginBottom: 16, borderColor: 'var(--p-primary)' }}>
          <Typography.Text strong>Please complete your intake questionnaire.</Typography.Text>
          <div style={{ marginTop: 8 }}><Button type="primary" onClick={() => navigate(`/portal/onboarding/${intake.id}`)}>Continue</Button></div>
        </Card>
      )}
      <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={8}><Card hoverable onClick={() => navigate('/portal/requests')}><Badge count={openRequests.length} offset={[12, 0]}><CheckSquareOutlined /> Documents requested</Badge></Card></Col>
        <Col xs={24} sm={8}><Card hoverable onClick={() => navigate('/portal/signatures')}><Badge count={toSign.length} offset={[12, 0]}><EditOutlined /> Waiting for your signature</Badge></Card></Col>
        <Col xs={24} sm={8}><Card hoverable onClick={() => navigate('/portal/messages')}><Badge count={unread} offset={[12, 0]}><MessageOutlined /> Unread messages</Badge></Card></Col>
      </Row>
      <Typography.Title level={5}>Your {t.lc.engagements}</Typography.Title>
      {current.length === 0 ? (
        <Card><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={`No open ${t.lc.engagements} right now.`} /></Card>
      ) : (
        current.map((e) => (
          <Card key={e.id} style={{ marginBottom: 12 }} title={<span className="p-truncate">{e.title} <Typography.Text type="secondary">{e.year}</Typography.Text></span>} extra={e.dueDate && <Tag>Due {f.date(e.dueDate)}</Tag>}>
            <Steps
              size="small"
              responsive={false}
              current={CLIENT_STAGES.indexOf(e.clientStage)}
              status={e.clientStage === 'WAITING_ON_YOU' ? 'error' : 'process'}
              items={CLIENT_STAGES.map((s) => ({ title: <span className="p-stage-label">{CLIENT_STAGE_LABEL[s]}</span> }))}
              aria-label={`Progress: ${CLIENT_STAGE_LABEL[e.clientStage]}`}
            />
            <Typography.Paragraph style={{ marginTop: 8, marginBottom: 0 }}>Now: <strong>{CLIENT_STAGE_LABEL[e.clientStage]}</strong></Typography.Paragraph>
          </Card>
        ))
      )}
      {toSign.length > 0 && (
        <>
          <Typography.Title level={5} style={{ marginTop: 16 }}>To sign</Typography.Title>
          <List bordered dataSource={toSign} renderItem={(s) => <List.Item actions={[<Button key="s" type="primary" size="small" onClick={() => navigate(`/portal/signatures/${s.id}`)}>Review and sign</Button>]}>{s.title}</List.Item>} />
        </>
      )}
    </div>
  )
}
