import request from 'supertest';
import express from 'express';
import projectRoutes from '../../src/routes/projects';
import { mockPrisma } from '../setup';
import { ADMIN_USER, ADMIN_TOKEN, VIEWER_TOKEN, makeToken } from '../helpers';

const app = express();
app.use(express.json());
app.use('/api/projects', projectRoutes);

const MOCK_PROJECT = {
  id: 'proj-001',
  name: 'Phase 1 Deployment',
  description: 'Deploy VisionNxt to Process Area 1',
  status: 'IN_PROGRESS',
  startDate: '2026-01-01',
  endDate: '2026-06-30',
  createdBy: 'user-admin',
  milestones: [],
};

describe('GET /api/projects', () => {
  it('returns project list', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.project.findMany.mockResolvedValue([MOCK_PROJECT]);

    const res = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });

  it('returns 401 without auth', async () => {
    const res = await request(app).get('/api/projects');
    expect(res.status).toBe(401);
  });
});

describe('GET /api/projects/:id', () => {
  it('returns single project with milestones', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.project.findUnique.mockResolvedValue({ ...MOCK_PROJECT, milestones: [{ id: 'm-1', title: 'M1' }] });

    const res = await request(app)
      .get('/api/projects/proj-001')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.milestones).toHaveLength(1);
  });

  it('returns 404 when not found', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.project.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .get('/api/projects/bad')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(404);
  });
});

describe('POST /api/projects', () => {
  it('creates project for HSE_MANAGER+', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.project.create.mockResolvedValue({ ...MOCK_PROJECT, id: 'proj-new' });

    const res = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ name: 'New Project', startDate: '2026-06-01', endDate: '2026-12-31' });

    expect(res.status).toBe(201);
    expect(res.body.id).toBe('proj-new');
  });

  it('returns 400 when name missing', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    const res = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ startDate: '2026-06-01' });
    expect(res.status).toBe(400);
  });

  it('returns 403 for VIEWER', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ ...ADMIN_USER, role: 'VIEWER' });
    const res = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${VIEWER_TOKEN}`)
      .send({ name: 'Test', startDate: '2026-06-01' });
    expect(res.status).toBe(403);
  });
});

describe('PUT /api/projects/:id', () => {
  it('updates project status', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.project.update.mockResolvedValue({ ...MOCK_PROJECT, status: 'COMPLETED' });

    const res = await request(app)
      .put('/api/projects/proj-001')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ status: 'COMPLETED' });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('COMPLETED');
  });
});

describe('POST /api/projects/:id/milestones', () => {
  it('adds a milestone to the project', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.milestone.create.mockResolvedValue({ id: 'm-new', projectId: 'proj-001', title: 'Camera Installation', dueDate: '2026-02-28' });

    const res = await request(app)
      .post('/api/projects/proj-001/milestones')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ title: 'Camera Installation', dueDate: '2026-02-28' });

    expect(res.status).toBe(201);
    expect(res.body.title).toBe('Camera Installation');
  });
});

describe('PUT /api/projects/:id/milestones/:milestoneId', () => {
  it('updates milestone completion', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.milestone.update.mockResolvedValue({ id: 'm-1', completedAt: new Date() });

    const res = await request(app)
      .put('/api/projects/proj-001/milestones/m-1')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ completedAt: new Date().toISOString() });

    expect(res.status).toBe(200);
  });
});
