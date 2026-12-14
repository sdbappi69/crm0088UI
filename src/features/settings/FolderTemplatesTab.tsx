import { useState } from 'react'
import { App, Button, Input, Modal, Popconfirm, Select, Space, Switch, Tree, Typography } from 'antd'
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, FolderOutlined, LockOutlined, PlusOutlined } from '@ant-design/icons'
import type { DataNode } from 'antd/es/tree'
import { folderTemplatesApi, useCrud, useFolderTemplates, useServiceTypes } from '../admin/api'
import { useApiError } from '../../api/errors'
import { useTerms } from '../terms/useTerm'
import type { FolderTemplate, FolderTemplateNode } from '../../api/types'
import { at, siblingsOf, treeOps, type Path } from './folderTree'
import { StatusTag } from '../../components/ui/StatusTag'
import { EmptyState } from '../../components/ui/EmptyState'

/** R4.1, R4.2: the folder structure every client (and every year) starts with. Internal folders are never shown to clients. */
export function FolderTemplatesTab() {
  const list = useFolderTemplates()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const current = list.data?.find((x) => x.id === (selectedId ?? list.data?.find((y) => y.isDefault)?.id ?? list.data?.[0]?.id))
  if (!list.data?.length && !list.isPending) return <EmptyState compact title="No folder templates." />
  if (!current) return null
  return <Editor key={JSON.stringify(current)} current={current} all={list.data ?? []} onSelect={setSelectedId} />
}

function Editor({ current, all, onSelect: setSelectedId }: { current: FolderTemplate; all: FolderTemplate[]; onSelect: (id: string | null) => void }) {
  const st = useServiceTypes()
  const crud = useCrud(folderTemplatesApi, 'folder-templates')
  const showError = useApiError()
  const { message } = App.useApp()
  const t = useTerms()
  const [draft, setDraft] = useState<FolderTemplate>(() => structuredClone(current))
  const [sel, setSel] = useState<Path | null>(null)
  const [newName, setNewName] = useState<string | null>(null)
  const tree = draft.tree
  const setTree = (next: FolderTemplateNode[]) => setDraft({ ...draft, tree: next })
  const dirty = JSON.stringify(draft) !== JSON.stringify(current)
  const selected = sel ? at(tree, sel) : null

  const toData = (nodes: FolderTemplateNode[], prefix: Path = []): DataNode[] =>
    nodes.map((n, i) => {
      const path = [...prefix, i]
      return {
        key: path.join('-'),
        icon: n.visibility === 'INTERNAL' ? <LockOutlined /> : <FolderOutlined />,
        title: (
          <span>
            {n.name === '{year}' ? <i>{t.year} folder (one per year)</i> : n.name}
            {n.visibility === 'INTERNAL' && <StatusTag tone="warning">Internal</StatusTag>}
          </span>
        ),
        children: toData(n.children, path),
      }
    })

  return (
    <div>
      <Space wrap style={{ marginBottom: 12 }}>
        <Select
          aria-label="Folder template"
          style={{ minWidth: 260 }}
          value={current.id}
          onChange={(id) => setSelectedId(id)}
          options={all.map((x) => ({ value: x.id, label: `${x.name}${x.isDefault ? ' (default)' : ''}` }))}
        />
        <Button
          icon={<PlusOutlined />}
          onClick={async () => {
            try {
              const created = (await crud.create.mutateAsync({ name: `Copy of ${draft.name}`, serviceTypeKey: null, isDefault: false, tree: draft.tree })) as FolderTemplate
              setSelectedId(created.id)
            } catch (e) {
              showError(e)
            }
          }}
        >
          Duplicate
        </Button>
        {!draft.isDefault && (
          <Popconfirm title="Delete this template?" okText="Delete" okButtonProps={{ danger: true }} onConfirm={() => crud.remove.mutateAsync(draft.id).then(() => setSelectedId(null)).catch((e) => showError(e))}>
            <Button danger icon={<DeleteOutlined />}>Delete</Button>
          </Popconfirm>
        )}
      </Space>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 1fr) minmax(260px, 1fr)', gap: 16 }} className="p-folder-editor">
        <div className="p-card" style={{ padding: 12 }}>
          <Space wrap style={{ marginBottom: 8 }}>
            <Input aria-label="Template name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} style={{ width: 220 }} />
            <Select
              aria-label="Service type"
              allowClear
              placeholder="Any service"
              style={{ width: 180 }}
              value={draft.serviceTypeKey ?? undefined}
              onChange={(v) => setDraft({ ...draft, serviceTypeKey: v ?? null })}
              options={(st.data ?? []).map((s) => ({ value: s.key, label: s.name }))}
            />
          </Space>
          <Tree
            showIcon
            defaultExpandAll
            blockNode
            key={draft.id + JSON.stringify(tree).length}
            selectedKeys={sel ? [sel.join('-')] : []}
            onSelect={(k) => setSel(k.length ? String(k[0]).split('-').map(Number) : null)}
            treeData={toData(tree)}
          />
          <Space style={{ marginTop: 8 }}>
            <Button size="small" icon={<PlusOutlined />} onClick={() => setNewName('')}>
              {sel ? 'Add subfolder' : 'Add top folder'}
            </Button>
          </Space>
        </div>
        <div className="p-card" style={{ padding: 12 }}>
          {selected && sel ? (
            <Space direction="vertical" style={{ width: '100%' }}>
              <Typography.Text strong>Folder</Typography.Text>
              <Input aria-label="Folder name" value={selected.name} onChange={(e) => setTree(treeOps.set(tree, sel, { name: e.target.value }))} disabled={selected.name === '{year}'} />
              <Space>
                <Switch
                  aria-label="Internal only"
                  checked={selected.visibility === 'INTERNAL'}
                  onChange={(v) => setTree(treeOps.set(tree, sel, { visibility: v ? 'INTERNAL' : 'CLIENT' }))}
                />
                <span>Internal only (clients never see it or anything inside)</span>
              </Space>
              <Space wrap>
                <Button icon={<ArrowUpOutlined />} onClick={() => { setTree(treeOps.move(tree, sel, -1)); setSel([...sel.slice(0, -1), Math.max(0, sel[sel.length - 1] - 1)]) }}>Up</Button>
                <Button icon={<ArrowDownOutlined />} onClick={() => { const n = siblingsOf(tree, sel).length; setTree(treeOps.move(tree, sel, 1)); setSel([...sel.slice(0, -1), Math.min(n - 1, sel[sel.length - 1] + 1)]) }}>Down</Button>
                <Button danger icon={<DeleteOutlined />} onClick={() => { setTree(treeOps.remove(tree, sel)); setSel(null) }}>Remove</Button>
              </Space>
            </Space>
          ) : (
            <Typography.Text type="secondary">Select a folder to rename it, mark it internal, move or remove it. The {t.lc.year} folder is copied for each new year.</Typography.Text>
          )}
        </div>
      </div>
      <Space style={{ marginTop: 12 }}>
        <Button
          type="primary"
          disabled={!dirty}
          loading={crud.update.isPending}
          onClick={async () => {
            try {
              const { id, ...body } = draft
              await crud.update.mutateAsync({ id, body })
              message.success('Folder template saved. New clients and new years use it.')
            } catch (e) {
              showError(e)
            }
          }}
        >
          Save template
        </Button>
        <Button disabled={!dirty} onClick={() => setDraft(structuredClone(current))}>Discard</Button>
      </Space>
      <Modal
        open={newName !== null}
        title={sel ? 'New subfolder' : 'New folder'}
        okText="Add"
        onCancel={() => setNewName(null)}
        okButtonProps={{ disabled: !newName?.trim() }}
        onOk={() => {
          setTree(treeOps.add(tree, sel, newName!.trim()))
          setNewName(null)
        }}
      >
        <Input autoFocus aria-label="Folder name" value={newName ?? ''} onChange={(e) => setNewName(e.target.value)} maxLength={80} />
      </Modal>
    </div>
  )
}
