/**
 * Shared test helpers — token generation and mock factory resets.
 */
import jwt from 'jsonwebtoken';

const JWT_SECRET = 'change-me-in-production-min-32-chars!!';

export function makeToken(overrides: Partial<{
  id: string; email: string; role: string; name: string;
}> = {}) {
  const payload = {
    id: overrides.id ?? 'user-admin',
    email: overrides.email ?? 'admin@dsms.io',
    role: overrides.role ?? 'ADMIN',
    name: overrides.name ?? 'System Admin',
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });
}

export const ADMIN_TOKEN    = makeToken({ role: 'ADMIN' });
export const HSE_TOKEN      = makeToken({ id: 'user-hse',  email: 'hse@dsms.io',        role: 'HSE_MANAGER',  name: 'HSE Manager' });
export const SUPERVISOR_TOKEN = makeToken({ id: 'user-sup', email: 'supervisor@dsms.io', role: 'SUPERVISOR',   name: 'Supervisor' });
export const OPERATOR_TOKEN = makeToken({ id: 'user-op',  email: 'operator@dsms.io',    role: 'OPERATOR',     name: 'Operator' });
export const CONTRACTOR_TOKEN = makeToken({ id: 'user-cnt', email: 'contractor@dsms.io', role: 'CONTRACTOR',   name: 'Contractor' });
export const VIEWER_TOKEN   = makeToken({ id: 'user-view', email: 'viewer@dsms.io',      role: 'VIEWER',       name: 'Viewer' });

/** A seeded active user record returned by mock Prisma findUnique on user lookups. */
export const ADMIN_USER = {
  id: 'user-admin',
  email: 'admin@dsms.io',
  name: 'System Admin',
  role: 'ADMIN',
  isActive: true,
  passwordHash: '$2a$12$placeholder',
  twoFactorEnabled: false,
  twoFactorSecret: null,
  department: 'IT',
  phone: null,
  lastLoginAt: null,
};

export const OPERATOR_USER = {
  ...ADMIN_USER,
  id: 'user-op',
  email: 'operator@dsms.io',
  name: 'Operator',
  role: 'OPERATOR',
};
