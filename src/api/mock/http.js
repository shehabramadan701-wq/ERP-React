// Tiny helpers that let mock handlers answer exactly like a Laravel controller.

export class HttpError extends Error {
  constructor(status, data) {
    super(data?.message || `HTTP ${status}`)
    this.status = status
    this.data = data
  }
}

export const ok = (body) => ({ status: 200, body })
export const created = (body) => ({ status: 201, body })
export const noContent = () => ({ status: 204, body: null })

export function notFound() {
  throw new HttpError(404, { message: 'No query results for model.' })
}

// Same structure as Laravel's ValidationException response.
export function invalid(errors) {
  const first = Object.values(errors)[0]?.[0]
  throw new HttpError(422, { message: first || 'The given data was invalid.', errors })
}

// Collects field errors and throws once, like $request->validate([...]).
export function validate(body, rules) {
  const errors = {}
  for (const [field, checks] of Object.entries(rules)) {
    for (const check of checks) {
      const message = check(body?.[field], body)
      if (message) {
        errors[field] = [message]
        break
      }
    }
  }
  if (Object.keys(errors).length) invalid(errors)
}

export const required = (label) => (v) =>
  v === undefined || v === null || String(v).trim() === '' ? `حقل ${label} مطلوب.` : null
export const email = () => (v) =>
  v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? 'اكتب بريدًا إلكترونيًا صحيحًا.' : null
export const min = (n, label) => (v) =>
  v !== '' && v !== undefined && Number(v) < n ? `يجب ألا تقل قيمة ${label} عن ${n}.` : null
export const minLength = (n, label) => (v) =>
  v && String(v).length < n ? `يجب ألا يقل ${label} عن ${n} أحرف.` : null
