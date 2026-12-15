export type GlassLevel = 1 | 2 | 3

export interface GlassOptions {
  /** Hover raises one level, pressed compresses slightly. */
  interactive?: boolean
  /** Ink tint with light text (the sidebar). */
  tint?: boolean
}

/**
 * The class names of a glass surface (src/theme/global.css, "Glass layer"), for antd components and elements
 * that cannot be wrapped in <Glass>. Never use glass on elements rendered per list row: no backdrop-filter in lists.
 */
export function glassClass(level: GlassLevel, opts: GlassOptions = {}): string {
  return ['glass', `glass-${level}`, opts.interactive && 'glass-interactive', opts.tint && 'glass-tint'].filter(Boolean).join(' ')
}
