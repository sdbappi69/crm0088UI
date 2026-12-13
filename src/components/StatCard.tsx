import type { ReactNode } from 'react'
import { Card, Skeleton, Typography, theme } from 'antd'

interface Props {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: ReactNode
  tone?: 'primary' | 'success' | 'warning' | 'error' | 'ai'
  loading?: boolean
  onClick?: () => void
}

export function StatCard({ label, value, hint, icon, tone = 'primary', loading, onClick }: Props) {
  const { token } = theme.useToken()
  const color = { primary: token.colorPrimary, success: token.colorSuccess, warning: token.colorWarning, error: token.colorError, ai: '#8b5cf6' }[tone]
  return (
    <Card className={`p-stat ${onClick ? 'p-clickable' : ''}`} onClick={onClick} styles={{ body: { padding: 18 } }}>
      {loading ? (
        <Skeleton active paragraph={{ rows: 1 }} title={false} />
      ) : (
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              {label}
            </Typography.Text>
            <div className="p-stat-value">{value}</div>
            {hint && (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {hint}
              </Typography.Text>
            )}
          </div>
          {icon && (
            <div className="p-stat-icon" style={{ color, background: `color-mix(in srgb, ${color} 12%, transparent)` }}>
              {icon}
            </div>
          )}
        </div>
      )}
    </Card>
  )
}
