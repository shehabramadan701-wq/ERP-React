// In-memory database for the mock API. Everything here is invented:
// the company "مشكاة للتوريدات الكهربائية" and every person and customer in it.

import { createRandom, today, daysAgo, daysFrom, isoDate, isoDateTime } from './random'

const r = createRandom()
const NOW = today()

/* ------------------------------------------------------------------ */
/* People                                                              */
/* ------------------------------------------------------------------ */

const FIRST_M = ['أحمد', 'محمد', 'محمود', 'مصطفى', 'عمر', 'يوسف', 'كريم', 'طارق', 'حسام', 'إسلام', 'شريف', 'هشام', 'عمرو', 'خالد', 'وليد', 'أيمن', 'سامح', 'رامي', 'مينا', 'بيتر', 'إبراهيم', 'حسن', 'علي', 'زياد']
const FIRST_F = ['منى', 'سارة', 'نورهان', 'ياسمين', 'دينا', 'ريهام', 'هبة', 'مريم', 'إيمان', 'شيماء', 'آية', 'رنا', 'نهى', 'مروة', 'فاطمة', 'سلمى', 'ندى', 'مارينا']
const LAST = ['عبد العزيز', 'الشافعي', 'حمدي', 'السيد', 'فتحي', 'منصور', 'سليمان', 'رشدي', 'عبد الحميد', 'جاد', 'النجار', 'إسماعيل', 'شكري', 'عادل', 'فوزي', 'حلمي', 'بدوي', 'عزمي', 'نصار', 'الدسوقي', 'رزق', 'زكي', 'جرجس', 'فهمي']
const LATIN = { 'أحمد': 'ahmed', 'محمد': 'mohamed', 'محمود': 'mahmoud', 'مصطفى': 'mostafa', 'عمر': 'omar', 'يوسف': 'youssef', 'كريم': 'karim', 'طارق': 'tarek', 'حسام': 'hossam', 'إسلام': 'eslam', 'شريف': 'sherif', 'هشام': 'hesham', 'عمرو': 'amr', 'خالد': 'khaled', 'وليد': 'walid', 'أيمن': 'ayman', 'سامح': 'sameh', 'رامي': 'rami', 'مينا': 'mina', 'بيتر': 'peter', 'إبراهيم': 'ibrahim', 'حسن': 'hassan', 'علي': 'ali', 'زياد': 'ziad', 'منى': 'mona', 'سارة': 'sara', 'نورهان': 'nourhan', 'ياسمين': 'yasmin', 'دينا': 'dina', 'ريهام': 'reham', 'هبة': 'heba', 'مريم': 'mariam', 'إيمان': 'eman', 'شيماء': 'shaimaa', 'آية': 'aya', 'رنا': 'rana', 'نهى': 'noha', 'مروة': 'marwa', 'فاطمة': 'fatma', 'سلمى': 'salma', 'ندى': 'nada', 'مارينا': 'marina' }

const usedNames = new Set()
function person() {
  for (;;) {
    const female = r.chance(0.42)
    const first = r.pick(female ? FIRST_F : FIRST_M)
    const name = `${first} ${r.pick(LAST)}`
    if (usedNames.has(name)) continue
    usedNames.add(name)
    return { name, first, latin: LATIN[first] }
  }
}
const phone = () => `01${r.pick(['0', '1', '2', '5'])}${String(r.int(10000000, 99999999))}`

/* ------------------------------------------------------------------ */
/* Roles & users                                                        */
/* ------------------------------------------------------------------ */

export const MODULES = ['dashboard', 'users', 'accounting', 'products', 'inventory', 'hr']
const ALL = ['view', 'create', 'update', 'delete']
const grant = (map) => Object.fromEntries(MODULES.map((m) => [m, map[m] ?? []]))

const roles = [
  { id: 1, name: 'admin', label: 'مدير النظام', description: 'كل الصلاحيات، بما فيها إدارة المستخدمين.', permissions: grant(Object.fromEntries(MODULES.map((m) => [m, ALL]))) },
  { id: 2, name: 'accountant', label: 'محاسب', description: 'الفواتير والقيود ودليل الحسابات.', permissions: grant({ dashboard: ['view'], accounting: ALL, products: ['view'] }) },
  { id: 3, name: 'storekeeper', label: 'أمين مخزن', description: 'حركات المخزون والجرد بين المخازن.', permissions: grant({ dashboard: ['view'], products: ['view', 'update'], inventory: ['view', 'create', 'update'] }) },
  { id: 4, name: 'hr', label: 'موارد بشرية', description: 'الموظفون والإجازات والحضور.', permissions: grant({ dashboard: ['view'], hr: ALL }) },
  { id: 5, name: 'sales', label: 'مبيعات', description: 'إصدار الفواتير ومتابعة العملاء.', permissions: grant({ dashboard: ['view'], accounting: ['view', 'create'], products: ['view'], inventory: ['view'] }) },
  { id: 6, name: 'viewer', label: 'مشاهد', description: 'قراءة فقط في كل الأقسام.', permissions: grant(Object.fromEntries(MODULES.map((m) => [m, ['view']]))) },
]

const users = []
users.push({
  id: 1,
  name: 'يوسف عبد العزيز',
  email: 'admin@mishkah.test',
  phone: '01012345678',
  role: 'admin',
  status: 'active',
  last_login_at: isoDateTime(new Date(Date.now() - 4 * 60_000)),
  created_at: isoDateTime(daysAgo(540)),
})
usedNames.add('يوسف عبد العزيز')
const roleWeights = ['sales', 'sales', 'sales', 'storekeeper', 'storekeeper', 'accountant', 'accountant', 'hr', 'viewer', 'admin']
for (let i = 2; i <= 31; i++) {
  const p = person()
  const status = i % 11 === 0 ? 'suspended' : i % 7 === 0 ? 'invited' : 'active'
  const minutesAgo = r.chance(0.5) ? r.int(5, 600) : r.int(600, 60 * 24 * 20)
  users.push({
    id: i,
    name: p.name,
    email: `${p.latin}.${i}@mishkah.test`,
    phone: phone(),
    role: r.pick(roleWeights),
    status,
    last_login_at: status === 'invited' ? null : isoDateTime(new Date(Date.now() - minutesAgo * 60_000)),
    created_at: isoDateTime(daysAgo(r.int(10, 520))),
  })
}

/* ------------------------------------------------------------------ */
/* Catalogue                                                            */
/* ------------------------------------------------------------------ */

const categories = [
  { id: 1, name: 'كابلات وأسلاك' },
  { id: 2, name: 'إضاءة' },
  { id: 3, name: 'مفاتيح وبرايز' },
  { id: 4, name: 'قواطع ولوحات توزيع' },
  { id: 5, name: 'عدد يدوية' },
  { id: 6, name: 'عدد كهربائية' },
]

// [category, name, unit, cost]
const CATALOGUE = [
  [1, 'سلك نحاس 1.5 مم — لفة 100 م', 'لفة', 1850],
  [1, 'سلك نحاس 2.5 مم — لفة 100 م', 'لفة', 2950],
  [1, 'سلك نحاس 4 مم — لفة 100 م', 'لفة', 4600],
  [1, 'سلك نحاس 6 مم — لفة 100 م', 'لفة', 6900],
  [1, 'كابل أرضي 3×16 مم', 'متر', 310],
  [1, 'كابل أرضي 4×25 مم', 'متر', 540],
  [1, 'كابل شبكة CAT6 — كرتونة 305 م', 'كرتونة', 2400],
  [1, 'خرطوم كهرباء مرن 16 مم — لفة 50 م', 'لفة', 210],
  [1, 'ماسورة PVC 20 مم — 3 م', 'قطعة', 28],
  [1, 'كابل محوري RG6 — لفة 100 م', 'لفة', 980],
  [2, 'لمبة LED 9 وات — أبيض', 'قطعة', 32],
  [2, 'لمبة LED 12 وات — أبيض', 'قطعة', 41],
  [2, 'لمبة LED 18 وات — أصفر', 'قطعة', 58],
  [2, 'كشاف بانل 60×60 — 48 وات', 'قطعة', 390],
  [2, 'سبوت سقف مدفون 7 وات', 'قطعة', 75],
  [2, 'كشاف خارجي 100 وات IP65', 'قطعة', 620],
  [2, 'شريط LED 5 م — أبيض دافئ', 'لفة', 145],
  [2, 'وحدة إضاءة طوارئ', 'قطعة', 260],
  [2, 'كشاف شارع 150 وات', 'قطعة', 1450],
  [2, 'لمبة فلورسنت T8 — 120 سم', 'قطعة', 48],
  [3, 'مفتاح إضاءة مفرد', 'قطعة', 26],
  [3, 'مفتاح إضاءة مزدوج', 'قطعة', 38],
  [3, 'بريزة شوكو مفردة', 'قطعة', 34],
  [3, 'بريزة شوكو مزدوجة', 'قطعة', 52],
  [3, 'بريزة تليفون ونت', 'قطعة', 45],
  [3, 'مفتاح سخان 20 أمبير', 'قطعة', 72],
  [3, 'علبة تجميع 10×10', 'قطعة', 14],
  [3, 'مشترك كهرباء 4 مخارج بسلك 3 م', 'قطعة', 115],
  [3, 'فيشة ثلاثية 16 أمبير', 'قطعة', 22],
  [3, 'ديمر إضاءة 500 وات', 'قطعة', 95],
  [4, 'قاطع أحادي 16 أمبير', 'قطعة', 85],
  [4, 'قاطع أحادي 32 أمبير', 'قطعة', 98],
  [4, 'قاطع ثلاثي 63 أمبير', 'قطعة', 640],
  [4, 'قاطع تسرب أرضي 40 أمبير', 'قطعة', 720],
  [4, 'لوحة توزيع 12 خط', 'قطعة', 410],
  [4, 'لوحة توزيع 24 خط', 'قطعة', 780],
  [4, 'كونتاكتور 25 أمبير', 'قطعة', 530],
  [4, 'عداد كهرباء ثلاثي', 'قطعة', 1650],
  [4, 'مانع صواعق', 'قطعة', 880],
  [4, 'ريلاي حماية جهد', 'قطعة', 360],
  [5, 'مفك اختبار كهرباء', 'قطعة', 18],
  [5, 'طقم مفكات عازلة 7 قطع', 'طقم', 240],
  [5, 'زرادية عازلة 8 بوصة', 'قطعة', 165],
  [5, 'قصافة أسلاك 6 بوصة', 'قطعة', 120],
  [5, 'كماشة تقشير أسلاك', 'قطعة', 140],
  [5, 'شريط لحام أسود', 'قطعة', 9],
  [5, 'متر قياس 5 م', 'قطعة', 55],
  [5, 'ميزان مياه 60 سم', 'قطعة', 130],
  [6, 'شنيور كهربائي 750 وات', 'قطعة', 1350],
  [6, 'هيلتي تكسير 1500 وات', 'قطعة', 4200],
  [6, 'صاروخ قطعية 4.5 بوصة', 'قطعة', 980],
  [6, 'مثقاب لاسلكي 18 فولت', 'قطعة', 2650],
  [6, 'مسدس شمع حراري', 'قطعة', 260],
  [6, 'جهاز قياس ملتيميتر رقمي', 'قطعة', 420],
  [6, 'كاوية لحام 60 وات', 'قطعة', 150],
  [6, 'منشار أركيت 650 وات', 'قطعة', 1550],
]

const products = CATALOGUE.map(([category_id, name, unit, cost], i) => {
  const id = i + 1
  const margin = 1.18 + r.next() * 0.22
  const reorder = cost > 1500 ? r.int(3, 8) : cost > 300 ? r.int(10, 25) : r.int(40, 120)
  return {
    id,
    sku: `MSK-${String(category_id).padStart(2, '0')}${String(id).padStart(3, '0')}`,
    barcode: `622${String(r.int(1000000000, 9999999999))}`,
    name,
    category_id,
    unit,
    cost_price: cost,
    sale_price: r.round(cost * margin, cost > 100 ? 5 : 1),
    reorder_level: reorder,
    status: id % 19 === 0 ? 'draft' : id === 20 ? 'archived' : 'active',
    updated_at: isoDateTime(daysAgo(r.int(0, 90))),
  }
})

/* ------------------------------------------------------------------ */
/* Inventory                                                            */
/* ------------------------------------------------------------------ */

const warehouses = [
  { id: 1, code: 'WH-10R', name: 'المخزن الرئيسي', city: 'العاشر من رمضان', manager_id: null, capacity: 12000 },
  { id: 2, code: 'WH-NSR', name: 'فرع مدينة نصر', city: 'القاهرة', manager_id: null, capacity: 3500 },
  { id: 3, code: 'WH-ALX', name: 'فرع برج العرب', city: 'الإسكندرية', manager_id: null, capacity: 5000 },
  { id: 4, code: 'WH-AST', name: 'فرع أسيوط', city: 'أسيوط', manager_id: null, capacity: 2200 },
]

// stock[productId][warehouseId] = qty
const stock = {}
for (const p of products) {
  stock[p.id] = {}
  const base = p.reorder_level
  for (const w of warehouses) {
    const share = w.id === 1 ? 2.4 : w.id === 3 ? 1.1 : 0.6
    let qty = Math.round(base * share * (0.4 + r.next() * 1.6))
    if (r.chance(0.08)) qty = 0
    stock[p.id][w.id] = qty
  }
}
// A few products deliberately below their reorder point so the alerts have something to say.
for (const id of [2, 12, 23, 31, 41, 46, 52]) {
  const p = products[id - 1]
  stock[id] = { 1: Math.max(1, Math.floor(p.reorder_level * 0.35)), 2: 0, 3: Math.floor(p.reorder_level * 0.2), 4: 0 }
}
for (const id of [14, 50]) stock[id] = { 1: 0, 2: 0, 3: 0, 4: 0 }

const MOVE_NOTES = {
  in: ['استلام من المورد', 'مرتجع من عميل', 'استلام أمر شراء'],
  out: ['صرف لفاتورة بيع', 'صرف لمشروع', 'تالف'],
  transfer: ['تحويل لتغطية طلبات الفرع', 'إعادة توزيع'],
  adjustment: ['تسوية جرد ربع سنوي', 'فرق جرد'],
}

const movements = []
for (let i = 1; i <= 96; i++) {
  const type = r.pick(['in', 'in', 'out', 'out', 'out', 'transfer', 'adjustment'])
  const p = r.pick(products)
  const from = type === 'in' ? null : r.pick(warehouses).id
  let to = type === 'out' || type === 'adjustment' ? null : r.pick(warehouses).id
  if (type === 'transfer' && to === from) to = from === 1 ? 2 : 1
  const at = new Date(daysAgo(Math.floor((96 - i) * 0.6)).getTime() + r.int(8, 17) * 3_600_000)
  movements.push({
    id: i,
    reference: `STK-${at.getFullYear()}-${String(400 + i).padStart(4, '0')}`,
    type,
    product_id: p.id,
    quantity: type === 'adjustment' ? r.pick([-3, -2, -1, 1, 2]) : Math.max(1, Math.round(p.reorder_level * (0.2 + r.next()))),
    from_warehouse_id: type === 'adjustment' ? r.pick(warehouses).id : from,
    to_warehouse_id: to,
    user_id: r.pick([1, 3, 5, 8, 12]),
    note: r.pick(MOVE_NOTES[type]),
    created_at: isoDateTime(at),
  })
}
movements.reverse()

/* ------------------------------------------------------------------ */
/* Customers, invoices, accounts                                        */
/* ------------------------------------------------------------------ */

const customers = [
  'مؤسسة البنّاء الحديث للمقاولات', 'الريادة للتشطيبات', 'مكتب م. سامح فوزي الهندسي', 'دار الأمل للإنشاءات', 'مجموعة الشروق العقارية',
  'ورشة الحاج سيد للكهرباء', 'الصفا للتوكيلات التجارية', 'مصنع الوادي للبلاستيك', 'فندق نسيم البحر', 'مستشفى الرحمة التخصصي',
  'مدارس المستقبل الخاصة', 'النخبة للمقاولات الكهربائية', 'معرض الأمانة للأدوات المنزلية', 'شركة الأفق للتطوير العمراني', 'مول الياسمين التجاري',
  'جمعية الإسكان التعاوني بالمعادي', 'مكتب الإتقان للديكور', 'السلام للمقاولات العامة', 'محلات أبو العلا للكهرباء', 'مصنع النسيم للأعلاف',
].map((name, i) => ({ id: i + 1, name, phone: phone(), city: r.pick(['القاهرة', 'الجيزة', 'الإسكندرية', 'العاشر من رمضان', 'أسيوط', 'المنصورة']) }))

const invoices = []
for (let i = 1; i <= 84; i++) {
  const issue = daysAgo(Math.floor((84 - i) * 1.45) + r.int(0, 1))
  const terms = r.pick([0, 15, 30, 30, 45, 60])
  const due = daysFrom(terms, issue)
  const items = []
  const lines = r.int(1, 4)
  for (let j = 0; j < lines; j++) {
    const p = r.pick(products)
    const qty = p.sale_price > 1000 ? r.int(1, 6) : p.sale_price > 200 ? r.int(4, 30) : r.int(20, 220)
    items.push({ product_id: p.id, description: p.name, quantity: qty, unit_price: p.sale_price })
  }
  const subtotal = items.reduce((s, it) => s + it.quantity * it.unit_price, 0)
  const tax = Math.round(subtotal * 0.14)
  const total = subtotal + tax
  const age = Math.round((NOW - issue) / 86_400_000)
  let paid
  if (i > 81 && r.chance(0.6)) paid = null // drafts
  else if (age > 70) paid = r.chance(0.82) ? total : r.round(total * 0.4, 50)
  else if (age > 25) paid = r.chance(0.55) ? total : r.chance(0.5) ? r.round(total * 0.5, 50) : 0
  else paid = r.chance(0.3) ? total : 0
  invoices.push({
    id: i,
    number: `INV-${issue.getFullYear()}-${String(1180 + i).padStart(5, '0')}`,
    customer_id: r.pick(customers).id,
    issue_date: isoDate(issue),
    due_date: isoDate(due),
    items,
    subtotal,
    tax,
    total,
    paid: paid ?? 0,
    is_draft: paid === null,
    created_at: isoDateTime(issue),
  })
}
invoices.reverse()

const accounts = [
  { id: 1, code: '1', name: 'الأصول', type: 'asset', parent_id: null },
  { id: 2, code: '11', name: 'الأصول المتداولة', type: 'asset', parent_id: 1 },
  { id: 3, code: '1101', name: 'النقدية بالخزينة', type: 'asset', parent_id: 2, balance: 184_320 },
  { id: 4, code: '1102', name: 'الحساب البنكي الجاري', type: 'asset', parent_id: 2, balance: 2_614_900 },
  { id: 5, code: '1103', name: 'العملاء', type: 'asset', parent_id: 2, balance: 0 },
  { id: 6, code: '1104', name: 'المخزون', type: 'asset', parent_id: 2, balance: 0 },
  { id: 7, code: '12', name: 'الأصول الثابتة', type: 'asset', parent_id: 1 },
  { id: 8, code: '1201', name: 'سيارات النقل', type: 'asset', parent_id: 7, balance: 1_350_000 },
  { id: 9, code: '1202', name: 'أثاث وتجهيزات مكتبية', type: 'asset', parent_id: 7, balance: 212_500 },
  { id: 10, code: '2', name: 'الخصوم', type: 'liability', parent_id: null },
  { id: 11, code: '2101', name: 'الموردون', type: 'liability', parent_id: 10, balance: 1_128_400 },
  { id: 12, code: '2102', name: 'ضريبة القيمة المضافة المستحقة', type: 'liability', parent_id: 10, balance: 96_210 },
  { id: 13, code: '2103', name: 'رواتب مستحقة', type: 'liability', parent_id: 10, balance: 0 },
  { id: 14, code: '3', name: 'حقوق الملكية', type: 'equity', parent_id: null },
  { id: 15, code: '3101', name: 'رأس المال', type: 'equity', parent_id: 14, balance: 4_000_000 },
  { id: 16, code: '3102', name: 'أرباح محتجزة', type: 'equity', parent_id: 14, balance: 0 },
  { id: 17, code: '4', name: 'الإيرادات', type: 'revenue', parent_id: null },
  { id: 18, code: '4101', name: 'المبيعات', type: 'revenue', parent_id: 17, balance: 0 },
  { id: 19, code: '4102', name: 'مردودات المبيعات', type: 'revenue', parent_id: 17, balance: -42_800 },
  { id: 20, code: '4201', name: 'إيرادات أخرى', type: 'revenue', parent_id: 17, balance: 18_650 },
  { id: 21, code: '5', name: 'المصروفات', type: 'expense', parent_id: null },
  { id: 22, code: '5101', name: 'تكلفة البضاعة المباعة', type: 'expense', parent_id: 21, balance: 0 },
  { id: 23, code: '5201', name: 'رواتب وأجور', type: 'expense', parent_id: 21, balance: 0 },
  { id: 24, code: '5202', name: 'إيجارات', type: 'expense', parent_id: 21, balance: 360_000 },
  { id: 25, code: '5203', name: 'كهرباء ومياه', type: 'expense', parent_id: 21, balance: 48_700 },
  { id: 26, code: '5204', name: 'نقل ومشال', type: 'expense', parent_id: 21, balance: 92_350 },
]

const journal = []
const JV_TEMPLATES = [
  ['تحصيل من عميل', 4, 5],
  ['سداد لمورد', 11, 4],
  ['إيداع نقدية بالبنك', 4, 3],
  ['سداد إيجار فرع مدينة نصر', 24, 4],
  ['فاتورة كهرباء المخزن الرئيسي', 25, 3],
  ['مصاريف نقل شحنة الإسكندرية', 26, 3],
  ['صرف رواتب الشهر', 23, 4],
  ['قيد مردودات مبيعات', 19, 5],
]
for (let i = 1; i <= 46; i++) {
  const [description, debit, credit] = r.pick(JV_TEMPLATES)
  const amount = description.includes('رواتب') ? 412_600 : r.round(r.int(2_000, 180_000), 50)
  const date = daysAgo(Math.floor((46 - i) * 2.2))
  journal.push({
    id: i,
    number: `JV-${date.getFullYear()}-${String(300 + i).padStart(4, '0')}`,
    date: isoDate(date),
    description,
    status: i > 43 ? 'draft' : 'posted',
    created_by: r.pick([1, 6, 7]),
    lines: [
      { account_id: debit, debit: amount, credit: 0 },
      { account_id: credit, debit: 0, credit: amount },
    ],
  })
}
journal.reverse()

/* ------------------------------------------------------------------ */
/* HR                                                                   */
/* ------------------------------------------------------------------ */

const departments = [
  { id: 1, name: 'الإدارة العامة' },
  { id: 2, name: 'المبيعات' },
  { id: 3, name: 'المخازن والتوزيع' },
  { id: 4, name: 'الحسابات' },
  { id: 5, name: 'الموارد البشرية' },
  { id: 6, name: 'خدمة العملاء' },
]
const TITLES = {
  1: ['المدير العام', 'مدير العمليات', 'سكرتير تنفيذي'],
  2: ['مدير المبيعات', 'مندوب مبيعات', 'مندوب مبيعات أول', 'منسق مبيعات'],
  3: ['مدير المخازن', 'أمين مخزن', 'سائق نقل', 'عامل تحميل', 'مسؤول جرد'],
  4: ['رئيس الحسابات', 'محاسب', 'محاسب تكاليف', 'أمين خزينة'],
  5: ['مدير الموارد البشرية', 'أخصائي شؤون عاملين'],
  6: ['مشرف خدمة العملاء', 'ممثل خدمة عملاء'],
}
const SALARY = { 'المدير العام': 68000, 'مدير العمليات': 42000, 'مدير المبيعات': 36000, 'مدير المخازن': 28000, 'رئيس الحسابات': 32000, 'مدير الموارد البشرية': 30000 }
const DEPT_WEIGHT = [2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 6, 6, 6, 1]

const employees = []
for (let i = 1; i <= 52; i++) {
  const p = i === 1 ? { name: 'يوسف عبد العزيز', latin: 'youssef' } : person()
  const department_id = i === 1 ? 1 : r.pick(DEPT_WEIGHT)
  const titles = TITLES[department_id]
  const job_title = i === 1 ? 'المدير العام' : r.chance(0.12) ? titles[0] : r.pick(titles.slice(1).length ? titles.slice(1) : titles)
  const status = i % 17 === 0 ? 'terminated' : i % 9 === 0 ? 'on_leave' : 'active'
  employees.push({
    id: i,
    code: `EMP-${String(1000 + i)}`,
    name: p.name,
    email: `${p.latin}.${1000 + i}@mishkah.test`,
    phone: phone(),
    department_id,
    job_title,
    hire_date: isoDate(daysAgo(r.int(60, 2600))),
    salary: SALARY[job_title] ?? r.round(r.int(7500, 21000), 250),
    status,
  })
}
const heads = { 1: 1 }
for (const d of departments) {
  if (heads[d.id]) continue
  heads[d.id] = employees.find((e) => e.department_id === d.id && e.status === 'active')?.id ?? null
}
for (const d of departments) d.head_id = heads[d.id]
warehouses.forEach((w, i) => {
  const keepers = employees.filter((e) => e.department_id === 3)
  w.manager_id = keepers[i % keepers.length]?.id ?? null
})

const LEAVE_TYPES = ['annual', 'annual', 'annual', 'sick', 'casual', 'unpaid']
const LEAVE_REASONS = { annual: 'إجازة سنوية', sick: 'ظرف صحي — مرفق تقرير طبي', casual: 'ظرف عائلي طارئ', unpaid: 'سفر خارج البلاد' }
const leaves = []
for (let i = 1; i <= 22; i++) {
  const e = r.pick(employees.filter((x) => x.status !== 'terminated'))
  const type = r.pick(LEAVE_TYPES)
  const pending = i > 17
  const start = pending ? daysFrom(r.int(2, 20)) : daysAgo(r.int(3, 120))
  const days = type === 'sick' ? r.int(1, 4) : type === 'casual' ? 1 : r.int(2, 10)
  leaves.push({
    id: i,
    employee_id: e.id,
    type,
    start_date: isoDate(start),
    end_date: isoDate(daysFrom(days - 1, start)),
    days,
    reason: LEAVE_REASONS[type],
    status: pending ? 'pending' : r.chance(0.86) ? 'approved' : 'rejected',
    created_at: isoDateTime(daysAgo(pending ? r.int(0, 3) : r.int(5, 130))),
  })
}
leaves.sort((a, b) => (a.created_at < b.created_at ? 1 : -1))

// Today's attendance board.
const attendance = employees
  .filter((e) => e.status !== 'terminated')
  .map((e) => {
    if (e.status === 'on_leave') return { employee_id: e.id, state: 'leave', check_in: null }
    const roll = r.next()
    if (roll < 0.06) return { employee_id: e.id, state: 'absent', check_in: null }
    const late = roll < 0.18
    const minutes = late ? r.int(20, 75) : r.int(-25, 10)
    const t = new Date(NOW.getTime() + (9 * 60 + minutes) * 60_000)
    return { employee_id: e.id, state: late ? 'late' : 'present', check_in: isoDateTime(t) }
  })

/* ------------------------------------------------------------------ */
/* Daily sales series (for charts)                                      */
/* ------------------------------------------------------------------ */

const dailySales = []
for (let d = 200; d >= 0; d--) {
  const date = daysAgo(d)
  const dow = date.getDay() // 5 = Friday
  const trend = 1 + (200 - d) * 0.0016
  const week = dow === 5 ? 0.18 : dow === 6 ? 0.62 : 1
  const monthEnd = date.getDate() > 24 ? 1.12 : 1
  const noise = 0.78 + r.next() * 0.44
  const value = Math.round(52_000 * trend * week * monthEnd * noise)
  dailySales.push({ date: isoDate(date), value, cash_share: 0.28 + r.next() * 0.16 })
}

export const db = {
  roles,
  users,
  categories,
  products,
  warehouses,
  stock,
  movements,
  customers,
  invoices,
  accounts,
  journal,
  departments,
  employees,
  leaves,
  attendance,
  dailySales,
}

export function nextId(collection) {
  return collection.reduce((m, x) => Math.max(m, x.id), 0) + 1
}
