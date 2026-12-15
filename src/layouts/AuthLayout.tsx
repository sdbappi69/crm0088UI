import type { ReactNode } from 'react'
import { Outlet, Link } from 'react-router'
import { AuditOutlined, FolderOpenOutlined, LockOutlined } from '@ant-design/icons'
import { AppLogo } from '../components/ui/AppLogo'
import { Glass } from '../components/ui/Glass'
import { ThemeSegmented } from '../components/ThemeSwitcher'
import { env } from '../config/env'
import { DemoBanner } from '../components/DemoBanner'

const points = [
  { icon: <LockOutlined />, title: 'Private by design', text: 'Encrypted at rest, with role-based access for every person.' },
  { icon: <FolderOpenOutlined />, title: 'Everything in one place', text: 'Documents, requests, messages and e-signatures per client.' },
  { icon: <AuditOutlined />, title: 'Nothing goes unrecorded', text: 'A full audit trail of who saw and changed what.' },
]

/**
 * Sign-in, password reset and sign-up: the brand panel (55%, a short band under 900 px) on the signature gradient
 * with slowly drifting light, and the form in a glass-3 card floating over the color field. The panel carries only
 * the headline and the three value points: no figures, so nothing on a public page looks like real data.
 */
export function AuthLayout() {
  return (
    <AuthShell>
      <Outlet />
    </AuthShell>
  )
}

/** The page around the form card (also shown in the dev style guide). */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="p-auth">
      <aside className="p-auth-brand app-on-dark">
        <span className="p-auth-drift" aria-hidden />
        <Link to="/" className="app-logo-link p-auth-logo">
          <AppLogo white />
          <span className="p-sr-only"> home</span>
        </Link>
        <div className="p-auth-hero">
          <span className="app-eyebrow">Secure client workspace</span>
          <p className="app-display p-auth-headline">Every client, every document, one calm workspace.</p>
          <ul className="p-auth-points">
            {points.map((pt) => (
              <li key={pt.title}>
                <span className="p-auth-point-icon" aria-hidden>
                  {pt.icon}
                </span>
                <span>
                  <strong>{pt.title}</strong>
                  <span className="p-auth-point-text">{pt.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
      <div className="p-auth-band app-on-dark">
        <span className="p-auth-drift" aria-hidden />
        <Link to="/" className="app-logo-link">
          <AppLogo white size="sm" />
          <span className="p-sr-only"> home</span>
        </Link>
        <span className="app-eyebrow">Secure client workspace</span>
      </div>
      <main className="p-auth-main">
        <DemoBanner />
        <div className="p-auth-top">
          <ThemeSegmented />
        </div>
        <Glass level={3} className="p-auth-card">
          {children}
        </Glass>
        <footer className="p-auth-footer">
          <span>Version {env.version}</span>
          <span aria-hidden>·</span>
          <span title="Coming soon">Privacy</span>
          <span aria-hidden>·</span>
          <span title="Coming soon">Terms</span>
        </footer>
      </main>
    </div>
  )
}
