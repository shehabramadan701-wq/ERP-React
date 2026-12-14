import { route } from '../router'
import { authorize } from './auth'
import { db, nextId } from '../seed/db'
import { ok, created, noContent, notFound, validate, required, email, min, invalid } from '../http'
import { paginate, sortBy, matchesSearch } from '../paginate'
import { employeeResource, leaveResource, find } from '../resources'
import { isoDate, today } from '../seed/random'

route('GET', '/departments', () =>
  ok({
    data: db.departments.map((d) => {
      const staff = db.employees.filter((e) => e.department_id === d.id && e.status !== 'terminated')
      const head = find(db.employees, d.head_id)
      return {
        id: d.id,
        name: d.name,
        head: head ? { id: head.id, name: head.name } : null,
        employees_count: staff.length,
        monthly_payroll: staff.reduce((s, e) => s + e.salary, 0),
      }
    }),
  }),
)

route('GET', '/employees', ({ query }) => {
  const rows = db.employees
    .filter(
      (e) =>
        matchesSearch(query.search, e.name, e.code, e.job_title, e.email) &&
        (!query.department_id || e.department_id === Number(query.department_id)) &&
        (!query.status || e.status === query.status),
    )
    .map(employeeResource)
  return ok(paginate(sortBy(rows, query.sort || 'code'), query, '/api/employees'))
})

const employeeRules = (id) => ({
  name: [required('الاسم')],
  email: [
    required('البريد الإلكتروني'),
    email(),
    (v) => (db.employees.some((e) => e.email.toLowerCase() === String(v).toLowerCase() && e.id !== id) ? 'هذا البريد مسجل لموظف آخر.' : null),
  ],
  department_id: [required('القسم')],
  job_title: [required('المسمى الوظيفي')],
  hire_date: [required('تاريخ التعيين'), (v) => (v > isoDate(today()) ? 'تاريخ التعيين في المستقبل.' : null)],
  salary: [required('الراتب'), min(1, 'الراتب')],
})

function fill(e, body) {
  Object.assign(e, {
    name: body.name.trim(),
    email: body.email.trim(),
    phone: body.phone || '',
    department_id: Number(body.department_id),
    job_title: body.job_title.trim(),
    hire_date: body.hire_date,
    salary: Number(body.salary),
    status: body.status || e.status || 'active',
  })
}

route('POST', '/employees', ({ body }) => {
  authorize('hr', 'create')
  validate(body, employeeRules(null))
  const id = nextId(db.employees)
  const e = { id, code: `EMP-${1000 + id}` }
  fill(e, body)
  db.employees.push(e)
  return created({ data: employeeResource(e) })
})

route('PUT', '/employees/:id', ({ params, body }) => {
  authorize('hr', 'update')
  const e = find(db.employees, params.id) ?? notFound()
  validate(body, employeeRules(e.id))
  fill(e, body)
  return ok({ data: employeeResource(e) })
})

route('DELETE', '/employees/:id', ({ params }) => {
  authorize('hr', 'delete')
  const e = find(db.employees, params.id) ?? notFound()
  db.employees.splice(db.employees.indexOf(e), 1)
  return noContent()
})

route('GET', '/leave-requests', ({ query }) => {
  const rows = db.leaves.filter((l) => !query.status || l.status === query.status).map(leaveResource)
  return ok(paginate(rows, query, '/api/leave-requests'))
})

// PATCH /api/leave-requests/:id { status: 'approved' | 'rejected' }
route('PATCH', '/leave-requests/:id', ({ params, body }) => {
  authorize('hr', 'approve')
  const l = find(db.leaves, params.id) ?? notFound()
  if (!['approved', 'rejected'].includes(body.status)) invalid({ status: ['قرار غير معروف.'] })
  if (l.status !== 'pending') invalid({ status: ['تم البت في هذا الطلب من قبل.'] })
  l.status = body.status
  return ok({ data: leaveResource(l) })
})

route('GET', '/attendance/today', () => {
  const records = db.attendance
    .map((a) => {
      const e = find(db.employees, a.employee_id)
      if (!e) return null
      const d = find(db.departments, e.department_id)
      return { ...a, employee: { id: e.id, name: e.name, job_title: e.job_title, department: d?.name } }
    })
    .filter(Boolean)
  const count = (s) => records.filter((r) => r.state === s).length
  return ok({
    data: {
      date: isoDate(today()),
      summary: { present: count('present'), late: count('late'), absent: count('absent'), leave: count('leave'), total: records.length },
      records,
    },
  })
})
