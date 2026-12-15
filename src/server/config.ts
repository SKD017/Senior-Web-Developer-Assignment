import path from 'node:path';

export const config = {
  port: Number(process.env.PORT || 3001),
  jwtSecret: process.env.JWT_SECRET || 'dev-school-erp-secret-change-in-prod',
  jwtExpiresIn: '8h',
  cookieName: 'school_erp_token',
  dbPath: process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'school_erp.db'),
  isProduction: process.env.NODE_ENV === 'production',
};
