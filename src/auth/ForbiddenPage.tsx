import { useNavigate } from 'react-router'
import { Button, Result } from 'antd'
import { useAuth } from './AuthProvider'
import { homeFor } from './routePermissions'

/** The 403 page. Its own chunk, so antd Result and its illustrations stay out of the main bundle. */
export default function ForbiddenPage() {
  const navigate = useNavigate()
  const { me } = useAuth()
  return (
    <Result
      status="403"
      title="You don't have access to this page. Ask your firm administrator."
      extra={<Button onClick={() => navigate(homeFor(me?.kind, !!me?.supportSession))}>Go to the home page</Button>}
    />
  )
}
