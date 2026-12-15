import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/fraunces/full.css'
import '@fontsource-variable/outfit'
import './global.css'
import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { App as AntApp, ConfigProvider, Empty } from 'antd'
import enUS from 'antd/locale/en_US'
import { useAuth } from '../auth/AuthProvider'
import { brand as appBrand } from '../config/brand'
import { EmptyState } from '../components/ui/EmptyState'
import { usePrefs } from './PreferencesProvider'
import { buildAntdTheme, componentClassNames } from './antdTheme'
import { resolveBrand } from './brandColors'
import { applyCssVars } from './cssVars'

/** Tables and lists get the EmptyState; dropdowns keep a small text. */
const renderEmpty = (component?: string) =>
  component === 'Table' || component === 'List' ? <EmptyState compact /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />

/** The brand color in effect: the signed-in user's firm branding, else VITE_BRAND_COLOR. */
export function useBrandColor(): string {
  const { me } = useAuth()
  return me?.firm?.branding?.brandColor || appBrand.color
}

const REDUCED_TRANSPARENCY = '(prefers-reduced-transparency: reduce)'

/** The system's Reduce transparency setting (false where the browser does not report it). */
function useSystemReducedTransparency() {
  const [on, setOn] = useState(() => window.matchMedia(REDUCED_TRANSPARENCY).matches)
  useEffect(() => {
    const mq = window.matchMedia(REDUCED_TRANSPARENCY)
    const onChange = (e: MediaQueryListEvent) => setOn(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return on
}

/**
 * Applies the Tidewater theme: antd ConfigProvider and App, the --app-* CSS variables on <html> and data-theme.
 * Mode comes from the user's preference (Light, Dark, System); the brand from the firm or the build.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { isDark, prefs } = usePrefs()
  const color = useBrandColor()
  const mode = isDark ? 'dark' : 'light'
  const brand = useMemo(() => resolveBrand(mode, color), [mode, color])
  const config = useMemo(() => buildAntdTheme(mode, color, { compact: prefs.compact }, brand), [mode, color, prefs.compact, brand])
  useLayoutEffect(() => applyCssVars(mode, brand), [mode, brand])
  // Glass falls back to solid surfaces when the user (Account > Appearance) or the system asks for it.
  const systemReduce = useSystemReducedTransparency()
  const reduce = !!prefs.reduceTransparency || systemReduce
  useLayoutEffect(() => {
    if (reduce) document.documentElement.setAttribute('data-transparency', 'reduce')
    else document.documentElement.removeAttribute('data-transparency')
  }, [reduce])
  return (
    <ConfigProvider theme={config} locale={enUS} renderEmpty={renderEmpty} {...componentClassNames}>
      <AntApp>{children}</AntApp>
    </ConfigProvider>
  )
}
