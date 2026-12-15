import { AlertTriangle, Inbox, ShieldAlert } from 'lucide-react';

export function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="state-box" role="status">
      <Inbox size={32} color="#64748b" aria-hidden="true" />
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="state-box" role="alert">
      <AlertTriangle size={32} color="#b91c1c" aria-hidden="true" />
      <h3>{title}</h3>
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-secondary" onClick={onRetry}>
          Try Again
        </button>
      )}
    </div>
  );
}

export function PermissionDeniedState({
  message = 'You do not have permission to view or modify this resource.',
}: {
  message?: string;
}) {
  return (
    <div className="state-box" role="alert">
      <ShieldAlert size={34} color="#b91c1c" aria-hidden="true" />
      <h3>Permission Denied (403)</h3>
      <p>{message}</p>
    </div>
  );
}
