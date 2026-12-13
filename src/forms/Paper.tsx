import { useEffect, useRef, useState, type ReactNode } from 'react'

const SHEET_W = 816 // 8.5in at 96 px per inch
const SHEET_H = 1056 // 11in

/**
 * A Letter sheet (8.5in x 11in) for documents with no government form: white, black text, Helvetica/Arial,
 * scaled down to fit the container. When printing, only the sheet prints (see .p-print-sheet in global.css).
 */
export function Paper({ children, label }: { children: ReactNode; label: string }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const el = hostRef.current
    if (!el) return
    let t: ReturnType<typeof setTimeout> | undefined
    const measure = () => setScale(Math.min(1, el.clientWidth / SHEET_W))
    measure()
    const ro = new ResizeObserver(() => {
      clearTimeout(t)
      t = setTimeout(measure, 150)
    })
    ro.observe(el)
    return () => {
      clearTimeout(t)
      ro.disconnect()
    }
  }, [])
  return (
    <div ref={hostRef} className="p-sheet-host" style={{ height: SHEET_H * scale }}>
      <div className="p-sheet p-print-sheet" role="document" aria-label={label} style={{ width: SHEET_W, minHeight: SHEET_H, transform: `scale(${scale})` }}>
        {children}
      </div>
    </div>
  )
}
