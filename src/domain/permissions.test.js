import { describe, expect, test } from 'vitest'
import { can, grant, everything, MODULES, ACTIONS } from './permissions'

describe('can', () => {
  const sales = grant({ sales: ['view', 'create'], products: ['view'] })

  test('true for a granted action', () => {
    expect(can(sales, 'sales', 'create')).toBe(true)
    expect(can(sales, 'products')).toBe(true)
  })

  test('false for an action or module not granted', () => {
    expect(can(sales, 'sales', 'delete')).toBe(false)
    expect(can(sales, 'accounting')).toBe(false)
    expect(can(sales, 'accounting', 'approve')).toBe(false)
  })

  test('false for missing permissions or an unknown module', () => {
    expect(can(undefined, 'sales')).toBe(false)
    expect(can(null, 'sales', 'view')).toBe(false)
    expect(can(sales, 'nope')).toBe(false)
  })

  test('everything grants every action in every module', () => {
    const all = everything()
    expect(MODULES.every((m) => ACTIONS.every((a) => can(all, m, a)))).toBe(true)
  })
})
