// Minimal method + path matcher: route('GET', '/products/:id', handler)

const routes = []

export function route(method, pattern, handler) {
  const keys = []
  const regex = new RegExp(
    '^' +
      pattern.replace(/\/:([a-z_]+)/g, (_, key) => {
        keys.push(key)
        return '/([^/]+)'
      }) +
      '/?$',
  )
  routes.push({ method, regex, keys, handler })
}

export function match(method, path) {
  for (const r of routes) {
    if (r.method !== method) continue
    const m = path.match(r.regex)
    if (!m) continue
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]))
    return { handler: r.handler, params }
  }
  return null
}
