import request from 'supertest';
import express from 'express';
import violationRoutes from '../../src/routes/violations';
import { mockPrisma } from '../setup';
import { ADMIN_USER, OPERATOR_USER, makeToken, ADMIN_TOKEN, OPERATOR_TOKEN, VIEWER_TOKEN } from '../helpers';

const app = express();
app.use(express.json());
app.use('/api/violations', violationRoutes);

const MOCK_VIOLATION = {
  id: 'viol-001',
  cameraId: 'cam-001',
  zoneId: 'zone-pa01',
  usecaseType: 'ppe',
  severity: 'HIGH',
  status: 'OPEN',
  confidence: 0.91,
  detectedAt: new Date().toISOString(),
  screenshotPath: '/mnt/nas/screenshots/viol-001.jpg',
  clipPath: null,
  clipUrl: null,
  camera: { id: 'cam-001', name: 'CAM-001', zone: {}, area: {} },
  contractorAction: null,
};

describe('GET /api/violations', () => {
  it('returns paginated violations', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.violation.findMany.mockResolvedValue([MOCK_VIOLATION]);
    mockPrisma.violation.count.mockResolvedValue(1);

    const res = await request(app)
      .get('/api/violations')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.total).toBe(1);
    expect(res.body.page).toBe(1);
    expect(res.body.pages).toBe(1);
  });

  it('respects page and limit query params', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.violation.findMany.mockResolvedValue([]);
    mockPrisma.violation.count.mockResolvedValue(100);

    await request(app)
      .get('/api/violations?page=3&limit=20')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(mockPrisma.violation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 40, take: 20 }),
    );
  });

  it('clamps limit to 200 max', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.violation.findMany.mockResolvedValue([]);
    mockPrisma.violation.count.mockResolvedValue(0);

    await request(app)
      .get('/api/violations?limit=999')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(mockPrisma.violation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 200 }),
    );
  });

  it('filters by zoneId, severity, status, usecaseType', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.violation.findMany.mockResolvedValue([]);
    mockPrisma.violation.count.mockResolvedValue(0);

    await request(app)
      .get('/api/violations?zoneId=zone-pa01&severity=HIGH&status=OPEN&usecaseType=ppe')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    const where = (mockPrisma.violation.findMany.mock.calls[0][0] as any).where;
    expect(where.zoneId).toBe('zone-pa01');
    expect(where.severity).toBe('HIGH');
    expect(where.status).toBe('OPEN');
    expect(where.usecaseType).toBe('ppe');
  });

  it('filters by date range', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.violation.findMany.mockResolvedValue([]);
    mockPrisma.violation.count.mockResolvedValue(0);

    const from = '2026-01-01';
    const to   = '2026-05-01';
    await request(app)
      .get(`/api/violations?from=${from}&to=${to}`)
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    const where = (mockPrisma.violation.findMany.mock.calls[0][0] as any).where;
    expect(where.detectedAt.gte).toEqual(new Date(from));
    expect(where.detectedAt.lte).toEqual(new Date(to));
  });

  it('returns 401 without auth', async () => {
    const res = await request(app).get('/api/violations');
    expect(res.status).toBe(401);
  });
});

describe('GET /api/violations/stats', () => {
  it('returns aggregated stats', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.violation.count.mockResolvedValue(42);
    mockPrisma.violation.groupBy.mockResolvedValue([]);
    mockPrisma.$queryRaw.mockResolvedValue([]);

    const res = await request(app)
      .get('/api/violations/stats')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(42);
    expect(res.body).toHaveProperty('bySeverity');
    expect(res.body).toHaveProperty('byUsecase');
    expect(res.body).toHaveProperty('byStatus');
    expect(res.body).toHaveProperty('byDay');
  });
});

describe('GET /api/violations/:id', () => {
  it('returns a single violation', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.violation.findUnique.mockResolvedValue(MOCK_VIOLATION);

    const res = await request(app)
      .get('/api/violations/viol-001')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.id).toBe('viol-001');
  });

  it('returns 404 for unknown violation', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.violation.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .get('/api/violations/nonexistent')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(404);
  });
});

describe('PUT /api/violations/:id/acknowledge', () => {
  it('acknowledges violation for OPERATOR+', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(OPERATOR_USER);
    mockPrisma.violation.update.mockResolvedValue({ ...MOCK_VIOLATION, status: 'ACKNOWLEDGED' });

    const res = await request(app)
      .put('/api/violations/viol-001/acknowledge')
      .set('Authorization', `Bearer ${OPERATOR_TOKEN}`)
      .send({ note: 'Worker corrected PPE on site.' });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ACKNOWLEDGED');
    expect(mockPrisma.violation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'ACKNOWLEDGED',
          acknowledgeNote: 'Worker corrected PPE on site.',
        }),
      }),
    );
  });

  it('returns 403 for VIEWER', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ ...ADMIN_USER, role: 'VIEWER' });
    const res = await request(app)
      .put('/api/violations/viol-001/acknowledge')
      .set('Authorization', `Bearer ${VIEWER_TOKEN}`)
      .send({ note: 'test' });
    expect(res.status).toBe(403);
  });

  it('returns 404 when violation not found', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(OPERATOR_USER);
    mockPrisma.violation.update.mockRejectedValue(new Error('not found'));
    const res = await request(app)
      .put('/api/violations/bad/acknowledge')
      .set('Authorization', `Bearer ${OPERATOR_TOKEN}`)
      .send({ note: '' });
    expect(res.status).toBe(404);
  });
});

describe('PUT /api/violations/:id/status', () => {
  it('updates status', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(OPERATOR_USER);
    mockPrisma.violation.update.mockResolvedValue({ ...MOCK_VIOLATION, status: 'RESOLVED' });

    const res = await request(app)
      .put('/api/violations/viol-001/status')
      .set('Authorization', `Bearer ${OPERATOR_TOKEN}`)
      .send({ status: 'RESOLVED' });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('RESOLVED');
  });
});

describe('GET /api/violations/:id/clip', () => {
  it('returns clip URL when clipUrl set', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.violation.findUnique.mockResolvedValue({ ...MOCK_VIOLATION, clipUrl: 'https://s3.example.com/clip.mp4' });

    const res = await request(app)
      .get('/api/violations/viol-001/clip')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.url).toContain('s3.example.com');
  });

  it('returns local api URL when only clipPath set', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.violation.findUnique.mockResolvedValue({ ...MOCK_VIOLATION, clipPath: '/mnt/nas/clips/viol-001.mp4', clipUrl: null });

    const res = await request(app)
      .get('/api/violations/viol-001/clip')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.url).toContain('/api/clips/');
  });

  it('returns 404 when no clip', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.violation.findUnique.mockResolvedValue({ ...MOCK_VIOLATION, clipPath: null, clipUrl: null });

    const res = await request(app)
      .get('/api/violations/viol-001/clip')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(404);
  });
});

describe('GET /api/violations/:id/screenshot', () => {
  it('returns screenshot URL when screenshotPath exists', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.violation.findUnique.mockResolvedValue(MOCK_VIOLATION);

    const res = await request(app)
      .get('/api/violations/viol-001/screenshot')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.url).toContain('/api/clips/screenshot/');
  });

  it('returns 404 when no screenshot', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.violation.findUnique.mockResolvedValue({ ...MOCK_VIOLATION, screenshotPath: null });

    const res = await request(app)
      .get('/api/violations/viol-001/screenshot')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(404);
  });
});
