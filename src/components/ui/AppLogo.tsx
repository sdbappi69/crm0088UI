import { brand } from '../../config/brand'
import { initials } from './avatarTone'

interface Props {
  /** Firm or app name; defaults to VITE_APP_NAME. */
  name?: string
  logoUrl?: string | null
  size?: 'sm' | 'md'
  showName?: boolean
  /** White variant for the gradient panel. */
  white?: boolean
  className?: string
}

/** The firm logo when set, otherwise a gradient tile with the initials, plus the name in the wordmark style. */
export function AppLogo({ name = brand.name, logoUrl = brand.logoUrl, size = 'md', showName = true, white, className }: Props) {
  return (
    <span className={`app-logo app-logo-${size}${white ? ' app-logo-white' : ''}${className ? ` ${className}` : ''}`}>
      {logoUrl ? (
        <img className="app-logo-img" src={logoUrl} alt={showName ? '' : name} />
      ) : (
        <span className="app-logo-tile" role={showName ? undefined : 'img'} aria-label={showName ? undefined : name} aria-hidden={showName || undefined}>
          {initials(name)}
        </span>
      )}
      {showName && <span className="app-wordmark">{name}</span>}
    </span>
  )
}
