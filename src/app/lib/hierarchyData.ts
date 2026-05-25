// Hierarchical organization structure

export interface Company {
  id: string;
  name: string;
  code: string;
  industry: string;
  sites: Site[];
}

export interface Site {
  id: string;
  companyId: string;
  name: string;
  code: string;
  address: string;
  city: string;
  state: string;
  country: string;
  timezone: string;
  latitude?: number;
  longitude?: number;
  zones: Zone[];
}

export interface Zone {
  id: string;
  siteId: string;
  name: string;
  code: string;
  description: string;
  zoneType: 'process' | 'storage' | 'admin' | 'maintenance' | 'loading';
  areas: Area[];
  assignedServerIds: string[];
}

export interface Area {
  id: string;
  zoneId: string;
  name: string;
  code: string;
  description: string;
  riskLevel: 'high' | 'medium' | 'low';
  cameras: string[]; // camera IDs
  enabledUsecases: string[];
}

export const mockCompany: Company = {
  id: 'comp-1',
  name: 'BPCL',
  code: 'BPCL',
  industry: 'Oil & Gas Refinery',
  sites: [
    {
      id: 'site-1',
      companyId: 'comp-1',
      name: 'Bina Refinery',
      code: 'BINA',
      address: 'Bina, Sagar District',
      city: 'Bina',
      state: 'Madhya Pradesh',
      country: 'India',
      timezone: 'Asia/Kolkata',
      latitude: 24.1900,
      longitude: 78.5800,
      zones: [
        {
          id: 'z1',
          siteId: 'site-1',
          name: 'Process Area 1',
          code: 'PA-01',
          description: 'Primary distillation and catalytic cracking units',
          zoneType: 'process',
          assignedServerIds: ['va-1'],
          areas: [
            {
              id: 'a1',
              zoneId: 'z1',
              name: 'Reactor Block A',
              code: 'RBA',
              description: 'Main reactor units and heat exchangers',
              riskLevel: 'high',
              cameras: ['cam-001', 'cam-002', 'cam-003'],
              enabledUsecases: ['ppe', 'fire', 'height']
            },
            {
              id: 'a2',
              zoneId: 'z1',
              name: 'Reactor Block B',
              code: 'RBB',
              description: 'Secondary reactor units',
              riskLevel: 'high',
              cameras: ['cam-004', 'cam-005'],
              enabledUsecases: ['ppe', 'fire']
            },
            {
              id: 'a3',
              zoneId: 'z1',
              name: 'Control Room Corridor',
              code: 'CRC',
              description: 'Access corridor to control room',
              riskLevel: 'low',
              cameras: ['cam-006'],
              enabledUsecases: ['intrusion']
            }
          ]
        },
        {
          id: 'z2',
          siteId: 'site-1',
          name: 'Process Area 2',
          code: 'PA-02',
          description: 'Hydrotreating and reforming units',
          zoneType: 'process',
          assignedServerIds: ['va-1'],
          areas: [
            {
              id: 'a4',
              zoneId: 'z2',
              name: 'Distillation Unit',
              code: 'DU-01',
              description: 'Crude distillation column',
              riskLevel: 'high',
              cameras: ['cam-007', 'cam-008'],
              enabledUsecases: ['ppe', 'fire', 'barricade']
            },
            {
              id: 'a5',
              zoneId: 'z2',
              name: 'Heat Exchanger Area',
              code: 'HEA',
              description: 'Heat exchanger battery',
              riskLevel: 'medium',
              cameras: ['cam-009'],
              enabledUsecases: ['ppe']
            }
          ]
        },
        {
          id: 'z3',
          siteId: 'site-1',
          name: 'Storage Tank Farm',
          code: 'STF-01',
          description: 'Crude oil and product storage tanks',
          zoneType: 'storage',
          assignedServerIds: ['va-2'],
          areas: [
            {
              id: 'a6',
              zoneId: 'z3',
              name: 'Tank Farm North',
              code: 'TFN',
              description: 'Tanks 1-10',
              riskLevel: 'high',
              cameras: ['cam-010', 'cam-011', 'cam-012'],
              enabledUsecases: ['fire', 'intrusion', 'ppe']
            },
            {
              id: 'a7',
              zoneId: 'z3',
              name: 'Tank Farm South',
              code: 'TFS',
              description: 'Tanks 11-20',
              riskLevel: 'high',
              cameras: ['cam-013', 'cam-014'],
              enabledUsecases: ['fire', 'intrusion']
            }
          ]
        },
        {
          id: 'z4',
          siteId: 'site-1',
          name: 'Loading Bay',
          code: 'LB-01',
          description: 'Product loading and truck dispatch',
          zoneType: 'loading',
          assignedServerIds: ['va-2'],
          areas: [
            {
              id: 'a8',
              zoneId: 'z4',
              name: 'Loading Platform 1',
              code: 'LP1',
              description: 'Truck loading bay 1',
              riskLevel: 'medium',
              cameras: ['cam-015'],
              enabledUsecases: ['ppe', 'barricade']
            },
            {
              id: 'a9',
              zoneId: 'z4',
              name: 'Loading Platform 2',
              code: 'LP2',
              description: 'Truck loading bay 2',
              riskLevel: 'medium',
              cameras: ['cam-016'],
              enabledUsecases: ['ppe', 'barricade']
            }
          ]
        }
      ]
    }
  ]
};

export const getAllZones = (siteId: string) => {
  const site = mockCompany.sites.find(s => s.id === siteId);
  return site?.zones || [];
};

export const getAllAreas = (zoneId: string) => {
  for (const site of mockCompany.sites) {
    const zone = site.zones.find(z => z.id === zoneId);
    if (zone) return zone.areas;
  }
  return [];
};

export const getAreaById = (areaId: string) => {
  for (const site of mockCompany.sites) {
    for (const zone of site.zones) {
      const area = zone.areas.find(a => a.id === areaId);
      if (area) return area;
    }
  }
  return null;
};

export const getZoneById = (zoneId: string) => {
  for (const site of mockCompany.sites) {
    const zone = site.zones.find(z => z.id === zoneId);
    if (zone) return zone;
  }
  return null;
};

export const getSiteById = (siteId: string) => {
  return mockCompany.sites.find(s => s.id === siteId);
};
