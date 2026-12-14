import { route } from '../router'
import { db, nextId } from '../seed/db'
import { ok, created, noContent, notFound, validate, required, email, invalid, HttpError } from '../http'
import { paginate, sortBy, matchesSearch } from '../paginate'
import { userResource, roleResource, find } from '../resources'
import { sanitize } from '../../../domain/permissions'
import { currentUser, authorize } from './auth'

route('GET', '/users', ({ query }) => {
  let rows = db.users.filter(
    (u) =>
      matchesSearch(query.search, u.name, u.email, u.phone) &&
      (!query.role || u.role === query.role) &&
      (!query.status || u.status === query.status),
  )
  rows = sortBy(rows, query.sort || '-created_at')
  return ok(paginate(rows.map(userResource), query, '/api/users'))
})

const userRules = (id) => ({
  name: [required('الاسم')],
  email: [
    required('البريد الإلكتروني'),
    email(),
    (v) => (db.users.some((u) => u.email.toLowerCase() === String(v).toLowerCase() && u.id !== id) ? 'هذا البريد مستخدم بالفعل.' : null),
  ],
  role: [required('الدور'), (v) => (db.roles.some((r) => r.name === v) ? null : 'اختر دورًا من القائمة.')],
})

route('POST', '/users', ({ body }) => {
  authorize('users', 'create')
  validate(body, userRules(null))
  const user = {
    id: nextId(db.users),
    name: body.name.trim(),
    email: body.email.trim(),
    phone: body.phone || '',
    role: body.role,
    status: 'invited',
    last_login_at: null,
    created_at: new Date().toISOString(),
  }
  db.users.push(user)
  return created({ data: userResource(user) })
})

route('PUT', '/users/:id', ({ params, body }) => {
  authorize('users', 'update')
  const user = find(db.users, params.id) ?? notFound()
  validate(body, userRules(user.id))
  if (user.id === currentUser().id && body.status === 'suspended') {
    invalid({ status: ['لا يمكنك إيقاف حسابك الحالي.'] })
  }
  Object.assign(user, {
    name: body.name.trim(),
    email: body.email.trim(),
    phone: body.phone ?? user.phone,
    role: body.role,
    status: body.status ?? user.status,
  })
  return ok({ data: userResource(user) })
})

route('DELETE', '/users/:id', ({ params }) => {
  authorize('users', 'delete')
  const user = find(db.users, params.id) ?? notFound()
  if (user.id === currentUser().id) throw new HttpError(403, { message: 'لا يمكنك حذف حسابك الحالي.' })
  db.users.splice(db.users.indexOf(user), 1)
  return noContent()
})

route('GET', '/roles', () => ok({ data: db.roles.map(roleResource) }))

route('PUT', '/roles/:id', ({ params, body }) => {
  authorize('users', 'update')
  const role = find(db.roles, params.id) ?? notFound()
  if (role.name === 'admin') throw new HttpError(403, { message: 'صلاحيات مدير النظام ثابتة ولا يمكن تعديلها.' })
  if (body.permissions) role.permissions = sanitize(body.permissions)
  return ok({ data: roleResource(role) })
})
