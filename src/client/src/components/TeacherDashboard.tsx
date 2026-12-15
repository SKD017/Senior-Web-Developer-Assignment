import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardEdit,
  Clock,
  LayoutDashboard,
  Search,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api.ts';
import {
  ATTENDANCE_STATUSES,
  ApiError,
  type AttendanceRecordView,
  type AttendanceStatus,
  type AuthenticatedUser,
  type ClassSummary,
  type CorrectionRequestView,
} from '../types.ts';
import { AttendanceBreakdownBar, RolePermissionsCard } from './DashboardWidgets.tsx';
import { EmptyState, ErrorState, PermissionDeniedState } from './StateViews.tsx';
import { StatusBadge } from './StatusBadge.tsx';
import { ToastBanner, type ToastMessage } from './ToastBanner.tsx';

const REASON_TEMPLATES = [
  'School bus arrived late; student checked in at front desk.',
  'Signed medical/parent note received.',
  'Marked absent in error during morning roll call.',
  'Student was at the nurse/counselor office.',
];

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function TeacherDashboard({ user }: { user: AuthenticatedUser }) {
  const [activeTab, setActiveTab] = useState<'overview' | 'attendance' | 'requests'>('overview');
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AttendanceStatus>('ALL');
  const [records, setRecords] = useState<AttendanceRecordView[]>([]);
  const [requests, setRequests] = useState<CorrectionRequestView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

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
      setToast({
        id: Date.now(),
        type: 'success',
        message: `Correction request submitted for ${res.request.studentName} (${res.request.originalStatus} → ${res.request.proposedStatus}).`,
      });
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

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredRecords = records.filter((rec) => {
    if (statusFilter !== 'ALL' && rec.status !== statusFilter) return false;
    if (
      normalizedQuery &&
      !rec.studentName.toLowerCase().includes(normalizedQuery) &&
      !rec.rollNumber.toLowerCase().includes(normalizedQuery)
    ) {
      return false;
    }
    return true;
  });

  const pendingCount = requests.filter((r) => r.status === 'PENDING').length;
  const presentOrExcusedCount = records.filter(
    (r) => r.status === 'PRESENT' || r.status === 'EXCUSED'
  ).length;

  function renderAttendanceSection() {
    return (
      <>
        <div className="card" style={{ marginBottom: '1rem', padding: '1rem' }}>
          <div className="toolbar" style={{ marginBottom: '0.75rem' }}>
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
            <div className="field">
              <label htmlFor="student-search">Search Student</label>
              <div className="search-wrap">
                <Search size={16} className="search-icon" aria-hidden="true" />
                <input
                  id="student-search"
                  type="search"
                  className="input search-input"
                  placeholder="Name or roll number..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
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

          <div className="chip-row" aria-label="Filter by attendance status">
            {(['ALL', ...ATTENDANCE_STATUSES] as const).map((status) => (
              <button
                key={status}
                type="button"
                className="chip-btn"
                aria-pressed={statusFilter === status}
                onClick={() => setStatusFilter(status)}
              >
                {status === 'ALL' ? 'All Statuses' : status}
              </button>
            ))}
          </div>
        </div>

        {classes.length === 0 ? (
          <EmptyState
            title="No Assigned Classes"
            description="You are not currently assigned to any classes in this school."
          />
        ) : filteredRecords.length === 0 ? (
          <EmptyState
            title="No Matching Attendance Entries"
            description="No submitted attendance records match your current class, date, or search filters."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Roll No</th>
                    <th>Date</th>
                    <th>Current Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecords.map((rec) => (
                    <tr key={rec.id}>
                      <td>
                        <div className="student-cell">
                          <span className="avatar" aria-hidden="true">
                            {getInitials(rec.studentName)}
                          </span>
                          <strong>{rec.studentName}</strong>
                        </div>
                      </td>
                      <td>{rec.rollNumber}</td>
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
              {filteredRecords.map((rec) => (
                <div key={rec.id} className="queue-card">
                  <div className="queue-card-head">
                    <div className="student-cell">
                      <span className="avatar" aria-hidden="true">
                        {getInitials(rec.studentName)}
                      </span>
                      <div>
                        <strong>{rec.studentName}</strong>
                        <div style={{ fontSize: '0.82rem', color: '#475569' }}>
                          Roll {rec.rollNumber} &middot; {rec.attendanceDate}
                        </div>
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
    );
  }

  function renderRequestsList(items: CorrectionRequestView[]) {
    if (items.length === 0) {
      return (
        <EmptyState
          title="No Correction Requests Yet"
          description="Requests you submit for your assigned classes will appear here with their approval status."
        />
      );
    }

    return (
      <div className="queue-list">
        {items.map((reqItem) => (
          <article key={reqItem.id} className="queue-card">
            <div className="queue-card-head">
              <div className="student-cell">
                <span className="avatar" aria-hidden="true">
                  {getInitials(reqItem.studentName)}
                </span>
                <div>
                  <strong>{reqItem.studentName}</strong> ({reqItem.rollNumber})
                  <div style={{ fontSize: '0.84rem', color: '#475569' }}>
                    {reqItem.className} &middot; {reqItem.attendanceDate}
                  </div>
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
    );
  }

  return (
    <div>
      <div className="section-header">
        <div>
          <h1 className="section-title">Teacher Dashboard</h1>
          <p className="section-desc">
            Unified workspace for <strong>{user.name}</strong> &middot; {user.schoolName}
          </p>
        </div>
      </div>

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-icon kpi-icon-blue" aria-hidden="true">
            <BookOpen size={20} />
          </div>
          <div>
            <div className="kpi-value">{classes.length}</div>
            <div className="kpi-label">Assigned Classes</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon kpi-icon-blue" aria-hidden="true">
            <Users size={20} />
          </div>
          <div>
            <div className="kpi-value">{records.length}</div>
            <div className="kpi-label">Attendance Entries</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon kpi-icon-green" aria-hidden="true">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <div className="kpi-value">{presentOrExcusedCount}</div>
            <div className="kpi-label">Present / Excused</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon kpi-icon-amber" aria-hidden="true">
            <Clock size={20} />
          </div>
          <div>
            <div className="kpi-value">{pendingCount}</div>
            <div className="kpi-label">Pending Requests</div>
          </div>
        </div>
      </div>

      <div className="tabs" role="tablist" aria-label="Teacher views">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'overview'}
          className="tab-btn"
          onClick={() => setActiveTab('overview')}
        >
          <LayoutDashboard size={15} aria-hidden="true" />
          Overview
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'attendance'}
          className="tab-btn"
          onClick={() => setActiveTab('attendance')}
        >
          Class Attendance
          <span className="tab-count">{records.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'requests'}
          className="tab-btn"
          onClick={() => setActiveTab('requests')}
        >
          My Requests
          <span className="tab-count">{requests.length}</span>
        </button>
      </div>

      {error ? (
        <ErrorState
          message={error.message}
          onRetry={() => void loadData(selectedClassId, dateFilter)}
        />
      ) : loading ? (
        <div className="card">Loading teacher dashboard...</div>
      ) : activeTab === 'overview' ? (
        <div className="dashboard-grid">
          <div className="dashboard-col">
            <AttendanceBreakdownBar
              records={records}
              title={`Class Attendance Breakdown${classes[0] ? ` — ${classes.find((c) => c.id === selectedClassId)?.name || classes[0].name}` : ''}`}
            />
            {renderAttendanceSection()}
          </div>
          <div className="dashboard-col">
            <RolePermissionsCard user={user} classes={classes} />
            <section className="card" aria-label="Recent correction requests">
              <div className="queue-card-head" style={{ marginBottom: '0.75rem' }}>
                <h2 className="section-title" style={{ fontSize: '1.02rem' }}>
                  Recent Correction Requests
                </h2>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={() => setActiveTab('requests')}
                >
                  View All ({requests.length})
                </button>
              </div>
              {renderRequestsList(requests.slice(0, 3))}
            </section>
          </div>
        </div>
      ) : activeTab === 'attendance' ? (
        renderAttendanceSection()
      ) : (
        renderRequestsList(requests)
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
                <h2 id="correction-modal-title" className="section-title" style={{ fontSize: '1.15rem' }}>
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
                <label>Quick Reason Templates (optional)</label>
                <div className="chip-row">
                  {REASON_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl}
                      type="button"
                      className="chip-btn"
                      aria-pressed={reason === tpl}
                      onClick={() => setReason(tpl)}
                    >
                      {tpl.split(';')[0]}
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
                  placeholder="Explain why the attendance status should be corrected..."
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
