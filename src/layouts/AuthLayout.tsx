import { Outlet, Link } from 'react-router'
import { AuditOutlined, LockOutlined, SafetyCertificateOutlined } from '@ant-design/icons'
import { AppLogo } from '../components/ui/AppLogo'
import { ThemeSegmented } from '../components/ThemeSwitcher'

const chips = [
  { icon: <LockOutlined />, text: 'Encrypted at rest' },
  { icon: <SafetyCertificateOutlined />, text: 'Role-based access' },
  { icon: <AuditOutlined />, text: 'Full audit trail' },
]

/** Sign-in pages: the gradient panel (a 160 px band under 1024 px) and the form on the canvas. */
export function AuthLayout() {
  return (
    <div className="p-auth">
      <aside className="p-auth-side app-on-dark">
        <Link to="/" className="app-logo-link">
          <AppLogo white />
          <span className="p-sr-only"> home</span>
        </Link>
        <div className="p-auth-hero">
          <span className="app-eyebrow">Secure client workspace</span>
          <p className="app-display">Your clients, documents and deadlines in one secure place.</p>
          <ul className="p-auth-chips" aria-label="Security">
            {chips.map((c) => (
              <li key={c.text} className="p-auth-chip app-glass">
                {c.icon}
                {c.text}
              </li>
            ))}
          </ul>
        </div>
        <span />
      </aside>
      <div className="p-auth-band app-on-dark">
        <Link to="/" className="app-logo-link">
          <AppLogo white size="sm" />
          <span className="p-sr-only"> home</span>
        </Link>
        <span className="app-eyebrow">Secure client workspace</span>
      </div>
      <main className="p-auth-main">
        <div className="p-auth-top">
          <ThemeSegmented />
        </div>
        <div className="p-auth-card">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
