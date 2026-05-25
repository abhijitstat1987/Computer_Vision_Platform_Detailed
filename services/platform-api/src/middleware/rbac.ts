import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth';

const ROLE_HIERARCHY: Record<string, number> = {
  ADMIN: 100,
  HSE_MANAGER: 80,
  SUPERVISOR: 60,
  OPERATOR: 40,
  CONTRACTOR: 20,
  VIEWER: 10,
};

export function requireRole(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

export function requireMinRole(minRole: string) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const userLevel = ROLE_HIERARCHY[req.user.role] || 0;
    const minLevel = ROLE_HIERARCHY[minRole] || 0;
    if (userLevel < minLevel) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

export function isAdmin(req: AuthRequest) {
  return req.user?.role === 'ADMIN';
}

export function canManageCamera(req: AuthRequest) {
  return ['ADMIN', 'HSE_MANAGER'].includes(req.user?.role || '');
}

export function canAcknowledgeViolation(req: AuthRequest) {
  return ['ADMIN', 'HSE_MANAGER', 'SUPERVISOR', 'OPERATOR'].includes(req.user?.role || '');
}
