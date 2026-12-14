// Test helper: calls the mock API the way the app does, without the network
// delay or Redux. callApi('POST', '/invoices', { body, as: 'sales@mercado.test' })
import './handlers/index.js'
import { match } from './router'
import { HttpError } from './http'
import { tokenStorage } from '../tokenStorage'

function run(method, path, { query = {}, body = {} } = {}) {
  const found = match(method, path)
  if (!found) return { status: 404, body: { message: `Route ${method} ${path} could not be found.` } }
  try {
    return found.handler({ params: found.params, query, body })
  } catch (err) {
    if (err instanceof HttpError) return { status: err.status, body: err.data }
    throw err
  }
}

export function callApi(method, path, { query, body, as = 'admin@mercado.test' } = {}) {
  const login = run('POST', '/login', { body: { email: as, password: 'password' } })
  if (login.status !== 200) throw new Error(`login failed for ${as}: ${login.body?.message}`)
  tokenStorage.set(login.body.data.token)
  return run(method, path, { query, body })
}
