import { useState, useRef, useEffect, useCallback } from 'react';
import { StatusBadge } from '../components/StatusBadge';
import { AddCameraModal } from '../components/AddCameraModal';
import { api } from '../lib/api';
import { Plus, Edit, Trash2, Save, RefreshCw, Loader2 } from 'lucide-react';

interface Camera {
  id: string;
  name: string;
  status: string;
  zoneId: string;
  areaId: string | null;
  rtspUrl: string;
  ipAddress: string;
  make: string | null;
  model: string | null;
  fps: number;
  inferFps: number;
  enabledUsecases: string[];
  zone?: { name: string };
  area?: { name: string } | null;
  liveStatus?: string;
}

const USECASES = [
  { id: 'ppe',        label: 'PPE Detection' },
  { id: 'fire',       label: 'Fire / Smoke' },
  { id: 'intrusion',  label: 'Intrusion' },
  { id: 'tamper',     label: 'Tamper' },
  { id: 'barricade',  label: 'Barricade' },
  { id: 'height',     label: 'Height Safety' },
  { id: 'fall',       label: 'Person Fall' },
  { id: 'nomotion',   label: 'No Motion' },
  { id: 'lifting',    label: 'Lifting Ergonomics' },
];

export function CameraConfig() {
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCamera, setSelectedCamera] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [isDrawingZone, setIsDrawingZone] = useState(false);
  const [zonePoints, setZonePoints] = useState<Array<[number, number]>>([]);
  const [draggingPointIndex, setDraggingPointIndex] = useState<number | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  const camera = cameras.find((c) => c.id === selectedCamera);

  const loadCameras = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<Camera[]>('/cameras');
      setCameras(data.map((c: any) => ({
        ...c,
        enabledUsecases: Array.isArray(c.enabledUsecases)
          ? c.enabledUsecases
          : JSON.parse(c.enabledUsecases || '[]'),
      })));
    } catch {
      // keep empty list
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadCameras(); }, [loadCameras]);

  const handleCameraAdded = (newCamera: any) => {
    const parsed = {
      ...newCamera,
      enabledUsecases: Array.isArray(newCamera.enabledUsecases)
        ? newCamera.enabledUsecases
        : JSON.parse(newCamera.enabledUsecases || '[]'),
    };
    setCameras((prev) => [...prev, parsed]);
    setSelectedCamera(parsed.id);
    setShowAddModal(false);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDrawingZone || draggingPointIndex !== null) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZonePoints((prev) => [...prev, [x, y]]);
  };

  const handlePointMouseDown = (e: React.MouseEvent, index: number) => {
    e.stopPropagation();
    setDraggingPointIndex(index);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (draggingPointIndex === null || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setZonePoints((prev) => {
      const next = [...prev];
      next[draggingPointIndex] = [x, y];
      return next;
    });
  };

  const handleMouseUp = () => setDraggingPointIndex(null);

  const saveZone = () => {
    setIsDrawingZone(false);
    setZonePoints([]);
  };

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="p-6">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-white">Camera Configuration</h1>
          <div className="flex items-center gap-2">
            <button
              onClick={loadCameras}
              disabled={loading}
              className="flex items-center gap-2 px-3 py-2 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg text-sm transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Camera
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-6">
          {/* Camera List */}
          <div className="bg-gray-900 rounded-lg border border-gray-800 overflow-hidden">
            <div className="p-4 border-b border-gray-800">
              <h3 className="font-bold text-white">
                Cameras {loading ? '' : `(${cameras.length})`}
              </h3>
            </div>
            <div className="divide-y divide-gray-800 max-h-[calc(100vh-16rem)] overflow-y-auto">
              {loading ? (
                <div className="flex items-center justify-center gap-2 p-8 text-gray-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading…
                </div>
              ) : cameras.length === 0 ? (
                <div className="p-8 text-center text-gray-500 text-sm">
                  No cameras configured.<br />Click <strong>Add Camera</strong> to get started.
                </div>
              ) : (
                cameras.map((cam) => (
                  <button
                    key={cam.id}
                    onClick={() => setSelectedCamera(cam.id)}
                    className={`w-full text-left p-4 hover:bg-gray-800 transition-colors ${
                      selectedCamera === cam.id ? 'bg-gray-800' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="font-medium text-white text-sm truncate pr-2">{cam.name}</div>
                      <StatusBadge status={cam.status} variant="camera" />
                    </div>
                    <div className="text-xs text-gray-400">{cam.zone?.name ?? '—'}</div>
                    <div className="text-xs text-gray-500 mt-0.5">
                      {cam.enabledUsecases.length} usecase{cam.enabledUsecases.length !== 1 ? 's' : ''}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Camera Details & Zone Editor */}
          <div className="col-span-2 space-y-6">
            {camera ? (
              <>
                {/* Camera Info */}
                <div className="bg-gray-900 rounded-lg p-6 border border-gray-800">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="font-bold text-white">{camera.name}</h3>
                      <div className="text-xs text-gray-400 mt-0.5">
                        {camera.zone?.name}{camera.area ? ` › ${camera.area.name}` : ''}
                      </div>
                    </div>
                    <button className="flex items-center gap-2 px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-sm transition-colors">
                      <Edit className="w-4 h-4" />
                      Edit
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-sm mb-4">
                    <div>
                      <div className="text-gray-400 mb-1 text-xs">RTSP URL</div>
                      <div className="text-white font-mono text-xs bg-gray-800 px-2 py-1.5 rounded truncate">
                        {camera.rtspUrl}
                      </div>
                    </div>
                    <div>
                      <div className="text-gray-400 mb-1 text-xs">IP Address</div>
                      <div className="text-white font-mono text-sm">{camera.ipAddress}</div>
                    </div>
                    <div>
                      <div className="text-gray-400 mb-1 text-xs">Make / Model</div>
                      <div className="text-white text-sm">{camera.make || '—'} {camera.model || ''}</div>
                    </div>
                    <div>
                      <div className="text-gray-400 mb-1 text-xs">FPS / Inference FPS</div>
                      <div className="text-white text-sm">{camera.fps} / {camera.inferFps}</div>
                    </div>
                  </div>

                  <div>
                    <div className="text-gray-400 mb-2 text-xs font-medium">Enabled Usecases</div>
                    <div className="flex gap-2 flex-wrap">
                      {USECASES.map((uc) => (
                        <span
                          key={uc.id}
                          className={`px-3 py-1 rounded text-xs font-medium ${
                            camera.enabledUsecases.includes(uc.id)
                              ? 'bg-blue-600 text-white'
                              : 'bg-gray-800 text-gray-500'
                          }`}
                        >
                          {uc.label}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Zone Editor */}
                <div className="bg-gray-900 rounded-lg border border-gray-800">
                  <div className="p-4 border-b border-gray-800 flex items-center justify-between">
                    <h3 className="font-bold text-white">ROI Zone Editor</h3>
                    <div className="flex gap-2">
                      {!isDrawingZone ? (
                        <button
                          onClick={() => setIsDrawingZone(true)}
                          className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm transition-colors"
                        >
                          <Plus className="w-4 h-4" />
                          Draw Zone
                        </button>
                      ) : (
                        <>
                          <button
                            onClick={() => setZonePoints([])}
                            disabled={zonePoints.length === 0}
                            className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm transition-colors disabled:opacity-50"
                          >
                            Clear All
                          </button>
                          <button
                            onClick={() => setZonePoints((p) => p.slice(0, -1))}
                            disabled={zonePoints.length === 0}
                            className="px-3 py-1.5 bg-yellow-600 hover:bg-yellow-700 text-white rounded-lg text-sm transition-colors disabled:opacity-50"
                          >
                            Undo
                          </button>
                          <button
                            onClick={saveZone}
                            disabled={zonePoints.length < 3}
                            className="flex items-center gap-2 px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm transition-colors disabled:opacity-50"
                          >
                            <Save className="w-4 h-4" />
                            Save Zone
                          </button>
                          <button
                            onClick={() => { setIsDrawingZone(false); setZonePoints([]); }}
                            className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-sm transition-colors"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="p-6">
                    <div className="relative aspect-video bg-gray-800 rounded-lg overflow-hidden">
                      <div
                        ref={canvasRef}
                        onClick={handleCanvasClick}
                        onMouseMove={handleMouseMove}
                        onMouseUp={handleMouseUp}
                        onMouseLeave={handleMouseUp}
                        className={`absolute inset-0 z-10 ${
                          isDrawingZone ? 'cursor-crosshair' : 'cursor-default pointer-events-none'
                        }`}
                        style={{ touchAction: 'none' }}
                      />

                      <img
                        src={`https://picsum.photos/seed/${camera.id}/1920/1080`}
                        alt="Camera view"
                        className="w-full h-full object-cover"
                        draggable={false}
                      />

                      {isDrawingZone && (
                        <div className="absolute inset-0 border-4 border-blue-500 pointer-events-none" />
                      )}

                      {zonePoints.length > 0 && (
                        <svg className="absolute inset-0 w-full h-full" style={{ pointerEvents: 'none' }}>
                          {zonePoints.length > 2 && (
                            <polygon
                              points={zonePoints.map((p) => `${p[0]}%,${p[1]}%`).join(' ')}
                              fill="#3B82F6"
                              fillOpacity="0.2"
                              stroke="#3B82F6"
                              strokeWidth="2"
                              strokeDasharray="8,4"
                            />
                          )}
                          {zonePoints.map((point, i) => {
                            if (i === 0) return null;
                            const prev = zonePoints[i - 1];
                            return (
                              <line
                                key={`line-${i}`}
                                x1={`${prev[0]}%`} y1={`${prev[1]}%`}
                                x2={`${point[0]}%`} y2={`${point[1]}%`}
                                stroke="#3B82F6" strokeWidth="3"
                              />
                            );
                          })}
                        </svg>
                      )}

                      {isDrawingZone && zonePoints.length > 0 && (
                        <div className="absolute inset-0 pointer-events-none">
                          {zonePoints.map((point, i) => (
                            <div
                              key={`point-${i}`}
                              onMouseDown={(e) => handlePointMouseDown(e, i)}
                              onDoubleClick={(e) => { e.stopPropagation(); setZonePoints((p) => p.filter((_, idx) => idx !== i)); }}
                              className="absolute group pointer-events-auto"
                              style={{
                                left: `${point[0]}%`,
                                top: `${point[1]}%`,
                                transform: 'translate(-50%, -50%)',
                                cursor: draggingPointIndex === i ? 'grabbing' : 'grab',
                              }}
                            >
                              <div className="relative">
                                <div className="w-6 h-6 bg-blue-600 border-2 border-white rounded-full flex items-center justify-center text-white text-xs font-bold shadow-lg group-hover:w-8 group-hover:h-8 transition-all">
                                  {i + 1}
                                </div>
                                <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-black/80 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                                  Drag to move • Double-click to delete
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {isDrawingZone && (
                      <div className="mt-4 p-4 bg-blue-900/20 border border-blue-800 rounded-lg">
                        <div className="text-sm font-medium text-blue-300 mb-1">
                          Drawing Mode Active {zonePoints.length > 0 && `— ${zonePoints.length} points`}
                        </div>
                        <ul className="text-xs text-blue-200 space-y-0.5">
                          <li>• <strong>Click</strong> to add points &nbsp;•&nbsp; <strong>Drag</strong> to move &nbsp;•&nbsp; <strong>Double-click</strong> to delete</li>
                          <li>• Minimum 3 points required to save</li>
                        </ul>
                      </div>
                    )}

                    <div className="mt-4 space-y-2">
                      <div className="text-sm font-medium text-gray-400">Configured Zones</div>
                      <div className="p-3 bg-gray-800 rounded-lg flex items-center justify-between">
                        <div>
                          <div className="text-white font-medium text-sm">Work Area 1</div>
                          <div className="text-xs text-gray-400">PPE Detection Zone</div>
                        </div>
                        <button className="p-2 text-red-400 hover:bg-red-900/30 rounded transition-colors">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="bg-gray-900 rounded-lg p-12 border border-gray-800 text-center">
                <p className="text-gray-400">Select a camera to view configuration</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {showAddModal && (
        <AddCameraModal
          onClose={() => setShowAddModal(false)}
          onSaved={handleCameraAdded}
        />
      )}
    </div>
  );
}
