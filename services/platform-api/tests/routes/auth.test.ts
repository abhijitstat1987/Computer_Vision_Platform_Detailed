import request from 'supertest';
import express from 'express';
import bcrypt from 'bcryptjs';
import authRoutes from '../../src/routes/auth';
import { mockPrisma } from '../setup';
import { ADMIN_USER, makeToken } from '../helpers';

const app = express();
app.use(express.json());
app.use('/api/auth', authRoutes);

const PASSWORD = 'Admin@123';
let passwordHash: string;

beforeAll(async () => {
  passwordHash = await bcrypt.hash(PASSWORD, 10);
});

describe('POST /api/auth/login', () => {
  it('returns JWT on valid credentials', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ ...ADMIN_USER, passwordHash });
    mockPrisma.user.update.mockResolvedValue({ ...ADMIN_USER });

    const res = await request(app).post('/api/auth/login').send({ email: 'admin@dsms.io', password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.role).toBe('ADMIN');
    expect(res.body.user).not.toHaveProperty('passwordHash');
  });

  it('returns 400 when email is missing', async () => {
    const res = await request(app).post('/api/auth/login').send({ password: PASSWORD });
    expect(res.status).toBe(400);
  });

  it('returns 400 when password is missing', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'admin@dsms.io' });
    expect(res.status).toBe(400);
  });

  it('returns 401 when user does not exist', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    const res = await request(app).post('/api/auth/login').send({ email: 'none@dsms.io', password: PASSWORD });
    expect(res.status).toBe(401);
  });

  it('returns 401 when user is inactive', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ ...ADMIN_USER, passwordHash, isActive: false });
    const res = await request(app).post('/api/auth/login').send({ email: 'admin@dsms.io', password: PASSWORD });
    expect(res.status).toBe(401);
  });

  it('returns 401 on wrong password', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ ...ADMIN_USER, passwordHash });
    const res = await request(app).post('/api/auth/login').send({ email: 'admin@dsms.io', password: 'WrongPass!' });
    expect(res.status).toBe(401);
  });

  it('returns requiresTwoFactor when 2FA is enabled', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ ...ADMIN_USER, passwordHash, twoFactorEnabled: true });
    const res = await request(app).post('/api/auth/login').send({ email: 'admin@dsms.io', password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.requiresTwoFactor).toBe(true);
    expect(res.body.partialToken).toBeDefined();
  });
});

describe('GET /api/auth/me', () => {
  it('returns user profile with valid token', async () => {
    mockPrisma.user.findUnique
      .mockResolvedValueOnce(ADMIN_USER)  // requireAuth DB check
      .mockResolvedValueOnce({ ...ADMIN_USER, department: 'IT', phone: null, twoFactorEnabled: false });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${makeToken()}`);

    expect(res.status).toBe(200);
    expect(res.body.email).toBe('admin@dsms.io');
    expect(res.body).not.toHaveProperty('passwordHash');
  });

  it('returns 401 without token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/auth/logout', () => {
  it('returns 200 with valid token', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    const res = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${makeToken()}`);
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Logged out');
  });
});

describe('POST /api/auth/refresh', () => {
  it('issues a new token', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Authorization', `Bearer ${makeToken()}`);
    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
  });
});

describe('POST /api/auth/2fa/setup', () => {
  it('returns TOTP secret and QR code', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(ADMIN_USER);
    mockPrisma.user.update.mockResolvedValue(ADMIN_USER);

    const res = await request(app)
      .post('/api/auth/2fa/setup')
      .set('Authorization', `Bearer ${makeToken()}`);

    expect(res.status).toBe(200);
    expect(res.body.secret).toBeDefined();
    expect(res.body.qrCode).toMatch(/^data:image\/png;base64,/);
  });
});

describe('POST /api/auth/2fa/verify', () => {
  it('returns 400 if 2FA not set up', async () => {
    mockPrisma.user.findUnique
      .mockResolvedValueOnce(ADMIN_USER) // requireAuth
      .mockResolvedValueOnce({ ...ADMIN_USER, twoFactorSecret: null });

    const res = await request(app)
      .post('/api/auth/2fa/verify')
      .set('Authorization', `Bearer ${makeToken()}`)
      .send({ code: '123456' });

    expect(res.status).toBe(400);
  });
});
