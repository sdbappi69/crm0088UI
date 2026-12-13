/** How a file is previewed (R5). Legacy Office formats are download only (D7). */
export type PreviewKind = 'pdf' | 'image' | 'text' | 'csv' | 'docx' | 'xlsx' | 'legacy' | 'none'

const EXT: Record<string, PreviewKind> = {
  pdf: 'pdf',
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', bmp: 'image', svg: 'none',
  txt: 'text', md: 'text', log: 'text', json: 'text', xml: 'text',
  csv: 'csv', tsv: 'csv',
  docx: 'docx',
  xlsx: 'xlsx', xlsm: 'xlsx',
  doc: 'legacy', xls: 'legacy',
}

export const extOf = (name: string) => (name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '')

export function previewKind(name: string, contentType = ''): PreviewKind {
  const byExt = EXT[extOf(name)]
  if (byExt) return byExt
  if (contentType === 'application/pdf') return 'pdf'
  if (contentType.startsWith('image/') && contentType !== 'image/svg+xml') return 'image'
  if (contentType === 'text/csv') return 'csv'
  if (contentType.startsWith('text/')) return 'text'
  return 'none'
}
