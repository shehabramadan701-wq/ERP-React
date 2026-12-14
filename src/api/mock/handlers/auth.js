import { route } from '../router'
import { db } from '../seed/db'
import { ok, noContent, validate, required, email, invalid, HttpError } from '../http'
import { meResource } from '../resources'
import { tokenStorage } from '../../tokenStorage'
import { can, MODULE_LABEL, ACTION_LABEL } from '../../../domain/permissions'

export function currentUser() {
  const token = tokenStorage.get()
  const id = Number(token?.split('|')[0])
  const user = db.users.find((u) => u.id === id)
  if (!user) throw new HttpError(401, { message: 'Unauthenticated.' })
  return user
}

// The mock of a Laravel policy check: $this->authorize('create', JournalEntry::class)
export function authorize(module, action) {
  const user = currentUser()
  const role = db.roles.find((r) => r.name === user.role)
  if (can(role?.permissions, module, action)) return user
  throw new HttpError(403, { message: `دورك «${role?.label ?? user.role}» لا يسمح ب${ACTION_LABEL[action]} في ${MODULE_LABEL[module]}.` })
}

// POST /api/login  { email, password }  →  { data: { token, user } }
route('POST', '/login', ({ body }) => {
  validate(body, { email: [required('البريد الإلكتروني'), email()], password: [required('كلمة المرور')] })
  const user = db.users.find((u) => u.email.toLowerCase() === String(body.email).trim().toLowerCase())
  if (!user || body.password !== 'password') {
    invalid({ email: ['البريد الإلكتروني أو كلمة المرور غير صحيحة.'] })
  }
  if (user.status === 'suspended') invalid({ email: ['هذا الحساب موقوف. تواصل مع مدير النظام.'] })
  user.last_login_at = new Date().toISOString()
  return ok({ data: { token: `${user.id}|mock-${Math.random().toString(36).slice(2)}`, user: meResource(user) } })
})

route('POST', '/logout', () => noContent())

// GET /api/user
route('GET', '/user', () => ok({ data: meResource(currentUser()) }))
