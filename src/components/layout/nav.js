import {
  LayoutDashboard,
  Receipt,
  Contact,
  Store,
  Printer,
  Megaphone,
  Truck,
  Package,
  Warehouse,
  Wallet,
  ChartColumn,
  IdCard,
  Users,
  Settings,
} from 'lucide-react'
import { MODULE_GROUPS, MODULE_LABEL } from '../../domain/permissions'

// Route loaders are shared with the router so hovering a link can warm its chunk.
export const loaders = {
  dashboard: () => import('../../features/dashboard/DashboardPage.jsx'),
  sales: () => import('../../features/sales/SalesPage.jsx'),
  customers: () => import('../../features/customers/CustomersPage.jsx'),
  store: () => import('../../features/store/StorePage.jsx'),
  production: () => import('../../features/production/ProductionPage.jsx'),
  projects: () => import('../../features/projects/ProjectsPage.jsx'),
  purchasing: () => import('../../features/purchasing/PurchasingPage.jsx'),
  products: () => import('../../features/products/ProductsPage.jsx'),
  inventory: () => import('../../features/inventory/InventoryPage.jsx'),
  accounting: () => import('../../features/accounting/AccountingPage.jsx'),
  hr: () => import('../../features/hr/HrPage.jsx'),
  reports: () => import('../../features/reports/ReportsPage.jsx'),
  users: () => import('../../features/users/UsersPage.jsx'),
  settings: () => import('../../features/settings/SettingsPage.jsx'),
}

// Every section of the ERP. A section shows in the sidebar once it has a loader.
const SECTIONS = {
  dashboard: { to: '/', icon: LayoutDashboard, end: true },
  sales: { to: '/sales', icon: Receipt },
  customers: { to: '/customers', icon: Contact },
  store: { to: '/store', icon: Store },
  production: { to: '/production', icon: Printer },
  projects: { to: '/projects', icon: Megaphone },
  purchasing: { to: '/purchasing', icon: Truck },
  products: { to: '/products', icon: Package },
  inventory: { to: '/inventory', icon: Warehouse },
  accounting: { to: '/accounting', icon: Wallet },
  reports: { to: '/reports', icon: ChartColumn },
  hr: { to: '/hr', icon: IdCard },
  users: { to: '/users', icon: Users, label: 'المستخدمون والصلاحيات' },
  settings: { to: '/settings', icon: Settings },
}

export const SECTION_LIST = MODULE_GROUPS.flatMap((g) =>
  g.modules.map((module) => ({
    module,
    group: g.label,
    label: SECTIONS[module].label ?? MODULE_LABEL[module],
    built: module in loaders,
    ...SECTIONS[module],
  })),
)

export const NAV = MODULE_GROUPS.map((g) => ({
  group: g.label,
  items: SECTION_LIST.filter((s) => s.group === g.label && s.built),
})).filter((g) => g.items.length)
