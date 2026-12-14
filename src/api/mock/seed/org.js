// People: departments, employees, leave, today's attendance, roles and system users.
import { r, NOW, daysAgo, daysFrom, isoDate, isoDateTime } from './context'
import { person, phone, reserveName } from './people'
import { grant, everything, MODULES } from '../../../domain/permissions'

export const departments = [
  { id: 1, name: 'الإدارة العامة' },
  { id: 2, name: 'المبيعات وخدمة العملاء' },
  { id: 3, name: 'التصميم والإبداع' },
  { id: 4, name: 'المطبعة' },
  { id: 5, name: 'التشطيب والتغليف' },
  { id: 6, name: 'التسويق الرقمي' },
  { id: 7, name: 'الحسابات' },
  { id: 8, name: 'المخازن والتوصيل' },
  { id: 9, name: 'الموارد البشرية' },
]

const TITLES = {
  1: ['المدير العام', 'مدير العمليات', 'سكرتير تنفيذي'],
  2: ['مدير المبيعات', 'مندوب مبيعات', 'مسؤول حسابات الشركات', 'ممثل خدمة عملاء'],
  3: ['المدير الإبداعي', 'مصمم جرافيك أول', 'مصمم جرافيك', 'مصمم موشن'],
  4: ['مدير المطبعة', 'فني طباعة أوفست', 'فني طباعة ديجيتال', 'فني لارج فورمات'],
  5: ['مشرف التشطيب', 'فني قص وتكسير', 'فني تغليف وسلوفان'],
  6: ['مدير التسويق الرقمي', 'أخصائي سوشيال ميديا', 'أخصائي إعلانات ممولة', 'كاتب محتوى', 'مصور'],
  7: ['رئيس الحسابات', 'محاسب', 'أمين خزينة'],
  8: ['مسؤول المخازن', 'أمين مخزن', 'سائق توصيل'],
  9: ['مدير الموارد البشرية', 'أخصائي شؤون عاملين'],
}
const SALARY = {
  'المدير العام': 72000,
  'مدير العمليات': 45000,
  'مدير المبيعات': 34000,
  'المدير الإبداعي': 38000,
  'مدير المطبعة': 30000,
  'مشرف التشطيب': 18000,
  'مدير التسويق الرقمي': 32000,
  'رئيس الحسابات': 30000,
  'مسؤول المخازن': 17000,
  'مدير الموارد البشرية': 26000,
}
const DEPT_WEIGHT = [2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6, 6, 7, 7, 7, 8, 8, 8, 8, 9, 1]

// The seven demo accounts. Each one is also an employee, so names line up across screens.
const DEMO = [
  { name: 'يوسف عبد العزيز', email: 'admin@mercado.test', role: 'admin', department_id: 1, job_title: 'المدير العام' },
  { name: 'منى الشافعي', email: 'accountant@mercado.test', role: 'accountant', department_id: 7, job_title: 'رئيس الحسابات' },
  { name: 'كريم منصور', email: 'sales@mercado.test', role: 'sales', department_id: 2, job_title: 'مدير المبيعات' },
  { name: 'حسام النجار', email: 'production@mercado.test', role: 'production', department_id: 4, job_title: 'مدير المطبعة' },
  { name: 'وليد عزمي', email: 'store@mercado.test', role: 'storekeeper', department_id: 8, job_title: 'مسؤول المخازن' },
  { name: 'ريهام فوزي', email: 'hr@mercado.test', role: 'hr', department_id: 9, job_title: 'مدير الموارد البشرية' },
  { name: 'سلمى رشدي', email: 'marketing@mercado.test', role: 'marketing', department_id: 6, job_title: 'مدير التسويق الرقمي' },
]
DEMO.forEach((d) => reserveName(d.name))

export const employees = []
DEMO.forEach((d, i) => {
  employees.push({
    id: i + 1,
    code: `EMP-${1001 + i}`,
    name: d.name,
    email: d.email.replace('@', `.${1001 + i}@`),
    phone: phone(),
    department_id: d.department_id,
    job_title: d.job_title,
    hire_date: isoDate(daysAgo(r.int(900, 2900))),
    salary: SALARY[d.job_title],
    status: 'active',
  })
})
for (let i = DEMO.length + 1; i <= 58; i++) {
  const p = person()
  const department_id = r.pick(DEPT_WEIGHT)
  const titles = TITLES[department_id].slice(1)
  const job_title = r.pick(titles)
  const status = i % 19 === 0 ? 'terminated' : i % 11 === 0 ? 'on_leave' : 'active'
  employees.push({
    id: i,
    code: `EMP-${1000 + i}`,
    name: p.name,
    email: `${p.latin}.${1000 + i}@mercado.test`,
    phone: phone(),
    department_id,
    job_title,
    hire_date: isoDate(daysAgo(r.int(45, 2600))),
    salary: SALARY[job_title] ?? r.round(r.int(7500, 21000), 250),
    status,
  })
}
for (const d of departments) {
  const head = employees.find((e) => e.department_id === d.id && TITLES[d.id][0] === e.job_title)
  d.head_id = head?.id ?? employees.find((e) => e.department_id === d.id && e.status === 'active')?.id ?? null
}

const LEAVE_TYPES = ['annual', 'annual', 'annual', 'sick', 'casual', 'unpaid']
const LEAVE_REASONS = { annual: 'إجازة سنوية', sick: 'ظرف صحي — مرفق تقرير طبي', casual: 'ظرف عائلي طارئ', unpaid: 'سفر خارج البلاد' }
export const leaves = []
for (let i = 1; i <= 24; i++) {
  const e = r.pick(employees.filter((x) => x.status !== 'terminated' && x.id > 1))
  const type = r.pick(LEAVE_TYPES)
  const pending = i > 19
  const start = pending ? daysFrom(r.int(2, 20)) : daysAgo(r.int(3, 150))
  const days = type === 'sick' ? r.int(1, 4) : type === 'casual' ? 1 : r.int(2, 10)
  leaves.push({
    id: i,
    employee_id: e.id,
    type,
    start_date: isoDate(start),
    end_date: isoDate(daysFrom(days - 1, start)),
    days,
    reason: LEAVE_REASONS[type],
    status: pending ? 'pending' : r.chance(0.86) ? 'approved' : 'rejected',
    created_at: isoDateTime(daysAgo(pending ? r.int(0, 3) : r.int(5, 160))),
  })
}
leaves.sort((a, b) => (a.created_at < b.created_at ? 1 : -1))

export const attendance = employees
  .filter((e) => e.status !== 'terminated')
  .map((e) => {
    if (e.status === 'on_leave') return { employee_id: e.id, state: 'leave', check_in: null }
    const roll = r.next()
    if (roll < 0.06) return { employee_id: e.id, state: 'absent', check_in: null }
    const late = roll < 0.18
    const minutes = late ? r.int(20, 75) : r.int(-25, 10)
    return { employee_id: e.id, state: late ? 'late' : 'present', check_in: isoDateTime(new Date(NOW.getTime() + (9 * 60 + minutes) * 60_000)) }
  })

/* Roles ---------------------------------------------------------------- */

const R = ['view']
const RC = ['view', 'create']
const RCU = ['view', 'create', 'update']
const ALL = ['view', 'create', 'update', 'delete', 'approve']

export const roles = [
  { id: 1, name: 'admin', label: 'مدير النظام', description: 'كل الأقسام وكل الصلاحيات، ومنها إدارة المستخدمين والإعدادات.', permissions: everything() },
  {
    id: 2,
    name: 'accountant',
    label: 'محاسب',
    description: 'القيود والخزينة والسندات، والفواتير والتحصيل، وفواتير الموردين.',
    permissions: grant({ dashboard: R, accounting: ALL, sales: RCU, customers: ['view', 'update'], purchasing: ['view', 'update'], store: R, products: R, reports: R }),
  },
  {
    id: 3,
    name: 'sales',
    label: 'مبيعات',
    description: 'عروض الأسعار وأوامر البيع والعملاء وطلبات الموقع.',
    permissions: grant({ dashboard: R, sales: RCU, customers: RCU, store: ['view', 'update'], products: R, projects: R, production: R, inventory: R }),
  },
  {
    id: 4,
    name: 'production',
    label: 'مسؤول الإنتاج',
    description: 'لوحة الإنتاج وأوامر الشغل وصرف الخامات.',
    permissions: grant({ dashboard: R, production: ALL, inventory: RC, products: R, sales: R, purchasing: RC }),
  },
  {
    id: 5,
    name: 'designer',
    label: 'مصمم',
    description: 'أوامر الشغل في مرحلة التصميم، ومهام الحملات.',
    permissions: grant({ dashboard: R, production: ['view', 'update'], projects: ['view', 'update'] }),
  },
  {
    id: 6,
    name: 'marketing',
    label: 'التسويق الرقمي',
    description: 'الحملات والمشاريع، والعروض والكوبونات على الموقع.',
    permissions: grant({ dashboard: R, projects: ALL, customers: R, store: RCU, products: ['view', 'update'] }),
  },
  {
    id: 7,
    name: 'storekeeper',
    label: 'أمين مخزن',
    description: 'حركات المخزون والجرد واستلام المشتريات.',
    permissions: grant({ dashboard: R, inventory: RCU, purchasing: ['view', 'update'], products: ['view', 'update'] }),
  },
  {
    id: 8,
    name: 'hr',
    label: 'موارد بشرية',
    description: 'الموظفون والإجازات والحضور والرواتب.',
    permissions: grant({ dashboard: R, hr: ALL, reports: R }),
  },
  {
    id: 9,
    name: 'viewer',
    label: 'مشاهد',
    description: 'قراءة فقط في كل الأقسام ما عدا المستخدمين والإعدادات.',
    permissions: grant(Object.fromEntries(MODULES.filter((m) => m !== 'users' && m !== 'settings').map((m) => [m, R]))),
  },
]

/* Users ---------------------------------------------------------------- */

export const users = DEMO.map((d, i) => ({
  id: i + 1,
  name: d.name,
  email: d.email,
  phone: employees[i].phone,
  role: d.role,
  status: 'active',
  employee_id: i + 1,
  last_login_at: isoDateTime(new Date(Date.now() - (i === 0 ? 4 : r.int(20, 900)) * 60_000)),
  created_at: isoDateTime(daysAgo(r.int(300, 560))),
}))

const ROLE_FOR_DEPT = { 1: 'viewer', 2: 'sales', 3: 'designer', 4: 'production', 5: 'production', 6: 'marketing', 7: 'accountant', 8: 'storekeeper', 9: 'hr' }
for (const e of employees.slice(DEMO.length)) {
  if (users.length >= 30) break
  if (e.status === 'terminated' || /سائق|فني|كاتب|مصور/.test(e.job_title)) continue
  const id = users.length + 1
  const status = id % 13 === 0 ? 'suspended' : id % 8 === 0 ? 'invited' : 'active'
  const minutesAgo = r.chance(0.5) ? r.int(5, 600) : r.int(600, 60 * 24 * 20)
  users.push({
    id,
    name: e.name,
    email: e.email.replace(/\.\d+@/, '@'),
    phone: e.phone,
    role: ROLE_FOR_DEPT[e.department_id],
    status,
    employee_id: e.id,
    last_login_at: status === 'invited' ? null : isoDateTime(new Date(Date.now() - minutesAgo * 60_000)),
    created_at: isoDateTime(daysAgo(r.int(10, 520))),
  })
}
