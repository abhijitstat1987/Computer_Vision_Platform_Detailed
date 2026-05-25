import { useState, useRef, useCallback, useEffect } from 'react';
import { X, Upload, Loader2, AlertTriangle, CheckCircle2, Camera, Zap, Cpu } from 'lucide-react';
import { api } from '../lib/api';
import { ModelManagerPanel } from './ModelManagerPanel';

interface Detection {
  class: string;
  confidence: number;
  bbox: [number, number, number, number]; // x1 y1 x2 y2  (0-1 normalised)
  violation: boolean;
  subType?: string;
}

interface InferResult {
  usecaseType: string;
  subType: string | null;
  severity: string | null;
  violationDetected: boolean;
  confidence: number;
  detections: Detection[];
  imageWidth: number;
  imageHeight: number;
  inferenceMs: number;
  mockMode: boolean;
  fileType: 'image' | 'video';
  violationId?: string | null;
  warning?: string;
}

interface Props {
  onClose: () => void;
  onViolationCreated?: (id: string) => void;
  defaultUsecase?: string;
}

const USECASES = [
  { id: 'ppe',       label: 'PPE Detection',      color: '#3B82F6' },
  { id: 'fire',      label: 'Fire / Smoke',        color: '#EF4444' },
  { id: 'intrusion', label: 'Intrusion',           color: '#8B5CF6' },
  { id: 'height',    label: 'Height Safety',       color: '#F59E0B' },
  { id: 'fall',      label: 'Person Fall',         color: '#EC4899' },
  { id: 'nomotion',  label: 'No Motion',           color: '#06B6D4' },
  { id: 'barricade', label: 'Barricade',           color: '#10B981' },
  { id: 'lifting',   label: 'Lifting Zone',        color: '#F97316' },
  { id: 'tamper',    label: 'Camera Tamper',       color: '#6B7280' },
];

const SEVERITY_COLOR: Record<string, string> = {
  CRITICAL: 'bg-red-600',
  HIGH:     'bg-orange-500',
  MEDIUM:   'bg-yellow-500',
  LOW:      'bg-blue-500',
};

const INFER_BASE = 'http://localhost:5001';

export function TestUploadModal({ onClose, onViolationCreated, defaultUsecase = 'ppe' }: Props) {
  const [showModels, setShowModels]   = useState(false);
  const [usecase, setUsecase]         = useState(defaultUsecase);
  const [cameraId, setCameraId]       = useState('');
  const [saveViol, setSaveViol]       = useState(true);
  const [file, setFile]               = useState<File | null>(null);
  const [preview, setPreview]         = useState<string | null>(null);
  const [dragging, setDragging]       = useState(false);
  const [running, setRunning]         = useState(false);
  const [result, setResult]           = useState<InferResult | null>(null);
  const [error, setError]             = useState('');
  const [cameras, setCameras]         = useState<{ id: string; name: string }[]>([]);
  const [activeModel, setActiveModel] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const imgRef  = useRef<HTMLImageElement>(null);

  // Load cameras + active model status
  useEffect(() => {
    api.get<any[]>('/cameras').then(data => {
      setCameras(data.map(c => ({ id: c.id, name: c.name })));
      if (data.length > 0) setCameraId(data[0].id);
    }).catch(() => {});
    fetch(`${INFER_BASE}/health`).then(r => r.json()).then(d => {
      setActiveModel(d.model || null);
    }).catch(() => {});
  }, []);

  const handleFile = useCallback((f: File) => {
    setFile(f);
    setResult(null);
    setError('');
    if (f.type.startsWith('image/')) {
      const url = URL.createObjectURL(f);
      setPreview(url);
    } else {
      setPreview(null); // video — no preview
    }
  }, []);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  };

  const runInference = async () => {
    if (!file) return;
    setRunning(true);
    setError('');
    setResult(null);

    const form = new FormData();
    form.append('file', file);
    form.append('usecaseType', usecase);
    if (cameraId && saveViol) form.append('cameraId', cameraId);
    form.append('saveViolation', saveViol && !!cameraId ? 'true' : 'false');

    try {
      // Use raw fetch so we can send FormData (api.ts adds Content-Type: application/json)
      const token = localStorage.getItem('vn_token');
      const res = await fetch('/api/test/upload-infer', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      if (res.status === 401) {
        localStorage.removeItem('vn_token');
        localStorage.removeItem('vn_user');
        window.location.href = '/';
        throw new Error('Session expired — please log in again');
      }
      if (!res.ok) {
        const e = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(e.error || `HTTP ${res.status}`);
      }
      const data: InferResult = await res.json();
      setResult(data);
      if (data.activeModel) setActiveModel(data.activeModel);
      if (data.violationId) onViolationCreated?.(data.violationId);
    } catch (err: any) {
      setError(err.message || 'Inference failed');
    } finally {
      setRunning(false);
    }
  };

  const ucColor = USECASES.find(u => u.id === usecase)?.color ?? '#3B82F6';

  return (
    <>
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: ucColor + '33', border: `1px solid ${ucColor}66` }}>
              <Zap className="w-5 h-5" style={{ color: ucColor }} />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Test Inference Lab</h2>
              <p className="text-xs text-gray-400">Upload image/video → run AI → generate alert</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {/* Active model badge */}
            <button
              onClick={() => setShowModels(true)}
              title="Click to switch model"
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-lg transition-colors"
            >
              <Cpu className="w-3.5 h-3.5 text-indigo-400" />
              <span className="text-xs text-gray-300 font-mono">{activeModel ?? 'no model'}</span>
            </button>
            <button onClick={onClose} className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">

          {/* Usecase selector */}
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-2">Use Case</label>
            <div className="flex flex-wrap gap-2">
              {USECASES.map(uc => (
                <button
                  key={uc.id}
                  onClick={() => setUsecase(uc.id)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all border"
                  style={usecase === uc.id
                    ? { background: uc.color + '33', borderColor: uc.color, color: uc.color }
                    : { background: 'transparent', borderColor: '#374151', color: '#9CA3AF' }}
                >
                  {uc.label}
                </button>
              ))}
            </div>
          </div>

          {/* Camera + save toggle */}
          <div className="flex items-end gap-4">
            <div className="flex-1">
              <label className="block text-xs font-medium text-gray-400 mb-1.5">
                <Camera className="inline w-3.5 h-3.5 mr-1" />Camera (for saving violation)
              </label>
              <select
                value={cameraId}
                onChange={e => setCameraId(e.target.value)}
                className="w-full px-3 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">— none (dry run) —</option>
                {cameras.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <label className="flex items-center gap-2 cursor-pointer pb-2.5">
              <div
                onClick={() => setSaveViol(v => !v)}
                className={`w-10 h-5 rounded-full relative transition-colors ${saveViol ? 'bg-blue-600' : 'bg-gray-700'}`}
              >
                <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${saveViol ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </div>
              <span className="text-sm text-gray-300">Save violation</span>
            </label>
          </div>

          {/* Drop zone */}
          <div
            onDragOver={e => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => fileRef.current?.click()}
            className={`relative rounded-xl border-2 border-dashed cursor-pointer transition-colors ${
              dragging ? 'border-blue-500 bg-blue-500/10' : 'border-gray-700 hover:border-gray-500'
            }`}
          >
            <input
              ref={fileRef} type="file" className="hidden"
              accept="image/*,video/mp4,video/avi,video/quicktime"
              onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
            />

            {preview ? (
              <div className="relative">
                <img ref={imgRef} src={preview} alt="preview" className="w-full rounded-xl object-contain max-h-64" />

                {/* Bounding boxes overlay */}
                {result?.detections && result.detections.length > 0 && (
                  <div className="absolute inset-0">
                    {result.detections.map((det, i) => {
                      const [x1, y1, x2, y2] = det.bbox;
                      const col = det.violation ? ucColor : '#22C55E';
                      return (
                        <div key={i} className="absolute border-2 rounded" style={{
                          left: `${x1 * 100}%`, top: `${y1 * 100}%`,
                          width: `${(x2 - x1) * 100}%`, height: `${(y2 - y1) * 100}%`,
                          borderColor: col,
                          boxShadow: `0 0 0 1px ${col}44`,
                        }}>
                          <span className="absolute -top-5 left-0 text-xs px-1 py-0.5 rounded font-mono whitespace-nowrap"
                            style={{ background: col, color: '#fff' }}>
                            {det.subType ?? det.class} {Math.round(det.confidence * 100)}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 gap-2 text-gray-500">
                <Upload className="w-10 h-10" />
                <div className="text-sm font-medium text-gray-300">
                  {file ? file.name : 'Drop image or video here'}
                </div>
                <div className="text-xs">JPG, PNG, BMP, MP4, AVI — max 50 MB</div>
              </div>
            )}
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-center gap-2 p-3 bg-red-900/30 border border-red-700 rounded-lg text-red-300 text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {/* Result panel */}
          {result && (
            <div className={`p-4 rounded-xl border ${result.violationDetected
              ? 'bg-red-950/30 border-red-700'
              : 'bg-green-950/30 border-green-700'}`}>
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2">
                  {result.violationDetected
                    ? <AlertTriangle className="w-5 h-5 text-red-400" />
                    : <CheckCircle2 className="w-5 h-5 text-green-400" />}
                  <span className={`font-semibold text-sm ${result.violationDetected ? 'text-red-300' : 'text-green-300'}`}>
                    {result.violationDetected ? 'Violation Detected' : 'No Violation Detected'}
                  </span>
                  {result.mockMode && (
                    <span className="px-2 py-0.5 bg-yellow-800 text-yellow-200 text-xs rounded font-mono">MOCK</span>
                  )}
                </div>
                {result.severity && (
                  <span className={`px-2 py-0.5 text-xs font-bold rounded text-white ${SEVERITY_COLOR[result.severity] ?? 'bg-gray-600'}`}>
                    {result.severity}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-gray-400">Sub-type: </span><span className="text-white font-mono">{result.subType ?? '—'}</span></div>
                <div><span className="text-gray-400">Confidence: </span><span className="text-white">{Math.round(result.confidence * 100)}%</span></div>
                <div><span className="text-gray-400">Detections: </span><span className="text-white">{result.detections.length}</span></div>
                <div><span className="text-gray-400">Inference: </span><span className="text-white">{result.inferenceMs} ms</span></div>
              </div>

              {result.violationId && (
                <div className="mt-3 p-2 bg-blue-900/30 border border-blue-700 rounded text-xs text-blue-300 font-mono">
                  Violation saved → ID: {result.violationId}
                </div>
              )}

              {result.warning && (
                <div className="mt-2 text-xs text-yellow-400">⚠ {result.warning}</div>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-3">
            <button onClick={onClose} className="px-4 py-2.5 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-sm font-medium transition-colors">
              Close
            </button>
            <button
              onClick={runInference}
              disabled={!file || running}
              className="flex items-center gap-2 px-5 py-2.5 text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ background: running ? '#374151' : ucColor }}
            >
              {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              {running ? 'Running inference…' : 'Run Inference'}
            </button>
          </div>
        </div>
      </div>
    </div>

    {showModels && <ModelManagerPanel onClose={() => setShowModels(false)} />}
    </>
  );
}
