import { describe, expect, it } from 'vitest'
import { findInRows, findInText, splitMatches, step } from './find'
import { previewKind } from './kind'

describe('find in CSV and spreadsheet rows', () => {
  const rows = [['Name', 'Amount'], ['W-2 Acme', '1200'], ['1099-INT bank', 'acme refund']]
  it('finds cells case-insensitively in reading order', () => {
    expect(findInRows(rows, 'ACME')).toEqual([{ row: 1, col: 0 }, { row: 2, col: 1 }])
  })
  it('ignores blank terms and returns nothing when absent', () => {
    expect(findInRows(rows, '  ')).toEqual([])
    expect(findInRows(rows, 'zzz')).toEqual([])
  })
  it('matches numbers as text', () => {
    expect(findInRows([[1200, null, undefined]], '120')).toEqual([{ row: 0, col: 0 }])
  })
})

describe('find in text', () => {
  it('returns every offset without overlaps', () => {
    expect(findInText('aaaa', 'aa')).toEqual([0, 2])
    expect(findInText('Tax tax TAX', 'tax')).toEqual([0, 4, 8])
  })
  it('splits text for highlighting and keeps the original case', () => {
    expect(splitMatches('Form W-2 and w-2c', 'w-2')).toEqual([
      { text: 'Form ', hit: false },
      { text: 'W-2', hit: true },
      { text: ' and ', hit: false },
      { text: 'w-2', hit: true },
      { text: 'c', hit: false },
    ])
  })
  it('steps through matches and wraps around', () => {
    expect(step(-1, 3, 1)).toBe(0)
    expect(step(2, 3, 1)).toBe(0)
    expect(step(0, 3, -1)).toBe(2)
    expect(step(-1, 0, 1)).toBe(-1)
  })
})

describe('preview kind', () => {
  it('previews modern formats and keeps legacy Office download only', () => {
    expect(previewKind('Return 2025.PDF')).toBe('pdf')
    expect(previewKind('scan.jpeg')).toBe('image')
    expect(previewKind('ledger.csv')).toBe('csv')
    expect(previewKind('letter.docx')).toBe('docx')
    expect(previewKind('book.xlsx')).toBe('xlsx')
    expect(previewKind('old.doc')).toBe('legacy')
    expect(previewKind('old.xls')).toBe('legacy')
    expect(previewKind('drawing.svg')).toBe('none')
    expect(previewKind('noext', 'application/pdf')).toBe('pdf')
  })
})
