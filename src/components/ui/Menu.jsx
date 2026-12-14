import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Ellipsis } from 'lucide-react'

const MENU_WIDTH = 184

// Row actions. Items: [{ label, icon: Icon, onSelect, danger, disabled, hidden }]
// Items the user's role cannot use are passed with hidden: true; no visible items, no button.
// Rendered in a portal with fixed positioning so scrolling tables never clip it.
export function Menu({ items: all, label = 'إجراءات' }) {
  const items = all.filter((i) => !i.hidden)
  const [pos, setPos] = useState(null)
  const button = useRef(null)
  const menu = useRef(null)
  const id = useId()
  const open = pos !== null

  const close = () => setPos(null)

  const toggle = () => {
    if (open) return close()
    const r = button.current.getBoundingClientRect()
    const estimated = items.length * 38 + 10
    const flipUp = r.bottom + estimated + 8 > window.innerHeight
    setPos({
      left: Math.max(8, Math.min(r.left, window.innerWidth - MENU_WIDTH - 8)),
      top: flipUp ? r.top - estimated - 4 : r.bottom + 4,
    })
  }

  useLayoutEffect(() => {
    if (open) menu.current?.querySelector('button:not(:disabled)')?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDown = (e) => {
      if (!menu.current?.contains(e.target) && !button.current?.contains(e.target)) close()
    }
    const onKey = (e) => {
      if (e.key === 'Escape') {
        close()
        button.current?.focus()
      }
    }
    const onScroll = () => close()
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, { capture: true })
      window.removeEventListener('resize', onScroll)
    }
  }, [open])

  if (!items.length) return null

  return (
    <>
      <button
        ref={button}
        type="button"
        className="btn btn-ghost btn-icon btn-sm"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={toggle}
      >
        <Ellipsis />
      </button>
      {open
        ? createPortal(
            <div
              ref={menu}
              id={id}
              role="menu"
              dir="rtl"
              className="floating fade-in fixed z-50 p-1"
              style={{ top: pos.top, left: pos.left, width: MENU_WIDTH }}
            >
              {items.map(({ label: text, icon: Icon, onSelect, danger, disabled }) => (
                <button
                  key={text}
                  type="button"
                  role="menuitem"
                  disabled={disabled}
                  onClick={() => {
                    close()
                    onSelect()
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-start text-sm hover:bg-surface-2 focus-visible:bg-surface-2 disabled:opacity-40 ${danger ? 'text-bad' : 'text-fg'}`}
                >
                  {Icon ? <Icon className="size-4 opacity-80" /> : null}
                  {text}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
