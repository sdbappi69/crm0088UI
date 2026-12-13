import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { brand } from './config/brand'

// Branding from VITE_APP_NAME (src/config/brand.ts). Colors and fonts come from src/theme (ThemeProvider).
document.title = brand.name

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
