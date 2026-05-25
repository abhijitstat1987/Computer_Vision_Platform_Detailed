import { PrismaClient, UserRole, CameraStatus, Severity, ModelStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // Site
  const site = await prisma.site.upsert({
    where: { code: 'BPCL-BINA' },
    update: {},
    create: {
      name: 'BPCL Bina Refinery',
      code: 'BPCL-BINA',
      address: 'Bina, Madhya Pradesh, India',
      timezone: 'Asia/Kolkata',
    },
  });

  // Zones
  const [zone1, zone2, zone3] = await Promise.all([
    prisma.zone.upsert({
      where: { id: 'zone-pa01' },
      update: {},
      create: { id: 'zone-pa01', siteId: site.id, name: 'Process Area 1', code: 'PA-01' },
    }),
    prisma.zone.upsert({
      where: { id: 'zone-pa02' },
      update: {},
      create: { id: 'zone-pa02', siteId: site.id, name: 'Process Area 2', code: 'PA-02' },
    }),
    prisma.zone.upsert({
      where: { id: 'zone-stf01' },
      update: {},
      create: { id: 'zone-stf01', siteId: site.id, name: 'Storage Tank Farm', code: 'STF-01' },
    }),
  ]);

  // Areas
  const [area1, area2, area3, area4] = await Promise.all([
    prisma.area.upsert({
      where: { id: 'area-rba' },
      update: {},
      create: { id: 'area-rba', zoneId: zone1.id, name: 'Reactor Block A', code: 'RBA' },
    }),
    prisma.area.upsert({
      where: { id: 'area-rbb' },
      update: {},
      create: { id: 'area-rbb', zoneId: zone1.id, name: 'Reactor Block B', code: 'RBB' },
    }),
    prisma.area.upsert({
      where: { id: 'area-du01' },
      update: {},
      create: { id: 'area-du01', zoneId: zone2.id, name: 'Distillation Unit', code: 'DU-01' },
    }),
    prisma.area.upsert({
      where: { id: 'area-tfn' },
      update: {},
      create: { id: 'area-tfn', zoneId: zone3.id, name: 'Tank Farm North', code: 'TFN' },
    }),
  ]);

  // Cameras (16 cameras)
  const zones = [zone1, zone1, zone1, zone1, zone1, zone1, zone2, zone2, zone2, zone2, zone2, zone2, zone3, zone3, zone3, zone3];
  const areas = [area1, area1, area2, area2, area3, area3, area1, area2, area3, area4, area1, area2, area4, area4, area3, area3];
  const makes = ['Axis', 'Hikvision', 'Dahua'];

  for (let i = 0; i < 16; i++) {
    const num = String(i + 1).padStart(3, '0');
    const zoneNum = Math.ceil((i + 1) / 6);
    await prisma.camera.upsert({
      where: { id: `cam-${num}` },
      update: {},
      create: {
        id: `cam-${num}`,
        name: `CAM-PA${zoneNum}-${num}`,
        zoneId: zones[i].id,
        areaId: areas[i].id,
        // Camera 0 (cam-001) uses the laptop webcam for local testing; others use RTSP
        rtspUrl: i === 0 ? '0' : `rtsp://192.168.1.${10 + i}:554/stream1`,
        rtspUrlSub: i === 0 ? null : `rtsp://192.168.1.${10 + i}:554/stream2`,
        ipAddress: i === 0 ? '127.0.0.1' : `192.168.1.${10 + i}`,
        make: i === 0 ? 'Laptop' : makes[i % 3],
        model: i === 0 ? 'Built-in Webcam' : `${makes[i % 3]}-4MP-Bullet`,
        fps: 25,
        inferFps: 10,
        status: i === 0 ? CameraStatus.ONLINE : i % 8 === 0 ? CameraStatus.OFFLINE : i % 7 === 0 ? CameraStatus.DEGRADED : CameraStatus.ONLINE,
        isActive: true,
        enabledUsecases: JSON.stringify(['ppe', 'fire', 'intrusion', 'height'].slice(0, (i % 4) + 1)),
        vaServerId: i < 8 ? 'va-server-01' : 'va-server-02',
      },
    });
  }

  // Users
  const passwordHash = await bcrypt.hash('Admin@123', 12);
  const users = [
    { id: 'user-admin', email: 'admin@dsms.io', name: 'System Admin', role: UserRole.ADMIN, department: 'IT' },
    { id: 'user-hse', email: 'hse@dsms.io', name: 'HSE Manager', role: UserRole.HSE_MANAGER, department: 'HSE' },
    { id: 'user-sup', email: 'supervisor@dsms.io', name: 'Site Supervisor', role: UserRole.SUPERVISOR, department: 'Operations' },
    { id: 'user-op', email: 'operator@dsms.io', name: 'Control Room Operator', role: UserRole.OPERATOR, department: 'Operations' },
    { id: 'user-cnt', email: 'contractor@dsms.io', name: 'Contractor ABC Ltd', role: UserRole.CONTRACTOR, department: 'External' },
    { id: 'user-view', email: 'viewer@dsms.io', name: 'Management Viewer', role: UserRole.VIEWER, department: 'Management' },
  ];

  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash, isActive: true },
    });
  }

  // VA Servers
  await Promise.all([
    prisma.vAServer.upsert({
      where: { ipAddress: '192.168.10.10' },
      update: {},
      create: {
        id: 'va-server-01',
        name: 'VA-SERVER-01',
        ipAddress: '192.168.10.10',
        gpuCount: 2,
        gpuModel: 'NVIDIA T4',
        totalVramGB: 32,
        status: 'online',
      },
    }),
    prisma.vAServer.upsert({
      where: { ipAddress: '192.168.10.11' },
      update: {},
      create: {
        id: 'va-server-02',
        name: 'VA-SERVER-02',
        ipAddress: '192.168.10.11',
        gpuCount: 2,
        gpuModel: 'NVIDIA T4',
        totalVramGB: 32,
        status: 'online',
      },
    }),
  ]);

  // AI Models (one per usecase)
  const modelDefs = [
    { type: 'ppe', sub: 'helmet', ver: 'v1.2.0', file: 'helmet_v1.2.0.pt', map: 0.87, prec: 0.89, rec: 0.85, nc: 3, cls: ['no_helmet', 'no_jacket', 'no_shoe'] },
    { type: 'tamper', sub: null, ver: 'v1.1.0', file: 'tamper_v1.1.0.pt', map: 0.88, prec: 0.91, rec: 0.86, nc: 5, cls: ['blackout', 'blocked', 'low_illum', 'frozen', 'object'] },
    { type: 'fire', sub: null, ver: 'v2.1.0', file: 'fire_v2.1.0.pt', map: 0.82, prec: 0.84, rec: 0.80, nc: 2, cls: ['fire', 'smoke'] },
    { type: 'intrusion', sub: null, ver: 'v1.3.0', file: 'intrusion_v1.3.0.pt', map: 0.86, prec: 0.88, rec: 0.84, nc: 2, cls: ['person_confined', 'person_excavation'] },
    { type: 'barricade', sub: null, ver: 'v1.0.0', file: 'barricade_v1.0.0.pt', map: 0.77, prec: 0.79, rec: 0.75, nc: 5, cls: ['no_barricade_excav', 'no_barricade_lift', 'no_handrail', 'no_grating', 'floor_opening'] },
    { type: 'height', sub: 'scaffold', ver: 'v1.5.1', file: 'height_v1.5.1.pt', map: 0.78, prec: 0.81, rec: 0.76, nc: 3, cls: ['scaffold_unsafe', 'no_harness', 'ladder_unsafe'] },
    { type: 'fall', sub: null, ver: 'v1.0.0', file: 'fall_v1.0.0.pt', map: null, prec: 0.92, rec: 0.88, nc: 1, cls: ['person_fallen'] },
    { type: 'nomotion', sub: null, ver: 'v1.0.0', file: 'nomotion_v1.0.0.pt', map: null, prec: 0.87, rec: 0.84, nc: 1, cls: ['no_motion_person'] },
    { type: 'lifting', sub: null, ver: 'v1.1.0', file: 'lifting_v1.1.0.pt', map: 0.76, prec: 0.78, rec: 0.74, nc: 4, cls: ['lift_zone_intrusion', 'no_barricade', 'unsafe_position', 'path_obstruction'] },
  ];

  for (const m of modelDefs) {
    await prisma.aIModel.create({
      data: {
        usecaseType: m.type,
        subType: m.sub,
        version: m.ver,
        fileName: m.file,
        filePath: `/app/models/${m.type}/${m.file}`,
        fileSizeMB: 14.5 + Math.random() * 20,
        numClasses: m.nc,
        classNames: JSON.stringify(m.cls),
        mapAt50: m.map,
        precision: m.prec,
        recall: m.rec,
        f1Score: m.prec && m.rec ? (2 * m.prec * m.rec) / (m.prec + m.rec) : null,
        fps: 45 + Math.random() * 30,
        status: ModelStatus.DEPLOYED,
        deployedAt: new Date('2024-01-15'),
        deployedBy: 'user-admin',
      },
    });
  }

  // Usecase templates
  const usecaseTemplates = [
    { type: 'ppe', name: 'PPE Detection', desc: 'Detects missing PPE (helmet, jacket, safety shoes)', subs: ['no_helmet', 'no_jacket', 'no_shoe'], latency: 500, acc: 0.80, cls: 'PPEDetector', icon: 'hard-hat', color: '#E74C3C' },
    { type: 'tamper', name: 'Camera Tampering', desc: 'Detects camera tampering: hand block, blackout, object, low freq, low illumination', subs: ['hand_block', 'blackout', 'object_cover', 'low_freq', 'low_illumination'], latency: 200, acc: 0.85, cls: 'TamperDetector', icon: 'camera-off', color: '#F39C12' },
    { type: 'fire', name: 'Fire & Smoke', desc: 'Detects visible flames and persistent smoke', subs: ['fire_visible', 'smoke_detected'], latency: 800, acc: 0.80, cls: 'FireDetector', icon: 'flame', color: '#E67E22' },
    { type: 'intrusion', name: 'Intrusion Detection', desc: 'Detects unauthorized entry into confined space or excavation', subs: ['confined_space_entry', 'excavation_crossing'], latency: 400, acc: 0.85, cls: 'IntrusionDetector', icon: 'user-x', color: '#8E44AD' },
    { type: 'barricade', name: 'Barricade Absence', desc: 'Detects missing barricades around excavations, lifting zones, handrails', subs: ['excavation_unprotected', 'lifting_unprotected', 'no_handrail', 'no_grating', 'floor_opening'], latency: 600, acc: 0.75, cls: 'BarricadeDetector', icon: 'construction', color: '#D35400' },
    { type: 'height', name: 'Working at Height', desc: '13 sub-usecases: scaffold, ladder, walkway, harness, hook compliance', subs: ['scaffold_safety', 'harness_compliance', 'ladder_safety', 'walkway_safety'], latency: 600, acc: 0.75, cls: 'WorkAtHeightDetector', icon: 'triangle-alert', color: '#2980B9' },
    { type: 'fall', name: 'Person Falling', desc: 'Detects sudden person fall using pose estimation', subs: ['person_fallen'], latency: 500, acc: 0.90, cls: 'PersonFallDetector', icon: 'user-round-x', color: '#C0392B' },
    { type: 'nomotion', name: 'No Motion', desc: 'Detects collapsed/unconscious person via no-motion threshold', subs: ['unconscious_worker'], latency: 1000, acc: 0.85, cls: 'NoMotionDetector', icon: 'pause', color: '#7F8C8D' },
    { type: 'lifting', name: 'Lifting Safety', desc: 'Intrusion in lift zone, barricade absence, worker positioning, path obstruction', subs: ['lift_zone_intrusion', 'no_barricade', 'unsafe_worker_position', 'path_obstruction'], latency: 600, acc: 0.75, cls: 'LiftingDetector', icon: 'package', color: '#1ABC9C' },
  ];

  for (const t of usecaseTemplates) {
    await prisma.usecaseTemplate.upsert({
      where: { type: t.type },
      update: {},
      create: {
        name: t.name,
        type: t.type,
        description: t.desc,
        subTypes: JSON.stringify(t.subs),
        alertLatency: t.latency,
        minAccuracy: t.acc,
        modelClass: t.cls,
        icon: t.icon,
        color: t.color,
      },
    });
  }

  // Global alert rules
  for (const uc of usecaseTemplates) {
    await prisma.alertRule.create({
      data: {
        usecaseType: uc.type,
        isGlobal: true,
        confidenceMin: 0.7,
        cooldownSecs: 30,
        maxAlertsPerHr: 10,
        notifyRoles: JSON.stringify(['HSE_MANAGER', 'SUPERVISOR']),
        notifyEmails: JSON.stringify(['hse@dsms.io']),
        notifyPhones: JSON.stringify([]),
        severity: uc.type === 'fall' || uc.type === 'fire' ? 'CRITICAL' : 'HIGH',
        isActive: true,
        schedule: JSON.stringify({ enabled: true, hours: '00:00-23:59', days: [1, 2, 3, 4, 5, 6, 7] }),
      },
    });
  }

  // Topology nodes
  const topoNodes = [
    { nodeType: 'internet', label: 'Internet Gateway', ipAddress: '10.0.0.1', status: 'online' },
    { nodeType: 'switch', label: 'Core Switch', ipAddress: '192.168.0.1', status: 'online' },
    { nodeType: 'va_server', label: 'VA-SERVER-01', ipAddress: '192.168.10.10', status: 'online' },
    { nodeType: 'va_server', label: 'VA-SERVER-02', ipAddress: '192.168.10.11', status: 'online' },
    { nodeType: 'database', label: 'MySQL DB', ipAddress: '192.168.10.20', status: 'online' },
    { nodeType: 'redis', label: 'Redis Cache', ipAddress: '192.168.10.21', status: 'online' },
    { nodeType: 'nas', label: 'NAS Storage', ipAddress: '192.168.10.30', status: 'online' },
    { nodeType: 'api', label: 'Platform API', ipAddress: '192.168.10.40', status: 'online' },
  ];

  for (const n of topoNodes) {
    await prisma.topologyNode.create({ data: n });
  }

  // Project
  await prisma.project.create({
    data: {
      siteId: site.id,
      name: 'VisionNxt DSMS Phase 1 Deployment',
      description: 'Initial deployment of AI safety monitoring for BPCL Bina Refinery covering 16 cameras across 3 zones',
      status: 'active',
      startDate: new Date('2024-01-01'),
      endDate: new Date('2024-06-30'),
      owner: 'user-admin',
      milestones: {
        create: [
          { title: 'Infrastructure Setup', status: 'completed', dueDate: new Date('2024-01-31'), completedAt: new Date('2024-01-28') },
          { title: 'Camera Installation & Config', status: 'completed', dueDate: new Date('2024-02-28'), completedAt: new Date('2024-02-25') },
          { title: 'AI Model Training & Validation', status: 'completed', dueDate: new Date('2024-03-31'), completedAt: new Date('2024-03-30') },
          { title: 'User Acceptance Testing', status: 'in_progress', dueDate: new Date('2024-05-31') },
          { title: 'Go-Live & Handover', status: 'pending', dueDate: new Date('2024-06-30') },
        ],
      },
    },
  });

  console.log('Seed complete.');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
