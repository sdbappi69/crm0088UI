import { useQuery } from '@tanstack/react-query'
import { Button, Modal, Result, Spin } from 'antd'
import { CloudDownloadOutlined } from '@ant-design/icons'
import { saveBlob } from '../../api/http'
import { useApiError } from '../../api/errors'
import { Preview } from '../documents/viewer/DocumentViewer'
import { previewKind } from '../documents/viewer/kind'
import { portalApi } from './api'

/** A client's own view of a file: preview plus download. No staff details, comments or history. */
export default function PortalViewer({ doc, onClose }: { doc: { id: string; name: string; contentType: string }; onClose: () => void }) {
  const kind = previewKind(doc.name, doc.contentType)
  const showError = useApiError()
  const content = useQuery({ queryKey: ['portal-content', doc.id], queryFn: () => portalApi.content(doc.id), enabled: kind !== 'legacy' && kind !== 'none', staleTime: Infinity, retry: false })
  const download = () => portalApi.content(doc.id, true).then((r) => saveBlob(r.blob, doc.name)).catch((e) => showError(e))
  return (
    <Modal open onCancel={onClose} footer={null} width="min(1100px, 100vw)" centered destroyOnHidden className="p-viewer-modal" title={<span className="p-truncate" style={{ maxWidth: 'calc(100vw - 180px)', display: 'inline-block' }}>{doc.name}</span>}>
      <div className="p-viewer p-viewer-portal">
        <div className="p-viewer-stage">
          <div style={{ marginBottom: 8 }}><Button size="small" icon={<CloudDownloadOutlined />} onClick={download}>Download</Button></div>
          {kind === 'legacy' || kind === 'none' ? (
            <Result status="info" title="Preview not available" subTitle="Download the file to open it." />
          ) : content.isError ? (
            <Result status="warning" title="This file could not be opened" />
          ) : content.data ? (
            <Preview kind={kind} blob={content.data.blob} name={doc.name} />
          ) : (
            <Spin style={{ margin: 32 }} />
          )}
        </div>
      </div>
    </Modal>
  )
}
