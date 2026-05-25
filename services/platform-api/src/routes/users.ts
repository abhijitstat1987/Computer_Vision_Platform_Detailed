import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../index';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { requireRole, requireMinRole } from '../middleware/rbac';

const router = Router();
router.use(requireAuth);

// GET /api/users
router.get('/', requireMinRole('SUPERVISOR'), async (_req: AuthRequest, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      select: { id: true, email: true, name: true, role: true, department: true, phone: true, isActive: true, twoFactorEnabled: true, lastLoginAt: true, createdAt: true },
      orderBy: { name: 'asc' },
    });
    return res.json(users);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/users
router.post('/', requireRole('ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    const { email, name, password, role, department, phone } = req.body;
    const passwordHash = await bcrypt.hash(password || 'ChangeMe@123', 12);
    const user = await prisma.user.create({
      data: { email, name, passwordHash, role, department, phone },
      select: { id: true, email: true, name: true, role: true, department: true },
    });
    return res.status(201).json(user);
  } catch (err: any) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'Email already exists' });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/users/:id
router.put('/:id', requireRole('ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    const { password, ...rest } = req.body;
    const updateData: any = { ...rest };
    if (password) updateData.passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: updateData,
      select: { id: true, email: true, name: true, role: true, department: true, isActive: true },
    });
    return res.json(user);
  } catch {
    return res.status(404).json({ error: 'User not found' });
  }
});

// DELETE /api/users/:id — soft delete (deactivate)
router.delete('/:id', requireRole('ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    await prisma.user.update({ where: { id: req.params.id }, data: { isActive: false } });
    return res.json({ message: 'User deactivated' });
  } catch {
    return res.status(404).json({ error: 'User not found' });
  }
});

// GET /api/users/:id/sessions
router.get('/:id/sessions', requireRole('ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    const sessions = await prisma.userSession.findMany({
      where: { userId: req.params.id, expiresAt: { gte: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(sessions);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/users/:id/permissions
router.get('/:id/permissions', requireMinRole('SUPERVISOR'), async (req: AuthRequest, res: Response) => {
  try {
    const permissions = await prisma.userPermission.findMany({ where: { userId: req.params.id } });
    return res.json(permissions);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/users/:id/permissions
router.post('/:id/permissions', requireRole('ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    const { resource, action, zoneId } = req.body;
    const perm = await prisma.userPermission.create({
      data: { userId: req.params.id, resource, action, zoneId },
    });
    return res.status(201).json(perm);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/users/:id/notifications
router.get('/:id/notifications', async (req: AuthRequest, res: Response) => {
  try {
    if (req.user!.id !== req.params.id && req.user!.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const prefs = await prisma.userNotifPref.findUnique({ where: { userId: req.params.id } });
    return res.json(prefs || {});
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/users/:id/notifications
router.put('/:id/notifications', async (req: AuthRequest, res: Response) => {
  try {
    if (req.user!.id !== req.params.id && req.user!.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { mutedUsecases, mutedZones, ...rest } = req.body;
    const prefs = await prisma.userNotifPref.upsert({
      where: { userId: req.params.id },
      update: { ...rest, mutedUsecases: JSON.stringify(mutedUsecases || []), mutedZones: JSON.stringify(mutedZones || []) },
      create: { userId: req.params.id, ...rest, mutedUsecases: JSON.stringify(mutedUsecases || []), mutedZones: JSON.stringify(mutedZones || []) },
    });
    return res.json(prefs);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
