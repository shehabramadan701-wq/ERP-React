import { useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { useGetWarehousesQuery, useGetStockQuery, useGetMovementsQuery } from './inventoryApi'
import { useGetProductsQuery } from '../products/productsApi'
import { MovementForm } from './MovementForm'
import { CountsTab } from './CountsTab'
import { useListParams } from '../../lib/hooks'
import { number, compact, dayMonth, time } from '../../lib/format'
import { STOCK_LEVEL, MOVEMENT_TYPE } from '../../lib/labels'
import { PageHeader } from '../../components/ui/PageHeader'
import { Tabs, useTab } from '../../components/ui/Tabs'
import { SearchInput } from '../../components/ui/SearchInput'
import { DataTable } from '../../components/ui/DataTable'
import { Pagination } from '../../components/ui/Pagination'
import { Status } from '../../components/ui/Status'
import { QueryError } from '../../components/ui/QueryError'
import { Meter } from '../../components/charts/Meter'
import { useCan } from '../auth/useCan'

const TABS = [
  { id: 'stock', label: 'الأرصدة' },
  { id: 'movements', label: 'الحركات' },
  { id: 'counts', label: 'الجرد' },
  { id: 'warehouses', label: 'المخازن' },
]

export default function InventoryPage() {
  const [tab, setTab] = useTab(TABS)
  const [moving, setMoving] = useState(false)
  const canMove = useCan('inventory', 'create')
  const { data: warehouses } = useGetWarehousesQuery()
  const { data: products } = useGetProductsQuery({ per_page: 100 }, { skip: !moving })

  const totalValue = warehouses?.reduce((s, w) => s + w.stock_value, 0)

  return (
    <>
      <PageHeader
        title="المخزون"
        description={warehouses ? `${warehouses.length} مخازن، قيمة البضاعة فيها ${number(totalValue)} ج.م بسعر التكلفة.` : ' '}
        actions={
          canMove ? (
            <button type="button" className="btn btn-primary" onClick={() => setMoving(true)}>
              <ArrowLeftRight />
              حركة جديدة
            </button>
          ) : null
        }
      />
      <Tabs tabs={TABS} current={tab} onSelect={setTab} />
      {tab === 'stock' ? <StockTab warehouses={warehouses} /> : tab === 'movements' ? <MovementsTab warehouses={warehouses} /> : tab === 'counts' ? <CountsTab warehouses={warehouses} /> : <WarehousesTab warehouses={warehouses} />}
      <MovementForm open={moving} onClose={() => setMoving(false)} products={products?.data} warehouses={warehouses} />
    </>
  )
}

function StockTab({ warehouses }) {
  const [params, setParam] = useListParams()
  const query = { search: params.search, warehouse_id: params.warehouse_id, level: params.level, page: params.page }
  const { data, isLoading, isFetching, error, refetch } = useGetStockQuery(query)
  const single = Boolean(params.warehouse_id)

  const columns = [
    {
      key: 'name',
      header: 'الصنف',
      render: (r) => (
        <div className="min-w-[200px]">
          <div>{r.name}</div>
          <div className="num mt-0.5 text-2xs text-fg-3">{r.sku}</div>
        </div>
      ),
    },
    ...(single
      ? []
      : (warehouses ?? []).map((w) => ({
          key: `w${w.id}`,
          header: w.name.replace('فرع ', ''),
          align: 'end',
          render: (r) =>
            r.by_warehouse[w.id] === null ? (
              <span className="text-fg-3" title={`«${w.name}» لا يحفظ هذا النوع`}>—</span>
            ) : (
              <span className={`num ${r.by_warehouse[w.id] === 0 ? 'text-fg-3' : 'text-fg-2'}`}>{number(r.by_warehouse[w.id])}</span>
            ),
        }))),
    {
      key: 'quantity',
      header: single ? 'الرصيد' : 'الإجمالي',
      align: 'end',
      render: (r) => (
        <span className="whitespace-nowrap">
          <span className="num font-medium">{number(r.quantity)}</span>
          <span className="ms-1.5 text-2xs text-fg-3">{r.unit}</span>
        </span>
      ),
    },
    { key: 'reorder', header: 'حد الطلب', align: 'end', render: (r) => <span className="num text-fg-3">{number(r.reorder_level)}</span> },
    { key: 'level', header: 'التوفر', render: (r) => <Status map={STOCK_LEVEL} value={r.level} /> },
    { key: 'value', header: 'القيمة بالتكلفة', align: 'end', render: (r) => <span className="num text-fg-2">{number(r.value)}</span> },
  ]

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={params.search} onChange={(v) => setParam('search', v)} placeholder="ابحث بالاسم أو الكود" />
        <select className="control w-auto min-w-40" value={params.warehouse_id ?? ''} onChange={(e) => setParam('warehouse_id', e.target.value)} aria-label="المخزن">
          <option value="">كل المخازن</option>
          {warehouses?.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <select className="control w-auto min-w-40" value={params.level ?? ''} onChange={(e) => setParam('level', e.target.value)} aria-label="التوفر">
          <option value="">كل الأرصدة</option>
          <option value="low">تحت حد الطلب أو نفد</option>
          <option value="out">نفد فقط</option>
        </select>
      </div>
      {error && !data ? (
        <QueryError error={error} onRetry={refetch} />
      ) : (
        <div className="panel overflow-hidden">
          <DataTable columns={columns} rows={data?.data} isLoading={isLoading} isFetching={isFetching} />
          <Pagination meta={data?.meta} onPage={(p) => setParam('page', p)} noun="صنف" />
        </div>
      )}
    </>
  )
}

function MovementsTab({ warehouses }) {
  const [params, setParam] = useListParams()
  const query = { search: params.search, type: params.type, warehouse_id: params.warehouse_id, page: params.page }
  const { data, isLoading, isFetching, error, refetch } = useGetMovementsQuery(query)

  const columns = [
    { key: 'reference', header: 'المرجع', render: (m) => <span className="num whitespace-nowrap text-fg-2">{m.reference}</span> },
    { key: 'type', header: 'النوع', render: (m) => <Status map={MOVEMENT_TYPE} value={m.type} /> },
    {
      key: 'product',
      header: 'الصنف',
      render: (m) => <div className="min-w-[200px] max-w-[280px] truncate">{m.product?.name}</div>,
    },
    {
      key: 'quantity',
      header: 'الكمية',
      align: 'end',
      render: (m) => {
        const sign = m.type === 'in' ? '+' : m.type === 'out' ? '−' : m.type === 'adjustment' && m.quantity > 0 ? '+' : m.type === 'adjustment' ? '−' : ''
        return <span className="num ltr whitespace-nowrap">{sign}{number(Math.abs(m.quantity))}</span>
      },
    },
    {
      key: 'route',
      header: 'المخزن',
      render: (m) => (
        <span className="whitespace-nowrap text-fg-2">
          {m.type === 'transfer' ? `${m.from_warehouse?.name} ← ${m.to_warehouse?.name}` : (m.to_warehouse ?? m.from_warehouse)?.name}
        </span>
      ),
    },
    { key: 'note', header: 'ملاحظة', render: (m) => <span className="text-fg-3">{m.note || '—'}</span> },
    { key: 'user', header: 'بواسطة', render: (m) => <span className="whitespace-nowrap text-fg-2">{m.user?.name}</span> },
    {
      key: 'created_at',
      header: 'التاريخ',
      render: (m) => (
        <span className="whitespace-nowrap text-fg-2">
          {dayMonth(m.created_at)} <span className="text-fg-3">{time(m.created_at)}</span>
        </span>
      ),
    },
  ]

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={params.search} onChange={(v) => setParam('search', v)} placeholder="ابحث بالمرجع أو الصنف" />
        <select className="control w-auto min-w-32" value={params.type ?? ''} onChange={(e) => setParam('type', e.target.value)} aria-label="نوع الحركة">
          <option value="">كل الأنواع</option>
          {Object.entries(MOVEMENT_TYPE).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <select className="control w-auto min-w-40" value={params.warehouse_id ?? ''} onChange={(e) => setParam('warehouse_id', e.target.value)} aria-label="المخزن">
          <option value="">كل المخازن</option>
          {warehouses?.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </div>
      {error && !data ? (
        <QueryError error={error} onRetry={refetch} />
      ) : (
        <div className="panel overflow-hidden">
          <DataTable columns={columns} rows={data?.data} isLoading={isLoading} isFetching={isFetching} />
          <Pagination meta={data?.meta} onPage={(p) => setParam('page', p)} noun="حركة" />
        </div>
      )}
    </>
  )
}

function WarehousesTab({ warehouses }) {
  const columns = [
    {
      key: 'name',
      header: 'المخزن',
      render: (w) => (
        <div>
          <div>{w.name}</div>
          <div className="num mt-0.5 text-2xs text-fg-3">{w.code}</div>
        </div>
      ),
    },
    { key: 'city', header: 'المدينة', render: (w) => <span className="text-fg-2">{w.city}</span> },
    { key: 'manager', header: 'المسؤول', render: (w) => <span className="text-fg-2">{w.manager?.name ?? '—'}</span> },
    { key: 'sku_count', header: 'أصناف متوفرة', align: 'end', render: (w) => <span className="num">{w.sku_count}</span> },
    { key: 'units', header: 'وحدات', align: 'end', render: (w) => <span className="num">{number(w.units)}</span> },
    { key: 'value', header: 'القيمة بالتكلفة', align: 'end', render: (w) => <span className="num">{compact(w.stock_value)}</span> },
    { key: 'utilization', header: 'الإشغال', render: (w) => <Meter value={w.utilization} label={`إشغال ${w.name}`} /> },
  ]
  return (
    <div className="panel overflow-hidden">
      <DataTable columns={columns} rows={warehouses} isLoading={!warehouses} skeletonRows={4} />
    </div>
  )
}
