import { useEffect } from 'react'
import { useDispatch } from 'react-redux'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { useForm } from '../../lib/hooks'
import { percent } from '../../lib/format'
import { PRODUCT_TYPE, LINE } from '../../lib/labels'
import { pushToast } from '../ui/uiSlice'
import { useCreateProductMutation, useUpdateProductMutation } from './productsApi'

const UNITS = ['كارت', 'فلاير', 'نسخة', 'علبة', 'ستيكر', 'شنطة', 'متر مربع', 'قطعة', 'مشروع', 'شهر', 'حملة', 'يوم', 'رزمة', 'رول', 'كيلو']
const TRACKED = ['stocked', 'material']

const empty = {
  name: '',
  sku: '',
  barcode: '',
  type: 'printed',
  line: 'print',
  category_id: '',
  unit: 'قطعة',
  min_qty: '1',
  cost_price: '',
  sale_price: '',
  b2b_price: '',
  reorder_level: '0',
  on_website: true,
  status: 'active',
}

const asForm = (p) => ({
  ...empty,
  ...p,
  category_id: String(p.category_id),
  min_qty: String(p.min_qty ?? 1),
  sale_price: p.sale_price ?? '',
  b2b_price: p.b2b_price ?? '',
})

export function ProductForm({ open, onClose, product, categories }) {
  const dispatch = useDispatch()
  const { values, bind, set: setField, setValues, submitted, errorFor } = useForm(empty)
  const [create, createState] = useCreateProductMutation()
  const [update, updateState] = useUpdateProductMutation()
  const state = product ? updateState : createState

  useEffect(() => {
    if (!open) return
    createState.reset()
    updateState.reset()
    setValues(product ? asForm(product) : empty)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, product])

  const material = values.type === 'material'
  const tracked = TRACKED.includes(values.type)
  const lineCategories = categories?.filter((c) => c.line === values.line) ?? []
  const cost = Number(values.cost_price)
  const price = Number(values.sale_price)
  const b2b = Number(values.b2b_price)
  const margin = cost > 0 && price > 0 ? (price - cost) / price : null
  const b2bMargin = cost > 0 && b2b > 0 ? (b2b - cost) / b2b : null

  const set = (patch) => Object.entries(patch).forEach(([k, v]) => setField(k, v))
  const pickLine = (line) => set({ line, category_id: categories?.some((c) => c.id === Number(values.category_id) && c.line === line) ? values.category_id : '' })
  const pickType = (type) => set({ type, on_website: type === 'material' ? false : values.on_website, reorder_level: TRACKED.includes(type) ? values.reorder_level : '0' })

  const onSubmit = async (e) => {
    e.preventDefault()
    submitted()
    const body = { ...values, sale_price: material ? '' : values.sale_price, b2b_price: material ? '' : values.b2b_price }
    const res = product ? await update({ id: product.id, ...body }) : await create(body)
    if (res.error) return
    dispatch(pushToast(product ? `تم حفظ تعديلات «${values.name}»` : `تمت إضافة «${values.name}»`))
    onClose()
  }

  const err = (k) => errorFor(state.error, k)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={product ? 'تعديل صنف' : 'إضافة صنف'}
      description={product ? product.sku : 'رصيد المنتجات الجاهزة والخامات يُضاف من المخزون بحركة استلام.'}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            إلغاء
          </button>
          <button type="submit" form="product-form" className="btn btn-primary" disabled={state.isLoading}>
            {state.isLoading ? 'جارٍ الحفظ…' : product ? 'حفظ التعديلات' : 'إضافة الصنف'}
          </button>
        </>
      }
    >
      <form id="product-form" onSubmit={onSubmit} className="grid grid-cols-2 gap-x-4 gap-y-5" noValidate>
        <Field label="اسم الصنف" error={err('name')} className="col-span-2">
          <input className="control" {...bind('name')} autoFocus />
        </Field>
        <Field label="النوع" error={err('type')} hint={PRODUCT_TYPE[values.type]?.hint}>
          <select className="control" value={values.type} onChange={(e) => pickType(e.target.value)}>
            {Object.entries(PRODUCT_TYPE).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="خط النشاط" error={err('line')}>
          <select className="control" value={values.line} onChange={(e) => pickLine(e.target.value)}>
            {Object.entries(LINE).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="الفئة" error={err('category_id')}>
          <select className="control" {...bind('category_id')}>
            <option value="">اختر فئة</option>
            {lineCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="الكود" error={err('sku')}>
          <input className="control num text-start" dir="ltr" placeholder="PR-120" {...bind('sku')} />
        </Field>
        <Field label="الوحدة" error={err('unit')}>
          <input className="control" list="product-units" {...bind('unit')} />
        </Field>
        <datalist id="product-units">
          {UNITS.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        <Field label="أقل كمية للطلب" error={err('min_qty')} hint={material ? undefined : 'تظهر للعميل على الموقع وفي الفاتورة.'}>
          <input className="control num" type="number" min="1" {...bind('min_qty')} />
        </Field>
        <Field label="التكلفة للوحدة (ج.م)" error={err('cost_price')} className={material ? 'col-span-2' : ''}>
          <input className="control num" type="number" min="0" step="0.01" {...bind('cost_price')} />
        </Field>
        {material ? null : (
          <>
            <Field
              label="سعر الأفراد (ج.م)"
              error={err('sale_price')}
              hint={margin != null ? `هامش ${percent(margin, 1)} من السعر` : undefined}
            >
              <input className="control num" type="number" min="0" step="0.01" {...bind('sale_price')} />
            </Field>
            <Field
              label="سعر الشركات (ج.م)"
              error={err('b2b_price')}
              hint={b2bMargin != null ? `هامش ${percent(b2bMargin, 1)} من السعر` : 'اتركه فارغًا ليُحسب بخصم 10%.'}
            >
              <input className="control num" type="number" min="0" step="0.01" {...bind('b2b_price')} />
            </Field>
          </>
        )}
        {tracked ? (
          <Field label="حد إعادة الطلب" error={err('reorder_level')} hint="ننبهك حين يصل الرصيد في كل المخازن لهذا الرقم.">
            <input className="control num" type="number" min="0" {...bind('reorder_level')} />
          </Field>
        ) : null}
        <Field label="الحالة" error={err('status')}>
          <select className="control" {...bind('status')}>
            <option value="active">متاح للبيع</option>
            <option value="draft">مسودة</option>
            <option value="archived">مؤرشف</option>
          </select>
        </Field>
        {material ? null : (
          <label className="col-span-2 flex items-center gap-2.5 text-sm">
            <input type="checkbox" className="size-4 accent-[var(--data)]" checked={Boolean(values.on_website)} onChange={(e) => set({ on_website: e.target.checked })} />
            يظهر في متجر الموقع
          </label>
        )}
        {state.error && !Object.keys(state.error.errors ?? {}).length ? <p className="field-error col-span-2">{state.error.message}</p> : null}
      </form>
    </Modal>
  )
}
