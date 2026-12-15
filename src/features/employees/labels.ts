import type { Role, UserStatus } from '../../api/types'

export const STATUS_LABEL: Record<UserStatus, string> = { ACTIVE: 'Active', INVITED: 'Invited', SUSPENDED: 'Suspended', DEACTIVATED: 'Deactivated' }

/** Staff roles only: the Client role belongs to portal users. */
export const staffRoleOptions = (roles: Role[]) => roles.filter((r) => !r.permissions.includes('PORTAL_ACCESS')).map((r) => ({ value: r.id, label: r.name }))
