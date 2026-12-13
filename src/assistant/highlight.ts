import type { AssistantParams } from '../api/types'

const WAIT_MS = 3000
const PULSE_MS = 4000

const visible = (el: Element) => el instanceof HTMLElement && el.getClientRects().length > 0

/**
 * The element for a highlight id. Some ids name a family of stable targets, for example "settings.tab" and
 * data-assist="settings.tab.team"; the params pick the member (tab, defaulting to the first one).
 */
function find(id: string, params: AssistantParams): HTMLElement | null {
  const exact = [...document.querySelectorAll(`[data-assist="${CSS.escape(id)}"]`)].find(visible)
  if (exact) return exact as HTMLElement
  const family = [...document.querySelectorAll(`[data-assist^="${CSS.escape(id)}."]`)].filter(visible)
  if (!family.length) return null
  const wanted = params.tab ? `${id}.${params.tab}` : null
  return (family.find((el) => el.getAttribute('data-assist') === wanted) ?? family[0]) as HTMLElement
}

/**
 * Waits up to 3 s for the targets to appear, scrolls the first into view and outlines each one for 4 s.
 * Targets that never appear are skipped silently. Returns a cancel function.
 */
export function highlightTargets(ids: string[], params: AssistantParams = {}): () => void {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  const remaining = new Set(ids)
  const timers: number[] = []
  let scrolled = false

  const tryAll = () => {
    for (const id of [...remaining]) {
      const el = find(id, params)
      if (!el) continue
      remaining.delete(id)
      if (!scrolled) {
        scrolled = true
        el.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })
      }
      el.classList.add('p-assist-pulse')
      timers.push(window.setTimeout(() => el.classList.remove('p-assist-pulse'), PULSE_MS))
    }
    if (!remaining.size) stop()
  }

  const observer = new MutationObserver(tryAll)
  const stop = () => observer.disconnect()
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] })
  timers.push(window.setTimeout(stop, WAIT_MS))
  tryAll()

  return () => {
    stop()
    timers.forEach((t) => window.clearTimeout(t))
    document.querySelectorAll('.p-assist-pulse').forEach((el) => el.classList.remove('p-assist-pulse'))
  }
}
