import { Router, Response } from 'express';
import multer from 'multer';
import { prisma } from '../index';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { requireMinRole } from '../middleware/rbac';

const router = Router();
router.use(requireAuth);

const upload = multer({ dest: '/tmp/evidence', limits: { fileSize: 50 * 1024 * 1024 } });

// GET /api/contractors/violations — only violations assigned to this contractor
router.get('/violations', async (req: AuthRequest, res: Response) => {
  try {
    const { status } = req.query;
    const where: any = {};

    if (req.user!.role === 'CONTRACTOR') {
      where.contractorAction = { assignedTo: req.user!.id };
    }
    if (status) where.status = status;

    const violations = await prisma.violation.findMany({
      where,
      include: {
        camera: { include: { zone: true, area: true } },
        contractorAction: true,
      },
      orderBy: { detectedAt: 'desc' },
    });

    return res.json(violations);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/contractors/violations/:id/action — accept, reject, defer, escalate
router.put('/violations/:id/action', async (req: AuthRequest, res: Response) => {
  try {
    const { actionType, note } = req.body;

    const action = await prisma.contractorAction.upsert({
      where: { violationId: req.params.id },
      update: { actionType, note, completedAt: ['ACCEPT', 'REJECT'].includes(actionType) ? new Date() : null },
      create: {
        violationId: req.params.id,
        assignedTo: req.user!.id,
        actionType,
        note,
        completedAt: ['ACCEPT', 'REJECT'].includes(actionType) ? new Date() : null,
      },
    });

    await prisma.violation.update({
      where: { id: req.params.id },
      data: { status: actionType === 'ACCEPT' ? 'IN_PROGRESS' : actionType === 'REJECT' ? 'FALSE_POSITIVE' : 'ACKNOWLEDGED' },
    });

    return res.json(action);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/contractors/violations/:id/evidence — upload before/after photo
router.post('/violations/:id/evidence', upload.single('photo'), async (req: AuthRequest, res: Response) => {
  try {
    const { phase } = req.body; // 'before' or 'after'
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'Photo required' });

    const fileUrl = `/evidence/${file.filename}`;
    const updateData: any = phase === 'before' ? { beforeImgUrl: fileUrl } : { afterImgUrl: fileUrl };

    const action = await prisma.contractorAction.update({
      where: { violationId: req.params.id },
      data: updateData,
    });

    if (phase === 'after') {
      await prisma.violation.update({ where: { id: req.params.id }, data: { status: 'RESOLVED' } });
    }

    return res.json(action);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/contractors/violations/:id/assign — assign to contractor (HSE_MANAGER+)
router.post('/violations/:id/assign', requireMinRole('SUPERVISOR'), async (req: AuthRequest, res: Response) => {
  try {
    const { contractorUserId, note } = req.body;

    const action = await prisma.contractorAction.upsert({
      where: { violationId: req.params.id },
      update: { assignedTo: contractorUserId, note },
      create: { violationId: req.params.id, assignedTo: contractorUserId, actionType: 'ACCEPT', note },
    });

    await prisma.violation.update({ where: { id: req.params.id }, data: { status: 'IN_PROGRESS' } });

    return res.json(action);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
