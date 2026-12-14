import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { Button, Tooltip } from 'antd'
import { CloseOutlined } from '@ant-design/icons'
import { PdfView } from '../../forms/PdfView'
import { moveBy, resizeBy, toPdfRect, type Box, type DraftField } from './placement'
import { FIELD_LABEL, SIGNER_COLORS } from './api'
const LETTER = { w: 612, h: 792 }

/**
 * Shows the PDF pages with every field drawn on top. Drag a field to move it, drag its corner to resize it.
 * Keyboard: focus a field and use the arrow keys (Shift for bigger steps); Delete removes it.
 */
export function FieldPlacer({ data, pages, fields, signerIds, onChange, selected, onSelect }: {
  data: Uint8Array
  pages: number
  fields: DraftField[]
  signerIds: string[]
  onChange: (f: DraftField[]) => void
  selected: string | null
  onSelect: (id: string | null) => void
}) {
  const latest = useRef(fields)
  useLayoutEffect(() => {
    latest.current = fields
  })
  const update = (id: string, b: Box) => onChange(latest.current.map((f) => (f.id === id ? { ...f, ...b } : f)))

  const drag = (e: React.PointerEvent, f: DraftField, mode: 'move' | 'resize') => {
    e.preventDefault()
    e.stopPropagation()
    onSelect(f.id)
    const paper = (e.currentTarget as HTMLElement).closest('.p-pdf-overlay') as HTMLElement
    const { width: pw, height: ph } = paper.getBoundingClientRect()
    const start = { x: e.clientX, y: e.clientY }
    const from: Box = { x: f.x, y: f.y, width: f.width, height: f.height }
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - start.x
      const dy = ev.clientY - start.y
      update(f.id, mode === 'move' ? moveBy(from, dx, dy, pw, ph) : resizeBy(from, dx, dy, pw, ph))
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const onKey = (e: React.KeyboardEvent, f: DraftField) => {
    const step = e.shiftKey ? 20 : 4
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (d) {
      e.preventDefault()
      update(f.id, moveBy(f, d[0], d[1], LETTER.w, LETTER.h))
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      onChange(fields.filter((x) => x.id !== f.id))
      onSelect(null)
    }
  }

  return (
    <PdfView
      data={data}
      pages={Array.from({ length: pages }, (_, i) => i)}
      label="Document to sign"
      overlay={(page, place) =>
        fields.filter((f) => f.page === page).map((f) => {
          const color = SIGNER_COLORS[Math.max(0, signerIds.indexOf(f.signerId)) % SIGNER_COLORS.length]
          return (
            <div
              key={f.id}
              role="button"
              tabIndex={0}
              aria-label={`${FIELD_LABEL[f.type]} field for signer ${signerIds.indexOf(f.signerId) + 1}, page ${page + 1}`}
              className={`p-sig-field${selected === f.id ? ' p-sig-field-selected' : ''}`}
              data-testid="sig-field"
              style={{ ...place(toPdfRect(f, LETTER.w, LETTER.h)), '--sig-color': color } as CSSProperties}
              onPointerDown={(e) => drag(e, f, 'move')}
              onKeyDown={(e) => onKey(e, f)}
              onFocus={() => onSelect(f.id)}
            >
              <span className="p-sig-field-label">{FIELD_LABEL[f.type]}{f.required ? '' : ' (optional)'}</span>
              <Tooltip title="Remove">
                <Button size="small" type="text" className="p-sig-field-x" icon={<CloseOutlined />} aria-label="Remove field" onPointerDown={(e) => e.stopPropagation()} onClick={() => { onChange(fields.filter((x) => x.id !== f.id)); onSelect(null) }} />
              </Tooltip>
              <span className="p-sig-field-resize" aria-hidden onPointerDown={(e) => drag(e, f, 'resize')} />
            </div>
          )
        })
      }
    />
  )
}
