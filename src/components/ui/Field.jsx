import { cloneElement, useId } from 'react'

// Wraps one control: label, the control itself, and Laravel's first error for it.
export function Field({ label, error, hint, className = '', children }) {
  const id = useId()
  const errorId = `${id}-error`
  const control = cloneElement(children, {
    id,
    'aria-invalid': error ? 'true' : undefined,
    'aria-describedby': error ? errorId : undefined,
  })
  return (
    <div className={className}>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {control}
      {error ? (
        <p id={errorId} className="field-error">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-2xs text-fg-3">{hint}</p>
      ) : null}
    </div>
  )
}
