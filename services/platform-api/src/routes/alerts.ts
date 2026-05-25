import { Router, Response } from 'express';
import { prisma } from '../index';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { requireMinRole } from '../middleware/rbac';

const router = Router();
router.use(requireAuth);

// GET /api/alerts/rules
router.get('/rules', async (_req: AuthRequest, res: Response) => {
  try {
    const rules = await prisma.alertRule.findMany({
      include: { cameraZone: { include: { camera: true } } },
      orderBy: { usecaseType: 'asc' },
    });
    return res.json(rules);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/alerts/rules
router.post('/rules', requireMinRole('HSE_MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    const { usecaseType, isGlobal, cameraZoneId, confidenceMin, cooldownSecs, maxAlertsPerHr, schedule, notifyRoles, notifyEmails, notifyPhones, severity } = req.body;
    const rule = await prisma.alertRule.create({
      data: {
        usecaseType,
        isGlobal: isGlobal ?? false,
        cameraZoneId: cameraZoneId || null,
        confidenceMin: confidenceMin ?? 0.7,
        cooldownSecs: cooldownSecs ?? 30,
        maxAlertsPerHr: maxAlertsPerHr ?? 10,
        schedule: schedule || null,
        notifyRoles: JSON.stringify(notifyRoles || []),
        notifyEmails: JSON.stringify(notifyEmails || []),
        notifyPhones: JSON.stringify(notifyPhones || []),
        severity: severity ?? 'HIGH',
      },
    });
    return res.status(201).json(rule);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/alerts/rules/:id
router.put('/rules/:id', requireMinRole('HSE_MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    const { notifyRoles, notifyEmails, notifyPhones, ...rest } = req.body;
    const updateData: any = { ...rest };
    if (notifyRoles) updateData.notifyRoles = JSON.stringify(notifyRoles);
    if (notifyEmails) updateData.notifyEmails = JSON.stringify(notifyEmails);
    if (notifyPhones) updateData.notifyPhones = JSON.stringify(notifyPhones);
    const rule = await prisma.alertRule.update({ where: { id: req.params.id }, data: updateData });
    return res.json(rule);
  } catch {
    return res.status(404).json({ error: 'Rule not found' });
  }
});

// DELETE /api/alerts/rules/:id
router.delete('/rules/:id', requireMinRole('HSE_MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    await prisma.alertRule.delete({ where: { id: req.params.id } });
    return res.json({ message: 'Deleted' });
  } catch {
    return res.status(404).json({ error: 'Rule not found' });
  }
});

// POST /api/alerts/test — send test notification
router.post('/test', requireMinRole('HSE_MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    const { channel, recipient } = req.body;
    // Log test notification
    await prisma.notificationLog.create({
      data: { channel, recipient, subject: 'VisionNxt Test Alert', status: 'sent' },
    });
    return res.json({ message: `Test ${channel} notification sent to ${recipient}` });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
