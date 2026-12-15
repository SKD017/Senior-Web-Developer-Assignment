import type { AttendanceStatus, CorrectionStatus } from '../types.ts';

type BadgeStatus = AttendanceStatus | CorrectionStatus;

const CLASS_MAP: Record<BadgeStatus, string> = {
  PRESENT: 'badge-present',
  ABSENT: 'badge-absent',
  LATE: 'badge-late',
  EXCUSED: 'badge-excused',
  PENDING: 'badge-pending',
  APPROVED: 'badge-approved',
  REJECTED: 'badge-rejected',
};

export function StatusBadge({ status }: { status: BadgeStatus }) {
  return (
    <span className={`status-badge ${CLASS_MAP[status]}`}>
      {status}
    </span>
  );
}
