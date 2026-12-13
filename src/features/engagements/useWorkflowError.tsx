import { useCallback } from 'react'
import { App } from 'antd'
import { useApiError } from '../../api/errors'
import { workflowConflict } from './work'

/** Shows a workflow 409 as a friendly dialog (what went wrong, where the work can go); other errors as usual. */
export function useWorkflowError() {
  const { modal } = App.useApp()
  const showError = useApiError()
  return useCallback(
    (err: unknown) => {
      const c = workflowConflict(err)
      if (!c) return showError(err)
      modal.warning({ title: 'That step is not possible right now', content: <><p style={{ marginTop: 0 }}>{c.message}</p><p style={{ marginBottom: 0 }}>{c.next}</p></> })
    },
    [modal, showError],
  )
}
