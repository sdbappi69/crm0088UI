import { CheckCircleOutlined, ProjectOutlined } from '@ant-design/icons'
import { ChartCard, Columns, Donut, HBars, Legend, LineArea, Ring, Sparkline, ordColor, slotColor, type Series } from '../components/charts'
import { StatCard } from '../components/ui/StatCard'
import { UserAvatar } from '../components/ui/UserAvatar'
import { contrastRatio, toOklch } from '../theme/contrast'
import { chart, type Mode } from '../theme/tokens'
import { SAMPLE_COMPLETED, SAMPLE_DAYS, SAMPLE_DOCS, SAMPLE_ON_TIME, SAMPLE_OPENED, SAMPLE_PHASES, SAMPLE_SERVICES, SAMPLE_TASKS, SAMPLE_WEEKS, SAMPLE_WORKLOAD } from './sampleChartData'

const HUES = ['teal', 'blue', 'orange', 'magenta', 'gold', 'violet']
const VALIDATION: Record<Mode, string> = {
  light: 'Worst adjacent Delta E: 16.7 protan/deutan (target 8), 17.9 normal vision (floor 15). Gold is 2.95:1 on white: relief rule (value labels or the table view).',
  dark: 'Worst adjacent Delta E: 13.8 protan/deutan (target 8), 16.4 normal vision (floor 15). Every slot at least 3:1 on the dark surface.',
}
const weekLabels = SAMPLE_WEEKS.map((d) => {
  const [, m, day] = d.split('-').map(Number)
  const short = `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${day}`
  return { short, long: `Week of ${short}` }
})
const Sample = () => <span className="p-sg-sample">Sample data</span>

/** The palette of one mode with its live numbers (contrast on that mode's chart surface, OKLCH L and C). */
function Palette({ mode }: { mode: Mode }) {
  const c = chart[mode]
  const swatch = (hex: string, label: string) => {
    const [L, C] = toOklch(hex)
    return (
      <li key={label + hex}>
        <span className="p-sg-chart-chip" style={{ ['--sw' as string]: hex }} />
        <span className="app-cell-stack">
          <code className="app-small">{label}</code>
          <span className="app-small app-muted tabular">
            {hex} · {contrastRatio(hex, c.surface).toFixed(2)}:1 · L {L.toFixed(2)} C {C.toFixed(2)}
          </span>
        </span>
      </li>
    )
  }
  return (
    <div className="p-sg-chart-palette">
      <h3 className="app-h3">{mode === 'light' ? 'Light' : 'Dark'} (on {c.surface})</h3>
      <ul>{c.categorical.map((hex, i) => swatch(hex, `--app-chart-${i + 1} ${HUES[i]}`))}</ul>
      <p className="app-small app-muted">{VALIDATION[mode]}</p>
      <h3 className="app-h3">Ordinal ramp (step 1 = earliest phase)</h3>
      <div className="p-sg-ramp">
        {c.ordinal.map((hex, i) => (
          <span key={hex} style={{ ['--sw' as string]: hex }} title={`--app-chart-ord-${i + 1} ${hex}`} />
        ))}
      </div>
      <ul>{[swatch(c.other, '--app-chart-other'), swatch(c.grid, '--app-chart-grid'), swatch(c.axis, '--app-chart-axis')]}</ul>
    </div>
  )
}

/** Development only: the chart palette and every chart component, on clearly labeled sample data. */
export function ChartsGuide() {
  const throughput: Series[] = [
    { key: 'o', label: 'Opened', color: slotColor(1), values: SAMPLE_OPENED },
    { key: 'c', label: 'Completed', color: slotColor(2), values: SAMPLE_COMPLETED },
    { key: 't', label: 'Tasks completed', color: slotColor(3), values: SAMPLE_TASKS, dashed: true },
  ]
  const docs: Series[] = [
    { key: 'c', label: 'From clients', color: slotColor(1), values: SAMPLE_DOCS.CLIENT },
    { key: 's', label: 'Staff uploads', color: slotColor(2), values: SAMPLE_DOCS.STAFF },
    { key: 'y', label: 'System', color: slotColor(3), values: SAMPLE_DOCS.SYSTEM },
  ]
  const weeks = weekLabels.map((l, i) => ({ key: SAMPLE_WEEKS[i], ...l }))
  const days = SAMPLE_DAYS.map((_, i) => ({ key: `d${i}`, short: i === 0 ? 'Today' : ['Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon'][(i - 1) % 7], short2: `Dec ${14 + i}`, long: `Day ${i + 1}`, today: i === 0, weekend: i % 7 === 5 || i % 7 === 6 }))
  const phases = ['Intake', 'Preparing', 'Waiting on client', 'Review', 'Finalizing', 'Completed (range)']
  const table = { rowKey: 'k', rows: [{ k: 'a', label: 'Sample row', value: 1 }], columns: [{ title: 'Label', dataIndex: 'label' }, { title: 'Value', dataIndex: 'value' }] }
  return (
    <>
      <h2 className="app-h2 p-sg-h">Charts</h2>
      <p className="app-muted">
        Colors come only from --app-chart-* (tokens.ts chart). Categorical slots follow the entity in a fixed order, never the rank. Status meaning (overdue, late) uses the danger and warning tones with an icon, never a slot.
      </p>
      <div className="p-sg-chart-palettes">
        <Palette mode="light" />
        <Palette mode="dark" />
      </div>

      <h3 className="app-h3 p-sg-h">Stat cards with accents and trends <Sample /></h3>
      <div className="dash-tiles">
        <StatCard featured label="Open engagements" value={42} icon={<ProjectOutlined />} trend={SAMPLE_OPENED} />
        {([1, 2, 3, 4, 5, 6] as const).map((a) => (
          <StatCard key={a} label={`Accent ${a} (${HUES[a - 1]})`} value={a * 3} icon={<CheckCircleOutlined />} accent={a} trend={a === 2 ? SAMPLE_COMPLETED : undefined} />
        ))}
        <StatCard label="Overdue (tone wins)" value={3} tone="danger" accent={3} icon={<CheckCircleOutlined />} />
      </div>
      <p className="app-small app-muted">
        Sparkline alone: <Sparkline values={SAMPLE_TASKS} />
      </p>

      <div className="dash-grid p-sg-charts">
        <ChartCard className="dash-w8 dash-t1" id="sg-line" title="LineArea" subtitle="Sample data, 12 weeks" shape="line" emptyTitle="-" table={table} legend={<Legend items={throughput.map((s) => ({ key: s.key, label: s.label, color: s.color, dashed: s.dashed }))} />}>
          <LineArea labels={weekLabels} series={throughput} title="Sample throughput" />
        </ChartCard>
        <ChartCard className="dash-w4 dash-t1" id="sg-ring" title="Ring" subtitle="Sample data" shape="ring" emptyTitle="-" table={table}>
          <Ring value={SAMPLE_ON_TIME.onTime / (SAMPLE_ON_TIME.onTime + SAMPLE_ON_TIME.late)} title="Sample on time" detail="41 of 47 tasks on time" />
        </ChartCard>
        <ChartCard className="dash-w7 dash-t2" id="sg-hbars" title="HBars, ordinal" subtitle="Sample data" shape="bars" emptyTitle="-" table={table}>
          <HBars title="Sample pipeline" unit="items" rows={phases.map((p, i) => ({ key: p, label: p, text: p, segments: [{ key: p, label: 'Items', value: SAMPLE_PHASES[i], color: ordColor(i + 1) }] }))} />
        </ChartCard>
        <ChartCard className="dash-w5 dash-t1" id="sg-donut" title="Donut, past 5 folds into Other" subtitle="Sample data" shape="donut" emptyTitle="-" table={table}>
          <Donut title="Sample service mix" unit="items" centerLabel="open items" slices={SAMPLE_SERVICES.map((s, i) => ({ ...s, color: i < 6 ? slotColor((i + 1) as 1) : null }))} />
        </ChartCard>
        <ChartCard className="dash-w8 dash-t1" id="sg-stacked" title="Columns, stacked" subtitle="Sample data" shape="columns" emptyTitle="-" table={table} legend={<Legend items={docs.map((s) => ({ key: s.key, label: s.label, color: s.color }))} />}>
          <Columns categories={weeks} series={docs} title="Sample documents" unit="documents" />
        </ChartCard>
        <ChartCard className="dash-w4 dash-t1" id="sg-states" title="Empty state" shape="donut" empty emptyTitle="No completed tasks with due dates yet" emptyText="A helpful sentence about what fills this chart." table={table}>
          {null}
        </ChartCard>
        <ChartCard className="dash-w8 dash-t1" id="sg-days" title="Columns, days with today and weekends" subtitle="Sample data" shape="columns" emptyTitle="-" table={table}>
          <Columns categories={days} series={[{ key: 'd', label: 'Due', color: slotColor(1), values: SAMPLE_DAYS }]} title="Sample deadlines" unit="tasks due" minStep={30} />
        </ChartCard>
        <ChartCard className="dash-w4 dash-t1 p-sg-static" id="sg-loading" title="Loading and error" shape="columns" loading emptyTitle="-" table={table}>
          {null}
        </ChartCard>
        <ChartCard className="dash-w12 dash-t2" id="sg-stack-h" title="HBars, stacked with a trailing badge" subtitle="Sample data" shape="bars" emptyTitle="-" table={table} legend={<Legend items={['Assigned', 'In progress', 'Awaiting review', 'Other open'].map((l, i) => ({ key: l, label: l, color: slotColor((i + 1) as 1) }))} />}>
          <HBars
            title="Sample workload"
            unit="open tasks"
            rows={SAMPLE_WORKLOAD.map((w) => ({
              key: w.name,
              label: (
                <>
                  <UserAvatar id={w.name} name={w.name} size="sm" />
                  <span>{w.name}</span>
                </>
              ),
              text: w.name,
              segments: w.parts.map((v, i) => ({ key: String(i), label: ['Assigned', 'In progress', 'Awaiting review', 'Other open'][i], value: v, color: slotColor((i + 1) as 1) })),
              trailing: w.overdue ? <span className="dash-overdue">{w.overdue}</span> : null,
              trailingText: w.overdue ? `${w.overdue} overdue` : undefined,
            }))}
          />
        </ChartCard>
        <ChartCard className="dash-w12 dash-t2" id="sg-error" title="Error state" shape="line" error onRetry={() => undefined} emptyTitle="-" table={table}>
          {null}
        </ChartCard>
      </div>
    </>
  )
}
