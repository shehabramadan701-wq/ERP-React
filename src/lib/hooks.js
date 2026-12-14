import { useEffect, useState, useCallback } from 'react'
import { useSearchParams } from 'react-router'

export function useDebouncedValue(value, delay = 250) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return debounced
}

// List filters live in the URL so a filtered view can be refreshed or shared.
// Changing any filter resets the page to 1.
export function useListParams(defaults = {}) {
  const [searchParams, setSearchParams] = useSearchParams()
  const params = { ...defaults }
  for (const [k, v] of searchParams) params[k] = v

  const setParam = useCallback(
    (key, value) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (value === '' || value === null || value === undefined) next.delete(key)
          else next.set(key, String(value))
          if (key !== 'page') next.delete('page')
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  return [params, setParam]
}

// Plain controlled-form state. `bind('name')` gives value + onChange for an input.
// A field edited after the last submit hides its old server error (`errorFor`).
export function useForm(initial) {
  const [values, setValues] = useState(initial)
  const [edited, setEdited] = useState(() => new Set())
  const set = useCallback((key, value) => {
    setValues((v) => ({ ...v, [key]: value }))
    setEdited((e) => (e.has(key) ? e : new Set(e).add(key)))
  }, [])
  const bind = (key) => ({ value: values[key] ?? '', onChange: (e) => set(key, e.target.value) })
  const submitted = useCallback(() => setEdited(new Set()), [])
  const reset = useCallback((next) => {
    setValues(next)
    setEdited(new Set())
  }, [])
  const errorFor = (error, key) => (edited.has(key) ? undefined : error?.errors?.[key]?.[0])
  return { values, set, bind, setValues: reset, submitted, errorFor }
}
