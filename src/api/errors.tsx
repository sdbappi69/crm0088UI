import { useCallback } from 'react'
import { App } from 'antd'
import type { FormInstance } from 'antd'
import { ApiError } from './http'

/**
 * One way to show API errors everywhere (Spring Boot ProblemDetail, see GlobalExceptionHandler):
 *   400 validation  -> field errors on the form ("errors": ["title: must not be blank", ...])
 *   409 conflict    -> message, or a modal listing "errors" when there are several
 *   422 rule        -> a warning modal with the reason (for example "You cannot remove yourself.")
 *   network         -> nothing here; the top banner (ApiStatusBanner) already says the API is down
 */

/** Backend field path to form field name, for nested request bodies. Example: { 'address.zip': 'zip' }. */
const DEFAULT_FIELD_MAP: Record<string, string> = {}

export interface FieldError {
  field: string
  message: string
}

/** "title: must not be blank" -> { field: 'title', message: 'must not be blank' } */
export function parseFieldErrors(err: unknown): FieldError[] {
  if (!(err instanceof ApiError) || err.status !== 400) return []
  return err.errors
    .map((line) => {
      const i = line.indexOf(':')
      return i > 0 ? { field: line.slice(0, i).trim(), message: line.slice(i + 1).trim() } : null
    })
    .filter((x): x is FieldError => !!x && /^[\w.[\]]+$/.test(x.field))
}

/** Puts backend validation errors on the matching form fields. Returns how many fields were marked. */
export function applyFieldErrors(form: FormInstance, err: unknown, fieldMap: Record<string, string> = {}): number {
  const map = { ...DEFAULT_FIELD_MAP, ...fieldMap }
  const known = new Set(Object.keys(form.getFieldsValue(true) ?? {}))
  const fields = parseFieldErrors(err)
    .map((f) => ({ name: map[f.field] ?? f.field, errors: [f.message] }))
    .filter((f) => known.has(f.name) || Object.values(map).includes(f.name))
  if (fields.length) form.setFields(fields)
  return fields.length
}

export interface ShowErrorOptions {
  form?: FormInstance
  fieldMap?: Record<string, string>
  /** Title for conflict and rule modals, for example "Cannot remove this user". */
  title?: string
}

export function useApiError() {
  const { message, modal } = App.useApp()
  return useCallback(
    (err: unknown, opts: ShowErrorOptions = {}) => {
      if (!(err instanceof ApiError)) {
        message.error(err instanceof Error ? err.message : 'Something went wrong.')
        return
      }
      if (err.network) return
      if (err.status === 400) {
        const marked = opts.form ? applyFieldErrors(opts.form, err, opts.fieldMap) : 0
        message.error(marked ? 'Some fields need attention.' : err.message)
        return
      }
      if (err.status === 409) {
        if (err.errors.length > 0) {
          modal.error({
            title: opts.title ?? err.message,
            content: (
              <>
                {opts.title && <p style={{ marginTop: 0 }}>{err.message}</p>}
                <ul style={{ paddingInlineStart: 18, margin: 0 }}>
                  {err.errors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </>
            ),
          })
        } else message.error(err.message)
        return
      }
      if (err.status === 422) {
        modal.warning({ title: opts.title ?? 'This change is not allowed', content: err.message })
        return
      }
      if (err.status === 501) {
        message.info('This is not available yet.')
        return
      }
      message.error(err.message)
    },
    [message, modal],
  )
}
