import { useMemo } from 'react'
import { Link } from 'react-router'
import { useDispatch } from 'react-redux'
import { useGetDashboardQuery } from './dashboardApi'
import { useDecideLeaveMutation } from '../hr/hrApi'
import { pushToast } from '../ui/uiSlice'
import { useListParams } from '../../lib/hooks'
import { number, compact, money, percent, signed, dayMonth, date, range, days, CURRENCY } from '../../lib/format'
import { INVOICE_STATUS, LEAVE_TYPE } from '../../lib/labels'
import { LineChart } from '../../components/charts/LineChart'
import { Sparkline } from '../../components/charts/Sparkline'
import { BarList } from '../../components/charts/BarList'
import { Delta } from '../../components/ui/Delta'
import { Status } from '../../components/ui/Status'
import { QueryError } from '../../components/ui/QueryError'

const PERIODS = [
  { days: 7, label: '7 أيام', long: 'الأيام السبعة السابقة' },
  { days: 30, label: '30 يومًا', long: 'الثلاثين يومًا السابقة' },
  { days: 90, label: '90 يومًا', long: 'التسعين يومًا السابقة' },
]

export default function DashboardPage() {
  const [params, setParam] = useListParams({ period: '30' })
  const period = PERIODS.find((p) => String(p.days) === params.period) ?? PERIODS[1]
  const { data, isLoading, isFetching, error, refetch } = useGetDashboardQuery(period.days)

  return (
    <>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl">المبيعات والتشغيل</h1>
          <p className="mt-1 text-sm text-fg-2">
            {data ? `${range(data.period.from, data.period.to)}، مقارنة بـ${period.long}` : ' '}
          </p>
        </div>
        <div className="segmented" role="group" aria-label="الفترة">
          {PERIODS.map((p) => (
            <button key={p.days} type="button" aria-pressed={p.days === period.days} onClick={() => setParam('period', p.days === 30 ? '' : p.days)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {error && !data ? (
        <QueryError error={error} onRetry={refetch} />
      ) : isLoading || !data ? (
        <DashboardSkeleton />
      ) : (
        <div className={`grid grid-cols-1 gap-4 lg:grid-cols-3 ${isFetching ? 'is-refetching' : ''}`}>
          <HeroRevenue data={data} period={period} />
          <SecondaryStats data={data} />
          <DailySales data={data} />
          <ByCategory rows={data.by_category} total={data.revenue.total} />
          <NeedsDecision
            attention={data.attention}
            counts={{ overdue: data.receivables.overdue_count, low: data.stock.low_count + data.stock.out_count }}
          />
          <RecentInvoices invoices={data.recent_invoices} />
        </div>
      )}
    </>
  )
}

/* ------------------------------------------------------------------ */

function HeroRevenue({ data, period }) {
  const { revenue } = data
  const change = revenue.previous ? (revenue.total - revenue.previous) / revenue.previous : 0
  // 7-day rolling average, sampled to 12 points, so weekends don't read as crashes.
  const spark = useMemo(() => {
    const s = revenue.series
    if (s.length <= 12) return s.map((d) => d.value)
    const rolling = s.map((_, i) => {
      let sum = 0
      let n = 0
      for (let j = Math.max(0, i - 6); j <= i; j++) {
        sum += s[j].value
        n++
      }
      return sum / n
    })
    return Array.from({ length: 12 }, (_, k) => rolling[Math.round((k / 11) * (rolling.length - 1))])
  }, [revenue.series])

  return (
    <section className="panel flex flex-col justify-between gap-8 p-6 lg:col-span-2" aria-labelledby="hero-label">
      <div className="flex items-start justify-between gap-6">
        <div>
          <h2 id="hero-label" className="font-sans text-sm font-normal text-fg-2">
            صافي المبيعات
          </h2>
          <p className="mt-3 flex items-baseline gap-3">
            <span className="font-display text-[clamp(2.5rem,5vw,3.5rem)] font-medium leading-none tracking-[-0.02em]">
              {number(revenue.total)}
            </span>
            <span className="text-base text-fg-3">{CURRENCY}</span>
          </p>
          <Delta
            className="mt-3 !text-sm"
            value={change * 100}
            format={(v) => `${signed(v, (n) => n.toFixed(1))}%`}
            suffix={`عن ${period.long}`}
          />
        </div>
        <div className="hidden pt-6 sm:block">
          <Sparkline values={spark} width={148} height={48} label="اتجاه المبيعات خلال الفترة" />
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-6 border-t border-line pt-5 sm:grid-cols-3">
        <div>
          <dt className="text-xs text-fg-3">نقدًا</dt>
          <dd className="mt-1 text-lg font-medium">{number(revenue.cash)}</dd>
        </div>
        <div>
          <dt className="text-xs text-fg-3">بالآجل</dt>
          <dd className="mt-1 text-lg font-medium">{number(revenue.credit)}</dd>
        </div>
        <div className="hidden sm:block">
          <dt className="text-xs text-fg-3">متوسط اليوم</dt>
          <dd className="mt-1 text-lg font-medium">{number(revenue.total / revenue.series.length)}</dd>
        </div>
      </dl>
    </section>
  )
}

function SecondaryStat({ label, value, children, to }) {
  return (
    <Link to={to} className="panel group flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:border-[color-mix(in_srgb,var(--line)_50%,var(--text-3))]">
      <div className="min-w-0">
        <div className="text-xs text-fg-2">{label}</div>
        <div className="mt-1.5 font-display text-2xl font-medium leading-none">{value}</div>
      </div>
      <div className="text-start text-xs leading-relaxed text-fg-3">{children}</div>
    </Link>
  )
}

function SecondaryStats({ data }) {
  const { receivables, stock, attendance } = data
  return (
    <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
      <SecondaryStat label="مستحقات لدى العملاء" value={compact(receivables.total)} to="/accounting">
        منها <span className="text-fg-2">{compact(receivables.overdue)}</span>
        <br />
        متأخرة السداد
      </SecondaryStat>
      <SecondaryStat label="أصناف تحت حد الطلب" value={number(stock.low_count + stock.out_count)} to="/inventory?level=low">
        <span className="text-fg-2">{number(stock.out_count)}</span> نفدت
        <br />
        من كل المخازن
      </SecondaryStat>
      <SecondaryStat label="الحضور اليوم" value={percent(attendance.rate)} to="/hr?tab=attendance">
        <span className="text-fg-2">
          <span>{attendance.present}</span> من <span>{attendance.expected}</span>
        </span>
        <br />
        <span>{attendance.late}</span> متأخرون
      </SecondaryStat>
    </div>
  )
}

function DailySales({ data }) {
  return (
    <section className="panel p-6 lg:col-span-2" aria-labelledby="daily-sales">
      <div className="mb-5 flex items-baseline justify-between gap-4">
        <h2 id="daily-sales" className="text-base">
          المبيعات اليومية
        </h2>
        <span className="text-xs text-fg-3">قيمة فواتير كل يوم بالجنيه</span>
      </div>
      <LineChart
        data={data.revenue.series}
        height={260}
        label="المبيعات اليومية خلال الفترة"
        formatY={(v) => compact(v)}
        formatValue={money}
        formatX={dayMonth}
        formatTooltipDate={date}
        referenceLabel="المتوسط"
      />
    </section>
  )
}

function ByCategory({ rows, total }) {
  return (
    <section className="panel p-6" aria-labelledby="by-category">
      <div className="mb-5 flex items-baseline justify-between gap-4">
        <h2 id="by-category" className="text-base">
          حسب الفئة
        </h2>
        <span className="text-xs text-fg-3">من صافي المبيعات</span>
      </div>
      <BarList rows={rows.map((r) => ({ label: r.name, value: r.amount }))} format={compact} total={total} />
    </section>
  )
}

/* ------------------------------------------------------------------ */

function DecisionGroup({ title, count, link, children }) {
  return (
    <div className="border-t border-line px-6 py-4 first-of-type:border-t-0 first-of-type:pt-0">
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="font-sans text-xs font-normal text-fg-3">
          {title} <span className="num ms-1 text-fg-2">{count}</span>
        </h3>
        {link}
      </div>
      <ul className="flex flex-col">{children}</ul>
    </div>
  )
}

function LeaveRow({ leave }) {
  const dispatch = useDispatch()
  const [decide, { isLoading, originalArgs }] = useDecideLeaveMutation()
  const act = async (status) => {
    const res = await decide({ id: leave.id, status })
    if (res.error) dispatch(pushToast(res.error.message, 'bad'))
    else dispatch(pushToast(status === 'approved' ? `تمت الموافقة على إجازة ${leave.employee.name}` : `تم رفض إجازة ${leave.employee.name}`))
  }
  return (
    <li className="flex items-center gap-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm">{leave.employee.name}</div>
        <div className="truncate text-xs text-fg-3">
          {LEAVE_TYPE[leave.type]}، {days(leave.days)} من {dayMonth(leave.start_date)}
        </div>
      </div>
      <button type="button" className="btn btn-ghost btn-sm" disabled={isLoading} onClick={() => act('rejected')}>
        {isLoading && originalArgs?.status === 'rejected' ? '…' : 'رفض'}
      </button>
      <button type="button" className="btn btn-secondary btn-sm" disabled={isLoading} onClick={() => act('approved')}>
        {isLoading && originalArgs?.status === 'approved' ? '…' : 'موافقة'}
      </button>
    </li>
  )
}

function NeedsDecision({ attention, counts }) {
  const { leave_requests: leaves, overdue_invoices: overdue, low_stock: low } = attention
  return (
    <section className="panel py-5" aria-labelledby="needs-decision">
      <div className="mb-4 px-6">
        <h2 id="needs-decision" className="text-base">
          يحتاج قرارك
        </h2>
        <p className="mt-0.5 text-xs text-fg-3">مرتبة حسب ما يتأخر أولًا لو تُرك.</p>
      </div>

      <DecisionGroup title="طلبات إجازة" count={leaves.length} link={<Link to="/hr?tab=leave" className="text-xs text-fg-2 hover:text-fg">كل الطلبات</Link>}>
        {leaves.length ? (
          leaves.slice(0, 3).map((l) => <LeaveRow key={l.id} leave={l} />)
        ) : (
          <li className="py-2 text-xs text-fg-3">لا توجد طلبات معلقة.</li>
        )}
      </DecisionGroup>

      <DecisionGroup title="فواتير متأخرة" count={counts.overdue} link={<Link to="/accounting?status=overdue" className="text-xs text-fg-2 hover:text-fg">متابعة التحصيل</Link>}>
        {overdue.slice(0, 3).map((i) => (
          <li key={i.id} className="flex items-baseline gap-3 py-1.5">
            <div className="min-w-0 flex-1 truncate text-sm">{i.customer.name}</div>
            <div className="flex-none text-2xs text-fg-3">{days(i.days_overdue)}</div>
            <div className="w-16 flex-none text-end text-sm">{compact(i.balance)}</div>
          </li>
        ))}
      </DecisionGroup>

      <DecisionGroup title="أصناف تحت حد الطلب" count={counts.low} link={<Link to="/inventory?level=low" className="text-xs text-fg-2 hover:text-fg">طلب توريد</Link>}>
        {low.slice(0, 3).map((p) => (
          <li key={p.id} className="flex items-baseline justify-between gap-3 py-1.5">
            <div className="min-w-0 truncate text-sm">{p.name}</div>
            <div className="flex-none text-xs text-fg-3">
              <span className={`text-sm ${p.stock_qty === 0 ? 'text-bad' : 'text-fg'}`}>{p.stock_qty}</span> / <span>{p.reorder_level}</span>
            </div>
          </li>
        ))}
      </DecisionGroup>
    </section>
  )
}

function RecentInvoices({ invoices }) {
  return (
    <section className="panel overflow-hidden lg:col-span-2" aria-labelledby="recent-invoices">
      <div className="flex items-baseline justify-between gap-4 px-6 pb-3 pt-5">
        <h2 id="recent-invoices" className="text-base">
          آخر الفواتير
        </h2>
        <Link to="/accounting" className="text-xs text-fg-2 hover:text-fg">
          كل الفواتير
        </Link>
      </div>
      <div className="overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">الفاتورة</th>
              <th scope="col">العميل</th>
              <th scope="col">التاريخ</th>
              <th scope="col" className="cell-end">
                القيمة
              </th>
              <th scope="col">الحالة</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((i) => (
              <tr key={i.id}>
                <td className="num whitespace-nowrap text-fg-2">{i.number}</td>
                <td className="max-w-[220px] truncate">{i.customer.name}</td>
                <td className="whitespace-nowrap text-fg-2">{dayMonth(i.issue_date)}</td>
                <td className="num cell-end">{number(i.total)}</td>
                <td>
                  <Status map={INVOICE_STATUS} value={i.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function DashboardSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3" aria-busy="true" aria-label="جارٍ تحميل البيانات">
      <div className="skeleton h-64 lg:col-span-2" />
      <div className="grid gap-4">
        <div className="skeleton h-[76px]" />
        <div className="skeleton h-[76px]" />
        <div className="skeleton h-[76px]" />
      </div>
      <div className="skeleton h-80 lg:col-span-2" />
      <div className="skeleton h-80" />
    </div>
  )
}
