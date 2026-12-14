export function EmptyState({ title, description, action }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <p className="text-sm font-medium text-fg">{title}</p>
      {description ? <p className="mt-1 max-w-[46ch] text-xs text-fg-3">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}
