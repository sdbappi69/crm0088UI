import { avatarTones } from '../../theme/tokens'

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
