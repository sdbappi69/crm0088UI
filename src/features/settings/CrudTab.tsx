import { useState, type ReactNode } from 'react'
import { Button, Form, Modal, Popconfirm, Space, Table, type FormInstance, type TableColumnsType } from 'antd'
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons'
import type { UseQueryResult } from '@tanstack/react-query'
import { useApiError } from '../../api/errors'

interface Props<T extends { id: string }> {
  noun: string
  query: UseQueryResult<T[]>
  crud: {
    create: { mutateAsync: (b: Omit<T, 'id'>) => Promise<unknown>; isPending: boolean }
    update: { mutateAsync: (v: { id: string; body: Omit<T, 'id'> }) => Promise<unknown>; isPending: boolean }
    remove: { mutateAsync: (id: string) => Promise<unknown> }
  }
  columns: TableColumnsType<T>
  /** The form fields. The form holds Omit<T, 'id'>. */
  fields: (form: FormInstance, editing: T | null) => ReactNode
  empty: Omit<T, 'id'>
  intro?: ReactNode
  width?: number
  /** Shape form values into the request body (defaults to the values). */
  toBody?: (v: Omit<T, 'id'>) => Omit<T, 'id'>
}

const withoutId = <T extends { id: string }>({ id: _id, ...rest }: T) => rest

/** A settings list with add, edit and delete in a dialog. Server validation errors land on the fields. */
export function CrudTab<T extends { id: string }>({ noun, query, crud, columns, fields, empty, intro, width = 640, toBody = (v) => v }: Props<T>) {
  const [form] = Form.useForm()
  const showError = useApiError()
  const [editing, setEditing] = useState<T | null | 'new'>(null)
  const current = editing === 'new' ? null : editing
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
        <div className="p-muted" style={{ maxWidth: 680 }}>{intro}</div>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing('new')}>
          Add {noun.toLowerCase()}
        </Button>
      </div>
      <Table<T>
        rowKey="id"
        loading={query.isPending}
        dataSource={query.data ?? []}
        pagination={false}
        scroll={{ x: 640 }}
        columns={[
          ...columns,
          {
            title: '',
            key: 'actions',
            align: 'right',
            width: 110,
            render: (_, r) => (
              <Space size={0}>
                <Button type="text" icon={<EditOutlined />} aria-label={`Edit ${noun.toLowerCase()}`} onClick={() => setEditing(r)} />
                <Popconfirm
                  title={`Delete this ${noun.toLowerCase()}?`}
                  okText="Delete"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => crud.remove.mutateAsync(r.id).catch((e) => showError(e, { title: `Cannot delete this ${noun.toLowerCase()}` }))}
                >
                  <Button type="text" danger icon={<DeleteOutlined />} aria-label={`Delete ${noun.toLowerCase()}`} />
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />
      <Modal
        open={editing !== null}
        title={current ? `Edit ${noun.toLowerCase()}` : `Add ${noun.toLowerCase()}`}
        okText="Save"
        width={width}
        okButtonProps={{ loading: crud.create.isPending || crud.update.isPending }}
        onCancel={() => setEditing(null)}
        destroyOnHidden
        onOk={async () => {
          const raw = await form.validateFields().catch(() => null)
          if (!raw) return
          const v = toBody(raw)
          try {
            if (current) await crud.update.mutateAsync({ id: current.id, body: v })
            else await crud.create.mutateAsync(v)
            setEditing(null)
          } catch (e) {
            showError(e, { form })
          }
        }}
      >
        <Form form={form} layout="vertical" requiredMark={false} preserve={false} initialValues={(current ? withoutId(current) : empty) as object}>
          {fields(form, current)}
        </Form>
      </Modal>
    </div>
  )
}
