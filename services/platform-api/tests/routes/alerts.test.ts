import request from 'supertest';
import express from 'express';
import alertRoutes from '../../src/routes/alerts';
import { mockPrisma } from '../setup';
import { ADMIN_USER, OPERATOR_USER, ADMIN_TOKEN, OPERATOR_TOKEN, VIEWER_TOKEN, makeToken } from '../helpers';

const app = express();
app.use(express.json());
app.use('/api/alerts', alertRoutes);

const MOCK_RULE = {
  id: 'rule-001',
  usecaseType: 'ppe',
  isGlobal: true,
  isActive: true,
  confidenceMin: 0.7,
  cooldownSecs: 30,
  maxAlertsPerHr: 10,
  severity: 'HIGH',
  notifyEmails: JSON.stringify(['hse@dsms.io']),
  notifyPhones: JSON.stringify([]),
  notifyRoles: JSON.stringify(['HSE_MANAGER', 'SUPERVISOR']),
  schedule: null,
};

describe('GET /api/alerts/rules', () => {
  it('returns all alert rules', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.alertRule.findMany.mockResolvedValue([MOCK_RULE]);

    const res = await request(app)
      .get('/api/alerts/rules')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].usecaseType).toBe('ppe');
  });

  it('returns 401 without auth', async () => {
    const res = await request(app).get('/api/alerts/rules');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/alerts/rules', () => {
  it('creates an alert rule for HSE_MANAGER+', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ ...ADMIN_USER, role: 'HSE_MANAGER' });
    mockPrisma.alertRule.create.mockResolvedValue({ ...MOCK_RULE, id: 'rule-new' });

    const res = await request(app)
      .post('/api/alerts/rules')
      .set('Authorization', `Bearer ${makeToken({ role: 'HSE_MANAGER' })}`)
      .send({
        usecaseType: 'fire',
        confidenceMin: 0.8,
        cooldownSecs: 60,
        maxAlertsPerHr: 5,
        isGlobal: true,
        notifyEmails: ['hse@dsms.io'],
        notifyRoles: ['HSE_MANAGER'],
      });

    expect(res.status).toBe(201);
    expect(res.body.id).toBe('rule-new');
  });

  it('returns 403 for OPERATOR', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(OPERATOR_USER);
    const res = await request(app)
      .post('/api/alerts/rules')
      .set('Authorization', `Bearer ${OPERATOR_TOKEN}`)
      .send({ usecaseType: 'fire' });
    expect(res.status).toBe(403);
  });
});

describe('PUT /api/alerts/rules/:id', () => {
  it('updates rule isActive flag', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.alertRule.update.mockResolvedValue({ ...MOCK_RULE, isActive: false });

    const res = await request(app)
      .put('/api/alerts/rules/rule-001')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ isActive: false });

    expect(res.status).toBe(200);
    expect(res.body.isActive).toBe(false);
  });

  it('returns 404 when rule not found', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.alertRule.update.mockRejectedValue(new Error('not found'));

    const res = await request(app)
      .put('/api/alerts/rules/bad-id')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ isActive: false });

    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/alerts/rules/:id', () => {
  it('deletes rule for ADMIN', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.alertRule.delete.mockResolvedValue(MOCK_RULE);

    const res = await request(app)
      .delete('/api/alerts/rules/rule-001')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
  });

  it('returns 403 for VIEWER', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ ...ADMIN_USER, role: 'VIEWER' });
    const res = await request(app)
      .delete('/api/alerts/rules/rule-001')
      .set('Authorization', `Bearer ${VIEWER_TOKEN}`);
    expect(res.status).toBe(403);
  });
});

describe('POST /api/alerts/test', () => {
  it('triggers a test alert broadcast', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);

    const res = await request(app)
      .post('/api/alerts/test')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ usecaseType: 'ppe', cameraId: 'cam-001', severity: 'HIGH' });

    expect(res.status).toBe(200);
  });
});
