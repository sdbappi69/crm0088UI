import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './styles/global.css'
import App from './App'
import { brand } from './config/brand'

// Branding from VITE_APP_NAME and VITE_BRAND_COLOR (src/config/brand.ts): the tab title and the CSS primary color.
document.title = brand.name
document.documentElement.style.setProperty('--brand-light', brand.color)
document.documentElement.style.setProperty('--brand-dark', brand.colorDark)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
