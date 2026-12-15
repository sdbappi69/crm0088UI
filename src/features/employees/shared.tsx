import { useState } from 'react'
import { Form, Input, Modal, Select, Tag } from 'antd'
import type { AppUser, Role, UserStatus } from '../../api/types'
import { useInvalidating, usersApi } from '../admin/api'
import { useApiError } from '../../api/errors'
import { STATUS_LABEL, staffRoleOptions } from './labels'
import { StatusTag as Pill } from '../../components/ui/StatusTag'


export const StatusTag = ({ s }: { s: UserStatus }) => <Pill kind="user" status={s}>{STATUS_LABEL[s]}</Pill>

export function RoleTags({ ids, roles }: { ids: string[]; roles: Role[] }) {
  return (
    <>
      {ids.map((id) => (
        <Tag key={id}>{roles.find((r) => r.id === id)?.name ?? 'Unknown role'}</Tag>
      ))}
    </>
  )
}


/** R1.6: suspending or deactivating needs a reason, and the user loses access at once. */
export function StatusDialog({ user, target, onClose }: { user: AppUser; target: UserStatus | null; onClose: () => void }) {
  const [form] = Form.useForm<{ reason: string }>()
  const showError = useApiError()
  const [busy, setBusy] = useState(false)
  const mutate = useInvalidating((b: { status: UserStatus; reason?: string }) => usersApi.setStatus(user.id, b), [['users']])
  const verb = target === 'ACTIVE' ? 'Reactivate' : target === 'SUSPENDED' ? 'Suspend' : 'Deactivate'
  return (
    <Modal
      open={!!target}
      title={`${verb} ${user.name}?`}
      okText={verb}
      okButtonProps={{ danger: target !== 'ACTIVE', loading: busy }}
      onCancel={onClose}
      destroyOnHidden
      onOk={async () => {
        const v = target === 'ACTIVE' ? { reason: '' } : await form.validateFields().catch(() => null)
        if (!v) return
        setBusy(true)
        try {
          await mutate.mutateAsync({ status: target!, reason: v.reason || undefined })
          onClose()
        } catch (e) {
          showError(e, { form })
        } finally {
          setBusy(false)
        }
      }}
    >
      {target === 'ACTIVE' ? (
        <p>They can sign in again with their current roles.</p>
      ) : (
        <Form form={form} layout="vertical" requiredMark={false}>
          <p>
            {target === 'SUSPENDED' ? 'They cannot sign in until you reactivate them.' : 'They lose access right away. Their past work and audit history stay.'}
          </p>
          <Form.Item name="reason" label="Reason" rules={[{ required: true, whitespace: true, message: 'Enter a reason' }]}>
            <Input.TextArea rows={3} maxLength={500} showCount />
          </Form.Item>
        </Form>
      )}
    </Modal>
  )
}

/** Invite an employee (R1.2) or edit an employee's name and roles. */
export function EmployeeForm({ open, user, roles, onClose }: { open: boolean; user: AppUser | null; roles: Role[]; onClose: () => void }) {
  const [form] = Form.useForm<{ email: string; name: string; roleIds: string[] }>()
  const showError = useApiError()
  const invite = useInvalidating(usersApi.invite, [['users']])
  const update = useInvalidating((b: { name: string; roleIds: string[] }) => usersApi.update(user!.id, b), [['users']])
  const busy = invite.isPending || update.isPending
  return (
    <Modal
      open={open}
      title={user ? `Edit ${user.name}` : 'Invite an employee'}
      okText={user ? 'Save' : 'Send invitation'}
      okButtonProps={{ loading: busy }}
      onCancel={onClose}
      destroyOnHidden
      onOk={async () => {
        const v = await form.validateFields().catch(() => null)
        if (!v) return
        try {
          if (user) await update.mutateAsync({ name: v.name, roleIds: v.roleIds })
          else await invite.mutateAsync(v)
          onClose()
        } catch (e) {
          showError(e, { form })
        }
      }}
    >
      <Form form={form} layout="vertical" requiredMark={false} preserve={false} initialValues={user ? { email: user.email, name: user.name, roleIds: user.roleIds } : { email: '', name: '', roleIds: [] }}>
        <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email', message: 'Enter a valid email' }]}>
          <Input disabled={!!user} autoComplete="off" />
        </Form.Item>
        <Form.Item name="name" label="Full name" rules={[{ required: true, whitespace: true, message: 'Enter a name' }]}>
          <Input maxLength={120} />
        </Form.Item>
        <Form.Item name="roleIds" label="Roles" extra="An employee may hold several roles; they get every permission of each." rules={[{ required: true, type: 'array', min: 1, message: 'Pick at least one role' }]}>
          <Select mode="multiple" options={staffRoleOptions(roles)} placeholder="Pick roles" />
        </Form.Item>
      </Form>
    </Modal>
  )
}
