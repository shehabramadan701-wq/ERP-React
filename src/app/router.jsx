import { lazy } from 'react'
import { createBrowserRouter, createHashRouter, createMemoryRouter } from 'react-router'
import { AppShell } from '../components/layout/AppShell'
import { loaders } from '../components/layout/nav'
import LoginPage from '../features/auth/LoginPage'
import NotFound from './NotFound'

const Dashboard = lazy(loaders.dashboard)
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

export const router = createRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: <AppShell />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'products', element: <Products /> },
      { path: 'inventory', element: <Inventory /> },
      { path: 'accounting', element: <Accounting /> },
      { path: 'hr', element: <Hr /> },
      { path: 'users', element: <Users /> },
      { path: '*', element: <NotFound /> },
    ],
  },
])
