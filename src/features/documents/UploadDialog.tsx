import { useState } from 'react'
import { Alert, App, Button, Form, List, Modal, Progress, Select, Space, Typography, Upload } from 'antd'
import { InboxOutlined } from '@ant-design/icons'
import { useDocTypes, useFirmSettings } from '../admin/api'
import { useApiError } from '../../api/errors'
import { documentsApi, useDocMutation } from './api'
import { formatBytes, sameNameWarnings } from './folders'
import type { Doc, Folder, UploadResult } from '../../api/types'

interface Props {
  open: boolean
  clientId: string
  folder: Folder | null
  existing: Doc[]
  onClose: () => void
}

/** R3.1 to R3.4: drag and drop several files, pick a document type, see progress and duplicate warnings. */
export function UploadDialog({ open, clientId, folder, existing, onClose }: Props) {
  const [files, setFiles] = useState<File[]>([])
  const [docType, setDocType] = useState<string | undefined>()
  const [progress, setProgress] = useState<number | null>(null)
  const [result, setResult] = useState<UploadResult | null>(null)
  const types = useDocTypes()
  const firm = useFirmSettings()
  const showError = useApiError()
  const { message } = App.useApp()
  const upload = useDocMutation((fs: File[]) => documentsApi.upload({ clientId, folderId: folder!.id, docType: docType ?? null }, fs, setProgress))
  const limits = firm.data?.upload ?? { maxFileMb: 100, maxFiles: 25 }
  const tooBig = files.filter((f) => f.size > limits.maxFileMb * 1024 * 1024)
  const sameName = sameNameWarnings(files, existing)
  const reset = () => {
    setFiles([])
    setProgress(null)
    setResult(null)
    setDocType(undefined)
  }
  const close = () => {
    reset()
    onClose()
  }

  return (
    <Modal
      open={open}
      title={`Upload to ${folder?.path ?? ''}`}
      onCancel={close}
      width={620}
      destroyOnHidden
      footer={
        result ? (
          <Button type="primary" onClick={close}>Done</Button>
        ) : (
          <Space>
            <Button onClick={close}>Cancel</Button>
            <Button
              type="primary"
              disabled={!files.length || tooBig.length > 0 || files.length > limits.maxFiles}
              loading={upload.isPending}
              onClick={async () => {
                try {
                  const r = await upload.mutateAsync(files)
                  setResult(r)
                  if (!r.duplicates.length) {
                    message.success(`${r.items.length} ${r.items.length === 1 ? 'file' : 'files'} uploaded`)
                    close()
                  }
                } catch (e) {
                  setProgress(null)
                  showError(e)
                }
              }}
            >
              Upload {files.length ? files.length : ''}
            </Button>
          </Space>
        )
      }
    >
      {result ? (
        <Alert
          type="warning"
          showIcon
          title="Uploaded, but some files look like copies"
          description={
            <ul style={{ margin: 0, paddingInlineStart: 18 }}>
              {result.duplicates.map((d) => (
                <li key={d.name}>
                  {d.name} has the same content as a file already on this client. <a href={`/documents/${d.existingDocumentId}`}>Open the existing file</a>
                </li>
              ))}
            </ul>
          }
        />
      ) : (
        <>
          <Upload.Dragger
            multiple
            showUploadList={false}
            beforeUpload={(f, list) => {
              if (f === list[0]) setFiles((prev) => [...prev, ...list])
              return false
            }}
            aria-label="Choose files to upload"
          >
            <p className="ant-upload-drag-icon"><InboxOutlined /></p>
            <p className="ant-upload-text">Drop files here or click to choose</p>
            <p className="ant-upload-hint">Up to {limits.maxFiles} files, {limits.maxFileMb} MB each. Files are scanned for viruses.</p>
          </Upload.Dragger>
          {files.length > 0 && (
            <List
              size="small"
              style={{ marginTop: 12 }}
              dataSource={files}
              renderItem={(f, i) => (
                <List.Item actions={[<Button key="r" size="small" type="link" onClick={() => setFiles(files.filter((_, j) => j !== i))} disabled={upload.isPending}>Remove</Button>]}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <Typography.Text ellipsis style={{ maxWidth: 360 }}>{f.name}</Typography.Text> <Typography.Text type="secondary">{formatBytes(f.size)}</Typography.Text>
                    {progress !== null && <Progress percent={Math.round(progress * 100)} size="small" />}
                  </div>
                </List.Item>
              )}
            />
          )}
          {sameName.length > 0 && <Alert style={{ marginTop: 12 }} type="info" showIcon title={`Already in this folder: ${sameName.join(', ')}. Both copies will be kept.`} />}
          {tooBig.length > 0 && <Alert style={{ marginTop: 12 }} type="error" showIcon title={`Too large (over ${limits.maxFileMb} MB): ${tooBig.map((f) => f.name).join(', ')}`} />}
          {files.length > limits.maxFiles && <Alert style={{ marginTop: 12 }} type="error" showIcon title={`Pick at most ${limits.maxFiles} files at once.`} />}
          <Form layout="vertical" style={{ marginTop: 12 }}>
            <Form.Item label="Document type (optional)">
              <Select allowClear showSearch optionFilterProp="label" value={docType} onChange={setDocType} options={(types.data ?? []).map((t) => ({ value: t.key, label: t.label }))} placeholder="Pick a type" />
            </Form.Item>
          </Form>
        </>
      )}
    </Modal>
  )
}
