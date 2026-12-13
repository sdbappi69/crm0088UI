import type { HTMLAttributes, ReactNode } from 'react'
import { toneOf, type StatusKind } from '../../theme/statusTones'
import type { Tone } from '../../theme/tokens'

type Props = HTMLAttributes<HTMLSpanElement> & { children: ReactNode } & ({ kind: StatusKind; status: string; tone?: never } | { tone: Tone; kind?: never; status?: never })

/** A pill with a 6 px dot and a label; the tone comes from src/theme/statusTones.ts (or is given). */
export function StatusTag({ kind, status, tone, children, className, ...rest }: Props) {
  const t = tone ?? toneOf(kind!, status!)
  return (
    <span className={`app-status app-tone-${t}${className ? ` ${className}` : ''}`} {...rest}>
      {children}
    </span>
  )
}
