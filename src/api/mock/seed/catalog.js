// Mercado's catalogue. Print prices for the first six items come from the
// price calculator on mercadoegypt.net; the rest are in the same range.
import { r, daysAgo, isoDateTime } from './context'

export const lines = [
  { id: 'ads', name: 'دعاية وتسويق' },
  { id: 'print', name: 'طباعة' },
]

export const categories = [
  { id: 1, name: 'مطبوعات ورقية', line: 'print' },
  { id: 2, name: 'ستيكرز وتغليف', line: 'print' },
  { id: 3, name: 'لافتات وإعلانات خارجية', line: 'print' },
  { id: 4, name: 'هدايا دعائية', line: 'print' },
  { id: 5, name: 'خامات الطباعة', line: 'print' },
  { id: 6, name: 'هوية بصرية', line: 'ads' },
  { id: 7, name: 'سوشيال ميديا وإعلانات', line: 'ads' },
  { id: 8, name: 'حملات وإنتاج فيديو', line: 'ads' },
]

// key, category, name, unit, cost, retail price, minimum quantity, extra
// bom: materials used per `per` units: [[materialKey, quantity], ...]
const PRINTED = [
  ['cards', 1, 'كروت شخصية', 'كارت', 0.55, 1.5, 100, { presets: [250, 500, 1000, 2500], per: 1000, bom: [['paper300', 0.05], ['ink', 0.02], ['lamination', 0.02]] }],
  ['flyers', 1, 'فلايرز A5', 'فلاير', 0.8, 2.25, 250, { presets: [500, 1000, 2500, 5000], per: 1000, bom: [['paper150', 0.06], ['ink', 0.03]] }],
  ['brochure', 1, 'بروشور مطوي A4', 'بروشور', 2.6, 7, 100, { presets: [250, 500, 1000, 2000], per: 1000, bom: [['paper150', 0.14], ['ink', 0.05]] }],
  ['stickers', 2, 'ستيكرز ولابلز', 'ستيكر', 0.3, 0.9, 500, { presets: [1000, 2000, 5000, 10000], per: 1000, bom: [['vinyl', 0.15]] }],
  ['bags', 2, 'شنط ورق مطبوعة', 'شنطة', 5.2, 12, 100, { presets: [250, 500, 1000, 2500], per: 1000, bom: [['plainbags', 10], ['ink', 0.03]] }],
  ['rollup', 3, 'رول أب 85×200', 'رول أب', 820, 1350, 1, { presets: [1, 2, 5, 10], per: 1, bom: [['stand', 1], ['flex', 0.04]] }],
  ['poster', 1, 'بوستر A3', 'بوستر', 3.4, 9, 50, { presets: [100, 250, 500, 1000], per: 1000, bom: [['paper150', 0.12], ['ink', 0.06]] }],
  ['catalog', 1, 'كتالوج 24 صفحة', 'نسخة', 16, 38, 100, { presets: [200, 500, 1000], per: 1000, bom: [['paper150', 1.2], ['paper300', 0.1], ['ink', 0.3]] }],
  ['boxes', 2, 'علب منتجات مطبوعة', 'علبة', 5.5, 14, 500, { presets: [500, 1000, 2500, 5000], per: 1000, bom: [['duplex', 0.8], ['ink', 0.05], ['lamination', 0.03]] }],
  ['banner', 3, 'بانر فليكس', 'متر مربع', 95, 220, 1, { presets: [4, 6, 10, 20], per: 1, bom: [['flex', 0.02]] }],
  ['shopsign', 3, 'لافتة محل', 'متر مربع', 780, 1600, 2, { presets: [3, 4, 6, 8], per: 1, bom: [['vinyl', 0.03], ['flex', 0.01]], on_website: false }],
  ['notebook', 1, 'دفتر مطبوع A5', 'دفتر', 19, 45, 50, { presets: [100, 200, 500], per: 100, bom: [['paper150', 0.3], ['paper300', 0.02], ['ink', 0.02]] }],
  ['envelope', 1, 'ظرف رسمي مطبوع', 'ظرف', 0.9, 2.4, 500, { presets: [500, 1000, 2000], per: 1000, bom: [['paper150', 0.1], ['ink', 0.01]] }],
  ['spotcards', 1, 'كروت فاخرة سبوت يو في', 'كارت', 1.6, 4.5, 100, { presets: [250, 500, 1000], per: 1000, bom: [['paper300', 0.06], ['ink', 0.02], ['lamination', 0.05]], status: 'draft' }],
  ['calendar', 1, 'تقويم حائط', 'نسخة', 22, 55, 100, { presets: [100, 250], per: 100, bom: [['paper300', 0.15], ['ink', 0.03]], status: 'archived' }],
]

const SERVICES = [
  ['identity', 6, 'هوية بصرية كاملة', 'مشروع', 7200, 18000, 1, { presets: [1] }],
  ['logo', 6, 'تصميم لوجو', 'مشروع', 2400, 6500, 1, { presets: [1] }],
  ['social', 7, 'باقة سوشيال ميديا شهرية', 'شهر', 4100, 9500, 1, { presets: [1, 1, 2, 3] }],
  ['ads', 7, 'إدارة إعلانات ممولة', 'شهر', 2200, 5500, 1, { presets: [1, 1, 2, 3], media: 0.45 }],
  ['campaign', 8, 'حملة إعلانية 360°', 'حملة', 24000, 45000, 1, { presets: [1], media: 0.45, on_website: false }],
  ['motion', 8, 'فيديو موشن جرافيك 30 ث', 'فيديو', 3600, 8500, 1, { presets: [1, 1, 2] }],
  ['photo', 8, 'تصوير منتجات', 'يوم', 2800, 7000, 1, { presets: [1, 1, 2] }],
]

// key, name, unit, cost, retail, minimum, reorder level
const STOCKED = [
  ['mug', 'مج مطبوع بالشعار', 'قطعة', 38, 85, 24, 300],
  ['pen', 'قلم دعائي بالشعار', 'قطعة', 4.5, 12, 100, 2000],
  ['keychain', 'ميدالية معدن بالشعار', 'قطعة', 7, 18, 50, 800],
  ['tshirt', 'تيشيرت قطن مطبوع', 'قطعة', 72, 160, 12, 200],
  ['totebag', 'شنطة قماش مطبوعة', 'قطعة', 28, 65, 25, 300],
]

// key, name, unit, cost, reorder level
const MATERIALS = [
  ['paper150', 'ورق كوشيه 150 جم', 'رزمة', 1450, 40],
  ['paper300', 'ورق كوشيه 300 جم', 'رزمة', 2600, 25],
  ['duplex', 'كرتون دوبلكس', 'رزمة', 3100, 15],
  ['ink', 'حبر أوفست CMYK', 'كيلو', 780, 60],
  ['vinyl', 'فينيل لاصق', 'رول', 2200, 12],
  ['flex', 'فليكس بانر', 'رول', 3400, 8],
  ['stand', 'استاند رول أب', 'قطعة', 650, 20],
  ['lamination', 'سلوفان مط', 'رول', 1250, 10],
  ['plainbags', 'شنط ورق سادة', 'رزمة 100', 380, 50],
]

// Company price: 10% off, rounded to what a price list would show.
function b2b(price) {
  const v = price * 0.9
  if (v >= 1000) return Math.round(v / 50) * 50
  if (v >= 20) return Math.round(v)
  return Math.round(v * 20) / 20
}

const updated = () => isoDateTime(daysAgo(r.int(0, 120)))

export const products = []
let seq = 0
const add = (p) => products.push({ id: ++seq, vendor_id: null, barcode: '', reorder_level: 0, on_website: false, status: 'active', updated_at: updated(), ...p })

PRINTED.forEach(([key, category_id, name, unit, cost, sale, min, extra], i) =>
  add({
    key,
    sku: `PR-${101 + i}`,
    name,
    type: 'printed',
    line: 'print',
    category_id,
    unit,
    cost_price: cost,
    sale_price: sale,
    b2b_price: b2b(sale),
    min_qty: min,
    presets: extra.presets,
    bom: { per: extra.per, items: extra.bom },
    on_website: extra.on_website ?? true,
    status: extra.status ?? 'active',
  }),
)
SERVICES.forEach(([key, category_id, name, unit, cost, sale, min, extra], i) =>
  add({
    key,
    sku: `SV-${201 + i}`,
    name,
    type: 'service',
    line: 'ads',
    category_id,
    unit,
    cost_price: cost,
    sale_price: sale,
    b2b_price: b2b(sale),
    min_qty: min,
    presets: extra.presets,
    media_share: extra.media ?? 0,
    on_website: extra.on_website ?? true,
  }),
)
STOCKED.forEach(([key, name, unit, cost, sale, min, reorder], i) =>
  add({
    key,
    sku: `GF-${301 + i}`,
    barcode: `622${String(r.int(1000000000, 9999999999))}`,
    name,
    type: 'stocked',
    line: 'print',
    category_id: 4,
    unit,
    cost_price: cost,
    sale_price: sale,
    b2b_price: b2b(sale),
    min_qty: min,
    reorder_level: reorder,
    on_website: true,
  }),
)
MATERIALS.forEach(([key, name, unit, cost, reorder], i) =>
  add({
    key,
    sku: `MT-${401 + i}`,
    barcode: `622${String(r.int(1000000000, 9999999999))}`,
    name,
    type: 'material',
    line: 'print',
    category_id: 5,
    unit,
    cost_price: cost,
    sale_price: null,
    b2b_price: null,
    min_qty: 1,
    reorder_level: reorder,
  }),
)

export const productByKey = Object.fromEntries(products.map((p) => [p.key, p]))

// Materials sit in the store and on the press floor; finished goods in the
// finished-goods store and the Nasr City showroom.
export const warehouses = [
  { id: 1, code: 'WH-MAT', name: 'مخزن الخامات', city: 'العبور', manager_id: null, capacity: 900, holds: 'material' },
  { id: 2, code: 'WH-PRS', name: 'مخزن خط الإنتاج بالمطبعة', city: 'العبور', manager_id: null, capacity: 220, holds: 'material' },
  { id: 3, code: 'WH-FG', name: 'مخزن المنتجات الجاهزة', city: 'العبور', manager_id: null, capacity: 16000, holds: 'stocked' },
  { id: 4, code: 'WH-NSR', name: 'معرض مدينة نصر', city: 'القاهرة', manager_id: null, capacity: 4000, holds: 'stocked' },
]
