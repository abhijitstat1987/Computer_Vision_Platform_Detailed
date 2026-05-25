import request from 'supertest';
import express from 'express';
import kpiRoutes from '../../src/routes/kpi';
import { mockPrisma, mockRedis } from '../setup';
import { ADMIN_USER, ADMIN_TOKEN } from '../helpers';

const app = express();
app.use(express.json());
app.use('/api/kpi', kpiRoutes);

describe('GET /api/kpi/summary', () => {
  it('returns KPI summary with counts and rate', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.violation.count.mockResolvedValue(120);
    mockPrisma.camera.count.mockResolvedValue(16);
    mockPrisma.violation.groupBy.mockResolvedValue([
      { severity: 'CRITICAL', _count: { id: 5 } },
      { severity: 'HIGH',     _count: { id: 80 } },
    ]);
    mockPrisma.$queryRaw.mockResolvedValue([{ avg_confidence: 0.88 }]);

    const res = await request(app)
      .get('/api/kpi/summary')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('totalViolations');
    expect(res.body).toHaveProperty('bySeverity');
  });

  it('returns 401 without auth', async () => {
    const res = await request(app).get('/api/kpi/summary');
    expect(res.status).toBe(401);
  });
});

describe('GET /api/kpi/usecase/:type', () => {
  it('returns per-usecase KPI metrics', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.violation.count.mockResolvedValue(45);
    mockPrisma.violation.groupBy.mockResolvedValue([
      { status: 'OPEN', _count: { id: 20 } },
      { status: 'ACKNOWLEDGED', _count: { id: 25 } },
    ]);
    mockPrisma.$queryRaw.mockResolvedValue([{ avg_confidence: 0.87, avg_response_min: 4.2 }]);

    const res = await request(app)
      .get('/api/kpi/usecase/ppe')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('usecaseType', 'ppe');
    expect(res.body).toHaveProperty('total');
  });
});

describe('GET /api/kpi/daily', () => {
  it('returns last-30-days daily trend', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.$queryRaw.mockResolvedValue([
      { date: '2026-05-20', count: 8 },
      { date: '2026-05-21', count: 12 },
    ]);

    const res = await request(app)
      .get('/api/kpi/daily')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });
});

describe('GET /api/kpi/all-usecases', () => {
  it('returns summary for every usecase type', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.violation.groupBy.mockResolvedValue([
      { usecaseType: 'ppe',  _count: { id: 40 } },
      { usecaseType: 'fire', _count: { id: 10 } },
    ]);

    const res = await request(app)
      .get('/api/kpi/all-usecases')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });
});
