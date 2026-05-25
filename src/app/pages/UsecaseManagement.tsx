import { useState, useEffect } from 'react';
import { usecaseTemplates } from '../lib/usecaseTemplates';
import { mockVAServers, mockCameras, mockZones, mockAreas, mockSites } from '../lib/mockData';
import { TestUploadModal } from '../components/TestUploadModal';
import {
  Play, Pause, Edit, Trash2, Activity, AlertCircle, CheckCircle,
  Eye, FlaskConical, X, Cpu, Save, ChevronDown, ChevronRight,
  Rocket, Shield, Camera, Database, Server, MapPin, Layers,
  Wifi, WifiOff, Thermometer, MemoryStick, HardDrive,
} from 'lucide-react';

const INFER_BASE = 'http://localhost:5001';

// ─── Data interfaces ────────────────────────────────────────────────────────
interface DbConfig { host: string; port: number; name: string; table: string }

interface DeployedUsecase {
  id: string;
  templateId: string;
  name: string;
  status: 'running' | 'paused' | 'error';
  siteName: string;
  zoneId: string;
  zoneName: string;
  areaIds: string[];
  cameraIds: string[];
  serverId: string;
  modelId?: string;
  config: {
    framerate: number;
    confidenceThreshold: number;
    cooldownSecs: number;
    enabledSubUsecases: string[];
    notifications: { email: boolean; sms: boolean; dashboard: boolean };
    database: DbConfig;
  };
  deployedAt: string;
  deployedBy: string;
  stats: { detectionsToday: number; avgConfidence: number; uptime: number };
}

interface ModelEntry { id: string; name: string; status: string }

interface EditForm {
  name: string; framerate: number; confidenceThreshold: number;
  cooldownSecs: number; enabledSubUsecases: string[];
  emailNotif: boolean; smsNotif: boolean; dashboardNotif: boolean; modelId: string;
}

// ─── Seed data for 6 of 9 templates; 3 remain "not deployed" ────────────────
const SEED_DEPLOYMENTS: DeployedUsecase[] = [
  {
    id: 'dep-1', templateId: 'ppe', name: 'PPE Detection - Process Area 1',
    status: 'running', siteName: 'BPCL Bina Refinery',
    zoneId: 'z1', zoneName: 'Process Area 1', areaIds: ['a1', 'a2'],
    cameraIds: ['cam-001', 'cam-002', 'cam-003', 'cam-004', 'cam-005'],
    serverId: 'va-1',
    config: {
      framerate: 10, confidenceThreshold: 0.75, cooldownSecs: 30,
      enabledSubUsecases: ['no_helmet', 'no_jacket', 'no_shoe'],
      notifications: { email: true, sms: false, dashboard: true },
      database: { host: '192.168.10.20', port: 3306, name: 'visionnxt', table: 'violations_ppe' },
    },
    deployedAt: '2024-05-10T08:30:00Z', deployedBy: 'Admin User',
    stats: { detectionsToday: 45, avgConfidence: 0.82, uptime: 99.7 },
  },
  {
    id: 'dep-2', templateId: 'fire', name: 'Fire & Smoke - All Zones',
    status: 'running', siteName: 'BPCL Bina Refinery',
    zoneId: 'z1', zoneName: 'Process Area 1 & Tank Farm', areaIds: ['a1', 'a2', 'a4'],
    cameraIds: ['cam-006', 'cam-007', 'cam-010', 'cam-011', 'cam-012'],
    serverId: 'va-2',
    config: {
      framerate: 15, confidenceThreshold: 0.8, cooldownSecs: 10,
      enabledSubUsecases: ['fire_visible', 'smoke_detected'],
      notifications: { email: true, sms: true, dashboard: true },
      database: { host: '192.168.10.20', port: 3306, name: 'visionnxt', table: 'violations_fire' },
    },
    deployedAt: '2024-05-08T10:00:00Z', deployedBy: 'HSE Manager',
    stats: { detectionsToday: 2, avgConfidence: 0.91, uptime: 100 },
  },
  {
    id: 'dep-3', templateId: 'height', name: 'Working at Height - Reactor Blocks',
    status: 'paused', siteName: 'BPCL Bina Refinery',
    zoneId: 'z1', zoneName: 'Process Area 1', areaIds: ['a1', 'a2'],
    cameraIds: ['cam-001', 'cam-004'],
    serverId: 'va-1',
    config: {
      framerate: 10, confidenceThreshold: 0.75, cooldownSecs: 30,
      enabledSubUsecases: ['scaffold_unsafe_1', 'harness_1', 'ladder_unsafe_1'],
      notifications: { email: true, sms: false, dashboard: true },
      database: { host: '192.168.10.20', port: 3306, name: 'visionnxt', table: 'violations_height' },
    },
    deployedAt: '2024-05-12T14:20:00Z', deployedBy: 'Admin User',
    stats: { detectionsToday: 0, avgConfidence: 0, uptime: 0 },
  },
  {
    id: 'dep-4', templateId: 'intrusion', name: 'Intrusion - Tank Farm',
    status: 'running', siteName: 'BPCL Bina Refinery',
    zoneId: 'z3', zoneName: 'Storage Tank Farm', areaIds: ['a4'],
    cameraIds: ['cam-013', 'cam-014'],
    serverId: 'va-2',
    config: {
      framerate: 10, confidenceThreshold: 0.85, cooldownSecs: 20,
      enabledSubUsecases: ['confined_space', 'excavation_crossing'],
      notifications: { email: true, sms: true, dashboard: true },
      database: { host: '192.168.10.20', port: 3306, name: 'visionnxt', table: 'violations_intrusion' },
    },
    deployedAt: '2024-05-14T09:00:00Z', deployedBy: 'Security Officer',
    stats: { detectionsToday: 3, avgConfidence: 0.88, uptime: 98.5 },
  },
  {
    id: 'dep-5', templateId: 'tamper', name: 'Camera Tamper - Entry Gates',
    status: 'paused', siteName: 'BPCL Bina Refinery',
    zoneId: 'z2', zoneName: 'Process Area 2', areaIds: ['a3'],
    cameraIds: ['cam-008', 'cam-009'],
    serverId: 'va-1',
    config: {
      framerate: 5, confidenceThreshold: 0.85, cooldownSecs: 60,
      enabledSubUsecases: ['blackout', 'blocked_lens', 'frozen_frame'],
      notifications: { email: true, sms: false, dashboard: true },
      database: { host: '192.168.10.20', port: 3306, name: 'visionnxt', table: 'violations_tamper' },
    },
    deployedAt: '2024-05-15T11:00:00Z', deployedBy: 'Admin User',
    stats: { detectionsToday: 0, avgConfidence: 0, uptime: 0 },
  },
  {
    id: 'dep-6', templateId: 'lifting', name: 'Lifting Safety - Crane Bay',
    status: 'running', siteName: 'BPCL Bina Refinery',
    zoneId: 'z2', zoneName: 'Process Area 2', areaIds: ['a3'],
    cameraIds: ['cam-015', 'cam-016'],
    serverId: 'va-2',
    config: {
      framerate: 10, confidenceThreshold: 0.75, cooldownSecs: 30,
      enabledSubUsecases: ['lift_zone_intrusion', 'lift_barricade_absent'],
      notifications: { email: true, sms: true, dashboard: true },
      database: { host: '192.168.10.20', port: 3306, name: 'visionnxt', table: 'violations_lifting' },
    },
    deployedAt: '2024-05-16T07:30:00Z', deployedBy: 'HSE Manager',
    stats: { detectionsToday: 7, avgConfidence: 0.79, uptime: 100 },
  },
];

// ─── Style helpers ───────────────────────────────────────────────────────────
const STATUS_STYLE: Record<string, string> = {
  running: 'bg-green-900/40 text-green-400 border border-green-700',
  paused:  'bg-yellow-900/40 text-yellow-400 border border-yellow-700',
  error:   'bg-red-900/40 text-red-400 border border-red-700',
};
const CAM_STATUS_COLOR: Record<string, string> = {
  ONLINE: 'text-green-400', OFFLINE: 'text-red-400', DEGRADED: 'text-yellow-400',
};

// ─── Main component ──────────────────────────────────────────────────────────
export function UsecaseManagement() {
  const [deployments, setDeployments] = useState<DeployedUsecase[]>(SEED_DEPLOYMENTS);
  const [filter, setFilter]           = useState<'all' | 'running' | 'paused' | 'not-deployed'>('all');
  const [testUsecase, setTestUsecase] = useState<string | null>(null);
  const [editDep, setEditDep]         = useState<DeployedUsecase | null>(null);
  const [editForm, setEditForm]       = useState<EditForm | null>(null);
  const [availableModels, setAvailableModels] = useState<ModelEntry[]>([]);
  const [expandedSubs, setExpandedSubs]       = useState<Set<string>>(new Set());
  const [drillTemplate, setDrillTemplate]     = useState<string | null>(null); // double-click drill-down
  const [expandedDep, setExpandedDep]         = useState<string | null>(null); // expanded row in drill modal

  useEffect(() => {
    fetch(`${INFER_BASE}/models`).then(r => r.json())
      .then((d: ModelEntry[]) => setAvailableModels(d)).catch(() => {});
  }, []);

  const deployedIds = new Set(deployments.map(d => d.templateId));

  const visibleTemplates = usecaseTemplates.filter(t => {
    if (filter === 'not-deployed') return !deployedIds.has(t.id);
    if (filter === 'running')  return deployments.some(d => d.templateId === t.id && d.status === 'running');
    if (filter === 'paused')   return deployments.some(d => d.templateId === t.id && d.status === 'paused');
    return true;
  });

  const handleToggle = (depId: string) =>
    setDeployments(ds => ds.map(d =>
      d.id === depId ? { ...d, status: d.status === 'running' ? 'paused' : 'running' } : d
    ));

  const openEdit = (dep: DeployedUsecase) => {
    setEditDep(dep);
    setEditForm({
      name: dep.name, framerate: dep.config.framerate,
      confidenceThreshold: dep.config.confidenceThreshold,
      cooldownSecs: dep.config.cooldownSecs,
      enabledSubUsecases: [...dep.config.enabledSubUsecases],
      emailNotif: dep.config.notifications.email,
      smsNotif: dep.config.notifications.sms,
      dashboardNotif: dep.config.notifications.dashboard,
      modelId: dep.modelId ?? '',
    });
  };

  const saveEdit = () => {
    if (!editDep || !editForm) return;
    setDeployments(ds => ds.map(d =>
      d.id === editDep.id ? {
        ...d, name: editForm.name, modelId: editForm.modelId || undefined,
        config: {
          ...d.config, framerate: editForm.framerate,
          confidenceThreshold: editForm.confidenceThreshold,
          cooldownSecs: editForm.cooldownSecs,
          enabledSubUsecases: editForm.enabledSubUsecases,
          notifications: { email: editForm.emailNotif, sms: editForm.smsNotif, dashboard: editForm.dashboardNotif },
        },
      } : d
    ));
    setEditDep(null); setEditForm(null);
  };

  const toggleSub = (subId: string) => {
    if (!editForm) return;
    setEditForm(f => f ? ({
      ...f,
      enabledSubUsecases: f.enabledSubUsecases.includes(subId)
        ? f.enabledSubUsecases.filter(s => s !== subId)
        : [...f.enabledSubUsecases, subId],
    }) : f);
  };

  const totalRunning  = deployments.filter(d => d.status === 'running').length;
  const totalPaused   = deployments.filter(d => d.status === 'paused').length;
  const notDeployed   = usecaseTemplates.length - deployedIds.size;
  const totalCams     = [...new Set(deployments.flatMap(d => d.cameraIds))].length;

  // ─── Drill-down template ─────────────────────────────────────────────────
  const drillTmpl     = usecaseTemplates.find(t => t.id === drillTemplate);
  const drillDeps     = deployments.filter(d => d.templateId === drillTemplate);

  return (
    <>
      <div className="flex-1 overflow-y-auto">
        <div className="p-6">

          {/* Page header */}
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-white mb-1">Usecase Management</h1>
              <p className="text-gray-400 text-sm">
                {usecaseTemplates.length} templates · {usecaseTemplates.reduce((n, t) => n + t.subUsecases.length, 0)} scenarios ·
                <span className="text-gray-500 ml-1">Double-click any card to see deployment map</span>
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setTestUsecase('ppe')}
                className="flex items-center gap-2 px-4 py-2 bg-purple-700 hover:bg-purple-600 text-white rounded-lg text-sm font-medium">
                <FlaskConical className="w-4 h-4" />Test Inference
              </button>
              <button onClick={() => window.location.href = '/usecase-studio'}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium text-sm">
                <Rocket className="w-4 h-4" />Deploy New
              </button>
            </div>
          </div>

          {/* Summary strip */}
          <div className="mb-6 grid grid-cols-4 gap-4">
            <div className="bg-gradient-to-br from-green-700 to-green-800 rounded-xl p-4 flex items-center gap-3">
              <CheckCircle className="w-8 h-8 text-green-200 shrink-0" />
              <div><div className="text-2xl font-bold text-white">{totalRunning}</div><div className="text-green-200 text-xs">Running</div></div>
            </div>
            <div className="bg-gradient-to-br from-yellow-700 to-yellow-800 rounded-xl p-4 flex items-center gap-3">
              <Pause className="w-8 h-8 text-yellow-200 shrink-0" />
              <div><div className="text-2xl font-bold text-white">{totalPaused}</div><div className="text-yellow-200 text-xs">Paused</div></div>
            </div>
            <div className="bg-gradient-to-br from-gray-700 to-gray-800 rounded-xl p-4 flex items-center gap-3">
              <AlertCircle className="w-8 h-8 text-gray-300 shrink-0" />
              <div><div className="text-2xl font-bold text-white">{notDeployed}</div><div className="text-gray-300 text-xs">Not Deployed</div></div>
            </div>
            <div className="bg-gradient-to-br from-blue-700 to-blue-800 rounded-xl p-4 flex items-center gap-3">
              <Camera className="w-8 h-8 text-blue-200 shrink-0" />
              <div><div className="text-2xl font-bold text-white">{totalCams}</div><div className="text-blue-200 text-xs">Active Cameras</div></div>
            </div>
          </div>

          {/* Filter tabs */}
          <div className="mb-5 flex gap-2 flex-wrap">
            {([
              { key: 'all',          label: `All (${usecaseTemplates.length})` },
              { key: 'running',      label: `Running (${totalRunning})` },
              { key: 'paused',       label: `Paused (${totalPaused})` },
              { key: 'not-deployed', label: `Not Deployed (${notDeployed})` },
            ] as const).map(({ key, label }) => (
              <button key={key} onClick={() => setFilter(key)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  filter === key ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                }`}>{label}</button>
            ))}
          </div>

          {/* Template cards — all 9 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
            {visibleTemplates.map(template => {
              const dep = deployments.find(d => d.templateId === template.id);
              const isDeployed = !!dep;
              const expanded = expandedSubs.has(template.id);
              const server = dep ? mockVAServers.find(s => s.id === dep.serverId) : null;

              return (
                <div key={template.id}
                  onDoubleClick={() => setDrillTemplate(template.id)}
                  className="bg-gray-900 rounded-xl border border-gray-800 hover:border-gray-600 transition-all flex flex-col cursor-pointer select-none"
                  title="Double-click to see deployment map"
                >
                  {/* Card header */}
                  <div className="p-4 border-b border-gray-800">
                    <div className="flex items-start gap-3">
                      <div className="w-11 h-11 rounded-lg shrink-0 flex items-center justify-center"
                        style={{ background: template.color + '22', border: `1.5px solid ${template.color}55` }}>
                        <div className="w-5 h-5 rounded-sm" style={{ background: template.color }} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-bold text-white text-sm leading-tight">{template.name}</h3>
                          {isDeployed ? (
                            <span className={`px-2 py-0.5 rounded text-xs font-medium ${STATUS_STYLE[dep.status]}`}>{dep.status}</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-xs font-medium bg-gray-700 text-gray-400 border border-gray-600">not deployed</span>
                          )}
                        </div>
                        <div className="text-xs text-gray-400 mt-0.5">{template.category}</div>
                        <div className="text-xs text-gray-500 mt-0.5 leading-relaxed">{template.description}</div>
                      </div>
                    </div>
                  </div>

                  {/* Sub-usecase list */}
                  <div className="px-4 py-3 border-b border-gray-800">
                    <button onClick={e => { e.stopPropagation(); setExpandedSubs(prev => { const n = new Set(prev); n.has(template.id) ? n.delete(template.id) : n.add(template.id); return n; }); }}
                      className="flex items-center gap-1.5 text-xs font-medium text-gray-400 hover:text-white transition-colors w-full text-left">
                      {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      <Shield className="w-3.5 h-3.5" />
                      {template.subUsecases.length} Scenario{template.subUsecases.length !== 1 ? 's' : ''}
                      <span className="ml-auto text-gray-600">
                        {dep ? `${dep.config.enabledSubUsecases.length} enabled` : 'all available'}
                      </span>
                    </button>
                    {expanded && (
                      <div className="mt-2 space-y-1">
                        {template.subUsecases.map(sub => {
                          const enabled = dep ? dep.config.enabledSubUsecases.includes(sub.id) : false;
                          return (
                            <div key={sub.id} className={`flex items-start gap-2 px-2.5 py-2 rounded-lg text-xs ${
                              isDeployed
                                ? enabled ? 'bg-blue-900/20 border border-blue-800/40' : 'bg-gray-800/60 border border-gray-800'
                                : 'bg-gray-800/40 border border-gray-800'
                            }`}>
                              <div className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${isDeployed ? (enabled ? 'bg-blue-400' : 'bg-gray-600') : 'bg-gray-500'}`} />
                              <div>
                                <div className={`font-medium ${enabled ? 'text-white' : 'text-gray-400'}`}>{sub.name}</div>
                                <div className="text-gray-500 mt-0.5">{sub.description}</div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Stats (deployed only) */}
                  {isDeployed && (
                    <div className="px-4 py-3 border-b border-gray-800 grid grid-cols-3 gap-2 text-center">
                      <div className="bg-gray-800 rounded-lg py-2">
                        <div className="text-lg font-bold text-blue-400">{dep.cameraIds.length}</div>
                        <div className="text-xs text-gray-400">Cameras</div>
                      </div>
                      <div className="bg-gray-800 rounded-lg py-2">
                        <div className="text-lg font-bold text-green-400">{dep.stats.detectionsToday}</div>
                        <div className="text-xs text-gray-400">Today</div>
                      </div>
                      <div className="bg-gray-800 rounded-lg py-2">
                        <div className="text-lg font-bold text-purple-400">{dep.stats.uptime}%</div>
                        <div className="text-xs text-gray-400">Uptime</div>
                      </div>
                    </div>
                  )}

                  {/* Quick info strip */}
                  <div className="px-4 py-2.5 border-b border-gray-800 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-400">
                    <span>FPS: <span className="text-gray-200">{isDeployed ? dep.config.framerate : template.modelConfig.fpsCap}</span></span>
                    <span>Conf: <span className="text-gray-200">{isDeployed ? Math.round(dep.config.confidenceThreshold * 100) : Math.round(template.defaultConfig.confidenceThreshold * 100)}%</span></span>
                    {isDeployed && <span>Zone: <span className="text-gray-200">{dep.zoneName}</span></span>}
                    {isDeployed && server && <span>Server: <span className="text-gray-200">{server.name}</span></span>}
                  </div>

                  {/* Actions */}
                  <div className="p-3 flex gap-2 mt-auto">
                    {isDeployed ? (
                      <>
                        <button onClick={e => { e.stopPropagation(); handleToggle(dep.id); }}
                          className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                            dep.status === 'running' ? 'bg-yellow-700 hover:bg-yellow-600 text-white' : 'bg-green-700 hover:bg-green-600 text-white'
                          }`}>
                          {dep.status === 'running' ? <><Pause className="w-3.5 h-3.5" />Pause</> : <><Play className="w-3.5 h-3.5" />Resume</>}
                        </button>
                        <button onClick={e => { e.stopPropagation(); openEdit(dep); }}
                          className="p-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg" title="Edit">
                          <Edit className="w-4 h-4" />
                        </button>
                        <button onClick={e => { e.stopPropagation(); setTestUsecase(template.id); }}
                          className="p-2 bg-purple-800 hover:bg-purple-700 text-white rounded-lg" title="Test">
                          <FlaskConical className="w-4 h-4" />
                        </button>
                        <button onClick={e => { e.stopPropagation(); setDrillTemplate(template.id); }}
                          className="p-2 bg-blue-700 hover:bg-blue-600 text-white rounded-lg" title="Deployment map">
                          <Layers className="w-4 h-4" />
                        </button>
                        <button onClick={e => { e.stopPropagation(); setDeployments(ds => ds.filter(d => d.id !== dep.id)); }}
                          className="p-2 bg-red-900/40 hover:bg-red-900/60 text-red-400 rounded-lg" title="Remove">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button onClick={e => { e.stopPropagation(); window.location.href = '/usecase-studio'; }}
                          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium">
                          <Rocket className="w-3.5 h-3.5" />Deploy
                        </button>
                        <button onClick={e => { e.stopPropagation(); setTestUsecase(template.id); }}
                          className="p-2 bg-purple-800 hover:bg-purple-700 text-white rounded-lg" title="Test">
                          <FlaskConical className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Test Modal ─────────────────────────────────────────────────────── */}
      {testUsecase && (
        <TestUploadModal defaultUsecase={testUsecase}
          onClose={() => setTestUsecase(null)} onViolationCreated={() => setTestUsecase(null)} />
      )}

      {/* ── Drill-Down Modal (double-click) ─────────────────────────────────
          Shows: Site → Zone → Deployment row → expand → Cameras / Server / DB / Scenarios
      ─────────────────────────────────────────────────────────────────────── */}
      {drillTemplate && drillTmpl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl">

            {/* Modal header */}
            <div className="flex items-start justify-between p-5 border-b border-gray-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                  style={{ background: drillTmpl.color + '22', border: `1.5px solid ${drillTmpl.color}55` }}>
                  <div className="w-5 h-5 rounded-sm" style={{ background: drillTmpl.color }} />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">{drillTmpl.name} — Deployment Map</h2>
                  <p className="text-xs text-gray-400">
                    {drillDeps.length} deployment{drillDeps.length !== 1 ? 's' : ''} · {[...new Set(drillDeps.flatMap(d => d.cameraIds))].length} cameras · {drillTmpl.subUsecases.length} scenarios
                  </p>
                </div>
              </div>
              <button onClick={() => { setDrillTemplate(null); setExpandedDep(null); }}
                className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {drillDeps.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-gray-500">
                  <AlertCircle className="w-12 h-12 mb-3 text-gray-600" />
                  <p className="text-base font-medium text-gray-400">Not deployed anywhere yet</p>
                  <button onClick={() => window.location.href = '/usecase-studio'}
                    className="mt-4 flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm">
                    <Rocket className="w-4 h-4" />Deploy Now
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {/* Site label */}
                  <div className="flex items-center gap-2 mb-3">
                    <MapPin className="w-4 h-4 text-gray-400" />
                    <span className="text-sm font-semibold text-gray-300">{drillDeps[0]?.siteName}</span>
                    <span className="text-xs text-gray-500 ml-1">BPCL Bina Refinery — Madhya Pradesh</span>
                  </div>

                  {drillDeps.map(dep => {
                    const isExpanded = expandedDep === dep.id;
                    const server = mockVAServers.find(s => s.id === dep.serverId);
                    const cameras = mockCameras.filter(c => dep.cameraIds.includes(c.id));
                    const zone = mockZones.find(z => z.id === dep.zoneId);
                    const areas = mockAreas.filter(a => dep.areaIds.includes(a.id));
                    const template = usecaseTemplates.find(t => t.id === dep.templateId);

                    return (
                      <div key={dep.id} className="border border-gray-700 rounded-xl overflow-hidden">

                        {/* Row header — click to expand */}
                        <button
                          onClick={() => setExpandedDep(isExpanded ? null : dep.id)}
                          className="w-full flex items-center gap-3 p-4 hover:bg-gray-800/50 transition-colors text-left"
                        >
                          {/* Tree connector */}
                          <div className="flex items-center gap-2 shrink-0 text-gray-600">
                            <div className="w-4 h-px bg-gray-700" />
                            {isExpanded ? <ChevronDown className="w-4 h-4 text-gray-400" /> : <ChevronRight className="w-4 h-4" />}
                          </div>

                          {/* Zone / Area labels */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-white text-sm">{dep.name}</span>
                              <span className={`px-2 py-0.5 rounded text-xs font-medium ${STATUS_STYLE[dep.status]}`}>{dep.status}</span>
                            </div>
                            <div className="flex items-center gap-3 mt-0.5 text-xs text-gray-400 flex-wrap">
                              <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{zone?.name ?? dep.zoneName}</span>
                              {areas.length > 0 && (
                                <span className="flex items-center gap-1">
                                  <Layers className="w-3 h-3" />{areas.map(a => a.name).join(', ')}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Quick badges */}
                          <div className="flex items-center gap-2 shrink-0 text-xs">
                            <span className="flex items-center gap-1 px-2 py-1 bg-gray-800 rounded-lg text-gray-300">
                              <Camera className="w-3 h-3 text-blue-400" />{dep.cameraIds.length}
                            </span>
                            <span className="flex items-center gap-1 px-2 py-1 bg-gray-800 rounded-lg text-gray-300">
                              <Server className="w-3 h-3 text-indigo-400" />{server?.name ?? dep.serverId}
                            </span>
                            <span className="flex items-center gap-1 px-2 py-1 bg-gray-800 rounded-lg text-gray-300">
                              <Shield className="w-3 h-3 text-green-400" />{dep.config.enabledSubUsecases.length} scenarios
                            </span>
                          </div>
                        </button>

                        {/* Expanded detail */}
                        {isExpanded && (
                          <div className="px-5 pb-5 pt-1 border-t border-gray-800 space-y-4">

                            {/* ── Cameras ─────────────────────────────── */}
                            <div>
                              <div className="flex items-center gap-2 mb-2">
                                <Camera className="w-4 h-4 text-blue-400" />
                                <span className="text-sm font-semibold text-white">Cameras ({cameras.length})</span>
                              </div>
                              <div className="overflow-x-auto">
                                <table className="w-full text-xs">
                                  <thead>
                                    <tr className="text-gray-500 border-b border-gray-800">
                                      <th className="text-left py-1.5 pr-3 font-medium">ID</th>
                                      <th className="text-left py-1.5 pr-3 font-medium">Name</th>
                                      <th className="text-left py-1.5 pr-3 font-medium">IP Address</th>
                                      <th className="text-left py-1.5 pr-3 font-medium">Make / Model</th>
                                      <th className="text-left py-1.5 pr-3 font-medium">Area</th>
                                      <th className="text-left py-1.5 font-medium">Status</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {cameras.map(cam => {
                                      const area = mockAreas.find(a => a.id === cam.areaId);
                                      return (
                                        <tr key={cam.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                                          <td className="py-2 pr-3 font-mono text-gray-300">{cam.id}</td>
                                          <td className="py-2 pr-3 text-white font-medium">{cam.name}</td>
                                          <td className="py-2 pr-3 font-mono text-gray-300">{cam.ipAddress}</td>
                                          <td className="py-2 pr-3 text-gray-300">{cam.make} {cam.model}</td>
                                          <td className="py-2 pr-3 text-gray-400">{area?.name ?? '—'}</td>
                                          <td className="py-2">
                                            <span className={`flex items-center gap-1 font-medium ${CAM_STATUS_COLOR[cam.status] ?? 'text-gray-400'}`}>
                                              {cam.status === 'ONLINE'
                                                ? <Wifi className="w-3 h-3" />
                                                : cam.status === 'OFFLINE'
                                                ? <WifiOff className="w-3 h-3" />
                                                : <Activity className="w-3 h-3" />}
                                              {cam.status}
                                            </span>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </div>

                            {/* ── Server ──────────────────────────────── */}
                            {server && (
                              <div>
                                <div className="flex items-center gap-2 mb-2">
                                  <Server className="w-4 h-4 text-indigo-400" />
                                  <span className="text-sm font-semibold text-white">Inference Server</span>
                                </div>
                                <div className="bg-gray-800 rounded-xl p-4 grid grid-cols-2 gap-4">
                                  <div className="space-y-2 text-xs">
                                    <div className="flex justify-between">
                                      <span className="text-gray-400">Name</span>
                                      <span className="text-white font-semibold font-mono">{server.name}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-gray-400">IP Address</span>
                                      <span className="text-white font-mono">{server.ipAddress}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-gray-400">GPU</span>
                                      <span className="text-white">{server.gpuModel} × {server.gpuCount}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-gray-400">VRAM</span>
                                      <span className="text-white">{server.totalVramGB} GB</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-gray-400">Status</span>
                                      <span className={server.status === 'online' ? 'text-green-400 font-semibold' : 'text-red-400 font-semibold'}>
                                        {server.status.toUpperCase()}
                                      </span>
                                    </div>
                                  </div>
                                  <div className="space-y-2">
                                    {[
                                      { label: 'CPU', value: server.metrics.cpuPct, color: 'bg-blue-500' },
                                      { label: 'RAM', value: server.metrics.ramPct, color: 'bg-purple-500' },
                                      { label: 'GPU', value: server.metrics.gpuPct, color: 'bg-green-500' },
                                      { label: 'VRAM', value: server.metrics.gpuVramPct, color: 'bg-orange-500' },
                                    ].map(({ label, value, color }) => (
                                      <div key={label}>
                                        <div className="flex justify-between text-xs mb-0.5">
                                          <span className="text-gray-400">{label}</span>
                                          <span className="text-white">{Math.round(value)}%</span>
                                        </div>
                                        <div className="h-1.5 bg-gray-700 rounded-full overflow-hidden">
                                          <div className={`h-full ${color} rounded-full`} style={{ width: `${value}%` }} />
                                        </div>
                                      </div>
                                    ))}
                                    <div className="flex justify-between text-xs mt-1">
                                      <span className="flex items-center gap-1 text-gray-400"><Thermometer className="w-3 h-3" />Temp</span>
                                      <span className="text-orange-300">{Math.round(server.metrics.tempCelsius)}°C</span>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* ── Database ────────────────────────────── */}
                            <div>
                              <div className="flex items-center gap-2 mb-2">
                                <Database className="w-4 h-4 text-teal-400" />
                                <span className="text-sm font-semibold text-white">Database Connection</span>
                              </div>
                              <div className="bg-gray-800 rounded-xl p-4 grid grid-cols-2 gap-x-8 gap-y-2 text-xs">
                                {[
                                  { label: 'Host', value: dep.config.database.host },
                                  { label: 'Port', value: String(dep.config.database.port) },
                                  { label: 'Database', value: dep.config.database.name },
                                  { label: 'Table', value: dep.config.database.table },
                                ].map(({ label, value }) => (
                                  <div key={label} className="flex justify-between items-center">
                                    <span className="text-gray-400">{label}</span>
                                    <span className="text-white font-mono bg-gray-700 px-2 py-0.5 rounded">{value}</span>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* ── Scenarios ───────────────────────────── */}
                            <div>
                              <div className="flex items-center gap-2 mb-2">
                                <Shield className="w-4 h-4 text-green-400" />
                                <span className="text-sm font-semibold text-white">
                                  Scenarios ({dep.config.enabledSubUsecases.length} enabled / {template?.subUsecases.length ?? 0} total)
                                </span>
                              </div>
                              <div className="space-y-1.5">
                                {template?.subUsecases.map(sub => {
                                  const on = dep.config.enabledSubUsecases.includes(sub.id);
                                  return (
                                    <div key={sub.id} className={`flex items-center gap-3 px-3 py-2 rounded-lg text-xs ${
                                      on ? 'bg-blue-900/20 border border-blue-800/40' : 'bg-gray-800/50'
                                    }`}>
                                      <div className={`w-2 h-2 rounded-full shrink-0 ${on ? 'bg-blue-400' : 'bg-gray-600'}`} />
                                      <span className={`flex-1 font-medium ${on ? 'text-white' : 'text-gray-500'}`}>{sub.name}</span>
                                      <span className="text-gray-500">{sub.description}</span>
                                      <span className={`px-1.5 py-0.5 rounded text-xs ${on ? 'bg-blue-900/50 text-blue-300' : 'bg-gray-700 text-gray-500'}`}>
                                        {on ? 'ON' : 'OFF'}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Modal footer */}
            <div className="p-4 border-t border-gray-800 flex gap-3">
              <button
                onClick={() => { const dep = drillDeps[0]; if (dep) openEdit(dep); setDrillTemplate(null); setExpandedDep(null); }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium"
                disabled={drillDeps.length === 0}
              >Edit Configuration</button>
              <button onClick={() => { setDrillTemplate(null); setExpandedDep(null); }}
                className="flex-1 px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-sm">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Edit Modal ──────────────────────────────────────────────────────── */}
      {editDep && editForm && (() => {
        const template = usecaseTemplates.find(t => t.id === editDep.templateId);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl">
              <div className="flex items-center justify-between p-5 border-b border-gray-800">
                <div>
                  <h2 className="text-base font-bold text-white">Edit Deployment</h2>
                  <p className="text-xs text-gray-400">{template?.name} · {editDep.siteName}</p>
                </div>
                <button onClick={() => { setEditDep(null); setEditForm(null); }}
                  className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-5 space-y-5">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">Deployment Name</label>
                  <input type="text" value={editForm.name}
                    onChange={e => setEditForm(f => f ? { ...f, name: e.target.value } : f)}
                    className="w-full px-3 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">
                    <Cpu className="inline w-3.5 h-3.5 mr-1 text-indigo-400" />AI Model for this Usecase
                  </label>
                  <select value={editForm.modelId}
                    onChange={e => setEditForm(f => f ? { ...f, modelId: e.target.value } : f)}
                    className="w-full px-3 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                    <option value="">— Use globally active model —</option>
                    {availableModels.map(m => (
                      <option key={m.id} value={m.id}>{m.name}{m.status === 'active' ? ' (active)' : ''}</option>
                    ))}
                  </select>
                  <p className="text-xs text-gray-500 mt-1">Overrides the global active model for this usecase's inference runs.</p>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-400 mb-1.5">Frame Rate (FPS)</label>
                    <input type="number" min={1} max={30} value={editForm.framerate}
                      onChange={e => setEditForm(f => f ? { ...f, framerate: Number(e.target.value) } : f)}
                      className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-400 mb-1.5">Confidence — {Math.round(editForm.confidenceThreshold * 100)}%</label>
                    <input type="range" min={0.1} max={1} step={0.05} value={editForm.confidenceThreshold}
                      onChange={e => setEditForm(f => f ? { ...f, confidenceThreshold: Number(e.target.value) } : f)}
                      className="w-full mt-2" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-400 mb-1.5">Cooldown (sec)</label>
                    <input type="number" min={5} max={300} value={editForm.cooldownSecs}
                      onChange={e => setEditForm(f => f ? { ...f, cooldownSecs: Number(e.target.value) } : f)}
                      className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                </div>
                {template && template.subUsecases.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-gray-400 mb-2">
                      Enabled Scenarios ({editForm.enabledSubUsecases.length} / {template.subUsecases.length})
                    </label>
                    <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                      {template.subUsecases.map(sub => {
                        const on = editForm.enabledSubUsecases.includes(sub.id);
                        return (
                          <label key={sub.id} className={`flex items-start gap-2.5 cursor-pointer p-2.5 rounded-lg border transition-colors ${
                            on ? 'bg-blue-900/20 border-blue-800/50' : 'bg-gray-800 border-gray-700 hover:border-gray-600'
                          }`}>
                            <input type="checkbox" checked={on} onChange={() => toggleSub(sub.id)} className="mt-0.5 accent-blue-500" />
                            <div>
                              <div className="text-sm text-white font-medium">{sub.name}</div>
                              <div className="text-xs text-gray-400">{sub.description}</div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-2">Notifications</label>
                  <div className="flex gap-5">
                    {([
                      { key: 'emailNotif' as const, label: 'Email' },
                      { key: 'smsNotif' as const, label: 'SMS' },
                      { key: 'dashboardNotif' as const, label: 'Dashboard' },
                    ]).map(({ key, label }) => (
                      <label key={key} className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={editForm[key]}
                          onChange={e => setEditForm(f => f ? { ...f, [key]: e.target.checked } : f)}
                          className="accent-blue-500" />
                        <span className="text-sm text-gray-300">{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="flex justify-end gap-3 pt-2">
                  <button onClick={() => { setEditDep(null); setEditForm(null); }}
                    className="px-4 py-2.5 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-sm font-medium">Cancel</button>
                  <button onClick={saveEdit}
                    className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium">
                    <Save className="w-4 h-4" />Save Changes
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}
