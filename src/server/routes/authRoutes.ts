import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { config } from '../config.js';
import { requireAuth, signAuthToken } from '../middleware/auth.js';
import { authenticateUser, listDemoAccounts } from '../services/authService.js';

const loginSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

export function createAuthRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/demo-accounts', (_req, res) => {
    res.json({ accounts: listDemoAccounts() });
  });

  router.post('/login', (req, res, next) => {
    try {
      const { email, password } = loginSchema.parse(req.body);
      const user = authenticateUser(db, email, password);
      const token = signAuthToken(user);

      res.cookie(config.cookieName, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.isProduction,
        maxAge: 8 * 60 * 60 * 1000,
      });

      res.json({ user, token });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie(config.cookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.isProduction,
    });
    res.json({ ok: true });
  });

  router.get('/me', requireAuth(db), (req, res) => {
    res.json({ user: req.user });
  });

  return router;
}
