import { lazy } from 'react'
import { createBrowserRouter } from 'react-router'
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

export const router = createBrowserRouter([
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
