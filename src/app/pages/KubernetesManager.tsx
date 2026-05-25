import { useState, useEffect, useRef, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Layers, Server, Plus, RefreshCw, Terminal, Play, Trash2,
  CheckCircle, XCircle, AlertCircle, Loader2, ChevronDown,
  ChevronRight, Download, Globe, Box, ArrowRight, X, Eye, EyeOff,
  Cpu, HardDrive, Wifi, MemoryStick,
} from 'lucide-react';
import {
  serversApi, clustersApi, provisionApi,
  openProvisionSocket, openTerminalSocket,
  type Server as K8sServer,
  type Cluster, type SSHTestResult, type NodeAssignment,
} from '../lib/k8sApi';

// ── Colour helpers ────────────────────────────────────────────────────────────

const STATUS_DOT: Record<string, string> = {
  running: 'bg-emerald-400', online: 'bg-emerald-400',
  pending: 'bg-yellow-400', provisioning: 'bg-blue-400 animate-pulse',
  degraded: 'bg-orange-400', error: 'bg-red-400',
  failed: 'bg-red-400', offline: 'bg-red-400',
  completed: 'bg-emerald-400', unknown: 'bg-slate-500',
  maintenance: 'bg-orange-400',
};
const STATUS_COLOR: Record<string, string> = {
  running: 'text-emerald-400', online: 'text-emerald-400',
  pending: 'text-yellow-400', provisioning: 'text-blue-400',
  degraded: 'text-orange-400', error: 'text-red-400',
  failed: 'text-red-400', offline: 'text-red-400',
  completed: 'text-emerald-400', unknown: 'text-slate-400',
  maintenance: 'text-orange-400',
};
const ROLE_COLOR: Record<string, string> = {
  'control-plane': 'bg-violet-500/20 text-violet-300 border-violet-500/30',
  worker: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  'gpu-worker': 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  infra: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`flex items-center gap-1.5 text-xs font-medium ${STATUS_COLOR[status] ?? 'text-slate-400'}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[status] ?? 'bg-slate-500'}`} />
      {status}
    </span>
  );
}

function RolePill({ role }: { role: string }) {
  return (
    <span className={`text-[10px] px-1.5 py-0.5 rounded border font-mono ${ROLE_COLOR[role] ?? 'bg-slate-700 text-slate-300 border-slate-600'}`}>
      {role}
    </span>
  );
}

// ── SSH Test Result Panel ─────────────────────────────────────────────────────

function SSHResultPanel({ result }: { result: SSHTestResult }) {
  const rows: [string, string][] = [
    ['Connected', result.connected ? '✓ Yes' : '✗ No'],
    ['Latency', result.latency_ms != null ? `${result.latency_ms} ms` : '—'],
    ['Hostname', result.hostname ?? '—'],
    ['OS', result.os ?? '—'],
    ['Kernel', result.kernel_version ?? '—'],
    ['CPU Cores', result.cpu_cores != null ? String(result.cpu_cores) : '—'],
    ['RAM', result.ram_gb != null ? `${result.ram_gb} GB` : '—'],
    ['Disk', result.disk_gb != null ? `${result.disk_gb} GB` : '—'],
    ['GPU', result.gpu ?? 'None'],
    ['containerd', result.containerd_installed ? '✓ Installed' : '✗ Not found'],
    ['K8s binaries', result.k8s_installed ? '⚠ Already installed' : '✓ Clean'],
    ['Swap', result.swap_enabled ? '⚠ Enabled (will be disabled)' : '✓ Disabled'],
  ];
  return (
    <div className="mt-4 rounded-lg border border-slate-700 bg-slate-900/60 p-4 text-xs space-y-3">
      <div className={`flex items-center gap-2 font-semibold ${result.preflight_passed ? 'text-emerald-400' : 'text-red-400'}`}>
        {result.preflight_passed ? <CheckCircle size={14} /> : <XCircle size={14} />}
        {result.preflight_passed ? 'Preflight passed — ready to provision' : 'Preflight failed'}
      </div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-1">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between border-b border-slate-800 py-0.5">
            <span className="text-slate-400">{k}</span>
            <span className="text-slate-200 font-mono">{v}</span>
          </div>
        ))}
      </div>
      {result.errors.length > 0 && (
        <div className="space-y-1">
          {result.errors.map((e, i) => (
            <div key={i} className="flex items-start gap-1.5 text-red-400">
              <XCircle size={12} className="mt-0.5 shrink-0" />{e}
            </div>
          ))}
        </div>
      )}
      {result.warnings.length > 0 && (
        <div className="space-y-1">
          {result.warnings.map((w, i) => (
            <div key={i} className="flex items-start gap-1.5 text-yellow-400">
              <AlertCircle size={12} className="mt-0.5 shrink-0" />{w}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Register Server Modal ─────────────────────────────────────────────────────

interface RegisterServerModalProps {
  onClose: () => void;
  onCreated: (srv: K8sServer) => void;
}

function RegisterServerModal({ onClose, onCreated }: RegisterServerModalProps) {
  const [form, setForm] = useState({
    hostname: '', ip: '', ssh_port: '22', username: 'ubuntu',
    auth_type: 'key' as 'key' | 'password',
    ssh_key: '', password: '', environment: 'production', rack: '', tags: '',
  });
  const [showSecret, setShowSecret] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<SSHTestResult | null>(null);
  const [error, setError] = useState('');

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  async function handleTest() {
    setTesting(true); setTestResult(null); setError('');
    try {
      const result = await serversApi.testSSH({
        ip: form.ip,
        ssh_port: Number(form.ssh_port),
        username: form.username,
        auth_type: form.auth_type,
        ssh_key: form.auth_type === 'key' ? form.ssh_key : undefined,
        password: form.auth_type === 'password' ? form.password : undefined,
      });
      setTestResult(result);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setTesting(false);
    }
  }

  async function handleSave() {
    if (!form.hostname || !form.ip) { setError('Hostname and IP are required'); return; }
    setSaving(true); setError('');
    try {
      const srv = await serversApi.create({
        hostname: form.hostname,
        ip: form.ip,
        ssh_port: Number(form.ssh_port),
        username: form.username,
        auth_type: form.auth_type,
        ssh_key: form.auth_type === 'key' ? form.ssh_key : undefined,
        password: form.auth_type === 'password' ? form.password : undefined,
        environment: form.environment,
        rack: form.rack || undefined,
        tags: form.tags || undefined,
      });
      onCreated(srv);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  const inp = 'w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500';
  const lbl = 'block text-xs text-slate-400 mb-1';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Server size={16} />Register Server
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white"><X size={18} /></button>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div><label className={lbl}>Hostname *</label>
              <input className={inp} placeholder="node-01.internal" value={form.hostname} onChange={e => set('hostname', e.target.value)} /></div>
            <div><label className={lbl}>IP Address *</label>
              <input className={inp} placeholder="192.168.1.10" value={form.ip} onChange={e => set('ip', e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div><label className={lbl}>SSH Port</label>
              <input className={inp} type="number" value={form.ssh_port} onChange={e => set('ssh_port', e.target.value)} /></div>
            <div><label className={lbl}>Username</label>
              <input className={inp} value={form.username} onChange={e => set('username', e.target.value)} /></div>
            <div><label className={lbl}>Environment</label>
              <select className={inp} value={form.environment} onChange={e => set('environment', e.target.value)}>
                <option value="production">Production</option>
                <option value="staging">Staging</option>
                <option value="development">Development</option>
              </select></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={lbl}>Rack / Location</label>
              <input className={inp} placeholder="rack-A1" value={form.rack} onChange={e => set('rack', e.target.value)} /></div>
            <div><label className={lbl}>Tags (comma-separated)</label>
              <input className={inp} placeholder="gpu,storage" value={form.tags} onChange={e => set('tags', e.target.value)} /></div>
          </div>

          <div>
            <label className={lbl}>Authentication</label>
            <div className="flex gap-2 mb-3">
              {(['key', 'password'] as const).map(t => (
                <button key={t} onClick={() => set('auth_type', t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${form.auth_type === t ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-500'}`}>
                  {t === 'key' ? 'SSH Key (PEM)' : 'Password'}
                </button>
              ))}
            </div>
            {form.auth_type === 'key' ? (
              <div>
                <label className={lbl}>Private Key (PEM)</label>
                <textarea
                  className={`${inp} font-mono text-xs h-28 resize-none`}
                  placeholder={'-----BEGIN RSA PRIVATE KEY-----\n...'}
                  value={form.ssh_key}
                  onChange={e => set('ssh_key', e.target.value)}
                />
              </div>
            ) : (
              <div>
                <label className={lbl}>Password</label>
                <div className="relative">
                  <input
                    className={`${inp} pr-10`}
                    type={showSecret ? 'text' : 'password'}
                    value={form.password}
                    onChange={e => set('password', e.target.value)}
                  />
                  <button onClick={() => setShowSecret(s => !s)} className="absolute right-3 top-2.5 text-slate-400">
                    {showSecret ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>
            )}
          </div>

          {testResult && <SSHResultPanel result={testResult} />}
          {error && <div className="text-xs text-red-400 bg-red-400/10 rounded-lg px-3 py-2">{error}</div>}
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-700">
          <button onClick={handleTest} disabled={!form.ip || testing}
            className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white text-sm rounded-lg disabled:opacity-50 transition-colors">
            {testing ? <Loader2 size={14} className="animate-spin" /> : <Wifi size={14} />}
            Test Connection
          </button>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-4 py-2 text-sm text-slate-400 hover:text-white rounded-lg transition-colors">Cancel</button>
            <button onClick={handleSave} disabled={saving}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-lg disabled:opacity-50 transition-colors">
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              Register Server
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

// ── Cluster Wizard ────────────────────────────────────────────────────────────

interface ClusterWizardProps {
  servers: K8sServer[];
  onClose: () => void;
  onCreated: (cluster: Cluster) => void;
}

const WIZARD_STEPS = ['Metadata', 'Topology', 'Assign Nodes', 'Network', 'Add-ons', 'Review'];

function ClusterWizard({ servers, onClose, onCreated }: ClusterWizardProps) {
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    name: '', description: '', engine: 'rke2' as 'rke2' | 'kubeadm' | 'k3s',
    topology: 'ha' as 'single' | 'multi' | 'ha' | 'gpu' | 'edge',
    environment: 'production', business_unit: '', owner: '',
    ha_proxy: true, ha_vip: '',
    pod_cidr: '10.244.0.0/16', service_cidr: '10.96.0.0/12',
    dns_domain: 'cluster.local', mtu: '1500', http_proxy: '',
    cni: 'calico' as 'calico' | 'cilium' | 'flannel',
    ingress: 'nginx' as 'nginx' | 'traefik',
    addons: [] as string[],
    assignments: [] as NodeAssignment[],
  });

  const set = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }));
  const availableServers = servers.filter(s => !s.cluster_id);

  function assignRole(serverId: string, role: string) {
    setForm(f => {
      const rest = f.assignments.filter(a => a.server_id !== serverId);
      if (!role) return { ...f, assignments: rest };
      return { ...f, assignments: [...rest, { server_id: serverId, role: role as any }] };
    });
  }

  function getRoleFor(serverId: string) {
    return form.assignments.find(a => a.server_id === serverId)?.role ?? '';
  }

  async function handleCreate() {
    setSaving(true); setError('');
    try {
      const cluster = await clustersApi.create({
        name: form.name,
        description: form.description || undefined,
        engine: form.engine,
        topology: form.topology,
        environment: form.environment,
        business_unit: form.business_unit || undefined,
        owner: form.owner || undefined,
        ha_proxy: form.ha_proxy,
        ha_vip: form.ha_vip || undefined,
        pod_cidr: form.pod_cidr,
        service_cidr: form.service_cidr,
        dns_domain: form.dns_domain,
        mtu: Number(form.mtu),
        http_proxy: form.http_proxy || undefined,
        cni: form.cni,
        ingress: form.ingress,
        addons: form.addons.length ? JSON.stringify(form.addons) : undefined,
        node_assignments: form.assignments,
      });
      onCreated(cluster);
    } catch (e: any) {
      setError(e.message);
      setSaving(false);
    }
  }

  const inp = 'w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500';
  const lbl = 'block text-xs text-slate-400 mb-1';

  const stepContent = [
    // 0 — Metadata
    <div key="meta" className="space-y-4">
      <div><label className={lbl}>Cluster Name *</label>
        <input className={inp} placeholder="prod-cluster-01" value={form.name} onChange={e => set('name', e.target.value)} /></div>
      <div><label className={lbl}>Description</label>
        <input className={inp} placeholder="Production workload cluster" value={form.description} onChange={e => set('description', e.target.value)} /></div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className={lbl}>Business Unit</label>
          <input className={inp} placeholder="Analytics" value={form.business_unit} onChange={e => set('business_unit', e.target.value)} /></div>
        <div><label className={lbl}>Owner</label>
          <input className={inp} placeholder="platform-team" value={form.owner} onChange={e => set('owner', e.target.value)} /></div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className={lbl}>Environment</label>
          <select className={inp} value={form.environment} onChange={e => set('environment', e.target.value)}>
            <option value="production">Production</option>
            <option value="staging">Staging</option>
            <option value="development">Development</option>
          </select></div>
        <div><label className={lbl}>Engine</label>
          <select className={inp} value={form.engine} onChange={e => set('engine', e.target.value)}>
            <option value="rke2">RKE2 (Rancher)</option>
            <option value="kubeadm">kubeadm (vanilla)</option>
            <option value="k3s">K3s (lightweight)</option>
          </select></div>
      </div>
    </div>,

    // 1 — Topology
    <div key="topo" className="space-y-4">
      <div><label className={lbl}>Topology</label>
        <div className="grid grid-cols-3 gap-2">
          {(['single', 'multi', 'ha', 'gpu', 'edge'] as const).map(t => (
            <button key={t} onClick={() => set('topology', t)}
              className={`p-3 rounded-lg border text-xs font-medium transition-colors ${form.topology === t ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-500'}`}>
              {t.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <input type="checkbox" id="ha_proxy" checked={form.ha_proxy} onChange={e => set('ha_proxy', e.target.checked)} className="accent-blue-500" />
        <label htmlFor="ha_proxy" className="text-sm text-slate-300">Enable HA proxy / load balancer</label>
      </div>
      {form.ha_proxy && (
        <div><label className={lbl}>HA Virtual IP (optional)</label>
          <input className={inp} placeholder="192.168.1.100" value={form.ha_vip} onChange={e => set('ha_vip', e.target.value)} /></div>
      )}
    </div>,

    // 2 — Assign nodes
    <div key="nodes" className="space-y-2">
      {availableServers.length === 0 && (
        <p className="text-sm text-slate-400 text-center py-4">No unassigned servers. Register servers first.</p>
      )}
      {availableServers.map(srv => (
        <div key={srv.id} className="flex items-center justify-between bg-slate-800 rounded-lg px-4 py-3">
          <div>
            <div className="text-sm font-medium text-white">{srv.hostname}</div>
            <div className="text-xs text-slate-400">{srv.ip} · {srv.cpu_cores ?? '?'}c / {srv.ram_gb ?? '?'}GB</div>
          </div>
          <select
            className="bg-slate-700 border border-slate-600 rounded-lg px-2 py-1 text-xs text-slate-200"
            value={getRoleFor(srv.id)}
            onChange={e => assignRole(srv.id, e.target.value)}
          >
            <option value="">— no role —</option>
            <option value="control-plane">control-plane</option>
            <option value="worker">worker</option>
            <option value="gpu-worker">gpu-worker</option>
            <option value="infra">infra</option>
          </select>
        </div>
      ))}
    </div>,

    // 3 — Network
    <div key="net" className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div><label className={lbl}>Pod CIDR</label>
          <input className={inp} value={form.pod_cidr} onChange={e => set('pod_cidr', e.target.value)} /></div>
        <div><label className={lbl}>Service CIDR</label>
          <input className={inp} value={form.service_cidr} onChange={e => set('service_cidr', e.target.value)} /></div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className={lbl}>DNS Domain</label>
          <input className={inp} value={form.dns_domain} onChange={e => set('dns_domain', e.target.value)} /></div>
        <div><label className={lbl}>MTU</label>
          <input className={inp} type="number" value={form.mtu} onChange={e => set('mtu', e.target.value)} /></div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className={lbl}>CNI Plugin</label>
          <select className={inp} value={form.cni} onChange={e => set('cni', e.target.value)}>
            <option value="calico">Calico</option>
            <option value="cilium">Cilium</option>
            <option value="flannel">Flannel</option>
          </select></div>
        <div><label className={lbl}>Ingress Controller</label>
          <select className={inp} value={form.ingress} onChange={e => set('ingress', e.target.value)}>
            <option value="nginx">NGINX</option>
            <option value="traefik">Traefik</option>
          </select></div>
      </div>
      <div><label className={lbl}>HTTP Proxy (optional)</label>
        <input className={inp} placeholder="http://proxy.internal:3128" value={form.http_proxy} onChange={e => set('http_proxy', e.target.value)} /></div>
    </div>,

    // 4 — Add-ons
    <div key="addons" className="space-y-2">
      {['metrics-server', 'cert-manager', 'longhorn', 'prometheus-stack', 'gpu-operator', 'argo-cd'].map(addon => (
        <label key={addon} className="flex items-center gap-3 bg-slate-800 rounded-lg px-4 py-3 cursor-pointer hover:bg-slate-700/80">
          <input type="checkbox" className="accent-blue-500"
            checked={form.addons.includes(addon)}
            onChange={e => set('addons', e.target.checked ? [...form.addons, addon] : form.addons.filter(a => a !== addon))} />
          <span className="text-sm text-slate-200">{addon}</span>
        </label>
      ))}
    </div>,

    // 5 — Review
    <div key="review" className="space-y-3 text-sm">
      {([
        ['Name', form.name], ['Engine', form.engine], ['Topology', form.topology],
        ['Environment', form.environment], ['CNI', form.cni], ['Ingress', form.ingress],
        ['Pod CIDR', form.pod_cidr], ['Service CIDR', form.service_cidr],
        ['Nodes assigned', String(form.assignments.length)],
        ['Add-ons', form.addons.join(', ') || 'None'],
      ] as [string, string][]).map(([k, v]) => (
        <div key={k} className="flex justify-between border-b border-slate-800 pb-2">
          <span className="text-slate-400">{k}</span>
          <span className="text-slate-200 font-medium">{v}</span>
        </div>
      ))}
      {error && <div className="text-xs text-red-400 bg-red-400/10 rounded-lg px-3 py-2">{error}</div>}
    </div>,
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 20 }}
        className="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <h2 className="text-base font-semibold text-white flex items-center gap-2"><Layers size={16} />New Cluster</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white"><X size={18} /></button>
        </div>

        {/* Step indicator */}
        <div className="flex items-center gap-1 px-6 py-3 border-b border-slate-800 overflow-x-auto">
          {WIZARD_STEPS.map((s, i) => (
            <div key={s} className="flex items-center gap-1 shrink-0">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold ${i === step ? 'bg-blue-600 text-white' : i < step ? 'bg-emerald-600/30 text-emerald-400' : 'bg-slate-800 text-slate-500'}`}>
                {i < step ? '✓' : i + 1}
              </div>
              <span className={`text-[10px] hidden sm:block ${i === step ? 'text-blue-400' : 'text-slate-500'}`}>{s}</span>
              {i < WIZARD_STEPS.length - 1 && <div className="w-4 h-px bg-slate-700 mx-1" />}
            </div>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-6">{stepContent[step]}</div>

        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-700">
          <button onClick={() => setStep(s => s - 1)} disabled={step === 0}
            className="px-4 py-2 text-sm text-slate-400 hover:text-white disabled:opacity-30 transition-colors">Back</button>
          {step < WIZARD_STEPS.length - 1 ? (
            <button onClick={() => setStep(s => s + 1)} disabled={step === 0 && !form.name}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-lg disabled:opacity-50 transition-colors">
              Next <ArrowRight size={14} />
            </button>
          ) : (
            <button onClick={handleCreate} disabled={saving || !form.name}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm rounded-lg disabled:opacity-50 transition-colors">
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
              Create & Provision
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}

// ── Provision Log Modal ───────────────────────────────────────────────────────

const PROVISION_STEP_LABELS = [
  'Validate SSH', 'Install prerequisites', 'Configure kernel',
  'Disable swap', 'Install containerd', 'Install K8s binaries',
  'Initialize control plane', 'Join worker nodes', 'Install CNI',
  'Install Ingress', 'Install add-ons', 'Verify cluster',
];

interface ProvisionModalProps {
  jobId: string;
  onClose: () => void;
}

function ProvisionModal({ jobId, onClose }: ProvisionModalProps) {
  const [lines, setLines] = useState<string[]>([]);
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const [success, setSuccess] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ws = openProvisionSocket(jobId, msg => {
      if (msg.log && msg.log !== 'DONE') setLines(l => [...l, msg.log!]);
      if (msg.step != null) setStep(msg.step);
      if (msg.done) { setDone(true); setSuccess(msg.success ?? false); }
    });
    return () => ws.close();
  }, [jobId]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [lines]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <h2 className="text-base font-semibold text-white">
            {done
              ? (success ? '✓ Provisioning complete' : '✗ Provisioning failed')
              : 'Provisioning cluster…'}
          </h2>
          {done && <button onClick={onClose} className="text-slate-400 hover:text-white"><X size={18} /></button>}
        </div>

        {/* Steps */}
        <div className="grid grid-cols-4 gap-1.5 p-4 border-b border-slate-800">
          {PROVISION_STEP_LABELS.map((label, i) => (
            <div key={label} className={`flex items-center gap-1.5 text-[10px] rounded px-2 py-1 ${i < step ? 'text-emerald-400' : i === step ? 'text-blue-400' : 'text-slate-600'}`}>
              {i < step
                ? <CheckCircle size={10} />
                : i === step
                ? <Loader2 size={10} className="animate-spin" />
                : <div className="w-2.5 h-2.5 rounded-full border border-current opacity-40" />}
              {label}
            </div>
          ))}
        </div>

        {/* Log output */}
        <div ref={logRef} className="flex-1 overflow-y-auto p-4 font-mono text-xs text-slate-300 bg-black/40 space-y-0.5">
          {lines.map((line, i) => (
            <div key={i} className={
              line.includes('ERROR') || line.includes('FAIL') ? 'text-red-400' :
              line.includes('✓') || line.includes('OK') ? 'text-emerald-400' : ''
            }>{line}</div>
          ))}
          {!done && <div className="text-blue-400 animate-pulse">▊</div>}
        </div>

        {done && (
          <div className="px-6 py-4 border-t border-slate-700 flex justify-end">
            <button onClick={onClose} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white text-sm rounded-lg">Close</button>
          </div>
        )}
      </motion.div>
    </div>
  );
}

// ── Terminal Modal ────────────────────────────────────────────────────────────

interface TerminalModalProps {
  cluster: Cluster;
  onClose: () => void;
}

function TerminalModal({ cluster, onClose }: TerminalModalProps) {
  const [lines, setLines] = useState<string[]>([`Connected to ${cluster.name}`, '']);
  const [input, setInput] = useState('');
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const termRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ws = openTerminalSocket(cluster.id);
    wsRef.current = ws;
    ws.onopen = () => setConnected(true);
    ws.onmessage = e => {
      setLines(l => [...l, ...e.data.split('\n')]);
      setTimeout(() => { if (termRef.current) termRef.current.scrollTop = termRef.current.scrollHeight; }, 50);
    };
    ws.onclose = () => setConnected(false);
    return () => ws.close();
  }, [cluster.id]);

  function sendCmd() {
    if (!input.trim() || !wsRef.current) return;
    setLines(l => [...l, `$ ${input}`]);
    wsRef.current.send(input + '\n');
    setInput('');
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-black border border-slate-700 rounded-2xl shadow-2xl w-full max-w-4xl h-[70vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800 bg-slate-900 rounded-t-2xl">
          <div className="flex items-center gap-2">
            <Terminal size={14} className="text-emerald-400" />
            <span className="text-xs font-mono text-slate-300">{cluster.name}</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded ${connected ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}`}>
              {connected ? 'connected' : 'disconnected'}
            </span>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-white"><X size={16} /></button>
        </div>
        <div ref={termRef} className="flex-1 overflow-y-auto p-4 font-mono text-xs text-slate-300 space-y-0.5">
          {lines.map((l, i) => (
            <div key={i} className={l.startsWith('$') ? 'text-yellow-400' : ''}>{l || ' '}</div>
          ))}
        </div>
        <div className="flex items-center gap-2 px-4 py-3 border-t border-slate-800">
          <span className="text-emerald-400 font-mono text-xs">$</span>
          <input
            className="flex-1 bg-transparent font-mono text-xs text-slate-200 outline-none"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && sendCmd()}
            placeholder="kubectl get nodes"
            autoFocus
          />
        </div>
      </motion.div>
    </div>
  );
}

// ── Servers Tab ───────────────────────────────────────────────────────────────

function ServersTab({ servers, loading, onRegister, onRefresh, onDelete, onPreflight }: {
  servers: K8sServer[];
  loading: boolean;
  onRegister: () => void;
  onRefresh: () => void;
  onDelete: (id: string) => void;
  onPreflight: () => void;
}) {
  const [filter, setFilter] = useState<'all' | 'available' | 'assigned'>('all');
  const [preflights, setPreflights] = useState<Record<string, SSHTestResult | 'loading'>>({});

  async function runPreflight(id: string) {
    setPreflights(p => ({ ...p, [id]: 'loading' }));
    try {
      const result = await serversApi.preflight(id);
      setPreflights(p => ({ ...p, [id]: result }));
      onPreflight();
    } catch {
      setPreflights(p => { const n = { ...p }; delete n[id]; return n; });
    }
  }

  const filtered = servers.filter(s =>
    filter === 'all' ? true : filter === 'available' ? !s.cluster_id : !!s.cluster_id
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex gap-1">
          {(['all', 'available', 'assigned'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-3 py-1.5 text-xs rounded-lg capitalize transition-colors ${filter === f ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'}`}>
              {f} ({f === 'all' ? servers.length : f === 'available' ? servers.filter(s => !s.cluster_id).length : servers.filter(s => !!s.cluster_id).length})
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button onClick={onRefresh} className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
          <button onClick={onRegister} className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs rounded-lg">
            <Plus size={12} />Register Server
          </button>
        </div>
      </div>

      {loading && <div className="text-center py-12 text-slate-500 text-sm">Loading…</div>}

      <div className="space-y-2">
        {filtered.map(srv => {
          const pf = preflights[srv.id];
          return (
            <div key={srv.id} className="bg-slate-800/60 border border-slate-700 rounded-xl p-4">
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-3">
                  <div className={`mt-0.5 w-2 h-2 rounded-full shrink-0 ${STATUS_DOT[srv.status] ?? 'bg-slate-500'}`} />
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-white">{srv.hostname}</span>
                      {srv.role && <RolePill role={srv.role} />}
                      <span className="text-xs text-slate-500 font-mono">{srv.ip}:{srv.ssh_port}</span>
                    </div>
                    <div className="flex gap-4 mt-1 text-xs text-slate-400 flex-wrap">
                      {srv.os && <span>{srv.os}</span>}
                      {srv.cpu_cores != null && <span className="flex items-center gap-1"><Cpu size={10} />{srv.cpu_cores}c</span>}
                      {srv.ram_gb != null && <span className="flex items-center gap-1"><MemoryStick size={10} />{srv.ram_gb}GB</span>}
                      {srv.disk_gb != null && <span className="flex items-center gap-1"><HardDrive size={10} />{srv.disk_gb}GB</span>}
                      {srv.gpu && <span className="text-emerald-400">GPU</span>}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => runPreflight(srv.id)} title="Run preflight"
                    className="p-1.5 text-slate-400 hover:text-blue-400 rounded-lg hover:bg-slate-700 transition-colors">
                    {pf === 'loading' ? <Loader2 size={14} className="animate-spin" /> : <Wifi size={14} />}
                  </button>
                  <button onClick={() => onDelete(srv.id)} title="Remove server"
                    className="p-1.5 text-slate-400 hover:text-red-400 rounded-lg hover:bg-slate-700 transition-colors">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              {pf && pf !== 'loading' && <SSHResultPanel result={pf} />}
            </div>
          );
        })}
        {!loading && filtered.length === 0 && (
          <div className="text-center py-12 text-slate-500 text-sm">
            {servers.length === 0 ? 'No servers registered. Click Register Server to add one.' : 'No servers match this filter.'}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Clusters Tab ──────────────────────────────────────────────────────────────

function ClustersTab({ clusters, servers, loading, onRefresh, onCreateCluster, onOpenTerminal, onProvision, onDelete }: {
  clusters: Cluster[];
  servers: K8sServer[];
  loading: boolean;
  onRefresh: () => void;
  onCreateCluster: () => void;
  onOpenTerminal: (c: Cluster) => void;
  onProvision: (c: Cluster) => void;
  onDelete: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-sm text-slate-400">{clusters.length} cluster{clusters.length !== 1 ? 's' : ''}</span>
        <div className="flex gap-2">
          <button onClick={onRefresh} className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
          <button onClick={onCreateCluster} className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs rounded-lg">
            <Plus size={12} />New Cluster
          </button>
        </div>
      </div>

      {loading && <div className="text-center py-12 text-slate-500 text-sm">Loading…</div>}

      <div className="space-y-3">
        {clusters.map(c => {
          const clusterServers = servers.filter(s => s.cluster_id === c.id);
          const isExpanded = expanded === c.id;
          return (
            <div key={c.id} className="bg-slate-800/60 border border-slate-700 rounded-xl overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 cursor-pointer hover:bg-slate-700/30"
                onClick={() => setExpanded(isExpanded ? null : c.id)}>
                <div className="flex items-center gap-3">
                  {isExpanded ? <ChevronDown size={14} className="text-slate-400" /> : <ChevronRight size={14} className="text-slate-400" />}
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-white">{c.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-400 font-mono">{c.engine}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-400">{c.topology}</span>
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">{c.environment} · {clusterServers.length} nodes · {c.cni}/{c.ingress}</div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={c.status} />
                  <div className="flex gap-1" onClick={e => e.stopPropagation()}>
                    {c.has_kubeconfig && (
                      <a href={clustersApi.kubeconfigUrl(c.id)} download title="Download kubeconfig"
                        className="p-1.5 text-slate-400 hover:text-blue-400 rounded-lg hover:bg-slate-700 transition-colors">
                        <Download size={14} />
                      </a>
                    )}
                    <button onClick={() => onOpenTerminal(c)} title="Open kubectl terminal"
                      className="p-1.5 text-slate-400 hover:text-emerald-400 rounded-lg hover:bg-slate-700 transition-colors">
                      <Terminal size={14} />
                    </button>
                    {(c.status === 'pending' || c.status === 'error') && (
                      <button onClick={() => onProvision(c)} title="Start provisioning"
                        className="p-1.5 text-slate-400 hover:text-blue-400 rounded-lg hover:bg-slate-700 transition-colors">
                        <Play size={14} />
                      </button>
                    )}
                    <button onClick={() => onDelete(c.id)} title="Delete cluster"
                      className="p-1.5 text-slate-400 hover:text-red-400 rounded-lg hover:bg-slate-700 transition-colors">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>

              {isExpanded && (
                <div className="border-t border-slate-700 px-5 py-4 bg-slate-900/40">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Nodes</p>
                  {clusterServers.length === 0
                    ? <p className="text-xs text-slate-500">No nodes assigned</p>
                    : (
                      <table className="w-full text-xs">
                        <thead><tr className="text-slate-500">
                          <th className="text-left pb-1">Node</th><th className="text-left pb-1">IP</th>
                          <th className="text-left pb-1">Role</th><th className="text-left pb-1">Status</th>
                          <th className="text-left pb-1">Resources</th>
                        </tr></thead>
                        <tbody className="divide-y divide-slate-800">
                          {clusterServers.map(s => (
                            <tr key={s.id} className="text-slate-300">
                              <td className="py-1.5 pr-4">{s.hostname}</td>
                              <td className="pr-4">{s.ip}</td>
                              <td className="pr-4">{s.role && <RolePill role={s.role} />}</td>
                              <td className="pr-4"><StatusBadge status={s.status} /></td>
                              <td className="text-slate-400">{s.cpu_cores}c / {s.ram_gb}GB{s.gpu ? ' / GPU' : ''}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  {c.description && <p className="text-xs text-slate-500 mt-3">{c.description}</p>}
                </div>
              )}
            </div>
          );
        })}
        {!loading && clusters.length === 0 && (
          <div className="text-center py-12 text-slate-500 text-sm">No clusters yet. Click New Cluster to create one.</div>
        )}
      </div>
    </div>
  );
}

// ── Overview Tab ──────────────────────────────────────────────────────────────

function OverviewTab({ clusters, servers }: { clusters: Cluster[]; servers: K8sServer[] }) {
  const running = clusters.filter(c => c.status === 'running').length;
  const provisioning = clusters.filter(c => c.status === 'provisioning').length;
  const online = servers.filter(s => s.status === 'online').length;
  const assigned = servers.filter(s => !!s.cluster_id).length;

  const kpis = [
    { label: 'Total Clusters', value: clusters.length, sub: `${running} running`, icon: Layers, color: 'text-blue-400' },
    { label: 'Provisioning', value: provisioning, sub: 'in progress', icon: Loader2, color: 'text-orange-400' },
    { label: 'Total Servers', value: servers.length, sub: `${online} online`, icon: Server, color: 'text-emerald-400' },
    { label: 'Assigned Nodes', value: assigned, sub: `${servers.length - assigned} available`, icon: Box, color: 'text-violet-400' },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map(k => (
          <div key={k.label} className="bg-slate-800/60 border border-slate-700 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-slate-400">{k.label}</span>
              <k.icon size={14} className={k.color} />
            </div>
            <div className="text-2xl font-bold text-white">{k.value}</div>
            <div className="text-xs text-slate-500 mt-0.5">{k.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-4">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-3">Clusters</h3>
          <div className="space-y-2">
            {clusters.slice(0, 6).map(c => (
              <div key={c.id} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-white">{c.name}</span>
                  <span className="text-[10px] text-slate-500 font-mono">{c.engine}</span>
                </div>
                <StatusBadge status={c.status} />
              </div>
            ))}
            {clusters.length === 0 && <p className="text-xs text-slate-500">No clusters</p>}
          </div>
        </div>
        <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-4">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-3">Servers</h3>
          <div className="space-y-2">
            {servers.slice(0, 6).map(s => (
              <div key={s.id} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-white">{s.hostname}</span>
                  {s.role && <RolePill role={s.role} />}
                </div>
                <StatusBadge status={s.status} />
              </div>
            ))}
            {servers.length === 0 && <p className="text-xs text-slate-500">No servers registered</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

type TabId = 'overview' | 'clusters' | 'servers';

const TABS: { id: TabId; label: string; icon: any }[] = [
  { id: 'overview', label: 'Overview', icon: Globe },
  { id: 'clusters', label: 'Clusters', icon: Layers },
  { id: 'servers', label: 'Servers', icon: Server },
];

export function KubernetesManager() {
  const [tab, setTab] = useState<TabId>('overview');
  const [servers, setServers] = useState<K8sServer[]>([]);
  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [loadingSrv, setLoadingSrv] = useState(false);
  const [loadingCls, setLoadingCls] = useState(false);

  const [showRegister, setShowRegister] = useState(false);
  const [showWizard, setShowWizard] = useState(false);
  const [terminalCluster, setTerminalCluster] = useState<Cluster | null>(null);
  const [provisionJob, setProvisionJob] = useState<string | null>(null);

  const fetchServers = useCallback(async () => {
    setLoadingSrv(true);
    try { setServers(await serversApi.list()); } catch { /* ignore */ } finally { setLoadingSrv(false); }
  }, []);

  const fetchClusters = useCallback(async () => {
    setLoadingCls(true);
    try { setClusters(await clustersApi.list()); } catch { /* ignore */ } finally { setLoadingCls(false); }
  }, []);

  useEffect(() => { fetchServers(); fetchClusters(); }, [fetchServers, fetchClusters]);

  async function handleProvision(cluster: Cluster) {
    try {
      const job = await provisionApi.start(cluster.id);
      setProvisionJob(job.id);
      fetchClusters();
    } catch (e: any) {
      alert(`Failed to start provisioning: ${e.message}`);
    }
  }

  async function handleDeleteServer(id: string) {
    if (!confirm('Remove this server from the inventory?')) return;
    try { await serversApi.delete(id); setServers(s => s.filter(x => x.id !== id)); } catch (e: any) { alert(e.message); }
  }

  async function handleDeleteCluster(id: string) {
    if (!confirm('Delete this cluster? Assigned servers will be unassigned but NOT wiped.')) return;
    try {
      await clustersApi.delete(id);
      setClusters(c => c.filter(x => x.id !== id));
      fetchServers();
    } catch (e: any) { alert(e.message); }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center">
            <Layers size={16} className="text-blue-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Kubernetes Manager</h1>
            <p className="text-xs text-slate-400">On-prem cluster lifecycle · RKE2 / kubeadm / K3s</p>
          </div>
        </div>
        <button onClick={() => { fetchServers(); fetchClusters(); }}
          className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors">
          <RefreshCw size={15} />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-slate-900/60 rounded-xl p-1 w-fit border border-slate-800">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === t.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}>
            <t.icon size={14} />{t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
          {tab === 'overview' && <OverviewTab clusters={clusters} servers={servers} />}
          {tab === 'clusters' && (
            <ClustersTab
              clusters={clusters} servers={servers} loading={loadingCls}
              onRefresh={fetchClusters}
              onCreateCluster={() => setShowWizard(true)}
              onOpenTerminal={setTerminalCluster}
              onProvision={handleProvision}
              onDelete={handleDeleteCluster}
            />
          )}
          {tab === 'servers' && (
            <ServersTab
              servers={servers} loading={loadingSrv}
              onRegister={() => setShowRegister(true)}
              onRefresh={fetchServers}
              onDelete={handleDeleteServer}
              onPreflight={fetchServers}
            />
          )}
        </motion.div>
      </AnimatePresence>

      {/* Modals */}
      <AnimatePresence>
        {showRegister && (
          <RegisterServerModal
            onClose={() => setShowRegister(false)}
            onCreated={srv => { setServers(s => [srv, ...s]); setShowRegister(false); }}
          />
        )}
        {showWizard && (
          <ClusterWizard
            servers={servers}
            onClose={() => setShowWizard(false)}
            onCreated={cluster => {
              setClusters(c => [cluster, ...c]);
              setShowWizard(false);
              handleProvision(cluster);
            }}
          />
        )}
        {terminalCluster && (
          <TerminalModal cluster={terminalCluster} onClose={() => setTerminalCluster(null)} />
        )}
        {provisionJob && (
          <ProvisionModal
            jobId={provisionJob}
            onClose={() => { setProvisionJob(null); fetchClusters(); fetchServers(); }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
