import request from 'supertest';
import express from 'express';
import userRoutes from '../../src/routes/users';
import { mockPrisma } from '../setup';
import { ADMIN_USER, OPERATOR_USER, ADMIN_TOKEN, OPERATOR_TOKEN, VIEWER_TOKEN, makeToken } from '../helpers';

const app = express();
app.use(express.json());
app.use('/api/users', userRoutes);

const MOCK_USER_RECORD = {
  id: 'user-op',
  email: 'operator@dsms.io',
  name: 'Operator',
  role: 'OPERATOR',
  department: 'Operations',
  isActive: true,
  phone: null,
  twoFactorEnabled: false,
  createdAt: new Date().toISOString(),
};

describe('GET /api/users', () => {
  it('returns user list for ADMIN', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.user.findMany.mockResolvedValue([MOCK_USER_RECORD]);

    const res = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });

  it('returns 403 for OPERATOR', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(OPERATOR_USER);
    const res = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${OPERATOR_TOKEN}`);
    expect(res.status).toBe(403);
  });

  it('returns 401 without auth', async () => {
    const res = await request(app).get('/api/users');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/users', () => {
  it('creates user for ADMIN', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.user.create.mockResolvedValue({ ...MOCK_USER_RECORD, id: 'user-new' });

    const res = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({
        email: 'newuser@dsms.io',
        name: 'New User',
        role: 'OPERATOR',
        password: 'Admin@123',
        department: 'Operations',
      });

    expect(res.status).toBe(201);
    expect(res.body.id).toBe('user-new');
  });

  it('returns 400 if email missing', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    const res = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ name: 'Test', role: 'OPERATOR', password: 'Admin@123' });
    expect(res.status).toBe(400);
  });

  it('returns 403 for non-ADMIN', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(OPERATOR_USER);
    const res = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${OPERATOR_TOKEN}`)
      .send({ email: 'x@x.com', name: 'x', role: 'VIEWER', password: 'Admin@123' });
    expect(res.status).toBe(403);
  });
});

describe('PUT /api/users/:id', () => {
  it('admin can update any user', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.user.update.mockResolvedValue({ ...MOCK_USER_RECORD, name: 'Updated' });

    const res = await request(app)
      .put('/api/users/user-op')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ name: 'Updated' });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Updated');
  });

  it('user can update their own record', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(OPERATOR_USER);
    mockPrisma.user.update.mockResolvedValue({ ...MOCK_USER_RECORD, phone: '+91-9999999999' });

    const res = await request(app)
      .put('/api/users/user-op')
      .set('Authorization', `Bearer ${OPERATOR_TOKEN}`)
      .send({ phone: '+91-9999999999' });

    expect(res.status).toBe(200);
  });

  it('returns 404 when user not found', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.user.update.mockRejectedValue(new Error('Not found'));

    const res = await request(app)
      .put('/api/users/nonexistent')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ name: 'x' });

    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/users/:id', () => {
  it('soft-deletes (deactivates) user for ADMIN', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.user.update.mockResolvedValue({ ...MOCK_USER_RECORD, isActive: false });

    const res = await request(app)
      .delete('/api/users/user-op')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { isActive: false } }),
    );
  });
});

describe('GET /api/users/:id/sessions', () => {
  it('returns session list', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.userSession.findMany.mockResolvedValue([{ id: 'sess-1', userId: 'user-admin', createdAt: new Date() }]);

    const res = await request(app)
      .get('/api/users/user-admin/sessions')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });
});

describe('GET /api/users/:id/notifications', () => {
  it('returns notification preferences', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.userNotifPref.findUnique.mockResolvedValue({
      userId: 'user-admin',
      emailEnabled: true,
      smsEnabled: false,
      minSeverity: 'HIGH',
    });

    const res = await request(app)
      .get('/api/users/user-admin/notifications')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.emailEnabled).toBe(true);
  });
});

describe('PUT /api/users/:id/notifications', () => {
  it('upserts notification prefs', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.userNotifPref.upsert.mockResolvedValue({ userId: 'user-admin', smsEnabled: true });

    const res = await request(app)
      .put('/api/users/user-admin/notifications')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`)
      .send({ smsEnabled: true, emailEnabled: true, minSeverity: 'MEDIUM' });

    expect(res.status).toBe(200);
  });
});
