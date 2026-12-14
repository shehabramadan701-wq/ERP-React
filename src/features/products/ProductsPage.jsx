import { useState } from 'react'
import { useDispatch } from 'react-redux'
import { Archive, Pencil, Plus, Trash2 } from 'lucide-react'
import { useGetProductsQuery, useGetCategoriesQuery, useDeleteProductMutation, useUpdateProductMutation } from './productsApi'
import { ProductForm } from './ProductForm'
import { pushToast } from '../ui/uiSlice'
import { useListParams } from '../../lib/hooks'
import { number, amount } from '../../lib/format'
import { PRODUCT_STATUS, PRODUCT_TYPE, LINE } from '../../lib/labels'
import { PageHeader } from '../../components/ui/PageHeader'
import { SearchInput } from '../../components/ui/SearchInput'
import { DataTable } from '../../components/ui/DataTable'
import { Pagination } from '../../components/ui/Pagination'
import { Status } from '../../components/ui/Status'
import { Menu } from '../../components/ui/Menu'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { QueryError } from '../../components/ui/QueryError'
import { EmptyState } from '../../components/ui/EmptyState'
import { useCan } from '../auth/useCan'

export default function ProductsPage() {
  const dispatch = useDispatch()
  const [params, setParam] = useListParams()
  const { data, isLoading, isFetching, error, refetch } = useGetProductsQuery(params)
  const { data: categories } = useGetCategoriesQuery()
  const [editing, setEditing] = useState(null) // null | 'new' | product
  const [deleting, setDeleting] = useState(null)
  const canCreate = useCan('products', 'create')
  const canUpdate = useCan('products', 'update')
  const canDelete = useCan('products', 'delete')
  const [remove, removeState] = useDeleteProductMutation()
  const [update] = useUpdateProductMutation()

  const total = categories?.reduce((s, c) => s + c.products_count, 0)
  const FILTERS = ['search', 'type', 'line', 'category_id', 'status', 'stock']
  const filtered = FILTERS.some((k) => params[k])

  const onDelete = async () => {
    const res = await remove(deleting.id)
    if (res.error) dispatch(pushToast(res.error.message, 'bad'))
    else dispatch(pushToast(`تم حذف «${deleting.name}»`))
    setDeleting(null)
  }

  const onArchive = async (p) => {
    const res = await update({ ...p, status: p.status === 'archived' ? 'active' : 'archived' })
    dispatch(res.error ? pushToast(res.error.message, 'bad') : pushToast(p.status === 'archived' ? `أُعيد «${p.name}» للبيع` : `تمت أرشفة «${p.name}»`))
  }

  const columns = [
    { key: 'sku', header: 'الكود', render: (p) => <span className="num whitespace-nowrap text-fg-2">{p.sku}</span> },
    {
      key: 'name',
      header: 'المنتج',
      render: (p) => (
        <div className="min-w-[200px]">
          <div className="text-fg">{p.name}</div>
          <div className="mt-0.5 text-2xs text-fg-3">
            {PRODUCT_TYPE[p.type]?.label}
            {p.on_website ? null : p.type === 'material' ? null : <span className="ms-2">لا يظهر على الموقع</span>}
          </div>
        </div>
      ),
    },
    {
      key: 'line',
      header: 'الخط',
      render: (p) => (
        <span className="inline-flex items-center gap-2 whitespace-nowrap text-fg-2">
          <span className="size-2 flex-none rounded-full" style={{ background: LINE[p.line]?.color }} aria-hidden="true" />
          {LINE[p.line]?.label}
        </span>
      ),
    },
    {
      key: 'sale_price',
      header: 'سعر الأفراد',
      align: 'end',
      render: (p) => (p.sale_price == null ? <span className="text-fg-3">—</span> : <span className="num">{amount(p.sale_price)}</span>),
    },
    {
      key: 'b2b_price',
      header: 'سعر الشركات',
      align: 'end',
      render: (p) => (p.b2b_price == null ? <span className="text-fg-3">—</span> : <span className="num text-fg-2">{amount(p.b2b_price)}</span>),
    },
    {
      key: 'stock',
      header: 'المخزون',
      align: 'end',
      render: (p) =>
        p.stock_qty == null ? (
          <span className="whitespace-nowrap text-xs text-fg-3">حسب الطلب</span>
        ) : (
          <div className="whitespace-nowrap">
            <span className={`num ${p.stock_level === 'out' ? 'text-bad' : p.stock_level === 'low' ? 'text-warn' : ''}`}>{number(p.stock_qty)}</span>
            <span className="ms-1.5 text-2xs text-fg-3">{p.unit}</span>
          </div>
        ),
    },
    {
      key: 'status',
      header: 'الحالة',
      render: (p) =>
        p.type === 'material' && p.status === 'active' ? <span className="text-xs text-fg-2">للإنتاج فقط</span> : <Status map={PRODUCT_STATUS} value={p.status} />,
    },
    {
      key: 'actions',
      header: <span className="sr-only">إجراءات</span>,
      align: 'end',
      render: (p) => (
        <Menu
          label={`إجراءات ${p.name}`}
          items={[
            { label: 'تعديل', icon: Pencil, hidden: !canUpdate, onSelect: () => setEditing(p) },
            { label: p.status === 'archived' ? 'إعادة للبيع' : 'أرشفة', icon: Archive, hidden: !canUpdate, onSelect: () => onArchive(p) },
            { label: 'حذف', icon: Trash2, danger: true, hidden: !canDelete, onSelect: () => setDeleting(p) },
          ]}
        />
      ),
    },
  ]

  return (
    <>
      <PageHeader
        title="المنتجات"
        description={total ? `${number(total)} صنفًا بين مطبوعات وخدمات وهدايا دعائية وخامات. الأسعار قبل ضريبة القيمة المضافة.` : ' '}
        actions={
          canCreate ? (
            <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
              <Plus />
              إضافة منتج
            </button>
          ) : null
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={params.search} onChange={(v) => setParam('search', v)} placeholder="ابحث بالاسم أو الكود" />
        <select className="control w-auto min-w-40" value={params.type ?? ''} onChange={(e) => setParam('type', e.target.value)} aria-label="النوع">
          <option value="">كل الأنواع</option>
          {Object.entries(PRODUCT_TYPE).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <select className="control w-auto min-w-36" value={params.line ?? ''} onChange={(e) => setParam('line', e.target.value)} aria-label="خط النشاط">
          <option value="">الخطان</option>
          {Object.entries(LINE).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <select className="control w-auto min-w-40" value={params.category_id ?? ''} onChange={(e) => setParam('category_id', e.target.value)} aria-label="الفئة">
          <option value="">كل الفئات</option>
          {categories
            ?.filter((c) => !params.line || c.line === params.line)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
        <select className="control w-auto min-w-36" value={params.stock ?? ''} onChange={(e) => setParam('stock', e.target.value)} aria-label="التوفر">
          <option value="">كل مستويات المخزون</option>
          <option value="low">تحت حد الطلب أو نفد</option>
          <option value="out">نفد فقط</option>
        </select>
        <select className="control w-auto min-w-32" value={params.status ?? ''} onChange={(e) => setParam('status', e.target.value)} aria-label="الحالة">
          <option value="">كل الحالات</option>
          <option value="active">متاح للبيع</option>
          <option value="draft">مسودة</option>
          <option value="archived">مؤرشف</option>
        </select>
        {filtered ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => FILTERS.forEach((k) => setParam(k, ''))}>
            مسح الفلاتر
          </button>
        ) : null}
      </div>

      {error && !data ? (
        <QueryError error={error} onRetry={refetch} />
      ) : (
        <div className="panel overflow-hidden">
          <DataTable
            columns={columns}
            rows={data?.data}
            isLoading={isLoading}
            isFetching={isFetching}
            empty={
              filtered ? undefined : (
                <EmptyState
                  title="لا توجد منتجات بعد"
                  description="أضف أول صنف ثم سجّل كميته من صفحة المخزون."
                  action={
                    canCreate ? (
                      <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
                        إضافة منتج
                      </button>
                    ) : null
                  }
                />
              )
            }
          />
          <Pagination meta={data?.meta} onPage={(p) => setParam('page', p)} noun="صنف" />
        </div>
      )}

      <ProductForm open={editing !== null} product={editing === 'new' ? null : editing} categories={categories} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={onDelete}
        busy={removeState.isLoading}
        title="حذف المنتج"
        confirmLabel="حذف نهائيًا"
      >
        سيُحذف «{deleting?.name}» من الكتالوج. الفواتير القديمة تحتفظ باسمه. لا يمكن التراجع عن الحذف.
      </ConfirmDialog>
    </>
  )
}
