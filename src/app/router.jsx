import { lazy } from 'react'
import { createBrowserRouter, createHashRouter, createMemoryRouter } from 'react-router'
import { AppShell } from '../components/layout/AppShell'
import { loaders } from '../components/layout/nav'
import LoginPage from '../features/auth/LoginPage'
import NotFound from './NotFound'
import { RequirePermission } from './RequirePermission'

// One lazy page per section, built from the same loaders the sidebar warms on hover.
const pages = Object.fromEntries(Object.entries(loaders).map(([module, load]) => [module, lazy(load)]))

// VITE_ROUTER picks how pages map to the address bar:
// - unset: clean URLs (/products). Use when Laravel or any server falls back to index.html.
// - hash: #/products. For static hosts such as GitHub Pages (`npm run build:demo`).
// - memory: the address bar never changes. For embedding in a sandboxed iframe.
const createRouter = {
  hash: createHashRouter,
  memory: createMemoryRouter,
}[import.meta.env.VITE_ROUTER] ?? createBrowserRouter

const guard = (module, page) => <RequirePermission module={module}>{page}</RequirePermission>

export const router = createRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: <AppShell />,
    children: [
      ...Object.entries(pages).map(([module, Page]) => (module === 'dashboard' ? { index: true, element: guard(module, <Page />) } : { path: module, element: guard(module, <Page />) })),
      { path: '*', element: <NotFound /> },
    ],
  },
])
