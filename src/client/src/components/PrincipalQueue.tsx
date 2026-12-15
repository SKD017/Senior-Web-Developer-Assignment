import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  FileCheck2,
  History,
  Search,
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
import { ToastBanner, type ToastMessage } from './ToastBanner.tsx';

type FilterTab = 'ALL' | CorrectionStatus;

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function PrincipalQueue({ user }: { user: AuthenticatedUser }) {
  const [filter, setFilter] = useState<FilterTab>('PENDING');
  const [searchQuery, setSearchQuery] = useState('');
  const [requests, setRequests] = useState<CorrectionRequestView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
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
    try {
      const res = await api.decideCorrection(reqItem.id, {
        action,
        decisionNote: notes[reqItem.id]?.trim() || undefined,
      });

      if (res.attendanceUpdated) {
        setToast({
          id: Date.now(),
          type: 'success',
          message: `Approved: ${res.request.studentName}'s attendance on ${res.request.attendanceDate} updated from ${res.request.originalStatus} to ${res.request.proposedStatus}.`,
        });
      } else {
        setToast({
          id: Date.now(),
          type: 'warning',
          message: `Rejected: ${res.request.studentName}'s request was declined. Attendance remains ${res.request.currentAttendanceStatus}.`,
        });
      }

      setAuditLogs((prev) => {
        const copy = { ...prev };
        delete copy[reqItem.id];
        return copy;
      });

      await loadRequests();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setToast({
          id: Date.now(),
          type: 'error',
          message: `Conflict: ${err.message}. Queue refreshed.`,
        });
        await loadRequests();
      } else if (err instanceof ApiError && err.status === 403) {
        setError({ status: 403, message: err.message });
      } else {
        setToast({
          id: Date.now(),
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

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleRequests = requests.filter((r) => {
    if (filter !== 'ALL' && r.status !== filter) return false;
    if (
      normalizedQuery &&
      !r.studentName.toLowerCase().includes(normalizedQuery) &&
      !r.className.toLowerCase().includes(normalizedQuery) &&
      !r.requestedByName.toLowerCase().includes(normalizedQuery)
    ) {
      return false;
    }
    return true;
  });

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

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-icon kpi-icon-amber" aria-hidden="true">
            <Clock size={20} />
          </div>
          <div>
            <div className="kpi-value">{counts.PENDING}</div>
            <div className="kpi-label">Pending Review</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon kpi-icon-green" aria-hidden="true">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <div className="kpi-value">{counts.APPROVED}</div>
            <div className="kpi-label">Approved</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon kpi-icon-red" aria-hidden="true">
            <XCircle size={20} />
          </div>
          <div>
            <div className="kpi-value">{counts.REJECTED}</div>
            <div className="kpi-label">Rejected</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon kpi-icon-blue" aria-hidden="true">
            <FileCheck2 size={20} />
          </div>
          <div>
            <div className="kpi-value">{counts.ALL}</div>
            <div className="kpi-label">Total Requests</div>
          </div>
        </div>
      </div>

      <div className="toolbar" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="tabs" role="tablist" aria-label="Filter requests by status" style={{ marginBottom: 0, borderBottom: 'none', paddingBottom: 0 }}>
          {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as FilterTab[]).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={filter === tab}
              className="tab-btn"
              onClick={() => setFilter(tab)}
            >
              {tab === 'ALL' ? 'All' : tab.charAt(0) + tab.slice(1).toLowerCase()}
              <span className="tab-count">{counts[tab]}</span>
            </button>
          ))}
        </div>

        <div className="search-wrap" style={{ minWidth: '240px', flex: '0 1 300px' }}>
          <Search size={16} className="search-icon" aria-hidden="true" />
          <input
            type="search"
            className="input search-input"
            placeholder="Search student, class, teacher..."
            aria-label="Search correction requests"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {error ? (
        <ErrorState message={error.message} onRetry={() => void loadRequests()} />
      ) : loading ? (
        <div className="card">Loading correction queue...</div>
      ) : visibleRequests.length === 0 ? (
        <EmptyState
          title={`No ${filter === 'ALL' ? '' : filter.toLowerCase() + ' '}requests`}
          description={
            searchQuery
              ? 'No correction requests match your search query.'
              : `There are currently no ${
                  filter === 'ALL' ? '' : filter.toLowerCase() + ' '
                }attendance correction requests for ${user.schoolName}.`
          }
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
                  <div className="student-cell">
                    <span className="avatar" aria-hidden="true">
                      {getInitials(reqItem.studentName)}
                    </span>
                    <div>
                      <strong style={{ fontSize: '1.02rem' }}>{reqItem.studentName}</strong>{' '}
                      <span style={{ color: '#475569' }}>({reqItem.rollNumber})</span>
                      <div style={{ fontSize: '0.84rem', color: '#475569' }}>
                        {reqItem.className} &middot; Attendance Date:{' '}
                        <strong>{reqItem.attendanceDate}</strong>
                      </div>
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

                {isPending && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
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
