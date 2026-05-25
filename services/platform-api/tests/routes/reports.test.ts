import request from 'supertest';
import express from 'express';
import reportRoutes from '../../src/routes/reports';
import { mockPrisma } from '../setup';
import { ADMIN_USER, ADMIN_TOKEN, VIEWER_TOKEN } from '../helpers';

// Mock the reportBuilder so tests don't produce real Excel/PDF output
jest.mock('../../src/services/reportBuilder', () => ({
  buildViolationReport: jest.fn().mockResolvedValue(Buffer.from('fake-xlsx')),
  buildCameraUptimeReport: jest.fn().mockResolvedValue(Buffer.from('fake-xlsx')),
  buildKPIReport: jest.fn().mockResolvedValue(Buffer.from('fake-xlsx')),
}));

const app = express();
app.use(express.json());
app.use('/api/reports', reportRoutes);

describe('GET /api/reports/templates', () => {
  it('returns list of available report templates', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);

    const res = await request(app)
      .get('/api/reports/templates')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });
});

describe('GET /api/reports/history', () => {
  it('returns previously generated reports', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.report.findMany.mockResolvedValue([
      { id: 'rpt-001', type: 'violations', createdAt: new Date(), format: 'xlsx', filePath: '/reports/rpt-001.xlsx' },
    ]);

    const res = await request(app)
      .get('/api/reports/history')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });
});

describe('POST /api/reports/generate', () => {
  it('generates violations report as xlsx', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.report.create.mockResolvedValue({ id: 'rpt-new' });

    const res = await request(app)
      .post('/api/reports/generate')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ type: 'violations', format: 'xlsx', from: '2026-01-01', to: '2026-05-01' });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/spreadsheet|octet-stream/);
  });

  it('generates violations report as pdf', async () => {
    const { buildViolationReport } = require('../../src/services/reportBuilder');
    (buildViolationReport as jest.Mock).mockResolvedValue(Buffer.from('fake-pdf'));
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.report.create.mockResolvedValue({ id: 'rpt-pdf' });

    const res = await request(app)
      .post('/api/reports/generate')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ type: 'violations', format: 'pdf', from: '2026-01-01', to: '2026-05-01' });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/pdf|octet-stream/);
  });

  it('returns 400 for unsupported report type', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    const res = await request(app)
      .post('/api/reports/generate')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ type: 'unknown', format: 'xlsx' });
    expect(res.status).toBe(400);
  });

  it('returns 403 for VIEWER', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ ...ADMIN_USER, role: 'VIEWER' });
    const res = await request(app)
      .post('/api/reports/generate')
      .set('Authorization', `Bearer ${VIEWER_TOKEN}`)
      .send({ type: 'violations', format: 'xlsx' });
    expect(res.status).toBe(403);
  });
});
