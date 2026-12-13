import { describe, expect, it } from 'vitest'
import { moveBy, resizeBy, toFraction, toPdfRect, toPixels } from './placement'

describe('signature field placement fractions (R10.3)', () => {
  it('converts pixels to fractions of the page and back at any zoom', () => {
    const b = toFraction({ left: 61.2, top: 633.6, width: 183.6, height: 43.56 }, 612, 792)
    expect(b).toEqual({ x: 0.1, y: 0.8, width: 0.3, height: 0.055 })
    expect(toPixels(b, 1224, 1584)).toEqual({ left: 122.4, top: 1267.2, width: 367.2, height: 87.12 })
  })
  it('keeps a dropped field inside the page', () => {
    const b = toFraction({ left: 580, top: 780, width: 100, height: 40 }, 612, 792)
    expect(b.x + b.width).toBeLessThanOrEqual(1)
    expect(b.y + b.height).toBeLessThanOrEqual(1)
    expect(toFraction({ left: -20, top: -5, width: 50, height: 20 }, 612, 792)).toMatchObject({ x: 0, y: 0 })
  })
  it('moves by pixel deltas and stops at the edges', () => {
    const b = { x: 0.1, y: 0.1, width: 0.3, height: 0.05 }
    expect(moveBy(b, 61.2, 79.2, 612, 792)).toEqual({ x: 0.2, y: 0.2, width: 0.3, height: 0.05 })
    expect(moveBy(b, 10_000, 10_000, 612, 792)).toEqual({ x: 0.7, y: 0.95, width: 0.3, height: 0.05 })
    expect(moveBy(b, -10_000, -10_000, 612, 792)).toMatchObject({ x: 0, y: 0 })
  })
  it('resizes with a minimum size and never past the page', () => {
    const b = { x: 0.8, y: 0.9, width: 0.1, height: 0.05 }
    expect(resizeBy(b, 1000, 1000, 612, 792)).toEqual({ x: 0.8, y: 0.9, width: 0.2, height: 0.1 })
    expect(resizeBy(b, -1000, -1000, 612, 792)).toEqual({ x: 0.8, y: 0.9, width: 0.04, height: 0.02 })
  })
  it('maps to PDF points with a bottom-left origin for stamping', () => {
    const r = toPdfRect({ x: 0.1, y: 0.8, width: 0.3, height: 0.05 }, 612, 792)
    for (const [k, v] of Object.entries({ x: 61.2, y: 118.8, w: 183.6, h: 39.6 })) expect(r[k as keyof typeof r]).toBeCloseTo(v, 6)
  })
})
