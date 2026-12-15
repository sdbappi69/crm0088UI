import { lazy, Suspense, type ReactNode } from 'react'
import {
  SignIn,
  ForgotPassword,
  SignUp,
  Dashboard,
  Settings,
  Account,
  Employees,
  EmployeeDetail,
  Notifications,
  Platform,
  NotFound,
  PlatformLayout,
  Clients,
  ClientProfile,
  Engagements,
  Tasks,
  Documents,
  Messages,
  Requests,
  Signatures,
  SignatureWizard,
  Onboarding,
  PortalHome,
  PortalDocuments,
  PortalRequests,
  PortalMessages,
  PortalSignatures,
  PortalProfile,
  PortalOnboarding,
  PublicOnboarding,
} from './pages/lazyPages'
import { createBrowserRouter, Navigate, Outlet } from 'react-router'
import { AppLayout } from './layouts/AppLayout'
import { AuthLayout } from './layouts/AuthLayout'
import { PortalLayout } from './layouts/PortalLayout'
import { HomeRedirect, RedirectIfSignedIn, RequireAuth, RequireKind } from './auth/RequireAuth'
import { RequirePermission } from './auth/RequirePermission'
import { ROUTE_ANY, ROUTE_PERMISSIONS } from './auth/routePermissions'
import { FullPageLoader } from './components/FullPageLoader'


// Development only: Vite drops this import from the production build (import.meta.env.DEV is false there).
const StyleGuide = import.meta.env.DEV ? lazy(() => import('./dev/StyleGuide')) : null

const page = (el: ReactNode) => <Suspense fallback={<FullPageLoader />}>{el}</Suspense>

/** A staff route behind its permissions (src/auth/routePermissions.ts). Without them the 403 page shows. */
const guarded = (path: keyof typeof ROUTE_PERMISSIONS, el: ReactNode) => ({
  path,
  element: (
    <RequirePermission p={ROUTE_PERMISSIONS[path]} any={ROUTE_ANY[path]}>
      {el}
    </RequirePermission>
  ),
})

export const router = createBrowserRouter([
  { path: '/', element: <HomeRedirect /> },
  {
    element: (
      <RedirectIfSignedIn>
        <AuthLayout />
      </RedirectIfSignedIn>
    ),
    children: [
      { path: '/signin', element: page(<SignIn />) },
      { path: '/forgot-password', element: page(<ForgotPassword />) },
      // Self-service firm signup is Phase 2: a placeholder with a Contact us link for now.
      { path: '/signup', element: page(<SignUp />) },
    ],
  },
  // Public onboarding link from the invitation email (R10.1). No sign-in; the token is the key.
  { path: '/onboard/:token', element: page(<PublicOnboarding />) },
  ...(StyleGuide ? [{ path: '/dev/style-guide', element: page(<StyleGuide />) }] : []),
  {
    element: (
      <RequireAuth>
        <RequireKind kind="STAFF">
          <AppLayout />
        </RequireKind>
      </RequireAuth>
    ),
    children: [
      { path: '/app', element: <Navigate to="/dashboard" replace /> },
      guarded('/dashboard', <Dashboard />),
      guarded('/clients', <Clients />),
      guarded('/clients/:id', <ClientProfile />),
      guarded('/engagements', <Engagements />),
      guarded('/engagements/:id', <Engagements />),
      guarded('/tasks', <Tasks />),
      guarded('/documents', <Documents />),
      guarded('/documents/:id', <Documents />),
      guarded('/messages', <Messages />),
      guarded('/messages/:id', <Messages />),
      guarded('/requests', <Requests />),
      guarded('/requests/:id', <Requests />),
      guarded('/signatures', <Signatures />),
      guarded('/signatures/new', <SignatureWizard />),
      guarded('/signatures/:id', <Signatures />),
      guarded('/onboarding', <Onboarding />),
      guarded('/employees', <Employees />),
      guarded('/employees/:id', <EmployeeDetail />),
      guarded('/notifications', <Notifications />),
      guarded('/settings', <Settings />),
      guarded('/account', <Account />),
      { path: '*', element: <NotFound /> },
    ],
  },
  {
    element: (
      <RequireAuth>
        <RequireKind kind="CLIENT">
          <PortalLayout />
        </RequireKind>
      </RequireAuth>
    ),
    children: [
      { path: '/portal', element: <PortalHome /> },
      { path: '/portal/documents', element: <PortalDocuments /> },
      { path: '/portal/requests', element: <PortalRequests /> },
      { path: '/portal/messages', element: <PortalMessages /> },
      { path: '/portal/messages/:id', element: <PortalMessages /> },
      { path: '/portal/signatures', element: <PortalSignatures /> },
      { path: '/portal/signatures/:id', element: <PortalSignatures /> },
      { path: '/portal/profile', element: <PortalProfile /> },
      { path: '/portal/onboarding', element: <PortalOnboarding /> },
      { path: '/portal/onboarding/:id', element: <PortalOnboarding /> },
    ],
  },
  {
    element: (
      <RequireAuth>
        <RequireKind kind="PLATFORM">
          <Suspense fallback={<FullPageLoader />}>
            <PlatformLayout />
          </Suspense>
        </RequireKind>
      </RequireAuth>
    ),
    children: [{ path: '/platform', element: <Platform /> }],
  },
  { path: '*', element: <Outlet /> },
])
