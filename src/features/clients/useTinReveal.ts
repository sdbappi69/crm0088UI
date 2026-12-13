import { useCallback, useEffect, useRef, useState } from 'react'
import { REVEAL_MS } from './tin'

/**
 * Holds a revealed TIN for REVEAL_MS, then forgets it. `secondsLeft` counts down for the UI. The value lives only
 * in this hook's state, never in the query cache.
 */
export function useTinReveal(load: () => Promise<{ value: string }>) {
  const [value, setValue] = useState<string | null>(null)
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [busy, setBusy] = useState(false)
  const until = useRef(0)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  const hide = useCallback(() => {
    if (timer.current) clearInterval(timer.current)
    timer.current = null
    setValue(null)
    setSecondsLeft(0)
  }, [])

  useEffect(() => hide, [hide])

  const reveal = useCallback(async () => {
    setBusy(true)
    try {
      const r = await load()
      setValue(r.value)
      until.current = Date.now() + REVEAL_MS
      setSecondsLeft(Math.ceil(REVEAL_MS / 1000))
      if (timer.current) clearInterval(timer.current)
      timer.current = setInterval(() => {
        const left = until.current - Date.now()
        if (left <= 0) hide()
        else setSecondsLeft(Math.ceil(left / 1000))
      }, 250)
    } finally {
      setBusy(false)
    }
  }, [load, hide])

  return { value, secondsLeft, busy, reveal, hide }
}
