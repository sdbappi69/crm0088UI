import { Outlet, Link } from 'react-router'
import { Typography } from 'antd'
import { FolderOpenOutlined, ProjectOutlined, SafetyCertificateOutlined, TeamOutlined } from '@ant-design/icons'
import { Logo } from '../components/Logo'
import { ThemeSegmented } from '../components/ThemeSwitcher'
import { brand } from '../config/brand'

/** The sign-in side panel. */
const features = [
  { icon: <TeamOutlined />, title: 'Clients and portal', text: 'One record per client, with a secure portal for documents, requests, messages and signatures.' },
  { icon: <FolderOpenOutlined />, title: 'Documents', text: 'Year folders, versions, previews and internal files clients never see.' },
  { icon: <ProjectOutlined />, title: 'Workflow', text: 'Engagements move through stages with checklists, reviews and a full history.' },
  { icon: <SafetyCertificateOutlined />, title: 'Secure by default', text: 'Roles you control, masked tax ids and an audit trail of every action.' },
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
            Your firm's client work in one place.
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
