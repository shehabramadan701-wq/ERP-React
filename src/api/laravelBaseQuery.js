import { fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { API_URL, AUTH_MODE } from './config'
import { tokenStorage } from './tokenStorage'
import { sessionExpired } from './events'
import { normalizeError } from './errors'

function readCookie(name) {
  const match = document.cookie.match(new RegExp('(^|;\\s*)' + name + '=([^;]*)'))
  return match ? decodeURIComponent(match[2]) : null
}

// Drop empty filters so Laravel never receives ?status=&search=
function serializeParams(params) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    search.append(key, String(value))
  }
  return search.toString()
}

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_URL,
  credentials: AUTH_MODE === 'cookie' ? 'include' : 'same-origin',
  paramsSerializer: serializeParams,
  prepareHeaders(headers) {
    headers.set('Accept', 'application/json')
    headers.set('X-Requested-With', 'XMLHttpRequest')
    if (AUTH_MODE === 'token') {
      const token = tokenStorage.get()
      if (token) headers.set('Authorization', `Bearer ${token}`)
    } else {
      const xsrf = readCookie('XSRF-TOKEN')
      if (xsrf) headers.set('X-XSRF-TOKEN', xsrf)
    }
    return headers
  },
})

export async function laravelBaseQuery(args, api, extraOptions) {
  const result = await rawBaseQuery(args, api, extraOptions)
  if (result.error) {
    if (result.error.status === 401) api.dispatch(sessionExpired())
    return { error: normalizeError(result.error) }
  }
  return result
}
