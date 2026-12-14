import { Modal } from './Modal'

export function ConfirmDialog({ open, onClose, onConfirm, title, children, confirmLabel, busy, tone = 'danger' }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            تراجع
          </button>
          <button type="button" className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm} disabled={busy}>
            {busy ? 'جارٍ التنفيذ…' : confirmLabel}
          </button>
        </>
      }
    >
      <div className="text-sm text-fg-2">{children}</div>
    </Modal>
  )
}
