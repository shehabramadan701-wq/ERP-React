import { LayoutDashboard, Receipt, Package, Warehouse, Wallet, IdCard, Users } from 'lucide-react'

// Route loaders are shared with the router so hovering a link can warm its chunk.
export const loaders = {
  dashboard: () => import('../../features/dashboard/DashboardPage.jsx'),
  sales: () => import('../../features/sales/SalesPage.jsx'),
  products: () => import('../../features/products/ProductsPage.jsx'),
  inventory: () => import('../../features/inventory/InventoryPage.jsx'),
  accounting: () => import('../../features/accounting/AccountingPage.jsx'),
  hr: () => import('../../features/hr/HrPage.jsx'),
  users: () => import('../../features/users/UsersPage.jsx'),
}

export const NAV = [
  {
    group: null,
    items: [{ to: '/', label: 'الرئيسية', icon: LayoutDashboard, module: 'dashboard', end: true }],
  },
  {
    group: 'البيع',
    items: [{ to: '/sales', label: 'المبيعات', icon: Receipt, module: 'sales' }],
  },
  {
    group: 'التشغيل',
    items: [
      { to: '/products', label: 'المنتجات', icon: Package, module: 'products' },
      { to: '/inventory', label: 'المخزون', icon: Warehouse, module: 'inventory' },
    ],
  },
  {
    group: 'المالية',
    items: [{ to: '/accounting', label: 'الحسابات', icon: Wallet, module: 'accounting' }],
  },
  {
    group: 'الفريق',
    items: [
      { to: '/hr', label: 'الموارد البشرية', icon: IdCard, module: 'hr' },
      { to: '/users', label: 'المستخدمون والصلاحيات', icon: Users, module: 'users' },
    ],
  },
]
