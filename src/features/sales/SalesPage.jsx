import { useState } from 'react'
import { Plus, Undo2 } from 'lucide-react'
import { PageHeader } from '../../components/ui/PageHeader'
import { Tabs, useTab } from '../../components/ui/Tabs'
import { InvoicesTab } from '../accounting/InvoicesTab'
import { InvoiceForm } from '../accounting/InvoiceForm'
import { QuotesTab, OrdersTab, ReturnsTab } from './SalesTabs'
import { QuoteForm } from './QuoteForm'
import { ReturnForm } from './ReturnForm'
import { useCan } from '../auth/useCan'

// The order a job moves in: quote, order, invoice, and sometimes a return.
const TABS = [
  { id: 'invoices', label: 'الفواتير' },
  { id: 'quotes', label: 'عروض الأسعار' },
  { id: 'orders', label: 'أوامر البيع' },
  { id: 'returns', label: 'المرتجعات' },
]

const ACTION = {
  invoices: { label: 'فاتورة جديدة', icon: Plus },
  quotes: { label: 'عرض سعر جديد', icon: Plus },
  returns: { label: 'مرتجع جديد', icon: Undo2 },
}

export default function SalesPage() {
  const [tab, setTab] = useTab(TABS)
  const [open, setOpen] = useState(null)
  const canCreate = useCan('sales', 'create')
  const action = ACTION[tab]

  return (
    <>
      <PageHeader
        title="المبيعات"
        description={
          <>
            من عرض السعر لحد الفاتورة. ضريبة القيمة المضافة <span className="ltr">14%</span> بتتحسب لوحدها على كل مستند.
          </>
        }
        actions={
          canCreate && action ? (
            <button type="button" className="btn btn-primary" onClick={() => setOpen(tab)}>
              <action.icon />
              {action.label}
            </button>
          ) : null
        }
      />
      <Tabs tabs={TABS} current={tab} onSelect={setTab} />
      {tab === 'invoices' ? <InvoicesTab /> : tab === 'quotes' ? <QuotesTab /> : tab === 'orders' ? <OrdersTab /> : <ReturnsTab />}
      <InvoiceForm open={open === 'invoices'} onClose={() => setOpen(null)} />
      <QuoteForm open={open === 'quotes'} onClose={() => setOpen(null)} />
      <ReturnForm open={open === 'returns'} onClose={() => setOpen(null)} />
    </>
  )
}
