import { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  type: 'success' | 'warning' | 'error';
  message: string;
}

export function ToastBanner({
  toast,
  onDismiss,
  durationMs = 4500,
}: {
  toast: ToastMessage | null;
  onDismiss: () => void;
  durationMs?: number;
}) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [toast, durationMs, onDismiss]);

  if (!toast) return null;

  const Icon =
    toast.type === 'success'
      ? CheckCircle2
      : toast.type === 'warning'
      ? Info
      : AlertCircle;

  return (
    <div className="toast-container" aria-live="polite" aria-atomic="true">
      <div
        key={toast.id}
        className={`toast toast-${toast.type}`}
        role="status"
      >
        <div className="toast-body">
          <Icon size={18} className="toast-icon" aria-hidden="true" />
          <span className="toast-text">{toast.message}</span>
          <button
            type="button"
            className="toast-close"
            onClick={onDismiss}
            aria-label="Dismiss notification"
          >
            <X size={15} />
          </button>
        </div>
        <div
          className="toast-progress"
          style={{ animationDuration: `${durationMs}ms` }}
        />
      </div>
    </div>
  );
}
