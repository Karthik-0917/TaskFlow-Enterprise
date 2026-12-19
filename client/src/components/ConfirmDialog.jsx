import { AlertTriangle } from 'lucide-react';
import { ModalDialog } from './ModalDialog';

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}) {
  return (
    <ModalDialog
      open={open}
      onClose={loading ? () => {} : onCancel}
      title={title}
      maxWidth={440}
      icon={<AlertTriangle size={20} color={danger ? 'var(--status-danger)' : 'var(--accent-violet)'} />}
    >
      <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.55, margin: '0 0 20px' }}>
        {message}
      </p>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <button type="button" className="btn" onClick={onCancel} disabled={loading}>
          Cancel
        </button>
        <button
          type="button"
          className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
          onClick={onConfirm}
          disabled={loading}
        >
          {loading ? 'Processing...' : confirmLabel}
        </button>
      </div>
    </ModalDialog>
  );
}
