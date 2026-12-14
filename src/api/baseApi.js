import { createApi } from '@reduxjs/toolkit/query/react'
import { laravelBaseQuery } from './laravelBaseQuery'

// The mock layer is loaded lazily and only when VITE_USE_MOCK is on,
// so a production build pointed at Laravel ships none of the dummy data.
// The env check is written inline (not via config.js) so the bundler can fold it
// to a constant and drop the mock chunk from production builds entirely.
let mockQuery
async function baseQuery(args, api, extraOptions) {
  if (import.meta.env.VITE_USE_MOCK !== 'false') {
    mockQuery ??= (await import('./mock/mockBaseQuery.js')).mockBaseQuery
    return mockQuery(args, api, extraOptions)
  }
  return laravelBaseQuery(args, api, extraOptions)
}

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: [
    'Me',
    'User',
    'Role',
    'Product',
    'Category',
    'Warehouse',
    'Stock',
    'Movement',
    'Invoice',
    'Customer',
    'Journal',
    'Account',
    'Employee',
    'Department',
    'Leave',
    'Attendance',
    'Dashboard',
    // Every screen added after the first release reads under this one tag: their
    // documents move money and stock together, so any write refreshes them all.
    'Ops',
  ],
  endpoints: () => ({}),
})

// Helper for list endpoints: tags every row plus a LIST tag for invalidation.
export function listTags(type) {
  return (result) =>
    result?.data
      ? [...result.data.map(({ id }) => ({ type, id })), { type, id: 'LIST' }]
      : [{ type, id: 'LIST' }]
}

// What a write to the books can change. Mutations that post to the ledger or move stock invalidate these.
export const BOOKS = ['Ops', 'Dashboard', 'Account', 'Journal', 'Invoice', 'Stock', 'Product', 'Warehouse', 'Movement', 'Customer', 'Employee']
