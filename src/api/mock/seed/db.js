// In-memory database for the mock API. Everything here is invented: the
// customers, suppliers and people of "ميركادو للدعاية والتسويق والطباعة".
// Import order matters: it fixes the random stream, so the data is the same on every load.
import { departments, employees, leaves, attendance, roles, users } from './org'
import { lines, categories, products, warehouses } from './catalog'
import { accounts } from './chart'
import { customers, suppliers } from './parties'
import { simulate } from './history'
import { seedOperations } from './ops'

export const db = {
  lines,
  categories,
  products,
  warehouses,
  stock: {},
  movements: [],
  customers,
  suppliers,
  invoices: [],
  payments: [],
  bills: [],
  billPayments: [],
  expenses: [],
  payrollRuns: [],
  accounts,
  journal: [],
  sequences: {},
  departments,
  employees,
  leaves,
  attendance,
  roles,
  users,
}

const keepers = employees.filter((e) => e.department_id === 8 && e.status === 'active')
warehouses.forEach((w, i) => {
  w.manager_id = w.id === 2 ? 4 : keepers[i % keepers.length]?.id ?? 5
})

simulate(db)
seedOperations(db)

export function nextId(collection) {
  return collection.reduce((m, x) => Math.max(m, x.id), 0) + 1
}
