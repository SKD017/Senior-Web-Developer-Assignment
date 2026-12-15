import bcrypt from 'bcryptjs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { createDatabase, runInImmediateTransaction } from './connection.js';
import { initializeSchema } from './schema.js';

export const DEMO_PASSWORD = 'Password123!';

export const SEEDED_ACCOUNTS = [
  {
    school: 'Oakridge Academy',
    role: 'PRINCIPAL' as const,
    name: 'Priya Sharma',
    email: 'principal.oakridge@schoolerp.test',
    password: DEMO_PASSWORD,
    classes: 'All Oakridge classes',
  },
  {
    school: 'Oakridge Academy',
    role: 'TEACHER' as const,
    name: 'Aarav Mehta',
    email: 'teacher.oak.5a@schoolerp.test',
    password: DEMO_PASSWORD,
    classes: 'Grade 5-A',
  },
  {
    school: 'Oakridge Academy',
    role: 'TEACHER' as const,
    name: 'Neha Kapoor',
    email: 'teacher.oak.5b@schoolerp.test',
    password: DEMO_PASSWORD,
    classes: 'Grade 5-B',
  },
  {
    school: 'Riverview High',
    role: 'PRINCIPAL' as const,
    name: 'David Chen',
    email: 'principal.riverview@schoolerp.test',
    password: DEMO_PASSWORD,
    classes: 'All Riverview classes',
  },
  {
    school: 'Riverview High',
    role: 'TEACHER' as const,
    name: 'Elena Rostova',
    email: 'teacher.riv.6a@schoolerp.test',
    password: DEMO_PASSWORD,
    classes: 'Grade 6-A',
  },
];

export function seedDatabase(db: DatabaseSync): void {
  initializeSchema(db);

  const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, 8);
  const now = '2026-12-15T08:30:00.000Z';

  runInImmediateTransaction(db, () => {
    db.exec(`
      DELETE FROM attendance_audit_logs;
      DELETE FROM attendance_correction_requests;
      DELETE FROM attendance_records;
      DELETE FROM students;
      DELETE FROM class_teachers;
      DELETE FROM classes;
      DELETE FROM users;
      DELETE FROM schools;
    `);

    const insertSchool = db.prepare(
      'INSERT INTO schools (id, name, code, created_at) VALUES (?, ?, ?, ?)'
    );
    insertSchool.run('school-oakridge', 'Oakridge Academy', 'OAK', now);
    insertSchool.run('school-riverview', 'Riverview High', 'RIV', now);

    const insertUser = db.prepare(
      'INSERT INTO users (id, school_id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    insertUser.run(
      'user-oak-principal',
      'school-oakridge',
      'Priya Sharma',
      'principal.oakridge@schoolerp.test',
      passwordHash,
      'PRINCIPAL',
      now
    );
    insertUser.run(
      'user-oak-t1',
      'school-oakridge',
      'Aarav Mehta',
      'teacher.oak.5a@schoolerp.test',
      passwordHash,
      'TEACHER',
      now
    );
    insertUser.run(
      'user-oak-t2',
      'school-oakridge',
      'Neha Kapoor',
      'teacher.oak.5b@schoolerp.test',
      passwordHash,
      'TEACHER',
      now
    );
    insertUser.run(
      'user-riv-principal',
      'school-riverview',
      'David Chen',
      'principal.riverview@schoolerp.test',
      passwordHash,
      'PRINCIPAL',
      now
    );
    insertUser.run(
      'user-riv-t1',
      'school-riverview',
      'Elena Rostova',
      'teacher.riv.6a@schoolerp.test',
      passwordHash,
      'TEACHER',
      now
    );

    const insertClass = db.prepare(
      'INSERT INTO classes (id, school_id, name, academic_year, created_at) VALUES (?, ?, ?, ?, ?)'
    );
    insertClass.run('class-oak-5a', 'school-oakridge', 'Grade 5-A', '2026-2027', now);
    insertClass.run('class-oak-5b', 'school-oakridge', 'Grade 5-B', '2026-2027', now);
    insertClass.run('class-riv-6a', 'school-riverview', 'Grade 6-A', '2026-2027', now);

    const insertClassTeacher = db.prepare(
      'INSERT INTO class_teachers (class_id, teacher_id) VALUES (?, ?)'
    );
    insertClassTeacher.run('class-oak-5a', 'user-oak-t1');
    insertClassTeacher.run('class-oak-5b', 'user-oak-t2');
    insertClassTeacher.run('class-riv-6a', 'user-riv-t1');

    const insertStudent = db.prepare(
      'INSERT INTO students (id, school_id, class_id, roll_number, name, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertStudent.run('stu-oak-1', 'school-oakridge', 'class-oak-5a', '5A-01', 'Maya Lin', now);
    insertStudent.run('stu-oak-2', 'school-oakridge', 'class-oak-5a', '5A-02', "Liam O'Connor", now);
    insertStudent.run('stu-oak-3', 'school-oakridge', 'class-oak-5a', '5A-03', 'Zara Patel', now);
    insertStudent.run('stu-oak-4', 'school-oakridge', 'class-oak-5a', '5A-04', 'Noah Kim', now);
    insertStudent.run('stu-oak-5', 'school-oakridge', 'class-oak-5b', '5B-01', 'Ethan Brooks', now);
    insertStudent.run('stu-oak-6', 'school-oakridge', 'class-oak-5b', '5B-02', 'Sofia Alvarez', now);

    insertStudent.run('stu-riv-1', 'school-riverview', 'class-riv-6a', '6A-01', 'Lucas Vance', now);
    insertStudent.run('stu-riv-2', 'school-riverview', 'class-riv-6a', '6A-02', 'Chloe Nguyen', now);
    insertStudent.run('stu-riv-3', 'school-riverview', 'class-riv-6a', '6A-03', 'Omar Hassan', now);

    const insertAttendance = db.prepare(
      `INSERT INTO attendance_records
       (id, school_id, class_id, student_id, attendance_date, status, submitted_by_id, submitted_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    // Oakridge 5-A
    insertAttendance.run('att-oak-1', 'school-oakridge', 'class-oak-5a', 'stu-oak-1', '2026-12-14', 'ABSENT', 'user-oak-t1', '2026-12-14T09:05:00.000Z', '2026-12-14T09:05:00.000Z');
    insertAttendance.run('att-oak-2', 'school-oakridge', 'class-oak-5a', 'stu-oak-2', '2026-12-14', 'LATE', 'user-oak-t1', '2026-12-14T09:05:00.000Z', '2026-12-14T09:05:00.000Z');
    insertAttendance.run('att-oak-3', 'school-oakridge', 'class-oak-5a', 'stu-oak-3', '2026-12-14', 'PRESENT', 'user-oak-t1', '2026-12-14T09:05:00.000Z', '2026-12-14T09:05:00.000Z');
    insertAttendance.run('att-oak-4', 'school-oakridge', 'class-oak-5a', 'stu-oak-4', '2026-12-15', 'ABSENT', 'user-oak-t1', '2026-12-15T09:00:00.000Z', '2026-12-15T09:00:00.000Z');
    // Oakridge 5-B
    insertAttendance.run('att-oak-5', 'school-oakridge', 'class-oak-5b', 'stu-oak-5', '2026-12-14', 'ABSENT', 'user-oak-t2', '2026-12-14T09:10:00.000Z', '2026-12-14T09:10:00.000Z');
    insertAttendance.run('att-oak-6', 'school-oakridge', 'class-oak-5b', 'stu-oak-6', '2026-12-15', 'PRESENT', 'user-oak-t2', '2026-12-15T09:10:00.000Z', '2026-12-15T09:10:00.000Z');
    // Riverview 6-A
    insertAttendance.run('att-riv-1', 'school-riverview', 'class-riv-6a', 'stu-riv-1', '2026-12-14', 'ABSENT', 'user-riv-t1', '2026-12-14T08:55:00.000Z', '2026-12-14T08:55:00.000Z');
    insertAttendance.run('att-riv-2', 'school-riverview', 'class-riv-6a', 'stu-riv-2', '2026-12-15', 'LATE', 'user-riv-t1', '2026-12-15T08:55:00.000Z', '2026-12-15T08:55:00.000Z');
    insertAttendance.run('att-riv-3', 'school-riverview', 'class-riv-6a', 'stu-riv-3', '2026-12-15', 'PRESENT', 'user-riv-t1', '2026-12-15T08:55:00.000Z', '2026-12-15T08:55:00.000Z');

    const insertReq = db.prepare(
      `INSERT INTO attendance_correction_requests
       (id, school_id, attendance_record_id, class_id, student_id, requested_by_id, requested_at, original_status, proposed_status, reason, status, version)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 1)`
    );
    const insertAudit = db.prepare(
      `INSERT INTO attendance_audit_logs
       (id, school_id, correction_request_id, attendance_record_id, action, actor_id, actor_role, from_status, to_status, note, created_at)
       VALUES (?, ?, ?, ?, 'REQUEST_CREATED', ?, 'TEACHER', ?, ?, ?, ?)`
    );

    insertReq.run(
      'req-oak-1',
      'school-oakridge',
      'att-oak-1',
      'class-oak-5a',
      'stu-oak-1',
      'user-oak-t1',
      '2026-12-14T11:20:00.000Z',
      'ABSENT',
      'LATE',
      'Parent submitted late bus slip at front office after morning roll call.',
    );
    insertAudit.run(
      'aud-oak-1',
      'school-oakridge',
      'req-oak-1',
      'att-oak-1',
      'user-oak-t1',
      'ABSENT',
      'LATE',
      'Parent submitted late bus slip at front office after morning roll call.',
      '2026-12-14T11:20:00.000Z',
    );

    insertReq.run(
      'req-oak-2',
      'school-oakridge',
      'att-oak-5',
      'class-oak-5b',
      'stu-oak-5',
      'user-oak-t2',
      '2026-12-14T12:05:00.000Z',
      'ABSENT',
      'EXCUSED',
      'Signed medical note uploaded by parent for dental appointment.',
    );
    insertAudit.run(
      'aud-oak-2',
      'school-oakridge',
      'req-oak-2',
      'att-oak-5',
      'user-oak-t2',
      'ABSENT',
      'EXCUSED',
      'Signed medical note uploaded by parent for dental appointment.',
      '2026-12-14T12:05:00.000Z',
    );

    insertReq.run(
      'req-riv-1',
      'school-riverview',
      'att-riv-1',
      'class-riv-6a',
      'stu-riv-1',
      'user-riv-t1',
      '2026-12-14T10:15:00.000Z',
      'ABSENT',
      'PRESENT',
      'Student was at the nurse office during morning homeroom attendance.',
    );
    insertAudit.run(
      'aud-riv-1',
      'school-riverview',
      'req-riv-1',
      'att-riv-1',
      'user-riv-t1',
      'ABSENT',
      'PRESENT',
      'Student was at the nurse office during morning homeroom attendance.',
      '2026-12-14T10:15:00.000Z',
    );
  });
}

export function seedIfEmpty(db: DatabaseSync): void {
  initializeSchema(db);
  const row = db.prepare('SELECT COUNT(*) as count FROM schools').get() as { count: number };
  if (row.count === 0) {
    seedDatabase(db);
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const db = createDatabase();
  seedDatabase(db);
  console.log('Database seeded successfully with 2 schools, 5 users, 3 classes, 9 students, and 3 sample pending requests.');
  db.close();
}
