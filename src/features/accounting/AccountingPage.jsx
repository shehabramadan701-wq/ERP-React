import { useState } from 'react'
import { Plus, ArrowLeftRight } from 'lucide-react'
import { PageHeader } from '../../components/ui/PageHeader'
import { Tabs, useTab } from '../../components/ui/Tabs'
import { JournalTab } from './JournalTab'
import { AccountsTab } from './AccountsTab'
import { JournalForm } from './JournalForm'
import { TreasuryTab, TransferForm, VouchersTab, VoucherForm, ExpensesTab, ExpenseForm } from './FinanceTabs'
import { useCan } from '../auth/useCan'

const TABS = [
  { id: 'treasury', label: 'الخزينة والبنوك' },
  { id: 'vouchers', label: 'سندات القبض والصرف' },
  { id: 'expenses', label: 'المصروفات' },
  { id: 'journal', label: 'القيود اليومية' },
  { id: 'accounts', label: 'دليل الحسابات' },
]

const ACTION = {
  treasury: { label: 'تحويل', icon: ArrowLeftRight },
  vouchers: { label: 'سند جديد', icon: Plus },
  expenses: { label: 'مصروف جديد', icon: Plus },
  journal: { label: 'قيد جديد', icon: Plus },
}

export default function AccountingPage() {
  const [tab, setTab] = useTab(TABS)
  const [open, setOpen] = useState(null)
  const canCreate = useCan('accounting', 'create')
  const action = ACTION[tab]
  const close = () => setOpen(null)

  return (
    <>
      <PageHeader
        title="الحسابات"
        description="كل فاتورة وتحصيل واستلام ومصروف بيتقيد هنا لوحده بالقيد المزدوج. الأرصدة كلها محسوبة من القيود."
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
      {tab === 'treasury' ? <TreasuryTab /> : tab === 'vouchers' ? <VouchersTab /> : tab === 'expenses' ? <ExpensesTab /> : tab === 'journal' ? <JournalTab /> : <AccountsTab />}
      <TransferForm open={open === 'treasury'} onClose={close} />
      <VoucherForm open={open === 'vouchers'} onClose={close} />
      <ExpenseForm open={open === 'expenses'} onClose={close} />
      <JournalForm open={open === 'journal'} onClose={close} />
    </>
  )
}
