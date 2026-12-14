import { HttpError } from './http'
import { match } from './router'
import { normalizeError } from '../errors'
import { tokenStorage } from '../tokenStorage'
import { sessionExpired } from '../events'
import './handlers/index.js'

const PUBLIC = new Set(['POST /login'])

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Behaves like laravelBaseQuery: same args in, same { data } / { error } out.
export async function mockBaseQuery(args, api) {
  const { url, method = 'GET', params = {}, body } = typeof args === 'string' ? { url: args } : args
  const [path, qs] = url.split('?')
  const query = { ...Object.fromEntries(new URLSearchParams(qs || '')), ...params }

  // Feels like a network, short enough not to annoy.
  await sleep(method === 'GET' ? 220 + Math.random() * 260 : 380)

  try {
    if (!PUBLIC.has(`${method} ${path}`) && !tokenStorage.get()) {
      throw new HttpError(401, { message: 'Unauthenticated.' })
    }
    const found = match(method, path)
    if (!found) throw new HttpError(404, { message: `Route ${method} ${path} could not be found.` })

    const result = found.handler({ params: found.params, query, body: body ?? {} })
    if (import.meta.env.DEV) console.debug('[mock]', method, url, result.status)
    // A copy, like JSON over the wire: Redux freezes what it stores, and the mock keeps editing its own records.
    return { data: result.body == null ? result.body : structuredClone(result.body), meta: { status: result.status } }
  } catch (err) {
    if (err instanceof HttpError) {
      if (err.status === 401) api.dispatch(sessionExpired())
      return { error: normalizeError({ status: err.status, data: err.data }) }
    }
    console.error('[mock] handler crashed', err)
    return { error: normalizeError({ status: 500, data: { message: String(err.message) } }) }
  }
}
