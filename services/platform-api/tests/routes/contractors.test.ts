import request from 'supertest';
import express from 'express';
import contractorRoutes from '../../src/routes/contractors';
import { mockPrisma } from '../setup';
import { ADMIN_USER, ADMIN_TOKEN, CONTRACTOR_TOKEN, makeToken } from '../helpers';

const app = express();
app.use(express.json());
app.use('/api/contractors', contractorRoutes);

const CONTRACTOR_USER = {
  ...ADMIN_USER,
  id: 'user-cnt',
  email: 'contractor@dsms.io',
  role: 'CONTRACTOR',
};

const MOCK_CONTRACTOR_VIOLATION = {
  id: 'viol-cnt-001',
  usecaseType: 'ppe',
  severity: 'HIGH',
  status: 'OPEN',
  detectedAt: new Date().toISOString(),
  camera: { id: 'cam-001', name: 'CAM-001', zone: {}, area: {} },
  contractorAction: null,
};

describe('GET /api/contractors/violations', () => {
  it('returns violations assigned to contractor', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(CONTRACTOR_USER);
    mockPrisma.violation.findMany.mockResolvedValue([MOCK_CONTRACTOR_VIOLATION]);
    mockPrisma.violation.count.mockResolvedValue(1);

    const res = await request(app)
      .get('/api/contractors/violations')
      .set('Authorization', `Bearer ${makeToken({ role: 'CONTRACTOR', id: 'user-cnt' })}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
  });

  it('returns 401 without auth', async () => {
    const res = await request(app).get('/api/contractors/violations');
    expect(res.status).toBe(401);
  });
});

describe('PUT /api/contractors/violations/:id/action', () => {
  it('saves contractor corrective action', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(CONTRACTOR_USER);
    mockPrisma.contractorAction.create.mockResolvedValue({
      id: 'ca-001',
      violationId: 'viol-cnt-001',
      action: 'Worker provided PPE',
      status: 'PENDING',
    });
    mockPrisma.violation.update.mockResolvedValue({ ...MOCK_CONTRACTOR_VIOLATION, status: 'ACKNOWLEDGED' });

    const res = await request(app)
      .put('/api/contractors/violations/viol-cnt-001/action')
      .set('Authorization', `Bearer ${makeToken({ role: 'CONTRACTOR', id: 'user-cnt' })}`)
      .send({ action: 'Worker provided PPE', notes: 'Replaced helmet on site.' });

    expect(res.status).toBe(200);
    expect(mockPrisma.contractorAction.create).toHaveBeenCalled();
  });

  it('returns 400 when action is missing', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(CONTRACTOR_USER);
    const res = await request(app)
      .put('/api/contractors/violations/viol-cnt-001/action')
      .set('Authorization', `Bearer ${makeToken({ role: 'CONTRACTOR', id: 'user-cnt' })}`)
      .send({ notes: 'No action text' });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/contractors/violations/:id/evidence', () => {
  it('links evidence file to contractor action', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(CONTRACTOR_USER);
    mockPrisma.contractorAction.update.mockResolvedValue({ id: 'ca-001', evidencePath: '/mnt/nas/evidence/ca-001.jpg' });

    const res = await request(app)
      .post('/api/contractors/violations/viol-cnt-001/evidence')
      .set('Authorization', `Bearer ${makeToken({ role: 'CONTRACTOR', id: 'user-cnt' })}`)
      .send({ evidencePath: '/mnt/nas/evidence/ca-001.jpg' });

    expect(res.status).toBe(200);
  });
});

describe('POST /api/contractors/violations/:id/assign', () => {
  it('assigns violation to contractor for SUPERVISOR+', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.violation.update.mockResolvedValue({ ...MOCK_CONTRACTOR_VIOLATION, assignedTo: 'user-cnt' });

    const res = await request(app)
      .post('/api/contractors/violations/viol-cnt-001/assign')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ contractorUserId: 'user-cnt' });

    expect(res.status).toBe(200);
    expect(mockPrisma.violation.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ assignedTo: 'user-cnt' }) }),
    );
  });

  it('returns 400 when contractorUserId missing', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    const res = await request(app)
      .post('/api/contractors/violations/v-1/assign')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({});
    expect(res.status).toBe(400);
  });
});
