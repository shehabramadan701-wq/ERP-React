import { lazy } from 'react'
import { createBrowserRouter, createHashRouter, createMemoryRouter } from 'react-router'
import { AppShell } from '../components/layout/AppShell'
import { loaders } from '../components/layout/nav'
import LoginPage from '../features/auth/LoginPage'
import NotFound from './NotFound'
import { RequirePermission } from './RequirePermission'

const Dashboard = lazy(loaders.dashboard)
const Sales = lazy(loaders.sales)
const Products = lazy(loaders.products)
const Inventory = lazy(loaders.inventory)
const Accounting = lazy(loaders.accounting)
const Hr = lazy(loaders.hr)
const Users = lazy(loaders.users)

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
      { index: true, element: guard('dashboard', <Dashboard />) },
      { path: 'sales', element: guard('sales', <Sales />) },
      { path: 'products', element: guard('products', <Products />) },
      { path: 'inventory', element: guard('inventory', <Inventory />) },
      { path: 'accounting', element: guard('accounting', <Accounting />) },
      { path: 'hr', element: guard('hr', <Hr />) },
      { path: 'users', element: guard('users', <Users />) },
      { path: '*', element: <NotFound /> },
    ],
  },
])
