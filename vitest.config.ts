import { defineConfig } from 'vitest/config'

// Unit tests: src/**/*.test.ts and *.test.tsx. Playwright e2e tests live in e2e/ and run with npm run test:e2e.
export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    globals: false,
  },
})
