import { CircleAlert } from 'lucide-react'

export function QueryError({ error, onRetry }) {
  return (
    <div className="panel flex flex-wrap items-center gap-3 px-5 py-4 text-sm" role="alert">
      <CircleAlert className="size-4 text-bad" />
      <span className="flex-1 text-fg-2">{error?.message ?? 'تعذّر تحميل البيانات.'}</span>
      {onRetry ? (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          أعد المحاولة
        </button>
      ) : null}
    </div>
  )
}
