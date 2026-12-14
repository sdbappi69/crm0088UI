import type { HTMLAttributes, ReactNode } from 'react'
import { toneOf, type StatusKind } from '../../theme/statusTones'
import type { Tone } from '../../theme/tokens'

type Props = HTMLAttributes<HTMLSpanElement> & { children: ReactNode; /** Replaces the dot. */ icon?: ReactNode } & ({ kind: StatusKind; status: string; tone?: never } | { tone: Tone; kind?: never; status?: never })

/** A pill with a 6 px dot and a label; the tone comes from src/theme/statusTones.ts (or is given). */
export function StatusTag({ kind, status, tone, children, className, icon, ...rest }: Props) {
  const t = tone ?? toneOf(kind!, status!)
  return (
    <span className={`app-status app-tone-${t}${icon ? ' app-status-icon' : ''}${className ? ` ${className}` : ''}`} {...rest}>
      {icon && <span aria-hidden>{icon}</span>}
      {children}
    </span>
  )
}
