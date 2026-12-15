import bcrypt from 'bcryptjs';
import type { DatabaseSync } from 'node:sqlite';
import type { AuthenticatedUser, UserRole } from '../../shared/types.js';
import { SEEDED_ACCOUNTS } from '../db/seed.js';
import { AppError } from '../middleware/errorHandler.js';

export function authenticateUser(
  db: DatabaseSync,
  email: string,
  password: string
): AuthenticatedUser {
  const normalizedEmail = email.trim().toLowerCase();
  const row = db
    .prepare(
      `SELECT u.id, u.school_id, s.name AS school_name, s.code AS school_code,
              u.name, u.email, u.password_hash, u.role
       FROM users u
       JOIN schools s ON s.id = u.school_id
       WHERE lower(u.email) = ?`
    )
    .get(normalizedEmail) as
    | {
        id: string;
        school_id: string;
        school_name: string;
        school_code: string;
        name: string;
        email: string;
        password_hash: string;
        role: UserRole;
      }
    | undefined;

  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  return {
    id: row.id,
    schoolId: row.school_id,
    schoolName: row.school_name,
    schoolCode: row.school_code,
    name: row.name,
    email: row.email,
    role: row.role,
  };
}

export function listDemoAccounts() {
  return SEEDED_ACCOUNTS.map(({ school, role, name, email, classes }) => ({
    school,
    role,
    name,
    email,
    classes,
  }));
}
