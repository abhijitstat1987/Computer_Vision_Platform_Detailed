import { Router, Response } from 'express';
import { prisma } from '../index';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { requireRole, requireMinRole } from '../middleware/rbac';

const router = Router();
router.use(requireAuth);

// GET /api/projects
router.get('/', async (_req: AuthRequest, res: Response) => {
  try {
    const projects = await prisma.project.findMany({
      include: {
        site: true,
        milestones: { orderBy: { dueDate: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(projects);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/projects/:id
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const project = await prisma.project.findUnique({
      where: { id: req.params.id },
      include: {
        site: true,
        milestones: { orderBy: { dueDate: 'asc' } },
      },
    });
    if (!project) return res.status(404).json({ error: 'Not found' });
    return res.json(project);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/projects
router.post('/', requireMinRole('HSE_MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    const { siteId, name, description, startDate, endDate, owner, milestones } = req.body;
    const project = await prisma.project.create({
      data: {
        siteId,
        name,
        description,
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
        owner: owner || req.user!.id,
        milestones: milestones ? { create: milestones } : undefined,
      },
      include: { site: true, milestones: true },
    });
    return res.status(201).json(project);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/projects/:id
router.put('/:id', requireMinRole('SUPERVISOR'), async (req: AuthRequest, res: Response) => {
  try {
    const project = await prisma.project.update({
      where: { id: req.params.id },
      data: req.body,
      include: { site: true, milestones: true },
    });
    return res.json(project);
  } catch {
    return res.status(404).json({ error: 'Project not found' });
  }
});

// POST /api/projects/:id/milestones
router.post('/:id/milestones', requireMinRole('SUPERVISOR'), async (req: AuthRequest, res: Response) => {
  try {
    const { title, description, dueDate } = req.body;
    const milestone = await prisma.milestone.create({
      data: { projectId: req.params.id, title, description, dueDate: dueDate ? new Date(dueDate) : null },
    });
    return res.status(201).json(milestone);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/projects/:id/milestones/:milestoneId
router.put('/:id/milestones/:milestoneId', requireMinRole('SUPERVISOR'), async (req: AuthRequest, res: Response) => {
  try {
    const { status, ...rest } = req.body;
    const updateData: any = { ...rest };
    if (status) {
      updateData.status = status;
      if (status === 'completed') updateData.completedAt = new Date();
    }
    const milestone = await prisma.milestone.update({ where: { id: req.params.milestoneId }, data: updateData });
    return res.json(milestone);
  } catch {
    return res.status(404).json({ error: 'Milestone not found' });
  }
});

export default router;
