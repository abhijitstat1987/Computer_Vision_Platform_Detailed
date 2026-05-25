import { Router, Response } from 'express';
import { prisma, redis } from '../index';
import { requireAuth, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

// GET /api/health/va-servers
router.get('/va-servers', async (_req: AuthRequest, res: Response) => {
  try {
    const servers = await prisma.vAServer.findMany({
      include: {
        metrics: {
          orderBy: { recordedAt: 'desc' },
          take: 1,
        },
      },
    });

    // Enrich with live Redis metrics
    const enriched = await Promise.all(
      servers.map(async (s) => {
        const live = await redis.hGetAll(`va:${s.id}:metrics`);
        return {
          ...s,
          liveMetrics: Object.keys(live).length > 0 ? {
            cpuPct: parseFloat(live.cpuPct || '0'),
            ramPct: parseFloat(live.ramPct || '0'),
            gpuPct: parseFloat(live.gpuPct || '0'),
            gpuVramPct: parseFloat(live.gpuVramPct || '0'),
            diskPct: parseFloat(live.diskPct || '0'),
            tempCelsius: parseFloat(live.tempCelsius || '0'),
            camerasActive: parseInt(live.camerasActive || '0'),
            fps: parseFloat(live.fps || '0'),
          } : s.metrics[0] || null,
        };
      })
    );

    return res.json(enriched);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/health/cameras
router.get('/cameras', async (_req: AuthRequest, res: Response) => {
  try {
    const cameras = await prisma.camera.findMany({
      where: { isActive: true },
      select: { id: true, name: true, status: true, lastSeenAt: true, zoneId: true, vaServerId: true },
    });

    const enriched = await Promise.all(
      cameras.map(async (cam) => {
        const liveStatus = await redis.get(`camera:${cam.id}:status`);
        const liveFps = await redis.get(`camera:${cam.id}:fps`);
        const liveLatency = await redis.get(`camera:${cam.id}:latency`);
        return {
          ...cam,
          liveStatus: liveStatus || 'unknown',
          liveFps: liveFps ? parseFloat(liveFps) : null,
          liveLatencyMs: liveLatency ? parseInt(liveLatency) : null,
        };
      })
    );

    return res.json(enriched);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/health/inference
router.get('/inference', async (_req: AuthRequest, res: Response) => {
  try {
    const usecases = ['ppe', 'tamper', 'fire', 'intrusion', 'barricade', 'height', 'fall', 'nomotion', 'lifting'];
    const stats = await Promise.all(
      usecases.map(async (uc) => {
        const fps = await redis.get(`inference:${uc}:fps`);
        const queueDepth = await redis.get(`inference:${uc}:queue`);
        const lastTs = await redis.get(`inference:${uc}:last_ts`);
        return { usecase: uc, fps: fps ? parseFloat(fps) : null, queueDepth: queueDepth ? parseInt(queueDepth) : null, lastInferenceTs: lastTs };
      })
    );
    return res.json(stats);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/health/storage
router.get('/storage', async (_req: AuthRequest, res: Response) => {
  try {
    const nasUsed = await redis.get('storage:nas:used_gb');
    const nasTotal = await redis.get('storage:nas:total_gb');
    const cloudPending = await prisma.violation.count({ where: { cloudSynced: false } });
    const lastSync = await redis.get('storage:cloud:last_sync');

    return res.json({
      nas: {
        usedGB: nasUsed ? parseFloat(nasUsed) : null,
        totalGB: nasTotal ? parseFloat(nasTotal) : null,
        usedPct: nasUsed && nasTotal ? (parseFloat(nasUsed) / parseFloat(nasTotal)) * 100 : null,
      },
      cloud: { pendingSync: cloudPending, lastSyncAt: lastSync },
    });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/health/va-servers/:id/heartbeat — called by VA servers themselves
router.post('/va-servers/:id/heartbeat', async (req: AuthRequest, res: Response) => {
  try {
    const { cpuPct, ramPct, gpuPct, gpuVramPct, diskPct, tempCelsius, camerasActive, fps } = req.body;

    await prisma.vAServer.update({
      where: { id: req.params.id },
      data: { status: 'online', lastHeartbeat: new Date() },
    });

    // Store in Redis for fast retrieval
    await redis.hSet(`va:${req.params.id}:metrics`, {
      cpuPct: String(cpuPct), ramPct: String(ramPct), gpuPct: String(gpuPct),
      gpuVramPct: String(gpuVramPct), diskPct: String(diskPct), tempCelsius: String(tempCelsius),
      camerasActive: String(camerasActive), fps: String(fps),
    });
    await redis.expire(`va:${req.params.id}:metrics`, 120);

    // Persist to DB every 5 min (handled by alert-processor)
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
