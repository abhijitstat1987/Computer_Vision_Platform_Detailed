import axios from 'axios';
import { prisma, redis } from '../index';
import { logger } from '../utils/logger';

const CLOUD_API_URL = process.env.CLOUD_API_URL || '';
const CLOUD_API_KEY = process.env.CLOUD_API_KEY || '';
const S3_BUCKET = process.env.CLOUD_S3_BUCKET || 'visionnxt-clips';

export async function syncViolationsToCloud(batchSize = 50): Promise<number> {
  if (!CLOUD_API_URL) {
    logger.debug('Cloud sync disabled: CLOUD_API_URL not set');
    return 0;
  }

  const violations = await prisma.violation.findMany({
    where: { cloudSynced: false },
    include: { camera: { include: { zone: true } } },
    orderBy: { detectedAt: 'asc' },
    take: batchSize,
  });

  if (violations.length === 0) return 0;

  let synced = 0;
  for (const v of violations) {
    try {
      await axios.post(`${CLOUD_API_URL}/api/violations`, {
        id: v.id,
        site: 'BPCL-BINA',
        camera: v.camera.name,
        zone: v.camera.zone.name,
        usecaseType: v.usecaseType,
        subType: v.subType,
        severity: v.severity,
        confidence: v.confidence,
        detectedAt: v.detectedAt.toISOString(),
        status: v.status,
        boundingBoxes: v.boundingBoxes,
        clipUrl: v.clipUrl,
      }, {
        headers: { 'x-api-key': CLOUD_API_KEY },
        timeout: 10000,
      });

      await prisma.violation.update({ where: { id: v.id }, data: { cloudSynced: true } });
      synced++;
    } catch (err) {
      logger.error(`Failed to sync violation ${v.id} to cloud`, err);
    }
  }

  if (synced > 0) {
    await redis.set('storage:cloud:last_sync', new Date().toISOString());
    logger.info(`Cloud sync: ${synced}/${violations.length} violations synced`);
  }

  return synced;
}

export async function getCloudSyncStatus() {
  const pending = await prisma.violation.count({ where: { cloudSynced: false } });
  const lastSync = await redis.get('storage:cloud:last_sync');
  return { pendingSync: pending, lastSyncAt: lastSync };
}

// Called by a scheduled job every 5 minutes
export async function runCloudSyncJob() {
  try {
    const synced = await syncViolationsToCloud(100);
    logger.info(`Cloud sync job complete: ${synced} violations synced`);
  } catch (err) {
    logger.error('Cloud sync job failed', err);
  }
}
