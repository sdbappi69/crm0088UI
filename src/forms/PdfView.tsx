import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { fixed } from '../theme/tokens'
import { Button, Space, Tooltip } from 'antd'
import { CompressOutlined, ZoomInOutlined, ZoomOutOutlined } from '@ant-design/icons'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import { loadPdfjs, type Pdfjs } from './pdfjs'

/** A rectangle on a PDF page in points, origin at the bottom-left like PDF coordinates. */
export interface Region {
  x: number
  y: number
  w: number
  h: number
}

const LETTER = { w: 612, h: 792 }
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2]

export interface PdfViewProps {
  /** Filled PDF bytes. Undefined while the form is being filled. */
  data?: Uint8Array
  /** Page indexes to show, stacked vertically. */
  pages?: number[]
  /** Show only this region of each page (PDF points). Defaults to the whole Letter page. */
  clip?: Region
  /** Describes the form for screen readers, for example "Signed agreement, page 1". */
  label: string
  /** Screen-only layer drawn over a page; `place` converts a PDF rectangle to CSS for this zoom. */
  overlay?: (page: number, place: (r: Region) => CSSProperties) => ReactNode
  /** Hide the zoom buttons (for small embedded previews). */
  hideZoom?: boolean
}

/**
 * Renders filled form pages to canvases at devicePixelRatio. Starts at fit width; zoom 50% to 200%.
 * The paper stays white with black ink in every theme, and a placeholder with the exact paper aspect ratio
 * holds the space while pdfjs loads, so nothing jumps.
 */
export function PdfView({ data, pages = [0], clip, label, overlay, hideZoom }: PdfViewProps) {
  const region = clip ?? { x: 0, y: 0, w: LETTER.w, h: LETTER.h }
  const hostRef = useRef<HTMLDivElement>(null)
  const [hostWidth, setHostWidth] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Pages drawn for the current document. data-rendered="true" once every page is on screen (tests wait for it).
  const [drawn, setDrawn] = useState<{ doc: PDFDocumentProxy | null; pages: number[] }>({ doc: null, pages: [] })
  const onDrawn = useCallback((d: PDFDocumentProxy, p: number) => {
    setDrawn((cur) => (cur.doc === d ? (cur.pages.includes(p) ? cur : { doc: d, pages: [...cur.pages, p] }) : { doc: d, pages: [p] }))
  }, [])
  const rendered = !!doc && drawn.doc === doc && pages.every((p) => drawn.pages.includes(p))

  // Fit width: watch the container, debounced 150 ms.
  useEffect(() => {
    const el = hostRef.current
    if (!el) return
    let t: ReturnType<typeof setTimeout> | undefined
    const measure = () => setHostWidth(Math.floor(el.clientWidth))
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

  // Load the PDF bytes into pdfjs (a copy, because pdfjs transfers the buffer to its worker).
  useEffect(() => {
    if (!data) return
    let alive = true
    let task: ReturnType<Pdfjs['getDocument']> | null = null
    loadPdfjs()
      .then((lib) => {
        if (!alive) return
        task = lib.getDocument({ data: data.slice() })
        return task.promise.then((d) => {
          if (alive) {
            setDoc(d)
            setError(null)
          }
        })
      })
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      alive = false
      void task?.destroy()
    }
  }, [data])

  const cssWidth = Math.max(0, Math.round(hostWidth * zoom))
  const scale = cssWidth / region.w
  const cssHeight = Math.round(region.h * scale)
  const place = (r: Region): CSSProperties => ({
    position: 'absolute',
    left: (r.x - region.x) * scale,
    top: (region.y + region.h - (r.y + r.h)) * scale,
    width: r.w * scale,
    height: r.h * scale,
  })

  return (
    <div className="p-pdf">
      {!hideZoom && (
        <Space size={4} className="p-pdf-zoom" aria-label="Zoom">
          <Tooltip title="Zoom out">
            <Button size="small" icon={<ZoomOutOutlined />} aria-label="Zoom out" disabled={zoom <= ZOOMS[0]} onClick={() => setZoom((z) => ZOOMS[Math.max(0, ZOOMS.indexOf(z) - 1)])} />
          </Tooltip>
          <Button size="small" onClick={() => setZoom(1)} aria-label="Fit width" icon={zoom === 1 ? <CompressOutlined /> : undefined} style={{ minWidth: 64 }}>
            {Math.round(zoom * 100)}%
          </Button>
          <Tooltip title="Zoom in">
            <Button size="small" icon={<ZoomInOutlined />} aria-label="Zoom in" disabled={zoom >= ZOOMS[ZOOMS.length - 1]} onClick={() => setZoom((z) => ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(z) + 1)])} />
          </Tooltip>
        </Space>
      )}
      <div ref={hostRef} className="p-pdf-scroll" role="figure" aria-label={label} data-rendered={rendered ? 'true' : 'false'}>
        {pages.map((p) => (
          <div key={p} className="p-paper" style={{ width: cssWidth || '100%', aspectRatio: `${region.w} / ${region.h}`, height: cssWidth ? cssHeight : undefined }}>
            {error ? (
              <div className="p-pdf-error">The form could not be displayed: {error}</div>
            ) : (
              doc && cssWidth > 0 && <PageCanvas doc={doc} page={p} region={region} scale={scale} onDrawn={onDrawn} />
            )}
            {overlay && cssWidth > 0 && <div className="p-pdf-overlay">{overlay(p, place)}</div>}
          </div>
        ))}
      </div>
    </div>
  )
}

function PageCanvas({ doc, page, region, scale, onDrawn }: { doc: PDFDocumentProxy; page: number; region: Region; scale: number; onDrawn: (d: PDFDocumentProxy, p: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let task: RenderTask | null = null
    let alive = true
    doc.getPage(page + 1).then((pg) => {
      const canvas = ref.current
      if (!alive || !canvas) return
      const dpr = window.devicePixelRatio || 1
      const s = scale * dpr
      const pageHeight = pg.view[3] - pg.view[1]
      const viewport = pg.getViewport({ scale: s, offsetX: -region.x * s, offsetY: -(pageHeight - (region.y + region.h)) * s })
      // Render off screen first, then swap, so a zoom or resize never blanks the visible page.
      const off = document.createElement('canvas')
      off.width = Math.round(region.w * s)
      off.height = Math.round(region.h * s)
      task = pg.render({ canvas: off, viewport, background: fixed.paper.bg })
      task.promise
        .then(() => {
          if (!alive || !ref.current) return
          const c = ref.current
          c.width = off.width
          c.height = off.height
          c.getContext('2d')?.drawImage(off, 0, 0)
          onDrawn(doc, page)
        })
        .catch(() => undefined) // cancelled by a newer render
    }).catch(() => undefined) // document replaced while loading
    return () => {
      alive = false
      task?.cancel()
    }
  }, [doc, page, region.x, region.y, region.w, region.h, scale, onDrawn])
  return <canvas ref={ref} className="p-pdf-canvas" />
}
