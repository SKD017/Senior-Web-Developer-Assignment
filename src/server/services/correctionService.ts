import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type {
  AttendanceStatus,
  AuditLogEntry,
  AuthenticatedUser,
  CorrectionRequestView,
  CorrectionStatus,
  DecisionAction,
} from '../../shared/types.js';
import { runInImmediateTransaction } from '../db/connection.js';
import { AppError } from '../middleware/errorHandler.js';

const CORRECTION_SELECT = `
  SELECT cr.id,
         cr.school_id AS schoolId,
         s.name AS schoolName,
         cr.attendance_record_id AS attendanceRecordId,
         ar.attendance_date AS attendanceDate,
         cr.class_id AS classId,
         c.name AS className,
         cr.student_id AS studentId,
         st.name AS studentName,
         st.roll_number AS rollNumber,
         cr.requested_by_id AS requestedById,
         reqUser.name AS requestedByName,
         cr.requested_at AS requestedAt,
         cr.original_status AS originalStatus,
         cr.proposed_status AS proposedStatus,
         ar.status AS currentAttendanceStatus,
         cr.reason,
         cr.status,
         cr.decided_by_id AS decidedById,
         decUser.name AS decidedByName,
         cr.decided_at AS decidedAt,
         cr.decision_note AS decisionNote,
         cr.version
  FROM attendance_correction_requests cr
  JOIN schools s ON s.id = cr.school_id
  JOIN attendance_records ar ON ar.id = cr.attendance_record_id
  JOIN classes c ON c.id = cr.class_id
  JOIN students st ON st.id = cr.student_id
  JOIN users reqUser ON reqUser.id = cr.requested_by_id
  LEFT JOIN users decUser ON decUser.id = cr.decided_by_id
`;

function getCorrectionByIdUnscoped(
  db: DatabaseSync,
  requestId: string
): CorrectionRequestView | undefined {
  return db
    .prepare(`${CORRECTION_SELECT} WHERE cr.id = ?`)
    .get(requestId) as CorrectionRequestView | undefined;
}

export function createCorrectionRequest(
  db: DatabaseSync,
  user: AuthenticatedUser,
  input: {
    attendanceRecordId: string;
    proposedStatus: AttendanceStatus;
    reason: string;
  }
): CorrectionRequestView {
  if (user.role !== 'TEACHER') {
    throw new AppError(
      403,
      'FORBIDDEN_ROLE',
      'Only teachers can submit attendance correction requests'
    );
  }

  const trimmedReason = input.reason.trim();

  return runInImmediateTransaction(db, () => {
    const record = db
      .prepare(
        `SELECT id, school_id, class_id, student_id, status
         FROM attendance_records
         WHERE id = ?`
      )
      .get(input.attendanceRecordId) as
      | {
          id: string;
          school_id: string;
          class_id: string;
          student_id: string;
          status: AttendanceStatus;
        }
      | undefined;

    if (!record) {
      throw new AppError(404, 'ATTENDANCE_NOT_FOUND', 'Attendance entry not found');
    }

    if (record.school_id !== user.schoolId) {
      throw new AppError(
        403,
        'FORBIDDEN_SCHOOL',
        'Access denied: attendance entry belongs to a different school'
      );
    }

    const assigned = db
      .prepare('SELECT 1 AS ok FROM class_teachers WHERE class_id = ? AND teacher_id = ?')
      .get(record.class_id, user.id) as { ok: number } | undefined;

    if (!assigned) {
      throw new AppError(
        403,
        'FORBIDDEN_CLASS',
        'Access denied: you are not assigned to the class for this attendance entry'
      );
    }

    if (record.status === input.proposedStatus) {
      throw new AppError(
        400,
        'SAME_STATUS',
        `Proposed status (${input.proposedStatus}) must be different from current status (${record.status})`
      );
    }

    const existingPending = db
      .prepare(
        `SELECT id FROM attendance_correction_requests
         WHERE attendance_record_id = ? AND status = 'PENDING'`
      )
      .get(record.id) as { id: string } | undefined;

    if (existingPending) {
      throw new AppError(
        409,
        'PENDING_REQUEST_EXISTS',
        'A pending correction request already exists for this attendance entry'
      );
    }

    const requestId = `req-${crypto.randomUUID()}`;
    const auditId = `aud-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO attendance_correction_requests
       (id, school_id, attendance_record_id, class_id, student_id, requested_by_id,
        requested_at, original_status, proposed_status, reason, status, version)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 1)`
    ).run(
      requestId,
      user.schoolId,
      record.id,
      record.class_id,
      record.student_id,
      user.id,
      now,
      record.status,
      input.proposedStatus,
      trimmedReason
    );

    db.prepare(
      `INSERT INTO attendance_audit_logs
       (id, school_id, correction_request_id, attendance_record_id, action,
        actor_id, actor_role, from_status, to_status, note, created_at)
       VALUES (?, ?, ?, ?, 'REQUEST_CREATED', ?, 'TEACHER', ?, ?, ?, ?)`
    ).run(
      auditId,
      user.schoolId,
      requestId,
      record.id,
      user.id,
      record.status,
      input.proposedStatus,
      trimmedReason,
      now
    );

    const created = getCorrectionByIdUnscoped(db, requestId);
    if (!created) {
      throw new Error('Failed to load created correction request');
    }
    return created;
  });
}

export function listCorrectionRequests(
  db: DatabaseSync,
  user: AuthenticatedUser,
  statusFilter?: CorrectionStatus
): CorrectionRequestView[] {
  const clauses: string[] = ['cr.school_id = ?'];
  const params: string[] = [user.schoolId];

  if (user.role === 'TEACHER') {
    clauses.push(
      'cr.class_id IN (SELECT class_id FROM class_teachers WHERE teacher_id = ?)'
    );
    params.push(user.id);
  }

  if (statusFilter) {
    clauses.push('cr.status = ?');
    params.push(statusFilter);
  }

  const sql = `
    ${CORRECTION_SELECT}
    WHERE ${clauses.join(' AND ')}
    ORDER BY
      CASE cr.status WHEN 'PENDING' THEN 0 ELSE 1 END ASC,
      cr.requested_at DESC
  `;

  return db.prepare(sql).all(...params) as unknown as CorrectionRequestView[];
}

export function getCorrectionWithAudit(
  db: DatabaseSync,
  user: AuthenticatedUser,
  requestId: string
): { request: CorrectionRequestView; auditTrail: AuditLogEntry[] } {
  const request = getCorrectionByIdUnscoped(db, requestId);
  if (!request) {
    throw new AppError(404, 'REQUEST_NOT_FOUND', 'Correction request not found');
  }

  if (request.schoolId !== user.schoolId) {
    throw new AppError(
      403,
      'FORBIDDEN_SCHOOL',
      'Access denied: correction request belongs to a different school'
    );
  }

  if (user.role === 'TEACHER') {
    const assigned = db
      .prepare('SELECT 1 AS ok FROM class_teachers WHERE class_id = ? AND teacher_id = ?')
      .get(request.classId, user.id) as { ok: number } | undefined;
    if (!assigned) {
      throw new AppError(
        403,
        'FORBIDDEN_CLASS',
        'Access denied: you are not assigned to this class'
      );
    }
  }

  const auditTrail = db
    .prepare(
      `SELECT al.id,
              al.school_id AS schoolId,
              al.correction_request_id AS correctionRequestId,
              al.attendance_record_id AS attendanceRecordId,
              al.action,
              al.actor_id AS actorId,
              u.name AS actorName,
              al.actor_role AS actorRole,
              al.from_status AS fromStatus,
              al.to_status AS toStatus,
              al.note,
              al.created_at AS createdAt
       FROM attendance_audit_logs al
       JOIN users u ON u.id = al.actor_id
       WHERE al.correction_request_id = ? AND al.school_id = ?
       ORDER BY al.created_at ASC`
    )
    .all(requestId, user.schoolId) as unknown as AuditLogEntry[];

  return { request, auditTrail };
}

export function decideCorrectionRequest(
  db: DatabaseSync,
  user: AuthenticatedUser,
  requestId: string,
  input: { action: DecisionAction; decisionNote?: string }
): { request: CorrectionRequestView; attendanceUpdated: boolean } {
  if (user.role !== 'PRINCIPAL') {
    throw new AppError(
      403,
      'FORBIDDEN_ROLE',
      'Only principals can approve or reject correction requests'
    );
  }

  const trimmedNote = input.decisionNote?.trim() || null;

  return runInImmediateTransaction(db, () => {
    const existing = db
      .prepare(
        `SELECT id, school_id, attendance_record_id, original_status, proposed_status, status
         FROM attendance_correction_requests
         WHERE id = ?`
      )
      .get(requestId) as
      | {
          id: string;
          school_id: string;
          attendance_record_id: string;
          original_status: AttendanceStatus;
          proposed_status: AttendanceStatus;
          status: CorrectionStatus;
        }
      | undefined;

    if (!existing) {
      throw new AppError(404, 'REQUEST_NOT_FOUND', 'Correction request not found');
    }

    if (existing.school_id !== user.schoolId) {
      throw new AppError(
        403,
        'FORBIDDEN_SCHOOL',
        'Access denied: cannot decide correction requests for another school'
      );
    }

    const nextStatus: CorrectionStatus =
      input.action === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    const now = new Date().toISOString();

    // Atomic conditional update ensures repeated or competing decisions
    // leave exactly one final outcome and one decision audit record.
    const updateResult = db
      .prepare(
        `UPDATE attendance_correction_requests
         SET status = ?,
             decided_by_id = ?,
             decided_at = ?,
             decision_note = ?,
             version = version + 1
         WHERE id = ? AND school_id = ? AND status = 'PENDING'`
      )
      .run(nextStatus, user.id, now, trimmedNote, requestId, user.schoolId);

    if (updateResult.changes === 0) {
      throw new AppError(
        409,
        'ALREADY_DECIDED',
        `This correction request has already been decided (${existing.status}) and cannot be modified`
      );
    }

    const auditAction =
      input.action === 'APPROVE' ? 'REQUEST_APPROVED' : 'REQUEST_REJECTED';
    const toStatus =
      input.action === 'APPROVE' ? existing.proposed_status : existing.original_status;

    db.prepare(
      `INSERT INTO attendance_audit_logs
       (id, school_id, correction_request_id, attendance_record_id, action,
        actor_id, actor_role, from_status, to_status, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'PRINCIPAL', ?, ?, ?, ?)`
    ).run(
      `aud-${crypto.randomUUID()}`,
      user.schoolId,
      requestId,
      existing.attendance_record_id,
      auditAction,
      user.id,
      existing.original_status,
      toStatus,
      trimmedNote,
      now
    );

    let attendanceUpdated = false;
    if (input.action === 'APPROVE') {
      db.prepare(
        `UPDATE attendance_records
         SET status = ?, updated_at = ?
         WHERE id = ? AND school_id = ?`
      ).run(existing.proposed_status, now, existing.attendance_record_id, user.schoolId);
      attendanceUpdated = true;
    }

    const updated = getCorrectionByIdUnscoped(db, requestId);
    if (!updated) {
      throw new Error('Failed to load updated correction request');
    }

    return { request: updated, attendanceUpdated };
  });
}
