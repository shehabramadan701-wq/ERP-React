import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

// Native <dialog>: focus trap, Escape and the top layer come for free.
export function Modal({ open, onClose, title, description, size = 'md', footer, children }) {
  const ref = useRef(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  const width = size === 'lg' ? 'max-w-[760px]' : size === 'sm' ? 'max-w-[420px]' : 'max-w-[560px]'

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      className={`floating modal m-auto w-[calc(100%-2rem)] ${width} p-0 text-fg backdrop:bg-[var(--scrim)]`}
    >
      {open ? (
        <div className="fade-in flex max-h-[calc(100dvh-4rem)] flex-col">
          <header className="flex items-start justify-between gap-4 border-b border-line px-6 pb-4 pt-5">
            <div>
              <h2 className="text-lg">{title}</h2>
              {description ? <p className="mt-1 text-xs text-fg-2">{description}</p> : null}
            </div>
            <button type="button" onClick={onClose} className="btn btn-ghost btn-icon btn-sm -me-2" aria-label="إغلاق">
              <X />
            </button>
          </header>
          <div className="overflow-y-auto px-6 py-5">{children}</div>
          {footer ? <footer className="flex items-center justify-end gap-2 border-t border-line px-6 py-4">{footer}</footer> : null}
        </div>
      ) : null}
    </dialog>
  )
}
