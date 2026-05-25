import { generateToken, verifyToken, requireAuth, optionalAuth } from '../../src/middleware/auth';
import { mockPrisma } from '../setup';
import { ADMIN_USER, makeToken } from '../helpers';
import type { Response, NextFunction } from 'express';
import type { AuthRequest } from '../../src/middleware/auth';

function makeRes() {
  const res: any = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}
function makeNext() { return jest.fn() as NextFunction; }

describe('auth middleware', () => {
  describe('generateToken / verifyToken', () => {
    it('round-trips a payload', () => {
      const payload = { id: 'u1', email: 'a@b.com', role: 'ADMIN', name: 'Alice' };
      const token = generateToken(payload);
      const decoded = verifyToken(token);
      expect(decoded.id).toBe('u1');
      expect(decoded.role).toBe('ADMIN');
    });

    it('throws on tampered token', () => {
      const token = generateToken({ id: 'u1', email: 'a@b.com', role: 'ADMIN', name: 'Alice' });
      expect(() => verifyToken(token + 'tampered')).toThrow();
    });

    it('throws on expired token', () => {
      const token = require('jsonwebtoken').sign(
        { id: 'u1', email: 'a@b.com', role: 'ADMIN', name: 'Alice' },
        'change-me-in-production-min-32-chars!!',
        { expiresIn: '-1s' },
      );
      expect(() => verifyToken(token)).toThrow();
    });
  });

  describe('requireAuth', () => {
    it('passes with valid token and active user', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
      const token = makeToken();
      const req: any = { headers: { authorization: `Bearer ${token}` } };
      const res = makeRes();
      const next = makeNext();

      await requireAuth(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(req.user).toMatchObject({ id: 'user-admin', role: 'ADMIN' });
    });

    it('returns 401 when no Authorization header', async () => {
      const req: any = { headers: {} };
      const res = makeRes();
      await requireAuth(req, res, makeNext());
      expect(res.status).toHaveBeenCalledWith(401);
    });

    it('returns 401 when header does not start with Bearer', async () => {
      const req: any = { headers: { authorization: 'Basic abc123' } };
      const res = makeRes();
      await requireAuth(req, res, makeNext());
      expect(res.status).toHaveBeenCalledWith(401);
    });

    it('returns 401 when user not found in DB', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      const req: any = { headers: { authorization: `Bearer ${makeToken()}` } };
      const res = makeRes();
      await requireAuth(req, res, makeNext());
      expect(res.status).toHaveBeenCalledWith(401);
    });

    it('returns 401 when user is inactive', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ ...ADMIN_USER, isActive: false });
      const req: any = { headers: { authorization: `Bearer ${makeToken()}` } };
      const res = makeRes();
      await requireAuth(req, res, makeNext());
      expect(res.status).toHaveBeenCalledWith(401);
    });

    it('returns 401 on invalid JWT', async () => {
      const req: any = { headers: { authorization: 'Bearer bad.token.here' } };
      const res = makeRes();
      await requireAuth(req, res, makeNext());
      expect(res.status).toHaveBeenCalledWith(401);
    });
  });

  describe('optionalAuth', () => {
    it('sets req.user when valid token provided', () => {
      const req: any = { headers: { authorization: `Bearer ${makeToken()}` } };
      optionalAuth(req, makeRes(), makeNext());
      expect(req.user).toBeDefined();
      expect(req.user.role).toBe('ADMIN');
    });

    it('leaves req.user undefined when no header', () => {
      const req: any = { headers: {} };
      const next = makeNext();
      optionalAuth(req, makeRes(), next);
      expect(req.user).toBeUndefined();
      expect(next).toHaveBeenCalled();
    });

    it('leaves req.user undefined on bad token (does not throw)', () => {
      const req: any = { headers: { authorization: 'Bearer garbage' } };
      const next = makeNext();
      optionalAuth(req, makeRes(), next);
      expect(req.user).toBeUndefined();
      expect(next).toHaveBeenCalled();
    });
  });
});
