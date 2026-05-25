import { Router, Response } from 'express';
import { prisma, redis } from '../index';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { requireMinRole, requireRole } from '../middleware/rbac';

const router = Router();
router.use(requireAuth);

// GET /api/cameras
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { zoneId, status, active } = req.query;
    const where: any = {};
    if (zoneId) where.zoneId = zoneId as string;
    if (status) where.status = status as string;
    if (active !== undefined) where.isActive = active === 'true';
    if (req.user!.role === 'CONTRACTOR') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const cameras = await prisma.camera.findMany({
      where,
      include: { zone: true, area: true },
      orderBy: { name: 'asc' },
    });

    // Enrich with Redis live status
    const enriched = await Promise.all(
      cameras.map(async (cam) => {
        const liveStatus = await redis.get(`camera:${cam.id}:status`);
        return { ...cam, liveStatus: liveStatus || 'unknown' };
      })
    );

    return res.json(enriched);
  } catch (err) {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/cameras
router.post('/', requireRole('ADMIN', 'HSE_MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    const { name, rtspUrl, rtspUrlSub, zoneId, areaId, ipAddress, make, model, fps, inferFps, enabledUsecases, vaServerId } = req.body;
    const camera = await prisma.camera.create({
      data: {
        name, rtspUrl, rtspUrlSub, zoneId, areaId, ipAddress, make, model,
        fps: fps || 25, inferFps: inferFps || 10,
        enabledUsecases: JSON.stringify(enabledUsecases || []),
        vaServerId,
      },
      include: { zone: true, area: true },
    });
    return res.status(201).json(camera);
  } catch (err) {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/cameras/:id
router.put('/:id', requireMinRole('SUPERVISOR'), async (req: AuthRequest, res: Response) => {
  try {
    const { enabledUsecases, ...rest } = req.body;
    const updateData: any = { ...rest };
    if (enabledUsecases) updateData.enabledUsecases = JSON.stringify(enabledUsecases);
    const camera = await prisma.camera.update({
      where: { id: req.params.id },
      data: updateData,
      include: { zone: true, area: true },
    });
    return res.json(camera);
  } catch {
    return res.status(404).json({ error: 'Camera not found' });
  }
});

// GET /api/cameras/:id/health
router.get('/:id/health', async (req: AuthRequest, res: Response) => {
  try {
    const health = await prisma.streamHealth.findFirst({
      where: { cameraId: req.params.id },
      orderBy: { recordedAt: 'desc' },
    });
    const liveStatus = await redis.get(`camera:${req.params.id}:status`);
    const liveFps = await redis.get(`camera:${req.params.id}:fps`);
    return res.json({ ...health, liveStatus, liveFps: liveFps ? parseFloat(liveFps) : null });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/cameras/:id/snapshot
router.get('/:id/snapshot', async (req: AuthRequest, res: Response) => {
  try {
    const frameData = await redis.get(`camera:${req.params.id}:snapshot`);
    if (!frameData) return res.status(404).json({ error: 'No snapshot available' });
    const buf = Buffer.from(frameData, 'base64');
    res.set('Content-Type', 'image/jpeg');
    return res.send(buf);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/cameras/:id/stream-url
router.get('/:id/stream-url', requireMinRole('OPERATOR'), async (req: AuthRequest, res: Response) => {
  try {
    const camera = await prisma.camera.findUnique({ where: { id: req.params.id } });
    if (!camera) return res.status(404).json({ error: 'Not found' });
    return res.json({ rtspUrl: camera.rtspUrl, rtspUrlSub: camera.rtspUrlSub });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/cameras/:id/zones
router.post('/:id/zones', requireMinRole('SUPERVISOR'), async (req: AuthRequest, res: Response) => {
  try {
    const { name, usecaseType, polygonJson } = req.body;
    const zone = await prisma.cameraZone.create({
      data: { cameraId: req.params.id, name, usecaseType, polygonJson },
    });
    return res.status(201).json(zone);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/cameras/:id/zones
router.get('/:id/zones', async (req: AuthRequest, res: Response) => {
  try {
    const zones = await prisma.cameraZone.findMany({
      where: { cameraId: req.params.id, isActive: true },
      include: { alertRule: true },
    });
    return res.json(zones);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/cameras/:id/zones/:zoneId
router.delete('/:id/zones/:zoneId', requireMinRole('SUPERVISOR'), async (req: AuthRequest, res: Response) => {
  try {
    await prisma.cameraZone.update({ where: { id: req.params.zoneId }, data: { isActive: false } });
    return res.json({ message: 'Zone deactivated' });
  } catch {
    return res.status(404).json({ error: 'Zone not found' });
  }
});

export default router;
