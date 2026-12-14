import { useState } from 'react'
import { Plus } from 'lucide-react'
import { PageHeader } from '../../components/ui/PageHeader'
import { Tabs, useTab } from '../../components/ui/Tabs'
import { InvoicesTab } from './InvoicesTab'
import { JournalTab } from './JournalTab'
import { AccountsTab } from './AccountsTab'
import { InvoiceForm } from './InvoiceForm'
import { JournalForm } from './JournalForm'

const TABS = [
  { id: 'invoices', label: 'فواتير البيع' },
  { id: 'journal', label: 'القيود اليومية' },
  { id: 'accounts', label: 'دليل الحسابات' },
]

export default function AccountingPage() {
  const [tab, setTab] = useTab(TABS)
  const [creating, setCreating] = useState(null) // 'invoice' | 'journal'

  const action =
    tab === 'invoices' ? (
      <button type="button" className="btn btn-primary" onClick={() => setCreating('invoice')}>
        <Plus />
        فاتورة جديدة
      </button>
    ) : tab === 'journal' ? (
      <button type="button" className="btn btn-primary" onClick={() => setCreating('journal')}>
        <Plus />
        قيد جديد
      </button>
    ) : null

  return (
    <>
      <PageHeader
        title="الحسابات"
        description={
          <>
            الفواتير والتحصيل والقيود. ضريبة القيمة المضافة <span className="ltr">14%</span> تُحسب تلقائيًا على الفواتير.
          </>
        }
        actions={action}
      />
      <Tabs tabs={TABS} current={tab} onSelect={setTab} />
      {tab === 'invoices' ? <InvoicesTab /> : tab === 'journal' ? <JournalTab /> : <AccountsTab />}
      <InvoiceForm open={creating === 'invoice'} onClose={() => setCreating(null)} />
      <JournalForm open={creating === 'journal'} onClose={() => setCreating(null)} />
    </>
  )
}
