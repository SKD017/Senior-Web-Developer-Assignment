import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  History,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../api.ts';
import {
  ApiError,
  type AuditLogEntry,
  type AuthenticatedUser,
  type CorrectionRequestView,
  type CorrectionStatus,
  type DecisionAction,
} from '../types.ts';
import { EmptyState, ErrorState, PermissionDeniedState } from './StateViews.tsx';
import { StatusBadge } from './StatusBadge.tsx';

type FilterTab = 'ALL' | CorrectionStatus;

export function PrincipalQueue({ user }: { user: AuthenticatedUser }) {
  const [filter, setFilter] = useState<FilterTab>('PENDING');
  const [requests, setRequests] = useState<CorrectionRequestView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);
  const [auditOpenId, setAuditOpenId] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<Record<string, AuditLogEntry[]>>({});

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getCorrections();
      setRequests(res.requests);
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ status: err.status, message: err.message });
      } else {
        setError({ message: 'Failed to load correction queue' });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  async function handleDecision(reqItem: CorrectionRequestView, action: DecisionAction) {
    setDecidingId(reqItem.id);
    setOutcome(null);
    try {
      const res = await api.decideCorrection(reqItem.id, {
        action,
        decisionNote: notes[reqItem.id]?.trim() || undefined,
      });

      if (res.attendanceUpdated) {
        setOutcome({
          type: 'success',
          message: `Approved: ${res.request.studentName}'s attendance on ${res.request.attendanceDate} was updated from ${res.request.originalStatus} to ${res.request.proposedStatus}.`,
        });
      } else {
        setOutcome({
          type: 'warning',
          message: `Rejected: ${res.request.studentName}'s request was declined. Attendance remains ${res.request.currentAttendanceStatus}.`,
        });
      }

      await loadRequests();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setOutcome({
          type: 'error',
          message: `Conflict: ${err.message}. The queue has been refreshed.`,
        });
        await loadRequests();
      } else if (err instanceof ApiError && err.status === 403) {
        setError({ status: 403, message: err.message });
      } else {
        setOutcome({
          type: 'error',
          message: err instanceof ApiError ? err.message : 'Unable to record decision',
        });
      }
    } finally {
      setDecidingId(null);
    }
  }

  async function toggleAudit(requestId: string) {
    if (auditOpenId === requestId) {
      setAuditOpenId(null);
      return;
    }
    setAuditOpenId(requestId);
    if (!auditLogs[requestId]) {
      try {
        const res = await api.getAuditTrail(requestId);
        setAuditLogs((prev) => ({ ...prev, [requestId]: res.auditTrail }));
      } catch {
        // non-blocking
      }
    }
  }

  if (error?.status === 403) {
    return <PermissionDeniedState message={error.message} />;
  }

  const counts = {
    PENDING: requests.filter((r) => r.status === 'PENDING').length,
    APPROVED: requests.filter((r) => r.status === 'APPROVED').length,
    REJECTED: requests.filter((r) => r.status === 'REJECTED').length,
    ALL: requests.length,
  };

  const visibleRequests =
    filter === 'ALL' ? requests : requests.filter((r) => r.status === filter);

  return (
    <div>
      <div className="section-header">
        <div>
          <h1 className="section-title">Principal Approval Queue</h1>
          <p className="section-desc">
            Review attendance correction requests for <strong>{user.schoolName}</strong>.
            Approvals update attendance atomically; rejections leave attendance unchanged.
          </p>
        </div>
      </div>

      {outcome && (
        <div
          className={`alert ${
            outcome.type === 'success'
              ? 'alert-success'
              : outcome.type === 'warning'
              ? 'alert-warning'
              : 'alert-error'
          }`}
          role="status"
          aria-live="polite"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <CheckCircle2 size={18} aria-hidden="true" />
            <span>{outcome.message}</span>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={() => setOutcome(null)}
            aria-label="Dismiss outcome notification"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div className="tabs" role="tablist" aria-label="Filter requests by status">
        {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as FilterTab[]).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={filter === tab}
            className="tab-btn"
            onClick={() => setFilter(tab)}
          >
            {tab === 'ALL' ? 'All Requests' : tab.charAt(0) + tab.slice(1).toLowerCase()}
            <span className="tab-count">{counts[tab]}</span>
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState message={error.message} onRetry={() => void loadRequests()} />
      ) : loading ? (
        <div className="card">Loading correction queue...</div>
      ) : visibleRequests.length === 0 ? (
        <EmptyState
          title={`No ${filter === 'ALL' ? '' : filter.toLowerCase() + ' '}requests`}
          description={`There are currently no ${
            filter === 'ALL' ? '' : filter.toLowerCase() + ' '
          }attendance correction requests for ${user.schoolName}.`}
        />
      ) : (
        <div className="queue-list">
          {visibleRequests.map((reqItem) => {
            const isPending = reqItem.status === 'PENDING';
            const isBusy = decidingId === reqItem.id;
            const trail = auditLogs[reqItem.id];

            return (
              <article key={reqItem.id} className="queue-card">
                <div className="queue-card-head">
                  <div>
                    <strong style={{ fontSize: '1.02rem' }}>{reqItem.studentName}</strong>{' '}
                    <span style={{ color: '#475569' }}>({reqItem.rollNumber})</span>
                    <div style={{ fontSize: '0.84rem', color: '#475569' }}>
                      {reqItem.className} &middot; Attendance Date: <strong>{reqItem.attendanceDate}</strong>
                    </div>
                  </div>
                  <StatusBadge status={reqItem.status} />
                </div>

                <div className="status-compare">
                  <div className="status-compare-item">
                    <span className="status-compare-label">
                      {isPending ? 'Current Status' : 'Original Status'}
                    </span>
                    <StatusBadge status={reqItem.originalStatus} />
                  </div>
                  <ArrowRight size={18} color="#475569" aria-hidden="true" />
                  <div className="status-compare-item">
                    <span className="status-compare-label">Proposed Status</span>
                    <StatusBadge status={reqItem.proposedStatus} />
                  </div>
                  {!isPending && (
                    <div className="status-compare-item" style={{ marginLeft: 'auto' }}>
                      <span className="status-compare-label">Live Attendance</span>
                      <StatusBadge status={reqItem.currentAttendanceStatus} />
                    </div>
                  )}
                </div>

                <div style={{ fontSize: '0.93rem' }}>
                  <strong>Teacher Reason:</strong> {reqItem.reason}
                  <div style={{ fontSize: '0.82rem', color: '#475569', marginTop: '0.25rem' }}>
                    Requested by <strong>{reqItem.requestedByName}</strong> on{' '}
                    {new Date(reqItem.requestedAt).toLocaleString()}
                  </div>
                </div>

                {isPending ? (
                  <div className="decision-bar">
                    <div className="field" style={{ flex: '1 1 240px' }}>
                      <label htmlFor={`note-${reqItem.id}`}>Decision Note (optional)</label>
                      <input
                        id={`note-${reqItem.id}`}
                        type="text"
                        className="input"
                        placeholder="Add optional verification note..."
                        value={notes[reqItem.id] || ''}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [reqItem.id]: e.target.value }))
                        }
                        disabled={isBusy}
                      />
                    </div>

                    <div className="decision-buttons">
                      <button
                        type="button"
                        className="btn btn-danger-outline"
                        disabled={isBusy}
                        onClick={() => void handleDecision(reqItem, 'REJECT')}
                      >
                        <XCircle size={16} aria-hidden="true" />
                        {isBusy ? 'Processing...' : 'Reject Request'}
                      </button>

                      <button
                        type="button"
                        className="btn btn-success"
                        disabled={isBusy}
                        onClick={() => void handleDecision(reqItem, 'APPROVE')}
                      >
                        <Check size={16} aria-hidden="true" />
                        {isBusy ? 'Processing...' : 'Approve & Update'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    style={{
                      borderTop: '1px solid var(--border)',
                      paddingTop: '0.65rem',
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.5rem',
                    }}
                  >
                    <div style={{ fontSize: '0.84rem', color: '#475569' }}>
                      Decided by <strong>{reqItem.decidedByName}</strong> on{' '}
                      {reqItem.decidedAt ? new Date(reqItem.decidedAt).toLocaleString() : '—'}
                      {reqItem.decisionNote ? ` — "${reqItem.decisionNote}"` : ''}
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      onClick={() => void toggleAudit(reqItem.id)}
                    >
                      <History size={14} aria-hidden="true" />
                      {auditOpenId === reqItem.id ? 'Hide Audit Trail' : 'View Audit Trail'}
                    </button>
                  </div>
                )}

                {auditOpenId === reqItem.id && (
                  <div className="audit-timeline" aria-label="Audit trail">
                    {!trail ? (
                      <div className="audit-item">Loading audit trail...</div>
                    ) : (
                      trail.map((entry) => (
                        <div key={entry.id} className="audit-item">
                          <strong>{entry.action}</strong> by {entry.actorName} ({entry.actorRole}) &middot;{' '}
                          {entry.fromStatus} → {entry.toStatus}
                          <div style={{ color: '#64748b', fontSize: '0.78rem' }}>
                            {new Date(entry.createdAt).toLocaleString()}
                            {entry.note ? ` · "${entry.note}"` : ''}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
