// The demo's sign-in shortcuts (mock mode only). Each line says what that role
// can open today; update it when a phase adds sections.
export const DEMO_ACCOUNTS = [
  { email: 'admin@mercado.test', name: 'يوسف عبد العزيز', role: 'مدير النظام', sees: 'كل الأقسام، ويعدّل صلاحيات الأدوار.' },
  { email: 'accountant@mercado.test', name: 'منى الشافعي', role: 'محاسب', sees: 'القيود ودليل الحسابات وتحصيل الفواتير، ويعتمد القيود.' },
  { email: 'sales@mercado.test', name: 'كريم منصور', role: 'مبيعات', sees: 'فواتير البيع، ويرى المنتجات والمخزون دون تعديل.' },
  { email: 'production@mercado.test', name: 'حسام النجار', role: 'مسؤول الإنتاج', sees: 'صرف الخامات من المخزون، ويرى الفواتير والمنتجات.' },
  { email: 'store@mercado.test', name: 'وليد عزمي', role: 'أمين مخزن', sees: 'الأرصدة والحركات بين المخازن، ويعدّل بيانات الأصناف.' },
  { email: 'hr@mercado.test', name: 'ريهام فوزي', role: 'موارد بشرية', sees: 'الموظفون والإجازات والحضور.' },
  { email: 'marketing@mercado.test', name: 'سلمى رشدي', role: 'التسويق الرقمي', sees: 'المنتجات وما يظهر منها على الموقع.' },
]
