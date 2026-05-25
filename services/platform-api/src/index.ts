import 'dotenv/config';
import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { PrismaClient } from '@prisma/client';
import { createClient } from 'redis';
import { initSocketServer } from './services/socketServer';
import { logger } from './utils/logger';

import authRoutes from './routes/auth';
import cameraRoutes from './routes/cameras';
import violationRoutes from './routes/violations';
import alertRoutes from './routes/alerts';
import userRoutes from './routes/users';
import zoneRoutes from './routes/zones';
import modelRoutes from './routes/models';
import reportRoutes from './routes/reports';
import healthRoutes from './routes/health';
import contractorRoutes from './routes/contractors';
import kpiRoutes from './routes/kpi';
import clipRoutes from './routes/clips';
import usecaseRoutes from './routes/usecases';
import topologyRoutes from './routes/topology';
import projectRoutes from './routes/projects';
import internalRoutes from './routes/internal';
import testRoutes from './routes/test';

export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['query', 'error'] : ['error'],
});

export const redis = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });

async function bootstrap() {
  await redis.connect();
  logger.info('Redis connected');

  const app = express();
  const server = http.createServer(app);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true,
  }));
  app.use(compression());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(morgan('combined', { stream: { write: (msg) => logger.info(msg.trim()) } }));

  app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 500, standardHeaders: true, legacyHeaders: false }));

  app.get('/api/ping', (_req, res) => res.json({ status: 'ok', ts: new Date().toISOString() }));

  app.use('/api/auth', authRoutes);
  app.use('/api/cameras', cameraRoutes);
  app.use('/api/violations', violationRoutes);
  app.use('/api/alerts', alertRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/zones', zoneRoutes);
  app.use('/api/models', modelRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/health', healthRoutes);
  app.use('/api/contractors', contractorRoutes);
  app.use('/api/kpi', kpiRoutes);
  app.use('/api/clips', clipRoutes);
  app.use('/api/usecases', usecaseRoutes);
  app.use('/api/topology', topologyRoutes);
  app.use('/api/projects', projectRoutes);
  app.use('/api/internal', internalRoutes);
  app.use('/api/test', testRoutes);

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    logger.error(err.message, { stack: err.stack });
    res.status(500).json({ error: 'Internal server error' });
  });

  initSocketServer(server);

  const PORT = parseInt(process.env.PORT || '3001', 10);
  server.listen(PORT, () => logger.info(`VisionNxt Platform API running on port ${PORT}`));
}

bootstrap().catch((err) => {
  logger.error('Startup error', err);
  process.exit(1);
});
