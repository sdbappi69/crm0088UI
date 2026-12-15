import { lazy, Suspense, useMemo, useState } from 'react'
import { App, Button, Dropdown, Form, Input, Modal, Popconfirm, Select, Space, Switch, Table, Tag, Tooltip, Tree, TreeSelect, Typography } from 'antd'
import { CloudDownloadOutlined, DeleteOutlined, EyeOutlined, FileOutlined, FolderAddOutlined, FolderOutlined, LockOutlined, MoreOutlined, RestOutlined, UploadOutlined, WarningOutlined } from '@ant-design/icons'
import type { DataNode } from 'antd/es/tree'
import { useCan } from '../../auth/permissions'
import { Guard } from '../../auth/RequirePermission'
import { useApiError } from '../../api/errors'
import { saveBlob } from '../../api/http'
import { useFmt } from '../../utils/format'
import { useDocTypes, useRoles } from '../admin/api'
import { useTerms } from '../terms/useTerm'
import { documentsApi, useDocMutation, useDocuments, useFolders, useRecycleBin, useStorage } from './api'
import { buildTree, formatBytes, type FolderNode } from './folders'
import { UploadDialog } from './UploadDialog'
import { VersionsDrawer } from './VersionsDrawer'
import type { Doc, Folder, ScanStatus, Visibility } from '../../api/types'
import { StatusTag } from '../../components/ui/StatusTag'
import { EmptyState } from '../../components/ui/EmptyState'
import { SearchInput } from '../../components/ui/SearchInput'

const Viewer = lazy(() => import('./viewer/DocumentViewer'))

const SCAN: Record<ScanStatus, { label: string }> = { CLEAN: { label: 'Clean' }, PENDING: { label: 'Scanning' }, INFECTED: { label: 'Blocked' }, ERROR: { label: 'Scan failed' } }

function treeData(nodes: FolderNode[], yearLabel: string): DataNode[] {
  return nodes.map((n) => ({
    key: n.id,
    icon: n.internal ? <LockOutlined aria-label="Internal" /> : <FolderOutlined />,
    title: (
      <span>
        {n.kind === 'YEAR' && !n.parentId ? `${yearLabel} ${n.name}` : n.name}
        {n.visibility === 'INTERNAL' && <StatusTag tone="warning">Internal</StatusTag>}
        {n.allowedRoleIds.length > 0 && <Tag className="app-ms-1 app-xsmall">Restricted</Tag>}
      </span>
    ),
    children: treeData(n.children, yearLabel),
  }))
}

interface FolderOption { value: string; title: string; children: FolderOption[] }
function folderOptions(nodes: FolderNode[]): FolderOption[] {
  return nodes.map((n) => ({ value: n.id, title: n.path, children: folderOptions(n.children) }))
}

/** R3, R4: a client's folders and files. Used on the client profile and the Documents page. */
export default function DocumentsBrowser({ clientId }: { clientId: string }) {
  const folders = useFolders(clientId)
  const tree = useMemo(() => buildTree(folders.data ?? []), [folders.data])
  const t = useTerms()
  const f = useFmt()
  const [folderId, setFolderId] = useState<string | null>(null)
  const [bin, setBin] = useState(false)
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [viewing, setViewing] = useState<string | null>(null)
  const [versions, setVersions] = useState<Doc | null>(null)
  const [editing, setEditing] = useState<Doc | null>(null)
  const [folderDialog, setFolderDialog] = useState<'new' | 'edit' | 'copy' | null>(null)
  const current = folders.data?.find((x) => x.id === folderId) ?? null
  const docs = useDocuments({ clientId, folderId: folderId ?? undefined, q: q || undefined, size: 200, recursive: !folderId ? undefined : false }, !bin)
  const recycle = useRecycleBin(clientId, bin)
  const storage = useStorage(clientId)
  const types = useDocTypes()
  const canDownload = useCan('DOCS_DOWNLOAD')
  const canEdit = useCan('DOCS_EDIT')
  const canDelete = useCan('DOCS_DELETE')
  const canFolders = useCan('FOLDERS_MANAGE')
  const showError = useApiError()
  const { message } = App.useApp()
  const update = useDocMutation(({ id, ...b }: { id: string } & Parameters<typeof documentsApi.update>[1]) => documentsApi.update(id, b))
  const remove = useDocMutation((id: string) => documentsApi.remove(id))
  const restore = useDocMutation((id: string) => documentsApi.restore(id))
  const typeLabel = (k: string | null) => (k ? types.data?.find((x) => x.key === k)?.label ?? k : '')
  const rows = bin ? recycle.data ?? [] : docs.data?.items ?? []

  const download = async (d: Doc) => {
    try {
      const r = await documentsApi.content(d.id, { attachment: true })
      saveBlob(r.blob, d.name)
    } catch (e) {
      showError(e)
    }
  }

  return (
    <div className="p-docs">
      <div className="p-docs-side p-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <Typography.Text strong>Folders</Typography.Text>
          {canFolders && (
            <Dropdown
              trigger={['click']}
              menu={{
                items: [
                  { key: 'new', icon: <FolderAddOutlined />, label: current ? 'New subfolder' : 'New folder' },
                  ...(current ? [{ key: 'edit', label: 'Folder settings' }] : []),
                  { key: 'copy', label: `Copy a ${t.lc.year} structure` },
                ],
                onClick: ({ key }) => setFolderDialog(key as 'new' | 'edit' | 'copy'),
              }}
            >
              <Button size="small" icon={<MoreOutlined />} aria-label="Folder actions" />
            </Dropdown>
          )}
        </div>
        <Button type={!folderId && !bin ? 'primary' : 'text'} size="small" block style={{ textAlign: 'left', marginBottom: 4 }} onClick={() => { setFolderId(null); setBin(false); setSelected([]) }}>
          All files
        </Button>
        <Tree
          showIcon
          blockNode
          defaultExpandedKeys={tree.slice(0, 2).map((n) => n.id)}
          selectedKeys={folderId && !bin ? [folderId] : []}
          onSelect={(k) => { setFolderId(k.length ? String(k[0]) : null); setBin(false); setSelected([]) }}
          treeData={treeData(tree, t.year)}
          aria-label="Folders"
        />
        {canDelete && (
          <Button type={bin ? 'primary' : 'text'} size="small" block icon={<RestOutlined />} style={{ textAlign: 'left', marginTop: 8 }} onClick={() => { setBin(true); setSelected([]) }}>
            Recycle bin
          </Button>
        )}
        {storage.data && (
          <Typography.Paragraph type="secondary" className="app-small app-mt-3 app-mb-0" data-testid="storage-usage">
            {storage.data.documentCount} files, {formatBytes(storage.data.totalBytes)}
          </Typography.Paragraph>
        )}
      </div>
      <div className="p-docs-main p-card">
        <Space wrap style={{ marginBottom: 12, width: '100%', justifyContent: 'space-between' }}>
          <Space wrap>
            <SearchInput placeholder="Search names and tags" aria-label="Search documents" className="app-w-260" onSearch={(v) => setQ(v ?? '')} disabled={bin} />
            {selected.length > 0 && canDownload && !bin && (
              <Button
                icon={<CloudDownloadOutlined />}
                onClick={async () => {
                  try {
                    const r = await documentsApi.bulkDownload(selected)
                    saveBlob(r.blob, r.fileName)
                  } catch (e) {
                    showError(e)
                  }
                }}
              >
                Download {selected.length} as ZIP
              </Button>
            )}
          </Space>
          {!bin && (
            <Guard p="DOCS_UPLOAD" hide>
              <Tooltip title={current ? undefined : 'Pick a folder first'}>
                <Button type="primary" icon={<UploadOutlined />} disabled={!current} onClick={() => setUploading(true)}>Upload</Button>
              </Tooltip>
            </Guard>
          )}
        </Space>
        <Table<Doc>
          rowKey="id"
          size="middle"
          loading={bin ? recycle.isPending : docs.isPending}
          dataSource={rows}
          pagination={rows.length > 50 ? { pageSize: 50 } : false}
          scroll={{ x: 820 }}
          rowSelection={!bin && canDownload ? { selectedRowKeys: selected, onChange: (k) => setSelected(k as string[]) } : undefined}
          locale={{ emptyText: <EmptyState compact title={bin ? 'The recycle bin is empty.' : current ? 'No files in this folder.' : 'No files yet.'} /> }}
          columns={[
            {
              title: 'Name',
              render: (_, d) => {
                const scan = d.versions.find((v) => v.version === d.currentVersion)?.scanStatus ?? 'CLEAN'
                return (
                  <Space size={6}>
                    {d.visibility === 'INTERNAL' ? <Tooltip title="Internal: clients never see it"><LockOutlined className="p-internal-icon" /></Tooltip> : <FileOutlined />}
                    <Button type="link" style={{ padding: 0, height: 'auto', whiteSpace: 'normal', textAlign: 'left' }} onClick={() => setViewing(d.id)} disabled={bin}>{d.name}</Button>
                    {scan !== 'CLEAN' && <StatusTag kind="scan" status={scan} icon={<WarningOutlined />}>{SCAN[scan].label}</StatusTag>}
                    {d.releasedToClient && <StatusTag tone="success">Released</StatusTag>}
                    {d.duplicateOfId && <Tooltip title="Same content as another file of this client"><Tag>Copy</Tag></Tooltip>}
                  </Space>
                )
              },
            },
            { title: 'Type', dataIndex: 'docType', width: 130, render: (k: string | null) => typeLabel(k) },
            { title: 'Size', dataIndex: 'sizeBytes', width: 90, render: (n: number) => formatBytes(n) },
            ...(bin
              ? [{ title: 'Deleted', dataIndex: 'deletedAt', width: 170, render: (v: string) => f.dateTime(v) }]
              : [
                  { title: 'Uploaded', width: 190, render: (_: unknown, d: Doc) => { const v = d.versions.find((x) => x.version === d.currentVersion) ?? d.versions[0]; return <span>{f.date(v.uploadedAt)} <span className="p-muted">{v.uploadedByName}</span></span> } },
                  { title: 'Ver.', dataIndex: 'currentVersion', width: 60, render: (v: number) => <Button type="link" size="small" className="app-p-0" onClick={() => setVersions(rows.find((r) => r.currentVersion === v) ?? null)}>v{v}</Button> },
                ]),
            {
              title: '',
              key: 'a',
              width: 60,
              align: 'right' as const,
              render: (_: unknown, d: Doc) =>
                bin ? (
                  <Button size="small" onClick={() => restore.mutateAsync(d.id).then(() => message.success('Restored')).catch((e) => showError(e))}>Restore</Button>
                ) : (
                  <Dropdown
                    trigger={['click']}
                    menu={{
                      items: [
                        { key: 'view', icon: <EyeOutlined />, label: 'Open' },
                        ...(canDownload ? [{ key: 'download', icon: <CloudDownloadOutlined />, label: 'Download' }] : []),
                        { key: 'versions', label: 'Versions' },
                        ...(canEdit
                          ? [
                              { key: 'edit', label: 'Rename, move or tag' },
                              d.visibility === 'INTERNAL' ? { key: 'client', label: 'Make visible to client' } : { key: 'internal', label: 'Make internal' },
                              ...(d.visibility === 'CLIENT' ? [{ key: 'release', label: d.releasedToClient ? 'Withdraw from client' : 'Release to client' }] : []),
                            ]
                          : []),
                        ...(canDelete ? [{ type: 'divider' as const }, { key: 'delete', icon: <DeleteOutlined />, label: 'Delete', danger: true }] : []),
                      ],
                      onClick: ({ key }) => {
                        const run = (p: Promise<unknown>) => p.catch((e) => showError(e))
                        if (key === 'view') setViewing(d.id)
                        else if (key === 'download') void download(d)
                        else if (key === 'versions') setVersions(d)
                        else if (key === 'edit') setEditing(d)
                        else if (key === 'client' || key === 'internal') void run(update.mutateAsync({ id: d.id, visibility: key === 'client' ? 'CLIENT' : 'INTERNAL' }))
                        else if (key === 'release') void run(update.mutateAsync({ id: d.id, releasedToClient: !d.releasedToClient }))
                        else if (key === 'delete') void run(remove.mutateAsync(d.id).then(() => message.success('Moved to the recycle bin')))
                      },
                    }}
                  >
                    <Button type="text" size="small" icon={<MoreOutlined />} aria-label={`Actions for ${d.name}`} />
                  </Dropdown>
                ),
            },
          ]}
        />
      </div>
      <UploadDialog open={uploading} clientId={clientId} folder={current} existing={rows} onClose={() => setUploading(false)} />
      {versions && <VersionsDrawer doc={versions} onClose={() => setVersions(null)} />}
      {editing && <EditDocument doc={editing} tree={tree} onClose={() => setEditing(null)} />}
      {folderDialog && <FolderDialog mode={folderDialog} clientId={clientId} folder={current} tree={tree} folders={folders.data ?? []} onClose={() => setFolderDialog(null)} />}
      {viewing && (
        <Suspense fallback={null}>
          <Viewer id={viewing} onClose={() => setViewing(null)} />
        </Suspense>
      )}
    </div>
  )
}

function EditDocument({ doc, tree, onClose }: { doc: Doc; tree: FolderNode[]; onClose: () => void }) {
  const [form] = Form.useForm()
  const types = useDocTypes()
  const showError = useApiError()
  const update = useDocMutation((b: Parameters<typeof documentsApi.update>[1]) => documentsApi.update(doc.id, b))
  return (
    <Modal
      open
      title="Edit document"
      okText="Save"
      onCancel={onClose}
      okButtonProps={{ loading: update.isPending }}
      onOk={async () => {
        const v = await form.validateFields().catch(() => null)
        if (!v) return
        try {
          await update.mutateAsync(v)
          onClose()
        } catch (e) {
          showError(e, { form })
        }
      }}
    >
      <Form form={form} layout="vertical" initialValues={{ name: doc.name, folderId: doc.folderId, docType: doc.docType, tags: doc.tags }}>
        <Form.Item name="name" label="Name" rules={[{ required: true, whitespace: true }]}><Input /></Form.Item>
        <Form.Item name="folderId" label="Folder"><TreeSelect treeDefaultExpandAll treeData={folderOptions(tree)} /></Form.Item>
        <Form.Item name="docType" label="Type"><Select allowClear showSearch optionFilterProp="label" options={(types.data ?? []).map((x) => ({ value: x.key, label: x.label }))} /></Form.Item>
        <Form.Item name="tags" label="Tags"><Select mode="tags" tokenSeparators={[',']} /></Form.Item>
      </Form>
    </Modal>
  )
}

/** R4.3 to R4.5: create, rename, move, internal flag, role restriction, copy a year's structure. */
function FolderDialog({ mode, clientId, folder, tree, folders, onClose }: { mode: 'new' | 'edit' | 'copy'; clientId: string; folder: Folder | null; tree: FolderNode[]; folders: Folder[]; onClose: () => void }) {
  const [form] = Form.useForm()
  const roles = useRoles()
  const t = useTerms()
  const showError = useApiError()
  const { message } = App.useApp()
  const create = useDocMutation((b: { parentId: string | null; name: string; visibility: Visibility }) => documentsApi.createFolder(clientId, b))
  const update = useDocMutation((b: Parameters<typeof documentsApi.updateFolder>[1]) => documentsApi.updateFolder(folder!.id, b))
  const remove = useDocMutation(() => documentsApi.deleteFolder(folder!.id))
  const copy = useDocMutation((b: { fromYear: number; toYear: number }) => documentsApi.copyYear(clientId, b))
  const [thisYear] = useState(() => new Date().getFullYear())
  const years = folders.filter((x) => x.kind === 'YEAR' && !x.parentId).map((x) => x.year!).sort((a, b) => b - a)
  const title = mode === 'new' ? (folder ? `New folder in ${folder.path}` : 'New folder') : mode === 'edit' ? `Folder settings: ${folder?.path}` : `Copy a ${t.lc.year} structure`
  return (
    <Modal
      open
      title={title}
      okText={mode === 'copy' ? 'Copy structure' : 'Save'}
      onCancel={onClose}
      footer={(orig) => (
        <Space>
          {mode === 'edit' && folder && (
            <Popconfirm title="Delete this folder? It must be empty." okText="Delete" okButtonProps={{ danger: true }} onConfirm={() => remove.mutateAsync(undefined).then(onClose).catch((e) => showError(e, { title: 'Cannot delete this folder' }))}>
              <Button danger>Delete folder</Button>
            </Popconfirm>
          )}
          {orig}
        </Space>
      )}
      onOk={async () => {
        const v = await form.validateFields().catch(() => null)
        if (!v) return
        try {
          if (mode === 'new') await create.mutateAsync({ parentId: folder?.id ?? null, name: v.name, visibility: v.internal ? 'INTERNAL' : 'CLIENT' })
          else if (mode === 'edit') await update.mutateAsync({ name: v.name, parentId: v.parentId ?? null, visibility: v.internal ? 'INTERNAL' : 'CLIENT', allowedRoleIds: v.allowedRoleIds ?? [] })
          else {
            await copy.mutateAsync({ fromYear: v.fromYear, toYear: v.toYear })
            message.success(`The ${t.lc.year} ${v.toYear} folders are ready.`)
          }
          onClose()
        } catch (e) {
          showError(e, { form })
        }
      }}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={mode === 'edit' && folder ? { name: folder.name, parentId: folder.parentId, internal: folder.visibility === 'INTERNAL', allowedRoleIds: folder.allowedRoleIds } : { internal: folder ? undefined : false, fromYear: years[0], toYear: (years[0] ?? thisYear) + 1 }}
      >
        {mode === 'copy' ? (
          <Space>
            <Form.Item name="fromYear" label="From" rules={[{ required: true }]}><Select className="app-w-120" options={years.map((y) => ({ value: y, label: y }))} /></Form.Item>
            <Form.Item name="toYear" label="To" rules={[{ required: true }]}><Select className="app-w-120" options={[0, 1, 2].map((i) => (years[0] ?? thisYear) + i).concat(years).filter((y, i, a) => a.indexOf(y) === i).map((y) => ({ value: y, label: y }))} /></Form.Item>
          </Space>
        ) : (
          <>
            <Form.Item name="name" label="Name" rules={[{ required: true, whitespace: true }, { pattern: /^[^\\/]+$/, message: 'No / or \\' }]}><Input autoFocus maxLength={80} /></Form.Item>
            {mode === 'edit' && <Form.Item name="parentId" label="Inside"><TreeSelect allowClear placeholder="Top level" treeDefaultExpandAll treeData={folderOptions(tree.filter((n) => n.id !== folder?.id))} /></Form.Item>}
            <Form.Item name="internal" label="Internal only (clients never see it or anything inside)" valuePropName="checked"><Switch /></Form.Item>
            {mode === 'edit' && (
              <Form.Item name="allowedRoleIds" label="Only these roles can open it" extra="Leave empty for everyone who can see this client's documents.">
                <Select mode="multiple" allowClear options={(roles.data ?? []).filter((r) => r.key !== 'CLIENT').map((r) => ({ value: r.id, label: r.name }))} />
              </Form.Item>
            )}
          </>
        )}
      </Form>
    </Modal>
  )
}
