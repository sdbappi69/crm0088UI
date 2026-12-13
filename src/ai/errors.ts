import { ApiError } from '../api/http'

export const AI_SETUP_MANAGE = 'Turn on in Settings > AI'
export const AI_SETUP_ASK = 'Ask an Owner or Admin to set up AI.'

/** The AI problem kinds the backend sends (RFC 9457 type /problems/ai-*). */
export type AiProblemKind = 'not-configured' | 'feature-off' | 'limit' | 'unavailable' | 'unprocessable' | 'offline' | 'other'

export function aiProblemKind(err: unknown): AiProblemKind {
  if (!(err instanceof ApiError)) return 'other'
  if (err.network) return 'offline'
  const type = err.type ?? ''
  if (err.status === 503 || type.endsWith('/ai-not-configured')) return 'not-configured'
  if (type.endsWith('/ai-feature-off')) return 'feature-off'
  if (err.status === 429 || type.endsWith('/ai-limit')) return 'limit'
  if (err.status === 502 || type.endsWith('/ai-unavailable')) return 'unavailable'
  if (err.status === 422) return 'unprocessable'
  return 'other'
}

/** One user-facing sentence for an AI error. 422 shows the server's detail (for example a rejected upload). */
export function aiErrorMessage(err: unknown, canManage: boolean): string {
  switch (aiProblemKind(err)) {
    case 'not-configured':
      return canManage ? 'AI is not set up. Turn it on in Settings > AI.' : AI_SETUP_ASK
    case 'feature-off':
      return 'This AI feature is turned off for your workspace.'
    case 'limit':
      return "Your workspace reached today's AI limit."
    case 'unavailable':
      return 'AI is not responding right now. Try again later.'
    case 'offline':
      return 'You are offline or the API cannot be reached.'
    case 'unprocessable':
      return (err as ApiError).message
    default:
      return err instanceof ApiError && err.status === 403 ? (err as ApiError).message : 'Something went wrong. Try again.'
  }
}
