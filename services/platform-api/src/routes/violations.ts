import { Router, Response, Request } from 'express';
import { prisma } from '../index';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { requireMinRole } from '../middleware/rbac';
import { getSocketServer } from '../services/socketServer';

const router = Router();
router.use(requireAuth);

function buildViolationWhere(query: any, userId?: string, userRole?: string) {
  const where: any = {};
  if (query.zoneId) where.zoneId = query.zoneId;
  if (query.cameraId) where.cameraId = query.cameraId;
  if (query.usecaseType) where.usecaseType = query.usecaseType;
  if (query.severity) where.severity = query.severity;
  if (query.status) where.status = query.status;
  if (query.from || query.to) {
    where.detectedAt = {};
    if (query.from) where.detectedAt.gte = new Date(query.from as string);
    if (query.to) where.detectedAt.lte = new Date(query.to as string);
  }
  return where;
}

// GET /api/violations
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
    const where = buildViolationWhere(req.query, req.user!.id, req.user!.role);

    const [violations, total] = await Promise.all([
      prisma.violation.findMany({
        where,
        include: {
          camera: { include: { zone: true, area: true } },
          contractorAction: true,
        },
        orderBy: { detectedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.violation.count({ where }),
    ]);

    return res.json({ data: violations, total, page, limit, pages: Math.ceil(total / limit) });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/violations/stats
router.get('/stats', async (req: AuthRequest, res: Response) => {
  try {
    const where = buildViolationWhere(req.query);
    const [total, bySeverity, byUsecase, byStatus, byDay] = await Promise.all([
      prisma.violation.count({ where }),
      prisma.violation.groupBy({ by: ['severity'], where, _count: true }),
      prisma.violation.groupBy({ by: ['usecaseType'], where, _count: true }),
      prisma.violation.groupBy({ by: ['status'], where, _count: true }),
      prisma.$queryRaw`
        SELECT DATE(detectedAt) as date, COUNT(*) as count
        FROM Violation
        WHERE detectedAt >= DATE_SUB(NOW(), INTERVAL 7 DAY)
        GROUP BY DATE(detectedAt)
        ORDER BY date ASC
      `,
    ]);

    return res.json({ total, bySeverity, byUsecase, byStatus, byDay });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/violations/:id
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const violation = await prisma.violation.findUnique({
      where: { id: req.params.id },
      include: {
        camera: { include: { zone: true, area: true } },
        contractorAction: true,
      },
    });
    if (!violation) return res.status(404).json({ error: 'Not found' });
    return res.json(violation);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/violations/:id/acknowledge
router.put('/:id/acknowledge', requireMinRole('OPERATOR'), async (req: AuthRequest, res: Response) => {
  try {
    const { note } = req.body;
    const violation = await prisma.violation.update({
      where: { id: req.params.id },
      data: {
        status: 'ACKNOWLEDGED',
        acknowledgedBy: req.user!.name,
        acknowledgedAt: new Date(),
        acknowledgeNote: note,
      },
    });
    return res.json(violation);
  } catch {
    return res.status(404).json({ error: 'Violation not found' });
  }
});

// PUT /api/violations/:id/status
router.put('/:id/status', requireMinRole('OPERATOR'), async (req: AuthRequest, res: Response) => {
  try {
    const { status } = req.body;
    const violation = await prisma.violation.update({
      where: { id: req.params.id },
      data: { status },
    });
    return res.json(violation);
  } catch {
    return res.status(404).json({ error: 'Violation not found' });
  }
});

// GET /api/violations/:id/clip — signed URL or redirect
router.get('/:id/clip', async (req: AuthRequest, res: Response) => {
  try {
    const violation = await prisma.violation.findUnique({ where: { id: req.params.id } });
    if (!violation) return res.status(404).json({ error: 'Not found' });
    if (violation.clipUrl) return res.json({ url: violation.clipUrl });
    if (violation.clipPath) {
      return res.json({ url: `/api/clips/${req.params.id}` });
    }
    return res.status(404).json({ error: 'No clip available' });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/violations/:id/screenshot
router.get('/:id/screenshot', async (req: AuthRequest, res: Response) => {
  try {
    const violation = await prisma.violation.findUnique({ where: { id: req.params.id } });
    if (!violation) return res.status(404).json({ error: 'Not found' });
    if (violation.screenshotPath) {
      return res.json({ url: `/api/clips/screenshot/${req.params.id}` });
    }
    return res.status(404).json({ error: 'No screenshot available' });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/violations/live — SSE stream for real-time violations
router.get('/live', (req: AuthRequest, res: Response) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders();

  const io = getSocketServer();
  if (io) {
    const handler = (data: any) => res.write(`data: ${JSON.stringify(data)}\n\n`);
    io.on('violation:new', handler);
    req.on('close', () => io.off('violation:new', handler));
  }
});

export default router;
