// First: moves tax0088.* browser storage to crm0088.* before any module below reads storage.
import './config/runLegacyStorageMigration'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { brand } from './config/brand'
import { startA11yPatches } from './theme/a11yPatches'

// Branding from VITE_APP_NAME (src/config/brand.ts). Colors and fonts come from src/theme (ThemeProvider).
document.title = brand.name

startA11yPatches()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
