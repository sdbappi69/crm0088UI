import { Spin } from 'antd'
import { AppLogo } from './ui/AppLogo'

export function FullPageLoader() {
  return (
    <div className="app-loader">
      <AppLogo showName={false} />
      <Spin />
    </div>
  )
}
