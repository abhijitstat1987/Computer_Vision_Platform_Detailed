import { Router, Response } from 'express';
import multer from 'multer';
import path from 'path';
import { prisma, redis } from '../index';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { requireRole, requireMinRole } from '../middleware/rbac';

const router = Router();
router.use(requireAuth);

const upload = multer({
  dest: process.env.MODELS_UPLOAD_PATH || '/tmp/models',
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB max model file
  fileFilter: (_req, file, cb) => {
    if (path.extname(file.originalname) === '.pt') cb(null, true);
    else cb(new Error('Only .pt model files accepted'));
  },
});

// GET /api/models
router.get('/', async (_req: AuthRequest, res: Response) => {
  try {
    const models = await prisma.aIModel.findMany({ orderBy: [{ usecaseType: 'asc' }, { createdAt: 'desc' }] });
    // Group by usecase for convenience
    const grouped = models.reduce((acc, m) => {
      if (!acc[m.usecaseType]) acc[m.usecaseType] = [];
      acc[m.usecaseType].push(m);
      return acc;
    }, {} as Record<string, typeof models>);
    return res.json({ models, grouped });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/models/:usecase/metrics
router.get('/:usecase/metrics', async (req: AuthRequest, res: Response) => {
  try {
    const models = await prisma.aIModel.findMany({
      where: { usecaseType: req.params.usecase },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    return res.json(models);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/models — upload new model
router.post('/', requireMinRole('HSE_MANAGER'), upload.single('modelFile'), async (req: AuthRequest, res: Response) => {
  try {
    const { usecaseType, subType, version, numClasses, classNames, mapAt50, precision, recall, notes } = req.body;
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'Model file required' });

    const model = await prisma.aIModel.create({
      data: {
        usecaseType,
        subType: subType || null,
        version,
        fileName: file.originalname,
        filePath: file.path,
        fileSizeMB: file.size / (1024 * 1024),
        numClasses: parseInt(numClasses),
        classNames: JSON.stringify(JSON.parse(classNames || '[]')),
        mapAt50: mapAt50 ? parseFloat(mapAt50) : null,
        precision: precision ? parseFloat(precision) : null,
        recall: recall ? parseFloat(recall) : null,
        notes,
        status: 'STAGING',
      },
    });
    return res.status(201).json(model);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/models/deploy/:id — deploy staging model
router.post('/deploy/:id', requireRole('ADMIN', 'HSE_MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    const model = await prisma.aIModel.findUnique({ where: { id: req.params.id } });
    if (!model) return res.status(404).json({ error: 'Model not found' });
    if (model.status !== 'STAGING') return res.status(400).json({ error: 'Only STAGING models can be deployed' });

    // Deprecate current deployed model for this usecase
    await prisma.aIModel.updateMany({
      where: { usecaseType: model.usecaseType, status: 'DEPLOYED' },
      data: { status: 'DEPRECATED' },
    });

    // Deploy new model
    const deployed = await prisma.aIModel.update({
      where: { id: req.params.id },
      data: { status: 'DEPLOYED', deployedAt: new Date(), deployedBy: req.user!.name },
    });

    // Notify inference engine via Redis
    await redis.publish('model:deploy', JSON.stringify({ usecaseType: model.usecaseType, modelId: model.id, filePath: model.filePath }));

    return res.json(deployed);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/models/rollback/:usecase — rollback to previous version
router.post('/rollback/:usecase', requireRole('ADMIN', 'HSE_MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    const models = await prisma.aIModel.findMany({
      where: { usecaseType: req.params.usecase, status: 'DEPRECATED' },
      orderBy: { deployedAt: 'desc' },
      take: 1,
    });

    if (!models.length) return res.status(400).json({ error: 'No previous version to roll back to' });
    const prev = models[0];

    await prisma.aIModel.updateMany({
      where: { usecaseType: req.params.usecase, status: 'DEPLOYED' },
      data: { status: 'STAGING' },
    });
    const rolledBack = await prisma.aIModel.update({
      where: { id: prev.id },
      data: { status: 'DEPLOYED', deployedAt: new Date(), deployedBy: req.user!.name },
    });

    await redis.publish('model:deploy', JSON.stringify({ usecaseType: prev.usecaseType, modelId: prev.id, filePath: prev.filePath }));

    return res.json(rolledBack);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
