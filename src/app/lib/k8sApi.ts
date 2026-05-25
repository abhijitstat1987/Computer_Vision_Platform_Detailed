/**
 * Typed API client for the k8s-manager service (port 5002, proxied via /k8s-api).
 */

const BASE = '/k8s-api';

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail ?? `HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

// ── Types ──────────────────────────────────────────────────────────────────

export interface Server {
  id: string;
  hostname: string;
  ip: string;
  ssh_port: number;
  username: string;
  auth_type: 'key' | 'password';
  os: string | null;
  cpu_cores: number | null;
  ram_gb: number | null;
  disk_gb: number | null;
  gpu: string | null;
  status: 'online' | 'offline' | 'maintenance' | 'unknown';
  ssh_reachable: boolean;
  last_seen_at: string | null;
  role: 'control-plane' | 'worker' | 'gpu-worker' | 'infra' | null;
  cluster_id: string | null;
  environment: string;
  rack: string | null;
  tags: string | null;
  created_at: string;
}

export interface ServerCreate {
  hostname: string;
  ip: string;
  ssh_port?: number;
  username?: string;
  auth_type: 'key' | 'password';
  ssh_key?: string;
  password?: string;
  environment?: string;
  rack?: string;
  tags?: string;
}

export interface SSHTestRequest {
  ip: string;
  ssh_port?: number;
  username?: string;
  auth_type: 'key' | 'password';
  ssh_key?: string;
  password?: string;
}

export interface SSHTestResult {
  connected: boolean;
  latency_ms: number | null;
  hostname: string | null;
  os: string | null;
  cpu_cores: number | null;
  ram_gb: number | null;
  disk_gb: number | null;
  gpu: string | null;
  containerd_installed: boolean;
  k8s_installed: boolean;
  swap_enabled: boolean;
  kernel_version: string | null;
  errors: string[];
  warnings: string[];
  preflight_passed: boolean;
}

export interface NodeAssignment {
  server_id: string;
  role: 'control-plane' | 'worker' | 'gpu-worker' | 'infra';
}

export interface ClusterCreate {
  name: string;
  description?: string;
  engine?: 'rke2' | 'kubeadm' | 'k3s';
  topology?: 'single' | 'multi' | 'ha' | 'gpu' | 'edge';
  environment?: string;
  business_unit?: string;
  owner?: string;
  api_server_ip?: string;
  ha_proxy?: boolean;
  ha_vip?: string;
  pod_cidr?: string;
  service_cidr?: string;
  dns_domain?: string;
  mtu?: number;
  http_proxy?: string;
  cni?: 'calico' | 'cilium' | 'flannel';
  ingress?: 'nginx' | 'traefik';
  addons?: string;
  node_assignments?: NodeAssignment[];
}

export interface Cluster {
  id: string;
  name: string;
  description: string | null;
  engine: string;
  version: string | null;
  status: string;
  topology: string;
  environment: string;
  business_unit: string | null;
  owner: string | null;
  api_server_ip: string | null;
  ha_proxy: boolean;
  ha_vip: string | null;
  pod_cidr: string;
  service_cidr: string;
  dns_domain: string;
  mtu: number;
  cni: string;
  ingress: string;
  addons: string | null;
  has_kubeconfig: boolean;
  created_at: string;
}

export interface ProvisionJob {
  id: string;
  cluster_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  current_step: number;
  total_steps: number;
  logs: string | null;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface K8sNode {
  name: string;
  status: string;
  roles: string[];
  age: string;
  version: string;
  os_image: string;
  cpu: string | null;
  memory: string | null;
  conditions: { type: string; status: string }[];
}

export interface K8sPod {
  name: string;
  namespace: string;
  status: string;
  node: string;
  restarts: number;
  age: string;
  ip: string | null;
  containers: string[];
}

export interface K8sDeployment {
  name: string;
  namespace: string;
  ready: string;
  up_to_date: number;
  available: number;
  age: string;
}

// ── Server API ─────────────────────────────────────────────────────────────

export const serversApi = {
  list: (params?: { environment?: string; status?: string }) => {
    const qs = params
      ? '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => v != null) as [string, string][]).toString()
      : '';
    return req<Server[]>('GET', `/servers/${qs}`);
  },
  create: (body: ServerCreate) => req<Server>('POST', '/servers/', body),
  get: (id: string) => req<Server>('GET', `/servers/${id}`),
  update: (id: string, body: Partial<ServerCreate>) => req<Server>('PATCH', `/servers/${id}`, body),
  delete: (id: string) => req<void>('DELETE', `/servers/${id}`),
  testSSH: (body: SSHTestRequest) => req<SSHTestResult>('POST', '/servers/test-ssh', body),
  preflight: (id: string) => req<SSHTestResult>('POST', `/servers/${id}/preflight`),
};

// ── Cluster API ────────────────────────────────────────────────────────────

export const clustersApi = {
  list: () => req<Cluster[]>('GET', '/clusters/'),
  create: (body: ClusterCreate) => req<Cluster>('POST', '/clusters/', body),
  get: (id: string) => req<Cluster>('GET', `/clusters/${id}`),
  delete: (id: string) => req<void>('DELETE', `/clusters/${id}`),
  kubeconfigUrl: (id: string) => `${BASE}/clusters/${id}/kubeconfig`,
  nodes: (id: string) => req<K8sNode[]>('GET', `/clusters/${id}/nodes`),
  pods: (id: string, namespace = 'default') =>
    req<K8sPod[]>('GET', `/clusters/${id}/pods?namespace=${namespace}`),
  deployments: (id: string, namespace = 'default') =>
    req<K8sDeployment[]>('GET', `/clusters/${id}/deployments?namespace=${namespace}`),
  namespaces: (id: string) =>
    req<{ name: string; status: string }[]>('GET', `/clusters/${id}/namespaces`),
};

// ── Provision API ──────────────────────────────────────────────────────────

export const provisionApi = {
  start: (clusterId: string) => req<ProvisionJob>('POST', `/provision/${clusterId}`),
  status: (jobId: string) => req<ProvisionJob>('GET', `/provision/${jobId}/status`),
  jobs: (clusterId: string) => req<ProvisionJob[]>('GET', `/provision/cluster/${clusterId}/jobs`),
};

// ── WebSocket helpers ──────────────────────────────────────────────────────

export function openProvisionSocket(
  jobId: string,
  onMessage: (msg: { step?: number; log?: string; done?: boolean; success?: boolean; ping?: boolean }) => void,
  onClose?: () => void,
): WebSocket {
  const ws = new WebSocket(`ws://${location.host}/ws/provision/${jobId}`);
  ws.onmessage = (e) => {
    try { onMessage(JSON.parse(e.data)); } catch { /* ignore */ }
  };
  ws.onclose = () => onClose?.();
  return ws;
}

export function openTerminalSocket(clusterId: string): WebSocket {
  return new WebSocket(`ws://${location.host}/ws/terminal/${clusterId}`);
}
