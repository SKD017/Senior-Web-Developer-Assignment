import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import {
  getAccessibleClasses,
  getClassAttendance,
} from '../services/attendanceService.js';

const dateQuerySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
  .optional();

export function createAttendanceRouter(db: DatabaseSync): Router {
  const router = Router();
  const auth = requireAuth(db);

  router.get('/classes', auth, (req, res, next) => {
    try {
      const classes = getAccessibleClasses(db, req.user!);
      res.json({ classes });
    } catch (err) {
      next(err);
    }
  });

  router.get('/classes/:classId/attendance', auth, (req, res, next) => {
    try {
      const dateFilter = dateQuerySchema.parse(
        typeof req.query.date === 'string' && req.query.date.length > 0
          ? req.query.date
          : undefined
      );
      const records = getClassAttendance(
        db,
        req.user!,
        String(req.params.classId),
        dateFilter
      );
      res.json({ records });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
