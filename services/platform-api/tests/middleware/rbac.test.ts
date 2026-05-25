import { requireRole, requireMinRole, isAdmin, canManageCamera, canAcknowledgeViolation } from '../../src/middleware/rbac';
import type { Response, NextFunction } from 'express';
import type { AuthRequest } from '../../src/middleware/auth';

function makeRes() {
  const res: any = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}
function makeNext() { return jest.fn() as NextFunction; }

function withRole(role: string): AuthRequest {
  return { user: { id: 'u1', email: 'a@b.com', name: 'Test', role } } as any;
}

describe('rbac middleware', () => {
  describe('requireRole', () => {
    it('calls next when role matches', () => {
      const next = makeNext();
      requireRole('ADMIN', 'HSE_MANAGER')(withRole('ADMIN'), makeRes(), next);
      expect(next).toHaveBeenCalled();
    });

    it('returns 403 when role does not match', () => {
      const res = makeRes();
      requireRole('ADMIN')(withRole('OPERATOR'), res, makeNext());
      expect(res.status).toHaveBeenCalledWith(403);
    });

    it('returns 401 when no user on request', () => {
      const req: any = {};
      const res = makeRes();
      requireRole('ADMIN')(req, res, makeNext());
      expect(res.status).toHaveBeenCalledWith(401);
    });
  });

  describe('requireMinRole', () => {
    const cases: [string, string, boolean][] = [
      ['ADMIN',       'SUPERVISOR', true],
      ['HSE_MANAGER', 'SUPERVISOR', true],
      ['SUPERVISOR',  'SUPERVISOR', true],
      ['OPERATOR',    'SUPERVISOR', false],
      ['CONTRACTOR',  'OPERATOR',   false],
      ['VIEWER',      'VIEWER',     true],
    ];

    test.each(cases)('%s vs minRole %s → allowed=%s', (role, minRole, allowed) => {
      const res = makeRes();
      const next = makeNext();
      requireMinRole(minRole)(withRole(role), res, next);
      if (allowed) expect(next).toHaveBeenCalled();
      else expect(res.status).toHaveBeenCalledWith(403);
    });

    it('returns 401 when no user', () => {
      const req: any = {};
      const res = makeRes();
      requireMinRole('VIEWER')(req, res, makeNext());
      expect(res.status).toHaveBeenCalledWith(401);
    });
  });

  describe('helper predicates', () => {
    it('isAdmin returns true only for ADMIN', () => {
      expect(isAdmin(withRole('ADMIN'))).toBe(true);
      expect(isAdmin(withRole('HSE_MANAGER'))).toBe(false);
    });

    it('canManageCamera returns true for ADMIN and HSE_MANAGER', () => {
      expect(canManageCamera(withRole('ADMIN'))).toBe(true);
      expect(canManageCamera(withRole('HSE_MANAGER'))).toBe(true);
      expect(canManageCamera(withRole('SUPERVISOR'))).toBe(false);
    });

    it('canAcknowledgeViolation returns true for OPERATOR and above (not VIEWER/CONTRACTOR)', () => {
      expect(canAcknowledgeViolation(withRole('ADMIN'))).toBe(true);
      expect(canAcknowledgeViolation(withRole('OPERATOR'))).toBe(true);
      expect(canAcknowledgeViolation(withRole('CONTRACTOR'))).toBe(false);
      expect(canAcknowledgeViolation(withRole('VIEWER'))).toBe(false);
    });
  });
});
