import { Router, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { prisma } from '../index';
import { requireAuth, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

const NAS_BASE = process.env.NAS_BASE_PATH || '/mnt/nas';

// GET /api/clips/:violationId — stream video clip
router.get('/:violationId', async (req: AuthRequest, res: Response) => {
  try {
    const violation = await prisma.violation.findUnique({ where: { id: req.params.violationId } });
    if (!violation?.clipPath) return res.status(404).json({ error: 'Clip not found' });

    const clipPath = path.join(NAS_BASE, 'clips', `${req.params.violationId}.mp4`);
    if (!fs.existsSync(clipPath)) {
      if (violation.clipUrl) return res.redirect(violation.clipUrl);
      return res.status(404).json({ error: 'Clip file not found on storage' });
    }

    const stat = fs.statSync(clipPath);
    const range = req.headers.range;

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      const chunkSize = end - start + 1;

      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': 'video/mp4',
      });
      fs.createReadStream(clipPath, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { 'Content-Length': stat.size, 'Content-Type': 'video/mp4' });
      fs.createReadStream(clipPath).pipe(res);
    }
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/clips/screenshot/:violationId — serve screenshot image
router.get('/screenshot/:violationId', async (req: AuthRequest, res: Response) => {
  try {
    const violation = await prisma.violation.findUnique({ where: { id: req.params.violationId } });
    if (!violation?.screenshotPath) return res.status(404).json({ error: 'Screenshot not found' });

    const imgPath = path.join(NAS_BASE, 'screenshots', `${req.params.violationId}.jpg`);
    if (!fs.existsSync(imgPath)) return res.status(404).json({ error: 'Image not found on storage' });

    res.set('Content-Type', 'image/jpeg');
    fs.createReadStream(imgPath).pipe(res);
  } catch {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
