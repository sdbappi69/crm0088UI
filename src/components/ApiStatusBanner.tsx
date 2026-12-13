import { useEffect, useState } from 'react'
import { Alert } from 'antd'
import { env } from '../config/env'
import { onNetworkStatus } from '../api/http'

/**
 * One dismissible banner when the backend cannot be reached, instead of a toast per failed request.
 * It hides itself when a later request gets through.
 */
export function ApiStatusBanner() {
  const [down, setDown] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  useEffect(
    () =>
      onNetworkStatus((reachable) => {
        setDown(!reachable)
        if (reachable) setDismissed(false)
      }),
    [],
  )

  if (env.useMocks || !down || dismissed) return null
  return (
    <Alert
      banner
      type="error"
      closable={{ onClose: () => setDismissed(true) }}
      title={`Cannot reach the API at ${env.apiBaseUrl}. Is the backend running?`}
      // Overlays the top of the page instead of pushing the layout down when it appears.
      style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 1100 }}
    />
  )
}
