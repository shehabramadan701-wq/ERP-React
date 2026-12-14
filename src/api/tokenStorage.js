const KEY = 'mishkah:token:v1'

let cached

export const tokenStorage = {
  get() {
    if (cached === undefined) {
      try {
        cached = localStorage.getItem(KEY)
      } catch {
        cached = null
      }
    }
    return cached
  },
  set(token) {
    cached = token
    try {
      localStorage.setItem(KEY, token)
    } catch {
      /* storage unavailable — keep the in-memory copy */
    }
  },
  clear() {
    cached = null
    try {
      localStorage.removeItem(KEY)
    } catch {
      /* ignore */
    }
  },
}
