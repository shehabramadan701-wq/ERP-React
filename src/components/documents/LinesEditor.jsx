import { Plus, X } from 'lucide-react'
import { lineAmount } from '../../domain/documents'
import { number, amount } from '../../lib/format'

let seq = 0
export const newLine = () => ({ key: `line-${++seq}`, product_id: '', quantity: '1', unit_price: '' })

const LINE_ORDER = ['print', 'ads']

// Line items for any sales or purchase document.
// lines: [{ key, product_id, quantity, unit_price }] (strings, as typed)
// priceOf(product) gives the price a newly picked product starts at.
export function LinesEditor({ lines, onChange, products = [], priceOf = (p) => p.sale_price, errorFor = () => null }) {
  const byId = new Map(products.map((p) => [p.id, p]))
  const groups = LINE_ORDER.map((line) => ({
    line,
    label: products.find((p) => p.line === line)?.line_label,
    items: products.filter((p) => p.line === line),
  })).filter((g) => g.items.length)

  const update = (key, patch) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  const pick = (key, id) => {
    const p = byId.get(Number(id))
    update(key, { product_id: id, unit_price: p ? String(priceOf(p) ?? '') : '', quantity: p ? String(p.min_qty ?? 1) : '1' })
  }

  const COLS = 'sm:grid-cols-[minmax(0,1fr)_9rem_8rem_7.5rem_2.25rem]'

  return (
    <>
      <div className="rounded-[var(--radius-md)] border border-line">
        <div className={`hidden gap-3 border-b border-line px-3 py-2.5 text-xs text-fg-3 sm:grid ${COLS}`} aria-hidden="true">
          <span>الصنف</span>
          <span>الكمية</span>
          <span>سعر الوحدة</span>
          <span className="text-end">القيمة</span>
          <span />
        </div>
        <ul>
          {lines.map((l, idx) => {
            const p = byId.get(Number(l.product_id))
            const qty = Number(l.quantity) || 0
            const productErr = errorFor(`items.${idx}.product_id`)
            const qtyErr = errorFor(`items.${idx}.quantity`)
            const priceErr = errorFor(`items.${idx}.unit_price`)
            const belowMin = p && qty > 0 && qty < (p.min_qty ?? 1)
            return (
              <li key={l.key} className={`grid grid-cols-2 items-start gap-x-3 gap-y-2 border-b border-line-soft px-3 py-3 last:border-b-0 ${COLS}`}>
                <div className="col-span-2 sm:col-span-1">
                  <select
                    className="control"
                    value={l.product_id}
                    onChange={(e) => pick(l.key, e.target.value)}
                    aria-label={`صنف السطر ${idx + 1}`}
                    aria-invalid={productErr ? 'true' : undefined}
                  >
                    <option value="">اختر صنفًا</option>
                    {groups.map((g) => (
                      <optgroup key={g.line} label={g.label}>
                        {g.items.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  {p?.type === 'stocked' ? (
                    <p className="mt-1 text-xs text-fg-3">
                      المتاح {number(p.stock_qty)} {p.unit}
                    </p>
                  ) : null}
                  {productErr ? <p className="field-error">{productErr}</p> : null}
                  {qtyErr ? <p className="field-error">{qtyErr}</p> : null}
                  {priceErr ? <p className="field-error">{priceErr}</p> : null}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <input
                      className="control num min-w-0"
                      type="number"
                      min="1"
                      inputMode="numeric"
                      value={l.quantity}
                      onChange={(e) => update(l.key, { quantity: e.target.value })}
                      aria-label={`كمية السطر ${idx + 1}`}
                      aria-invalid={qtyErr ? 'true' : undefined}
                    />
                    {p ? <span className="flex-none text-xs text-fg-3">{p.unit}</span> : null}
                  </div>
                  {belowMin ? (
                    <p className="mt-1 text-xs text-warn">
                      أقل كمية للطلب {number(p.min_qty)} {p.unit}
                    </p>
                  ) : null}
                </div>
                <input
                  className="control num"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={l.unit_price}
                  onChange={(e) => update(l.key, { unit_price: e.target.value })}
                  aria-label={`سعر السطر ${idx + 1}`}
                  aria-invalid={priceErr ? 'true' : undefined}
                />
                <div className="num text-sm leading-9 sm:text-end">
                  <span className="text-xs text-fg-3 sm:hidden">القيمة </span>
                  {amount(lineAmount({ quantity: qty, unit_price: Number(l.unit_price) || 0 }))}
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon justify-self-end"
                  aria-label={`حذف السطر ${idx + 1}`}
                  disabled={lines.length === 1}
                  onClick={() => onChange(lines.filter((x) => x.key !== l.key))}
                >
                  <X />
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      {errorFor('items') ? <p className="field-error">{errorFor('items')}</p> : null}
      <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={() => onChange([...lines, newLine()])}>
        <Plus />
        إضافة سطر
      </button>
    </>
  )
}
