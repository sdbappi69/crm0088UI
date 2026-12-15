/** "12 week trend, up from 3 to 7" (or down, or flat at 4). */
export function trendText(values: readonly number[]): string {
  if (values.length < 2) return ''
  const first = values[0]
  const last = values[values.length - 1]
  const n = values.length
  if (first === last) return `${n} week trend, flat at ${first}`
  return `${n} week trend, ${last > first ? 'up' : 'down'} from ${first} to ${last}`
}
