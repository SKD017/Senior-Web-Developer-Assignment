import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import type { CorrectionStatus } from '../../shared/types.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  createCorrectionRequest,
  decideCorrectionRequest,
  getCorrectionWithAudit,
  listCorrectionRequests,
} from '../services/correctionService.js';

const createCorrectionSchema = z.object({
  attendanceRecordId: z.string().min(1, 'attendanceRecordId is required'),
  proposedStatus: z.enum(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']),
  reason: z
    .string()
    .trim()
    .min(5, 'Please provide a clear reason (at least 5 characters)')
    .max(500, 'Reason cannot exceed 500 characters'),
});

const decideCorrectionSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT']),
  decisionNote: z
    .string()
    .trim()
    .max(500, 'Decision note cannot exceed 500 characters')
    .optional(),
});

const statusFilterSchema = z
  .enum(['PENDING', 'APPROVED', 'REJECTED'])
  .optional();

export function createCorrectionRouter(db: DatabaseSync): Router {
  const router = Router();
  const auth = requireAuth(db);

  router.get('/', auth, (req, res, next) => {
    try {
      const rawStatus =
        typeof req.query.status === 'string' && req.query.status.length > 0
          ? req.query.status.toUpperCase()
          : undefined;
      const statusFilter = statusFilterSchema.parse(rawStatus) as
        | CorrectionStatus
        | undefined;
      const requests = listCorrectionRequests(db, req.user!, statusFilter);
      res.json({ requests });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', auth, requireRole('TEACHER'), (req, res, next) => {
    try {
      const payload = createCorrectionSchema.parse(req.body);
      const created = createCorrectionRequest(db, req.user!, payload);
      res.status(201).json({ request: created });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/audit', auth, (req, res, next) => {
    try {
      const result = getCorrectionWithAudit(
        db,
        req.user!,
        String(req.params.id)
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/decide', auth, requireRole('PRINCIPAL'), (req, res, next) => {
    try {
      const payload = decideCorrectionSchema.parse(req.body);
      const result = decideCorrectionRequest(
        db,
        req.user!,
        String(req.params.id),
        payload
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
