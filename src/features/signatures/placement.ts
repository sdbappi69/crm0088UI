import type { SignatureField } from '../../api/types'

export type DraftField = Omit<SignatureField, 'value'>

/**
 * Field placement math (R10.3). Fields are stored as fractions (0 to 1) of the page width and height with a
 * top-left origin, so they land in the same spot at any zoom and on the backend's PDF stamping.
 */
export interface Box { x: number; y: number; width: number; height: number }

export const MIN_W = 0.04
export const MIN_H = 0.02
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const round = (v: number) => Math.round(v * 10_000) / 10_000

/** Pixel rectangle inside a page of pageW x pageH pixels to fractions, kept inside the page. */
export function toFraction(px: { left: number; top: number; width: number; height: number }, pageW: number, pageH: number): Box {
  const width = clamp(px.width / pageW, MIN_W, 1)
  const height = clamp(px.height / pageH, MIN_H, 1)
  return { x: round(clamp(px.left / pageW, 0, 1 - width)), y: round(clamp(px.top / pageH, 0, 1 - height)), width: round(width), height: round(height) }
}

/** Fractions to CSS pixels for a page drawn at pageW x pageH. */
export const toPixels = (b: Box, pageW: number, pageH: number) => ({ left: b.x * pageW, top: b.y * pageH, width: b.width * pageW, height: b.height * pageH })

/** Moves a box by a pixel delta, never past the page edges. */
export function moveBy(b: Box, dxPx: number, dyPx: number, pageW: number, pageH: number): Box {
  return { ...b, x: round(clamp(b.x + dxPx / pageW, 0, 1 - b.width)), y: round(clamp(b.y + dyPx / pageH, 0, 1 - b.height)) }
}

/** Resizes from the bottom-right corner by a pixel delta, keeping a minimum size and staying on the page. */
export function resizeBy(b: Box, dwPx: number, dhPx: number, pageW: number, pageH: number): Box {
  return { ...b, width: round(clamp(b.width + dwPx / pageW, MIN_W, 1 - b.x)), height: round(clamp(b.height + dhPx / pageH, MIN_H, 1 - b.y)) }
}

/** Default size of a new field by type, as fractions of a Letter page. */
export const DEFAULT_SIZE = { SIGNATURE: { width: 0.3, height: 0.055 }, INITIALS: { width: 0.1, height: 0.045 }, DATE: { width: 0.18, height: 0.035 }, TEXT: { width: 0.25, height: 0.035 } } as const

/** Fractions (top-left origin) to a PDF rectangle in points (bottom-left origin) for a page of w x h points. */
export const toPdfRect = (b: Box, w: number, h: number) => ({ x: b.x * w, y: h - (b.y + b.height) * h, w: b.width * w, h: b.height * h })

/** A new field of a type for a signer on a page, near the bottom where signatures usually go. */
export function newField(type: DraftField['type'], signerId: string, page: number, index: number): DraftField {
  const size = DEFAULT_SIZE[type]
  const y = Math.min(0.9, 0.7 + (index % 5) * 0.05)
  return { id: `sf-${Math.random().toString(36).slice(2, 10)}`, signerId, type, page, x: 0.08 + (type === 'DATE' ? 0.45 : 0), y: Math.min(y, 1 - size.height), ...size, required: true }
}
