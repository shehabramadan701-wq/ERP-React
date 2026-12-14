import { useEffect, useState } from 'react'
import { Check, Truck, PackageCheck, Ban, Plus, Pause, Play, Wallet, X } from 'lucide-react'
import {
  useGetWebOrdersQuery,
  useWebOrderActionMutation,
  useGetVendorsQuery,
  useVendorActionMutation,
  useGetCouponsQuery,
  useCreateCouponMutation,
  useUpdateCouponMutation,
  useGetStoreProductsQuery,
  useSetOnWebsiteMutation,
} from '../../api/operationsApi'
import { useListParams, useForm } from '../../lib/hooks'
import { useRun } from '../../lib/useRun'
import { amount, money, number, compact, dayMonth, relative, todayIso, addDaysIso } from '../../lib/format'
import { WEB_STATUS, PAYMENT_METHOD, VENDOR_STATUS, COUPON_STATE } from '../../lib/labels'
import { PageHeader } from '../../components/ui/PageHeader'
import { Tabs, useTab } from '../../components/ui/Tabs'
import { SearchInput } from '../../components/ui/SearchInput'
import { DataTable } from '../../components/ui/DataTable'
import { Pagination } from '../../components/ui/Pagination'
import { Status } from '../../components/ui/Status'
import { Menu } from '../../components/ui/Menu'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { Prompt } from '../../components/ui/Prompt'
import { QueryError } from '../../components/ui/QueryError'
import { CASH_ACCOUNTS } from '../../domain/accounts'
import { useGetAccountsQuery } from '../accounting/accountingApi'
import { useCan } from '../auth/useCan'

const TABS = [
  { id: 'orders', label: 'طلبات الموقع' },
  { id: 'vendors', label: 'البائعون' },
  { id: 'coupons', label: 'الكوبونات' },
  { id: 'products', label: 'المعروض على الموقع' },
]

export default function StorePage() {
  const [tab, setTab] = useTab(TABS)
  const [creating, setCreating] = useState(false)
  const canCreate = useCan('store', 'create')
  return (
    <>
      <PageHeader
        title="المتجر الإلكتروني"
        description="طلبات mercado.test بتنزل هنا. الطلب المؤكد بيفتح أوامر شغل في المطبعة، ومنتجات البائعين بتتباع بعمولة."
        actions={
          tab === 'coupons' && canCreate ? (
            <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
              <Plus />
              كوبون جديد
            </button>
          ) : null
        }
      />
      <Tabs tabs={TABS} current={tab} onSelect={setTab} />
      {tab === 'orders' ? <WebOrders /> : tab === 'vendors' ? <Vendors /> : tab === 'coupons' ? <Coupons creating={creating} setCreating={setCreating} /> : <WebsiteProducts />}
    </>
  )
}

/* Orders -------------------------------------------------------------------------- */

const FLOW = ['new', 'confirmed', 'in_production', 'shipped', 'delivered']

function WebOrders() {
  const [params, setParam] = useListParams()
  const { data, isLoading, isFetching, error, refetch } = useGetWebOrdersQuery({ search: params.search, status: params.status, page: params.page })
  const [act] = useWebOrderActionMutation()
  const canUpdate = useCan('store', 'update')
  const run = useRun()
  const counts = data?.counts ?? {}

  const columns = [
    {
      key: 'number',
      header: 'الطلب',
      render: (w) => (
        <div className="whitespace-nowrap">
          <div className="num text-fg-2">{w.number}</div>
          <div className="text-2xs text-fg-3">{relative(w.created_at)}</div>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'العميل',
      render: (w) => (
        <div className="min-w-[160px] max-w-[220px]">
          <div className="truncate">{w.customer?.name}</div>
          <div className="text-2xs text-fg-3">{w.city}</div>
        </div>
      ),
    },
    {
      key: 'payment',
      header: 'الدفع',
      render: (w) => (
        <div className="whitespace-nowrap text-fg-2">
          {PAYMENT_METHOD[w.payment]}
          {w.coupon ? <div className="num text-2xs text-fg-3">{w.coupon}</div> : null}
        </div>
      ),
    },
    {
      key: 'production',
      header: 'الإنتاج',
      render: (w) =>
        w.work_orders.total ? (
          <span className="num whitespace-nowrap text-fg-2">
            {w.work_orders.ready}/{w.work_orders.total} جاهز
          </span>
        ) : (
          <span className="text-fg-3">—</span>
        ),
    },
    { key: 'total', header: 'الإجمالي', align: 'end', render: (w) => <span className="num">{amount(w.total)}</span> },
    { key: 'status', header: 'الحالة', render: (w) => <Status map={WEB_STATUS} value={w.status} /> },
    {
      key: 'actions',
      header: <span className="sr-only">إجراءات</span>,
      align: 'end',
      render: (w) => (
        <Menu
          label={`إجراءات ${w.number}`}
          items={[
            { label: 'تأكيد وإرسال للإنتاج', icon: Check, hidden: !canUpdate || w.status !== 'new', onSelect: () => run(act({ id: w.id, action: 'confirm' }), `اتأكد ${w.number}`) },
            {
              label: 'تم الشحن',
              icon: Truck,
              hidden: !canUpdate || !['confirmed', 'in_production'].includes(w.status),
              disabled: w.work_orders.ready < w.work_orders.total,
              onSelect: () => run(act({ id: w.id, action: 'ship' }), `اتشحن ${w.number}`),
            },
            { label: 'العميل استلم', icon: PackageCheck, hidden: !canUpdate || w.status !== 'shipped', onSelect: () => run(act({ id: w.id, action: 'deliver' }), `اتسلّم ${w.number} وصدرت الفاتورة`) },
            { label: 'إلغاء الطلب', icon: Ban, danger: true, hidden: !canUpdate || !['new', 'confirmed'].includes(w.status), onSelect: () => run(act({ id: w.id, action: 'cancel' }), `اتلغى ${w.number}`) },
          ]}
        />
      ),
    },
  ]

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="الحالة">
        {[['', 'الكل'], ...FLOW.map((s) => [s, WEB_STATUS[s].label]), ['cancelled', WEB_STATUS.cancelled.label]].map(([s, label]) => (
          <button key={s || 'all'} type="button" className={`btn btn-sm ${(params.status ?? '') === s ? 'btn-secondary' : 'btn-ghost'}`} aria-pressed={(params.status ?? '') === s} onClick={() => setParam('status', s)}>
            {label}
            {s && counts[s] ? <span className="num text-2xs text-fg-3">{counts[s]}</span> : null}
          </button>
        ))}
      </div>
      <div className="mb-4">
        <SearchInput value={params.search} onChange={(v) => setParam('search', v)} placeholder="ابحث برقم الطلب أو العميل أو الموبايل" />
      </div>
      {error && !data ? (
        <QueryError error={error} onRetry={refetch} />
      ) : (
        <div className="panel overflow-hidden">
          <DataTable columns={columns} rows={data?.data} isLoading={isLoading} isFetching={isFetching} />
          <Pagination meta={data?.meta} onPage={(p) => setParam('page', p)} noun="طلب" />
        </div>
      )}
    </>
  )
}

/* Vendors -------------------------------------------------------------------------- */

function Vendors() {
  const { data, isLoading, error, refetch } = useGetVendorsQuery()
  const [act, state] = useVendorActionMutation()
  const canUpdate = useCan('store', 'update')
  const canPay = useCan('accounting', 'create')
  const run = useRun()
  const [rejecting, setRejecting] = useState(null)
  const [paying, setPaying] = useState(null)
  const [account, setAccount] = useState('1102')
  const { data: accounts } = useGetAccountsQuery(undefined, { skip: !paying })

  if (error && !data) return <QueryError error={error} onRetry={refetch} />
  if (isLoading) return <div className="skeleton h-80" />
  const order = { pending: 0, active: 1, rejected: 2 }

  return (
    <>
      <ul className="grid gap-4 md:grid-cols-2">
        {data
          .toSorted((a, b) => order[a.status] - order[b.status] || b.sales - a.sales)
          .map((v) => (
            <li key={v.id} className="panel flex flex-col gap-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-base">{v.name}</h3>
                  <p className="mt-0.5 text-xs text-fg-3">
                    {v.category} — {v.owner}، {v.city}
                  </p>
                </div>
                <Status map={VENDOR_STATUS} value={v.status} />
              </div>
              {v.status === 'active' ? (
                <dl className="grid grid-cols-3 gap-3 text-sm">
                  <div>
                    <dt className="text-2xs text-fg-3">مبيعاته</dt>
                    <dd className="num mt-1">{compact(v.sales)}</dd>
                  </div>
                  <div>
                    <dt className="text-2xs text-fg-3">عمولتنا {v.commission_pct}%</dt>
                    <dd className="num mt-1">{compact(v.sales - v.earned)}</dd>
                  </div>
                  <div>
                    <dt className="text-2xs text-fg-3">مستحق له</dt>
                    <dd className={`num mt-1 ${v.due > 0 ? 'font-medium' : 'text-fg-3'}`}>{v.due > 0 ? amount(v.due) : '—'}</dd>
                  </div>
                </dl>
              ) : (
                <p className="text-sm text-fg-2">{v.status === 'pending' ? `طلب الانضمام من ${dayMonth(v.joined_on)}. ${v.products_count} منتج مستني المراجعة.` : v.note}</p>
              )}
              <p className="truncate text-xs text-fg-3">{v.products.map((p) => p.name).join('، ') || 'لا توجد منتجات'}</p>
              <div className="mt-auto flex flex-wrap gap-2">
                {v.status === 'pending' && canUpdate ? (
                  <>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => run(act({ id: v.id, action: 'approve' }), `اتفعّل ${v.name}`)}>
                      <Check />
                      قبول البائع
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRejecting(v)}>
                      <X />
                      رفض
                    </button>
                  </>
                ) : null}
                {v.status === 'active' && canPay && v.due > 0 ? (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPaying(v)}>
                    <Wallet />
                    صرف المستحق
                  </button>
                ) : null}
              </div>
            </li>
          ))}
      </ul>
      <Prompt
        open={rejecting !== null}
        onClose={() => setRejecting(null)}
        title={`رفض ${rejecting?.name ?? ''}`}
        label="السبب (هيوصل للبائع)"
        multiline
        confirmLabel="رفض البائع"
        busy={state.isLoading}
        error={state.error?.errors?.reason?.[0]}
        onConfirm={async (reason) => (await run(act({ id: rejecting.id, action: 'reject', reason }), 'اترفض البائع')) && setRejecting(null)}
      />
      <Prompt
        open={paying !== null}
        onClose={() => setPaying(null)}
        title={`صرف مستحقات ${paying?.name ?? ''}`}
        description={paying ? `المستحق ${money(paying.due)} بعد خصم عمولة ميركادو.` : ''}
        label="المبلغ (ج.م)"
        type="number"
        initial={paying ? String(paying.due) : ''}
        confirmLabel="صرف"
        busy={state.isLoading}
        error={state.error?.errors?.amount?.[0]}
        onConfirm={async (amountValue) => (await run(act({ id: paying.id, action: 'payouts', amount: amountValue, account }), 'اتصرفت المستحقات')) && setPaying(null)}
      >
        <Field label="من حساب">
          <select className="control" value={account} onChange={(e) => setAccount(e.target.value)}>
            {accounts
              ?.filter((a) => CASH_ACCOUNTS.includes(a.code))
              .map((a) => (
                <option key={a.code} value={a.code}>
                  {a.name}
                </option>
              ))}
          </select>
        </Field>
      </Prompt>
    </>
  )
}

/* Coupons -------------------------------------------------------------------------- */

function Coupons({ creating, setCreating }) {
  const { data, isLoading, isFetching, error, refetch } = useGetCouponsQuery()
  const [update] = useUpdateCouponMutation()
  const canUpdate = useCan('store', 'update')
  const run = useRun()
  const columns = [
    { key: 'code', header: 'الكود', render: (c) => <span className="num font-medium">{c.code}</span> },
    { key: 'value', header: 'الخصم', render: (c) => <span className="num">{c.kind === 'percent' ? `${c.value}%` : money(c.value)}</span> },
    { key: 'scope', header: 'على', render: (c) => <span className="text-fg-2">{c.scope_label}</span> },
    {
      key: 'period',
      header: 'المدة',
      render: (c) => (
        <span className="whitespace-nowrap text-fg-2">
          {dayMonth(c.starts_on)} – {dayMonth(c.ends_on)}
        </span>
      ),
    },
    {
      key: 'used',
      header: 'الاستخدام',
      render: (c) => (
        <span className="num whitespace-nowrap text-fg-2">
          {number(c.used)}
          {c.limit ? ` من ${number(c.limit)}` : ''}
        </span>
      ),
    },
    { key: 'state', header: 'الحالة', render: (c) => <Status map={COUPON_STATE} value={c.state} /> },
    {
      key: 'actions',
      header: <span className="sr-only">إجراءات</span>,
      align: 'end',
      render: (c) => (
        <Menu
          label={`إجراءات ${c.code}`}
          items={[
            { label: 'إيقاف', icon: Pause, hidden: !canUpdate || !c.active, onSelect: () => run(update({ id: c.id, active: false }), `اتوقف ${c.code}`) },
            { label: 'تشغيل', icon: Play, hidden: !canUpdate || c.active, onSelect: () => run(update({ id: c.id, active: true }), `اشتغل ${c.code}`) },
          ]}
        />
      ),
    },
  ]
  if (error && !data) return <QueryError error={error} onRetry={refetch} />
  return (
    <>
      <div className="panel overflow-hidden">
        <DataTable columns={columns} rows={data} isLoading={isLoading} isFetching={isFetching} skeletonRows={5} />
      </div>
      <CouponForm open={creating} onClose={() => setCreating(false)} />
    </>
  )
}

function CouponForm({ open, onClose }) {
  const run = useRun()
  const [create, state] = useCreateCouponMutation()
  const blank = { code: '', kind: 'percent', value: '10', starts_on: todayIso(), ends_on: addDaysIso(todayIso(), 30), limit: '' }
  const { values, bind, setValues, submitted, errorFor } = useForm(blank)
  useEffect(() => {
    if (open) {
      state.reset()
      setValues(blank)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const err = (k) => errorFor(state.error, k)
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="كوبون جديد"
      description="بيشتغل على كل المتجر. الكوبونات على منتج أو فئة بتتعمل من لوحة الموقع."
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            إلغاء
          </button>
          <button type="submit" form="coupon-form" className="btn btn-primary" disabled={state.isLoading}>
            إنشاء الكوبون
          </button>
        </>
      }
    >
      <form
        id="coupon-form"
        noValidate
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault()
          submitted()
          if (await run(create(values), `اتعمل الكوبون ${values.code.toUpperCase()}`)) onClose()
        }}
      >
        <Field label="الكود" error={err('code')} hint="حروف إنجليزي وأرقام، من 4 لـ 16.">
          <input className="control num ltr uppercase" {...bind('code')} />
        </Field>
        <Field label="نوع الخصم">
          <select className="control" {...bind('kind')}>
            <option value="percent">نسبة %</option>
            <option value="fixed">مبلغ ثابت ج.م</option>
          </select>
        </Field>
        <Field label="القيمة" error={err('value')}>
          <input className="control num" type="number" min="1" {...bind('value')} />
        </Field>
        <Field label="أقصى عدد استخدام" hint="فاضي = من غير حد">
          <input className="control num" type="number" min="1" {...bind('limit')} />
        </Field>
        <Field label="من" error={err('starts_on')}>
          <input className="control num" type="date" {...bind('starts_on')} />
        </Field>
        <Field label="لحد" error={err('ends_on')}>
          <input className="control num" type="date" {...bind('ends_on')} />
        </Field>
      </form>
    </Modal>
  )
}

/* What the website shows ----------------------------------------------------------- */

function WebsiteProducts() {
  const [params, setParam] = useListParams()
  const { data, isLoading, isFetching, error, refetch } = useGetStoreProductsQuery({ search: params.search, website: params.website })
  const [toggle] = useSetOnWebsiteMutation()
  const canUpdate = useCan('store', 'update')
  const run = useRun()
  const columns = [
    { key: 'sku', header: 'الكود', render: (p) => <span className="num text-fg-2">{p.sku}</span> },
    {
      key: 'name',
      header: 'المنتج',
      render: (p) => (
        <div className="min-w-[200px] max-w-[280px]">
          <div className="truncate">{p.name}</div>
          <div className="text-2xs text-fg-3">{p.vendor ? `من البائع ${p.vendor.name}` : p.category?.name}</div>
        </div>
      ),
    },
    { key: 'price', header: 'سعر الموقع', align: 'end', render: (p) => <span className="num">{amount(p.sale_price)}</span> },
    { key: 'sold', header: 'اتباع أونلاين', align: 'end', render: (p) => <span className="num text-fg-2">{p.web_sold ? number(p.web_sold) : '—'}</span> },
    {
      key: 'on_website',
      header: 'على الموقع',
      render: (p) => (
        <label className="inline-flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            className="size-4 accent-[var(--data)]"
            checked={p.on_website}
            disabled={!canUpdate}
            onChange={(e) => run(toggle({ id: p.id, on_website: e.target.checked }), e.target.checked ? `«${p.name}» ظاهر على الموقع` : `«${p.name}» اتشال من الموقع`)}
          />
          <span className="text-xs text-fg-2">{p.on_website ? 'ظاهر' : 'مخفي'}</span>
        </label>
      ),
    },
  ]
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={params.search} onChange={(v) => setParam('search', v)} placeholder="ابحث باسم المنتج أو الكود" />
        <select className="control w-auto" value={params.website ?? ''} onChange={(e) => setParam('website', e.target.value)} aria-label="الظهور">
          <option value="">الكل</option>
          <option value="true">ظاهر على الموقع</option>
          <option value="false">مخفي</option>
        </select>
      </div>
      {error && !data ? (
        <QueryError error={error} onRetry={refetch} />
      ) : (
        <div className="panel overflow-hidden">
          <DataTable columns={columns} rows={data} isLoading={isLoading} isFetching={isFetching} />
        </div>
      )}
    </>
  )
}
