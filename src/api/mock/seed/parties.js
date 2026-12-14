// Customers and suppliers. Every name here is invented.
import { r, daysAgo, isoDate } from './context'
import { person, phone } from './people'

const COMPANIES = [
  'مطاعم زعتر وسمسم', 'صيدليات الحياة الطبية', 'مدارس الرواد الدولية', 'مستشفى الرحمة التخصصي', 'الأفق للتطوير العقاري',
  'كافيه حبّة بن', 'معارض الأمانة للأثاث', 'مصنع الوادي للصناعات الغذائية', 'عيادات سمايل للأسنان', 'جيم باور زون',
  'فندق نسيم البحر', 'النخبة للسياحة والسفر', 'مجموعة الشروق العقارية', 'أكاديمية المستقبل للتدريب', 'محلات السعادة للملابس',
  'دلتا فارما للأدوية', 'مول الياسمين التجاري', 'مركز الشفاء للأشعة', 'مخابز العيلة', 'رواد للحلول التقنية',
  'معرض الصفوة للسيارات', 'جمعية مستثمري العبور', 'مصنع النسيم للمنظفات', 'الحسيني للعطور', 'أسماك البحر الأحمر',
  'أمان لخدمات التأمين', 'معهد الأمل للغات', 'مكتب المهندس للاستشارات', 'نيل للمقاولات العامة', 'ستوديو لمسة للتصميم الداخلي',
  'مزارع الخير للدواجن', 'منتجع الواحة السياحي', 'ماركت البركة', 'النور للأجهزة الإلكترونية', 'عيادات جلو للتجميل',
  'الفجر للنقل والشحن', 'حلواني الشرق', 'كيدز لاند للتعليم المبكر', 'إيليت للعقارات', 'الدلتا للبلاستيك',
]
const CITIES = ['القاهرة', 'الجيزة', 'العبور', 'مدينة نصر', 'الإسكندرية', 'المنصورة', 'الشروق', '6 أكتوبر']

export const customers = []
COMPANIES.forEach((name, i) => {
  customers.push({
    id: i + 1,
    code: `CUS-${String(1001 + i)}`,
    name,
    type: 'company',
    phone: phone(),
    city: r.pick(CITIES),
    payment_terms: r.pick([15, 30, 30, 30, 45, 60]),
    credit_limit: r.round(r.int(40_000, 400_000), 10_000),
    created_at: isoDate(daysAgo(r.int(380, 1800))),
  })
})
for (let i = 0; i < 64; i++) {
  const p = person()
  customers.push({
    id: customers.length + 1,
    code: `CUS-${String(1001 + customers.length)}`,
    name: p.name,
    type: 'individual',
    phone: phone(),
    city: r.pick(CITIES),
    payment_terms: 0,
    credit_limit: 0,
    created_at: isoDate(daysAgo(r.int(5, 900))),
  })
}

// supplies: material keys (or 'stocked' for promotional goods)
export const suppliers = [
  { id: 1, name: 'مصانع الورق الحديثة', category: 'ورق وكرتون', supplies: ['paper150', 'paper300', 'duplex'] },
  { id: 2, name: 'العربية للأحبار', category: 'أحبار', supplies: ['ink'] },
  { id: 3, name: 'النيل لخامات الدعاية', category: 'خامات لافتات', supplies: ['vinyl', 'flex', 'stand'] },
  { id: 4, name: 'دلتا للتغليف', category: 'تغليف', supplies: ['lamination', 'plainbags'] },
  { id: 5, name: 'هدايا بلس', category: 'هدايا دعائية', supplies: ['mug', 'pen', 'keychain'] },
  { id: 6, name: 'مصنع القطن المصري للملابس', category: 'ملابس', supplies: ['tshirt', 'totebag'] },
  { id: 7, name: 'تكنو برنت لقطع الغيار', category: 'صيانة ماكينات', supplies: [] },
].map((s) => ({ ...s, phone: phone(), city: r.pick(['العبور', 'العاشر من رمضان', 'القاهرة', 'السادس من أكتوبر']), payment_terms: 30 }))

export const supplierFor = (key) => suppliers.find((s) => s.supplies.includes(key)) ?? suppliers[0]
