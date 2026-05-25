import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Camera, Wifi, WifiOff, ChevronRight, ChevronDown, X,
  Server, AlertTriangle, Activity, Shield, Zap, Thermometer,
  Network, Database, Layers, Signal, HardDrive, Radio,
  Play, Maximize2, Info, BarChart3, MapPin,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────
type CamStatus = 'online' | 'offline' | 'degraded' | 'critical';
interface ViolCount { type: string; count: number; color: string }
interface CamInfo {
  id: string; name: string; status: CamStatus; ip: string; rtsp: string;
  make: string; model: string; fps: number; inferFps: number; uptime: string;
  usecases: string[]; switchId: string; vpuId: string;
  areaId: string; zoneId: string; areaName: string; zoneName: string;
  latency: number; bandwidth: number; packetLoss: number; heartbeat: string;
  violations: ViolCount[]; feedImg: string;
}
interface AreaDef {
  id: string; name: string; zoneId: string; zoneName: string; cams: string[];
  switchId: string; vpuId: string;
}
interface ZoneDef { id: string; name: string; code: string; areaIds: string[] }
interface SwitchDef { id: string; name: string; ip: string; status: 'online'|'offline'|'degraded'; uptime: string; ports: number; used: number; vlan: string; latency: number }
interface VpuDef { id: string; name: string; ip: string; gpuModel: string; gpuLoad: number; cpuLoad: number; temp: number; cameras: number; models: string[]; status: string; uptime: string }

// ─── Static data ──────────────────────────────────────────────────────────────
const ZONES: ZoneDef[] = [
  { id: 'z1', name: 'Process Area 1',    code: 'PA-01', areaIds: ['a1','a2'] },
  { id: 'z2', name: 'Process Area 2',    code: 'PA-02', areaIds: ['a3','a4'] },
  { id: 'z3', name: 'Storage Tank Farm', code: 'STF-01', areaIds: ['a5','a6'] },
  { id: 'z4', name: 'Crane Bay',         code: 'CB-01',  areaIds: ['a7'] },
  { id: 'z5', name: 'Entry Gates',       code: 'EG-01',  areaIds: ['a8'] },
];
const AREAS: AreaDef[] = [
  { id:'a1', name:'Reactor Block A',    zoneId:'z1', zoneName:'Process Area 1',    cams:['cam-001','cam-002','cam-003'], switchId:'sw1', vpuId:'vpu1' },
  { id:'a2', name:'Reactor Block B',    zoneId:'z1', zoneName:'Process Area 1',    cams:['cam-004','cam-005','cam-006'], switchId:'sw1', vpuId:'vpu1' },
  { id:'a3', name:'Distillation Unit',  zoneId:'z2', zoneName:'Process Area 2',    cams:['cam-007','cam-008','cam-009'], switchId:'sw2', vpuId:'vpu2' },
  { id:'a4', name:'Pump Station Alpha', zoneId:'z2', zoneName:'Process Area 2',    cams:['cam-010','cam-011','cam-012'], switchId:'sw2', vpuId:'vpu2' },
  { id:'a5', name:'Tank Farm North',    zoneId:'z3', zoneName:'Storage Tank Farm', cams:['cam-013','cam-014'], switchId:'sw3', vpuId:'vpu3' },
  { id:'a6', name:'Tank Farm South',    zoneId:'z3', zoneName:'Storage Tank Farm', cams:['cam-015','cam-016'], switchId:'sw3', vpuId:'vpu3' },
  { id:'a7', name:'Crane Bay Main',     zoneId:'z4', zoneName:'Crane Bay',         cams:['cam-017','cam-018'], switchId:'sw4', vpuId:'vpu4' },
  { id:'a8', name:'Main Entry Gate',   zoneId:'z5', zoneName:'Entry Gates',        cams:['cam-019','cam-020'], switchId:'sw4', vpuId:'vpu4' },
];
const SWITCHES: Record<string, SwitchDef> = {
  sw1: { id:'sw1', name:'SW-PA1-01', ip:'192.168.2.10', status:'online',   uptime:'45d 12h', ports:24, used:14, vlan:'VLAN-100', latency:0.3 },
  sw2: { id:'sw2', name:'SW-PA2-01', ip:'192.168.2.11', status:'online',   uptime:'30d 8h',  ports:24, used:11, vlan:'VLAN-101', latency:0.4 },
  sw3: { id:'sw3', name:'SW-STF-01', ip:'192.168.2.12', status:'degraded', uptime:'12d 4h',  ports:16, used:6,  vlan:'VLAN-102', latency:1.8 },
  sw4: { id:'sw4', name:'SW-CB-01',  ip:'192.168.2.13', status:'online',   uptime:'22d 6h',  ports:8,  used:4,  vlan:'VLAN-103', latency:0.5 },
};
const VPUS: Record<string, VpuDef> = {
  vpu1: { id:'vpu1', name:'VPU-PA1-01', ip:'192.168.10.10', gpuModel:'NVIDIA T4', gpuLoad:82, cpuLoad:52, temp:67, cameras:6, models:['PPE-v3.1','Fire-v2.0'],      status:'online', uptime:'14d 6h' },
  vpu2: { id:'vpu2', name:'VPU-PA2-01', ip:'192.168.10.11', gpuModel:'NVIDIA T4', gpuLoad:75, cpuLoad:61, temp:70, cameras:6, models:['PPE-v3.1','Intrusion-v1.5'], status:'online', uptime:'14d 6h' },
  vpu3: { id:'vpu3', name:'VPU-STF-01', ip:'192.168.10.12', gpuModel:'NVIDIA T4', gpuLoad:55, cpuLoad:40, temp:62, cameras:4, models:['Fire-v2.0','PPE-v3.1'],       status:'online', uptime:'30d 2h' },
  vpu4: { id:'vpu4', name:'VPU-CB-01',  ip:'192.168.10.13', gpuModel:'NVIDIA T4', gpuLoad:40, cpuLoad:35, temp:58, cameras:4, models:['Lifting-v1.0','PPE-v3.1'],    status:'online', uptime:'22d 6h' },
};
const AREA_VIOLATIONS: Record<string, ViolCount[]> = {
  a1:[{type:'No Helmet',count:28,color:'#ef4444'},{type:'No Jacket',count:18,color:'#f97316'},{type:'No Shoes',count:12,color:'#f59e0b'},{type:'Fire Alert',count:2,color:'#dc2626'}],
  a2:[{type:'No Helmet',count:15,color:'#ef4444'},{type:'No Jacket',count:9,color:'#f97316'},{type:'Intrusion',count:4,color:'#8b5cf6'}],
  a3:[{type:'No Helmet',count:11,color:'#ef4444'},{type:'No Jacket',count:7,color:'#f97316'},{type:'Fire Alert',count:1,color:'#dc2626'}],
  a4:[{type:'Fire Alert',count:8,color:'#dc2626'},{type:'No Helmet',count:22,color:'#ef4444'},{type:'Intrusion',count:6,color:'#8b5cf6'}],
  a5:[{type:'No Helmet',count:9,color:'#ef4444'},{type:'No Jacket',count:5,color:'#f97316'}],
  a6:[{type:'No Helmet',count:6,color:'#ef4444'},{type:'Camera Tamper',count:1,color:'#6b7280'}],
  a7:[{type:'No Harness',count:11,color:'#f59e0b'},{type:'Lift Zone Breach',count:7,color:'#1abc9c'},{type:'No Helmet',count:4,color:'#ef4444'}],
  a8:[{type:'Intrusion',count:3,color:'#8b5cf6'},{type:'No Helmet',count:2,color:'#ef4444'}],
};

const FEED_IMGS = [
  'https://images.unsplash.com/photo-1566085351395-42ad61f72165?w=800&q=60',
  'https://images.unsplash.com/photo-1681812508855-f7b04fefcd83?w=800&q=60',
  'https://images.unsplash.com/photo-1744301062790-e0d90a7ceced?w=800&q=60',
  'https://images.unsplash.com/photo-1622057655812-668d0c737144?w=800&q=60',
  'https://images.unsplash.com/photo-1729339425578-8b34bbad0e1c?w=800&q=60',
  'https://images.unsplash.com/photo-1652211955967-99c892925469?w=800&q=60',
  'https://images.unsplash.com/photo-1594581835488-0b95b8b0bacd?w=800&q=60',
  'https://images.unsplash.com/photo-1762073574572-31cf6d0ebba4?w=800&q=60',
];
const MAKES   = ['Hikvision','Dahua','Axis'];
const MODELS  = ['DS-2CD2T87G2','IPC-HDW2831T','P3245-V'];
const USECASE_POOLS = [['PPE','Fire'],['PPE'],['Fire','PPE'],['Intrusion','PPE'],['Height','PPE'],['PPE','Tamper'],['Fire','Intrusion'],['Lifting','PPE'],['PPE'],['Fire']];
const CAM_STATUSES: CamStatus[] = ['offline','online','critical','online','online','online','degraded','offline','online','online','online','online','online','online','degraded','online','online','online','online','online'];
const CAM_LATENCIES = [0,12,9,14,11,8,10,0,18,13,7,15,11,9,0,12,14,10,8,11];
const CAM_BW        = [0,4.2,3.8,5.1,4.0,3.5,4.8,0,6.2,4.5,3.9,5.0,4.2,3.7,0,4.8,5.5,4.1,3.8,4.3];
const CAM_LOSS      = [100,0.01,0.02,0.01,0.03,0.01,0.8,100,0.01,0.02,0.01,0.01,0.03,0.01,3.2,0.01,0.02,0.01,0.01,0.02];

const CAMERAS_MAP: Record<string, CamInfo> = Object.fromEntries(
  Array.from({ length: 20 }, (_, i) => {
    const id = `cam-${String(i+1).padStart(3,'0')}`;
    const status = CAM_STATUSES[i];
    const area = AREAS.find(a => a.cams.includes(id))!;
    const zone = ZONES.find(z => z.id === area?.zoneId)!;
    const cam: CamInfo = {
      id, status,
      name: `${zone?.code ?? 'UNK'}-${String(i+1).padStart(3,'0')}`,
      ip: `192.168.1.${10+i}`,
      rtsp: `rtsp://192.168.1.${10+i}:554/stream1`,
      make: MAKES[i%3], model: MODELS[i%3],
      fps: 25, inferFps: 10,
      uptime: status === 'offline' ? '—' : `${(i%20)+1}d ${(i*3)%24}h`,
      usecases: USECASE_POOLS[i%10],
      switchId: area?.switchId ?? '', vpuId: area?.vpuId ?? '',
      areaId: area?.id ?? '', zoneId: area?.zoneId ?? '',
      areaName: area?.name ?? '', zoneName: zone?.name ?? '',
      latency: CAM_LATENCIES[i], bandwidth: CAM_BW[i], packetLoss: CAM_LOSS[i],
      heartbeat: status === 'offline' ? '5m ago' : `${(i%5)+1}s ago`,
      violations: (AREA_VIOLATIONS[area?.id]?.slice(0,3) ?? []).map(v => ({ ...v, count: Math.max(1, Math.floor(v.count * (0.4 + (i%3)*0.3))) })),
      feedImg: status === 'offline' ? '' : FEED_IMGS[i % FEED_IMGS.length],
    };
    return [id, cam];
  })
);

// ─── Status helpers ───────────────────────────────────────────────────────────
const CAM_DOT: Record<CamStatus, string> = { online:'bg-green-500', offline:'bg-gray-600', degraded:'bg-yellow-500', critical:'bg-red-500 animate-pulse' };
const CAM_BORDER: Record<CamStatus, string> = { online:'border-green-700/40', offline:'border-gray-700', degraded:'border-yellow-700/40', critical:'border-red-600' };
const CAM_LABEL: Record<CamStatus, string> = { online:'text-green-400', offline:'text-gray-500', degraded:'text-yellow-400', critical:'text-red-400' };
const SW_DOT: Record<string,string> = { online:'bg-green-500', offline:'bg-red-500', degraded:'bg-yellow-500' };

// ─── Sub-components ───────────────────────────────────────────────────────────
function HeatBar({ label, count, max, color }: { label: string; count: number; max: number; color: string }) {
  const pct = Math.round((count / max) * 100);
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-gray-400 w-32 truncate shrink-0">{label}</span>
      <div className="flex-1 h-4 bg-gray-800 rounded-sm overflow-hidden">
        <div className="h-full rounded-sm transition-all" style={{ width:`${pct}%`, background: color }} />
      </div>
      <span className="text-xs text-gray-300 font-bold w-6 text-right shrink-0">{count}</span>
    </div>
  );
}

function CamCard({ cam, selected, onClick, onDoubleClick }: {
  cam: CamInfo; selected: boolean; onClick: () => void; onDoubleClick: () => void
}) {
  return (
    <div
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      className={`group relative rounded-xl border overflow-hidden cursor-pointer select-none transition-all
        ${selected ? 'border-blue-500 ring-2 ring-blue-500/30 scale-[1.02]' : `${CAM_BORDER[cam.status]} hover:border-gray-500`}
        bg-gray-900`}
    >
      {/* Feed area */}
      <div className="relative aspect-video bg-black overflow-hidden">
        {cam.feedImg ? (
          <>
            <img src={cam.feedImg} alt="" className="w-full h-full object-cover opacity-70 group-hover:opacity-85 transition-opacity" />
            {/* HUD overlay */}
            <div className="absolute top-2 left-2 flex items-center gap-1 bg-black/60 px-1.5 py-0.5 rounded">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
              <span className="text-[9px] text-white font-mono font-bold">REC</span>
            </div>
            {cam.status === 'critical' && (
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-red-900/80 px-1.5 py-0.5 rounded border border-red-600">
                <AlertTriangle className="w-2.5 h-2.5 text-red-400" />
                <span className="text-[9px] text-red-300 font-mono font-bold">VIOLATION</span>
              </div>
            )}
            {/* AI active badge */}
            <div className="absolute bottom-2 left-2 flex items-center gap-1 bg-blue-900/60 px-1.5 py-0.5 rounded border border-blue-800/50">
              <Zap className="w-2.5 h-2.5 text-blue-400" />
              <span className="text-[9px] text-blue-300 font-mono">AI ACTIVE</span>
            </div>
            {/* Dbl-click hint */}
            <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
              <div className="flex items-center gap-1.5 bg-black/70 px-3 py-1.5 rounded-lg border border-white/10">
                <Maximize2 className="w-3.5 h-3.5 text-white" />
                <span className="text-xs text-white">Double-click to stream</span>
              </div>
            </div>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
            <WifiOff className="w-7 h-7 text-gray-700" />
            <span className="text-[10px] text-gray-600 font-mono">NO SIGNAL</span>
          </div>
        )}
      </div>

      {/* Info strip */}
      <div className="px-3 py-2">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-1.5">
            <div className={`w-2 h-2 rounded-full shrink-0 ${CAM_DOT[cam.status]}`} />
            <span className="text-xs font-bold text-white font-mono truncate">{cam.name}</span>
          </div>
          <span className={`text-[10px] font-bold ${CAM_LABEL[cam.status]}`}>{cam.status.toUpperCase()}</span>
        </div>
        <div className="flex items-center justify-between text-[10px] text-gray-500 mb-1.5">
          <span className="font-mono">{cam.ip}</span>
          <span>{cam.fps} FPS · {cam.make}</span>
        </div>
        <div className="flex gap-1 flex-wrap">
          {cam.usecases.map(u => (
            <span key={u} className="px-1.5 py-0.5 bg-blue-900/30 border border-blue-800/40 text-blue-400 rounded text-[9px] font-bold">{u}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Camera Stream Modal ──────────────────────────────────────────────────────
function StreamModal({ cam, onClose }: { cam: CamInfo; onClose: () => void }) {
  const maxViol = Math.max(...cam.violations.map(v => v.count), 1);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
      <motion.div initial={{ opacity:0, scale:0.95 }} animate={{ opacity:1, scale:1 }} exit={{ opacity:0, scale:0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-800 bg-gray-950 shrink-0">
          <div className="flex items-center gap-3">
            <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${CAM_DOT[cam.status]}`} />
            <span className="font-bold text-white">{cam.name}</span>
            <span className="text-gray-500 text-sm">·</span>
            <span className="text-sm text-gray-400">{cam.areaName}</span>
            <span className="text-gray-500 text-sm">·</span>
            <span className="text-sm text-gray-400">{cam.zoneName}</span>
            <span className={`px-2 py-0.5 rounded text-xs font-bold ml-1 ${CAM_LABEL[cam.status]}`}>
              {cam.status.toUpperCase()}
            </span>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-1 overflow-hidden min-h-0">
          {/* Live feed */}
          <div className="flex-1 relative bg-black overflow-hidden">
            {cam.feedImg ? (
              <>
                <img src={cam.feedImg} alt="live feed" className="w-full h-full object-cover opacity-75" />
                {/* HUD */}
                <div className="absolute top-3 left-3 flex items-center gap-2">
                  <div className="flex items-center gap-1.5 bg-black/70 px-2.5 py-1 rounded border border-red-800/40">
                    <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                    <span className="text-xs text-white font-mono font-bold">LIVE · REC</span>
                  </div>
                  <div className="bg-black/70 px-2.5 py-1 rounded text-xs text-blue-300 font-mono border border-blue-800/40">
                    {cam.make} · 1080p · {cam.fps} FPS
                  </div>
                </div>
                {/* AI detection box for critical/violation cameras */}
                {cam.violations.length > 0 && cam.feedImg && (
                  <div className="absolute" style={{ left:'28%', top:'30%', width:'34%', height:'44%' }}>
                    <div className="w-full h-full border-2 border-red-500" style={{ boxShadow:'0 0 0 1px rgba(239,68,68,0.3)' }}>
                      <div className="absolute -top-6 left-0 bg-red-600 text-white text-[10px] font-bold px-2 py-0.5 font-mono whitespace-nowrap">
                        {cam.violations[0]?.type?.toUpperCase()} · {Math.round(72 + (cam.id.charCodeAt(6)%20))}%
                      </div>
                    </div>
                  </div>
                )}
                {/* Timestamp */}
                <div className="absolute bottom-3 right-3 bg-black/70 px-2.5 py-1 rounded text-xs text-green-400 font-mono border border-green-900/40">
                  {new Date().toLocaleTimeString('en-IN', { hour12:false })} IST
                </div>
                {/* RTSP label */}
                <div className="absolute bottom-3 left-3 bg-black/70 px-2.5 py-1 rounded text-[10px] text-gray-400 font-mono max-w-[60%] truncate border border-gray-800">
                  {cam.rtsp}
                </div>
              </>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                <WifiOff className="w-16 h-16 text-gray-700" />
                <div className="text-gray-500 font-mono text-sm tracking-widest">NO SIGNAL DETECTED</div>
                <div className="text-gray-700 text-xs font-mono">Last seen: {cam.heartbeat}</div>
              </div>
            )}
          </div>

          {/* Right info panel */}
          <div className="w-72 shrink-0 border-l border-gray-800 flex flex-col overflow-y-auto bg-gray-900">

            {/* Camera info */}
            <div className="p-4 border-b border-gray-800">
              <div className="flex items-center gap-1.5 mb-3">
                <Info className="w-3.5 h-3.5 text-gray-500" />
                <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Camera Info</span>
              </div>
              <div className="space-y-1.5 text-xs">
                {[
                  { label:'IP Address', value: cam.ip },
                  { label:'Make / Model', value: `${cam.make} ${cam.model}` },
                  { label:'FPS (Infer)',  value: `${cam.fps} (${cam.inferFps})` },
                  { label:'Uptime',       value: cam.uptime },
                  { label:'Switch',       value: SWITCHES[cam.switchId]?.name ?? cam.switchId },
                  { label:'VPU',          value: VPUS[cam.vpuId]?.name ?? cam.vpuId },
                ].map(({ label, value }) => (
                  <div key={label} className="flex justify-between items-center">
                    <span className="text-gray-500">{label}</span>
                    <span className="text-gray-200 font-mono text-[11px]">{value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Network stats */}
            <div className="p-4 border-b border-gray-800">
              <div className="flex items-center gap-1.5 mb-3">
                <Signal className="w-3.5 h-3.5 text-gray-500" />
                <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Network</span>
              </div>
              <div className="space-y-1.5 text-xs">
                {[
                  { label:'Latency',    value: cam.status==='offline' ? '—' : `${cam.latency} ms`,   color: cam.latency > 15 ? 'text-yellow-400' : 'text-green-400' },
                  { label:'Bandwidth',  value: cam.status==='offline' ? '—' : `${cam.bandwidth} Mbps`, color:'text-blue-400' },
                  { label:'Packet Loss',value: cam.status==='offline' ? '100%' : `${cam.packetLoss}%`, color: cam.packetLoss > 1 ? 'text-red-400' : 'text-green-400' },
                  { label:'Heartbeat',  value: cam.heartbeat, color: cam.status==='offline' ? 'text-red-400' : 'text-green-400' },
                ].map(({ label, value, color }) => (
                  <div key={label} className="flex justify-between">
                    <span className="text-gray-500">{label}</span>
                    <span className={`font-mono font-bold ${color}`}>{value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* AI usecases */}
            <div className="p-4 border-b border-gray-800">
              <div className="flex items-center gap-1.5 mb-3">
                <Shield className="w-3.5 h-3.5 text-gray-500" />
                <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">AI Usecases</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {cam.usecases.map(u => (
                  <span key={u} className="px-2 py-1 bg-blue-900/30 border border-blue-800/40 text-blue-300 rounded text-xs font-bold">{u}</span>
                ))}
              </div>
              {VPUS[cam.vpuId] && (
                <div className="mt-2 text-[10px] text-gray-600 font-mono">
                  Running on {VPUS[cam.vpuId].name} · GPU {VPUS[cam.vpuId].gpuLoad}%
                </div>
              )}
            </div>

            {/* Violation heatmap */}
            <div className="p-4">
              <div className="flex items-center gap-1.5 mb-3">
                <BarChart3 className="w-3.5 h-3.5 text-gray-500" />
                <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Violation Heatmap (Today)</span>
              </div>
              {cam.violations.length > 0 ? (
                <div className="space-y-2">
                  {cam.violations.map(v => <HeatBar key={v.type} label={v.type} count={v.count} max={maxViol} color={v.color} />)}
                </div>
              ) : (
                <div className="text-xs text-gray-600 text-center py-4">No violations today</div>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

// ─── Area Detail Modal (double-click on area node) ────────────────────────────
function AreaModal({ area, onClose, onOpenCamera }: { area: AreaDef; onClose: () => void; onOpenCamera: (id:string) => void }) {
  const violations = AREA_VIOLATIONS[area.id] ?? [];
  const maxV = Math.max(...violations.map(v => v.count), 1);
  const sw  = SWITCHES[area.switchId];
  const vpu = VPUS[area.vpuId];
  const cams = area.cams.map(id => CAMERAS_MAP[id]).filter(Boolean);
  const online = cams.filter(c => c.status === 'online' || c.status === 'critical').length;
  const totalViol = violations.reduce((s, v) => s + v.count, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0, y:20 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-800 bg-gray-950">
          <div>
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-blue-400" />
              <h2 className="font-bold text-white">{area.name}</h2>
              <span className="text-gray-500 text-sm">·</span>
              <span className="text-sm text-gray-400">{area.zoneName}</span>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">{cams.length} cameras · {online} online · {totalViol} violations today</p>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* KPI bar */}
          <div className="grid grid-cols-4 gap-3">
            {[
              { label:'Cameras',  value: cams.length,         color:'text-blue-400' },
              { label:'Online',   value: online,              color:'text-green-400' },
              { label:'Offline',  value: cams.length-online,  color:'text-red-400' },
              { label:'Violations Today', value: totalViol,   color:'text-orange-400' },
            ].map(({ label, value, color }) => (
              <div key={label} className="bg-gray-800 rounded-xl p-3 text-center">
                <div className={`text-2xl font-black ${color}`}>{value}</div>
                <div className="text-[10px] text-gray-400 mt-0.5">{label}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-5">
            {/* Violation heatmap */}
            <div className="bg-gray-800/50 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <BarChart3 className="w-4 h-4 text-orange-400" />
                <span className="text-sm font-bold text-white">Violation Heatmap</span>
              </div>
              <div className="space-y-2.5">
                {violations.length > 0
                  ? violations.map(v => <HeatBar key={v.type} label={v.type} count={v.count} max={maxV} color={v.color} />)
                  : <div className="text-xs text-gray-600 text-center py-4">No violations today</div>
                }
              </div>
            </div>

            {/* Camera status list */}
            <div className="bg-gray-800/50 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <Camera className="w-4 h-4 text-blue-400" />
                <span className="text-sm font-bold text-white">Camera Status</span>
              </div>
              <div className="space-y-2">
                {cams.map(cam => (
                  <div key={cam.id}
                    onDoubleClick={() => { onClose(); onOpenCamera(cam.id); }}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-gray-900 hover:bg-gray-700 cursor-pointer transition-colors group"
                    title="Double-click to open stream">
                    <div className={`w-2 h-2 rounded-full shrink-0 ${CAM_DOT[cam.status]}`} />
                    <span className="text-xs font-mono text-gray-300 flex-1">{cam.name}</span>
                    <span className={`text-[10px] font-bold ${CAM_LABEL[cam.status]}`}>{cam.status.toUpperCase()}</span>
                    <Maximize2 className="w-3 h-3 text-gray-600 opacity-0 group-hover:opacity-100" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Devices */}
          <div className="bg-gray-800/50 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-3">
              <Network className="w-4 h-4 text-teal-400" />
              <span className="text-sm font-bold text-white">Network & Inference Devices</span>
            </div>
            <div className="grid grid-cols-2 gap-4 text-xs">
              {sw && (
                <div className="bg-gray-900 rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <div className={`w-2 h-2 rounded-full ${SW_DOT[sw.status]}`} />
                    <span className="font-bold text-gray-200">{sw.name}</span>
                    <span className="text-[10px] text-gray-500 ml-auto">{sw.ip}</span>
                  </div>
                  {[
                    { k:'Uptime',    v: sw.uptime },
                    { k:'Ports',     v: `${sw.used}/${sw.ports} used` },
                    { k:'VLAN',      v: sw.vlan },
                    { k:'Latency',   v: `${sw.latency} ms` },
                  ].map(({ k, v }) => (
                    <div key={k} className="flex justify-between mb-1">
                      <span className="text-gray-500">{k}</span>
                      <span className="text-gray-300 font-mono">{v}</span>
                    </div>
                  ))}
                </div>
              )}
              {vpu && (
                <div className="bg-gray-900 rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-2 h-2 rounded-full bg-green-500" />
                    <span className="font-bold text-gray-200">{vpu.name}</span>
                    <span className="text-[10px] text-gray-500 ml-auto">{vpu.ip}</span>
                  </div>
                  {[
                    { k:'GPU',    v: vpu.gpuModel, bar: null },
                    { k:'GPU Load', v:`${vpu.gpuLoad}%`, bar: vpu.gpuLoad },
                    { k:'Temp',   v:`${vpu.temp}°C`, bar: null },
                    { k:'Models', v: vpu.models.join(', '), bar: null },
                  ].map(({ k, v, bar }) => (
                    <div key={k} className="mb-1">
                      <div className="flex justify-between">
                        <span className="text-gray-500">{k}</span>
                        <span className="text-gray-300 font-mono truncate max-w-[120px]">{v}</span>
                      </div>
                      {bar !== null && (
                        <div className="h-1 bg-gray-800 rounded-full mt-0.5 overflow-hidden">
                          <div className="h-full bg-blue-500 rounded-full" style={{ width:`${bar}%` }} />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export function SystemTopology() {
  const [expandedZones, setExpandedZones] = useState<Set<string>>(new Set(['z1']));
  const [expandedAreas, setExpandedAreas] = useState<Set<string>>(new Set(['a1']));
  const [selZoneId,  setSelZoneId]  = useState<string>('z1');
  const [selAreaId,  setSelAreaId]  = useState<string>('a1');
  const [selCamId,   setSelCamId]   = useState<string | null>(null);
  const [streamCam,  setStreamCam]  = useState<CamInfo | null>(null);
  const [drillArea,  setDrillArea]  = useState<AreaDef | null>(null);
  const [clock, setClock] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Cameras visible in grid
  const gridCams = selAreaId
    ? (AREAS.find(a => a.id === selAreaId)?.cams.map(id => CAMERAS_MAP[id]).filter(Boolean) ?? [])
    : ZONES.find(z => z.id === selZoneId)?.areaIds.flatMap(aid => AREAS.find(a => a.id === aid)?.cams ?? []).map(id => CAMERAS_MAP[id]).filter(Boolean) ?? [];

  // Right panel — device for selected area
  const panelArea = AREAS.find(a => a.id === selAreaId);
  const panelSw   = panelArea ? SWITCHES[panelArea.switchId] : null;
  const panelVpu  = panelArea ? VPUS[panelArea.vpuId] : null;
  const panelViols = panelArea ? (AREA_VIOLATIONS[panelArea.id] ?? []) : [];
  const panelMaxV  = Math.max(...panelViols.map(v => v.count), 1);

  // Global KPIs
  const allCams   = Object.values(CAMERAS_MAP);
  const totalOnline   = allCams.filter(c => c.status === 'online' || c.status === 'critical').length;
  const totalCritical = allCams.filter(c => c.status === 'critical').length;

  const toggleZone = (id: string) => {
    setExpandedZones(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
    setSelZoneId(id); setSelAreaId('');
  };
  const selectArea = (area: AreaDef) => {
    setSelAreaId(area.id); setSelZoneId(area.zoneId); setSelCamId(null);
    setExpandedAreas(prev => { const n = new Set(prev); n.add(area.id); return n; });
  };

  return (
    <div className="flex-1 flex flex-col bg-gray-950 overflow-hidden h-full">
      <style>{`@keyframes ticker-run{0%{transform:translateX(0)}100%{transform:translateX(-50%)}}.ticker-run{animation:ticker-run 50s linear infinite;}`}</style>

      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div className="shrink-0 h-12 flex items-center justify-between px-4 border-b border-gray-800 bg-gray-900/80">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 px-2 py-0.5 bg-red-500/10 border border-red-800/50 rounded-full">
            <span className="relative flex h-2 w-2"><span className="animate-ping absolute inset-0 rounded-full bg-red-400 opacity-75"/><span className="relative h-2 w-2 rounded-full bg-red-500"/></span>
            <span className="text-[10px] font-black text-red-400 tracking-widest">LIVE</span>
          </div>
          <Network className="w-4 h-4 text-blue-400" />
          <span className="font-bold text-white text-sm">BPCL BINA REFINERY</span>
          <span className="text-gray-600 text-xs hidden lg:block">— Operations Command Center</span>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono">
          <span className="text-gray-500">CAMERAS <span className="text-blue-400 font-bold">{totalOnline}/{allCams.length}</span></span>
          {totalCritical > 0 && <span className="text-red-400 font-bold animate-pulse">{totalCritical} CRITICAL</span>}
          <div className="h-4 w-px bg-gray-800" />
          <span className="text-gray-400 font-bold tabular-nums">{clock.toLocaleTimeString('en-IN',{hour12:false})} IST</span>
        </div>
      </div>

      {/* ── Main three-column layout ─────────────────────────────────────── */}
      <div className="flex-1 flex overflow-hidden min-h-0">

        {/* ── LEFT: Area Tree ─────────────────────────────────────────── */}
        <div className="w-56 shrink-0 border-r border-gray-800 bg-gray-900/40 flex flex-col overflow-hidden">
          <div className="px-3 py-2.5 border-b border-gray-800 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-gray-500" />
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Site Hierarchy</span>
          </div>

          <div className="flex-1 overflow-y-auto py-2">
            {/* Site root */}
            <div className="px-3 py-1.5 flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span className="text-xs font-bold text-blue-300">Bina Refinery</span>
            </div>

            {ZONES.map(zone => {
              const isZoneExp = expandedZones.has(zone.id);
              const zoneCams  = zone.areaIds.flatMap(aid => AREAS.find(a=>a.id===aid)?.cams??[]).map(id=>CAMERAS_MAP[id]).filter(Boolean);
              const zoneAlert = zoneCams.some(c=>c.status==='critical');
              const zoneOffline = zoneCams.filter(c=>c.status==='offline').length;

              return (
                <div key={zone.id}>
                  {/* Zone row */}
                  <button
                    onClick={() => toggleZone(zone.id)}
                    className={`w-full flex items-center gap-1.5 px-3 py-2 text-left hover:bg-gray-800/60 transition-colors ${selZoneId===zone.id && !selAreaId ? 'bg-gray-800/60' : ''}`}
                  >
                    <div className="w-4 shrink-0">
                      {isZoneExp ? <ChevronDown className="w-3.5 h-3.5 text-gray-500" /> : <ChevronRight className="w-3.5 h-3.5 text-gray-500" />}
                    </div>
                    <Network className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                    <span className="text-xs font-medium text-gray-300 flex-1 truncate">{zone.name}</span>
                    {zoneAlert && <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0" />}
                    {zoneOffline > 0 && !zoneAlert && <span className="text-[9px] text-gray-600">{zoneOffline}↓</span>}
                  </button>

                  {/* Areas */}
                  {isZoneExp && zone.areaIds.map(aid => {
                    const area = AREAS.find(a => a.id === aid)!;
                    const areaCams = area.cams.map(id=>CAMERAS_MAP[id]).filter(Boolean);
                    const areaAlert = areaCams.some(c=>c.status==='critical');
                    const areaOffline = areaCams.filter(c=>c.status==='offline').length;
                    const isSelArea = selAreaId === aid;
                    const isExpArea = expandedAreas.has(aid);

                    return (
                      <div key={aid}>
                        <button
                          onClick={() => selectArea(area)}
                          onDoubleClick={() => setDrillArea(area)}
                          className={`w-full flex items-center gap-1.5 pl-6 pr-3 py-1.5 text-left hover:bg-gray-800/60 transition-colors ${isSelArea ? 'bg-blue-900/20 border-r-2 border-blue-500' : ''}`}
                          title="Click to view cameras · Double-click for area detail"
                        >
                          <div className="w-4 shrink-0">
                            {isExpArea ? <ChevronDown className="w-3 h-3 text-gray-600" /> : <ChevronRight className="w-3 h-3 text-gray-600" />}
                          </div>
                          <MapPin className="w-3 h-3 text-gray-500 shrink-0" />
                          <span className={`text-[11px] flex-1 truncate ${isSelArea ? 'text-blue-300 font-semibold' : 'text-gray-400'}`}>{area.name}</span>
                          {areaAlert  && <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse shrink-0" />}
                          {areaOffline>0 && !areaAlert && <span className="text-[9px] text-gray-600">{areaOffline}↓</span>}
                        </button>

                        {/* Camera list */}
                        {isSelArea && isExpArea && areaCams.map(cam => (
                          <button key={cam.id}
                            onClick={() => setSelCamId(cam.id)}
                            onDoubleClick={() => setStreamCam(cam)}
                            className={`w-full flex items-center gap-1.5 pl-12 pr-3 py-1.5 text-left hover:bg-gray-800/40 transition-colors ${selCamId===cam.id ? 'bg-gray-800/60' : ''}`}
                            title="Double-click to stream"
                          >
                            <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${CAM_DOT[cam.status]}`} />
                            <span className={`text-[10px] font-mono flex-1 truncate ${selCamId===cam.id ? 'text-white' : 'text-gray-500'}`}>{cam.name}</span>
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        {/* ── CENTER: Camera Grid ─────────────────────────────────────── */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          {/* Grid header */}
          <div className="shrink-0 px-4 py-2.5 border-b border-gray-800 flex items-center justify-between bg-gray-900/30">
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <span className="text-blue-400 font-bold">{ZONES.find(z=>z.id===selZoneId)?.name}</span>
              {selAreaId && <><span>›</span><span className="text-white font-semibold">{AREAS.find(a=>a.id===selAreaId)?.name}</span></>}
              <span className="text-gray-600">·</span>
              <span>{gridCams.length} cameras</span>
              <span className="text-green-500">· {gridCams.filter(c=>c.status==='online'||c.status==='critical').length} online</span>
              {gridCams.some(c=>c.status==='offline') && <span className="text-red-400">· {gridCams.filter(c=>c.status==='offline').length} offline</span>}
            </div>
            <span className="text-[10px] text-gray-600">Double-click camera → stream &amp; analysis</span>
          </div>

          {/* Camera grid */}
          <div className="flex-1 overflow-y-auto p-4">
            <div className="grid grid-cols-2 xl:grid-cols-3 gap-4">
              {gridCams.map(cam => (
                <CamCard key={cam.id} cam={cam}
                  selected={selCamId === cam.id}
                  onClick={() => setSelCamId(cam.id)}
                  onDoubleClick={() => setStreamCam(cam)}
                />
              ))}
            </div>
            {gridCams.length === 0 && (
              <div className="flex items-center justify-center h-40 text-gray-700 text-sm">Select an area from the tree</div>
            )}
          </div>
        </div>

        {/* ── RIGHT: Device & Network Health ──────────────────────────── */}
        <div className="w-64 shrink-0 border-l border-gray-800 bg-gray-900/30 flex flex-col overflow-y-auto">
          <div className="px-3 py-2.5 border-b border-gray-800 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-gray-500" />
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Device Health</span>
          </div>

          {panelArea ? (
            <div className="p-3 space-y-4">
              {/* Network switch */}
              {panelSw && (
                <div>
                  <div className="text-[9px] text-gray-600 uppercase tracking-widest mb-2 flex items-center gap-1">
                    <Network className="w-3 h-3" />Network Switch
                  </div>
                  <div className="bg-gray-800/60 rounded-xl p-3 space-y-2 text-xs">
                    <div className="flex items-center gap-2">
                      <div className={`w-2 h-2 rounded-full ${SW_DOT[panelSw.status]}`} />
                      <span className="font-bold text-gray-200">{panelSw.name}</span>
                    </div>
                    {[
                      { k:'IP', v: panelSw.ip },
                      { k:'Ports', v: `${panelSw.used}/${panelSw.ports}` },
                      { k:'VLAN', v: panelSw.vlan },
                      { k:'Latency', v: `${panelSw.latency} ms` },
                      { k:'Uptime', v: panelSw.uptime },
                    ].map(({ k, v }) => (
                      <div key={k} className="flex justify-between">
                        <span className="text-gray-500">{k}</span>
                        <span className="text-gray-300 font-mono">{v}</span>
                      </div>
                    ))}
                    {/* Port utilisation bar */}
                    <div>
                      <div className="h-2 bg-gray-700 rounded-full overflow-hidden mt-1">
                        <div className="h-full bg-teal-500 rounded-full" style={{ width:`${(panelSw.used/panelSw.ports)*100}%` }} />
                      </div>
                      <div className="text-[9px] text-gray-600 mt-0.5">{Math.round((panelSw.used/panelSw.ports)*100)}% ports active</div>
                    </div>
                  </div>
                </div>
              )}

              {/* VPU */}
              {panelVpu && (
                <div>
                  <div className="text-[9px] text-gray-600 uppercase tracking-widest mb-2 flex items-center gap-1">
                    <Server className="w-3 h-3" />Inference VPU
                  </div>
                  <div className="bg-gray-800/60 rounded-xl p-3 space-y-2 text-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full bg-green-500" />
                      <span className="font-bold text-gray-200">{panelVpu.name}</span>
                    </div>
                    <div className="flex justify-between"><span className="text-gray-500">GPU</span><span className="text-gray-300 font-mono text-[10px]">{panelVpu.gpuModel}</span></div>
                    {[
                      { k:'GPU Load', v: panelVpu.gpuLoad, col:'bg-blue-500' },
                      { k:'CPU Load', v: panelVpu.cpuLoad, col:'bg-violet-500' },
                    ].map(({ k, v, col }) => (
                      <div key={k}>
                        <div className="flex justify-between mb-0.5"><span className="text-gray-500">{k}</span><span className="text-gray-300">{v}%</span></div>
                        <div className="h-1.5 bg-gray-700 rounded-full overflow-hidden"><div className={`h-full ${col} rounded-full`} style={{ width:`${v}%` }} /></div>
                      </div>
                    ))}
                    <div className="flex justify-between"><span className="text-gray-500">Temp</span><span className="text-orange-300 font-mono">{panelVpu.temp}°C</span></div>
                    <div className="flex justify-between"><span className="text-gray-500">Cameras</span><span className="text-gray-300">{panelVpu.cameras}</span></div>
                    <div className="pt-1">
                      <div className="text-[9px] text-gray-600 mb-1">Active Models</div>
                      {panelVpu.models.map(m => <div key={m} className="text-[10px] text-blue-400 font-mono">• {m}</div>)}
                    </div>
                  </div>
                </div>
              )}

              {/* Area violation summary */}
              {panelViols.length > 0 && (
                <div>
                  <div className="text-[9px] text-gray-600 uppercase tracking-widest mb-2 flex items-center gap-1">
                    <BarChart3 className="w-3 h-3" />Violations Today
                  </div>
                  <div className="bg-gray-800/60 rounded-xl p-3 space-y-2">
                    {panelViols.map(v => <HeatBar key={v.type} label={v.type} count={v.count} max={panelMaxV} color={v.color} />)}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-center flex-1 text-gray-700 text-xs text-center px-4">
              Select an area from the tree to see device &amp; health details
            </div>
          )}
        </div>
      </div>

      {/* ── Modals ──────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {streamCam && <StreamModal cam={streamCam} onClose={() => setStreamCam(null)} />}
      </AnimatePresence>
      <AnimatePresence>
        {drillArea && (
          <AreaModal area={drillArea} onClose={() => setDrillArea(null)}
            onOpenCamera={id => { setStreamCam(CAMERAS_MAP[id] ?? null); }} />
        )}
      </AnimatePresence>
    </div>
  );
}
