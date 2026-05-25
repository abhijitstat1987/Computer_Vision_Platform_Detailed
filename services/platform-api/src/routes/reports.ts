import { Router, Response } from 'express';
import { prisma } from '../index';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { requireMinRole } from '../middleware/rbac';
import { buildViolationReport, buildCameraUptimeReport, buildKPIReport } from '../services/reportBuilder';

const router = Router();
router.use(requireAuth);

// POST /api/reports/generate
router.post('/generate', requireMinRole('SUPERVISOR'), async (req: AuthRequest, res: Response) => {
  try {
    const { reportType, filters, format = 'excel', name } = req.body;

    let buffer: Buffer;
    let contentType: string;
    let ext: string;

    if (format === 'excel') {
      contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      ext = 'xlsx';
    } else {
      contentType = 'application/pdf';
      ext = 'pdf';
    }

    switch (reportType) {
      case 'violation_summary':
        buffer = await buildViolationReport(filters, format);
        break;
      case 'camera_uptime':
        buffer = await buildCameraUptimeReport(filters, format);
        break;
      case 'usecase_kpi':
        buffer = await buildKPIReport(filters, format);
        break;
      default:
        buffer = await buildViolationReport(filters, format);
    }

    const rowCount = 0; // determined inside builders

    await prisma.report.create({
      data: {
        name: name || `${reportType}_${new Date().toISOString().slice(0, 10)}`,
        generatedBy: req.user!.name,
        reportType,
        filters,
        rowCount,
      },
    });

    res.set('Content-Type', contentType);
    res.set('Content-Disposition', `attachment; filename="report_${Date.now()}.${ext}"`);
    return res.send(buffer);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Report generation failed' });
  }
});

// GET /api/reports/templates
router.get('/templates', async (_req: AuthRequest, res: Response) => {
  return res.json([
    { id: 'violation_summary', name: 'Violation Summary', description: 'All violations with filters by zone, camera, usecase, severity, date' },
    { id: 'usecase_kpi', name: 'Usecase KPI Report', description: 'Per-usecase detection counts, FA rate, accuracy, uptime' },
    { id: 'camera_uptime', name: 'Camera Uptime Report', description: 'Stream health, connectivity, FPS per camera over time period' },
    { id: 'false_alarm', name: 'False Alarm Analysis', description: 'False positive rate trends per usecase and camera' },
    { id: 'shift_report', name: 'Shift Report', description: 'Violations and actions within a shift window' },
  ]);
});

// GET /api/reports/history
router.get('/history', requireMinRole('SUPERVISOR'), async (_req: AuthRequest, res: Response) => {
  try {
    const reports = await prisma.report.findMany({ orderBy: { generatedAt: 'desc' }, take: 50 });
    return res.json(reports);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
