import { useState, useEffect } from 'react';
import {
  Cpu, Zap, HardDrive, Thermometer, Server, Network, Database,
  Camera, Activity, AlertTriangle, CheckCircle2, Signal,
  Wifi, WifiOff, BarChart3, Clock,
} from 'lucide-react';

// ─── Deterministic fluctuation table (avoids Math.random re-render flicker) ──
const F = [-2,1,3,-1,2,-3,0,4,-2,1,-1,3,2,-2,0,1,-3,2,1,-1,3,-1,0,2,-2,1,-3,2,0,-1];
const lv = (base: number, tick: number, fi: number, lo = 0, hi = 100) =>
  Math.min(hi, Math.max(lo, base + F[(tick + fi) % F.length]));
const lvf = (base: number, tick: number, fi: number) =>
  +(base + F[(tick + fi) % F.length] * 0.05).toFixed(1);

// ─── Sparkline history ────────────────────────────────────────────────────────
const SP = {
  s1: {
    cpu:  [42,45,48,44,50,53,49,52,55,51,48,52,54,50,47,53,56,52,49,52],
    ram:  [62,63,65,64,67,68,66,65,67,69,68,70,71,69,68,67,69,71,72,65],
    gpu:  [78,80,82,79,83,85,81,84,87,83,80,85,88,84,81,87,90,85,82,82],
    vram: [58,60,61,59,62,63,61,60,63,65,64,66,67,65,63,62,64,67,68,60],
    temp: [63,64,65,64,66,67,65,64,67,68,67,69,70,68,67,66,68,70,71,67],
  },
  s2: {
    cpu:  [48,51,54,50,56,58,54,57,60,56,53,57,59,55,52,58,61,57,54,61],
    ram:  [68,69,71,70,73,74,72,71,73,75,74,76,77,75,73,72,74,77,78,70],
    gpu:  [72,74,76,73,77,79,75,78,81,77,74,79,82,78,75,81,84,79,76,75],
    vram: [63,65,66,64,67,68,66,65,68,70,69,71,72,70,68,67,69,72,73,65],
    temp: [66,67,68,67,69,70,68,67,70,71,70,72,73,71,70,69,71,73,74,70],
  },
  s3: {
    cpu:  [35,37,38,36,40,42,39,41,43,40,38,42,44,40,38,41,45,40,38,40],
    ram:  [48,50,51,49,53,54,52,51,53,55,54,56,57,55,53,52,54,57,58,52],
    gpu:  [50,52,53,51,55,57,53,56,59,55,52,57,60,56,53,59,62,57,53,55],
    vram: [40,42,43,41,44,46,43,42,45,47,46,48,49,47,45,44,46,49,50,45],
    temp: [58,59,60,59,61,62,60,59,62,63,62,64,65,63,61,60,62,65,66,62],
  },
  s4: {
    cpu:  [30,32,33,31,35,37,34,36,38,35,33,37,39,35,33,36,40,35,33,35],
    ram:  [44,46,47,45,49,50,48,47,49,51,50,52,53,51,49,48,50,53,54,48],
    gpu:  [36,38,39,37,41,43,39,42,44,41,39,43,45,41,39,42,46,41,39,40],
    vram: [30,32,33,31,35,36,33,32,35,37,36,38,39,37,35,34,36,39,40,35],
    temp: [54,55,56,55,57,58,56,55,58,59,58,60,61,59,57,56,58,61,62,58],
  },
} as const;
type SpKey = keyof typeof SP;

// ─── Static hardware definitions ─────────────────────────────────────────────
interface GpuDef  { id: number; load: number; vram: number; temp: number; models: string[] }
interface SrvDef  { id: string; name: string; ip: string; gpuModel: string; gpuCount: number; vramGB: number; uptime: string; cpuPct: number; ramPct: number; gpuPct: number; vramPct: number; tempC: number; diskPct: number; camerasActive: number; fps: number; gpus: GpuDef[]; sk: SpKey }
interface SwDef   { id: string; name: string; ip: string; status: 'online'|'offline'|'degraded'; ports: number; used: number; vlan: string; latency: number; uptime: string; bwMbps: number }
interface NasDef  { id: string; name: string; ip: string; totalTB: number; usedTB: number; readMBs: number; writeMBs: number; uptime: string; raid: string; status: string }

const SERVERS: SrvDef[] = [
  { id:'vpu1', name:'VPU-PA1-01', ip:'192.168.10.10', gpuModel:'NVIDIA T4', gpuCount:2, vramGB:32, uptime:'14d 6h', cpuPct:52, ramPct:65, gpuPct:82, vramPct:60, tempC:67, diskPct:42, camerasActive:6, fps:8.8,
    gpus:[{id:0,load:85,vram:62,temp:69,models:['PPE-v3.1','Fire-v2.0']},{id:1,load:78,vram:57,temp:65,models:['PPE-v3.1']}], sk:'s1' },
  { id:'vpu2', name:'VPU-PA2-01', ip:'192.168.10.11', gpuModel:'NVIDIA T4', gpuCount:2, vramGB:32, uptime:'14d 6h', cpuPct:61, ramPct:70, gpuPct:75, vramPct:65, tempC:70, diskPct:38, camerasActive:6, fps:8.4,
    gpus:[{id:0,load:78,vram:67,temp:72,models:['PPE-v3.1','Intrusion-v1.5']},{id:1,load:71,vram:62,temp:68,models:['PPE-v3.1']}], sk:'s2' },
  { id:'vpu3', name:'VPU-STF-01', ip:'192.168.10.12', gpuModel:'NVIDIA T4', gpuCount:2, vramGB:32, uptime:'30d 2h', cpuPct:40, ramPct:52, gpuPct:55, vramPct:45, tempC:62, diskPct:55, camerasActive:4, fps:9.2,
    gpus:[{id:0,load:58,vram:47,temp:64,models:['Fire-v2.0']},{id:1,load:52,vram:43,temp:60,models:['PPE-v3.1']}], sk:'s3' },
  { id:'vpu4', name:'VPU-CB-01', ip:'192.168.10.13', gpuModel:'NVIDIA T4', gpuCount:2, vramGB:32, uptime:'22d 6h', cpuPct:35, ramPct:48, gpuPct:40, vramPct:35, tempC:58, diskPct:30, camerasActive:4, fps:9.5,
    gpus:[{id:0,load:42,vram:37,temp:60,models:['Lifting-v1.0']},{id:1,load:38,vram:32,temp:56,models:['PPE-v3.1']}], sk:'s4' },
];

const SWITCHES: SwDef[] = [
  { id:'sw1', name:'SW-PA1-01', ip:'192.168.2.10', status:'online',   ports:24, used:14, vlan:'VLAN-100', latency:0.3, uptime:'45d 12h', bwMbps:182 },
  { id:'sw2', name:'SW-PA2-01', ip:'192.168.2.11', status:'online',   ports:24, used:11, vlan:'VLAN-101', latency:0.4, uptime:'30d 8h',  bwMbps:147 },
  { id:'sw3', name:'SW-STF-01', ip:'192.168.2.12', status:'degraded', ports:16, used:6,  vlan:'VLAN-102', latency:1.8, uptime:'12d 4h',  bwMbps:73  },
  { id:'sw4', name:'SW-CB-01',  ip:'192.168.2.13', status:'online',   ports:8,  used:4,  vlan:'VLAN-103', latency:0.5, uptime:'22d 6h',  bwMbps:58  },
];

const STORAGE: NasDef[] = [
  { id:'nas1', name:'NAS-PRIMARY',  ip:'192.168.20.10', totalTB:48,  usedTB:31.2,  readMBs:448,  writeMBs:278, uptime:'60d 14h', raid:'RAID-6', status:'online' },
  { id:'nas2', name:'NAS-ARCHIVE',  ip:'192.168.20.11', totalTB:192, usedTB:108.5, readMBs:320,  writeMBs:178, uptime:'60d 14h', raid:'RAID-6', status:'online' },
];

const CAM_ROWS = [
  { name:'CAM-PA1-001',  zone:'Process Area 1', area:'Reactor Block A', status:'online',   fps:25, usecases:['PPE','Fire'],      lastSeen:'2s ago'  },
  { name:'CAM-PA1-002',  zone:'Process Area 1', area:'Reactor Block A', status:'online',   fps:25, usecases:['PPE'],             lastSeen:'1s ago'  },
  { name:'CAM-PA1-003',  zone:'Process Area 1', area:'Reactor Block A', status:'online',   fps:25, usecases:['Fire','PPE'],      lastSeen:'3s ago'  },
  { name:'CAM-PA1-004',  zone:'Process Area 1', area:'Reactor Block B', status:'offline',  fps:0,  usecases:['PPE'],             lastSeen:'5m ago'  },
  { name:'CAM-PA1-005',  zone:'Process Area 1', area:'Reactor Block B', status:'online',   fps:25, usecases:['Intrusion','PPE'], lastSeen:'1s ago'  },
  { name:'CAM-PA1-006',  zone:'Process Area 1', area:'Reactor Block B', status:'online',   fps:25, usecases:['Height','PPE'],    lastSeen:'2s ago'  },
  { name:'CAM-PA2-007',  zone:'Process Area 2', area:'Distillation Unit', status:'online', fps:25, usecases:['PPE','Tamper'],    lastSeen:'1s ago'  },
  { name:'CAM-PA2-008',  zone:'Process Area 2', area:'Distillation Unit', status:'offline',fps:0,  usecases:['Fire','Intrusion'],'lastSeen':'8m ago' },
  { name:'CAM-PA2-009',  zone:'Process Area 2', area:'Distillation Unit', status:'critical',fps:25,usecases:['PPE'],             lastSeen:'1s ago'  },
  { name:'CAM-PA2-010',  zone:'Process Area 2', area:'Pump Station Alpha', status:'online',fps:25, usecases:['Fire','PPE'],      lastSeen:'2s ago'  },
  { name:'CAM-STF-013',  zone:'Storage Tank Farm', area:'Tank Farm North', status:'online',fps:25, usecases:['PPE','Fire'],      lastSeen:'1s ago'  },
  { name:'CAM-STF-015',  zone:'Storage Tank Farm', area:'Tank Farm South', status:'degraded',fps:15,usecases:['PPE'],            lastSeen:'4s ago'  },
  { name:'CAM-CB-017',   zone:'Crane Bay',      area:'Crane Bay Main', status:'online',    fps:25, usecases:['Lifting','PPE'],   lastSeen:'1s ago'  },
  { name:'CAM-EG-019',   zone:'Entry Gates',    area:'Main Entry Gate', status:'online',   fps:25, usecases:['Intrusion'],       lastSeen:'2s ago'  },
];

// ─── Status helpers ───────────────────────────────────────────────────────────
const SW_STATUS: Record<string, { dot: string; badge: string; label: string }> = {
  online:   { dot:'bg-green-500', badge:'bg-green-900/30 text-green-300 border-green-700/40', label:'ONLINE' },
  offline:  { dot:'bg-red-500',   badge:'bg-red-900/30 text-red-300 border-red-700/40',       label:'OFFLINE' },
  degraded: { dot:'bg-yellow-500',badge:'bg-yellow-900/30 text-yellow-300 border-yellow-700/40', label:'DEGRADED' },
};
const CAM_STATUS: Record<string, { dot: string; text: string }> = {
  online:   { dot:'bg-green-500',  text:'text-green-400' },
  offline:  { dot:'bg-gray-600',   text:'text-gray-500'  },
  degraded: { dot:'bg-yellow-500', text:'text-yellow-400'},
  critical: { dot:'bg-red-500 animate-pulse', text:'text-red-400' },
};

function metricColor(v: number, warn: number, crit: number) {
  if (v >= crit) return '#ef4444';
  if (v >= warn) return '#f59e0b';
  return '#22c55e';
}
function metricTextClass(v: number, warn: number, crit: number) {
  if (v >= crit) return 'text-red-400';
  if (v >= warn) return 'text-yellow-400';
  return 'text-green-400';
}

// ─── CircleGauge ─────────────────────────────────────────────────────────────
function CircleGauge({ val, max=100, label, color, unit='%', warn=70, crit=90, size=84 }: {
  val: number; max?: number; label: string; color: string; unit?: string;
  warn?: number; crit?: number; size?: number;
}) {
  const r = (size / 2) - 9;
  const cx = size / 2, cy = size / 2;
  const circ = 2 * Math.PI * r;
  const arcFrac = 0.75;
  const trackLen = circ * arcFrac;
  const fillLen = Math.min(val, max) / max * trackLen;
  const displayVal = Math.round(val);
  const gaugeColor = val >= crit ? '#ef4444' : val >= warn ? '#f59e0b' : color;
  return (
    <div className="flex flex-col items-center gap-1">
      <div style={{ width: size, height: size }} className="relative">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="#1f2937" strokeWidth={7}
            strokeDasharray={`${trackLen} ${circ - trackLen}`} strokeLinecap="round"
            style={{ transform:'rotate(135deg)', transformOrigin:`${cx}px ${cy}px` }} />
          <circle cx={cx} cy={cy} r={r} fill="none" stroke={gaugeColor} strokeWidth={7}
            strokeDasharray={`${fillLen} ${circ - fillLen}`} strokeLinecap="round"
            style={{ transform:'rotate(135deg)', transformOrigin:`${cx}px ${cy}px`, transition:'stroke-dasharray 0.6s ease' }} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
          <span className="text-sm font-black tabular-nums" style={{ color: gaugeColor }}>{displayVal}{unit}</span>
        </div>
      </div>
      <span className="text-[10px] text-gray-500 font-medium leading-none">{label}</span>
    </div>
  );
}

// ─── Sparkline ────────────────────────────────────────────────────────────────
function Sparkline({ data, color = '#3b82f6', w = 76, h = 22 }: { data: readonly number[]; color?: string; w?: number; h?: number }) {
  const min = Math.min(...data), max = Math.max(...data);
  const range = max - min || 1;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - ((v - min) / range) * h}`).join(' ');
  const lx = w, ly = h - ((data[data.length - 1] - min) / range) * h;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
      <polyline points={pts} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" opacity={0.7} />
      <circle cx={lx} cy={ly} r={2.5} fill={color} />
    </svg>
  );
}

// ─── LoadBar (compact horizontal bar) ────────────────────────────────────────
function LoadBar({ label, pct, color }: { label: string; pct: number; color: string }) {
  return (
    <div>
      <div className="flex justify-between mb-0.5">
        <span className="text-[10px] text-gray-500">{label}</span>
        <span className="text-[10px] font-bold font-mono" style={{ color }}>{pct}%</span>
      </div>
      <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all" style={{ width:`${pct}%`, background: color }} />
      </div>
    </div>
  );
}

// ─── Server Card ─────────────────────────────────────────────────────────────
function ServerCard({ srv, tick }: { srv: SrvDef; tick: number }) {
  const spark = SP[srv.sk];
  const cpu  = lv(srv.cpuPct,  tick, 0);
  const ram  = lv(srv.ramPct,  tick, 4);
  const gpu  = lv(srv.gpuPct,  tick, 8);
  const vram = lv(srv.vramPct, tick, 12);
  const temp = lv(srv.tempC,   tick, 16, 0, 110);
  const fps  = lvf(srv.fps, tick, 3);

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden">
      {/* Card header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800 bg-gray-950">
        <div className="flex items-center gap-2.5">
          <div className="w-2 h-2 rounded-full bg-green-500" />
          <div>
            <div className="font-bold text-white font-mono text-sm">{srv.name}</div>
            <div className="text-[10px] text-gray-500">{srv.ip} · {srv.gpuModel} ×{srv.gpuCount} · {srv.vramGB}GB VRAM</div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] text-gray-600 font-mono">UPTIME</div>
          <div className="text-xs text-green-400 font-mono font-bold">{srv.uptime}</div>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* Gauge row */}
        <div className="flex items-end justify-around">
          <CircleGauge val={cpu}  label="CPU"  color="#3b82f6" warn={70} crit={90} />
          <CircleGauge val={ram}  label="RAM"  color="#8b5cf6" warn={75} crit={90} />
          <CircleGauge val={gpu}  label="GPU"  color="#f59e0b" warn={80} crit={95} />
          <CircleGauge val={vram} label="VRAM" color="#06b6d4" warn={75} crit={90} />
          <CircleGauge val={temp} max={110} label="TEMP" color="#f97316" warn={75} crit={88} unit="°" />
        </div>

        {/* Sparklines row */}
        <div className="grid grid-cols-5 gap-2 px-1">
          {([
            { data: spark.cpu,  color:'#3b82f6' },
            { data: spark.ram,  color:'#8b5cf6' },
            { data: spark.gpu,  color:'#f59e0b' },
            { data: spark.vram, color:'#06b6d4' },
            { data: spark.temp, color:'#f97316' },
          ] as const).map(({ data, color }, i) => (
            <div key={i} className="flex justify-center">
              <Sparkline data={data} color={color} w={60} h={20} />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-5 gap-2 px-1">
          {['30m trend','30m trend','30m trend','30m trend','30m trend'].map((t,i) => (
            <div key={i} className="text-center text-[9px] text-gray-700">{t}</div>
          ))}
        </div>

        {/* Per-GPU breakdown */}
        <div className="grid grid-cols-2 gap-3">
          {srv.gpus.map(g => (
            <div key={g.id} className="bg-gray-800/60 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-gray-400 font-mono">GPU-{g.id}</span>
                <span className="text-[10px] text-orange-400 font-mono">{g.temp}°C</span>
              </div>
              <LoadBar label="Load" pct={lv(g.load, tick, g.id * 5)} color={lv(g.load, tick, g.id*5) >= 90 ? '#ef4444' : '#f59e0b'} />
              <LoadBar label="VRAM" pct={lv(g.vram, tick, g.id * 7)} color="#06b6d4" />
              <div className="flex flex-wrap gap-1 pt-0.5">
                {g.models.map(m => (
                  <span key={m} className="px-1.5 py-0.5 bg-blue-900/30 border border-blue-800/40 text-blue-400 rounded text-[9px] font-mono">{m}</span>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer stats */}
        <div className="grid grid-cols-3 gap-3 pt-1">
          {[
            { icon: Camera,    label: 'Cameras',  value: String(srv.camerasActive),  color:'text-blue-400' },
            { icon: Activity,  label: 'FPS',      value: String(fps),                color:'text-green-400' },
            { icon: HardDrive, label: 'Disk',     value: `${srv.diskPct}%`,          color: metricTextClass(srv.diskPct,70,90) },
          ].map(({ icon: Icon, label, value, color }) => (
            <div key={label} className="bg-gray-800/50 rounded-lg p-2.5 text-center">
              <Icon className="w-3.5 h-3.5 text-gray-500 mx-auto mb-1" />
              <div className={`text-sm font-black font-mono ${color}`}>{value}</div>
              <div className="text-[9px] text-gray-600 mt-0.5">{label}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Switch Card ─────────────────────────────────────────────────────────────
function SwitchCard({ sw, tick }: { sw: SwDef; tick: number }) {
  const st = SW_STATUS[sw.status];
  const portPct = Math.round((sw.used / sw.ports) * 100);
  const latency = sw.status === 'degraded'
    ? +(sw.latency + F[tick % F.length] * 0.05).toFixed(2)
    : +(sw.latency + F[(tick + 3) % F.length] * 0.01).toFixed(2);
  const bw = sw.bwMbps + F[(tick + 7) % F.length] * 2;

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${st.dot}`} />
          <span className="font-bold text-white text-sm font-mono">{sw.name}</span>
        </div>
        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${st.badge}`}>{st.label}</span>
      </div>

      <div className="space-y-2 text-xs mb-3">
        {[
          { k:'IP Address', v: sw.ip },
          { k:'VLAN',       v: sw.vlan },
          { k:'Uptime',     v: sw.uptime },
          { k:'Latency',    v: `${latency} ms`, col: latency > 1 ? 'text-yellow-400' : 'text-green-400' },
          { k:'Bandwidth',  v: `${bw} Mbps`,    col: 'text-blue-400' },
        ].map(({ k, v, col }) => (
          <div key={k} className="flex justify-between">
            <span className="text-gray-500">{k}</span>
            <span className={`font-mono ${col ?? 'text-gray-300'}`}>{v}</span>
          </div>
        ))}
      </div>

      {/* Port utilisation */}
      <div>
        <div className="flex justify-between mb-1">
          <span className="text-[10px] text-gray-500">Port Utilisation</span>
          <span className="text-[10px] font-bold text-gray-300 font-mono">{sw.used}/{sw.ports} ports</span>
        </div>
        <div className="h-2.5 bg-gray-800 rounded-full overflow-hidden">
          <div className="h-full rounded-full transition-all" style={{ width:`${portPct}%`, background: portPct > 80 ? '#ef4444' : '#14b8a6' }} />
        </div>
        <div className="text-[9px] text-gray-600 mt-0.5">{portPct}% active</div>
      </div>
    </div>
  );
}

// ─── Storage Card ─────────────────────────────────────────────────────────────
function StorageCard({ nas, tick }: { nas: NasDef; tick: number }) {
  const usedPct = Math.round((nas.usedTB / nas.totalTB) * 100);
  const read  = nas.readMBs  + F[(tick + 2) % F.length] * 8;
  const write = nas.writeMBs + F[(tick + 9) % F.length] * 5;
  const st = SW_STATUS[nas.status];

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${st.dot}`} />
          <span className="font-bold text-white text-sm font-mono">{nas.name}</span>
        </div>
        <span className="text-[10px] text-gray-500 font-mono">{nas.ip}</span>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-3 text-xs">
        {[
          { k:'Capacity', v:`${nas.totalTB} TB` },
          { k:'RAID',     v: nas.raid },
          { k:'Uptime',   v: nas.uptime },
          { k:'Used',     v:`${nas.usedTB} TB`, col: metricTextClass(usedPct,75,90) },
        ].map(({ k, v, col }) => (
          <div key={k}>
            <div className="text-gray-500 text-[10px]">{k}</div>
            <div className={`font-mono font-bold ${col ?? 'text-gray-300'}`}>{v}</div>
          </div>
        ))}
      </div>

      {/* Used bar */}
      <div className="mb-3">
        <div className="flex justify-between mb-1">
          <span className="text-[10px] text-gray-500">Storage Used</span>
          <span className={`text-[10px] font-bold font-mono ${metricTextClass(usedPct,75,90)}`}>{usedPct}%</span>
        </div>
        <div className="h-2 bg-gray-800 rounded-full overflow-hidden">
          <div className="h-full rounded-full transition-all" style={{ width:`${usedPct}%`, background: usedPct > 90 ? '#ef4444' : usedPct > 75 ? '#f59e0b' : '#3b82f6' }} />
        </div>
      </div>

      {/* I/O */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="bg-gray-800/60 rounded-lg p-2 text-center">
          <div className="text-[9px] text-gray-500 mb-0.5">READ</div>
          <div className="text-green-400 font-black font-mono text-sm">{read}</div>
          <div className="text-[9px] text-gray-600">MB/s</div>
        </div>
        <div className="bg-gray-800/60 rounded-lg p-2 text-center">
          <div className="text-[9px] text-gray-500 mb-0.5">WRITE</div>
          <div className="text-blue-400 font-black font-mono text-sm">{write}</div>
          <div className="text-[9px] text-gray-600">MB/s</div>
        </div>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export function SystemHealth() {
  const [tick, setTick]   = useState(0);
  const [clock, setClock] = useState(new Date());

  useEffect(() => {
    const t1 = setInterval(() => setTick(v => v + 1), 2500);
    const t2 = setInterval(() => setClock(new Date()), 1000);
    return () => { clearInterval(t1); clearInterval(t2); };
  }, []);

  // Aggregated KPIs
  const allSrvOnline = SERVERS.length;
  const avgGpu   = Math.round(SERVERS.reduce((s, r) => s + r.gpuPct, 0) / SERVERS.length);
  const totalCams = CAM_ROWS.length;
  const onlineCams = CAM_ROWS.filter(c => c.status === 'online' || c.status === 'critical').length;
  const critCams  = CAM_ROWS.filter(c => c.status === 'critical').length;
  const alerts    = SWITCHES.filter(s => s.status === 'degraded').length + critCams;

  return (
    <div className="flex-1 flex flex-col bg-gray-950 overflow-hidden">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="shrink-0 h-12 flex items-center justify-between px-5 border-b border-gray-800 bg-gray-900/80">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 px-2 py-0.5 bg-green-500/10 border border-green-800/50 rounded-full">
            <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
            <span className="text-[10px] font-black text-green-400 tracking-widest">LIVE</span>
          </div>
          <Server className="w-4 h-4 text-blue-400" />
          <span className="font-bold text-white text-sm">Hardware Monitor</span>
          <span className="text-gray-600 text-xs hidden lg:block">— BPCL Bina Refinery Infrastructure</span>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono">
          {alerts > 0 && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-red-900/30 border border-red-700/50 rounded-lg">
              <AlertTriangle className="w-3.5 h-3.5 text-red-400 animate-pulse" />
              <span className="text-red-300 font-bold">{alerts} ALERT{alerts > 1 ? 'S' : ''}</span>
            </div>
          )}
          <div className="flex items-center gap-1.5 text-gray-400">
            <Clock className="w-3.5 h-3.5" />
            <span className="tabular-nums font-bold">{clock.toLocaleTimeString('en-IN',{hour12:false})} IST</span>
          </div>
        </div>
      </div>

      {/* ── Scrollable body ─────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto p-5 space-y-6">

        {/* ── KPI summary ──────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { icon: Server,        label:'VPU Servers',    value:`${allSrvOnline}/${SERVERS.length}`, sub:'All Online',      color:'text-green-400', bg:'bg-green-500/10 border-green-800/40' },
            { icon: Zap,           label:'Avg GPU Load',   value:`${avgGpu}%`,         sub:'Across 8 GPUs',   color:'text-amber-400',  bg:'bg-amber-500/10 border-amber-800/40' },
            { icon: Camera,        label:'Camera Fleet',   value:`${onlineCams}/${totalCams}`, sub:'Online', color:'text-blue-400',   bg:'bg-blue-500/10 border-blue-800/40' },
            { icon: AlertTriangle, label:'Active Alerts',  value:String(alerts),       sub: alerts > 0 ? 'Action required' : 'All clear', color: alerts > 0 ? 'text-red-400' : 'text-green-400', bg: alerts > 0 ? 'bg-red-500/10 border-red-800/40' : 'bg-green-500/10 border-green-800/40' },
          ].map(({ icon: Icon, label, value, sub, color, bg }) => (
            <div key={label} className={`rounded-xl border p-4 ${bg} bg-gray-900`}>
              <div className="flex items-center gap-2 mb-2">
                <Icon className={`w-4 h-4 ${color}`} />
                <span className="text-xs text-gray-500">{label}</span>
              </div>
              <div className={`text-2xl font-black ${color} font-mono`}>{value}</div>
              <div className="text-[10px] text-gray-600 mt-0.5">{sub}</div>
            </div>
          ))}
        </div>

        {/* ── Inference Servers ─────────────────────────────────────────────── */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Zap className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-bold text-white">Inference VPU Servers</h2>
            <span className="px-2 py-0.5 bg-gray-800 rounded text-[10px] text-gray-500 font-mono">{SERVERS.length} servers · 8× NVIDIA T4 GPUs</span>
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {SERVERS.map(srv => <ServerCard key={srv.id} srv={srv} tick={tick} />)}
          </div>
        </div>

        {/* ── Network Switches ──────────────────────────────────────────────── */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Network className="w-4 h-4 text-teal-400" />
            <h2 className="text-sm font-bold text-white">Network Switches</h2>
            {SWITCHES.some(s => s.status === 'degraded') && (
              <span className="px-2 py-0.5 bg-yellow-900/30 border border-yellow-700/40 rounded text-[10px] text-yellow-300 font-bold">1 DEGRADED</span>
            )}
          </div>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
            {SWITCHES.map(sw => <SwitchCard key={sw.id} sw={sw} tick={tick} />)}
          </div>
        </div>

        {/* ── Storage ───────────────────────────────────────────────────────── */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Database className="w-4 h-4 text-blue-400" />
            <h2 className="text-sm font-bold text-white">Storage Nodes</h2>
            <span className="px-2 py-0.5 bg-gray-800 rounded text-[10px] text-gray-500 font-mono">240 TB total · RAID-6 protected</span>
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {STORAGE.map(nas => <StorageCard key={nas.id} nas={nas} tick={tick} />)}
          </div>
        </div>

        {/* ── Camera Fleet Table ────────────────────────────────────────────── */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Camera className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-bold text-white">Camera Fleet</h2>
            {/* Status distribution bar */}
            <div className="flex items-center gap-1 ml-2">
              {(['online','degraded','offline','critical'] as const).map(s => {
                const cnt = CAM_ROWS.filter(c => c.status === s).length;
                if (!cnt) return null;
                const colors: Record<string,string> = { online:'bg-green-500', degraded:'bg-yellow-500', offline:'bg-gray-600', critical:'bg-red-500' };
                return (
                  <div key={s} className="flex items-center gap-1">
                    <div className={`w-2 h-2 rounded-full ${colors[s]}`} />
                    <span className="text-[10px] text-gray-500">{cnt} {s}</span>
                    <span className="text-gray-700 mx-0.5">·</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-gray-800/80">
                  <tr>
                    {['Camera','Zone','Area','Status','FPS','Use Cases','Last Seen'].map(h => (
                      <th key={h} className="px-4 py-2.5 text-left text-[10px] font-bold text-gray-500 uppercase tracking-wider">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800/60">
                  {CAM_ROWS.map((cam, i) => {
                    const cs = CAM_STATUS[cam.status];
                    return (
                      <tr key={i} className="hover:bg-gray-800/40 transition-colors">
                        <td className="px-4 py-2.5 font-mono font-bold text-white">{cam.name}</td>
                        <td className="px-4 py-2.5 text-gray-400">{cam.zone}</td>
                        <td className="px-4 py-2.5 text-gray-500">{cam.area}</td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${cs.dot}`} />
                            <span className={`font-bold ${cs.text}`}>{cam.status.toUpperCase()}</span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-gray-300">{cam.fps > 0 ? cam.fps : '—'}</td>
                        <td className="px-4 py-2.5">
                          <div className="flex gap-1 flex-wrap">
                            {cam.usecases.map(u => (
                              <span key={u} className="px-1.5 py-0.5 bg-blue-900/30 border border-blue-800/40 text-blue-400 rounded text-[9px] font-bold">{u}</span>
                            ))}
                          </div>
                        </td>
                        <td className={`px-4 py-2.5 font-mono ${cam.status === 'offline' ? 'text-red-400' : 'text-green-400'}`}>{cam.lastSeen}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
