import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { DatabaseSync } from 'node:sqlite';
import type { AuthenticatedUser, UserRole } from '../../shared/types.js';
import { config } from '../config.js';
import { AppError } from './errorHandler.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

interface JwtPayload {
  sub: string;
  schoolId: string;
  role: UserRole;
}

export function signAuthToken(user: AuthenticatedUser): string {
  const payload: JwtPayload = {
    sub: user.id,
    schoolId: user.schoolId,
    role: user.role,
  };
  return jwt.sign(payload, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim();
  }
  const cookieToken = req.cookies?.[config.cookieName];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  return null;
}

export function requireAuth(db: DatabaseSync) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const token = extractToken(req);
    if (!token) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required'));
      return;
    }

    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(token, config.jwtSecret) as JwtPayload;
    } catch {
      next(new AppError(401, 'INVALID_TOKEN', 'Invalid or expired authentication token'));
      return;
    }

    const row = db
      .prepare(
        `SELECT u.id, u.school_id, s.name AS school_name, s.code AS school_code,
                u.name, u.email, u.role
         FROM users u
         JOIN schools s ON s.id = u.school_id
         WHERE u.id = ?`
      )
      .get(decoded.sub) as
      | {
          id: string;
          school_id: string;
          school_name: string;
          school_code: string;
          name: string;
          email: string;
          role: UserRole;
        }
      | undefined;

    if (!row) {
      next(new AppError(401, 'USER_NOT_FOUND', 'Authenticated user no longer exists'));
      return;
    }

    req.user = {
      id: row.id,
      schoolId: row.school_id,
      schoolName: row.school_name,
      schoolCode: row.school_code,
      name: row.name,
      email: row.email,
      role: row.role,
    };

    next();
  };
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          'FORBIDDEN_ROLE',
          `Access denied: this action requires role ${allowedRoles.join(' or ')}`
        )
      );
      return;
    }
    next();
  };
}
