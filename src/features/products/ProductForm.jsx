import { useEffect } from 'react'
import { useDispatch } from 'react-redux'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { useForm } from '../../lib/hooks'
import { percent } from '../../lib/format'
import { pushToast } from '../ui/uiSlice'
import { useCreateProductMutation, useUpdateProductMutation } from './productsApi'

const UNITS = ['قطعة', 'لفة', 'متر', 'كرتونة', 'طقم']

const empty = { name: '', sku: '', barcode: '', category_id: '', unit: 'قطعة', cost_price: '', sale_price: '', reorder_level: '10', status: 'active' }

export function ProductForm({ open, onClose, product, categories }) {
  const dispatch = useDispatch()
  const { values, bind, setValues, submitted, errorFor } = useForm(empty)
  const [create, createState] = useCreateProductMutation()
  const [update, updateState] = useUpdateProductMutation()
  const state = product ? updateState : createState

  useEffect(() => {
    if (!open) return
    createState.reset()
    updateState.reset()
    setValues(product ? { ...empty, ...product, category_id: String(product.category_id) } : empty)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, product])

  const cost = Number(values.cost_price)
  const price = Number(values.sale_price)
  const margin = cost > 0 && price > 0 ? (price - cost) / price : null

  const onSubmit = async (e) => {
    e.preventDefault()
    submitted()
    const res = product ? await update({ id: product.id, ...values }) : await create(values)
    if (res.error) return
    dispatch(pushToast(product ? `تم حفظ تعديلات «${values.name}»` : `تمت إضافة «${values.name}»`))
    onClose()
  }

  const err = (k) => errorFor(state.error, k)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={product ? 'تعديل منتج' : 'إضافة منتج'}
      description={product ? product.sku : 'الكمية الافتتاحية تُضاف من المخزون بحركة استلام.'}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            إلغاء
          </button>
          <button type="submit" form="product-form" className="btn btn-primary" disabled={state.isLoading}>
            {state.isLoading ? 'جارٍ الحفظ…' : product ? 'حفظ التعديلات' : 'إضافة المنتج'}
          </button>
        </>
      }
    >
      <form id="product-form" onSubmit={onSubmit} className="grid grid-cols-2 gap-x-4 gap-y-5" noValidate>
        <Field label="اسم المنتج" error={err('name')} className="col-span-2">
          <input className="control" {...bind('name')} autoFocus />
        </Field>
        <Field label="الكود" error={err('sku')}>
          <input className="control num text-start" dir="ltr" placeholder="MSK-01001" {...bind('sku')} />
        </Field>
        <Field label="الباركود" error={err('barcode')} hint="اختياري">
          <input className="control num text-start" dir="ltr" inputMode="numeric" {...bind('barcode')} />
        </Field>
        <Field label="الفئة" error={err('category_id')}>
          <select className="control" {...bind('category_id')}>
            <option value="">اختر فئة</option>
            {categories?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="وحدة البيع" error={err('unit')}>
          <select className="control" {...bind('unit')}>
            {UNITS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </Field>
        <Field label="سعر التكلفة (ج.م)" error={err('cost_price')}>
          <input className="control num" type="number" min="0" step="0.5" {...bind('cost_price')} />
        </Field>
        <Field
          label="سعر البيع (ج.م)"
          error={err('sale_price')}
          hint={margin != null ? `هامش الربح ${percent(margin, 1)} من سعر البيع` : undefined}
        >
          <input className="control num" type="number" min="0" step="0.5" {...bind('sale_price')} />
        </Field>
        <Field label="حد إعادة الطلب" error={err('reorder_level')} hint="ننبهك حين يصل المخزون الكلي لهذا الرقم.">
          <input className="control num" type="number" min="0" {...bind('reorder_level')} />
        </Field>
        <Field label="الحالة" error={err('status')}>
          <select className="control" {...bind('status')}>
            <option value="active">متاح للبيع</option>
            <option value="draft">مسودة</option>
            <option value="archived">مؤرشف</option>
          </select>
        </Field>
        {state.error && !Object.keys(state.error.errors).length ? <p className="field-error col-span-2">{state.error.message}</p> : null}
      </form>
    </Modal>
  )
}
