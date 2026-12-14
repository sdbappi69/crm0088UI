import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Alert, App, Button, Descriptions, Input, List, Modal, Popconfirm, Result, Space, Spin, Tabs, Tag, Tooltip, Typography } from 'antd'
import { CloudDownloadOutlined, CompressOutlined, ExpandOutlined, LockOutlined, PrinterOutlined } from '@ant-design/icons'
import { useAuth } from '../../../auth/AuthProvider'
import { useCan } from '../../../auth/permissions'
import { useApiError } from '../../../api/errors'
import { saveBlob } from '../../../api/http'
import { useFmt } from '../../../utils/format'
import { actionLabel } from '../../audit/labels'
import { useDocTypes } from '../../admin/api'
import { docKeys, documentsApi, useDocComments, useDocHistory, useDocMutation, useDocument } from '../api'
import { formatBytes } from '../folders'
import { previewKind, type PreviewKind } from './kind'
import { PdfDocView } from './PdfDocView'
import { ImageView } from './ImageView'
import { CsvView, DocxView, TextView, XlsxView } from './OfficeViews'
import type { Doc } from '../../../api/types'
import { StatusTag } from '../../../components/ui/StatusTag'
import { EmptyState } from '../../../components/ui/EmptyState'

const SCAN_TEXT: Record<string, string> = {
  PENDING: 'This file is still being checked for viruses. The preview opens when the check is done.',
  INFECTED: 'This file failed the virus check and is blocked. It cannot be opened or downloaded.',
  ERROR: 'The virus check could not finish for this file, so it cannot be opened yet. Try again later or upload it again.',
}
const PRINTABLE: PreviewKind[] = ['pdf', 'image', 'text']

/** R5: preview any document in the browser. Staff see a side panel with details, versions, history and comments. */
export default function DocumentViewer({ id, onClose, portal = false }: { id: string; onClose: () => void; portal?: boolean }) {
  const doc = useDocument(id)
  const d = doc.data
  const version = d?.versions.find((v) => v.version === d.currentVersion)
  const scan = version?.scanStatus ?? 'CLEAN'
  const kind = d ? previewKind(d.name, d.contentType) : 'none'
  const previewable = !!d && scan === 'CLEAN' && kind !== 'legacy' && kind !== 'none'
  const content = useQuery({
    queryKey: [...docKeys.sub(id, 'content'), d?.currentVersion],
    queryFn: () => documentsApi.content(id),
    enabled: previewable,
    staleTime: Infinity,
    retry: false,
  })
  const canDownload = useCan('DOCS_DOWNLOAD') || portal
  const canPrint = useCan('DOCS_PRINT') || portal
  const showError = useApiError()
  const stage = useRef<HTMLDivElement>(null)
  const [full, setFull] = useState(false)
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])

  const download = async () => {
    if (!d) return
    try {
      const r = await documentsApi.content(d.id, { attachment: true })
      saveBlob(r.blob, d.name)
    } catch (e) {
      showError(e)
    }
  }

  const print = async () => {
    if (!d || !content.data) return
    try {
      await documentsApi.printAudit(d.id) // R5.8: record the print before the dialog opens
      const url = URL.createObjectURL(content.data.blob)
      const frame = document.createElement('iframe')
      frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
      frame.src = url
      frame.onload = () => {
        frame.contentWindow?.focus()
        frame.contentWindow?.print()
        setTimeout(() => { frame.remove(); URL.revokeObjectURL(url) }, 60_000)
      }
      document.body.appendChild(frame)
    } catch (e) {
      showError(e)
    }
  }

  const toggleFull = async () => {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined)
    else await stage.current?.requestFullscreen?.().catch(() => undefined)
  }

  return (
    <Modal
      open
      onCancel={onClose}
      footer={null}
      width="min(1440px, 96vw)"
      centered
      destroyOnHidden
      className="p-viewer-modal"
      title={
        <Space wrap size={8} style={{ paddingRight: 32 }}>
          <span className="p-truncate" style={{ maxWidth: 420 }}>{d?.name ?? 'Document'}</span>
          {d?.visibility === 'INTERNAL' && <Tag icon={<LockOutlined />} color="orange">Internal</Tag>}
          {d && <Tag>v{d.currentVersion}</Tag>}
          {d && scan === 'CLEAN' && canDownload && <Button size="small" icon={<CloudDownloadOutlined />} onClick={download}>Download</Button>}
          {d && previewable && canPrint && PRINTABLE.includes(kind) && <Button size="small" icon={<PrinterOutlined />} onClick={print} disabled={!content.data}>Print</Button>}
          {previewable && (
            <Tooltip title={full ? 'Exit full screen' : 'Full screen'}>
              <Button size="small" icon={full ? <CompressOutlined /> : <ExpandOutlined />} aria-label={full ? 'Exit full screen' : 'Full screen'} onClick={toggleFull} />
            </Tooltip>
          )}
        </Space>
      }
    >
      {doc.isError ? (
        <Result status="404" title="This document is not available" subTitle="It may have been deleted, or you may not have access to it." />
      ) : !d ? (
        <Spin style={{ display: 'block', margin: 48 }} />
      ) : (
        <div className={`p-viewer${portal ? ' p-viewer-portal' : ''}`}>
          <div ref={stage} className="p-viewer-stage">
            {scan !== 'CLEAN' ? (
              <Alert type={scan === 'PENDING' ? 'info' : 'error'} showIcon title={scan === 'PENDING' ? 'Virus check in progress' : 'File blocked'} description={SCAN_TEXT[scan]} data-testid="scan-status" />
            ) : !previewable ? (
              <Result
                status="info"
                title="Preview not available"
                subTitle={kind === 'legacy' ? 'Older Word and Excel files (.doc, .xls) cannot be shown in the browser. Download the file to open it.' : 'This file type cannot be shown in the browser. Download the file to open it.'}
                extra={canDownload ? <Button type="primary" icon={<CloudDownloadOutlined />} onClick={download}>Download</Button> : undefined}
              />
            ) : content.isError ? (
              <Result status="warning" title="The file could not be loaded" subTitle={content.error instanceof Error ? content.error.message : undefined} />
            ) : !content.data ? (
              <Spin style={{ display: 'block', margin: 48 }} />
            ) : (
              <Preview kind={kind} blob={content.data.blob} name={d.name} />
            )}
          </div>
          {!portal && <SidePanel doc={d} />}
        </div>
      )}
    </Modal>
  )
}

export function Preview({ kind, blob, name }: { kind: PreviewKind; blob: Blob; name: string }) {
  const bytes = useQuery({ queryKey: ['blob-bytes', name, blob.size, kind], queryFn: async () => (kind === 'pdf' ? new Uint8Array(await blob.arrayBuffer()) : null), enabled: kind === 'pdf', staleTime: Infinity, gcTime: 0 })
  const text = useQuery({ queryKey: ['blob-text', name, blob.size, kind], queryFn: () => blob.text(), enabled: kind === 'text' || kind === 'csv', staleTime: Infinity, gcTime: 0 })
  switch (kind) {
    case 'pdf': return bytes.data ? <PdfDocView data={bytes.data} name={name} /> : <Spin />
    case 'image': return <ImageView blob={blob} name={name} />
    case 'docx': return <DocxView blob={blob} />
    case 'xlsx': return <XlsxView blob={blob} />
    case 'csv': return text.data != null ? <CsvView text={text.data} name={name} /> : <Spin />
    case 'text': return text.data != null ? <TextView text={text.data} name={name} /> : <Spin />
    default: return null
  }
}

function SidePanel({ doc }: { doc: Doc }) {
  const f = useFmt()
  const types = useDocTypes()
  const [tab, setTab] = useState('details')
  const history = useDocHistory(doc.id, tab === 'history')
  const current = doc.versions.find((v) => v.version === doc.currentVersion) ?? doc.versions[0]
  return (
    <aside className="p-viewer-side" aria-label="Document details">
      <Tabs
        size="small"
        activeKey={tab}
        onChange={setTab}
        items={[
          {
            key: 'details',
            label: 'Details',
            children: (
              <Descriptions size="small" column={1} colon={false} labelStyle={{ width: 96 }}>
                <Descriptions.Item label="Type">{types.data?.find((t) => t.key === doc.docType)?.label ?? doc.docType ?? 'Not set'}</Descriptions.Item>
                <Descriptions.Item label="Size">{formatBytes(doc.sizeBytes)}</Descriptions.Item>
                <Descriptions.Item label="Uploaded">{f.dateTime(current.uploadedAt)}<br /><Typography.Text type="secondary">{current.uploadedByName}</Typography.Text></Descriptions.Item>
                <Descriptions.Item label="Version">v{doc.currentVersion} of {doc.versions.length}</Descriptions.Item>
                <Descriptions.Item label="Visibility">{doc.visibility === 'INTERNAL' ? 'Internal only' : doc.releasedToClient ? 'Client can see it (released)' : 'Client can see it'}</Descriptions.Item>
                <Descriptions.Item label="Tags">{doc.tags.length ? doc.tags.map((t) => <Tag key={t}>{t}</Tag>) : <Typography.Text type="secondary">None</Typography.Text>}</Descriptions.Item>
                <Descriptions.Item label="Virus check">{current.scanStatus === 'CLEAN' ? 'Clean' : current.scanStatus.toLowerCase()}</Descriptions.Item>
              </Descriptions>
            ),
          },
          {
            key: 'versions',
            label: 'Versions',
            children: (
              <List
                size="small"
                dataSource={[...doc.versions].sort((a, b) => b.version - a.version)}
                renderItem={(v) => (
                  <List.Item>
                    <List.Item.Meta title={<span>v{v.version} {v.version === doc.currentVersion && <StatusTag tone="success">Current</StatusTag>}</span>} description={`${f.dateTime(v.uploadedAt)}, ${v.uploadedByName}, ${formatBytes(v.sizeBytes)}`} />
                  </List.Item>
                )}
              />
            ),
          },
          {
            key: 'history',
            label: 'History',
            children: history.isPending ? <Spin /> : (
              <List
                size="small"
                locale={{ emptyText: 'No activity yet.' }}
                dataSource={history.data ?? []}
                renderItem={(e) => <List.Item><List.Item.Meta title={actionLabel(e.action)} description={`${f.dateTime(e.at)}, ${e.actorName}`} /></List.Item>}
              />
            ),
          },
          { key: 'comments', label: `Comments${doc.commentsCount ? ` (${doc.commentsCount})` : ''}`, children: <Comments doc={doc} /> },
        ]}
      />
    </aside>
  )
}

/** R5.7: internal comments. Clients never see them. Authors can delete their own. */
function Comments({ doc }: { doc: Doc }) {
  const { me } = useAuth()
  const comments = useDocComments(doc.id)
  const f = useFmt()
  const showError = useApiError()
  const { message } = App.useApp()
  const [text, setText] = useState('')
  const add = useDocMutation((body: string) => documentsApi.addComment(doc.id, body))
  const remove = useDocMutation((cid: string) => documentsApi.removeComment(doc.id, cid))
  return (
    <div>
      <Typography.Paragraph type="secondary" className="app-small">Internal: only staff see these comments.</Typography.Paragraph>
      <Input.TextArea rows={2} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder="Add a comment" aria-label="New comment" />
      <Button
        size="small"
        type="primary"
        style={{ marginTop: 6, marginBottom: 8 }}
        disabled={!text.trim()}
        loading={add.isPending}
        onClick={() => add.mutateAsync(text.trim()).then(() => { setText(''); message.success('Comment added') }).catch((e) => showError(e))}
      >
        Add comment
      </Button>
      {comments.data && comments.data.length === 0 ? (
        <EmptyState compact title="No comments yet." />
      ) : (
        <List
          size="small"
          loading={comments.isPending}
          dataSource={comments.data ?? []}
          renderItem={(c) => (
            <List.Item
              actions={c.authorId === me?.user.id ? [
                <Popconfirm key="d" title="Delete this comment?" okText="Delete" okButtonProps={{ danger: true }} onConfirm={() => remove.mutateAsync(c.id).catch((e) => showError(e))}>
                  <Button size="small" type="link" danger>Delete</Button>
                </Popconfirm>,
              ] : []}
            >
              <List.Item.Meta title={<span>{c.authorName} <Typography.Text type="secondary" className="app-small app-regular">{f.dateTime(c.createdAt)}</Typography.Text></span>} description={<span className="app-pre">{c.body}</span>} />
            </List.Item>
          )}
        />
      )}
    </div>
  )
}
