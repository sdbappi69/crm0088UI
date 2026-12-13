import { Alert, Button } from 'antd'
import { useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthProvider'
import { platformApi } from '../features/admin/api'
import { useFmt } from '../utils/format'

/** R14.9: a platform administrator inside a firm sees who they are acting for, until when, and how to leave. */
export function SupportBanner() {
  const { me, refreshMe } = useAuth()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const f = useFmt()
  const s = me?.supportSession
  if (!s) return null
  return (
    <Alert
      banner
      type="warning"
      title={`Support session in ${s.firmName} until ${f.dateTime(s.expiresAt)}. Every action is recorded in the firm's audit log.`}
      action={
        <Button
          size="small"
          onClick={async () => {
            await platformApi.exit().catch(() => undefined)
            qc.clear()
            await refreshMe()
            navigate('/platform')
          }}
        >
          Leave firm
        </Button>
      }
    />
  )
}
