import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import { usePrefs } from '../theme/PreferencesProvider'

dayjs.extend(relativeTime)

const num = new Intl.NumberFormat('en-US')

export const number = (n: number) => num.format(n)
export const fromNow = (iso: string) => dayjs(iso).fromNow()

export const titleCase = (s: string) => s.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

/** Date helpers that respect the user's date format preference. */
export function useFmt() {
  const { prefs } = usePrefs()
  return {
    date: (d?: string | null) => (d ? dayjs(d).format(prefs.dateFormat) : '-'),
    dateTime: (d?: string | null) => (d ? dayjs(d).format(`${prefs.dateFormat} h:mm A`) : '-'),
  }
}
