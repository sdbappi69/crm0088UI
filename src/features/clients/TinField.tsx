import { App, Button, Space, Tooltip, Typography } from 'antd'
import { EyeInvisibleOutlined, EyeOutlined } from '@ant-design/icons'
import { useCallback } from 'react'
import { clientsApi } from './api'
import { maskEin, maskSsn } from './tin'
import { useTinReveal } from './useTinReveal'
import { useCan } from '../../auth/permissions'
import { useApiError } from '../../api/errors'
import type { Client } from '../../api/types'

/** R2.3: masked SSN or EIN with a 30 second reveal for people allowed to see it. Every reveal is audited. */
export function TinField({ client }: { client: Client }) {
  const canReveal = useCan('CLIENTS_REVEAL_TIN')
  const showError = useApiError()
  const { modal } = App.useApp()
  const load = useCallback(() => clientsApi.revealTin(client.id), [client.id])
  const r = useTinReveal(load)
  const business = client.type === 'BUSINESS'
  const last4 = business ? client.business?.einLast4 : client.individual?.ssnLast4
  const masked = business ? maskEin(last4) : maskSsn(last4)
  if (!last4) return <Typography.Text type="secondary">Not on file</Typography.Text>
  return (
    <Space wrap>
      <Typography.Text code data-testid="tin-value" aria-live="polite">{r.value ?? masked}</Typography.Text>
      {r.value ? (
        <>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>Hides in {r.secondsLeft}s</Typography.Text>
          <Button size="small" icon={<EyeInvisibleOutlined />} onClick={r.hide}>Hide</Button>
        </>
      ) : (
        canReveal && (
          <Tooltip title="Shows the full number for 30 seconds. The firm's audit log records who looked.">
            <Button
              size="small"
              icon={<EyeOutlined />}
              loading={r.busy}
              onClick={() =>
                modal.confirm({
                  title: `Reveal the full ${business ? 'EIN' : 'SSN'}?`,
                  content: 'It shows for 30 seconds. This is recorded in the audit log with your name.',
                  okText: 'Reveal',
                  onOk: () => r.reveal().catch((e) => showError(e)),
                })
              }
            >
              Reveal
            </Button>
          </Tooltip>
        )
      )}
    </Space>
  )
}
