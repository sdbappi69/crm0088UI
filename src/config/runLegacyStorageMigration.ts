/**
 * Imported FIRST by main.tsx. ES modules run their imports before their own body, so a call inside main.tsx would
 * come after App and its whole module graph were loaded; this import runs the migration before any of them.
 */
import { migrateLegacyStorage } from './migrateLegacyStorage'

migrateLegacyStorage()
