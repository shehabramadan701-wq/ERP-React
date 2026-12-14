import { initials } from '../../lib/format'

export function Avatar({ name, size = 32 }) {
  return (
    <span
      aria-hidden="true"
      className="inline-grid flex-none place-items-center rounded-full border border-line bg-surface-2 font-medium text-fg-2"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {initials(name)}
    </span>
  )
}
