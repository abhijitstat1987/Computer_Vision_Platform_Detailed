import { Router, Response } from 'express';
import { prisma } from '../index';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { requireRole, requireMinRole } from '../middleware/rbac';

const router = Router();
router.use(requireAuth);

// GET /api/zones — site hierarchy
router.get('/', async (_req: AuthRequest, res: Response) => {
  try {
    const sites = await prisma.site.findMany({
      include: {
        zones: {
          include: {
            areas: true,
            cameras: { select: { id: true, name: true, status: true } },
          },
        },
      },
    });
    return res.json(sites);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/zones/flat — flat list of zones
router.get('/flat', async (_req: AuthRequest, res: Response) => {
  try {
    const zones = await prisma.zone.findMany({ include: { site: true, areas: true }, orderBy: { name: 'asc' } });
    return res.json(zones);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/zones
router.post('/', requireRole('ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    const { siteId, name, code } = req.body;
    const zone = await prisma.zone.create({ data: { siteId, name, code } });
    return res.status(201).json(zone);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/zones/:id/areas
router.post('/:id/areas', requireRole('ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    const { name, code } = req.body;
    const area = await prisma.area.create({ data: { zoneId: req.params.id, name, code } });
    return res.status(201).json(area);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/zones/:id/violations/heatmap
router.get('/:id/violations/heatmap', async (req: AuthRequest, res: Response) => {
  try {
    const violations = await prisma.violation.groupBy({
      by: ['usecaseType', 'severity'],
      where: { zoneId: req.params.id, detectedAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
      _count: true,
    });
    return res.json(violations);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
