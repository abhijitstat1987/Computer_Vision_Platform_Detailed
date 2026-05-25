import request from 'supertest';
import express from 'express';
import internalRoutes from '../../src/routes/internal';
import { mockPrisma } from '../setup';
import { broadcastViolation, broadcastTamper, broadcastCameraStatus, broadcastVAMetrics } from '../../src/services/socketServer';

const app = express();
app.use(express.json());
app.use('/api/internal', internalRoutes);

describe('POST /api/internal/broadcast/violation', () => {
  it('calls broadcastViolation with payload and returns ok', async () => {
    const payload = { id: 'v-1', usecaseType: 'ppe', severity: 'HIGH' };
    const res = await request(app).post('/api/internal/broadcast/violation').send(payload);

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(broadcastViolation).toHaveBeenCalledWith(payload);
  });
});

describe('POST /api/internal/broadcast/tamper', () => {
  it('calls broadcastTamper with cameraId and tamperType', async () => {
    const res = await request(app)
      .post('/api/internal/broadcast/tamper')
      .send({ cameraId: 'cam-001', tamperType: 'blackout' });

    expect(res.status).toBe(200);
    expect(broadcastTamper).toHaveBeenCalledWith('cam-001', 'blackout');
  });
});

describe('POST /api/internal/broadcast/camera-status', () => {
  it('calls broadcastCameraStatus with all fields', async () => {
    const res = await request(app)
      .post('/api/internal/broadcast/camera-status')
      .send({ cameraId: 'cam-001', status: 'ONLINE', fps: 9.8, latencyMs: 45 });

    expect(res.status).toBe(200);
    expect(broadcastCameraStatus).toHaveBeenCalledWith('cam-001', 'ONLINE', 9.8, 45);
  });
});

describe('POST /api/internal/broadcast/va-metrics', () => {
  it('calls broadcastVAMetrics with serverId and metrics', async () => {
    const metrics = { cpuPct: 30, ramPct: 50, gpuPct: 70, fps: 24.0 };
    const res = await request(app)
      .post('/api/internal/broadcast/va-metrics')
      .send({ serverId: 'va-server-01', metrics });

    expect(res.status).toBe(200);
    expect(broadcastVAMetrics).toHaveBeenCalledWith('va-server-01', metrics);
  });
});

describe('POST /api/internal/health/stream', () => {
  it('creates StreamHealth record and broadcasts camera status', async () => {
    mockPrisma.streamHealth.create.mockResolvedValue({ id: 'sh-1' });

    const res = await request(app)
      .post('/api/internal/health/stream')
      .send({ cameraId: 'cam-001', fps: 9.8, latencyMs: 45, droppedFrames: 0, isConnected: true });

    expect(res.status).toBe(200);
    expect(mockPrisma.streamHealth.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ cameraId: 'cam-001', fps: 9.8, isConnected: true }),
      }),
    );
    expect(broadcastCameraStatus).toHaveBeenCalledWith('cam-001', 'ONLINE', 9.8, 45);
  });

  it('broadcasts OFFLINE when isConnected=false', async () => {
    mockPrisma.streamHealth.create.mockResolvedValue({ id: 'sh-2' });
    await request(app)
      .post('/api/internal/health/stream')
      .send({ cameraId: 'cam-002', fps: 0, latencyMs: 0, isConnected: false });

    expect(broadcastCameraStatus).toHaveBeenCalledWith('cam-002', 'OFFLINE', 0, 0);
  });
});
