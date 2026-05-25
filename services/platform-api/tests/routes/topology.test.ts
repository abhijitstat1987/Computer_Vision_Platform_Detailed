import request from 'supertest';
import express from 'express';
import topologyRoutes from '../../src/routes/topology';
import { mockPrisma, mockRedis } from '../setup';
import { ADMIN_USER, ADMIN_TOKEN, VIEWER_TOKEN, makeToken } from '../helpers';

const app = express();
app.use(express.json());
app.use('/api/topology', topologyRoutes);

const MOCK_NODE = {
  id: 'node-001',
  type: 'camera',
  label: 'CAM-001',
  x: 100,
  y: 200,
  data: JSON.stringify({ cameraId: 'cam-001' }),
};

const MOCK_EDGE = {
  id: 'edge-001',
  sourceId: 'node-001',
  targetId: 'node-002',
  label: 'feeds',
};

describe('GET /api/topology', () => {
  it('returns nodes and edges', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.topologyNode.findMany.mockResolvedValue([MOCK_NODE]);
    mockPrisma.topologyEdge.findMany.mockResolvedValue([MOCK_EDGE]);

    const res = await request(app)
      .get('/api/topology')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.nodes).toHaveLength(1);
    expect(res.body.edges).toHaveLength(1);
  });

  it('returns 401 without auth', async () => {
    const res = await request(app).get('/api/topology');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/topology/nodes', () => {
  it('creates a node for ADMIN', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.topologyNode.create.mockResolvedValue({ ...MOCK_NODE, id: 'node-new' });

    const res = await request(app)
      .post('/api/topology/nodes')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ type: 'camera', label: 'CAM-002', x: 200, y: 300 });

    expect(res.status).toBe(201);
    expect(res.body.id).toBe('node-new');
  });

  it('returns 403 for VIEWER', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ ...ADMIN_USER, role: 'VIEWER' });
    const res = await request(app)
      .post('/api/topology/nodes')
      .set('Authorization', `Bearer ${VIEWER_TOKEN}`)
      .send({ type: 'camera', label: 'X', x: 0, y: 0 });
    expect(res.status).toBe(403);
  });
});

describe('PUT /api/topology/nodes/:id', () => {
  it('updates node position', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.topologyNode.update.mockResolvedValue({ ...MOCK_NODE, x: 150, y: 250 });

    const res = await request(app)
      .put('/api/topology/nodes/node-001')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ x: 150, y: 250 });

    expect(res.status).toBe(200);
    expect(res.body.x).toBe(150);
  });
});

describe('DELETE /api/topology/nodes/:id', () => {
  it('removes node', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.topologyNode.delete.mockResolvedValue(MOCK_NODE);

    const res = await request(app)
      .delete('/api/topology/nodes/node-001')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
  });
});

describe('POST /api/topology/edges', () => {
  it('creates an edge', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.topologyEdge.create.mockResolvedValue({ ...MOCK_EDGE, id: 'edge-new' });

    const res = await request(app)
      .post('/api/topology/edges')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ sourceId: 'node-001', targetId: 'node-003', label: 'feeds' });

    expect(res.status).toBe(201);
    expect(res.body.id).toBe('edge-new');
  });
});

describe('DELETE /api/topology/edges/:id', () => {
  it('removes edge', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.topologyEdge.delete.mockResolvedValue(MOCK_EDGE);

    const res = await request(app)
      .delete('/api/topology/edges/edge-001')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
  });
});

describe('GET /api/topology/status', () => {
  it('returns live status of all topology nodes', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.topologyNode.findMany.mockResolvedValue([MOCK_NODE]);
    mockRedis.get.mockResolvedValue('online');

    const res = await request(app)
      .get('/api/topology/status')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });
});
