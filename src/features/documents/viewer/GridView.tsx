import type { ReactNode } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { findInRows, step } from './find'
import { FindBar } from './FindBar'

const ROW = 28
const OVERSCAN = 10

/**
 * Virtualized table for CSV, text and spreadsheet sheets: only the rows on screen are in the DOM,
 * so files with hundreds of thousands of lines stay fast. Find highlights matching cells.
 */
export function GridView({ rows, header = true, mono = false, label, toolbar }: { rows: string[][]; header?: boolean; mono?: boolean; label: string; toolbar?: ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState(0)
  const [height, setHeight] = useState(480)
  const [term, setTerm] = useState('')
  const [at, setAt] = useState(-1)
  const head = header && rows.length ? rows[0] : null
  const body = useMemo(() => (head ? rows.slice(1) : rows), [rows, head])
  const cols = useMemo(() => rows.reduce((m, r) => Math.max(m, r.length), 0), [rows])
  const matches = useMemo(() => findInRows(body, term), [body, term])
  const hit = useMemo(() => new Set(matches.map((m) => `${m.row}:${m.col}`)), [matches])
  const current = at >= 0 ? matches[at] : undefined

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const ro = new ResizeObserver(() => setHeight(el.clientHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const goTo = (i: number) => {
    setAt(i)
    const m = matches[i]
    const el = scroller.current
    if (!m || !el) return
    const y = m.row * ROW
    if (y < el.scrollTop || y > el.scrollTop + el.clientHeight - ROW * 2) el.scrollTop = Math.max(0, y - el.clientHeight / 2)
  }

  const first = Math.max(0, Math.floor(top / ROW) - OVERSCAN)
  const last = Math.min(body.length, Math.ceil((top + height) / ROW) + OVERSCAN)
  const gridCols = mono && cols <= 1 ? 'minmax(100%, max-content)' : `56px repeat(${cols}, minmax(120px, max-content))`
  const single = mono && cols <= 1

  return (
    <div className="p-grid-wrap">
      <div className="p-viewer-tools">
        {toolbar}
        <span className="app-flex-1" />
        <FindBar term={term} onTerm={(t) => { setTerm(t); setAt(-1) }} index={at} count={matches.length} onStep={(d) => goTo(step(at, matches.length, d))} />
      </div>
      <div ref={scroller} className={`p-grid${mono ? ' p-grid-mono' : ''}`} role="table" aria-label={label} aria-rowcount={body.length} onScroll={(e) => setTop(e.currentTarget.scrollTop)}>
        {head && !single && (
          <div className="p-grid-row p-grid-head" role="row" style={{ gridTemplateColumns: gridCols }}>
            <span role="columnheader" className="p-grid-num">#</span>
            {Array.from({ length: cols }, (_, c) => <span key={c} role="columnheader">{head[c] ?? ''}</span>)}
          </div>
        )}
        <div style={{ height: body.length * ROW, position: 'relative' }}>
          {body.slice(first, last).map((r, i) => {
            const row = first + i
            return (
              <div key={row} className="p-grid-row" role="row" aria-rowindex={row + 1} style={{ gridTemplateColumns: gridCols, position: 'absolute', top: row * ROW, left: 0, minWidth: '100%' }}>
                {!single && <span className="p-grid-num" role="rowheader">{row + 1}</span>}
                {Array.from({ length: single ? 1 : cols }, (_, c) => {
                  const k = `${row}:${c}`
                  const cls = current && current.row === row && current.col === c ? 'p-cell-current' : hit.has(k) ? 'p-cell-hit' : undefined
                  return <span key={c} role="cell" className={cls}>{r[c] ?? ''}</span>
                })}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
