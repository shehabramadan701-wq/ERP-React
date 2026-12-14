import { documentTotals, VAT_RATE } from '../../domain/documents'
import { amount, money } from '../../lib/format'

// Subtotal, VAT and total, computed exactly as the backend will.
export function TotalsBlock({ lines, vatRate = VAT_RATE }) {
  const { subtotal, tax, total } = documentTotals(
    lines.map((l) => ({ quantity: Number(l.quantity) || 0, unit_price: Number(l.unit_price) || 0, discount_pct: Number(l.discount_pct) || 0 })),
    { vatRate },
  )
  return (
    <dl className="grid w-full max-w-72 grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-sm">
      <dt className="text-fg-2">قبل الضريبة</dt>
      <dd className="num">{amount(subtotal)}</dd>
      <dt className="text-fg-2">
        ضريبة القيمة المضافة <span className="ltr">{Math.round(vatRate * 100)}%</span>
      </dt>
      <dd className="num">{amount(tax)}</dd>
      <dt className="border-t border-line pt-2 font-medium">الإجمالي</dt>
      <dd className="border-t border-line pt-2 font-medium">{money(total)}</dd>
    </dl>
  )
}
