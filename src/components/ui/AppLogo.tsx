import { brand } from '../../config/brand'
import { initials } from './avatarTone'
import { BrandMark } from './BrandMark'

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

/** Splits "CRM0088" into letters and the trailing figures, which the wordmark sets lighter. */
function Wordmark({ name }: { name: string }) {
  const m = name.match(/^(.*?[^\d\s])(\d+)$/)
  if (!m) return <span className="app-wordmark">{name}</span>
  return (
    <span className="app-wordmark">
      {m[1]}
      <span className="app-wordmark-figures">{m[2]}</span>
    </span>
  )
}

/**
 * The logo. For the app itself (no logo URL), the CRM0088 mark on the gradient tile; for a firm, its logo image or
 * its initials on the tile. Plus the name in the wordmark style.
 */
export function AppLogo({ name = brand.name, logoUrl = brand.logoUrl, size = 'md', showName = true, white, className }: Props) {
  const isApp = name === brand.name
  return (
    <span className={`app-logo app-logo-${size}${white ? ' app-logo-white' : ''}${className ? ` ${className}` : ''}`}>
      {logoUrl ? (
        <img className="app-logo-img" src={logoUrl} alt={showName ? '' : name} />
      ) : (
        <span className="app-logo-tile" role={showName ? undefined : 'img'} aria-label={showName ? undefined : name} aria-hidden={showName || undefined}>
          {isApp ? <BrandMark className="app-logo-mark" /> : initials(name)}
        </span>
      )}
      {showName && (isApp ? <Wordmark name={name} /> : <span className="app-wordmark">{name}</span>)}
    </span>
  )
}
