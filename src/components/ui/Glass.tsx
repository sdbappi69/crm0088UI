import type { HTMLAttributes } from 'react'
import { glassClass, type GlassLevel, type GlassOptions } from './glassClass'

type Tag = 'div' | 'section' | 'aside' | 'header' | 'nav' | 'footer' | 'span'

export interface GlassProps extends HTMLAttributes<HTMLElement>, GlassOptions {
  /** 1 subtle (in-flow on the color field), 2 standard (floating chrome), 3 elevated (header, overlays). */
  level?: GlassLevel
  as?: Tag
}

/**
 * A glass surface: translucent fill, backdrop blur and saturate, a lighter top edge, a soft sheen and a layered
 * shadow, all from the theme tokens (tokens.ts glassLevels). Falls back to a solid surface under "Reduce
 * transparency" (the user setting or the system one) and where backdrop-filter is not supported.
 */
export function Glass({ level = 2, as: El = 'div', interactive, tint, className, ...rest }: GlassProps) {
  return <El className={[glassClass(level, { interactive, tint }), className].filter(Boolean).join(' ')} {...rest} />
}
