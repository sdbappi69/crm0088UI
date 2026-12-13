import { brand } from '../config/brand'

/**
 * The logo: VITE_LOGO_URL when set, otherwise a rounded square in the brand color with the name's first letter.
 * The wordmark is the app name (VITE_APP_NAME).
 */
export function LogoMark({ size = 32 }: { size?: number }) {
  if (brand.logoUrl) {
    return <img src={brand.logoUrl} width={size} height={size} alt={brand.name} style={{ flex: 'none', display: 'block', objectFit: 'contain' }} />
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label={brand.name} style={{ flex: 'none', display: 'block' }}>
      <rect x="2" y="2" width="44" height="44" rx="13" fill={brand.color} />
      <text x="24" y="33" textAnchor="middle" fontSize="26" fontWeight="700" fill="#fff" fontFamily="'Inter Variable', Inter, sans-serif">
        {brand.name.charAt(0).toUpperCase()}
      </text>
    </svg>
  )
}

export function Logo({ size = 32, showText = true, textSize }: { size?: number; showText?: boolean; textSize?: number }) {
  const fs = textSize ?? Math.round(size * 0.58)
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: Math.round(size * 0.32), lineHeight: 1 }}>
      <LogoMark size={size} />
      {showText && (
        <span className="p-wordmark" style={{ fontSize: fs }}>
          {brand.name}
        </span>
      )}
    </span>
  )
}
