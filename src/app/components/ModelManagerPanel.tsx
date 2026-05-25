import { useEffect, useState, useCallback, useRef } from 'react';
import {
  X, Download, Cpu, CheckCircle2, AlertTriangle, RefreshCw,
  HardDrive, Zap, Loader2, Trash2, Play, Bot, Key, Eye, EyeOff, Trash
} from 'lucide-react';
import { ModelHubChat } from './ModelHubChat';

interface ModelSource {
  url: string;
  label: string;
}

interface ModelInfo {
  id: string;
  name: string;
  description: string;
  filename: string;
  size_mb: number;
  type: string;
  usecase_fit: string[];
  sources_count: number;
  sources: ModelSource[];
  status: 'not_downloaded' | 'downloading' | 'cached' | 'loaded' | 'failed' | 'unknown';
  file_exists: boolean;
  file_size_mb: number;
  download_progress: number;
  download_source: string;
  error: string | null;
}

interface Props {
  onClose: () => void;
}

const STATUS_META: Record<string, { label: string; color: string; bg: string }> = {
  not_downloaded: { label: 'Not Downloaded', color: 'text-gray-400',   bg: 'bg-gray-800' },
  downloading:    { label: 'Downloading…',   color: 'text-blue-400',   bg: 'bg-blue-900/30' },
  cached:         { label: 'On Disk',        color: 'text-yellow-400', bg: 'bg-yellow-900/30' },
  loaded:         { label: 'Active',         color: 'text-green-400',  bg: 'bg-green-900/30' },
  failed:         { label: 'Failed',         color: 'text-red-400',    bg: 'bg-red-900/30' },
  unknown:        { label: 'Unknown',        color: 'text-gray-500',   bg: 'bg-gray-800' },
};

export function ModelManagerPanel({ onClose }: Props) {
  const [models, setModels]         = useState<ModelInfo[]>([]);
  const [loading, setLoading]       = useState(true);
  const [scanning, setScanning]     = useState(false);
  const [error, setError]           = useState('');
  const [actionId, setActionId]     = useState<string | null>(null);
  const [showHub, setShowHub]       = useState(false);
  const [showTokenBox, setShowTokenBox] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken]   = useState(false);
  const [tokenStatus, setTokenStatus] = useState<{ set: boolean; prefix: string } | null>(null);
  const [tokenSaving, setTokenSaving] = useState(false);
  const [tokenMsg, setTokenMsg]     = useState('');

  const INFER_BASE = 'http://localhost:5001';

  const fetchModels = useCallback(async () => {
    try {
      const r = await fetch(`${INFER_BASE}/models`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setModels(await r.json());
      setError('');
    } catch (e: any) {
      setError('Cannot reach inference service (http://localhost:5001). Start it with start-infer.bat');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchTokenStatus = useCallback(async () => {
    try {
      const r = await fetch(`${INFER_BASE}/settings`);
      if (!r.ok) return;
      const d = await r.json();
      setTokenStatus(d.hf_token);
    } catch {}
  }, []);

  // Fetch token status once on mount
  useEffect(() => { fetchTokenStatus(); }, [fetchTokenStatus]);

  // Fetch models on mount + poll while any model is downloading
  useEffect(() => {
    fetchModels();
    const interval = setInterval(() => {
      if (models.some(m => m.status === 'downloading')) {
        fetchModels();
      }
    }, 1500);
    return () => clearInterval(interval);
  }, [fetchModels, models]);

  const saveToken = async () => {
    if (!tokenInput.trim()) return;
    setTokenSaving(true);
    setTokenMsg('');
    try {
      const r = await fetch(`${INFER_BASE}/settings/hf-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: tokenInput.trim() }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = await r.json();
      setTokenStatus({ set: d.token_set, prefix: d.prefix });
      setTokenMsg('Token saved. You can now retry failed downloads.');
      setTokenInput('');
    } catch (e: any) {
      setTokenMsg(`Failed: ${e.message}`);
    } finally {
      setTokenSaving(false);
    }
  };

  const clearToken = async () => {
    try {
      await fetch(`${INFER_BASE}/settings/hf-token`, { method: 'DELETE' });
      setTokenStatus({ set: false, prefix: '' });
      setTokenMsg('Token cleared.');
    } catch {}
  };

  const download = async (id: string) => {
    setActionId(id);
    try {
      const r = await fetch(`${INFER_BASE}/models/download/${id}`, { method: 'POST' });
      if (!r.ok) throw new Error((await r.json()).detail || `HTTP ${r.status}`);
      await fetchModels();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setActionId(null);
    }
  };

  const activate = async (id: string) => {
    setActionId(id);
    try {
      const isCustom = id.startsWith('custom:');
      const endpoint = isCustom
        ? `${INFER_BASE}/models/load-file/${encodeURIComponent(id.replace('custom:', ''))}`
        : `${INFER_BASE}/models/load/${id}`;
      const r = await fetch(endpoint, { method: 'POST' });
      if (!r.ok) throw new Error((await r.json()).detail || `HTTP ${r.status}`);
      await fetchModels();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setActionId(null);
    }
  };

  const remove = async (id: string) => {
    const label = id.startsWith('custom:') ? id.replace('custom:', '') : id;
    if (!confirm(`Delete ${label} from disk?`)) return;
    setActionId(id);
    try {
      const isCustom = id.startsWith('custom:');
      const endpoint = isCustom
        ? `${INFER_BASE}/models/delete-file/${encodeURIComponent(id.replace('custom:', ''))}`
        : `${INFER_BASE}/models/${id}`;
      const r = await fetch(endpoint, { method: 'DELETE' });
      if (!r.ok) throw new Error((await r.json()).detail || `HTTP ${r.status}`);
      await fetchModels();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setActionId(null);
    }
  };

  const scan = async () => {
    setScanning(true);
    try {
      const r = await fetch(`${INFER_BASE}/models/scan`, { method: 'POST' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      await fetchModels();
      setError('');
      alert(data.message);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setScanning(false);
    }
  };

  const activeModel = models.find(m => m.status === 'loaded');
  const downloadingCount = models.filter(m => m.status === 'downloading').length;
  const hasFailedModel = models.some(m => m.status === 'failed');
  // Auto-expand token box when a model fails and no token is set
  useEffect(() => {
    if (hasFailedModel && !tokenStatus?.set) setShowTokenBox(true);
  }, [hasFailedModel, tokenStatus?.set]);

  return (
    <>
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-800 sticky top-0 bg-gray-900 z-10">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-900/40 border border-indigo-700/50 flex items-center justify-center">
              <Cpu className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">AI Model Registry</h2>
              <p className="text-xs text-gray-400">Download, activate, and manage inference models</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowHub(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-800/40 hover:bg-violet-700/50 text-violet-300 text-xs rounded-lg border border-violet-700/40 transition-colors"
              title="AI Hub — find &amp; download models by chat"
            >
              <Bot className="w-3.5 h-3.5" />
              AI Hub
            </button>
            <button
              onClick={scan}
              disabled={scanning}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs rounded-lg transition-colors"
            >
              {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <HardDrive className="w-3.5 h-3.5" />}
              Scan Disk
            </button>
            <button
              onClick={fetchModels}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs rounded-lg transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button onClick={onClose} className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">

          {/* Active model banner */}
          {activeModel && (
            <div className="flex items-center gap-3 p-3 bg-green-900/20 border border-green-700/40 rounded-xl">
              <CheckCircle2 className="w-5 h-5 text-green-400 shrink-0" />
              <div className="text-sm">
                <span className="text-green-300 font-semibold">Active: </span>
                <span className="text-white">{activeModel.name}</span>
                <span className="text-gray-400 ml-2">— {activeModel.description}</span>
              </div>
            </div>
          )}

          {/* Downloading banner */}
          {downloadingCount > 0 && (
            <div className="flex items-center gap-3 p-3 bg-blue-900/20 border border-blue-700/40 rounded-xl">
              <Loader2 className="w-4 h-4 text-blue-400 animate-spin shrink-0" />
              <span className="text-sm text-blue-300">{downloadingCount} model{downloadingCount > 1 ? 's' : ''} downloading in background — page auto-refreshes</span>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="flex items-start gap-2 p-3 bg-red-900/30 border border-red-700 rounded-xl text-red-300 text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* HuggingFace Token section */}
          <div className="border border-gray-800 rounded-xl overflow-hidden">
            <button
              onClick={() => setShowTokenBox(v => !v)}
              className="w-full flex items-center justify-between px-4 py-3 bg-gray-800/60 hover:bg-gray-800 transition-colors"
            >
              <div className="flex items-center gap-2">
                <Key className="w-4 h-4 text-yellow-400" />
                <span className="text-sm font-medium text-white">HuggingFace Token</span>
                {tokenStatus?.set
                  ? <span className="px-2 py-0.5 bg-green-900/50 text-green-400 text-xs rounded border border-green-700/40">Set · {tokenStatus.prefix}</span>
                  : <span className="px-2 py-0.5 bg-gray-700 text-gray-400 text-xs rounded">Not set — gated models use public fallback</span>
                }
              </div>
              <span className="text-xs text-gray-500">{showTokenBox ? '▲' : '▼'}</span>
            </button>

            {showTokenBox && (
              <div className="p-4 space-y-3 bg-gray-900">
                <p className="text-xs text-gray-400">
                  Paste your <a href="https://huggingface.co/settings/tokens" target="_blank" rel="noreferrer" className="text-blue-400 hover:underline">HuggingFace read token</a> to download gated models (e.g. keremberke PPE models). The token is stored in memory only — not written to disk.
                </p>

                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showToken ? 'text' : 'password'}
                      value={tokenInput}
                      onChange={e => setTokenInput(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') saveToken(); }}
                      placeholder="hf_xxxxxxxxxxxxxxxxxxxxxxxx"
                      className="w-full px-3 py-2 pr-9 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white placeholder-gray-600 focus:outline-none focus:ring-2 focus:ring-yellow-500 font-mono"
                    />
                    <button
                      onClick={() => setShowToken(v => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
                    >
                      {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    onClick={saveToken}
                    disabled={!tokenInput.trim() || tokenSaving}
                    className="flex items-center gap-1.5 px-4 py-2 bg-yellow-600 hover:bg-yellow-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm rounded-lg transition-colors"
                  >
                    {tokenSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Key className="w-3.5 h-3.5" />}
                    Save
                  </button>
                  {tokenStatus?.set && (
                    <button
                      onClick={clearToken}
                      className="flex items-center gap-1.5 px-3 py-2 bg-gray-800 hover:bg-red-900/40 text-gray-400 hover:text-red-400 text-sm rounded-lg transition-colors"
                      title="Clear token"
                    >
                      <Trash className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {tokenMsg && (
                  <p className={`text-xs ${tokenMsg.startsWith('Failed') ? 'text-red-400' : 'text-green-400'}`}>
                    {tokenMsg}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Loading skeleton */}
          {loading && (
            <div className="space-y-3">
              {[1, 2, 3].map(i => (
                <div key={i} className="h-24 bg-gray-800 rounded-xl animate-pulse" />
              ))}
            </div>
          )}

          {/* Model cards */}
          {!loading && models.map(m => {
            const meta    = STATUS_META[m.status] ?? STATUS_META.unknown;
            const busy    = actionId === m.id;
            const isDling = m.status === 'downloading';

            return (
              <div
                key={m.id}
                className="border border-gray-800 rounded-xl p-4 hover:border-gray-700 transition-colors"
              >
                <div className="flex items-start justify-between gap-4">
                  {/* Left: info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="font-semibold text-white text-sm">{m.name}</span>
                      {m.id.startsWith('custom:') && (
                        <span className="px-2 py-0.5 bg-violet-900/50 text-violet-300 text-xs rounded border border-violet-700/40">Custom</span>
                      )}
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${meta.bg} ${meta.color}`}>
                        {meta.label}
                      </span>
                      <span className="text-xs text-gray-500">{m.size_mb} MB</span>
                      {m.file_exists && m.file_size_mb > 0 && (
                        <span className="text-xs text-gray-600">({m.file_size_mb} MB on disk)</span>
                      )}
                    </div>
                    <p className="text-xs text-gray-400 mb-2">{m.description}</p>

                    {/* Usecase fit badges */}
                    <div className="flex flex-wrap gap-1 mb-2">
                      {m.usecase_fit.map(uc => (
                        <span key={uc} className="px-1.5 py-0.5 bg-gray-800 text-gray-400 rounded text-xs">
                          {uc}
                        </span>
                      ))}
                    </div>

                    {/* Download sources */}
                    <div className="text-xs text-gray-600">
                      {m.sources_count} download source{m.sources_count !== 1 ? 's' : ''}:
                      {m.sources?.map((s, i) => (
                        <span key={i} className="ml-1 text-gray-500">{s.label}{i < m.sources.length - 1 ? ' →' : ''}</span>
                      ))}
                    </div>

                    {/* Progress bar */}
                    {isDling && (
                      <div className="mt-2">
                        <div className="flex items-center justify-between text-xs text-gray-400 mb-1">
                          <span>{m.download_source}</span>
                          <span>{m.download_progress}%</span>
                        </div>
                        <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-500 rounded-full transition-all duration-300"
                            style={{ width: `${m.download_progress}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Error */}
                    {m.status === 'failed' && m.error && (
                      <div className="mt-1 text-xs text-red-400">Error: {m.error}</div>
                    )}
                  </div>

                  {/* Right: action buttons */}
                  <div className="flex flex-col gap-1.5 shrink-0">
                    {m.status === 'not_downloaded' && (
                      <button
                        onClick={() => download(m.id)}
                        disabled={busy}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs rounded-lg transition-colors disabled:opacity-50"
                      >
                        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                        Download
                      </button>
                    )}

                    {m.status === 'failed' && (
                      <button
                        onClick={() => download(m.id)}
                        disabled={busy}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white text-xs rounded-lg transition-colors disabled:opacity-50"
                      >
                        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                        Retry
                      </button>
                    )}

                    {m.status === 'cached' && (
                      <button
                        onClick={() => activate(m.id)}
                        disabled={busy}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white text-xs rounded-lg transition-colors disabled:opacity-50"
                      >
                        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                        Activate
                      </button>
                    )}

                    {m.status === 'loaded' && (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-green-900/30 text-green-400 text-xs rounded-lg">
                        <Zap className="w-3.5 h-3.5" />
                        Running
                      </div>
                    )}

                    {m.file_exists && m.status !== 'downloading' && (
                      <button
                        onClick={() => remove(m.id)}
                        disabled={busy}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-800 hover:bg-red-900/40 text-gray-400 hover:text-red-400 text-xs rounded-lg transition-colors disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Help box */}
          <div className="p-4 bg-gray-800/50 rounded-xl text-xs text-gray-400 space-y-1">
            <div className="font-semibold text-gray-300 mb-2">How it works</div>
            <div>• <strong className="text-gray-300">Download</strong> — tries each source in order until one succeeds (GitHub → HuggingFace → fallback)</div>
            <div>• <strong className="text-gray-300">Activate</strong> — loads the model into memory; replaces the current active model</div>
            <div>• <strong className="text-gray-300">Scan Disk</strong> — detects .pt files you copied manually into <code className="bg-gray-700 px-1 rounded">services/inference-engine/models/</code></div>
            <div>• <strong className="text-gray-300">PPE fine-tuned models</strong> need a HuggingFace token — set <code className="bg-gray-700 px-1 rounded">HF_TOKEN=hf_xxx</code> in your <code className="bg-gray-700 px-1 rounded">.env</code> file. Without it, a public YOLOv8 model (person detection) is used as fallback.</div>
            <div>• At service startup, the first model found on disk loads automatically. Use <strong className="text-gray-300">AI Hub</strong> to discover and download models by chat.</div>
          </div>
        </div>
      </div>
    </div>

    {showHub && <ModelHubChat onClose={() => setShowHub(false)} />}
    </>
  );
}
