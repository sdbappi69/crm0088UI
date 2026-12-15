import { useEffect, useMemo, useRef, useState } from 'react'
import { fixed } from '../../../theme/tokens'
import { Button, InputNumber, Space, Tooltip, Typography } from 'antd'
import { LeftOutlined, RightOutlined, RotateRightOutlined, ZoomInOutlined, ZoomOutOutlined } from '@ant-design/icons'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import { loadPdfjs } from '../../../forms/pdfjs'
import { findInText, step } from './find'
import { FindBar } from './FindBar'

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3]

/** R5.2: PDF with page navigation, zoom, rotate and find (find jumps to each page that has a match). */
export function PdfDocView({ data, name }: { data: Uint8Array; name: string }) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)
  const [texts, setTexts] = useState<string[] | null>(null)
  const [term, setTerm] = useState('')
  const [at, setAt] = useState(-1)

  useEffect(() => {
    let alive = true
    let task: { destroy: () => Promise<void> } | null = null
    loadPdfjs()
      .then((lib) => {
        const t = lib.getDocument({ data: data.slice() })
        task = t
        return t.promise
      })
      .then((d) => alive && setDoc(d))
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      alive = false
      void task?.destroy()
    }
  }, [data])

  // Page text loads on the first search only.
  useEffect(() => {
    if (!doc || !term.trim() || texts) return
    let alive = true
    Promise.all(Array.from({ length: doc.numPages }, (_, i) => doc.getPage(i + 1).then((p) => p.getTextContent()).then((c) => c.items.map((x) => ('str' in x ? x.str : '')).join(' '))))
      .then((all) => alive && setTexts(all))
      .catch(() => alive && setTexts([]))
    return () => {
      alive = false
    }
  }, [doc, term, texts])

  /** One entry per match: the page it is on. */
  const matches = useMemo(() => (texts && term.trim() ? texts.flatMap((t, i) => findInText(t, term).map(() => i + 1)) : []), [texts, term])
  const go = (dir: 1 | -1) => {
    const i = step(at, matches.length, dir)
    setAt(i)
    if (i >= 0) setPage(matches[i])
  }

  if (error) return <Typography.Text type="danger">This PDF could not be displayed: {error}</Typography.Text>
  const pages = doc?.numPages ?? 0
  return (
    <div className="p-pdfdoc">
      <div className="p-viewer-tools">
        <Space size={4}>
          <Button size="small" icon={<LeftOutlined />} aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} />
          <InputNumber size="small" min={1} max={pages || 1} value={page} onChange={(v) => v && setPage(Math.min(pages, Math.max(1, Number(v))))} aria-label="Page" style={{ width: 64 }} />
          <Typography.Text type="secondary" className="app-small" data-testid="pdf-pages">of {pages || '...'}</Typography.Text>
          <Button size="small" icon={<RightOutlined />} aria-label="Next page" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} />
        </Space>
        <Space size={4}>
          <Tooltip title="Zoom out"><Button size="small" icon={<ZoomOutOutlined />} aria-label="Zoom out" disabled={zoom <= ZOOMS[0]} onClick={() => setZoom((z) => ZOOMS[Math.max(0, ZOOMS.indexOf(z) - 1)])} /></Tooltip>
          <Button size="small" onClick={() => setZoom(1)} aria-label="Fit width" style={{ minWidth: 56 }}>{Math.round(zoom * 100)}%</Button>
          <Tooltip title="Zoom in"><Button size="small" icon={<ZoomInOutlined />} aria-label="Zoom in" disabled={zoom >= ZOOMS[ZOOMS.length - 1]} onClick={() => setZoom((z) => ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(z) + 1)])} /></Tooltip>
          <Tooltip title="Rotate"><Button size="small" icon={<RotateRightOutlined />} aria-label="Rotate" onClick={() => setRotation((r) => (r + 90) % 360)} /></Tooltip>
        </Space>
        <span className="app-flex-1" />
        <FindBar term={term} onTerm={(t) => { setTerm(t); setAt(-1) }} index={at} count={matches.length} onStep={go} />
      </div>
      {doc && <PdfPage doc={doc} page={page} zoom={zoom} rotation={rotation} label={`${name}, page ${page} of ${pages}`} />}
    </div>
  )
}

function PdfPage({ doc, page, zoom, rotation, label }: { doc: PDFDocumentProxy; page: number; zoom: number; rotation: number; label: string }) {
  const host = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [width, setWidth] = useState(0)
  const [rendered, setRendered] = useState('')
  useEffect(() => {
    const el = host.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const key = `${page}:${zoom}:${rotation}:${width}`
  useEffect(() => {
    if (!width) return
    let alive = true
    let task: RenderTask | null = null
    doc.getPage(page).then((pg) => {
      const c = canvas.current
      if (!alive || !c) return
      const base = pg.getViewport({ scale: 1, rotation: pg.rotate + rotation })
      const css = ((width - 24) / base.width) * zoom
      const dpr = window.devicePixelRatio || 1
      const vp = pg.getViewport({ scale: css * dpr, rotation: pg.rotate + rotation })
      const off = document.createElement('canvas')
      off.width = Math.round(vp.width)
      off.height = Math.round(vp.height)
      task = pg.render({ canvas: off, viewport: vp, background: fixed.paper.bg })
      task.promise.then(() => {
        if (!alive || !canvas.current) return
        const cv = canvas.current
        cv.width = off.width
        cv.height = off.height
        cv.style.width = `${Math.round(vp.width / dpr)}px`
        cv.style.height = `${Math.round(vp.height / dpr)}px`
        cv.getContext('2d')?.drawImage(off, 0, 0)
        setRendered(`${page}:${zoom}:${rotation}:${width}`)
      }).catch(() => undefined)
    }).catch(() => undefined)
    return () => {
      alive = false
      task?.cancel()
    }
  }, [doc, page, zoom, rotation, width])
  return (
    <div ref={host} className="p-pdfdoc-scroll" role="figure" aria-label={label} data-rendered={rendered === key ? 'true' : 'false'}>
      <canvas ref={canvas} className="p-paper" />
    </div>
  )
}
