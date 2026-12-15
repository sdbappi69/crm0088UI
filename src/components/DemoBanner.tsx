import { ExperimentOutlined } from '@ant-design/icons'
import { env } from '../config/env'

export const DEMO_BANNER_TEXT = 'Demo environment. All data is fictional. Do not upload real client information.'

/**
 * VITE_DEMO_BANNER=true (the Azure demo): a slim, non-dismissible notice at the top of every shell and the sign-in
 * page. role="status" so screen readers announce it once without interrupting; colors from the theme tokens.
 */
export function DemoBanner({ show = env.demoBanner }: { show?: boolean }) {
  if (!show) return null
  return (
    <div className="p-demo-banner" role="status">
      <ExperimentOutlined aria-hidden className="p-demo-banner-icon" />
      <span>{DEMO_BANNER_TEXT}</span>
    </div>
  )
}
