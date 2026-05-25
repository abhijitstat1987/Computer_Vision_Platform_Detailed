import request from 'supertest';
import express from 'express';
import healthRoutes from '../../src/routes/health';
import { mockPrisma, mockRedis } from '../setup';
import { ADMIN_USER, ADMIN_TOKEN } from '../helpers';

const app = express();
app.use(express.json());
app.use('/api/health', healthRoutes);

const MOCK_VA_SERVER = {
  id: 'va-server-01',
  name: 'VA Server 1',
  host: '10.0.0.10',
  gpuEnabled: true,
  isActive: true,
};

describe('GET /api/health/va-servers', () => {
  it('returns VA servers enriched with Redis heartbeat', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.vAServer.findMany.mockResolvedValue([MOCK_VA_SERVER]);
    mockRedis.hGetAll.mockResolvedValue({
      lastSeen: String(Date.now() / 1000),
      cpuPct: '22.5',
      ramPct: '45.0',
      gpuPct: '65.0',
    });

    const res = await request(app)
      .get('/api/health/va-servers')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].heartbeat).toBeDefined();
  });

  it('returns 401 without auth', async () => {
    const res = await request(app).get('/api/health/va-servers');
    expect(res.status).toBe(401);
  });
});

describe('GET /api/health/cameras', () => {
  it('returns camera health with live Redis metrics', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.camera.findMany.mockResolvedValue([
      { id: 'cam-001', name: 'CAM-001', isActive: true, status: 'ONLINE' },
    ]);
    mockRedis.get
      .mockResolvedValueOnce('online')   // camera status
      .mockResolvedValueOnce('9.8');     // camera fps

    const res = await request(app)
      .get('/api/health/cameras')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body[0].liveStatus).toBe('online');
    expect(res.body[0].liveFps).toBe(9.8);
  });
});

describe('GET /api/health/inference', () => {
  it('returns inference engine stats', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockRedis.hGetAll.mockResolvedValue({
      fps: '24.1',
      latency_ms: '82',
      queue_depth: '3',
    });

    const res = await request(app)
      .get('/api/health/inference')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
  });
});

describe('GET /api/health/storage', () => {
  it('returns storage health info', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);

    const res = await request(app)
      .get('/api/health/storage')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('nasPath');
  });
});

describe('POST /api/health/va-servers/:id/heartbeat', () => {
  it('stores heartbeat metrics in Redis with TTL', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockRedis.hSet.mockResolvedValue(1);
    mockRedis.expire.mockResolvedValue(1);

    const res = await request(app)
      .post('/api/health/va-servers/va-server-01/heartbeat')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ cpuPct: 22.5, ramPct: 45.0, gpuPct: 65.0, fps: 24.1, latencyMs: 82 });

    expect(res.status).toBe(200);
    expect(mockRedis.hSet).toHaveBeenCalledWith(
      'va:va-server-01',
      expect.objectContaining({ cpuPct: '22.5' }),
    );
    expect(mockRedis.expire).toHaveBeenCalledWith('va:va-server-01', 120);
  });
});
