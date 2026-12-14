/**
 * The chart kit: hand-built SVG on d3-scale, d3-shape and d3-array, colored only through var(--app-chart-*). Import it
 * from lazy pages only (it keeps d3 out of the main chunk). StatCard imports Sparkline directly: it has no d3.
 */
export { ChartCard, type ChartShape } from './ChartCard'
export { ChartTooltip } from './ChartTooltip'
export { Columns, type ColumnCategory } from './Columns'
export { Donut } from './Donut'
export { foldSlices, type DonutSlice } from './fold'
export { HBars, type HBarRow } from './HBars'
export { Legend, type LegendItem } from './Legend'
export { LineArea } from './LineArea'
export { Ring } from './Ring'
export { Sparkline } from './Sparkline'
export { trendText } from './trend'
export { ordColor, slotColor, useChartSize, type Series, type Slot, type TipRow } from './core'
