import { Tooltip } from 'antd'
import { avatarTones } from '../../theme/tokens'

type Size = 'sm' | 'md' | 'lg' | 'xl'

/** Stable tone index for an id (FNV-1a hash), so a person keeps their color everywhere. */
export function avatarToneIndex(id: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0) % avatarTones.light.length
}

export function initials(name: string): string {
  const words = name.replace(/\(.*?\)/g, '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return '?'
  return ((words[0][0] ?? '') + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase()
}

interface Props {
  id: string
  name: string
  size?: Size
  /** Announce the name (role img). Leave off when the name is printed next to the avatar. */
  labelled?: boolean
  className?: string
}

/** Initials in a circle, tone picked by the user's id. */
export function UserAvatar({ id, name, size = 'md', labelled, className }: Props) {
  return (
    <span
      className={`app-avatar app-avatar-${size} app-avatar-tone-${avatarToneIndex(id)}${className ? ` ${className}` : ''}`}
      {...(labelled ? { role: 'img', 'aria-label': name } : { 'aria-hidden': true })}
    >
      {initials(name)}
    </span>
  )
}

/** Overlapping avatars with "+N" for the rest. */
export function AvatarStack({ people, max = 4, size = 'sm', label = 'Assigned' }: { people: { id: string; name: string }[]; max?: number; size?: Size; label?: string }) {
  if (!people.length) return null
  const shown = people.slice(0, max)
  const rest = people.length - shown.length
  return (
    <span className="app-avatar-stack" role="group" aria-label={`${label}: ${people.map((p) => p.name).join(', ')}`}>
      {shown.map((p) => (
        <Tooltip key={p.id} title={p.name}>
          <span><UserAvatar id={p.id} name={p.name} size={size} /></span>
        </Tooltip>
      ))}
      {rest > 0 && <span className={`app-avatar app-avatar-${size} app-avatar-more`} aria-hidden>+{rest}</span>}
    </span>
  )
}
