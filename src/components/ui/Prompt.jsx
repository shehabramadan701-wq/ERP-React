import { useEffect, useState } from 'react'
import { Modal } from './Modal'
import { Field } from './Field'

// A one-field confirmation: a reason to reject, an amount to pay.
export function Prompt({ open, onClose, title, description, label, confirmLabel, initial = '', type = 'text', multiline = false, busy, error, onConfirm, children }) {
  const [value, setValue] = useState(initial)
  useEffect(() => {
    if (open) setValue(initial)
  }, [open, initial])
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={title}
      description={description}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            إلغاء
          </button>
          <button type="submit" form="prompt-form" className="btn btn-primary" disabled={busy}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <form
        id="prompt-form"
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          onConfirm(value)
        }}
      >
        {children}
        {label ? (
          <Field label={label} error={error}>
            {multiline ? (
              <textarea className="control min-h-24" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
            ) : (
              <input className={`control ${type === 'number' ? 'num' : ''}`} type={type} step="0.01" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
            )}
          </Field>
        ) : null}
      </form>
    </Modal>
  )
}
