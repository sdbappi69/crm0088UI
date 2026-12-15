import { useEffect, useMemo, useRef, useState } from 'react'
import { Segmented, Spin, Typography } from 'antd'
import { highlightDom, step } from './find'
import { FindBar } from './FindBar'
import { GridView } from './GridView'

/** R5.4: Word .docx rendered in the browser (docx-preview, MIT). Find highlights matches in the page. */
export function DocxView({ blob }: { blob: Blob }) {
  const body = useRef<HTMLDivElement>(null)
  const styles = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | string>('loading')
  const [term, setTerm] = useState('')
  const [marks, setMarks] = useState<HTMLElement[]>([])
  const [at, setAt] = useState(-1)
  useEffect(() => {
    let alive = true
    import('docx-preview')
      .then(({ renderAsync }) => renderAsync(blob, body.current!, styles.current!, { inWrapper: true, ignoreLastRenderedPageBreak: true, experimental: false, useBase64URL: true }))
      .then(() => alive && setState('ready'))
      .catch((e: unknown) => alive && setState(e instanceof Error ? e.message : 'This file could not be read.'))
    return () => {
      alive = false
    }
  }, [blob])
  useEffect(() => {
    if (state !== 'ready' || !body.current) return
    setMarks(highlightDom(body.current, term))
    setAt(-1)
  }, [term, state])
  const go = (dir: 1 | -1) => {
    const i = step(at, marks.length, dir)
    marks.forEach((m, k) => m.classList.toggle('p-find-current', k === i))
    marks[i]?.scrollIntoView({ block: 'center' })
    setAt(i)
  }
  return (
    <div className="p-docxview">
      <div className="p-viewer-tools">
        <span className="app-flex-1" />
        <FindBar term={term} onTerm={setTerm} index={at} count={marks.length} onStep={go} />
      </div>
      {state === 'loading' && <Spin style={{ margin: 24 }} />}
      {state !== 'loading' && state !== 'ready' && <Typography.Text type="danger">This document could not be displayed: {state}</Typography.Text>}
      <div ref={styles} />
      <div ref={body} className="p-docx-body" data-testid="docx-preview" />
    </div>
  )
}

/** R5.5: Excel .xlsx with sheet tabs, a virtualized grid and find (SheetJS community edition, Apache 2.0). */
export function XlsxView({ blob }: { blob: Blob }) {
  const [sheets, setSheets] = useState<{ name: string; rows: string[][] }[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [active, setActive] = useState(0)
  useEffect(() => {
    let alive = true
    Promise.all([import('xlsx'), blob.arrayBuffer()])
      .then(([XLSX, buf]) => {
        const wb = XLSX.read(buf, { type: 'array', cellDates: true })
        const out = wb.SheetNames.map((name) => ({
          name,
          rows: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: false, defval: '', blankrows: false }).map((r) => r.map((c) => String(c ?? ''))),
        }))
        if (alive) setSheets(out)
      })
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      alive = false
    }
  }, [blob])
  if (error) return <Typography.Text type="danger">This spreadsheet could not be displayed: {error}</Typography.Text>
  if (!sheets) return <Spin style={{ margin: 24 }} />
  const sheet = sheets[active] ?? sheets[0]
  return (
    <GridView
      key={active}
      rows={sheet?.rows ?? []}
      header={false}
      label={`Sheet ${sheet?.name ?? ''}`}
      toolbar={sheets.length > 1 ? <Segmented size="small" aria-label="Sheets" value={active} onChange={(v) => setActive(Number(v))} options={sheets.map((s, i) => ({ value: i, label: s.name }))} /> : <Typography.Text type="secondary">{sheet?.name}</Typography.Text>}
    />
  )
}

/** R5.6: CSV and TSV in a virtualized table (papaparse, MIT). */
export function CsvView({ text, name }: { text: string; name: string }) {
  const [rows, setRows] = useState<string[][] | null>(null)
  useEffect(() => {
    let alive = true
    import('papaparse').then(({ default: Papa }) => {
      const r = Papa.parse<string[]>(text, { skipEmptyLines: true, delimiter: name.toLowerCase().endsWith('.tsv') ? '\t' : '' })
      if (alive) setRows(r.data)
    })
    return () => {
      alive = false
    }
  }, [text, name])
  if (!rows) return <Spin style={{ margin: 24 }} />
  return <GridView rows={rows} label={name} />
}

/** R5.6: plain text, one virtualized line per row. */
export function TextView({ text, name }: { text: string; name: string }) {
  const rows = useMemo(() => text.replace(/\r\n?/g, '\n').split('\n').map((l) => [l]), [text])
  return <GridView rows={rows} header={false} mono label={name} />
}
