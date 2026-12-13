import { routePatternFor } from '../auth/routePermissions'

/**
 * AI output can carry a link (insights). Only same-app paths that match a known route are followed; anything
 * else (other sites, javascript:, unknown paths) is ignored.
 */
export function safeAppLink(link: string | null | undefined): string | null {
  if (!link || !link.startsWith('/') || link.startsWith('//')) return null
  const [pathname] = link.split(/[?#]/)
  return routePatternFor(pathname) ? link : null
}
