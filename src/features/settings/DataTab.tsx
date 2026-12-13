import { useState } from 'react'
import { Alert, App, Button, Empty, Input, Modal, Table, Tag, Typography } from 'antd'
import { CloudDownloadOutlined, DeleteOutlined, ExportOutlined } from '@ant-design/icons'
import { saveBlob } from '../../api/http'
import { useApiError } from '../../api/errors'
import { useMut } from '../../api/useMut'
import { useAuth } from '../../auth/AuthProvider'
import { useCan } from '../../auth/permissions'
import { useFmt } from '../../utils/format'
import { useTerms } from '../terms/useTerm'
import { dataApi, dataKeys, useExports, useRetentionDue } from './dataApi'
import type { ExportJob, RetentionDue } from '../../api/types'

const STATUS: Record<ExportJob['status'], { label: string; color: string }> = {
  QUEUED: { label: 'Queued', color: 'default' },
  RUNNING: { label: 'Preparing', color: 'processing' },
  READY: { label: 'Ready', color: 'green' },
  EXPIRED: { label: 'Expired', color: 'default' },
  FAILED: { label: 'Failed', color: 'red' },
}
const size = (n: number) => (n > 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

/** Data export (R14.11) and retention disposal (R14.8). */
export default function DataTab() {
  const canExport = useCan('DATA_EXPORT')
  return (
    <div style={{ display: 'grid', gap: 24 }}>
      {canExport ? <Exports /> : <Alert type="info" showIcon title="Only the firm owner can export all firm data." />}
      <Retention />
    </div>
  )
}

function Exports() {
  const list = useExports(true)
  const f = useFmt()
  const showError = useApiError()
  const { message } = App.useApp()
  const start = useMut(dataApi.startExport, dataKeys.exports)
  const [busy, setBusy] = useState<string | null>(null)
  const running = list.data?.items.some((j) => j.status === 'QUEUED' || j.status === 'RUNNING')
  const get = async (j: ExportJob) => {
    setBusy(j.id)
    try {
      const { blob, fileName } = await dataApi.download(j.id)
      saveBlob(blob, fileName)
    } catch (e) {
      showError(e)
    } finally {
      setBusy(null)
    }
  }
  return (
    <section aria-labelledby="data-export">
      <Typography.Title level={5} id="data-export" style={{ marginTop: 0 }}>Export all firm data</Typography.Title>
      <Typography.Paragraph type="secondary">
        A ZIP with every record as JSON and the current version of every document. SSN and EIN are not included. The download stays available for 24 hours.
      </Typography.Paragraph>
      <Button type="primary" icon={<ExportOutlined />} loading={start.isPending} disabled={running} onClick={() => start.mutateAsync(undefined).then(() => message.success('Export started')).catch(showError)} style={{ marginBottom: 12 }}>
        {running ? 'Export in progress' : 'Start export'}
      </Button>
      <Table<ExportJob>
        rowKey="id"
        size="small"
        loading={list.isPending}
        dataSource={list.data?.items ?? []}
        pagination={false}
        scroll={{ x: 720 }}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No exports yet" /> }}
        columns={[
          { title: 'Started', render: (_, j) => f.dateTime(j.createdAt), width: 180 },
          { title: 'By', dataIndex: 'requestedByName', width: 160 },
          { title: 'Status', width: 110, render: (_, j) => <Tag color={STATUS[j.status].color}>{STATUS[j.status].label}</Tag> },
          { title: 'Contents', render: (_, j) => (j.status === 'READY' ? `${j.recordCount} records, ${j.fileCount} files, ${size(j.sizeBytes)}` : j.error ?? '') },
          { title: 'Available until', width: 180, render: (_, j) => (j.status === 'READY' && j.expiresAt ? f.dateTime(j.expiresAt) : '') },
          { title: '', width: 130, render: (_, j) => j.status === 'READY' && <Button size="small" icon={<CloudDownloadOutlined />} loading={busy === j.id} onClick={() => get(j)}>Download</Button> },
        ]}
      />
    </section>
  )
}

function Retention() {
  const { me } = useAuth()
  const t = useTerms()
  const f = useFmt()
  const due = useRetentionDue()
  const showError = useApiError()
  const { message } = App.useApp()
  const [selected, setSelected] = useState<string[]>([])
  const [confirming, setConfirming] = useState(false)
  const [typed, setTyped] = useState('')
  const dispose = useMut((ids: string[]) => dataApi.dispose(ids), dataKeys.retention, ['documents'], ['clients'])
  const firmName = me?.firm?.name ?? ''
  const run = () =>
    dispose
      .mutateAsync(selected)
      .then((r) => {
        message.success(`${r.disposedDocuments} documents disposed`)
        setSelected([])
        setConfirming(false)
      })
      .catch(showError)
  return (
    <section aria-labelledby="data-retention">
      <Typography.Title level={5} id="data-retention" style={{ marginTop: 0 }}>Due for disposal</Typography.Title>
      <Typography.Paragraph type="secondary">
        {t.clients} whose records are past the firm's retention period. Disposing removes their documents for good; the {t.lc.client} record and the audit trail stay.
      </Typography.Paragraph>
      <Table<RetentionDue>
        rowKey="clientId"
        size="small"
        loading={due.isPending}
        dataSource={due.data ?? []}
        pagination={false}
        scroll={{ x: 640 }}
        rowSelection={{ selectedRowKeys: selected, onChange: (k) => setSelected(k as string[]), getCheckboxProps: (r) => ({ 'aria-label': `Select ${r.displayName}` }) }}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nothing is due for disposal" /> }}
        columns={[
          { title: t.client, render: (_, r) => `${r.clientNumber} ${r.displayName}` },
          { title: 'Due since', width: 130, render: (_, r) => f.date(r.dueSince) },
          { title: 'Documents', dataIndex: 'documentCount', width: 110, align: 'right' },
          { title: 'Why', dataIndex: 'reason' },
        ]}
      />
      <Button danger icon={<DeleteOutlined />} disabled={!selected.length} style={{ marginTop: 12 }} onClick={() => { setTyped(''); setConfirming(true) }}>
        Dispose {selected.length || ''} selected
      </Button>
      <Modal
        open={confirming}
        title="Dispose records for good?"
        okText="Dispose"
        okButtonProps={{ danger: true, disabled: typed.trim() !== firmName }}
        confirmLoading={dispose.isPending}
        onOk={run}
        onCancel={() => setConfirming(false)}
        destroyOnHidden
      >
        <div style={{ display: 'grid', gap: 8 }}>
          <Alert type="warning" showIcon title={`This deletes every document of ${selected.length} ${selected.length === 1 ? t.lc.client : t.lc.clients}. It cannot be undone.`} />
          <label htmlFor="dispose-confirm">Type the firm name, <strong>{firmName}</strong>, to confirm.</label>
          <Input id="dispose-confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoFocus />
        </div>
      </Modal>
    </section>
  )
}
