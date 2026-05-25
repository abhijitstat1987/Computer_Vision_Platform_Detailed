import { useState, useEffect } from 'react';
import { useStore } from '../lib/store';
import { mockCameras, usecaseTypes } from '../lib/mockData';
import { StatusBadge } from '../components/StatusBadge';
import { AlertCircle, Maximize2 } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

export function LiveView() {
  const violations = useStore((state) => state.violations);
  const cameras = useStore((state) => state.cameras);
  const [selectedCameras, setSelectedCameras] = useState(mockCameras.slice(0, 12).map(c => c.id));
  const [selectedUsecases, setSelectedUsecases] = useState<string[]>(usecaseTypes.map(u => u.id));
  const [fullscreenCamera, setFullscreenCamera] = useState<string | null>(null);

  const recentViolations = violations
    .filter(v => selectedUsecases.includes(v.usecaseType))
    .slice(0, 20);

  const displayCameras = cameras.filter(c => selectedCameras.includes(c.id));

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* Camera Grid */}
      <div className="flex-1 p-4 overflow-y-auto">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-2xl font-bold text-white">Live Monitoring</h1>
          <div className="flex gap-2 flex-wrap">
            {usecaseTypes.map(uc => (
              <button
                key={uc.id}
                onClick={() => {
                  setSelectedUsecases(prev =>
                    prev.includes(uc.id)
                      ? prev.filter(id => id !== uc.id)
                      : [...prev, uc.id]
                  );
                }}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                  selectedUsecases.includes(uc.id)
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                }`}
              >
                {uc.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-4">
          {displayCameras.map((camera, index) => {
            // Manufacturing facility images with workers in bright orange/red PPE coveralls
            const cameraFeeds = [
              'https://images.unsplash.com/photo-1566085351395-42ad61f72165?w=640&h=360&fit=crop&q=80', // Workers in orange jumpsuits
              'https://images.unsplash.com/photo-1762073574572-31cf6d0ebba4?w=640&h=360&fit=crop&q=80', // Worker in orange coverall with hard hat
              'https://images.unsplash.com/photo-1622057655812-668d0c737144?w=640&h=360&fit=crop&q=80', // Workers in orange jackets
              'https://images.unsplash.com/photo-1744301062790-e0d90a7ceced?w=640&h=360&fit=crop&q=80', // Workers on platform in industrial plant
              'https://images.unsplash.com/photo-1594581835488-0b95b8b0bacd?w=640&h=360&fit=crop&q=80', // Workers in orange with industrial background
              'https://images.unsplash.com/photo-1759984738054-cbdb13ec3fda?w=640&h=360&fit=crop&q=80', // Workers in neon safety suits
              'https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?w=640&h=360&fit=crop&q=80', // Factory floor with workers
              'https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=640&h=360&fit=crop&q=80', // Industrial worker with PPE
              'https://images.unsplash.com/photo-1652211955967-99c892925469?w=640&h=360&fit=crop&q=80', // Group of workers in factory
              'https://images.unsplash.com/photo-1651525670114-2b8117390b28?w=640&h=360&fit=crop&q=80', // Workers in industrial setting
              'https://images.unsplash.com/photo-1581091212991-8891c7d4bd9b?w=640&h=360&fit=crop&q=80', // Engineers in factory
              'https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=640&h=360&fit=crop&q=80'  // Refinery worker with helmet
            ];

            return (
            <div key={camera.id} className="relative bg-gray-900 rounded-lg overflow-hidden border border-gray-800 group">
              <div className="aspect-video bg-gray-800 relative">
                <img
                  src={cameraFeeds[index % cameraFeeds.length]}
                  alt={camera.name}
                  className="w-full h-full object-cover"
                />

                {/* Simulated bounding boxes */}
                <svg className="absolute inset-0 w-full h-full pointer-events-none">
                  {Math.random() > 0.7 && (
                    <rect
                      x="30%"
                      y="40%"
                      width="120"
                      height="160"
                      fill="none"
                      stroke="#E74C3C"
                      strokeWidth="2"
                    />
                  )}
                </svg>

                <button
                  onClick={() => setFullscreenCamera(camera.id)}
                  className="absolute top-2 right-2 p-1.5 bg-black/50 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <Maximize2 className="w-4 h-4 text-white" />
                </button>

                <div className="absolute top-2 left-2">
                  <StatusBadge status={camera.status} variant="camera" />
                </div>

                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-3">
                  <div className="text-white font-medium text-sm">{camera.name}</div>
                  <div className="text-gray-300 text-xs">{camera.make}</div>
                </div>
              </div>
            </div>
            );
          })}
        </div>

        {/* Camera Switcher */}
        <div className="mt-4 p-4 bg-gray-900 rounded-lg border border-gray-800">
          <div className="text-sm text-gray-400 mb-2">Select cameras to display (12 max)</div>
          <div className="flex gap-2 flex-wrap">
            {mockCameras.map(cam => (
              <button
                key={cam.id}
                onClick={() => {
                  setSelectedCameras(prev => {
                    if (prev.includes(cam.id)) {
                      return prev.filter(id => id !== cam.id);
                    } else if (prev.length < 12) {
                      return [...prev, cam.id];
                    }
                    return prev;
                  });
                }}
                className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                  selectedCameras.includes(cam.id)
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                }`}
              >
                {cam.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Real-time Violation Feed */}
      <div className="w-80 bg-gray-900 border-l border-gray-800 overflow-y-auto">
        <div className="sticky top-0 bg-gray-900 border-b border-gray-800 p-4">
          <h2 className="font-bold text-white flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-red-500" />
            Live Alerts
          </h2>
          <p className="text-xs text-gray-400 mt-1">{recentViolations.length} recent violations</p>
        </div>

        <div className="p-4 space-y-3">
          {recentViolations.map((violation) => (
            <div
              key={violation.id}
              className="bg-gray-800 rounded-lg p-3 border border-gray-700 hover:border-blue-600 transition-colors cursor-pointer"
            >
              <div className="flex items-start gap-3">
                <img
                  src={violation.screenshotUrl}
                  alt="Violation"
                  className="w-16 h-16 rounded object-cover"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <StatusBadge status={violation.severity} variant="severity" />
                  </div>
                  <div className="text-sm font-medium text-white mb-1">
                    {violation.usecaseName}
                  </div>
                  <div className="text-xs text-gray-400 mb-1">{violation.cameraName}</div>
                  <div className="text-xs text-gray-500">
                    {formatDistanceToNow(new Date(violation.detectedAt), { addSuffix: true })}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Fullscreen Modal */}
      {fullscreenCamera && (
        <div className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-8">
          <button
            onClick={() => setFullscreenCamera(null)}
            className="absolute top-4 right-4 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg"
          >
            Close
          </button>
          <div className="w-full max-w-6xl">
            <img
              src="https://images.unsplash.com/photo-1566085351395-42ad61f72165?w=1920&h=1080&fit=crop&q=80"
              alt="Fullscreen camera"
              className="w-full rounded-lg"
            />
          </div>
        </div>
      )}
    </div>
  );
}
