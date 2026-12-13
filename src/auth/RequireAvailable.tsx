import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Button, Typography } from 'antd'
import { useAvailable, type AvailabilityKey } from '../config/availability'

/**
 * A page that is not available in this mode (src/config/availability.ts). Typing its URL shows this instead.
 * Plain markup on purpose: antd Result would pull its illustrations into the main bundle.
 */
export function RequireAvailable({ k, children }: { k: AvailabilityKey; children: ReactNode }) {
  const navigate = useNavigate()
  if (useAvailable(k)) return <>{children}</>
  return (
    <div style={{ textAlign: 'center', padding: '64px 16px' }} data-unavailable={k}>
      <Typography.Title level={4}>This isn't available yet.</Typography.Title>
      <Button onClick={() => navigate('/dashboard')}>Go to the dashboard</Button>
    </div>
  )
}
