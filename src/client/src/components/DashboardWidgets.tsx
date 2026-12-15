import { CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import type {
  AttendanceRecordView,
  AuthenticatedUser,
  ClassSummary,
} from '../types.ts';

export function AttendanceBreakdownBar({
  records,
  title,
}: {
  records: AttendanceRecordView[];
  title: string;
}) {
  const total = records.length;
  const counts = {
    PRESENT: records.filter((r) => r.status === 'PRESENT').length,
    EXCUSED: records.filter((r) => r.status === 'EXCUSED').length,
    LATE: records.filter((r) => r.status === 'LATE').length,
    ABSENT: records.filter((r) => r.status === 'ABSENT').length,
  };

  const pct = (n: number) => (total === 0 ? 0 : Math.round((n / total) * 100));

  return (
    <section className="card" aria-label={title}>
      <div className="queue-card-head" style={{ marginBottom: '0.65rem' }}>
        <div>
          <h2 className="section-title" style={{ fontSize: '1.02rem' }}>
            {title}
          </h2>
          <p className="section-desc" style={{ fontSize: '0.82rem' }}>
            {total} submitted attendance {total === 1 ? 'entry' : 'entries'} in scope
          </p>
        </div>
        <span style={{ fontWeight: 700, fontSize: '0.9rem', color: '#15803d' }}>
          {pct(counts.PRESENT + counts.EXCUSED)}% Present/Excused
        </span>
      </div>

      <div className="breakdown-bar" role="img" aria-label={`Present ${counts.PRESENT}, Excused ${counts.EXCUSED}, Late ${counts.LATE}, Absent ${counts.ABSENT}`}>
        {total > 0 && (
          <>
            <div
              className="breakdown-seg seg-present"
              style={{ width: `${(counts.PRESENT / total) * 100}%` }}
              title={`Present: ${counts.PRESENT}`}
            />
            <div
              className="breakdown-seg seg-excused"
              style={{ width: `${(counts.EXCUSED / total) * 100}%` }}
              title={`Excused: ${counts.EXCUSED}`}
            />
            <div
              className="breakdown-seg seg-late"
              style={{ width: `${(counts.LATE / total) * 100}%` }}
              title={`Late: ${counts.LATE}`}
            />
            <div
              className="breakdown-seg seg-absent"
              style={{ width: `${(counts.ABSENT / total) * 100}%` }}
              title={`Absent: ${counts.ABSENT}`}
            />
          </>
        )}
      </div>

      <div className="breakdown-legend">
        <span><i className="dot seg-present" /> Present ({counts.PRESENT})</span>
        <span><i className="dot seg-excused" /> Excused ({counts.EXCUSED})</span>
        <span><i className="dot seg-late" /> Late ({counts.LATE})</span>
        <span><i className="dot seg-absent" /> Absent ({counts.ABSENT})</span>
      </div>
    </section>
  );
}

export function RolePermissionsCard({
  user,
  classes,
}: {
  user: AuthenticatedUser;
  classes: ClassSummary[];
}) {
  const isPrincipal = user.role === 'PRINCIPAL';
  const allowed = isPrincipal
    ? [
        `View all classes & attendance in ${user.schoolName}`,
        'Approve or reject pending correction requests',
        'Inspect immutable audit trails for school requests',
      ]
    : [
        `View attendance for assigned classes (${classes.map((c) => c.name).join(', ') || 'None'})`,
        'Submit correction requests with reason & proposed status',
        'Track approval status & principal decision notes',
      ];

  const restricted = isPrincipal
    ? [
        'Cannot submit teacher correction requests',
        'Blocked from viewing or deciding requests from other schools',
      ]
    : [
        'Cannot approve or reject correction requests',
        'Blocked from unassigned classes and other schools',
      ];

  return (
    <section className="card" aria-label="Role and permission scope">
      <div className="queue-card-head" style={{ marginBottom: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <ShieldCheck size={18} color="#2563eb" aria-hidden="true" />
          <h2 className="section-title" style={{ fontSize: '1.02rem' }}>
            Access &amp; Permissions
          </h2>
        </div>
        <span className="role-tag">{user.role}</span>
      </div>

      <div style={{ fontSize: '0.84rem', color: '#475569', marginBottom: '0.75rem' }}>
        Tenant Scope: <strong>{user.schoolName}</strong> ({user.schoolCode})
      </div>

      <div className="perm-list">
        {allowed.map((item) => (
          <div key={item} className="perm-item perm-allow">
            <CheckCircle2 size={15} aria-hidden="true" />
            <span>{item}</span>
          </div>
        ))}
        {restricted.map((item) => (
          <div key={item} className="perm-item perm-deny">
            <Lock size={15} aria-hidden="true" />
            <span>{item}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
