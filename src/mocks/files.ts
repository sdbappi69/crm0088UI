/**
 * File bytes for the mock server: a blob store (memory, backed by IndexedDB in the browser) and generators for the
 * seeded sample files, so every viewer (PDF, image, text, CSV, Word, Excel) has something real to render.
 * Generators run on first read of a seeded version, which keeps seeding instant.
 */
import { idb } from './idb'
import { fixed } from '../theme/tokens'

const MOCK_PDF = fixed.mockPdf
import type { SeedFile } from './db'

const memory = new Map<string, Blob>()

export async function putBlob(key: string, blob: Blob) {
  memory.set(key, blob)
  await idb.put('blobs', key, blob)
}

export async function getBlob(key: string): Promise<Blob | undefined> {
  const m = memory.get(key)
  if (m) return m
  const stored = await idb.get<Blob>('blobs', key)
  if (stored) memory.set(key, stored)
  return stored
}

export async function deleteBlob(key: string) {
  memory.delete(key)
  await idb.del('blobs', key)
}

export function clearBlobMemory() {
  memory.clear()
}

export async function sha256Hex(data: Blob | ArrayBuffer | Uint8Array): Promise<string> {
  const buf = data instanceof Blob ? await data.arrayBuffer() : data
  const digest = await crypto.subtle.digest('SHA-256', buf as ArrayBuffer)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/* ---------- generators ---------- */

export const CONTENT_TYPES = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpeg: 'image/jpeg',
  text: 'text/plain',
  csv: 'text/csv',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  doc: 'application/msword',
  xls: 'application/vnd.ms-excel',
} as const

export function contentTypeOf(spec: SeedFile): string {
  return CONTENT_TYPES[spec.kind]
}

export async function generate(spec: SeedFile): Promise<Blob> {
  switch (spec.kind) {
    case 'pdf':
      return new Blob([await makePdf(spec.title, spec.lines, spec.pages ?? 1) as BlobPart], { type: CONTENT_TYPES.pdf })
    case 'png':
      return new Blob([await makePng(spec.label, spec.hue) as BlobPart], { type: CONTENT_TYPES.png })
    case 'text':
      return new Blob([spec.text], { type: CONTENT_TYPES.text })
    case 'csv':
      return new Blob([spec.rows.map((r) => r.map(csvCell).join(',')).join('\n')], { type: CONTENT_TYPES.csv })
    case 'xlsx':
      return new Blob([await makeXlsx(spec.sheets) as BlobPart], { type: CONTENT_TYPES.xlsx })
    case 'docx':
      return new Blob([await makeDocx(spec.title, spec.paragraphs) as BlobPart], { type: CONTENT_TYPES.docx })
  }
}

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)

export async function makePdf(title: string, lines: string[], pages = 1): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  doc.setTitle(title)
  for (let p = 0; p < pages; p++) {
    const page = doc.addPage([612, 792])
    page.drawRectangle({ x: 0, y: 742, width: 612, height: 50, color: rgb(...MOCK_PDF.band) })
    page.drawText(title, { x: 48, y: 760, size: 18, font: bold, color: rgb(...MOCK_PDF.white) })
    let y = 700
    for (const line of lines) {
      page.drawText(line, { x: 48, y, size: 12, font, color: rgb(...MOCK_PDF.body) })
      y -= 22
    }
    page.drawRectangle({ x: 48, y: 140, width: 220, height: 0.8, color: rgb(...MOCK_PDF.rule) })
    page.drawText('Signature', { x: 48, y: 126, size: 9, font, color: rgb(...MOCK_PDF.caption) })
    page.drawText(`Page ${p + 1} of ${pages}`, { x: 500, y: 40, size: 9, font, color: rgb(...MOCK_PDF.caption) })
  }
  return doc.save()
}

/* A small PNG encoder (RGB, zlib via CompressionStream) for sample "scanned" images. */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

async function deflate(raw: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate')
  const stream = new Blob([raw as BlobPart]).stream().pipeThrough(cs)
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

function hsl(h: number, s: number, l: number): [number, number, number] {
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
  }
  return [f(0), f(8), f(4)]
}

export async function makePng(label: string, hue: number, w = 480, h = 300): Promise<Uint8Array> {
  const raw = new Uint8Array((w * 3 + 1) * h)
  const band = hsl(hue, 0.55, 0.42)
  const paper: [number, number, number] = [250, 249, 245]
  const ink = hsl(hue, 0.2, 0.55)
  // A seed from the label, so each image looks a little different.
  let seed = [...label].reduce((s, c) => s + c.charCodeAt(0), 0)
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
  const rows: [number, number, number][] = []
  for (let i = 0; i < 9; i++) rows.push([70 + i * 24, 24 + Math.floor(rnd() * 40), 180 + Math.floor(rnd() * 240)])
  for (let y = 0; y < h; y++) {
    const off = y * (w * 3 + 1)
    raw[off] = 0
    for (let x = 0; x < w; x++) {
      let c = paper
      if (y < 44) c = band
      else if (x < 6 || x > w - 7 || y > h - 7) c = [210, 210, 205]
      else if (rows.some(([ry, x0, x1]) => y >= ry && y < ry + 8 && x >= x0 && x < x1)) c = ink
      raw.set(c, off + 1 + x * 3)
    }
  }
  const ihdr = new Uint8Array(13)
  const v = new DataView(ihdr.buffer)
  v.setUint32(0, w)
  v.setUint32(4, h)
  ihdr.set([8, 2, 0, 0, 0], 8)
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', await deflate(raw)), chunk('IEND', new Uint8Array())]
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}

export async function makeXlsx(sheets: { name: string; rows: (string | number)[][] }[]): Promise<Uint8Array> {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  for (const s of sheets) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(s.rows), s.name)
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export async function makeDocx(title: string, paragraphs: string[]): Promise<Uint8Array> {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  )
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  )
  const p = (text: string, bold = false, size = 22) =>
    `<w:p><w:r><w:rPr>${bold ? '<w:b/>' : ''}<w:sz w:val="${size}"/></w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${p(title, true, 32)}${paragraphs.map((t) => p(t)).join('')}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`,
  )
  return zip.generateAsync({ type: 'uint8array' })
}
