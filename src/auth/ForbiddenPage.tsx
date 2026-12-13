import { useNavigate } from 'react-router'
import { Button, Result } from 'antd'

/** The 403 page. Its own chunk, so antd Result and its illustrations stay out of the main bundle. */
export default function ForbiddenPage() {
  const navigate = useNavigate()
  return (
    <Result
      status="403"
      title="You don't have access to this page. Ask an Owner or Admin."
      extra={<Button onClick={() => navigate('/dashboard')}>Go to the dashboard</Button>}
    />
  )
}
