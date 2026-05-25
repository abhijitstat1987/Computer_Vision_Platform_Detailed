/**
 * Global Jest setup — runs before every test file.
 * Provides a consistent mock for Prisma, Redis, and Socket.io
 * so route/middleware tests never touch real infrastructure.
 */

/* global jest */

// ── Prisma mock ───────────────────────────────────────────────────────────────
export const mockPrisma = {
  user: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    count: jest.fn(),
  },
  camera: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    count: jest.fn(),
  },
  cameraZone: {
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  violation: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
    groupBy: jest.fn(),
  },
  alertRule: {
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  streamHealth: {
    findFirst: jest.fn(),
    create: jest.fn(),
  },
  aIModel: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  zone: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
  },
  area: {
    findMany: jest.fn(),
    create: jest.fn(),
  },
  vAServer: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  report: {
    findMany: jest.fn(),
    create: jest.fn(),
  },
  usecaseTemplate: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  usecaseInstance: {
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  topologyNode: {
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  topologyEdge: {
    findMany: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
  },
  project: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  milestone: {
    create: jest.fn(),
    update: jest.fn(),
  },
  contractorAction: {
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  userNotifPref: {
    findUnique: jest.fn(),
    upsert: jest.fn(),
  },
  userSession: {
    findMany: jest.fn(),
    deleteMany: jest.fn(),
  },
  userPermission: {
    findMany: jest.fn(),
    create: jest.fn(),
    deleteMany: jest.fn(),
  },
  $queryRaw: jest.fn(),
  $transaction: jest.fn((ops: any) => Promise.all(ops)),
};

// ── Redis mock ────────────────────────────────────────────────────────────────
export const mockRedis = {
  get: jest.fn(),
  set: jest.fn(),
  setex: jest.fn(),
  del: jest.fn(),
  exists: jest.fn(),
  incr: jest.fn(),
  expire: jest.fn(),
  hSet: jest.fn(),
  hGetAll: jest.fn(),
  publish: jest.fn(),
  subscribe: jest.fn(),
  xadd: jest.fn(),
  xread: jest.fn(),
  xlen: jest.fn(),
};

// ── Socket.io mock ────────────────────────────────────────────────────────────
export const mockSocketServer = {
  emit: jest.fn(),
  to: jest.fn().mockReturnThis(),
  on: jest.fn(),
  off: jest.fn(),
};

// ── Module mocks — applied before any test imports the module ─────────────────
jest.mock('../src/index', () => ({
  prisma: mockPrisma,
  redis: mockRedis,
}));

jest.mock('../src/services/socketServer', () => ({
  initSocketServer: jest.fn(),
  broadcastViolation: jest.fn(),
  broadcastTamper: jest.fn(),
  broadcastCameraStatus: jest.fn(),
  broadcastVAMetrics: jest.fn(),
  getSocketServer: jest.fn(() => mockSocketServer),
}));

jest.mock('../src/utils/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));
