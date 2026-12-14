import { Link } from 'react-router'
import { Button, Typography } from 'antd'
import { MailOutlined } from '@ant-design/icons'
import { env } from '../../config/env'
import { brand } from '../../config/brand'
import { StatusTag } from '../../components/ui/StatusTag'

/** /signup: a placeholder. Self-service firm signup is Phase 2 (docs/roadmap/phase2.md). */
export default function SignUp() {
  return (
    <div className="p-signin">
      <span className="app-eyebrow">New firm</span>
      <h1 className="app-h1">Create your firm account</h1>
      <p className="p-signup-tag">
        <StatusTag tone="info">Coming soon</StatusTag>
      </p>
      <Typography.Paragraph type="secondary">
        Self-service signup for {brand.name} is on its way. Until then we set up new firms with you, including your roles, terminology and first
        users.
      </Typography.Paragraph>
      {env.contactEmail ? (
        <Button type="primary" size="large" block className="p-auth-submit" icon={<MailOutlined />} href={`mailto:${env.contactEmail}?subject=${encodeURIComponent(`${brand.name} firm account`)}`}>
          Contact us
        </Button>
      ) : (
        <Typography.Paragraph type="secondary">Ask the person who introduced you to {brand.name} to set up your firm.</Typography.Paragraph>
      )}
      <div className="p-signin-links">
        <Link to="/signin">Back to sign in</Link>
      </div>
    </div>
  )
}
