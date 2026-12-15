import { DatabaseSync } from 'node:sqlite';

export function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schools (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('TEACHER', 'PRINCIPAL')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS classes (
      id TEXT PRIMARY KEY,
      school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      academic_year TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(school_id, name, academic_year)
    );

    CREATE TABLE IF NOT EXISTS class_teachers (
      class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (class_id, teacher_id)
    );

    CREATE TABLE IF NOT EXISTS students (
      id TEXT PRIMARY KEY,
      school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      roll_number TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(class_id, roll_number)
    );

    CREATE TABLE IF NOT EXISTS attendance_records (
      id TEXT PRIMARY KEY,
      school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      attendance_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED')),
      submitted_by_id TEXT NOT NULL REFERENCES users(id),
      submitted_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(student_id, attendance_date)
    );

    CREATE TABLE IF NOT EXISTS attendance_correction_requests (
      id TEXT PRIMARY KEY,
      school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      attendance_record_id TEXT NOT NULL REFERENCES attendance_records(id) ON DELETE CASCADE,
      class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      requested_by_id TEXT NOT NULL REFERENCES users(id),
      requested_at TEXT NOT NULL,
      original_status TEXT NOT NULL CHECK (original_status IN ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED')),
      proposed_status TEXT NOT NULL CHECK (proposed_status IN ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED')),
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
      decided_by_id TEXT REFERENCES users(id),
      decided_at TEXT,
      decision_note TEXT,
      version INTEGER NOT NULL DEFAULT 1
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_one_pending_per_attendance
      ON attendance_correction_requests(attendance_record_id)
      WHERE status = 'PENDING';

    CREATE INDEX IF NOT EXISTS idx_corrections_school_status
      ON attendance_correction_requests(school_id, status, requested_at DESC);

    CREATE TABLE IF NOT EXISTS attendance_audit_logs (
      id TEXT PRIMARY KEY,
      school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      correction_request_id TEXT NOT NULL REFERENCES attendance_correction_requests(id) ON DELETE CASCADE,
      attendance_record_id TEXT NOT NULL REFERENCES attendance_records(id) ON DELETE CASCADE,
      action TEXT NOT NULL CHECK (action IN ('REQUEST_CREATED', 'REQUEST_APPROVED', 'REQUEST_REJECTED')),
      actor_id TEXT NOT NULL REFERENCES users(id),
      actor_role TEXT NOT NULL CHECK (actor_role IN ('TEACHER', 'PRINCIPAL')),
      from_status TEXT NOT NULL,
      to_status TEXT NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_audit_correction
      ON attendance_audit_logs(correction_request_id, created_at ASC);
  `);
}
