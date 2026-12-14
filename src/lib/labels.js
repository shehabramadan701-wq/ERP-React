// Status words + tones in one place so every table speaks the same language.

export const USER_STATUS = {
  active: { label: 'نشط', tone: 'good' },
  invited: { label: 'بانتظار التفعيل', tone: 'data' },
  suspended: { label: 'موقوف', tone: 'bad' },
}

export const PRODUCT_STATUS = {
  active: { label: 'متاح للبيع', tone: 'good' },
  draft: { label: 'مسودة', tone: 'neutral' },
  archived: { label: 'مؤرشف', tone: 'neutral' },
}

export const STOCK_LEVEL = {
  ok: { label: 'متوفر', tone: 'good' },
  low: { label: 'تحت حد الطلب', tone: 'warn' },
  out: { label: 'نفد', tone: 'bad' },
}

export const MOVEMENT_TYPE = {
  in: { label: 'استلام', tone: 'good' },
  out: { label: 'صرف', tone: 'data' },
  transfer: { label: 'تحويل', tone: 'neutral' },
  adjustment: { label: 'تسوية جرد', tone: 'warn' },
}

export const INVOICE_STATUS = {
  paid: { label: 'مدفوعة', tone: 'good' },
  partial: { label: 'مدفوعة جزئيًا', tone: 'data' },
  unpaid: { label: 'غير مدفوعة', tone: 'neutral' },
  overdue: { label: 'متأخرة', tone: 'bad' },
  draft: { label: 'مسودة', tone: 'neutral' },
}

export const JOURNAL_STATUS = {
  posted: { label: 'مُرحّل', tone: 'good' },
  draft: { label: 'مسودة', tone: 'neutral' },
}

export const EMPLOYEE_STATUS = {
  active: { label: 'على رأس العمل', tone: 'good' },
  on_leave: { label: 'في إجازة', tone: 'data' },
  terminated: { label: 'انتهت خدمته', tone: 'neutral' },
}

export const LEAVE_TYPE = {
  annual: 'سنوية',
  sick: 'مرضية',
  casual: 'عارضة',
  unpaid: 'بدون أجر',
}

export const LEAVE_STATUS = {
  pending: { label: 'بانتظار القرار', tone: 'warn' },
  approved: { label: 'موافق عليها', tone: 'good' },
  rejected: { label: 'مرفوضة', tone: 'bad' },
}

export const ATTENDANCE_STATE = {
  present: { label: 'حاضر', tone: 'good' },
  late: { label: 'متأخر', tone: 'warn' },
  absent: { label: 'غائب', tone: 'bad' },
  leave: { label: 'إجازة', tone: 'data' },
}

export const ACCOUNT_TYPE = {
  asset: 'أصول',
  liability: 'خصوم',
  equity: 'حقوق ملكية',
  revenue: 'إيرادات',
  expense: 'مصروفات',
}

export { MODULE_LABEL, ACTION_LABEL } from '../domain/permissions'

// What kind of item a product is decides stock and pricing behaviour.
export const PRODUCT_TYPE = {
  printed: { label: 'مطبوع حسب الطلب', hint: 'يُطبع لكل طلبية من الخامات، بلا رصيد مخزون.' },
  service: { label: 'خدمة', hint: 'تصميم أو تسويق أو تصوير، بلا مخزون.' },
  stocked: { label: 'منتج جاهز', hint: 'هدايا دعائية لها رصيد في المخزن وتُخصم عند البيع.' },
  material: { label: 'خامة', hint: 'ورق وأحبار وفينيل للإنتاج، لا تُباع على فاتورة.' },
}

// Mercado's two business lines; the colour token marks them wherever they are split.
export const LINE = {
  print: { label: 'طباعة', color: 'var(--print)' },
  ads: { label: 'دعاية وتسويق', color: 'var(--ads)' },
}
