import type { DatabaseSync } from 'node:sqlite';
import type {
  AttendanceRecordView,
  AttendanceStatus,
  AuthenticatedUser,
  ClassSummary,
} from '../../shared/types.js';
import { AppError } from '../middleware/errorHandler.js';

export function getAccessibleClasses(
  db: DatabaseSync,
  user: AuthenticatedUser
): ClassSummary[] {
  if (user.role === 'PRINCIPAL') {
    const rows = db
      .prepare(
        `SELECT id, school_id AS schoolId, name, academic_year AS academicYear
         FROM classes
         WHERE school_id = ?
         ORDER BY name ASC`
      )
      .all(user.schoolId) as unknown as ClassSummary[];
    return rows;
  }

  const rows = db
    .prepare(
      `SELECT c.id, c.school_id AS schoolId, c.name, c.academic_year AS academicYear
       FROM classes c
       JOIN class_teachers ct ON ct.class_id = c.id
       WHERE c.school_id = ? AND ct.teacher_id = ?
       ORDER BY c.name ASC`
    )
    .all(user.schoolId, user.id) as unknown as ClassSummary[];
  return rows;
}

export function assertClassAccess(
  db: DatabaseSync,
  user: AuthenticatedUser,
  classId: string
): void {
  const cls = db
    .prepare('SELECT id, school_id FROM classes WHERE id = ?')
    .get(classId) as { id: string; school_id: string } | undefined;

  if (!cls) {
    throw new AppError(404, 'CLASS_NOT_FOUND', 'Class not found');
  }

  if (cls.school_id !== user.schoolId) {
    throw new AppError(
      403,
      'FORBIDDEN_SCHOOL',
      'Access denied: this class belongs to a different school'
    );
  }

  if (user.role === 'TEACHER') {
    const assignment = db
      .prepare('SELECT 1 AS assigned FROM class_teachers WHERE class_id = ? AND teacher_id = ?')
      .get(classId, user.id) as { assigned: number } | undefined;

    if (!assignment) {
      throw new AppError(
        403,
        'FORBIDDEN_CLASS',
        'Access denied: you are not assigned to this class'
      );
    }
  }
}

export function getClassAttendance(
  db: DatabaseSync,
  user: AuthenticatedUser,
  classId: string,
  dateFilter?: string
): AttendanceRecordView[] {
  assertClassAccess(db, user, classId);

  const baseQuery = `
    SELECT ar.id,
           ar.school_id AS schoolId,
           ar.class_id AS classId,
           c.name AS className,
           ar.student_id AS studentId,
           st.name AS studentName,
           st.roll_number AS rollNumber,
           ar.attendance_date AS attendanceDate,
           ar.status,
           sub.name AS submittedByName,
           ar.submitted_at AS submittedAt,
           ar.updated_at AS updatedAt,
           (
             SELECT cr.id
             FROM attendance_correction_requests cr
             WHERE cr.attendance_record_id = ar.id AND cr.status = 'PENDING'
             LIMIT 1
           ) AS pendingRequestId
    FROM attendance_records ar
    JOIN classes c ON c.id = ar.class_id
    JOIN students st ON st.id = ar.student_id
    JOIN users sub ON sub.id = ar.submitted_by_id
    WHERE ar.school_id = ? AND ar.class_id = ?
    ${dateFilter ? 'AND ar.attendance_date = ?' : ''}
    ORDER BY ar.attendance_date DESC, st.roll_number ASC
  `;

  const rows = (
    dateFilter
      ? db.prepare(baseQuery).all(user.schoolId, classId, dateFilter)
      : db.prepare(baseQuery).all(user.schoolId, classId)
  ) as unknown as Array<
    Omit<AttendanceRecordView, 'status'> & { status: AttendanceStatus }
  >;

  return rows;
}
