import { Router, Response } from 'express';
import { prisma } from '../index';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { requireRole, requireMinRole } from '../middleware/rbac';

const router = Router();
router.use(requireAuth);

// GET /api/usecases/templates — list all 9 usecase templates
router.get('/templates', async (_req: AuthRequest, res: Response) => {
  try {
    const templates = await prisma.usecaseTemplate.findMany({
      include: { instances: true },
      orderBy: { name: 'asc' },
    });
    return res.json(templates);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/usecases/templates/:type
router.get('/templates/:type', async (req: AuthRequest, res: Response) => {
  try {
    const template = await prisma.usecaseTemplate.findUnique({
      where: { type: req.params.type },
      include: {
        instances: {
          include: { template: true },
        },
      },
    });
    if (!template) return res.status(404).json({ error: 'Not found' });
    return res.json(template);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/usecases/templates/:type — update template config (ADMIN)
router.put('/templates/:type', requireRole('ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    const { subTypes, ...rest } = req.body;
    const updateData: any = { ...rest };
    if (subTypes) updateData.subTypes = JSON.stringify(subTypes);

    const template = await prisma.usecaseTemplate.update({
      where: { type: req.params.type },
      data: updateData,
    });
    return res.json(template);
  } catch {
    return res.status(404).json({ error: 'Template not found' });
  }
});

// GET /api/usecases/instances — all active usecase instances across cameras
router.get('/instances', async (_req: AuthRequest, res: Response) => {
  try {
    const instances = await prisma.usecaseInstance.findMany({
      include: { template: true },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(instances);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/usecases/instances — create instance (link usecase to camera+zone)
router.post('/instances', requireMinRole('HSE_MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    const { templateId, cameraId, zoneId, confidence, customConfig } = req.body;
    const instance = await prisma.usecaseInstance.create({
      data: {
        templateId,
        cameraId,
        zoneId,
        confidence: confidence ?? 0.7,
        customConfig: customConfig || null,
      },
      include: { template: true },
    });
    return res.status(201).json(instance);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/usecases/instances/:id
router.put('/instances/:id', requireMinRole('SUPERVISOR'), async (req: AuthRequest, res: Response) => {
  try {
    const instance = await prisma.usecaseInstance.update({
      where: { id: req.params.id },
      data: req.body,
      include: { template: true },
    });
    return res.json(instance);
  } catch {
    return res.status(404).json({ error: 'Instance not found' });
  }
});

// DELETE /api/usecases/instances/:id
router.delete('/instances/:id', requireMinRole('HSE_MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    await prisma.usecaseInstance.delete({ where: { id: req.params.id } });
    return res.json({ message: 'Deleted' });
  } catch {
    return res.status(404).json({ error: 'Not found' });
  }
});

// GET /api/usecases/studio/config — full usecase studio view (templates + models + instances)
router.get('/studio/config', async (_req: AuthRequest, res: Response) => {
  try {
    const [templates, models, instances] = await Promise.all([
      prisma.usecaseTemplate.findMany({ orderBy: { name: 'asc' } }),
      prisma.aIModel.findMany({ where: { status: 'DEPLOYED' }, orderBy: { usecaseType: 'asc' } }),
      prisma.usecaseInstance.findMany({ include: { template: true } }),
    ]);
    return res.json({ templates, models, instances });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
