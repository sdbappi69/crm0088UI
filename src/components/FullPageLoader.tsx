import { Spin } from 'antd'
import { LogoMark } from './Logo'

export function FullPageLoader() {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
        <LogoMark size={44} />
        <Spin />
      </div>
    </div>
  )
}
