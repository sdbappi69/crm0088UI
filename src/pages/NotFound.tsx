import { useNavigate } from 'react-router'
import { Button, Result } from 'antd'

export default function NotFound() {
  const navigate = useNavigate()
  return <Result status="404" title="Page not found" subTitle="The page you are looking for does not exist." extra={<Button type="primary" onClick={() => navigate('/dashboard')}>Back to dashboard</Button>} />
}
