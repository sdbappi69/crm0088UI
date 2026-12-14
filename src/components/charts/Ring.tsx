import type { ReactNode } from 'react'

interface Props {
  /** Share from 0 to 1. */
  value: number
  title: string
  /** The sentence read out with the percent, for example "41 of 47 tasks on time". */
  detail: string
  size?: number
  children?: ReactNode
}

/**
 * A single-value radial meter: a track in the grid color, the value arc in slot 1 with a round cap, the percent in the
 * center in the KPI serif. Drawn with stroke-dasharray on a circle (no d3).
 */
export function Ring({ value, title, detail, size = 168, children }: Props) {
  const share = Math.min(1, Math.max(0, value))
  const percent = Math.round(share * 100)
  const stroke = 14
  const r = (size - stroke) / 2
  const sentence = `${title}: ${percent}%, ${detail}.`
  return (
    <figure className="app-chart app-ring">
      <figcaption className="p-sr-only">{sentence}</figcaption>
      <div className="app-ring-plot" style={{ width: size, height: size }}>
        <svg width={size} height={size} role="img" aria-label={sentence} className="app-chart-svg">
          <circle className="app-ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
          {percent > 0 && (
            <circle
              className="app-ring-value app-chart-mark"
              cx={size / 2}
              cy={size / 2}
              r={r}
              strokeWidth={stroke}
              pathLength={100}
              strokeDasharray={`${share * 100} 100`}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          )}
        </svg>
        <span className="app-ring-center" aria-hidden>
          {percent}
          <small>%</small>
        </span>
      </div>
      {children}
    </figure>
  )
}
