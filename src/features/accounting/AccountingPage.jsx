import { useState } from 'react'
import { Plus } from 'lucide-react'
import { PageHeader } from '../../components/ui/PageHeader'
import { Tabs, useTab } from '../../components/ui/Tabs'
import { JournalTab } from './JournalTab'
import { AccountsTab } from './AccountsTab'
import { JournalForm } from './JournalForm'
import { useCan } from '../auth/useCan'

const TABS = [
  { id: 'journal', label: 'القيود اليومية' },
  { id: 'accounts', label: 'دليل الحسابات' },
]

export default function AccountingPage() {
  const [tab, setTab] = useTab(TABS)
  const [creating, setCreating] = useState(false)
  const canCreate = useCan('accounting', 'create')

  const action =
    tab === 'journal' && canCreate ? (
      <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
        <Plus />
        قيد جديد
      </button>
    ) : null

  return (
    <>
      <PageHeader
        title="الحسابات"
        description="القيود اليومية ودليل الحسابات. فواتير البيع والتحصيل تُرحَّل هنا تلقائيًا."
        actions={action}
      />
      <Tabs tabs={TABS} current={tab} onSelect={setTab} />
      {tab === 'journal' ? <JournalTab /> : <AccountsTab />}
      <JournalForm open={creating} onClose={() => setCreating(false)} />
    </>
  )
}
