import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import speakeasy from 'speakeasy';
import qrcode from 'qrcode';
import { prisma } from '../index';
import { generateToken, requireAuth, AuthRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const router = Router();

// POST /api/auth/login
router.post('/login', async (req: Request, res: Response) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password required' });
  }

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (user.twoFactorEnabled) {
      // Return partial token requiring 2FA verification
      const partial = generateToken({ id: user.id, email: user.email, role: 'PENDING_2FA', name: user.name });
      return res.json({ requiresTwoFactor: true, partialToken: partial });
    }

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const token = generateToken({ id: user.id, email: user.email, role: user.role, name: user.name });
    logger.info(`Login: ${user.email} (${user.role})`);
    return res.json({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role } });
  } catch (err) {
    logger.error('Login error', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/auth/login/2fa
router.post('/login/2fa', async (req: Request, res: Response) => {
  const { partialToken, code } = req.body;
  if (!partialToken || !code) {
    return res.status(400).json({ error: 'partialToken and code required' });
  }

  try {
    const { requireAuth: _r, verifyToken } = await import('../middleware/auth');
    const { verifyToken: vt } = await import('../middleware/auth');
    const payload = vt(partialToken);
    if (payload.role !== 'PENDING_2FA') {
      return res.status(400).json({ error: 'Invalid partial token' });
    }

    const user = await prisma.user.findUnique({ where: { id: payload.id } });
    if (!user?.twoFactorSecret) {
      return res.status(400).json({ error: '2FA not configured' });
    }

    const valid = speakeasy.totp.verify({ secret: user.twoFactorSecret, encoding: 'base32', token: code, window: 1 });
    if (!valid) {
      return res.status(401).json({ error: 'Invalid 2FA code' });
    }

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const token = generateToken({ id: user.id, email: user.email, role: user.role, name: user.name });
    return res.json({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role } });
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
});

// POST /api/auth/logout
router.post('/logout', requireAuth, async (req: AuthRequest, res: Response) => {
  return res.json({ message: 'Logged out' });
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { id: true, email: true, name: true, role: true, department: true, phone: true, twoFactorEnabled: true, lastLoginAt: true },
    });
    return res.json(user);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/auth/2fa/setup — generate TOTP secret + QR code
router.post('/2fa/setup', requireAuth, async (req: AuthRequest, res: Response) => {
  const secret = speakeasy.generateSecret({ name: `VisionNxt (${req.user!.email})`, length: 20 });
  await prisma.user.update({ where: { id: req.user!.id }, data: { twoFactorSecret: secret.base32 } });
  const qrDataUrl = await qrcode.toDataURL(secret.otpauth_url!);
  return res.json({ secret: secret.base32, qrCode: qrDataUrl });
});

// POST /api/auth/2fa/verify — confirm and enable 2FA
router.post('/2fa/verify', requireAuth, async (req: AuthRequest, res: Response) => {
  const { code } = req.body;
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user?.twoFactorSecret) return res.status(400).json({ error: '2FA not set up' });

  const valid = speakeasy.totp.verify({ secret: user.twoFactorSecret, encoding: 'base32', token: code, window: 1 });
  if (!valid) return res.status(400).json({ error: 'Invalid code' });

  await prisma.user.update({ where: { id: req.user!.id }, data: { twoFactorEnabled: true } });
  return res.json({ message: '2FA enabled successfully' });
});

// POST /api/auth/refresh — placeholder (stateless JWT, just return new token)
router.post('/refresh', requireAuth, async (req: AuthRequest, res: Response) => {
  const token = generateToken({ id: req.user!.id, email: req.user!.email, role: req.user!.role, name: req.user!.name });
  return res.json({ token });
});

export default router;
