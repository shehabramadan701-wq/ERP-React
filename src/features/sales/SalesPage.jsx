import { useState } from 'react'
import { Plus } from 'lucide-react'
import { PageHeader } from '../../components/ui/PageHeader'
import { InvoicesTab } from '../accounting/InvoicesTab'
import { InvoiceForm } from '../accounting/InvoiceForm'
import { useCan } from '../auth/useCan'

export default function SalesPage() {
  const [creating, setCreating] = useState(false)
  const canCreate = useCan('sales', 'create')

  return (
    <>
      <PageHeader
        title="المبيعات"
        description={
          <>
            فواتير البيع والتحصيل. ضريبة القيمة المضافة <span className="ltr">14%</span> تُحسب تلقائيًا على كل فاتورة.
          </>
        }
        actions={
          canCreate ? (
            <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
              <Plus />
              فاتورة جديدة
            </button>
          ) : null
        }
      />
      <InvoicesTab />
      <InvoiceForm open={creating} onClose={() => setCreating(false)} />
    </>
  )
}
