import { useCallback, type ReactNode } from 'react'
import { App } from 'antd'
import { DemoTag } from './Demo'

/** Success message for a demo action, with the Demo tag in it. */
export function useDemoMessage() {
  const { message } = App.useApp()
  return useCallback(
    (text: ReactNode) =>
      message.success({
        content: (
          <span className="p-demo-result">
            {text} <DemoTag />
          </span>
        ),
      }),
    [message],
  )
}
