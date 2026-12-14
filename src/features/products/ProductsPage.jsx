import { useState } from 'react'
import { useDispatch } from 'react-redux'
import { Archive, Pencil, Plus, Trash2 } from 'lucide-react'
import { useGetProductsQuery, useGetCategoriesQuery, useDeleteProductMutation, useUpdateProductMutation } from './productsApi'
import { ProductForm } from './ProductForm'
import { pushToast } from '../ui/uiSlice'
import { useListParams } from '../../lib/hooks'
import { number, percent } from '../../lib/format'
import { PRODUCT_STATUS, STOCK_LEVEL } from '../../lib/labels'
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
  const filtered = Boolean(params.search || params.category_id || params.status || params.stock)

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
    {
      key: 'name',
      header: 'الصنف',
      render: (p) => (
        <div className="min-w-[220px]">
          <div className="text-fg">{p.name}</div>
          <div className="num mt-0.5 text-2xs text-fg-3">{p.sku}</div>
        </div>
      ),
    },
    { key: 'category', header: 'الفئة', render: (p) => <span className="whitespace-nowrap text-fg-2">{p.category?.name}</span> },
    { key: 'sale_price', header: 'سعر البيع', align: 'end', render: (p) => <span className="num">{number(p.sale_price)}</span> },
    {
      key: 'margin',
      header: 'الهامش',
      align: 'end',
      render: (p) => <span className="num text-fg-2">{percent((p.sale_price - p.cost_price) / p.sale_price, 1)}</span>,
    },
    {
      key: 'stock',
      header: 'المخزون',
      align: 'end',
      render: (p) => (
        <div className="whitespace-nowrap">
          <span className={`num ${p.stock_level === 'out' ? 'text-bad' : ''}`}>{number(p.stock_qty)}</span>
          <span className="ms-1.5 text-2xs text-fg-3">{p.unit}</span>
        </div>
      ),
    },
    { key: 'level', header: 'التوفر', render: (p) => <Status map={STOCK_LEVEL} value={p.stock_level} /> },
    { key: 'status', header: 'الحالة', render: (p) => <Status map={PRODUCT_STATUS} value={p.status} /> },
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
        description={total ? `${number(total)} صنفًا في ${categories.length} فئات. الأسعار بالجنيه وتشمل الضريبة عند البيع.` : ' '}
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
        <select className="control w-auto min-w-40" value={params.category_id ?? ''} onChange={(e) => setParam('category_id', e.target.value)} aria-label="الفئة">
          <option value="">كل الفئات</option>
          {categories?.map((c) => (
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
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => ['search', 'category_id', 'status', 'stock'].forEach((k) => setParam(k, ''))}>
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
