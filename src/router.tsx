import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter, Navigate, Outlet } from 'react-router'
import { AppLayout } from './layouts/AppLayout'
import { AuthLayout } from './layouts/AuthLayout'
import { RedirectIfSignedIn, RequireAuth } from './auth/RequireAuth'
import { RequirePermission } from './auth/RequirePermission'
import { ROUTE_PERMISSIONS } from './auth/routePermissions'
import { FullPageLoader } from './components/FullPageLoader'

// Each page is its own chunk, so the first load stays small.
const SignIn = lazy(() => import('./pages/public/SignIn'))
const SignUp = lazy(() => import('./pages/public/SignUp'))
const ForgotPassword = lazy(() => import('./pages/public/ForgotPassword'))
const Onboarding = lazy(() => import('./pages/public/Onboarding'))
const Dashboard = lazy(() => import('./pages/dashboard/Dashboard'))
const NoteList = lazy(() => import('./pages/notes/NoteList'))
const NoteDetail = lazy(() => import('./pages/notes/NoteDetail'))
const NoteForm = lazy(() => import('./pages/notes/NoteForm'))
const Settings = lazy(() => import('./pages/settings/Settings'))
const Account = lazy(() => import('./pages/account/Account'))
const NotFound = lazy(() => import('./pages/NotFound'))

const page = (el: ReactNode) => <Suspense fallback={<FullPageLoader />}>{el}</Suspense>

/** An app route behind its permissions (src/auth/routePermissions.ts). Without them the 403 page shows. */
const guarded = (path: keyof typeof ROUTE_PERMISSIONS, el: ReactNode) => ({
  path,
  element: <RequirePermission p={ROUTE_PERMISSIONS[path]}>{el}</RequirePermission>,
})

export const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/dashboard" replace /> },
  {
    element: (
      <RedirectIfSignedIn>
        <AuthLayout />
      </RedirectIfSignedIn>
    ),
    children: [
      { path: '/signin', element: page(<SignIn />) },
      { path: '/signup', element: page(<SignUp />) },
      { path: '/forgot-password', element: page(<ForgotPassword />) },
    ],
  },
  { path: '/onboarding', element: <RequireAuth>{page(<Onboarding />)}</RequireAuth> },
  {
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { path: '/app', element: <Navigate to="/dashboard" replace /> },
      guarded('/dashboard', <Dashboard />),
      guarded('/notes', <NoteList />),
      guarded('/notes/new', <NoteForm />),
      guarded('/notes/:id', <NoteDetail />),
      guarded('/notes/:id/edit', <NoteForm />),
      guarded('/settings', <Settings />),
      guarded('/account', <Account />),
      { path: '*', element: <NotFound /> },
    ],
  },
  { path: '*', element: <Outlet /> },
])
