import { useState, useEffect } from 'react';
import { X, Loader2, AlertCircle, Camera } from 'lucide-react';
import { api } from '../lib/api';

interface Zone {
  id: string;
  name: string;
  code: string;
  areas?: { id: string; name: string; code: string }[];
}

interface Props {
  onClose: () => void;
  onSaved: (camera: any) => void;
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

export function AddCameraModal({ onClose, onSaved }: Props) {
  const [zones, setZones] = useState<Zone[]>([]);
  const [areas, setAreas] = useState<{ id: string; name: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    name: '',
    rtspUrl: '',
    rtspUrlSub: '',
    ipAddress: '',
    zoneId: '',
    areaId: '',
    make: '',
    model: '',
    fps: 25,
    inferFps: 10,
    enabledUsecases: [] as string[],
  });

  useEffect(() => {
    api.get<any[]>('/zones/flat').then((data) => {
      setZones(data);
      if (data.length > 0) {
        setForm((f) => ({ ...f, zoneId: data[0].id }));
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!form.zoneId) { setAreas([]); return; }
    api.get<any[]>('/zones/flat').then((data) => {
      const zone = data.find((z: any) => z.id === form.zoneId);
      setAreas(zone?.areas || []);
      setForm((f) => ({ ...f, areaId: zone?.areas?.[0]?.id || '' }));
    }).catch(() => setAreas([]));
  }, [form.zoneId]);

  const toggleUsecase = (id: string) => {
    setForm((f) => ({
      ...f,
      enabledUsecases: f.enabledUsecases.includes(id)
        ? f.enabledUsecases.filter((u) => u !== id)
        : [...f.enabledUsecases, id],
    }));
  };

  const set = (field: string, value: any) =>
    setForm((f) => ({ ...f, [field]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.rtspUrl.trim() || !form.ipAddress.trim() || !form.zoneId) {
      setError('Name, RTSP URL, IP Address and Zone are required.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const camera = await api.post<any>('/cameras', {
        ...form,
        fps: Number(form.fps),
        inferFps: Number(form.inferFps),
        areaId: form.areaId || undefined,
        rtspUrlSub: form.rtspUrlSub || undefined,
        make: form.make || undefined,
        model: form.model || undefined,
      });
      onSaved(camera);
    } catch (err: any) {
      setError(err.message || 'Failed to create camera');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-blue-600 rounded-lg flex items-center justify-center">
              <Camera className="w-5 h-5 text-white" />
            </div>
            <h2 className="text-lg font-bold text-white">Add Camera</h2>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="flex items-center gap-2 p-3 bg-red-900/40 border border-red-700 rounded-lg text-red-300 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {/* Row 1: Name + IP */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Camera Name *</label>
              <input
                value={form.name}
                onChange={(e) => set('name', e.target.value)}
                placeholder="e.g. CAM-PA1-005"
                className="w-full px-3 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">IP Address *</label>
              <input
                value={form.ipAddress}
                onChange={(e) => set('ipAddress', e.target.value)}
                placeholder="192.168.1.25"
                className="w-full px-3 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
          </div>

          {/* RTSP URL */}
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1.5">RTSP URL (Main Stream) *</label>
            <input
              value={form.rtspUrl}
              onChange={(e) => set('rtspUrl', e.target.value)}
              placeholder="rtsp://192.168.1.25:554/stream1  or  0  for webcam"
              className="w-full px-3 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm placeholder-gray-500 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>

          {/* RTSP Sub */}
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1.5">RTSP URL (Sub Stream) <span className="text-gray-600">optional</span></label>
            <input
              value={form.rtspUrlSub}
              onChange={(e) => set('rtspUrlSub', e.target.value)}
              placeholder="rtsp://192.168.1.25:554/stream2"
              className="w-full px-3 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm placeholder-gray-500 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Zone + Area */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Zone *</label>
              <select
                value={form.zoneId}
                onChange={(e) => set('zoneId', e.target.value)}
                className="w-full px-3 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              >
                <option value="">Select zone…</option>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>{z.name} ({z.code})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Area <span className="text-gray-600">optional</span></label>
              <select
                value={form.areaId}
                onChange={(e) => set('areaId', e.target.value)}
                disabled={areas.length === 0}
                className="w-full px-3 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
              >
                <option value="">None</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Make + Model */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Make</label>
              <input
                value={form.make}
                onChange={(e) => set('make', e.target.value)}
                placeholder="e.g. Hikvision"
                className="w-full px-3 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Model</label>
              <input
                value={form.model}
                onChange={(e) => set('model', e.target.value)}
                placeholder="e.g. DS-2CD2T47G2-L"
                className="w-full px-3 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* FPS */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">FPS</label>
              <input
                type="number" min={1} max={60}
                value={form.fps}
                onChange={(e) => set('fps', e.target.value)}
                className="w-full px-3 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Inference FPS</label>
              <input
                type="number" min={1} max={30}
                value={form.inferFps}
                onChange={(e) => set('inferFps', e.target.value)}
                className="w-full px-3 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Enabled Usecases */}
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-2">Enabled Usecases</label>
            <div className="flex flex-wrap gap-2">
              {USECASES.map((uc) => (
                <button
                  key={uc.id}
                  type="button"
                  onClick={() => toggleUsecase(uc.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    form.enabledUsecases.includes(uc.id)
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                  }`}
                >
                  {uc.label}
                </button>
              ))}
            </div>
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-sm font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {saving ? 'Saving…' : 'Add Camera'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
