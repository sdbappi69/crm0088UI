/**
 * AI routes. Phase 1 runs with app.ai.enabled=false (AI document analysis is excluded by the client), so the status
 * says the module is off and every AI call answers 503 like the backend. The UI then hides every AI surface. The
 * routes stay so the seed's AI code keeps compiling and its contract stays visible.
 */
import type { AiStatus } from '../../api/types'
import { db } from '../db'
import { defaultAiSettings } from '../seed'
import { can, firmId, problem, route } from '../server'

const off = () => problem(503, 'ai-unavailable', 'AI is off', 'AI is switched off for Phase 1.')

route('GET', '/ai/status', (): AiStatus => ({
  moduleEnabled: false,
  active: false,
  configured: false,
  enabled: false,
  mode: 'DISABLED',
  keySource: 'NONE',
  model: null,
  features: { assistant: false },
  canManage: (() => {
    try {
      return can('AI_SETTINGS_MANAGE')
    } catch {
      return false
    }
  })(),
}))

route('GET', '/settings/ai', () => db().ai[firmId()] ?? defaultAiSettings())
for (const [m, p] of [['PUT', '/settings/ai'], ['PUT', '/settings/ai/key'], ['DELETE', '/settings/ai/key'], ['POST', '/settings/ai/test'], ['GET', '/settings/ai/models'], ['GET', '/ai/assistant/catalog'], ['POST', '/ai/assistant/chat']] as const) {
  route(m, p, () => {
    throw off()
  })
}
