import { useState } from 'react'
import { App, Button, DatePicker, Form, Input, Modal, Popconfirm, Select, Space, Switch, Table, Tag, Typography } from 'antd'
import { DeleteOutlined, PlusOutlined, WarningFilled } from '@ant-design/icons'
import dayjs, { type Dayjs } from 'dayjs'
import { ClientPicker } from '../clients/ClientPicker'
import { useDocuments } from '../documents/api'
import { adminKeys, docTypesApi, supportGrantsApi, useAudit, useDocTypes, useInvalidating, useLogins, useSupportGrants, useUsers } from '../admin/api'
import { useApiError } from '../../api/errors'
import { useFmt } from '../../utils/format'
import { actionLabel, AUDIT_ACTIONS } from '../audit/labels'
import type { AuditEvent, AuditQuery, DocTypeDef, LoginRecord, SupportGrant } from '../../api/types'
import { StatusTag } from '../../components/ui/StatusTag'

/** R4.6: document types used to categorize files. */
export function DocTypesTab() {
  const q = useDocTypes()
  return q.data ? <DocTypesEditor key={JSON.stringify(q.data)} saved={q.data} /> : <Table loading dataSource={[]} />
}

function DocTypesEditor({ saved }: { saved: DocTypeDef[] }) {
  const [rows, setRows] = useState<DocTypeDef[]>(saved)
  const save = useInvalidating(docTypesApi.save, [adminKeys.coll('doc-types')])
  const showError = useApiError()
  const { message } = App.useApp()
  const dirty = JSON.stringify(rows) !== JSON.stringify(saved)
  return (
    <div style={{ maxWidth: 680 }}>
      <Typography.Paragraph type="secondary">Types people pick when they upload or categorize a document. Removing a type keeps it on documents that already use it.</Typography.Paragraph>
      <Table<DocTypeDef & { i: number }>
        rowKey="i"
        size="small"
        pagination={false}
        dataSource={rows.map((r, i) => ({ ...r, i }))}
        columns={[
          { title: 'Label', render: (_, r) => <Input aria-label="Label" value={r.label} onChange={(e) => setRows(rows.map((x, j) => (j === r.i ? { ...x, label: e.target.value } : x)))} /> },
          { title: 'Key', width: 200, render: (_, r) => <Input aria-label="Key" value={r.key} onChange={(e) => setRows(rows.map((x, j) => (j === r.i ? { ...x, key: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_') } : x)))} /> },
          { title: '', width: 50, render: (_, r) => <Button type="text" danger icon={<DeleteOutlined />} aria-label={`Remove ${r.label}`} onClick={() => setRows(rows.filter((_, j) => j !== r.i))} /> },
        ]}
      />
      <Space style={{ marginTop: 12 }}>
        <Button icon={<PlusOutlined />} onClick={() => setRows([...rows, { key: '', label: '' }])}>Add type</Button>
        <Button
          type="primary"
          disabled={!dirty}
          loading={save.isPending}
          onClick={() => save.mutateAsync(rows).then(() => message.success('Document types saved')).catch((e) => showError(e))}
        >
          Save
        </Button>
      </Space>
    </div>
  )
}

/** R14.9: the firm decides when platform support may enter, for how long and why. */
export function SupportTab() {
  const q = useSupportGrants()
  const f = useFmt()
  const showError = useApiError()
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<{ hours: number; reason: string }>()
  const create = useInvalidating(supportGrantsApi.create, [adminKeys.coll('support-grants')])
  const revoke = useInvalidating(supportGrantsApi.revoke, [adminKeys.coll('support-grants')])
  const active = (q.data ?? []).filter((g) => dayjs(g.expiresAt).isAfter(dayjs()))
  return (
    <div style={{ maxWidth: 820 }}>
      <Typography.Paragraph type="secondary">
        Platform support cannot see your firm unless you grant access here. A grant lasts at most 72 hours, gives read-only access and every request made with it is in your audit log.
      </Typography.Paragraph>
      <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)} style={{ marginBottom: 12 }}>Grant support access</Button>
      <Table<SupportGrant>
        rowKey="id"
        loading={q.isPending}
        dataSource={q.data ?? []}
        pagination={false}
        locale={{ emptyText: 'No support access has been granted.' }}
        columns={[
          { title: 'Granted by', render: (_, g) => g.grantedByName ?? g.grantedBy },
          { title: 'Reason', dataIndex: 'reason' },
          { title: 'Until', dataIndex: 'expiresAt', render: (v: string) => (dayjs(v).isAfter(dayjs()) ? f.dateTime(v) : <Tag>Expired</Tag>) },
          {
            title: '',
            align: 'right',
            render: (_, g) =>
              active.includes(g) && (
                <Popconfirm title="End support access now?" okText="End access" okButtonProps={{ danger: true }} onConfirm={() => revoke.mutateAsync(g.id).catch((e) => showError(e))}>
                  <Button danger size="small">End now</Button>
                </Popconfirm>
              ),
          },
        ]}
      />
      <Modal
        open={open}
        title="Grant support access"
        okText="Grant access"
        destroyOnHidden
        onCancel={() => setOpen(false)}
        okButtonProps={{ loading: create.isPending }}
        onOk={async () => {
          const v = await form.validateFields().catch(() => null)
          if (!v) return
          try {
            await create.mutateAsync({ expiresAt: dayjs().add(v.hours, 'hour').toISOString(), reason: v.reason })
            setOpen(false)
          } catch (e) {
            showError(e, { form })
          }
        }}
      >
        <Form form={form} layout="vertical" requiredMark={false} initialValues={{ hours: 24 }}>
          <Form.Item name="hours" label="For">
            <Select options={[4, 24, 48, 72].map((h) => ({ value: h, label: `${h} hours` }))} />
          </Form.Item>
          <Form.Item name="reason" label="Reason" rules={[{ required: true, whitespace: true }]}>
            <Input.TextArea rows={3} maxLength={300} placeholder="For example: ticket 1234, documents do not open" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

/** R14.4, R14.5: sign-in history with unusual sign-ins flagged. */
export function SecurityTab() {
  const [flagged, setFlagged] = useState(false)
  const [page, setPage] = useState({ page: 0, size: 20 })
  const q = useLogins({ flagged: flagged || undefined, ...page })
  const f = useFmt()
  return (
    <div>
      <Space style={{ marginBottom: 12 }}>
        <Switch checked={flagged} onChange={(v) => { setFlagged(v); setPage({ ...page, page: 0 }) }} aria-label="Only unusual sign-ins" />
        <span>Only unusual sign-ins</span>
      </Space>
      <Table<LoginRecord>
        rowKey={(r) => r.id ?? `${r.at}-${r.email}`}
        loading={q.isPending}
        dataSource={q.data?.items ?? []}
        scroll={{ x: 820 }}
        pagination={{ current: page.page + 1, pageSize: page.size, total: q.data?.total ?? 0, onChange: (p, s) => setPage({ page: p - 1, size: s }) }}
        columns={[
          { title: 'When', dataIndex: 'at', width: 180, render: (v: string) => f.dateTime(v) },
          { title: 'Email', dataIndex: 'email' },
          { title: 'Result', render: (_, r) => (r.success ? <StatusTag tone="success">Signed in</StatusTag> : <StatusTag tone="danger">Failed</StatusTag>) },
          { title: 'IP address', dataIndex: 'ip' },
          { title: 'Device', dataIndex: 'userAgent', ellipsis: true },
          { title: 'Note', render: (_, r) => (r.flagged ? <span className="p-flag-text"><WarningFilled aria-hidden /> {r.reason ?? 'Unusual sign-in'}</span> : r.reason) },
        ]}
      />
    </div>
  )
}

/** R14.3: who did what and when. Filter by person, action and dates. */
export function AuditTab({ initial }: { initial?: AuditQuery }) {
  const [query, setQuery] = useState<AuditQuery>({ page: 0, size: 25, ...initial })
  const q = useAudit(query)
  const users = useUsers({ size: 100 })
  const docs = useDocuments({ clientId: query.clientId, size: 200, recursive: true }, !!query.clientId)
  const f = useFmt()
  const set = (patch: Partial<AuditQuery>) => setQuery((p) => ({ ...p, ...patch, page: 0 }))
  return (
    <div>
      <Space wrap style={{ marginBottom: 12 }}>
        <Select allowClear showSearch={{ optionFilterProp: 'label' }} placeholder="Anyone" aria-label="Person" style={{ width: 200 }} value={query.actorId} onChange={(v) => set({ actorId: v })} options={(users.data?.items ?? []).map((u) => ({ value: u.id, label: u.name }))} />
        <Select
          allowClear
          showSearch={{ optionFilterProp: 'label' }}
          placeholder="Any action"
          aria-label="Action"
          style={{ width: 240 }}
          value={query.action}
          onChange={(v) => set({ action: v })}
          options={[...Object.keys(AUDIT_ACTIONS).map((a) => ({ value: a, label: AUDIT_ACTIONS[a] })), { value: 'CLIENT_*', label: 'Any client change' }, { value: 'DOCUMENT_*', label: 'Any document action' }]}
        />
        <DatePicker.RangePicker
          aria-label="Dates"
          value={query.from && query.to ? [dayjs(query.from), dayjs(query.to)] : null}
          onChange={(r) => set({ from: (r?.[0] as Dayjs | null)?.format('YYYY-MM-DD'), to: (r?.[1] as Dayjs | null)?.format('YYYY-MM-DD') })}
        />
        <ClientPicker value={query.clientId} onChange={(v) => set({ clientId: v, documentId: undefined })} style={{ width: 230 }} placeholder="Any client" />
        <Select
          allowClear
          showSearch={{ optionFilterProp: 'label' }}
          placeholder={query.clientId ? 'Any document' : 'Pick a client first'}
          aria-label="Document"
          disabled={!query.clientId}
          style={{ width: 240 }}
          value={query.documentId}
          onChange={(v) => set({ documentId: v })}
          options={(docs.data?.items ?? []).map((d) => ({ value: d.id, label: d.name }))}
        />
      </Space>
      <Table<AuditEvent>
        rowKey="id"
        loading={q.isPending}
        dataSource={q.data?.items ?? []}
        scroll={{ x: 860 }}
        pagination={{ current: (query.page ?? 0) + 1, pageSize: query.size, total: q.data?.total ?? 0, showSizeChanger: true, onChange: (p, s) => setQuery({ ...query, page: p - 1, size: s }) }}
        locale={{ emptyText: 'No matching events.' }}
        columns={[
          { title: 'When', dataIndex: 'at', width: 180, render: (v: string) => f.dateTime(v) },
          { title: 'Who', dataIndex: 'actorName', width: 170 },
          { title: 'Action', dataIndex: 'action', width: 220, render: (a: string) => <Tag>{actionLabel(a)}</Tag> },
          { title: 'Record', dataIndex: 'entity' },
          { title: 'Detail', dataIndex: 'detail' },
          { title: 'IP', dataIndex: 'ip', width: 130 },
        ]}
      />
    </div>
  )
}
