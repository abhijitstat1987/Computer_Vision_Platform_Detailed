import { Server as HTTPServer } from 'http';
import { Server as IOServer, Socket } from 'socket.io';
import { verifyToken } from '../middleware/auth';
import { logger } from '../utils/logger';

let io: IOServer | null = null;

export function initSocketServer(server: HTTPServer) {
  io = new IOServer(server, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:5173',
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  io.use((socket: Socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication required'));
    try {
      (socket as any).user = verifyToken(token);
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = (socket as any).user;
    logger.info(`Socket connected: ${user?.email} (${socket.id})`);

    socket.on('subscribe:camera', (cameraId: string) => {
      socket.join(`camera:${cameraId}`);
    });

    socket.on('unsubscribe:camera', (cameraId: string) => {
      socket.leave(`camera:${cameraId}`);
    });

    socket.on('subscribe:zone', (zoneId: string) => {
      socket.join(`zone:${zoneId}`);
    });

    socket.on('disconnect', () => {
      logger.info(`Socket disconnected: ${user?.email} (${socket.id})`);
    });
  });

  logger.info('Socket.io server initialized');
  return io;
}

export function getSocketServer() {
  return io;
}

export function broadcastViolation(violation: {
  id: string;
  cameraId: string;
  cameraName: string;
  zoneName: string;
  areaName: string;
  usecaseType: string;
  subType?: string;
  severity: string;
  confidence: number;
  screenshotUrl?: string;
  detectedAt: Date;
  status: string;
}) {
  if (!io) return;
  io.emit('violation:new', violation);
  io.to(`camera:${violation.cameraId}`).emit('violation:new', violation);
}

export function broadcastCameraStatus(cameraId: string, status: string, fps?: number, latencyMs?: number) {
  if (!io) return;
  io.emit('camera:status', { cameraId, status, fps, latencyMs, ts: new Date().toISOString() });
}

export function broadcastVAMetrics(serverId: string, metrics: Record<string, number>) {
  if (!io) return;
  io.emit('va:metrics', { serverId, ...metrics, ts: new Date().toISOString() });
}

export function broadcastTamper(cameraId: string, tamperType: string) {
  if (!io) return;
  io.emit('stream:tamper', { cameraId, tamperType, detectedAt: new Date().toISOString() });
}
