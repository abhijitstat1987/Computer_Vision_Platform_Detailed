import { Router, Request, Response } from 'express';
import { broadcastViolation, broadcastTamper, broadcastCameraStatus, broadcastVAMetrics } from '../services/socketServer';

const router = Router();

// POST /api/internal/broadcast/violation — called by alert-processor
router.post('/broadcast/violation', (req: Request, res: Response) => {
  broadcastViolation(req.body);
  return res.json({ ok: true });
});

// POST /api/internal/broadcast/tamper
router.post('/broadcast/tamper', (req: Request, res: Response) => {
  broadcastTamper(req.body.cameraId, req.body.tamperType);
  return res.json({ ok: true });
});

// POST /api/internal/broadcast/camera-status
router.post('/broadcast/camera-status', (req: Request, res: Response) => {
  broadcastCameraStatus(req.body.cameraId, req.body.status, req.body.fps, req.body.latencyMs);
  return res.json({ ok: true });
});

// POST /api/internal/broadcast/va-metrics
router.post('/broadcast/va-metrics', (req: Request, res: Response) => {
  broadcastVAMetrics(req.body.serverId, req.body.metrics);
  return res.json({ ok: true });
});

// POST /api/health/stream — stream health updates from stream-ingester
router.post('/health/stream', async (req: Request, res: Response) => {
  try {
    const { PrismaClient } = await import('@prisma/client');
    const { prisma } = await import('../index');
    const { cameraId, fps, latencyMs, droppedFrames, isConnected } = req.body;
    await prisma.streamHealth.create({
      data: { cameraId, fps, latencyMs, droppedFrames: droppedFrames || 0, isConnected },
    });
    broadcastCameraStatus(cameraId, isConnected ? 'ONLINE' : 'OFFLINE', fps, latencyMs);
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
