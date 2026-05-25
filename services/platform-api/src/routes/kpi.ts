import { Router, Response } from 'express';
import { prisma } from '../index';
import { requireAuth, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

// GET /api/kpi/summary
router.get('/summary', async (_req: AuthRequest, res: Response) => {
  try {
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [totalToday, criticalToday, openViolations, resolvedThisWeek, falsePositives, cameras] = await Promise.all([
      prisma.violation.count({ where: { detectedAt: { gte: dayAgo } } }),
      prisma.violation.count({ where: { detectedAt: { gte: dayAgo }, severity: 'CRITICAL' } }),
      prisma.violation.count({ where: { status: { in: ['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS'] } } }),
      prisma.violation.count({ where: { status: 'RESOLVED', updatedAt: { gte: weekAgo } } }),
      prisma.violation.count({ where: { status: 'FALSE_POSITIVE', detectedAt: { gte: weekAgo } } }),
      prisma.camera.count({ where: { isActive: true } }),
    ]);

    const totalWeek = await prisma.violation.count({ where: { detectedAt: { gte: weekAgo } } });
    const faRate = totalWeek > 0 ? ((falsePositives / totalWeek) * 100).toFixed(1) : '0';
    const responseRate = (resolvedThisWeek + falsePositives) > 0
      ? (((resolvedThisWeek + falsePositives) / (resolvedThisWeek + falsePositives + openViolations)) * 100).toFixed(1)
      : '0';

    return res.json({
      totalToday, criticalToday, openViolations, resolvedThisWeek,
      totalWeek, falsePositiveRate: `${faRate}%`, responseRate: `${responseRate}%`,
      activeCameras: cameras,
    });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/kpi/usecase/:type
router.get('/usecase/:type', async (req: AuthRequest, res: Response) => {
  try {
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const type = req.params.type;

    const [detectedToday, falsePositivesWeek, totalWeek, avgConfidence] = await Promise.all([
      prisma.violation.count({ where: { usecaseType: type, detectedAt: { gte: dayAgo } } }),
      prisma.violation.count({ where: { usecaseType: type, status: 'FALSE_POSITIVE', detectedAt: { gte: weekAgo } } }),
      prisma.violation.count({ where: { usecaseType: type, detectedAt: { gte: weekAgo } } }),
      prisma.violation.aggregate({ where: { usecaseType: type, detectedAt: { gte: weekAgo } }, _avg: { confidence: true } }),
    ]);

    const model = await prisma.aIModel.findFirst({ where: { usecaseType: type, status: 'DEPLOYED' } });

    return res.json({
      usecaseType: type,
      detectedToday,
      totalWeek,
      falsePositivesWeek,
      faRatePct: totalWeek > 0 ? ((falsePositivesWeek / totalWeek) * 100).toFixed(1) : '0',
      avgConfidence: avgConfidence._avg.confidence ? (avgConfidence._avg.confidence * 100).toFixed(1) : null,
      deployedModel: model ? { version: model.version, mapAt50: model.mapAt50, precision: model.precision } : null,
    });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/kpi/daily — 30-day trend
router.get('/daily', async (_req: AuthRequest, res: Response) => {
  try {
    const result = await prisma.$queryRaw<{ date: string; usecase: string; count: number }[]>`
      SELECT
        DATE(detectedAt) as date,
        usecaseType as usecase,
        COUNT(*) as count
      FROM Violation
      WHERE detectedAt >= DATE_SUB(NOW(), INTERVAL 30 DAY)
      GROUP BY DATE(detectedAt), usecaseType
      ORDER BY date ASC, usecaseType ASC
    `;
    return res.json(result);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/kpi/all-usecases — KPI table for all 9 usecases
router.get('/all-usecases', async (_req: AuthRequest, res: Response) => {
  try {
    const usecases = ['ppe', 'tamper', 'fire', 'intrusion', 'barricade', 'height', 'fall', 'nomotion', 'lifting'];
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const rows = await Promise.all(
      usecases.map(async (uc) => {
        const [today, week, fp, conf] = await Promise.all([
          prisma.violation.count({ where: { usecaseType: uc, detectedAt: { gte: dayAgo } } }),
          prisma.violation.count({ where: { usecaseType: uc, detectedAt: { gte: weekAgo } } }),
          prisma.violation.count({ where: { usecaseType: uc, status: 'FALSE_POSITIVE', detectedAt: { gte: weekAgo } } }),
          prisma.violation.aggregate({ where: { usecaseType: uc, detectedAt: { gte: weekAgo } }, _avg: { confidence: true } }),
        ]);
        const model = await prisma.aIModel.findFirst({ where: { usecaseType: uc, status: 'DEPLOYED' } });
        const enabledCams = await prisma.camera.count({
          where: { isActive: true },
        });

        return {
          usecaseType: uc,
          enabledCameras: enabledCams,
          detectionsToday: today,
          detectionsWeek: week,
          faRatePct: week > 0 ? ((fp / week) * 100).toFixed(1) : '0',
          avgConfidence: conf._avg.confidence ? (conf._avg.confidence * 100).toFixed(1) : null,
          meetsTarget: model ? (model.mapAt50 ? model.mapAt50 >= 0.75 : false) : false,
          modelVersion: model?.version || 'Not deployed',
        };
      })
    );

    return res.json(rows);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
