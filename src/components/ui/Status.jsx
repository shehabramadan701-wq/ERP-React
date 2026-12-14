// A dot and a word. Tone never carries meaning on its own.
export function Status({ map, value }) {
  const entry = map[value] ?? { label: value, tone: 'neutral' }
  return (
    <span className="status" data-tone={entry.tone}>
      {entry.label}
    </span>
  )
}
