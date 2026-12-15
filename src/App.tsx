import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router'
import { PreferencesProvider } from './theme/PreferencesProvider'
import { PreferencesSync } from './theme/PreferencesSync'
import { ThemeProvider } from './theme/ThemeProvider'
import { AuthProvider } from './auth/AuthProvider'
import { router } from './router'
import { ApiError } from './api/http'
import { ApiStatusBanner } from './components/ApiStatusBanner'

/** 4xx (and 501) answers will not change on retry; only network and 5xx errors get one more try. */
const retry = (failureCount: number, error: unknown) =>
  !(error instanceof ApiError && error.status >= 400 && error.status < 500) && !(error instanceof ApiError && error.status === 501) && failureCount < 1

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry, refetchOnWindowFocus: false },
    mutations: { retry: false },
  },
})

// Dev only: lets e2e tests drive the cache (e2e/dashboard-refresh.spec.ts). Not present in production builds.
if ((import.meta.env.DEV || import.meta.env.VITE_E2E_HOOKS === 'true')) (window as Window & { __crm0088QueryClient?: QueryClient }).__crm0088QueryClient = queryClient

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <PreferencesProvider>
        <AuthProvider>
          <ThemeProvider>
            <PreferencesSync />
            <ApiStatusBanner />
            <RouterProvider router={router} />
          </ThemeProvider>
        </AuthProvider>
      </PreferencesProvider>
    </QueryClientProvider>
  )
}
