import { describe, expect, test } from 'vitest'
import { db } from '../seed/db'
import { callApi } from '../testing'

const entry = (extra = {}) => ({
  date: '2026-12-14',
  description: 'قيد تجربة',
  lines: [
    { account_id: db.accounts.find((a) => a.code === '5209').id, debit: 50, credit: 0 },
    { account_id: db.accounts.find((a) => a.code === '1101').id, debit: 0, credit: 50 },
  ],
  ...extra,
})

describe('the mock API enforces role permissions', () => {
  test('sales cannot add a journal entry, and the message says why in Arabic', () => {
    const res = callApi('POST', '/journal-entries', { as: 'sales@mercado.test', body: entry() })
    expect(res.status).toBe(403)
    expect(res.body.message).toBe('دورك «مبيعات» لا يسمح بإضافة في الحسابات.')
  })

  test('the accountant can add and post one', () => {
    const res = callApi('POST', '/journal-entries', { as: 'accountant@mercado.test', body: entry({ post: true }) })
    expect(res.status).toBe(201)
    expect(res.body.data.status).toBe('posted')
  })

  test('posting a journal entry needs the approve action', () => {
    db.roles.find((r) => r.name === 'marketing').permissions.accounting = ['view', 'create']
    const res = callApi('POST', '/journal-entries', { as: 'marketing@mercado.test', body: entry({ post: true }) })
    expect(res.status).toBe(403)
    expect(res.body.message).toBe('دورك «التسويق الرقمي» لا يسمح باعتماد في الحسابات.')
    expect(callApi('POST', '/journal-entries', { as: 'marketing@mercado.test', body: entry() }).status).toBe(201)
  })

  test('HR cannot change roles', () => {
    const res = callApi('PUT', '/roles/2', { as: 'hr@mercado.test', body: { permissions: {} } })
    expect(res.status).toBe(403)
    expect(res.body.message).toBe('دورك «موارد بشرية» لا يسمح بتعديل في المستخدمون.')
  })

  test('the storekeeper cannot change prices', () => {
    const p = db.products[0]
    const res = callApi('DELETE', `/products/${p.id}`, { as: 'store@mercado.test' })
    expect(res.status).toBe(403)
  })

  test('a role update keeps approve and drops unknown modules and actions', () => {
    const res = callApi('PUT', '/roles/2', {
      body: { permissions: { accounting: ['view', 'approve'], sales: ['view', 'fly'], bogus: ['view'] } },
    })
    expect(res.status).toBe(200)
    const { permissions } = res.body.data
    expect(permissions.accounting).toEqual(['view', 'approve'])
    expect(permissions.sales).toEqual(['view'])
    expect(permissions.bogus).toBeUndefined()
    expect(permissions.settings).toEqual([])
  })

  test('the admin role stays fixed', () => {
    const res = callApi('PUT', '/roles/1', { body: { permissions: {} } })
    expect(res.status).toBe(403)
  })
})
