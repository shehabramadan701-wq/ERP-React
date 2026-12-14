import { Suspense } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { useSelector } from 'react-redux'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { Toaster } from '../ui/Toaster'
import { useMeQuery } from '../../features/auth/authApi'
import { selectIsAuthenticated } from '../../features/auth/authSlice'

function PageFallback() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <div className="skeleton h-7 w-56" />
      <div className="skeleton h-4 w-96" />
      <div className="skeleton mt-4 h-72 w-full" />
    </div>
  )
}

export function AppShell() {
  const location = useLocation()
  const authed = useSelector(selectIsAuthenticated)
  // Confirms the token (or session cookie) with GET /user and loads permissions.
  const { isLoading } = useMeQuery(undefined, { skip: !authed })

  if (!authed) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />

  return (
    <div className="flex min-h-dvh">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-7 md:px-8">
          {isLoading ? (
            <PageFallback />
          ) : (
            <Suspense fallback={<PageFallback />}>
              <Outlet />
            </Suspense>
          )}
        </main>
      </div>
      <Toaster />
    </div>
  )
}
