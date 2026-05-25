import { Router, Response } from 'express';
import { prisma, redis } from '../index';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { requireRole } from '../middleware/rbac';

const router = Router();
router.use(requireAuth);

// GET /api/topology — full topology graph (nodes + edges)
router.get('/', async (_req: AuthRequest, res: Response) => {
  try {
    const [nodes, edges] = await Promise.all([
      prisma.topologyNode.findMany({ orderBy: { nodeType: 'asc' } }),
      prisma.topologyEdge.findMany(),
    ]);

    // Enrich nodes with live status from Redis
    const enriched = await Promise.all(
      nodes.map(async (node) => {
        if (node.ipAddress) {
          const alive = await redis.get(`topology:${node.ipAddress}:alive`);
          return { ...node, isAlive: alive === '1' };
        }
        return { ...node, isAlive: null };
      })
    );

    return res.json({ nodes: enriched, edges });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/topology/nodes
router.get('/nodes', async (_req: AuthRequest, res: Response) => {
  try {
    const nodes = await prisma.topologyNode.findMany({ orderBy: { nodeType: 'asc' } });
    return res.json(nodes);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/topology/nodes
router.post('/nodes', requireRole('ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    const node = await prisma.topologyNode.create({ data: req.body });
    return res.status(201).json(node);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/topology/nodes/:id
router.put('/nodes/:id', requireRole('ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    const node = await prisma.topologyNode.update({ where: { id: req.params.id }, data: req.body });
    return res.json(node);
  } catch {
    return res.status(404).json({ error: 'Node not found' });
  }
});

// DELETE /api/topology/nodes/:id
router.delete('/nodes/:id', requireRole('ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    await prisma.topologyNode.delete({ where: { id: req.params.id } });
    return res.json({ message: 'Deleted' });
  } catch {
    return res.status(404).json({ error: 'Not found' });
  }
});

// POST /api/topology/edges
router.post('/edges', requireRole('ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    const edge = await prisma.topologyEdge.create({ data: req.body });
    return res.status(201).json(edge);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/topology/edges/:id
router.delete('/edges/:id', requireRole('ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    await prisma.topologyEdge.delete({ where: { id: req.params.id } });
    return res.json({ message: 'Deleted' });
  } catch {
    return res.status(404).json({ error: 'Not found' });
  }
});

// GET /api/topology/status — network health summary
router.get('/status', async (_req: AuthRequest, res: Response) => {
  try {
    const [vaServers, cameras, dbPing] = await Promise.all([
      prisma.vAServer.findMany({ select: { id: true, name: true, status: true, lastHeartbeat: true } }),
      prisma.camera.groupBy({ by: ['status'], _count: true }),
      prisma.$queryRaw`SELECT 1`,
    ]);

    return res.json({
      database: { status: 'online' },
      vaServers,
      cameras: cameras.reduce((acc, r) => ({ ...acc, [r.status]: r._count }), {}),
    });
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
