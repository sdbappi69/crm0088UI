import { Outlet, Link } from 'react-router'
import { Typography } from 'antd'
import { FileTextOutlined, SafetyCertificateOutlined, TeamOutlined } from '@ant-design/icons'
import { Logo } from '../components/Logo'
import { ThemeSegmented } from '../components/ThemeSwitcher'
import { AiIcon } from '../components/Ai'
import { brand } from '../config/brand'

/** The sign-in side panel. Replace these lines with what your product does. */
const features = [
  { icon: <TeamOutlined />, title: 'Workspaces and roles', text: 'Owners, Admins, Managers and Viewers, each with clear permissions.' },
  { icon: <FileTextOutlined />, title: 'Ready-made modules', text: 'Notes shows the pattern: list, form, search, audit and tests.' },
  { icon: <AiIcon size={16} />, title: 'Optional AI assistant', text: 'Bring your own OpenAI key, or switch AI off completely.' },
  { icon: <SafetyCertificateOutlined />, title: 'Secure by default', text: 'Encrypted secrets, permission checks on every call and an audit trail.' },
]

export function AuthLayout() {
  return (
    <div className="p-auth">
      <aside className="p-auth-side">
        <Link to="/" style={{ color: 'inherit' }}>
          <Logo size={36} />
        </Link>
        <div>
          <Typography.Title level={2} style={{ color: '#fff', letterSpacing: '-0.02em', maxWidth: 460 }}>
            Welcome to {brand.name}.
          </Typography.Title>
          <p className="p-auth-quote" style={{ marginBottom: 28 }}>
            Sign in to your workspace.
          </p>
          {features.map((f) => (
            <div key={f.title} className="p-auth-feature">
              <div className="p-auth-feature-ic">{f.icon}</div>
              <div>
                <div style={{ fontWeight: 600 }}>{f.title}</div>
                <div style={{ opacity: 0.8, fontSize: 13 }}>{f.text}</div>
              </div>
            </div>
          ))}
        </div>
        <div style={{ opacity: 0.7, fontSize: 12 }}>© {new Date().getFullYear()} {brand.name}</div>
      </aside>
      <main className="p-auth-main">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Link to="/" className="p-show-mobile" style={{ color: 'inherit' }}>
            <Logo size={30} />
          </Link>
          <span />
          <ThemeSegmented />
        </div>
        <div className="p-auth-card">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
