import { Link } from 'react-router'
import { EmptyState } from '../components/ui/EmptyState'

export default function NotFound() {
  return (
    <div className="panel">
      <EmptyState
        title="هذه الصفحة غير موجودة"
        description="ربما تغيّر الرابط أو حُذفت الصفحة. ارجع إلى الرئيسية وتابع من هناك."
        action={
          <Link to="/" className="btn btn-secondary">
            الذهاب إلى الرئيسية
          </Link>
        }
      />
    </div>
  )
}
