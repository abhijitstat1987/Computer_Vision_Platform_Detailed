import request from 'supertest';
import express from 'express';
import modelRoutes from '../../src/routes/models';
import { mockPrisma, mockRedis } from '../setup';
import { ADMIN_USER, OPERATOR_USER, ADMIN_TOKEN, OPERATOR_TOKEN } from '../helpers';

const app = express();
app.use(express.json());
app.use('/api/models', modelRoutes);

const MOCK_MODEL = {
  id: 'model-ppe-001',
  usecaseType: 'ppe',
  version: '1.2.0',
  status: 'DEPLOYED',
  filePath: '/models/ppe_v1.2.0.pt',
  accuracy: 0.94,
  precision: 0.91,
  recall: 0.89,
  classNames: JSON.stringify(['no_helmet', 'no_jacket', 'no_shoe']),
  uploadedAt: new Date().toISOString(),
};

describe('GET /api/models', () => {
  it('returns model list', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.aIModel.findMany.mockResolvedValue([MOCK_MODEL]);

    const res = await request(app)
      .get('/api/models')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].usecaseType).toBe('ppe');
  });

  it('filters by usecase type', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.aIModel.findMany.mockResolvedValue([MOCK_MODEL]);

    await request(app)
      .get('/api/models?usecase=ppe')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    const where = (mockPrisma.aIModel.findMany.mock.calls[0][0] as any).where;
    expect(where.usecaseType).toBe('ppe');
  });

  it('returns 401 without auth', async () => {
    const res = await request(app).get('/api/models');
    expect(res.status).toBe(401);
  });
});

describe('GET /api/models/:usecase/metrics', () => {
  it('returns deployed model metrics', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.aIModel.findUnique.mockResolvedValue(MOCK_MODEL);

    const res = await request(app)
      .get('/api/models/ppe/metrics')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.accuracy).toBe(0.94);
  });

  it('returns 404 if no deployed model', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.aIModel.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .get('/api/models/tamper/metrics')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(404);
  });
});

describe('POST /api/models/deploy/:id', () => {
  it('promotes STAGING model to DEPLOYED and deprecates current DEPLOYED', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.aIModel.findUnique.mockResolvedValue({ ...MOCK_MODEL, status: 'STAGING' });
    mockPrisma.aIModel.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.aIModel.update.mockResolvedValue({ ...MOCK_MODEL, status: 'DEPLOYED' });
    mockRedis.publish.mockResolvedValue(1);

    const res = await request(app)
      .post('/api/models/deploy/model-ppe-001')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    // Should deprecate current deployed
    expect(mockPrisma.aIModel.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'DEPRECATED' } }),
    );
    // Should publish hot-reload event to Redis
    expect(mockRedis.publish).toHaveBeenCalledWith(
      'model:deploy',
      expect.stringContaining('ppe'),
    );
  });

  it('returns 400 if model is not in STAGING status', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.aIModel.findUnique.mockResolvedValue({ ...MOCK_MODEL, status: 'DEPLOYED' });

    const res = await request(app)
      .post('/api/models/deploy/model-ppe-001')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(400);
  });

  it('returns 403 for OPERATOR', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(OPERATOR_USER);
    const res = await request(app)
      .post('/api/models/deploy/model-ppe-001')
      .set('Authorization', `Bearer ${OPERATOR_TOKEN}`);
    expect(res.status).toBe(403);
  });
});

describe('POST /api/models/rollback/:usecase', () => {
  it('reverts most recent DEPRECATED model', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.aIModel.findUnique.mockResolvedValue({ ...MOCK_MODEL, status: 'DEPRECATED' });
    mockPrisma.aIModel.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.aIModel.update.mockResolvedValue({ ...MOCK_MODEL, status: 'DEPLOYED' });
    mockRedis.publish.mockResolvedValue(1);

    const res = await request(app)
      .post('/api/models/rollback/ppe')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(mockRedis.publish).toHaveBeenCalled();
  });

  it('returns 404 if no deprecated model to roll back', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.aIModel.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/models/rollback/ppe')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(404);
  });
});
