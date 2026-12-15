export type UserRole = 'TEACHER' | 'PRINCIPAL';

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

export type CorrectionStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type DecisionAction = 'APPROVE' | 'REJECT';

export const ATTENDANCE_STATUSES: readonly AttendanceStatus[] = [
  'PRESENT',
  'ABSENT',
  'LATE',
  'EXCUSED',
] as const;

export interface AuthenticatedUser {
  id: string;
  schoolId: string;
  schoolName: string;
  schoolCode: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface ClassSummary {
  id: string;
  schoolId: string;
  name: string;
  academicYear: string;
}

export interface AttendanceRecordView {
  id: string;
  schoolId: string;
  classId: string;
  className: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  attendanceDate: string;
  status: AttendanceStatus;
  submittedByName: string;
  submittedAt: string;
  updatedAt: string;
  pendingRequestId: string | null;
}

export interface CorrectionRequestView {
  id: string;
  schoolId: string;
  schoolName: string;
  attendanceRecordId: string;
  attendanceDate: string;
  classId: string;
  className: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  requestedById: string;
  requestedByName: string;
  requestedAt: string;
  originalStatus: AttendanceStatus;
  proposedStatus: AttendanceStatus;
  currentAttendanceStatus: AttendanceStatus;
  reason: string;
  status: CorrectionStatus;
  decidedById: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  version: number;
}

export interface AuditLogEntry {
  id: string;
  schoolId: string;
  correctionRequestId: string;
  attendanceRecordId: string;
  action: 'REQUEST_CREATED' | 'REQUEST_APPROVED' | 'REQUEST_REJECTED';
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  fromStatus: AttendanceStatus;
  toStatus: AttendanceStatus;
  note: string | null;
  createdAt: string;
}
