import { useEffect } from 'react'
import { useDispatch } from 'react-redux'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { useForm } from '../../lib/hooks'
import { number } from '../../lib/format'
import { pushToast } from '../ui/uiSlice'
import { useCreateMovementMutation } from './inventoryApi'
import { useGetProductQuery } from '../products/productsApi'

const TYPES = [
  { id: 'in', label: 'استلام', hint: 'بضاعة دخلت مخزنًا من مورد أو مرتجع.' },
  { id: 'out', label: 'صرف', hint: 'بضاعة خرجت لفاتورة أو مشروع أو تلفت.' },
  { id: 'transfer', label: 'تحويل', hint: 'نقل كمية من مخزن لآخر.' },
  { id: 'adjustment', label: 'تسوية جرد', hint: 'فرق بين الرصيد والعدّ الفعلي. اكتب الفرق بالسالب أو الموجب.' },
]

const empty = { type: 'in', product_id: '', quantity: '', from_warehouse_id: '', to_warehouse_id: '', note: '' }

export function MovementForm({ open, onClose, products, warehouses }) {
  const dispatch = useDispatch()
  const { values, bind, set, setValues, submitted, errorFor } = useForm(empty)
  const [create, state] = useCreateMovementMutation()
  const { data: product } = useGetProductQuery(values.product_id, { skip: !values.product_id || !open })

  useEffect(() => {
    if (open) {
      state.reset()
      setValues(empty)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const needsFrom = values.type !== 'in'
  const needsTo = values.type === 'in' || values.type === 'transfer'
  const available = product && values.from_warehouse_id ? product.stock.find((s) => s.warehouse.id === Number(values.from_warehouse_id))?.quantity : null
  const err = (k) => errorFor(state.error, k)

  const onSubmit = async (e) => {
    e.preventDefault()
    submitted()
    const res = await create(values)
    if (res.error) return
    dispatch(pushToast(`سُجّلت الحركة ${res.data.data.reference}`))
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="حركة مخزون جديدة"
      description={TYPES.find((t) => t.id === values.type)?.hint}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            إلغاء
          </button>
          <button type="submit" form="movement-form" className="btn btn-primary" disabled={state.isLoading}>
            {state.isLoading ? 'جارٍ التسجيل…' : 'تسجيل الحركة'}
          </button>
        </>
      }
    >
      <form id="movement-form" onSubmit={onSubmit} className="grid grid-cols-2 gap-x-4 gap-y-5" noValidate>
        <div className="col-span-2">
          <span className="field-label">نوع الحركة</span>
          <div className="segmented w-full" role="group" aria-label="نوع الحركة">
            {TYPES.map((t) => (
              <button key={t.id} type="button" className="flex-1" aria-pressed={values.type === t.id} onClick={() => set('type', t.id)}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <Field label="الصنف" error={err('product_id')} className="col-span-2">
          <select className="control" {...bind('product_id')}>
            <option value="">اختر صنفًا</option>
            {products?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} — {p.name}
              </option>
            ))}
          </select>
        </Field>
        {needsFrom ? (
          <Field label={values.type === 'adjustment' ? 'المخزن' : 'من مخزن'} error={err('from_warehouse_id')}>
            <select className="control" {...bind('from_warehouse_id')}>
              <option value="">اختر مخزنًا</option>
              {warehouses?.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        {needsTo ? (
          <Field label="إلى مخزن" error={err('to_warehouse_id')}>
            <select className="control" {...bind('to_warehouse_id')}>
              <option value="">اختر مخزنًا</option>
              {warehouses?.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <Field
          label={`الكمية${product ? ` (${product.unit})` : ''}`}
          error={err('quantity')}
          hint={available != null ? `المتاح الآن: ${number(available)}` : undefined}
        >
          <input className="control num" type="number" {...bind('quantity')} />
        </Field>
        <Field label="ملاحظة" error={err('note')} className={needsFrom && needsTo ? 'col-span-2' : ''} hint="اختياري — رقم أمر الشراء أو سبب الصرف.">
          <input className="control" {...bind('note')} />
        </Field>
      </form>
    </Modal>
  )
}
