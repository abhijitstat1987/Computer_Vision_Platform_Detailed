// Zustand store for global state management
import { create } from 'zustand';
import { mockViolations, mockCameras, mockVAServers } from './mockData';

interface Violation {
  id: string;
  cameraId: string;
  cameraName: string;
  zoneName: string;
  areaName: string;
  usecaseType: string;
  usecaseName: string;
  subType: string;
  severity: string;
  confidence: number;
  detectedAt: string;
  screenshotUrl: string;
  clipUrl: string;
  status: string;
  acknowledgedBy: string | null;
  acknowledgedAt: string | null;
  notifSent: boolean;
  boundingBoxes: any[];
}

interface Camera {
  id: string;
  name: string;
  status: string;
  zoneId: string;
  areaId: string;
  lastSeenAt: string;
  enabledUsecases: string[];
}

interface AppStore {
  violations: Violation[];
  cameras: Camera[];
  vaServers: any[];
  selectedCamera: string | null;
  filters: {
    zones: string[];
    usecases: string[];
    severity: string[];
    status: string[];
    dateRange: [Date | null, Date | null];
  };
  addViolation: (violation: Violation) => void;
  updateCameraStatus: (cameraId: string, status: string) => void;
  updateVAMetrics: (serverId: string, metrics: any) => void;
  setFilters: (filters: Partial<AppStore['filters']>) => void;
  setSelectedCamera: (cameraId: string | null) => void;
}

export const useStore = create<AppStore>((set) => ({
  violations: mockViolations,
  cameras: mockCameras,
  vaServers: mockVAServers,
  selectedCamera: null,
  filters: {
    zones: [],
    usecases: [],
    severity: [],
    status: [],
    dateRange: [null, null]
  },
  addViolation: (violation) => set((state) => ({
    violations: [violation, ...state.violations]
  })),
  updateCameraStatus: (cameraId, status) => set((state) => ({
    cameras: state.cameras.map(c => c.id === cameraId ? { ...c, status } : c)
  })),
  updateVAMetrics: (serverId, metrics) => set((state) => ({
    vaServers: state.vaServers.map(s => s.id === serverId ? { ...s, metrics } : s)
  })),
  setFilters: (filters) => set((state) => ({
    filters: { ...state.filters, ...filters }
  })),
  setSelectedCamera: (cameraId) => set({ selectedCamera: cameraId })
}));
