import request from 'supertest';
import express from 'express';
import cameraRoutes from '../../src/routes/cameras';
import { mockPrisma, mockRedis } from '../setup';
import { ADMIN_USER, OPERATOR_USER, makeToken, ADMIN_TOKEN, SUPERVISOR_TOKEN, OPERATOR_TOKEN, CONTRACTOR_TOKEN } from '../helpers';

const app = express();
app.use(express.json());
app.use('/api/cameras', cameraRoutes);

const MOCK_CAMERA = {
  id: 'cam-001',
  name: 'CAM-PA1-001',
  rtspUrl: '0',
  rtspUrlSub: null,
  zoneId: 'zone-pa01',
  areaId: 'area-rba',
  ipAddress: '127.0.0.1',
  make: 'Laptop',
  model: 'Built-in Webcam',
  fps: 25,
  inferFps: 10,
  status: 'ONLINE',
  isActive: true,
  enabledUsecases: JSON.stringify(['ppe', 'fire']),
  vaServerId: 'va-server-01',
  zone: { id: 'zone-pa01', name: 'Process Area 1' },
  area: { id: 'area-rba', name: 'Reactor Block A' },
};

function authDB(user = ADMIN_USER) {
  mockPrisma.user.findUnique.mockResolvedValue(user);
}

describe('GET /api/cameras', () => {
  it('returns camera list enriched with Redis live status', async () => {
    authDB();
    mockPrisma.camera.findMany.mockResolvedValue([MOCK_CAMERA]);
    mockRedis.get.mockResolvedValue('online');

    const res = await request(app)
      .get('/api/cameras')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].liveStatus).toBe('online');
    expect(res.body[0].name).toBe('CAM-PA1-001');
  });

  it('filters by zoneId query param', async () => {
    authDB();
    mockPrisma.camera.findMany.mockResolvedValue([]);
    mockRedis.get.mockResolvedValue(null);

    await request(app)
      .get('/api/cameras?zoneId=zone-pa01')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(mockPrisma.camera.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ zoneId: 'zone-pa01' }) }),
    );
  });

  it('returns 403 for CONTRACTOR role', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ ...OPERATOR_USER, role: 'CONTRACTOR' });
    const res = await request(app)
      .get('/api/cameras')
      .set('Authorization', `Bearer ${CONTRACTOR_TOKEN}`);
    expect(res.status).toBe(403);
  });

  it('returns 401 without auth', async () => {
    const res = await request(app).get('/api/cameras');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/cameras', () => {
  it('creates camera and returns 201', async () => {
    authDB();
    mockPrisma.camera.create.mockResolvedValue({ ...MOCK_CAMERA, id: 'cam-new' });

    const res = await request(app)
      .post('/api/cameras')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ name: 'New Cam', rtspUrl: 'rtsp://1.2.3.4/stream', zoneId: 'zone-pa01', areaId: 'area-rba' });

    expect(res.status).toBe(201);
    expect(res.body.id).toBe('cam-new');
  });

  it('serialises enabledUsecases as JSON string in DB call', async () => {
    authDB();
    mockPrisma.camera.create.mockResolvedValue(MOCK_CAMERA);

    await request(app)
      .post('/api/cameras')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ name: 'Cam', rtspUrl: 'rtsp://x', zoneId: 'z1', enabledUsecases: ['ppe', 'fire'] });

    const callArgs = mockPrisma.camera.create.mock.calls[0][0] as any;
    expect(callArgs.data.enabledUsecases).toBe(JSON.stringify(['ppe', 'fire']));
  });

  it('returns 403 for OPERATOR (insufficient role)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(OPERATOR_USER);
    const res = await request(app)
      .post('/api/cameras')
      .set('Authorization', `Bearer ${OPERATOR_TOKEN}`)
      .send({ name: 'Cam', rtspUrl: 'rtsp://x', zoneId: 'z1' });
    expect(res.status).toBe(403);
  });
});

describe('PUT /api/cameras/:id', () => {
  it('updates camera for SUPERVISOR+', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ ...ADMIN_USER, role: 'SUPERVISOR' });
    mockPrisma.camera.update.mockResolvedValue({ ...MOCK_CAMERA, name: 'Updated' });

    const res = await request(app)
      .put('/api/cameras/cam-001')
      .set('Authorization', `Bearer ${SUPERVISOR_TOKEN}`)
      .send({ name: 'Updated' });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Updated');
  });

  it('returns 403 for OPERATOR', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(OPERATOR_USER);
    const res = await request(app)
      .put('/api/cameras/cam-001')
      .set('Authorization', `Bearer ${OPERATOR_TOKEN}`)
      .send({ name: 'x' });
    expect(res.status).toBe(403);
  });

  it('returns 404 when camera not found', async () => {
    authDB();
    mockPrisma.camera.update.mockRejectedValue(new Error('Not found'));
    const res = await request(app)
      .put('/api/cameras/nonexistent')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ name: 'x' });
    expect(res.status).toBe(404);
  });
});

describe('GET /api/cameras/:id/health', () => {
  it('returns health data merged with Redis live values', async () => {
    authDB();
    mockPrisma.streamHealth.findFirst.mockResolvedValue({ cameraId: 'cam-001', fps: 9.8, isConnected: true });
    mockRedis.get.mockResolvedValueOnce('online').mockResolvedValueOnce('9.8');

    const res = await request(app)
      .get('/api/cameras/cam-001/health')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.liveStatus).toBe('online');
    expect(res.body.liveFps).toBe(9.8);
  });
});

describe('GET /api/cameras/:id/snapshot', () => {
  it('returns JPEG buffer when snapshot exists in Redis', async () => {
    authDB();
    const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]); // JPEG magic bytes
    mockRedis.get.mockResolvedValue(fakeJpeg.toString('base64'));

    const res = await request(app)
      .get('/api/cameras/cam-001/snapshot')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/image\/jpeg/);
  });

  it('returns 404 when no snapshot in Redis', async () => {
    authDB();
    mockRedis.get.mockResolvedValue(null);
    const res = await request(app)
      .get('/api/cameras/cam-001/snapshot')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(404);
  });
});

describe('POST /api/cameras/:id/zones', () => {
  it('creates a camera zone for SUPERVISOR+', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ ...ADMIN_USER, role: 'SUPERVISOR' });
    mockPrisma.cameraZone.create.mockResolvedValue({ id: 'cz-1', cameraId: 'cam-001', name: 'Zone A', usecaseType: 'ppe' });

    const res = await request(app)
      .post('/api/cameras/cam-001/zones')
      .set('Authorization', `Bearer ${SUPERVISOR_TOKEN}`)
      .send({ name: 'Zone A', usecaseType: 'ppe', polygonJson: [[0,0],[100,0],[100,100],[0,100]] });

    expect(res.status).toBe(201);
    expect(res.body.name).toBe('Zone A');
  });
});

describe('GET /api/cameras/:id/zones', () => {
  it('returns active zones with alert rules', async () => {
    authDB();
    mockPrisma.cameraZone.findMany.mockResolvedValue([{ id: 'cz-1', name: 'Zone A', alertRule: null }]);

    const res = await request(app)
      .get('/api/cameras/cam-001/zones')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });
});

describe('DELETE /api/cameras/:id/zones/:zoneId', () => {
  it('soft-deletes zone (sets isActive=false)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ ...ADMIN_USER, role: 'SUPERVISOR' });
    mockPrisma.cameraZone.update.mockResolvedValue({ id: 'cz-1', isActive: false });

    const res = await request(app)
      .delete('/api/cameras/cam-001/zones/cz-1')
      .set('Authorization', `Bearer ${SUPERVISOR_TOKEN}`);

    expect(res.status).toBe(200);
    expect(mockPrisma.cameraZone.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { isActive: false } }),
    );
  });
});
