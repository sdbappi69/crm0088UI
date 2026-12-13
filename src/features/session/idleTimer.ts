/**
 * Idle timeout (R14.4). After timeout minus warnBefore of no activity the warning starts (a countdown); at zero
 * onTimeout runs once. While the warning shows, passive activity (mouse moves) does not cancel it: the user must
 * choose "Stay signed in" (stay()). Uses Date.now and setInterval, so tests drive it with fake timers.
 */
export interface IdleTimerOptions {
  timeoutMs: number
  warnBeforeMs: number
  onWarn: (remainingMs: number) => void
  onTimeout: () => void
  /** Called when activity ends the warning (stay). */
  onReset?: () => void
  tickMs?: number
}

export class IdleTimer {
  private last = Date.now()
  private timer: ReturnType<typeof setInterval> | null = null
  private warning = false
  private done = false
  private opts: IdleTimerOptions

  constructor(opts: IdleTimerOptions) {
    this.opts = opts
  }

  start() {
    this.stop()
    this.done = false
    this.warning = false
    this.last = Date.now()
    this.timer = setInterval(() => this.check(), this.opts.tickMs ?? 1000)
  }

  stop() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  /** Activity from the user. Ignored during the warning; use stay() there. */
  activity() {
    if (this.warning || this.done) return
    this.last = Date.now()
  }

  /** "Stay signed in". */
  stay() {
    if (this.done) return
    this.last = Date.now()
    if (this.warning) {
      this.warning = false
      this.opts.onReset?.()
    }
  }

  get isWarning() {
    return this.warning
  }

  /** Runs on every tick, and when the tab becomes visible again (timers may have been throttled). */
  check() {
    if (this.done) return
    const remaining = this.opts.timeoutMs - (Date.now() - this.last)
    if (remaining <= 0) {
      this.done = true
      this.warning = false
      this.stop()
      this.opts.onTimeout()
      return
    }
    if (remaining <= this.opts.warnBeforeMs) {
      this.warning = true
      this.opts.onWarn(remaining)
    }
  }
}
