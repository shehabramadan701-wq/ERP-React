// Latin digits inside Arabic text, the way most Egyptian business software writes numbers.

const nf = new Intl.NumberFormat('en-US')
const nf1 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const compactNf = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const dateFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' })
const shortDate = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short' })
const monthFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { month: 'long' })
const timeFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit' })
const rtf = new Intl.RelativeTimeFormat('ar', { numeric: 'auto' })

export const CURRENCY = 'ج.م'

export const number = (n) => nf.format(Math.round(n ?? 0))
export const decimal = (n) => nf1.format(n ?? 0)
export const compact = (n) => compactNf.format(n ?? 0)
// Money to the piaster, always two decimals so columns line up: 1,350.00, 341.66.
export const amount = (n) => nf2.format(Math.round((n ?? 0) * 100) / 100)
export const money = (n) => `${amount(n)} ${CURRENCY}`
export const percent = (ratio, digits = 0) => `${(ratio * 100).toFixed(digits)}%`

export const signed = (n, f = number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${f(Math.abs(n))}`

export const toDate = (iso) => (iso instanceof Date ? iso : new Date(iso.length === 10 ? `${iso}T00:00:00` : iso))
export const date = (iso) => (iso ? dateFmt.format(toDate(iso)) : '—')
export const dayMonth = (iso) => (iso ? shortDate.format(toDate(iso)) : '—')
export const monthName = (iso) => monthFmt.format(toDate(iso))
export const time = (iso) => (iso ? timeFmt.format(toDate(iso)) : '—')

// "منذ 3 ساعات", "أمس", "قبل 12 يومًا"
export function relative(iso) {
  if (!iso) return '—'
  const diff = (toDate(iso).getTime() - Date.now()) / 1000
  const abs = Math.abs(diff)
  if (abs < 60) return 'الآن'
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour')
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), 'day')
  return date(iso)
}

// "1 – 14 ديسمبر 2026" or "16 نوفمبر – 14 ديسمبر 2026"
export function range(fromIso, toIso) {
  const a = toDate(fromIso)
  const b = toDate(toIso)
  const year = b.getFullYear()
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) {
    return `${a.getDate()} – ${b.getDate()} ${monthName(b)} ${year}`
  }
  return `${a.getDate()} ${monthName(a)} – ${b.getDate()} ${monthName(b)} ${year}`
}

export function initials(name = '') {
  const parts = name.trim().split(/\s+/)
  return (parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')
}

export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const addDaysIso = (iso, days) => {
  const d = toDate(iso)
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Arabic counting for days: يوم واحد، يومان، 3 أيام، 11 يومًا
export function days(n) {
  if (n === 1) return 'يوم واحد'
  if (n === 2) return 'يومان'
  if (n >= 3 && n <= 10) return `${n} أيام`
  return `${n} يومًا`
}

// Arabic noun agreement for counts.
// forms = [one, two, plural for 3–10, singular for 11+]
// count(9, ['فاتورة واحدة', 'فاتورتين', 'فواتير', 'فاتورة']) → "9 فواتير"
export function count(n, [one, two, few, many]) {
  if (n === 1) return one
  if (n === 2) return two
  if (n >= 3 && n <= 10) return `${n} ${few}`
  return `${number(n)} ${many}`
}
