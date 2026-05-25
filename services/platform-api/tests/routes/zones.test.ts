import request from 'supertest';
import express from 'express';
import zoneRoutes from '../../src/routes/zones';
import { mockPrisma } from '../setup';
import { ADMIN_USER, ADMIN_TOKEN, SUPERVISOR_TOKEN, makeToken } from '../helpers';

const app = express();
app.use(express.json());
app.use('/api/zones', zoneRoutes);

const MOCK_ZONE = {
  id: 'zone-pa01',
  siteId: 'site-bina',
  name: 'Process Area 1',
  code: 'PA-01',
  areas: [{ id: 'area-rba', name: 'Reactor Block A' }],
  _count: { cameras: 4 },
};

describe('GET /api/zones', () => {
  it('returns zones with area and camera count', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.zone.findMany.mockResolvedValue([MOCK_ZONE]);

    const res = await request(app)
      .get('/api/zones')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].code).toBe('PA-01');
  });

  it('returns 401 without auth', async () => {
    const res = await request(app).get('/api/zones');
    expect(res.status).toBe(401);
  });
});

describe('GET /api/zones/flat', () => {
  it('returns flat zone list without nested includes', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.zone.findMany.mockResolvedValue([{ id: 'zone-pa01', name: 'Process Area 1', code: 'PA-01' }]);

    const res = await request(app)
      .get('/api/zones/flat')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });
});

describe('POST /api/zones', () => {
  it('creates zone for ADMIN', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.zone.create.mockResolvedValue({ ...MOCK_ZONE, id: 'zone-new' });

    const res = await request(app)
      .post('/api/zones')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ name: 'New Zone', code: 'NZ-01', siteId: 'site-bina' });

    expect(res.status).toBe(201);
    expect(res.body.id).toBe('zone-new');
  });

  it('returns 400 when name or code missing', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    const res = await request(app)
      .post('/api/zones')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ siteId: 'site-bina' });
    expect(res.status).toBe(400);
  });

  it('returns 403 for SUPERVISOR', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ ...ADMIN_USER, role: 'SUPERVISOR' });
    const res = await request(app)
      .post('/api/zones')
      .set('Authorization', `Bearer ${SUPERVISOR_TOKEN}`)
      .send({ name: 'Z', code: 'Z-01', siteId: 'site-bina' });
    expect(res.status).toBe(403);
  });
});

describe('POST /api/zones/:id/areas', () => {
  it('adds area to zone', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.area.create.mockResolvedValue({ id: 'area-new', zoneId: 'zone-pa01', name: 'New Area', code: 'NA-01' });

    const res = await request(app)
      .post('/api/zones/zone-pa01/areas')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ name: 'New Area', code: 'NA-01' });

    expect(res.status).toBe(201);
    expect(res.body.id).toBe('area-new');
  });
});

describe('GET /api/zones/:id/violations/heatmap', () => {
  it('returns heatmap data grouped by camera', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.violation.groupBy.mockResolvedValue([
      { cameraId: 'cam-001', _count: { id: 12 } },
    ]);

    const res = await request(app)
      .get('/api/zones/zone-pa01/violations/heatmap')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });
});
