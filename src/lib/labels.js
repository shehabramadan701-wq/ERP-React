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

export const QUOTE_STATUS = {
  draft: { label: 'مسودة', tone: 'neutral' },
  sent: { label: 'اتبعت للعميل', tone: 'data' },
  accepted: { label: 'اتقبل', tone: 'good' },
  rejected: { label: 'اترفض', tone: 'bad' },
  expired: { label: 'انتهت صلاحيته', tone: 'warn' },
}

export const ORDER_STATUS = {
  open: { label: 'مستني تأكيد', tone: 'warn' },
  confirmed: { label: 'في التنفيذ', tone: 'data' },
  invoiced: { label: 'اتفوتر', tone: 'good' },
  cancelled: { label: 'ملغي', tone: 'neutral' },
}

export const CHANNEL = { direct: 'مباشر', web: 'الموقع' }

export const WEB_STATUS = {
  new: { label: 'جديد', tone: 'warn' },
  confirmed: { label: 'اتأكد', tone: 'data' },
  in_production: { label: 'في الإنتاج', tone: 'data' },
  shipped: { label: 'اتشحن', tone: 'data' },
  delivered: { label: 'اتسلّم', tone: 'good' },
  cancelled: { label: 'ملغي', tone: 'neutral' },
}

export const PAYMENT_METHOD = { card: 'كارت', wallet: 'محفظة', cod: 'كاش عند الاستلام' }

export const VENDOR_STATUS = {
  active: { label: 'مفعّل', tone: 'good' },
  pending: { label: 'مستني مراجعة', tone: 'warn' },
  rejected: { label: 'مرفوض', tone: 'bad' },
}

export const COUPON_STATE = {
  running: { label: 'شغال', tone: 'good' },
  scheduled: { label: 'لسه ما بدأش', tone: 'data' },
  paused: { label: 'موقوف', tone: 'neutral' },
  expired: { label: 'انتهى', tone: 'neutral' },
  used_up: { label: 'خلص العدد', tone: 'warn' },
}

// Work order stages in the order the job moves through the print shop.
export const STAGE = {
  design: { label: 'تصميم', tone: 'neutral' },
  proof: { label: 'بروفة', tone: 'data' },
  print: { label: 'طباعة', tone: 'data' },
  finish: { label: 'تشطيب', tone: 'data' },
  ready: { label: 'جاهز للتسليم', tone: 'good' },
  delivered: { label: 'اتسلّم', tone: 'good' },
}
export const BOARD_STAGES = ['design', 'proof', 'print', 'finish', 'ready']

export const PROJECT_STATUS = {
  planning: { label: 'تخطيط', tone: 'neutral' },
  active: { label: 'شغال', tone: 'data' },
  review: { label: 'مراجعة العميل', tone: 'warn' },
  on_hold: { label: 'متوقف', tone: 'neutral' },
  done: { label: 'خلص', tone: 'good' },
}

export const PROJECT_KIND = {
  identity: 'هوية بصرية',
  social: 'سوشيال ميديا',
  ads: 'إعلانات ممولة',
  campaign: 'حملة',
  video: 'فيديو وموشن',
  photo: 'تصوير',
}

export const PO_STATUS = {
  draft: { label: 'مسودة', tone: 'neutral' },
  pending: { label: 'مستني اعتماد', tone: 'warn' },
  approved: { label: 'معتمد', tone: 'data' },
  partial: { label: 'استلام جزئي', tone: 'data' },
  received: { label: 'اتستلم', tone: 'good' },
  billed: { label: 'اتفوتر', tone: 'good' },
  rejected: { label: 'مرفوض', tone: 'bad' },
}

export const BILL_STATUS = {
  paid: { label: 'مدفوعة', tone: 'good' },
  partial: { label: 'مدفوعة جزئيًا', tone: 'data' },
  unpaid: { label: 'غير مدفوعة', tone: 'neutral' },
  overdue: { label: 'متأخرة', tone: 'bad' },
}

export const VOUCHER_KIND = {
  receipt: { label: 'قبض', tone: 'good' },
  payment: { label: 'صرف', tone: 'data' },
  transfer: { label: 'تحويل', tone: 'neutral' },
}

export const COUNT_STATUS = {
  counting: { label: 'جاري العد', tone: 'warn' },
  approved: { label: 'معتمد', tone: 'good' },
}

export const PAYROLL_STATUS = {
  draft: { label: 'مسودة', tone: 'warn' },
  approved: { label: 'معتمدة — مستنية الصرف', tone: 'data' },
  paid: { label: 'اتصرفت', tone: 'good' },
}
