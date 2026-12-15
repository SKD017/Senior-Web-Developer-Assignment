import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, ClipboardEdit, X } from 'lucide-react';
import { api } from '../api.ts';
import {
  ATTENDANCE_STATUSES,
  ApiError,
  type AttendanceRecordView,
  type AttendanceStatus,
  type ClassSummary,
  type CorrectionRequestView,
} from '../types.ts';
import { EmptyState, ErrorState, PermissionDeniedState } from './StateViews.tsx';
import { StatusBadge } from './StatusBadge.tsx';

export function TeacherDashboard() {
  const [activeTab, setActiveTab] = useState<'attendance' | 'requests'>('attendance');
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [records, setRecords] = useState<AttendanceRecordView[]>([]);
  const [requests, setRequests] = useState<CorrectionRequestView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // Modal state
  const [editingRecord, setEditingRecord] = useState<AttendanceRecordView | null>(null);
  const [proposedStatus, setProposedStatus] = useState<AttendanceStatus>('PRESENT');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadData = useCallback(async (classIdToLoad?: string, dateToLoad?: string) => {
    setLoading(true);
    setError(null);
    try {
      const [clsRes, reqRes] = await Promise.all([
        api.getClasses(),
        api.getCorrections(),
      ]);
      setClasses(clsRes.classes);
      setRequests(reqRes.requests);

      const targetClassId = classIdToLoad || clsRes.classes[0]?.id || '';
      setSelectedClassId(targetClassId);

      if (targetClassId) {
        const attRes = await api.getClassAttendance(targetClassId, dateToLoad || undefined);
        setRecords(attRes.records);
      } else {
        setRecords([]);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ status: err.status, message: err.message });
      } else {
        setError({ message: 'Failed to load attendance data' });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleClassOrDateChange(nextClassId: string, nextDate: string) {
    setSelectedClassId(nextClassId);
    setDateFilter(nextDate);
    if (!nextClassId) return;
    setError(null);
    try {
      const res = await api.getClassAttendance(nextClassId, nextDate || undefined);
      setRecords(res.records);
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ status: err.status, message: err.message });
      } else {
        setError({ message: 'Failed to load class attendance' });
      }
    }
  }

  function openCorrectionModal(record: AttendanceRecordView) {
    const firstAlternative =
      ATTENDANCE_STATUSES.find((s) => s !== record.status) || 'PRESENT';
    setEditingRecord(record);
    setProposedStatus(firstAlternative);
    setReason('');
    setFormError(null);
  }

  async function handleSubmitCorrection(e: FormEvent) {
    e.preventDefault();
    if (!editingRecord) return;

    setFormError(null);
    if (reason.trim().length < 5) {
      setFormError('Please provide a reason of at least 5 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createCorrection({
        attendanceRecordId: editingRecord.id,
        proposedStatus,
        reason: reason.trim(),
      });
      setEditingRecord(null);
      setBanner(
        `Correction request submitted for ${res.request.studentName} (${res.request.originalStatus} → ${res.request.proposedStatus}).`
      );
      await loadData(selectedClassId, dateFilter);
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : 'Unable to submit correction request'
      );
    } finally {
      setSubmitting(false);
    }
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && editingRecord) {
        setEditingRecord(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingRecord]);

  if (error?.status === 403) {
    return <PermissionDeniedState message={error.message} />;
  }

  return (
    <div>
      <div className="section-header">
        <div>
          <h1 className="section-title">Teacher Attendance Workspace</h1>
          <p className="section-desc">
            View submitted attendance for your assigned classes and request corrections when needed.
          </p>
        </div>
      </div>

      {banner && (
        <div className="alert alert-success" role="status" aria-live="polite">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <CheckCircle2 size={18} aria-hidden="true" />
            <span>{banner}</span>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={() => setBanner(null)}
            aria-label="Dismiss confirmation"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div className="tabs" role="tablist" aria-label="Teacher views">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'attendance'}
          className="tab-btn"
          onClick={() => setActiveTab('attendance')}
        >
          Class Attendance
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'requests'}
          className="tab-btn"
          onClick={() => setActiveTab('requests')}
        >
          My Correction Requests
          <span className="tab-count">{requests.length}</span>
        </button>
      </div>

      {error ? (
        <ErrorState
          message={error.message}
          onRetry={() => void loadData(selectedClassId, dateFilter)}
        />
      ) : loading ? (
        <div className="card">Loading attendance records...</div>
      ) : activeTab === 'attendance' ? (
        <>
          <div className="toolbar card" style={{ padding: '0.9rem 1rem' }}>
            <div className="field">
              <label htmlFor="class-select">Assigned Class</label>
              <select
                id="class-select"
                className="select"
                value={selectedClassId}
                onChange={(e) => void handleClassOrDateChange(e.target.value, dateFilter)}
              >
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name} ({cls.academicYear})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="date-filter">Filter by Date</label>
              <input
                id="date-filter"
                type="date"
                className="input"
                value={dateFilter}
                onChange={(e) => void handleClassOrDateChange(selectedClassId, e.target.value)}
              />
            </div>
            {dateFilter && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void handleClassOrDateChange(selectedClassId, '')}
              >
                Clear Date
              </button>
            )}
          </div>

          {classes.length === 0 ? (
            <EmptyState
              title="No Assigned Classes"
              description="You are not currently assigned to any classes in this school."
            />
          ) : records.length === 0 ? (
            <EmptyState
              title="No Attendance Entries Found"
              description="No submitted attendance records match the selected class and date filter."
            />
          ) : (
            <>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Roll No</th>
                      <th>Student</th>
                      <th>Date</th>
                      <th>Current Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((rec) => (
                      <tr key={rec.id}>
                        <td>{rec.rollNumber}</td>
                        <td>
                          <strong>{rec.studentName}</strong>
                        </td>
                        <td>{rec.attendanceDate}</td>
                        <td>
                          <StatusBadge status={rec.status} />
                        </td>
                        <td>
                          {rec.pendingRequestId ? (
                            <StatusBadge status="PENDING" />
                          ) : (
                            <button
                              type="button"
                              className="btn btn-sm btn-secondary"
                              onClick={() => openCorrectionModal(rec)}
                            >
                              <ClipboardEdit size={15} aria-hidden="true" />
                              Request Correction
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mobile-cards">
                {records.map((rec) => (
                  <div key={rec.id} className="queue-card">
                    <div className="queue-card-head">
                      <div>
                        <strong>{rec.studentName}</strong>
                        <div style={{ fontSize: '0.82rem', color: '#475569' }}>
                          Roll {rec.rollNumber} &middot; {rec.attendanceDate}
                        </div>
                      </div>
                      <StatusBadge status={rec.status} />
                    </div>
                    {rec.pendingRequestId ? (
                      <div>
                        <StatusBadge status="PENDING" />
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => openCorrectionModal(rec)}
                      >
                        <ClipboardEdit size={15} aria-hidden="true" />
                        Request Correction
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      ) : requests.length === 0 ? (
        <EmptyState
          title="No Correction Requests Yet"
          description="Requests you submit for your assigned classes will appear here with their approval status."
        />
      ) : (
        <div className="queue-list">
          {requests.map((reqItem) => (
            <article key={reqItem.id} className="queue-card">
              <div className="queue-card-head">
                <div>
                  <strong>{reqItem.studentName}</strong> ({reqItem.rollNumber})
                  <div style={{ fontSize: '0.84rem', color: '#475569' }}>
                    {reqItem.className} &middot; {reqItem.attendanceDate}
                  </div>
                </div>
                <StatusBadge status={reqItem.status} />
              </div>

              <div className="status-compare">
                <div className="status-compare-item">
                  <span className="status-compare-label">Original</span>
                  <StatusBadge status={reqItem.originalStatus} />
                </div>
                <ArrowRight size={16} color="#64748b" aria-hidden="true" />
                <div className="status-compare-item">
                  <span className="status-compare-label">Proposed</span>
                  <StatusBadge status={reqItem.proposedStatus} />
                </div>
              </div>

              <div style={{ fontSize: '0.92rem' }}>
                <strong>Reason:</strong> {reqItem.reason}
              </div>

              {reqItem.decidedAt && (
                <div style={{ fontSize: '0.84rem', color: '#475569' }}>
                  Decided by <strong>{reqItem.decidedByName}</strong> on{' '}
                  {new Date(reqItem.decidedAt).toLocaleString()}
                  {reqItem.decisionNote ? ` — "${reqItem.decisionNote}"` : ''}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {editingRecord && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="correction-modal-title"
        >
          <div className="modal-panel">
            <div className="queue-card-head" style={{ marginBottom: '0.85rem' }}>
              <div>
                <h2 id="correction-modal-title" className="section-title" style={{ fontSize: '1.1rem' }}>
                  Request Attendance Correction
                </h2>
                <p className="section-desc">
                  {editingRecord.studentName} ({editingRecord.rollNumber}) &middot;{' '}
                  {editingRecord.className} &middot; {editingRecord.attendanceDate}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => setEditingRecord(null)}
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            {formError && (
              <div className="alert alert-error" role="alert">
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitCorrection} className="form-grid">
              <div className="status-compare">
                <div className="status-compare-item">
                  <span className="status-compare-label">Current Status</span>
                  <StatusBadge status={editingRecord.status} />
                </div>
                <ArrowRight size={16} color="#64748b" aria-hidden="true" />
                <div className="status-compare-item">
                  <span className="status-compare-label">Proposed Status</span>
                  <StatusBadge status={proposedStatus} />
                </div>
              </div>

              <div className="field">
                <label>Select Proposed Status</label>
                <div className="status-options">
                  {ATTENDANCE_STATUSES.filter((s) => s !== editingRecord.status).map((status) => (
                    <button
                      key={status}
                      type="button"
                      className="status-option-btn"
                      aria-pressed={proposedStatus === status}
                      onClick={() => setProposedStatus(status)}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label htmlFor="correction-reason">Reason for Correction</label>
                <textarea
                  id="correction-reason"
                  className="textarea"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Explain why the attendance status should be corrected (e.g., late slip received, marking error)..."
                  minLength={5}
                  maxLength={500}
                  required
                />
                <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.25rem' }}>
                  {reason.trim().length}/500 characters (minimum 5)
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingRecord(null)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Submitting...' : 'Submit Correction Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
