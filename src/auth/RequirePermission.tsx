import { cloneElement, isValidElement, lazy, Suspense, type ReactElement, type ReactNode } from 'react'
import { Tooltip } from 'antd'
import type { Permission } from '../api/types'
import { neededRoleText, useCanAll, useMissing, usePermissionCheck } from './permissions'

const ForbiddenPage = lazy(() => import('./ForbiddenPage'))

/** "You don't have access to this page. Ask your firm administrator." */
export function Forbidden() {
  return (
    <Suspense fallback={null}>
      <ForbiddenPage />
    </Suspense>
  )
}

/** Route guard. Typing a URL never bypasses it: the page component is not even rendered without access. */
export function RequirePermission({ p, any, children }: { p: readonly Permission[]; any?: readonly Permission[]; children: ReactNode }) {
  const all = useCanAll(p)
  const check = usePermissionCheck()
  const anyOk = !any || any.some((x) => check([x]))
  return all && anyOk ? <>{children}</> : <Forbidden />
}

/**
 * Wraps one action control. Without the permission it is disabled with a tooltip naming the role it needs,
 * or hidden when hide is set.
 */
export function Guard({ p, hide = false, children }: { p: Permission | readonly Permission[]; hide?: boolean; children: ReactElement<{ disabled?: boolean }> }) {
  const missing = useMissing(typeof p === 'string' ? [p] : p)
  if (!missing) return children
  if (hide || !isValidElement(children)) return null
  return (
    <Tooltip title={neededRoleText(missing)}>
      <span style={{ display: 'inline-block', cursor: 'not-allowed' }} data-needs-permission={missing}>
        {cloneElement(children, { disabled: true })}
      </span>
    </Tooltip>
  )
}
