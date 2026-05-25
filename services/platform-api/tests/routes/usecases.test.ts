import request from 'supertest';
import express from 'express';
import usecaseRoutes from '../../src/routes/usecases';
import { mockPrisma } from '../setup';
import { ADMIN_USER, ADMIN_TOKEN, OPERATOR_TOKEN, makeToken } from '../helpers';

const app = express();
app.use(express.json());
app.use('/api/usecases', usecaseRoutes);

const MOCK_TEMPLATE = {
  id: 'tmpl-ppe',
  type: 'ppe',
  name: 'PPE Detection',
  description: 'Detect missing helmet, jacket, shoes',
  defaultConfig: JSON.stringify({ confidenceMin: 0.7, classes: ['no_helmet', 'no_jacket', 'no_shoe'] }),
  isEnabled: true,
};

const MOCK_INSTANCE = {
  id: 'inst-001',
  templateType: 'ppe',
  cameraId: 'cam-001',
  zoneId: null,
  config: JSON.stringify({ confidenceMin: 0.75 }),
  isActive: true,
};

describe('GET /api/usecases/templates', () => {
  it('returns all usecase templates', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.usecaseTemplate.findMany.mockResolvedValue([MOCK_TEMPLATE]);

    const res = await request(app)
      .get('/api/usecases/templates')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].type).toBe('ppe');
  });

  it('returns 401 without auth', async () => {
    const res = await request(app).get('/api/usecases/templates');
    expect(res.status).toBe(401);
  });
});

describe('GET /api/usecases/templates/:type', () => {
  it('returns a single template by type', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.usecaseTemplate.findUnique.mockResolvedValue(MOCK_TEMPLATE);

    const res = await request(app)
      .get('/api/usecases/templates/ppe')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.type).toBe('ppe');
  });

  it('returns 404 when template not found', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.usecaseTemplate.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .get('/api/usecases/templates/unknown')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(404);
  });
});

describe('PUT /api/usecases/templates/:type', () => {
  it('updates template config for HSE_MANAGER+', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.usecaseTemplate.update.mockResolvedValue({ ...MOCK_TEMPLATE, isEnabled: false });

    const res = await request(app)
      .put('/api/usecases/templates/ppe')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ isEnabled: false });

    expect(res.status).toBe(200);
    expect(res.body.isEnabled).toBe(false);
  });
});

describe('GET /api/usecases/instances', () => {
  it('returns active usecase instances', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.usecaseInstance.findMany.mockResolvedValue([MOCK_INSTANCE]);

    const res = await request(app)
      .get('/api/usecases/instances')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });
});

describe('POST /api/usecases/instances', () => {
  it('creates instance for SUPERVISOR+', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.usecaseInstance.create.mockResolvedValue({ ...MOCK_INSTANCE, id: 'inst-new' });

    const res = await request(app)
      .post('/api/usecases/instances')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ templateType: 'ppe', cameraId: 'cam-001', config: { confidenceMin: 0.75 } });

    expect(res.status).toBe(201);
    expect(res.body.id).toBe('inst-new');
  });

  it('returns 403 for OPERATOR', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ ...ADMIN_USER, role: 'OPERATOR' });
    const res = await request(app)
      .post('/api/usecases/instances')
      .set('Authorization', `Bearer ${OPERATOR_TOKEN}`)
      .send({ templateType: 'ppe', cameraId: 'cam-001' });
    expect(res.status).toBe(403);
  });
});

describe('PUT /api/usecases/instances/:id', () => {
  it('updates instance config', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.usecaseInstance.update.mockResolvedValue({ ...MOCK_INSTANCE, isActive: false });

    const res = await request(app)
      .put('/api/usecases/instances/inst-001')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ isActive: false });

    expect(res.status).toBe(200);
    expect(res.body.isActive).toBe(false);
  });
});

describe('DELETE /api/usecases/instances/:id', () => {
  it('deletes instance for SUPERVISOR+', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.usecaseInstance.delete.mockResolvedValue(MOCK_INSTANCE);

    const res = await request(app)
      .delete('/api/usecases/instances/inst-001')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
  });
});

describe('GET /api/usecases/studio/config', () => {
  it('returns full studio config (templates + instances)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.usecaseTemplate.findMany.mockResolvedValue([MOCK_TEMPLATE]);
    mockPrisma.usecaseInstance.findMany.mockResolvedValue([MOCK_INSTANCE]);

    const res = await request(app)
      .get('/api/usecases/studio/config')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('templates');
    expect(res.body).toHaveProperty('instances');
  });
});
