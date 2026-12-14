// Mirrors Laravel's LengthAwarePaginator JSON (as returned by an API Resource collection).

export function paginate(items, query = {}, path = '') {
  const perPage = Math.max(1, Math.min(100, Number(query.per_page) || 15))
  const total = items.length
  const lastPage = Math.max(1, Math.ceil(total / perPage))
  const currentPage = Math.min(Math.max(1, Number(query.page) || 1), lastPage)
  const start = (currentPage - 1) * perPage
  const data = items.slice(start, start + perPage)
  const url = (p) => `${path}?page=${p}`

  return {
    data,
    links: {
      first: url(1),
      last: url(lastPage),
      prev: currentPage > 1 ? url(currentPage - 1) : null,
      next: currentPage < lastPage ? url(currentPage + 1) : null,
    },
    meta: {
      current_page: currentPage,
      last_page: lastPage,
      per_page: perPage,
      total,
      from: total ? start + 1 : null,
      to: total ? start + data.length : null,
      path,
    },
  }
}

// ?sort=name or ?sort=-created_at (spatie/laravel-query-builder style)
export function sortBy(items, sort) {
  if (!sort) return items
  const desc = sort.startsWith('-')
  const key = desc ? sort.slice(1) : sort
  return items.toSorted((a, b) => {
    const x = a[key]
    const y = b[key]
    if (x === y) return 0
    const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ar')
    return desc ? -r : r
  })
}

export function matchesSearch(search, ...fields) {
  if (!search) return true
  const needle = search.trim().toLowerCase()
  return fields.some((f) => f && String(f).toLowerCase().includes(needle))
}
