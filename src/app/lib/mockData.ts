// Mock data for VisionNxt DSMS platform

export const mockSites = [
  {
    id: '1',
    name: 'BPCL Bina Refinery',
    code: 'BPCL-BINA',
    address: 'Bina, Madhya Pradesh',
    timezone: 'Asia/Kolkata'
  }
];

export const mockZones = [
  { id: 'z1', siteId: '1', name: 'Process Area 1', code: 'PA-01' },
  { id: 'z2', siteId: '1', name: 'Process Area 2', code: 'PA-02' },
  { id: 'z3', siteId: '1', name: 'Storage Tank Farm', code: 'STF-01' }
];

export const mockAreas = [
  { id: 'a1', zoneId: 'z1', name: 'Reactor Block A', code: 'RBA' },
  { id: 'a2', zoneId: 'z1', name: 'Reactor Block B', code: 'RBB' },
  { id: 'a3', zoneId: 'z2', name: 'Distillation Unit', code: 'DU-01' },
  { id: 'a4', zoneId: 'z3', name: 'Tank Farm North', code: 'TFN' }
];

export const mockCameras = Array.from({ length: 16 }, (_, i) => ({
  id: `cam-${String(i + 1).padStart(3, '0')}`,
  name: `CAM-PA${Math.ceil((i + 1) / 6)}-${String(i + 1).padStart(3, '0')}`,
  zoneId: mockZones[Math.floor(i / 6) % 3].id,
  areaId: mockAreas[i % 4].id,
  status: i % 8 === 0 ? 'OFFLINE' : i % 7 === 0 ? 'DEGRADED' : 'ONLINE',
  rtspUrl: `rtsp://192.168.1.${10 + i}:554/stream1`,
  ipAddress: `192.168.1.${10 + i}`,
  make: ['Axis', 'Hikvision', 'Dahua'][i % 3],
  model: `Model-${i % 3}`,
  fps: 25,
  inferFps: 10,
  lastSeenAt: new Date(Date.now() - Math.random() * 300000).toISOString(),
  isActive: true,
  enabledUsecases: ['ppe', 'fire', 'intrusion', 'height'].slice(0, Math.ceil(Math.random() * 4) + 1)
}));

export const usecaseTypes = [
  { id: 'ppe', name: 'PPE Detection', color: '#E74C3C', icon: 'hard-hat' },
  { id: 'fire', name: 'Fire & Smoke', color: '#E67E22', icon: 'flame' },
  { id: 'intrusion', name: 'Intrusion', color: '#8E44AD', icon: 'user-x' },
  { id: 'height', name: 'Working at Height', color: '#2980B9', icon: 'triangle-alert' },
  { id: 'fall', name: 'Person Falling', color: '#C0392B', icon: 'user-round-x' },
  { id: 'tamper', name: 'Camera Tampering', color: '#F39C12', icon: 'camera-off' },
  { id: 'barricade', name: 'Barricade Absence', color: '#D35400', icon: 'construction' },
  { id: 'nomotion', name: 'No Motion', color: '#7F8C8D', icon: 'pause' },
  { id: 'lifting', name: 'Lifting Safety', color: '#1ABC9C', icon: 'package' }
];

const violationSubTypes = {
  ppe: ['no_helmet', 'no_jacket', 'no_shoe'],
  fire: ['fire_visible', 'smoke_detected'],
  intrusion: ['confined_space_entry', 'excavation_crossing'],
  height: ['scaffold_safety', 'harness_compliance', 'ladder_safety'],
  fall: ['person_fallen'],
  tamper: ['blackout', 'blocked_lens', 'low_illumination', 'frozen'],
  barricade: ['excavation_unprotected', 'floor_opening'],
  nomotion: ['unconscious_worker'],
  lifting: ['unsafe_lift_zone', 'path_obstruction']
};

// Refinery-specific images for different violation types - workers in orange/red PPE coveralls
const refineryImages = {
  ppe: [
    'https://images.unsplash.com/photo-1566085351395-42ad61f72165?w=1920&q=80', // Workers in orange jumpsuits
    'https://images.unsplash.com/photo-1762073574572-31cf6d0ebba4?w=1920&q=80', // Worker in orange coverall with hard hat
    'https://images.unsplash.com/photo-1622057655812-668d0c737144?w=1920&q=80'  // Workers in orange jackets
  ],
  fire: [
    'https://images.unsplash.com/photo-1525267219888-bb077b8792cc?w=1920&q=80',
    'https://images.unsplash.com/photo-1729339425578-8b34bbad0e1c?w=1920&q=80' // Fire fighters in orange gear
  ],
  intrusion: [
    'https://images.unsplash.com/photo-1744301062790-e0d90a7ceced?w=1920&q=80', // Workers on platform in industrial plant
    'https://images.unsplash.com/photo-1594581835488-0b95b8b0bacd?w=1920&q=80'  // Workers in orange with industrial background
  ],
  height: [
    'https://images.unsplash.com/photo-1681812508855-f7b04fefcd83?w=1920&q=80', // Worker in coverall on ladder
    'https://images.unsplash.com/photo-1759984738054-cbdb13ec3fda?w=1920&q=80'  // Workers in neon safety suits
  ],
  fall: [
    'https://images.unsplash.com/photo-1530124566582-a618bc2615dc?w=1920&q=80'
  ],
  tamper: [
    'https://images.unsplash.com/photo-1557597774-9d273605dfa9?w=1920&q=80'
  ],
  barricade: [
    'https://images.unsplash.com/photo-1652211955967-99c892925469?w=1920&q=80', // Group of workers in factory
    'https://images.unsplash.com/photo-1651525670114-2b8117390b28?w=1920&q=80'  // Workers in industrial setting
  ],
  nomotion: [
    'https://images.unsplash.com/photo-1612594305665-e8267d68f518?w=1920&q=80'
  ],
  lifting: [
    'https://images.unsplash.com/photo-1581091212991-8891c7d4bd9b?w=1920&q=80', // Engineers in factory
    'https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?w=1920&q=80'  // Factory floor with workers
  ]
};

const demoVideos = [
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/SubaruOutbackOnStreetAndDirt.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
];

export const mockViolations = Array.from({ length: 150 }, (_, i) => {
  const usecase = usecaseTypes[Math.floor(Math.random() * usecaseTypes.length)];
  const subTypes = violationSubTypes[usecase.id as keyof typeof violationSubTypes];
  const detectedAt = new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000);
  const camera = mockCameras[Math.floor(Math.random() * mockCameras.length)];
  const zone = mockZones.find(z => z.id === camera.zoneId)!;
  const area = mockAreas.find(a => a.id === camera.areaId)!;
  const severity = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'][Math.floor(Math.random() * 4)];
  const status = ['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS', 'RESOLVED', 'FALSE_POSITIVE'][Math.floor(Math.random() * 5)];

  // Get relevant image for this usecase
  const usecaseImages = refineryImages[usecase.id as keyof typeof refineryImages] || [];
  const screenshotUrl = usecaseImages[Math.floor(Math.random() * usecaseImages.length)] || `https://picsum.photos/seed/${i}/1920/1080`;

  return {
    id: `v-${String(i + 1).padStart(5, '0')}`,
    cameraId: camera.id,
    cameraName: camera.name,
    zoneName: zone.name,
    areaName: area.name,
    usecaseType: usecase.id,
    usecaseName: usecase.name,
    subType: subTypes[Math.floor(Math.random() * subTypes.length)],
    severity,
    confidence: 0.7 + Math.random() * 0.25,
    detectedAt: detectedAt.toISOString(),
    screenshotUrl,
    clipUrl: demoVideos[i % demoVideos.length],
    status,
    acknowledgedBy: status !== 'OPEN' ? 'John Smith' : null,
    acknowledgedAt: status !== 'OPEN' ? new Date(detectedAt.getTime() + Math.random() * 3600000).toISOString() : null,
    notifSent: Math.random() > 0.2,
    boundingBoxes: [{
      x: 400 + Math.random() * 800,
      y: 200 + Math.random() * 600,
      w: 100 + Math.random() * 200,
      h: 150 + Math.random() * 250,
      label: subTypes[0],
      conf: 0.7 + Math.random() * 0.25
    }]
  };
});

export const mockUsers = [
  { id: '1', email: 'admin@dsms.io', name: 'Admin User', role: 'ADMIN', department: 'IT', isActive: true, twoFactorEnabled: true },
  { id: '2', email: 'hse@dsms.io', name: 'HSE Manager', role: 'HSE_MANAGER', department: 'HSE', isActive: true, twoFactorEnabled: false },
  { id: '3', email: 'supervisor@dsms.io', name: 'Site Supervisor', role: 'SUPERVISOR', department: 'Operations', isActive: true, twoFactorEnabled: false },
  { id: '4', email: 'contractor@dsms.io', name: 'Contractor ABC', role: 'CONTRACTOR', department: 'External', isActive: true, twoFactorEnabled: false }
];

export const mockVAServers = [
  {
    id: 'va-1',
    name: 'VA-SERVER-01',
    ipAddress: '192.168.10.10',
    gpuCount: 2,
    gpuModel: 'NVIDIA T4',
    totalVramGB: 32,
    status: 'online',
    metrics: {
      cpuPct: 45 + Math.random() * 20,
      ramPct: 65 + Math.random() * 15,
      gpuPct: 75 + Math.random() * 15,
      gpuVramPct: 60 + Math.random() * 20,
      diskPct: 40,
      tempCelsius: 65 + Math.random() * 10,
      camerasActive: 8,
      fps: 8.5 + Math.random() * 1.5
    }
  },
  {
    id: 'va-2',
    name: 'VA-SERVER-02',
    ipAddress: '192.168.10.11',
    gpuCount: 2,
    gpuModel: 'NVIDIA T4',
    totalVramGB: 32,
    status: 'online',
    metrics: {
      cpuPct: 50 + Math.random() * 20,
      ramPct: 70 + Math.random() * 15,
      gpuPct: 80 + Math.random() * 10,
      gpuVramPct: 65 + Math.random() * 20,
      diskPct: 35,
      tempCelsius: 68 + Math.random() * 10,
      camerasActive: 8,
      fps: 8.2 + Math.random() * 1.8
    }
  }
];

export const mockAIModels = [
  { id: 'm1', usecaseType: 'ppe', subType: 'helmet', version: 'v1.2.0', status: 'DEPLOYED', mapAt50: 0.87, precision: 0.89, recall: 0.85, deployedAt: '2024-01-15' },
  { id: 'm2', usecaseType: 'fire', subType: null, version: 'v2.1.0', status: 'DEPLOYED', mapAt50: 0.82, precision: 0.84, recall: 0.80, deployedAt: '2024-02-01' },
  { id: 'm3', usecaseType: 'height', subType: 'scaffold', version: 'v1.5.1', status: 'DEPLOYED', mapAt50: 0.78, precision: 0.81, recall: 0.76, deployedAt: '2024-01-20' },
  { id: 'm4', usecaseType: 'ppe', subType: 'helmet', version: 'v1.3.0', status: 'STAGING', mapAt50: 0.91, precision: 0.93, recall: 0.89, deployedAt: null }
];

export const currentUser = mockUsers[0];
