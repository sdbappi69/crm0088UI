import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChartCard } from './ChartCard'
import { Columns } from './Columns'
import { Donut } from './Donut'
import { foldSlices, type DonutSlice } from './fold'
import { HBars } from './HBars'
import { Legend } from './Legend'
import { LineArea } from './LineArea'
import { Ring } from './Ring'
import { Sparkline } from './Sparkline'
import { trendText } from './trend'
import { slotColor } from './core'

let host: HTMLDivElement
let root: Root

beforeAll(() => {
  // antd's table and responsive helpers ask for ResizeObserver and matchMedia, which jsdom lacks.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
})
beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})
const render = (node: ReactNode) => act(() => root.render(<MemoryRouter>{node}</MemoryRouter>))
const svgLabel = () => host.querySelector('svg[role="img"]')?.getAttribute('aria-label')

describe('aria sentences built from the data', () => {
  it('Columns reads every category with its value and unit', () => {
    render(
      <Columns
        width={640}
        title="Documents received per week"
        unit="documents"
        categories={[
          { key: 'a', short: 'Dec 7', long: 'Week of Dec 7' },
          { key: 'b', short: 'Dec 14', long: 'Week of Dec 14' },
        ]}
        series={[
          { key: 'c', label: 'From clients', color: slotColor(1), values: [3, 0] },
          { key: 's', label: 'Staff uploads', color: slotColor(2), values: [1, 2] },
        ]}
      />,
    )
    expect(svgLabel()).toBe('Documents received per week: Week of Dec 7 4, Week of Dec 14 2 documents.')
    expect(host.querySelector('figure > figcaption')?.textContent).toBe(svgLabel())
    // Stacked: two segments in the first column, one in the second; value labels above columns.
    expect(host.querySelectorAll('.app-chart-bar')).toHaveLength(3)
    expect([...host.querySelectorAll('.app-chart-value')].map((t) => t.textContent)).toEqual(['4', '2'])
    // One focusable target per column, named with the values.
    const hits = host.querySelectorAll('button.app-chart-hit')
    expect(hits).toHaveLength(2)
    expect(hits[0].getAttribute('aria-label')).toBe('Week of Dec 7: 4 documents (From clients 3, Staff uploads 1)')
  })

  it('HBars reads the rows and makes each row a link', () => {
    render(
      <HBars
        width={600}
        title="Open engagements by stage"
        unit="engagements"
        rows={[
          { key: 'i', label: 'Intake', text: 'Intake', href: '/engagements?status=NOT_STARTED', segments: [{ key: 'i', label: 'Engagements', value: 6, color: 'var(--app-chart-ord-1)' }] },
          { key: 'p', label: 'Preparing', text: 'Preparing', href: '/engagements?status=IN_PROGRESS', segments: [{ key: 'p', label: 'Engagements', value: 9, color: 'var(--app-chart-ord-2)' }] },
        ]}
      />,
    )
    expect(svgLabel()).toBe('Open engagements by stage: Intake 6, Preparing 9 engagements.')
    const links = [...host.querySelectorAll('a.app-chart-hit')]
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/engagements?status=NOT_STARTED', '/engagements?status=IN_PROGRESS'])
  })

  it('LineArea reads each series with its total and the last week', () => {
    render(
      <LineArea
        width={700}
        title="Throughput"
        labels={[
          { short: 'Dec 7', long: 'Dec 7' },
          { short: 'Dec 14', long: 'Dec 14' },
        ]}
        series={[
          { key: 'o', label: 'Opened', color: slotColor(1), values: [2, 3] },
          { key: 'c', label: 'Completed', color: slotColor(2), values: [1, 0] },
        ]}
      />,
    )
    expect(svgLabel()).toBe('Throughput. Opened: 5 in total, 3 in the week of Dec 14; Completed: 1 in total, 0 in the week of Dec 14.')
    expect(host.querySelectorAll('.app-chart-line')).toHaveLength(2)
    // The gradient area sits under the first series only.
    expect(host.querySelectorAll('.app-chart-area')).toHaveLength(1)
  })

  it('Ring reads the percent and its detail', () => {
    render(<Ring value={41 / 47} title="Tasks completed on time" detail="41 of 47 tasks on time" />)
    expect(svgLabel()).toBe('Tasks completed on time: 87%, 41 of 47 tasks on time.')
  })
})

describe('Donut and the Other slice', () => {
  const slice = (key: string, value: number, slot: number | null): DonutSlice => ({ key, label: key, value, color: slot ? slotColor(slot as 1) : null })

  it('keeps the five largest colored slices in entity order and folds the rest into Other', () => {
    const out = foldSlices([slice('a', 1, 1), slice('b', 9, 2), slice('c', 3, 3), slice('d', 4, 4), slice('e', 5, 5), slice('f', 6, 6), slice('g', 2, null)])
    expect(out.map((s) => s.key)).toEqual(['b', 'c', 'd', 'e', 'f', 'other'])
    expect(out.at(-1)).toMatchObject({ label: 'Other', value: 3, color: 'var(--app-chart-other)' })
    expect(out.at(-1)!.detail!.map((d) => d.key)).toEqual(['a', 'g'])
  })
  it('drops zero slices and adds no Other when nothing is left over', () => {
    expect(foldSlices([slice('a', 0, 1), slice('b', 2, 2)]).map((s) => s.key)).toEqual(['b'])
  })
  it('a slice keeps its color when another one disappears (color by entity, not rank)', () => {
    const before = foldSlices([slice('a', 5, 1), slice('b', 3, 2), slice('c', 1, 3)])
    const after = foldSlices([slice('a', 0, 1), slice('b', 3, 2), slice('c', 1, 3)])
    expect(after.find((s) => s.key === 'b')!.color).toBe(before.find((s) => s.key === 'b')!.color)
    expect(after.find((s) => s.key === 'c')!.color).toBe('var(--app-chart-3)')
  })
  it('renders Other in the legend with count and percent', () => {
    render(<Donut title="Service mix" unit="engagements" centerLabel="open" max={1} slices={[slice('Tax', 3, 1), slice('Books', 1, 2)]} />)
    expect(svgLabel()).toBe('Service mix: Tax 3 (75%), Other 1 (25%). 4 engagements in total.')
    expect(host.querySelector('.app-donut-legend')?.textContent).toContain('Other1 engagements,25%')
  })
})

describe('ChartCard states and the Chart | Table switch', () => {
  const table = { rowKey: 'k', rows: [{ k: 'a', name: 'Intake', n: 6 }], columns: [{ title: 'Phase', dataIndex: 'name' }, { title: 'Count', dataIndex: 'n' }] }

  it('shows the chart, then the same data as a table', () => {
    render(
      <ChartCard id="t1" title="Pipeline" shape="bars" emptyTitle="Nothing" table={table}>
        <p className="the-chart">chart</p>
      </ChartCard>,
    )
    expect(host.querySelector('section')?.getAttribute('aria-labelledby')).toBe('t1')
    expect(host.querySelector('h2#t1')?.textContent).toBe('Pipeline')
    expect(host.querySelector('.the-chart')).not.toBeNull()
    const tableOption = [...host.querySelectorAll('.ant-segmented-item')].find((x) => x.textContent === 'Table')!
    act(() => (tableOption.querySelector('input') as HTMLInputElement).click())
    expect(host.querySelector('.the-chart')).toBeNull()
    expect(host.querySelector('.app-chart-table table')?.textContent).toContain('Intake')
  })
  it('shows the empty state with its sentence instead of the chart', () => {
    render(
      <ChartCard id="t2" title="On time" shape="ring" empty emptyTitle="No completed tasks with due dates yet" table={table}>
        <p className="the-chart">chart</p>
      </ChartCard>,
    )
    expect(host.textContent).toContain('No completed tasks with due dates yet')
    expect(host.querySelector('.the-chart')).toBeNull()
    expect(host.querySelector('.ant-segmented')).toBeNull()
  })
  it('shows a skeleton while loading and an inline retry on error', () => {
    render(
      <ChartCard id="t3" title="X" shape="columns" loading emptyTitle="-" table={table}>
        <p className="the-chart">chart</p>
      </ChartCard>,
    )
    expect(host.querySelector('section')?.getAttribute('aria-busy')).toBe('true')
    expect(host.querySelector('.app-chart-skel')).not.toBeNull()
    const retry = vi.fn()
    render(
      <ChartCard id="t3" title="X" shape="columns" error onRetry={retry} emptyTitle="-" table={table}>
        <p className="the-chart">chart</p>
      </ChartCard>,
    )
    const button = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Retry')!
    act(() => button.click())
    expect(retry).toHaveBeenCalledOnce()
  })
})

describe('Legend, Sparkline and the trend text', () => {
  it('has no legend for a single series', () => {
    render(<Legend items={[{ key: 'a', label: 'Due', color: slotColor(1) }]} />)
    expect(host.querySelector('.app-legend')).toBeNull()
    render(<Legend items={[{ key: 'a', label: 'A', color: slotColor(1), value: '3' }, { key: 'b', label: 'B', color: slotColor(2) }]} />)
    expect(host.querySelectorAll('.app-legend li')).toHaveLength(2)
  })
  it('draws the sparkline without d3 and describes the trend', () => {
    render(<Sparkline values={[3, 4, 7]} />)
    expect(host.querySelector('svg.app-sparkline path')?.getAttribute('d')).toMatch(/^M3\.0,/)
    expect(trendText([3, 5, 7])).toBe('3 week trend, up from 3 to 7')
    expect(trendText([4, 2])).toBe('2 week trend, down from 4 to 2')
    expect(trendText([4, 4])).toBe('2 week trend, flat at 4')
  })
})
