import { readFile } from 'node:fs/promises'
import type { Download, Page } from '@playwright/test'
import { PDFDict, PDFDocument, PDFName, PDFStream } from 'pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

/** All text of a PDF, as pdfjs getTextContent sees it (one line per page). */
export async function pdfText(bytes: Uint8Array): Promise<string> {
  const task = getDocument({ data: bytes.slice(), useSystemFonts: true })
  const doc = await task.promise
  const pages: string[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent()
    pages.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' '))
  }
  await task.destroy()
  return pages.join('\n')
}

/**
 * Every /Font resource in the file points at a real font dictionary. (pdfjs tolerates a missing one and still
 * extracts the text, but Acrobat and poppler show the value as blank.)
 */
export async function brokenFontRefs(bytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(bytes)
  let broken = 0
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    const dict = obj instanceof PDFStream ? obj.dict : obj instanceof PDFDict ? obj : null
    const res = dict?.lookup(PDFName.of('Resources'))
    const fonts = res instanceof PDFDict ? res.lookup(PDFName.of('Font')) : undefined
    if (fonts === undefined) continue
    if (!(fonts instanceof PDFDict)) {
      broken++
      continue
    }
    for (const [, ref] of fonts.entries()) if (!(doc.context.lookup(ref) instanceof PDFDict)) broken++
  }
  return broken
}

export const pageCount = async (bytes: Uint8Array) => (await PDFDocument.load(bytes)).getPageCount()

export async function downloadBytes(page: Page, click: () => Promise<unknown>): Promise<{ bytes: Uint8Array; name: string; download: Download }> {
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), click()])
  return { bytes: new Uint8Array(await readFile((await download.path())!)), name: download.suggestedFilename(), download }
}

/** Records the MIME type of every Blob turned into an object URL (Download and Print use blob URLs). */
export async function recordBlobTypes(page: Page) {
  await page.addInitScript(() => {
    const w = window as Window & { __blobTypes?: string[] }
    w.__blobTypes = []
    const orig = URL.createObjectURL.bind(URL)
    URL.createObjectURL = (obj: Blob | MediaSource) => {
      if (obj instanceof Blob) w.__blobTypes!.push(obj.type)
      return orig(obj)
    }
  })
}
export const blobTypes = (page: Page) => page.evaluate(() => (window as Window & { __blobTypes?: string[] }).__blobTypes ?? [])
