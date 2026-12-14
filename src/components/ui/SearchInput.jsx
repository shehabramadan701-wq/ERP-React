import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { useDebouncedValue } from '../../lib/hooks'

// Local text state for instant typing; the parent hears about it after a short pause.
export function SearchInput({ value, onChange, placeholder, className = 'w-72' }) {
  const [text, setText] = useState(value ?? '')
  const debounced = useDebouncedValue(text, 280)

  useEffect(() => {
    if (debounced !== (value ?? '')) onChange(debounced)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced])

  return (
    <div className={`relative ${className}`}>
      <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-fg-3" />
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="control ps-9"
      />
    </div>
  )
}
