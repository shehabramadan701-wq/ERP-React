// What each role may do, per section. The backend enforces the same table
// (Laravel policies); the UI reads it to hide what the user cannot use.

export const MODULES = [
  'dashboard',
  'sales',
  'customers',
  'store',
  'production',
  'projects',
  'purchasing',
  'products',
  'inventory',
  'accounting',
  'reports',
  'hr',
  'users',
  'settings',
]

export const ACTIONS = ['view', 'create', 'update', 'delete', 'approve']

// The sidebar's groups. The roles screen lists modules in the same order.
export const MODULE_GROUPS = [
  { label: null, modules: ['dashboard'] },
  { label: 'البيع', modules: ['sales', 'customers', 'store'] },
  { label: 'التشغيل', modules: ['production', 'projects', 'purchasing', 'products', 'inventory'] },
  { label: 'المالية', modules: ['accounting', 'reports'] },
  { label: 'الإدارة', modules: ['hr', 'users', 'settings'] },
]

export const MODULE_LABEL = {
  dashboard: 'الرئيسية',
  sales: 'المبيعات',
  customers: 'العملاء',
  store: 'المتجر الإلكتروني',
  production: 'الإنتاج',
  projects: 'الحملات والمشاريع',
  purchasing: 'المشتريات',
  products: 'المنتجات',
  inventory: 'المخزون',
  accounting: 'الحسابات',
  reports: 'التقارير',
  hr: 'الموارد البشرية',
  users: 'المستخدمون',
  settings: 'الإعدادات',
}

export const ACTION_LABEL = { view: 'عرض', create: 'إضافة', update: 'تعديل', delete: 'حذف', approve: 'اعتماد' }

// grant({ sales: ['view', 'create'] }) → a full permissions object with every module present.
export const grant = (map) => Object.fromEntries(MODULES.map((m) => [m, map[m] ?? []]))
export const everything = () => grant(Object.fromEntries(MODULES.map((m) => [m, [...ACTIONS]])))

// can(user.permissions, 'accounting', 'approve')
export const can = (permissions, module, action = 'view') => Boolean(permissions?.[module]?.includes(action))

// Keeps only known modules and actions, in their canonical order.
export const sanitize = (permissions = {}) =>
  grant(Object.fromEntries(MODULES.map((m) => [m, ACTIONS.filter((a) => permissions?.[m]?.includes(a))])))
