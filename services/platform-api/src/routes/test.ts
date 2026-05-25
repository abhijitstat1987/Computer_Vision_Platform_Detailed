/**
 * Test & inference upload routes — /api/test
 * Allows image/video upload → YOLOv8 inference → violation creation.
 * Used for E2E testing without a live camera stream.
 */

import { Router, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { prisma, redis } from '../index';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { broadcastViolation } from '../services/socketServer';
import { logger } from '../utils/logger';

const router = Router();
router.use(requireAuth);

const INFER_URL = process.env.INFER_SERVICE_URL || 'http://localhost:5001';

const upload = multer({
  dest: path.join(__dirname, '../../uploads/test'),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      'image/jpeg', 'image/png', 'image/bmp', 'image/webp',
      'video/mp4', 'video/avi', 'video/quicktime', 'video/x-msvideo',
    ];
    cb(null, allowed.includes(file.mimetype));
  },
});

// ── POST /api/test/upload-infer ───────────────────────────────────────────────
// Upload an image or video, run inference, optionally save a Violation record.
router.post('/upload-infer', upload.single('file'), async (req: AuthRequest, res: Response) => {
  const file = req.file;
  if (!file) return res.status(400).json({ error: 'No file uploaded or unsupported type' });

  const cleanup = () => { try { fs.unlinkSync(file.path); } catch { /* ignore */ } };

  try {
    const { usecaseType = 'ppe', cameraId, saveViolation = 'true', confidenceMin = '0.4' } = req.body;

    // ── Forward file to Python inference service ──────────────────────────────
    const formData = new FormData();
    const blob = new Blob([fs.readFileSync(file.path)], { type: file.mimetype });
    formData.append('file', blob, file.originalname || 'upload');
    formData.append('usecase_type', usecaseType);
    formData.append('confidence_min', confidenceMin);

    let inferResult: any;
    try {
      const inferResp = await fetch(`${INFER_URL}/infer`, { method: 'POST', body: formData });
      if (!inferResp.ok) {
        const errText = await inferResp.text();
        throw new Error(`Inference service error ${inferResp.status}: ${errText}`);
      }
      inferResult = await inferResp.json();
    } catch (err: any) {
      // If inference service is down, return mock result so UI still works
      logger.warn('Inference service unreachable, returning mock result', { err: err.message });
      inferResult = _buildMockResult(usecaseType, file.mimetype.startsWith('video/'));
    }

    // ── Optionally persist Violation ─────────────────────────────────────────
    let violationRecord: any = null;
    if (saveViolation === 'true' && inferResult.violationDetected && cameraId) {
      const cam = await prisma.camera.findUnique({ where: { id: cameraId } });
      if (cam) {
        violationRecord = await prisma.violation.create({
          data: {
            cameraId,
            zoneId: cam.zoneId,
            usecaseType: inferResult.usecaseType,
            subType: inferResult.subType,
            severity: (inferResult.severity as any) || 'HIGH',
            confidence: inferResult.confidence || 0.8,
            boundingBoxes: JSON.stringify(inferResult.detections || []),
            metadata: JSON.stringify({
              source: 'upload_test',
              originalFile: file.originalname,
              inferenceMs: inferResult.inferenceMs,
              mockMode: inferResult.mockMode,
            }),
          },
        });

        // Push to Redis stream so alert-processor can pick it up
        await redis.xAdd(`detections:${cameraId}`, '*', {
          camera_id: cameraId,
          usecase_type: inferResult.usecaseType,
          sub_type: inferResult.subType || '',
          confidence: String(inferResult.confidence),
          detections: JSON.stringify(inferResult.detections || []),
          source: 'upload_test',
        });

        // Broadcast real-time alert
        broadcastViolation(violationRecord);
        logger.info(`[test] Violation created from upload: ${violationRecord.id}`);
      }
    }

    return res.json({ ...inferResult, violationId: violationRecord?.id ?? null });
  } catch (err: any) {
    logger.error('[test/upload-infer]', err);
    return res.status(500).json({ error: err.message });
  } finally {
    cleanup();
  }
});

// ── GET /api/test/infer-health ────────────────────────────────────────────────
router.get('/infer-health', async (_req: AuthRequest, res: Response) => {
  try {
    const resp = await fetch(`${INFER_URL}/health`);
    const data = await resp.json();
    return res.json({ reachable: true, ...data });
  } catch {
    return res.json({ reachable: false, mockMode: true });
  }
});

// ── POST /api/test/seed-violations ───────────────────────────────────────────
// Seed realistic violations for dashboard testing (count defaults to 20).
router.post('/seed-violations', async (req: AuthRequest, res: Response) => {
  const count = Math.min(parseInt(req.body.count || '20', 10), 100);

  try {
    const cameras = await prisma.camera.findMany({ take: 10, include: { zone: true } });
    if (cameras.length === 0) return res.status(400).json({ error: 'No cameras found — seed cameras first' });

    const scenarios = [
      { usecaseType: 'ppe',       subType: 'no_helmet',             severity: 'HIGH',     confidence: 0.87 },
      { usecaseType: 'ppe',       subType: 'no_jacket',             severity: 'HIGH',     confidence: 0.82 },
      { usecaseType: 'fire',      subType: 'smoke_detected',        severity: 'CRITICAL', confidence: 0.91 },
      { usecaseType: 'fire',      subType: 'fire_visible',          severity: 'CRITICAL', confidence: 0.96 },
      { usecaseType: 'intrusion', subType: 'confined_space_entry',  severity: 'CRITICAL', confidence: 0.89 },
      { usecaseType: 'intrusion', subType: 'excavation_crossing',   severity: 'CRITICAL', confidence: 0.85 },
      { usecaseType: 'height',    subType: 'harness_compliance',    severity: 'HIGH',     confidence: 0.78 },
      { usecaseType: 'height',    subType: 'scaffold_safety',       severity: 'HIGH',     confidence: 0.83 },
      { usecaseType: 'fall',      subType: 'person_fallen',         severity: 'CRITICAL', confidence: 0.94 },
      { usecaseType: 'nomotion',  subType: 'unconscious_worker',    severity: 'CRITICAL', confidence: 0.88 },
      { usecaseType: 'barricade', subType: 'excavation_unprotected',severity: 'HIGH',     confidence: 0.76 },
      { usecaseType: 'lifting',   subType: 'lift_zone_intrusion',   severity: 'HIGH',     confidence: 0.81 },
      { usecaseType: 'tamper',    subType: 'blocked_lens',          severity: 'MEDIUM',   confidence: 0.93 },
    ];

    const STATUSES: any[] = ['OPEN', 'OPEN', 'OPEN', 'ACKNOWLEDGED', 'RESOLVED'];
    const created: any[] = [];

    for (let i = 0; i < count; i++) {
      const cam = cameras[i % cameras.length];
      const sc  = scenarios[i % scenarios.length];
      const daysAgo = Math.floor(Math.random() * 14);
      const hoursAgo = Math.floor(Math.random() * 24);
      const detectedAt = new Date(Date.now() - (daysAgo * 86400 + hoursAgo * 3600) * 1000);
      const status = STATUSES[i % STATUSES.length];

      const v = await prisma.violation.create({
        data: {
          cameraId:   cam.id,
          zoneId:     cam.zoneId,
          usecaseType: sc.usecaseType,
          subType:    sc.subType,
          severity:   sc.severity as any,
          confidence: sc.confidence + (Math.random() - 0.5) * 0.08,
          status:     status,
          detectedAt,
          notifSent:  Math.random() > 0.4,
          tags:       JSON.stringify([sc.usecaseType, 'seeded']),
          metadata:   JSON.stringify({ source: 'seed', scenario: i }),
          boundingBoxes: JSON.stringify([
            { class: 'person', confidence: sc.confidence, bbox: [0.15, 0.2, 0.45, 0.85] }
          ]),
          ...(status === 'ACKNOWLEDGED' || status === 'RESOLVED' ? {
            acknowledgedBy: 'admin@dsms.io',
            acknowledgedAt: new Date(detectedAt.getTime() + 900000),
            acknowledgeNote: 'Reviewed and acknowledged.',
          } : {}),
        },
      });
      created.push({ id: v.id, usecaseType: v.usecaseType, severity: v.severity });
    }

    logger.info(`[test] Seeded ${created.length} violations`);
    return res.status(201).json({ seeded: created.length, violations: created });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── DELETE /api/test/seed-violations ─────────────────────────────────────────
// Remove all seeded violations (source=seed in metadata).
router.delete('/seed-violations', async (_req: AuthRequest, res: Response) => {
  try {
    // Prisma doesn't support JSON path filter in deleteMany, use raw
    const result = await prisma.$queryRaw<any[]>`
      DELETE FROM Violation WHERE JSON_EXTRACT(metadata, '$.source') = 'seed'
    `;
    return res.json({ message: 'Seeded violations removed', result });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── Helpers ───────────────────────────────────────────────────────────────────
function _buildMockResult(usecaseType: string, isVideo: boolean) {
  const subTypes: Record<string, string[]> = {
    ppe: ['no_helmet', 'no_jacket'], fire: ['fire_visible', 'smoke_detected'],
    intrusion: ['confined_space_entry'], height: ['harness_compliance'],
    fall: ['person_fallen'], nomotion: ['unconscious_worker'],
    barricade: ['excavation_unprotected'], lifting: ['lift_zone_intrusion'],
    tamper: ['blocked_lens'],
  };
  const subs = subTypes[usecaseType] || ['violation_detected'];
  const sub = subs[0];
  return {
    usecaseType, subType: sub, severity: 'HIGH', violationDetected: true,
    confidence: 0.84,
    detections: [{ class: 'person', confidence: 0.84, bbox: [0.1, 0.15, 0.45, 0.85],
                   violation: true, subType: sub }],
    imageWidth: 1280, imageHeight: 720,
    inferenceMs: 0, mockMode: true,
    fileType: isVideo ? 'video' : 'image',
    warning: 'Inference service unreachable — mock result returned',
  };
}

export default router;
