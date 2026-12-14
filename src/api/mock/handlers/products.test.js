import { describe, expect, test } from 'vitest'
import { db } from '../seed/db'
import { callApi } from '../testing'

const printed = (extra = {}) => ({
  name: 'كروت دعوة مطبوعة',
  sku: 'PR-199',
  type: 'printed',
  line: 'print',
  category_id: db.categories.find((c) => c.line === 'print').id,
  unit: 'كارت',
  cost_price: 0.8,
  sale_price: 2.5,
  b2b_price: 2.2,
  min_qty: 100,
  on_website: true,
  ...extra,
})

describe('products API', () => {
  test('a B2B price above the retail price is refused on b2b_price', () => {
    const res = callApi('POST', '/products', { body: printed({ b2b_price: 2.75 }) })
    expect(res.status).toBe(422)
    expect(res.body.errors.b2b_price).toEqual(['سعر الشركات أعلى من سعر الأفراد.'])
  })

  test('a printed product is created without stock', () => {
    const res = callApi('POST', '/products', { body: printed() })
    expect(res.status).toBe(201)
    expect(res.body.data).toMatchObject({ type: 'printed', line: 'print', b2b_price: 2.2, min_qty: 100, stock_qty: null })
    expect(db.stock[res.body.data.id]).toBeUndefined()
  })

  test('a material needs no sale price and gets stock rows in material warehouses only', () => {
    const res = callApi('POST', '/products', {
      body: printed({ name: 'ورق كرافت', sku: 'MT-499', type: 'material', sale_price: '', b2b_price: '', unit: 'رزمة', cost_price: 900, reorder_level: 10 }),
    })
    expect(res.status).toBe(201)
    expect(res.body.data).toMatchObject({ sale_price: null, b2b_price: null, on_website: false, stock_qty: 0 })
    const holds = db.warehouses.filter((w) => w.holds === 'material').map((w) => String(w.id))
    expect(Object.keys(db.stock[res.body.data.id])).toEqual(holds)
  })

  test('warehouses say which kind of item they hold', () => {
    const res = callApi('GET', '/warehouses')
    const holds = Object.fromEntries(res.body.data.map((w) => [w.name, w.holds]))
    expect(holds['مخزن الخامات']).toBe('material')
    expect(holds['مخزن المنتجات الجاهزة']).toBe('stocked')
  })

  test('stock rows leave warehouses that cannot hold the item empty', () => {
    const res = callApi('GET', '/stock', { query: { search: 'قلم دعائي' } })
    const [pen] = res.body.data
    const byName = (name) => pen.by_warehouse[db.warehouses.find((w) => w.name === name).id]
    expect(byName('مخزن الخامات')).toBeNull()
    expect(typeof byName('مخزن المنتجات الجاهزة')).toBe('number')
  })
})
