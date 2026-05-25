// Simulated WebSocket for real-time updates
import { useStore } from './store';
import { mockCameras, mockViolations, usecaseTypes } from './mockData';

class MockWebSocket {
  private intervalId: NodeJS.Timeout | null = null;

  connect() {
    // Simulate new violations every 10-30 seconds
    this.intervalId = setInterval(() => {
      const randomCamera = mockCameras[Math.floor(Math.random() * mockCameras.length)];
      const randomUsecase = usecaseTypes[Math.floor(Math.random() * usecaseTypes.length)];

      const newViolation = {
        id: `v-${Date.now()}`,
        cameraId: randomCamera.id,
        cameraName: randomCamera.name,
        zoneName: 'Process Area 1',
        areaName: 'Reactor Block A',
        usecaseType: randomUsecase.id,
        usecaseName: randomUsecase.name,
        subType: 'detected_violation',
        severity: ['CRITICAL', 'HIGH', 'MEDIUM'][Math.floor(Math.random() * 3)],
        confidence: 0.75 + Math.random() * 0.2,
        detectedAt: new Date().toISOString(),
        screenshotUrl: `https://picsum.photos/seed/${Date.now()}/1920/1080`,
        clipUrl: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
        status: 'OPEN',
        acknowledgedBy: null,
        acknowledgedAt: null,
        notifSent: true,
        boundingBoxes: [{
          x: 400 + Math.random() * 800,
          y: 200 + Math.random() * 600,
          w: 150,
          h: 200,
          label: 'violation',
          conf: 0.85
        }]
      };

      useStore.getState().addViolation(newViolation);

      // Play alert sound for CRITICAL
      if (newViolation.severity === 'CRITICAL') {
        // In a real app, would play audio
        console.log('🚨 CRITICAL ALERT:', newViolation.usecaseName);
      }
    }, 15000 + Math.random() * 15000);

    // Simulate camera status changes
    setInterval(() => {
      const randomCamera = mockCameras[Math.floor(Math.random() * mockCameras.length)];
      const statuses = ['ONLINE', 'DEGRADED'];
      const newStatus = statuses[Math.floor(Math.random() * statuses.length)];
      useStore.getState().updateCameraStatus(randomCamera.id, newStatus);
    }, 30000);
  }

  disconnect() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
  }
}

export const mockWS = new MockWebSocket();
