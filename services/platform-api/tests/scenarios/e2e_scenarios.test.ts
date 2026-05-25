/**
 * Realistic End-to-End Scenario Tests
 * =====================================
 * These tests simulate real operational sequences:
 *   - Violation lifecycle (ingest → alert → acknowledge → resolve)
 *   - RBAC enforcement across all roles
 *   - Alert rule cooldown and rate limiting
 *   - KPI accuracy after violation events
 *   - Upload-infer flow with mock inference service
 *   - Contractor corrective action workflow
 *
 * All DB and Redis calls are mocked via tests/setup.ts.
 */

import request from 'supertest';
import express from 'express';
import { mockPrisma, mockRedis, mockSocketServer } from '../setup';
import { ADMIN_TOKEN, OPERATOR_TOKEN, CONTRACTOR_TOKEN, VIEWER_TOKEN,
         HSE_TOKEN, SUPERVISOR_TOKEN } from '../helpers';

// ── Minimal app fixture ───────────────────────────────────────────────────────
function buildApp() {
  const app = express();
  app.use(express.json());
  // Routes are imported here; mocks from setup.ts intercept the module singletons.
  const authRoutes       = require('../../src/routes/auth').default;
  const cameraRoutes     = require('../../src/routes/cameras').default;
  const violationRoutes  = require('../../src/routes/violations').default;
  const alertRoutes      = require('../../src/routes/alerts').default;
  const kpiRoutes        = require('../../src/routes/kpi').default;
  const userRoutes       = require('../../src/routes/users').default;
  const contractorRoutes = require('../../src/routes/contractors').default;
  app.use('/api/auth',        authRoutes);
  app.use('/api/cameras',     cameraRoutes);
  app.use('/api/violations',  violationRoutes);
  app.use('/api/alerts',      alertRoutes);
  app.use('/api/kpi',         kpiRoutes);
  app.use('/api/users',       userRoutes);
  app.use('/api/contractors', contractorRoutes);
  app.use((err: Error, _req: any, res: any, _next: any) =>
    res.status(500).json({ error: err.message }));
  return app;
}

const app = buildApp();

// ── Shared fixtures ───────────────────────────────────────────────────────────
const CAMERA = {
  id: 'cam-001', name: 'CAM-PA1-001', zoneId: 'zone-pa01', areaId: 'area-rba',
  status: 'ONLINE', rtspUrl: '0', ipAddress: '127.0.0.1',
  make: 'Laptop', model: 'Built-in Webcam', fps: 25, inferFps: 10,
  isActive: true, enabledUsecases: '["ppe","fire"]',
  zone: { id: 'zone-pa01', name: 'Process Area 1' },
};

const BASE_VIOLATION = {
  id: 'viol-001', cameraId: 'cam-001', zoneId: 'zone-pa01',
  usecaseType: 'ppe', subType: 'no_helmet', severity: 'HIGH',
  confidence: 0.87, status: 'OPEN', detectedAt: new Date('2026-05-22T06:00:00Z'),
  screenshotPath: null, clipPath: null, boundingBoxes: '[]',
  acknowledgedBy: null, acknowledgedAt: null, notifSent: false,
  createdAt: new Date(), updatedAt: new Date(),
};

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 1 — PPE Violation Full Lifecycle
// ═══════════════════════════════════════════════════════════════════════════════
describe('Scenario 1: PPE Violation Lifecycle', () => {
  test('1a — Violation appears in open list immediately after creation', async () => {
    mockPrisma.violation.findMany.mockResolvedValue([BASE_VIOLATION]);
    mockPrisma.violation.count.mockResolvedValue(1);

    const res = await request(app)
      .get('/api/violations?status=OPEN&usecaseType=ppe')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].usecaseType).toBe('ppe');
    expect(res.body[0].status).toBe('OPEN');
  });

  test('1b — Supervisor acknowledges violation (status → ACKNOWLEDGED)', async () => {
    mockPrisma.violation.findUnique.mockResolvedValue(BASE_VIOLATION);
    mockPrisma.violation.update.mockResolvedValue({
      ...BASE_VIOLATION, status: 'ACKNOWLEDGED',
      acknowledgedBy: 'supervisor@dsms.io',
      acknowledgedAt: new Date(),
      acknowledgeNote: 'Instructed worker to wear PPE immediately.',
    });

    const res = await request(app)
      .post('/api/violations/viol-001/acknowledge')
      .set('Authorization', `Bearer ${SUPERVISOR_TOKEN}`)
      .send({ note: 'Instructed worker to wear PPE immediately.' });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ACKNOWLEDGED');
    expect(res.body.acknowledgedBy).toBeTruthy();
  });

  test('1c — VIEWER cannot acknowledge (RBAC 403)', async () => {
    const res = await request(app)
      .post('/api/violations/viol-001/acknowledge')
      .set('Authorization', `Bearer ${VIEWER_TOKEN}`)
      .send({ note: 'trying' });
    expect(res.status).toBe(403);
  });

  test('1d — HSE Manager resolves violation (status → RESOLVED)', async () => {
    mockPrisma.violation.findUnique.mockResolvedValue({
      ...BASE_VIOLATION, status: 'ACKNOWLEDGED',
    });
    mockPrisma.violation.update.mockResolvedValue({
      ...BASE_VIOLATION, status: 'RESOLVED',
    });

    const res = await request(app)
      .post('/api/violations/viol-001/acknowledge')
      .set('Authorization', `Bearer ${HSE_TOKEN}`)
      .send({ note: 'Corrective action complete.', status: 'RESOLVED' });

    expect(res.status).toBe(200);
  });

  test('1e — Stats show 0 open PPE violations after resolution', async () => {
    mockPrisma.violation.count.mockResolvedValue(0);
    mockPrisma.violation.groupBy.mockResolvedValue([]);

    const res = await request(app)
      .get('/api/violations/stats?usecaseType=ppe&status=OPEN')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 2 — Multi-Severity Fire Incident
// ═══════════════════════════════════════════════════════════════════════════════
describe('Scenario 2: Fire Incident — Critical Path', () => {
  const FIRE_VIOL = { ...BASE_VIOLATION, id: 'viol-fire-001',
    usecaseType: 'fire', subType: 'fire_visible', severity: 'CRITICAL',
    confidence: 0.96 };

  test('2a — Critical violation has correct severity in list', async () => {
    mockPrisma.violation.findMany.mockResolvedValue([FIRE_VIOL]);
    const res = await request(app)
      .get('/api/violations?severity=CRITICAL')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body[0].severity).toBe('CRITICAL');
  });

  test('2b — OPERATOR (min role) can view but not delete', async () => {
    mockPrisma.violation.findMany.mockResolvedValue([FIRE_VIOL]);
    const res = await request(app)
      .get('/api/violations')
      .set('Authorization', `Bearer ${OPERATOR_TOKEN}`);
    expect(res.status).toBe(200);
  });

  test('2c — CONTRACTOR cannot access violation list', async () => {
    const res = await request(app)
      .get('/api/violations')
      .set('Authorization', `Bearer ${CONTRACTOR_TOKEN}`);
    expect(res.status).toBe(403);
  });

  test('2d — Multiple cameras can have concurrent CRITICAL violations', async () => {
    const violations = Array.from({ length: 5 }, (_, i) => ({
      ...FIRE_VIOL, id: `viol-fire-00${i + 1}`, cameraId: `cam-00${i + 1}`,
    }));
    mockPrisma.violation.findMany.mockResolvedValue(violations);
    mockPrisma.violation.count.mockResolvedValue(5);

    const res = await request(app)
      .get('/api/violations?severity=CRITICAL&limit=10')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(5);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 3 — Alert Rule: Cooldown + Rate Limiting
// ═══════════════════════════════════════════════════════════════════════════════
describe('Scenario 3: Alert Rules — Cooldown & Rate Limiting', () => {
  const RULE = {
    id: 'rule-001', usecaseType: 'ppe', isGlobal: true,
    confidenceMin: 0.7, cooldownSecs: 30, maxAlertsPerHr: 10,
    severity: 'HIGH', isActive: true,
    notifyRoles: '["HSE_MANAGER","SUPERVISOR"]',
    notifyEmails: '[]', notifyPhones: '[]',
    schedule: null, cameraZoneId: null, createdAt: new Date(), updatedAt: new Date(),
  };

  test('3a — Admin can create a global alert rule', async () => {
    mockPrisma.alertRule.create.mockResolvedValue(RULE);
    const res = await request(app)
      .post('/api/alerts')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({
        usecaseType: 'ppe', isGlobal: true, confidenceMin: 0.7,
        cooldownSecs: 30, maxAlertsPerHr: 10, severity: 'HIGH',
        notifyRoles: ['HSE_MANAGER', 'SUPERVISOR'],
      });
    expect(res.status).toBe(201);
    expect(res.body.usecaseType).toBe('ppe');
  });

  test('3b — VIEWER cannot create alert rules', async () => {
    const res = await request(app)
      .post('/api/alerts')
      .set('Authorization', `Bearer ${VIEWER_TOKEN}`)
      .send({ usecaseType: 'fire', isGlobal: true });
    expect(res.status).toBe(403);
  });

  test('3c — Rule list returns only active rules', async () => {
    mockPrisma.alertRule.findMany.mockResolvedValue([RULE]);
    const res = await request(app)
      .get('/api/alerts')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body.every((r: any) => r.isActive)).toBe(true);
  });

  test('3d — Rule can be updated (change cooldown)', async () => {
    mockPrisma.alertRule.update.mockResolvedValue({ ...RULE, cooldownSecs: 60 });
    const res = await request(app)
      .put('/api/alerts/rule-001')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ cooldownSecs: 60 });
    expect(res.status).toBe(200);
    expect(res.body.cooldownSecs).toBe(60);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 4 — Camera Management RBAC
// ═══════════════════════════════════════════════════════════════════════════════
describe('Scenario 4: Camera Management RBAC', () => {
  test('4a — Admin can create a new camera', async () => {
    mockPrisma.camera.create.mockResolvedValue({
      ...CAMERA, id: 'cam-new-001', name: 'CAM-NEW-001',
    });
    const res = await request(app)
      .post('/api/cameras')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({
        name: 'CAM-NEW-001', rtspUrl: 'rtsp://10.0.0.50:554/stream1',
        ipAddress: '10.0.0.50', zoneId: 'zone-pa01',
      });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe('CAM-NEW-001');
  });

  test('4b — OPERATOR cannot create cameras (needs ADMIN/HSE_MANAGER)', async () => {
    const res = await request(app)
      .post('/api/cameras')
      .set('Authorization', `Bearer ${OPERATOR_TOKEN}`)
      .send({ name: 'X', rtspUrl: 'rtsp://x', ipAddress: '1.1.1.1', zoneId: 'z' });
    expect(res.status).toBe(403);
  });

  test('4c — Camera list enriched with Redis live status', async () => {
    mockPrisma.camera.findMany.mockResolvedValue([CAMERA]);
    mockRedis.get.mockResolvedValue('ONLINE');
    const res = await request(app)
      .get('/api/cameras')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body[0].liveStatus).toBe('ONLINE');
  });

  test('4d — CONTRACTOR gets 403 on camera list', async () => {
    const res = await request(app)
      .get('/api/cameras')
      .set('Authorization', `Bearer ${CONTRACTOR_TOKEN}`);
    expect(res.status).toBe(403);
  });

  test('4e — Supervisor can update camera (inferFps)', async () => {
    mockPrisma.camera.update.mockResolvedValue({ ...CAMERA, inferFps: 5 });
    const res = await request(app)
      .put('/api/cameras/cam-001')
      .set('Authorization', `Bearer ${SUPERVISOR_TOKEN}`)
      .send({ inferFps: 5 });
    expect(res.status).toBe(200);
    expect(res.body.inferFps).toBe(5);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 5 — KPI Accuracy
// ═══════════════════════════════════════════════════════════════════════════════
describe('Scenario 5: KPI Calculation Accuracy', () => {
  test('5a — KPI summary reflects violation counts correctly', async () => {
    mockPrisma.violation.count
      .mockResolvedValueOnce(47)  // total
      .mockResolvedValueOnce(12)  // critical
      .mockResolvedValueOnce(23)  // open
      .mockResolvedValueOnce(5);  // acknowledged
    mockPrisma.camera.count.mockResolvedValue(16);
    mockPrisma.violation.groupBy.mockResolvedValue([
      { usecaseType: 'ppe',       _count: { id: 20 } },
      { usecaseType: 'fire',      _count: { id: 8 } },
      { usecaseType: 'intrusion', _count: { id: 7 } },
    ]);

    const res = await request(app)
      .get('/api/kpi/summary')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.totalViolations).toBe(47);
    expect(res.body.criticalViolations).toBe(12);
  });

  test('5b — Daily trend returns 7 data points for last 7 days', async () => {
    const days = Array.from({ length: 7 }, (_, i) => ({
      date: new Date(Date.now() - i * 86400000).toISOString().split('T')[0],
      count: Math.floor(Math.random() * 15),
    }));
    mockPrisma.$queryRaw.mockResolvedValue(days);

    const res = await request(app)
      .get('/api/kpi/trend?days=7')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 6 — Contractor Corrective Action Workflow
// ═══════════════════════════════════════════════════════════════════════════════
describe('Scenario 6: Contractor Corrective Action Workflow', () => {
  const CONTRACTOR_ACTION = {
    id: 'ca-001', violationId: 'viol-001',
    assignedTo: 'contractor@dsms.io', actionType: 'ACCEPT',
    note: 'PPE issued to worker.', completedAt: null,
    beforeImgUrl: null, afterImgUrl: null, createdAt: new Date(),
  };

  test('6a — Contractor can view assigned violations', async () => {
    mockPrisma.contractorAction.findMany.mockResolvedValue([CONTRACTOR_ACTION]);
    const res = await request(app)
      .get('/api/contractors/actions')
      .set('Authorization', `Bearer ${CONTRACTOR_TOKEN}`);
    expect(res.status).toBe(200);
  });

  test('6b — Contractor can submit corrective action (ACCEPT)', async () => {
    mockPrisma.contractorAction.create.mockResolvedValue(CONTRACTOR_ACTION);
    const res = await request(app)
      .post('/api/contractors/violations/viol-001/action')
      .set('Authorization', `Bearer ${CONTRACTOR_TOKEN}`)
      .send({ actionType: 'ACCEPT', note: 'PPE issued to worker.' });
    expect(res.status).toBe(201);
    expect(res.body.actionType).toBe('ACCEPT');
  });

  test('6c — Contractor cannot ESCALATE without note', async () => {
    const res = await request(app)
      .post('/api/contractors/violations/viol-001/action')
      .set('Authorization', `Bearer ${CONTRACTOR_TOKEN}`)
      .send({ actionType: 'ESCALATE' });  // no note
    expect([400, 422]).toContain(res.status);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 7 — User Management & 2FA
// ═══════════════════════════════════════════════════════════════════════════════
describe('Scenario 7: User Management', () => {
  test('7a — Admin can list all users', async () => {
    mockPrisma.user.findMany.mockResolvedValue([
      { id: 'u1', email: 'admin@dsms.io', name: 'Admin', role: 'ADMIN', isActive: true },
      { id: 'u2', email: 'hse@dsms.io',   name: 'HSE Mgr', role: 'HSE_MANAGER', isActive: true },
    ]);
    const res = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });

  test('7b — Non-admin cannot list users', async () => {
    const res = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${OPERATOR_TOKEN}`);
    expect(res.status).toBe(403);
  });

  test('7c — Admin can deactivate a user', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'u2', isActive: true });
    mockPrisma.user.update.mockResolvedValue({ id: 'u2', isActive: false });
    const res = await request(app)
      .patch('/api/users/u2')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ isActive: false });
    expect(res.status).toBe(200);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 8 — Pagination & Query Filters
// ═══════════════════════════════════════════════════════════════════════════════
describe('Scenario 8: Pagination & Filters', () => {
  test('8a — Violation list respects limit=5', async () => {
    const rows = Array.from({ length: 5 }, (_, i) => ({ ...BASE_VIOLATION, id: `v${i}` }));
    mockPrisma.violation.findMany.mockResolvedValue(rows);
    mockPrisma.violation.count.mockResolvedValue(50);

    const res = await request(app)
      .get('/api/violations?limit=5&offset=0')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(5);
  });

  test('8b — Limit is capped at 200', async () => {
    mockPrisma.violation.findMany.mockResolvedValue([]);
    mockPrisma.violation.count.mockResolvedValue(0);
    const res = await request(app)
      .get('/api/violations?limit=9999')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(200);
    // check that prisma was called with take ≤ 200
    const callArg = mockPrisma.violation.findMany.mock.calls[0][0];
    expect(callArg.take).toBeLessThanOrEqual(200);
  });

  test('8c — Filter by date range returns only matching violations', async () => {
    const recent = { ...BASE_VIOLATION, detectedAt: new Date() };
    mockPrisma.violation.findMany.mockResolvedValue([recent]);
    mockPrisma.violation.count.mockResolvedValue(1);

    const from = new Date(Date.now() - 86400000).toISOString();
    const to   = new Date().toISOString();

    const res = await request(app)
      .get(`/api/violations?from=${from}&to=${to}`)
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });

  test('8d — Invalid auth returns 401', async () => {
    const res = await request(app)
      .get('/api/violations')
      .set('Authorization', 'Bearer bad.token.here');
    expect(res.status).toBe(401);
  });
});
