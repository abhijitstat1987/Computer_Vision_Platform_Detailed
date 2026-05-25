import { useState, useEffect, useRef, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Database, Bot, Download, Cpu, Search, Play, Trash2, Upload,
  CheckCircle, XCircle, Loader2, RefreshCw, ChevronDown, X,
  ImageIcon, Tag, FolderOpen, BarChart2, Package, Zap, FileText,
  AlertCircle, ArrowRight, Send,
} from 'lucide-react';

const BASE = '/ds-api';

// ── API client ────────────────────────────────────────────────────────────────

async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: body instanceof FormData ? {} : body ? { 'Content-Type': 'application/json' } : {},
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const e = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(e.detail ?? `HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface Dataset {
  name: string; path: string; source: string; split: string;
  image_count: number; label_count: number; classes: string[];
  nc: number; labeled: boolean; yaml: string | null; size_mb: number;
}
interface Job {
  id: string; type: string; name: string; status: string;
  progress: number; total: number; logs: string[]; result: any; error: string;
}
interface ChatMessage { role: 'user' | 'assistant'; content: string; action?: any; job_id?: string }

// ── Colour helpers ────────────────────────────────────────────────────────────

const SRC_COLOR: Record<string, string> = {
  coco: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  imagenet: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
  openimages: 'bg-violet-500/20 text-violet-300 border-violet-500/30',
  unknown: 'bg-slate-700 text-slate-400 border-slate-600',
};
const STATUS_COLOR: Record<string, string> = {
  completed: 'text-emerald-400', running: 'text-blue-400',
  failed: 'text-red-400', pending: 'text-yellow-400',
};

// ── Progress Bar ──────────────────────────────────────────────────────────────

function ProgressBar({ progress, total, status }: { progress: number; total: number; status: string }) {
  const pct = total > 0 ? Math.min(100, Math.round(progress * 100 / total)) : 0;
  const color = status === 'failed' ? 'bg-red-500' : status === 'completed' ? 'bg-emerald-500' : 'bg-blue-500';
  return (
    <div className="mt-2">
      <div className="flex justify-between text-[10px] text-slate-400 mb-1">
        <span>{progress}/{total}</span><span>{pct}%</span>
      </div>
      <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-300 ${color} ${status === 'running' ? 'animate-pulse' : ''}`}
          style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

// ── Job Log Panel ─────────────────────────────────────────────────────────────

function JobLogPanel({ jobId, onDone }: { jobId: string; onDone?: (job: Job) => void }) {
  const [logs, setLogs] = useState<string[]>([]);
  const [progress, setProgress] = useState(0);
  const [total, setTotal] = useState(100);
  const [done, setDone] = useState(false);
  const [success, setSuccess] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ws = new WebSocket(`ws://${location.host}/ws/ds/${jobId}`);
    ws.onmessage = e => {
      const msg = JSON.parse(e.data);
      if (msg.log) setLogs(l => [...l, msg.log]);
      if (msg.progress != null) setProgress(msg.progress);
      if (msg.total != null) setTotal(msg.total);
      if (msg.done) { setDone(true); setSuccess(msg.success ?? false); onDone?.({ id: jobId } as any); }
    };
    return () => ws.close();
  }, [jobId]);

  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight; }, [logs]);

  return (
    <div className="rounded-xl border border-slate-700 bg-black/40 overflow-hidden">
      <div className={`flex items-center gap-2 px-3 py-2 border-b border-slate-800 text-xs font-mono ${done ? (success ? 'text-emerald-400' : 'text-red-400') : 'text-blue-400'}`}>
        {done ? (success ? <CheckCircle size={12} /> : <XCircle size={12} />) : <Loader2 size={12} className="animate-spin" />}
        {done ? (success ? 'Complete' : 'Failed') : 'Running…'}
      </div>
      <ProgressBar progress={progress} total={total} status={done ? (success ? 'completed' : 'failed') : 'running'} />
      <div ref={logRef} className="max-h-48 overflow-y-auto p-3 font-mono text-[10px] text-slate-300 space-y-0.5">
        {logs.map((l, i) => (
          <div key={i} className={l.includes('✗') || l.includes('ERROR') || l.includes('failed') ? 'text-red-400' : l.includes('✓') ? 'text-emerald-400' : ''}>
            {l}
          </div>
        ))}
        {!done && <div className="text-blue-400 animate-pulse">▊</div>}
      </div>
    </div>
  );
}

// ── COCO category grid ────────────────────────────────────────────────────────

const COCO_CATS = [
  'person','bicycle','car','motorcycle','airplane','bus','train','truck','boat',
  'traffic light','fire hydrant','stop sign','bench','bird','cat','dog','horse',
  'sheep','cow','elephant','bear','zebra','giraffe','backpack','umbrella',
  'handbag','tie','suitcase','bottle','wine glass','cup','fork','knife','spoon',
  'bowl','banana','apple','sandwich','orange','broccoli','carrot','hot dog',
  'pizza','donut','cake','chair','couch','potted plant','bed','dining table',
  'toilet','tv','laptop','mouse','remote','keyboard','cell phone','microwave',
  'oven','sink','refrigerator','book','clock','vase','scissors','teddy bear',
  'hair drier','toothbrush',
];

// ── Chat Tab ──────────────────────────────────────────────────────────────────

function ChatTab({ onDatasetReady }: { onDatasetReady: () => void }) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content: 'Hello! I can download labeled datasets from COCO or ImageNet based on your instructions.\n\nTry: *"Download 200 images of cars and trucks from COCO for training"* or *"Get 500 person images with annotations from COCO val split"*',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeJobs, setActiveJobs] = useState<string[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  async function send() {
    if (!input.trim() || loading) return;
    const userMsg = input.trim();
    setInput('');
    setMessages(m => [...m, { role: 'user', content: userMsg }]);
    setLoading(true);
    try {
      const history = messages.map(m => ({ role: m.role, content: m.content }));
      const res = await api<{ reply: string; action: any; job_id?: string }>('POST', '/chat', {
        message: userMsg, history, auto_download: true,
      });
      setMessages(m => [...m, {
        role: 'assistant', content: res.reply,
        action: res.action, job_id: res.job_id,
      }]);
      if (res.job_id) setActiveJobs(j => [...j, res.job_id!]);
    } catch (e: any) {
      setMessages(m => [...m, { role: 'assistant', content: `Error: ${e.message}` }]);
    } finally {
      setLoading(false);
    }
  }

  const examples = [
    'Download 300 images of car and truck with labels from COCO for training',
    'Get 500 person images from COCO val split with annotations',
    'Download 200 images of fire hydrant and stop sign from COCO',
    'Get 100 labeled images of dogs and cats from COCO for validation',
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto space-y-4 pr-1">
        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] space-y-2`}>
              {msg.role === 'assistant' && (
                <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
                  <Bot size={12} className="text-blue-400" />
                  <span>Dataset AI</span>
                </div>
              )}
              <div className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${msg.role === 'user'
                ? 'bg-blue-600 text-white rounded-tr-none'
                : 'bg-slate-800 text-slate-200 rounded-tl-none border border-slate-700'}`}>
                {msg.content.split('\n').map((line, j) => (
                  <span key={j}>{line.replace(/\*(.*?)\*/g, '$1')}{j < msg.content.split('\n').length - 1 && <br />}</span>
                ))}
              </div>

              {/* Action card */}
              {msg.action && msg.role === 'assistant' && (
                <div className="bg-slate-900 border border-slate-700 rounded-xl p-3 text-xs space-y-2">
                  <div className="flex items-center gap-2 text-slate-300 font-medium">
                    <Zap size={12} className="text-yellow-400" />
                    Parsed Action
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      ['Source', msg.action.source?.toUpperCase()],
                      ['Split', msg.action.split],
                      ['Count', msg.action.max_images],
                      ['Labeled', msg.action.labeled ? 'Yes' : 'No'],
                      ['Purpose', msg.action.purpose],
                    ].map(([k, v]) => (
                      <div key={k} className="bg-slate-800 rounded-lg px-2 py-1.5">
                        <div className="text-[10px] text-slate-400">{k}</div>
                        <div className="text-slate-200 font-medium capitalize">{String(v)}</div>
                      </div>
                    ))}
                  </div>
                  {msg.action.categories?.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {msg.action.categories.map((c: string) => (
                        <span key={c} className="px-2 py-0.5 bg-blue-500/20 text-blue-300 rounded-full text-[10px] border border-blue-500/30">
                          {c}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Job progress */}
              {msg.job_id && (
                <JobLogPanel jobId={msg.job_id} onDone={onDatasetReady} />
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-slate-800 border border-slate-700 rounded-2xl rounded-tl-none px-4 py-3 flex items-center gap-2 text-slate-400 text-sm">
              <Loader2 size={12} className="animate-spin" />Thinking…
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Example prompts (only shown when no messages beyond intro) */}
      {messages.length <= 1 && (
        <div className="grid grid-cols-2 gap-2 mb-3">
          {examples.map(ex => (
            <button key={ex} onClick={() => setInput(ex)}
              className="text-left text-xs bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl p-3 text-slate-300 transition-colors">
              {ex}
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      <div className="flex gap-2 mt-3">
        <input
          className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-blue-500 placeholder:text-slate-500"
          placeholder="e.g. Download 500 person images from COCO with labels for training…"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
        />
        <button onClick={send} disabled={!input.trim() || loading}
          className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl disabled:opacity-50 transition-colors">
          <Send size={16} />
        </button>
      </div>
    </div>
  );
}

// ── Browse Tab ────────────────────────────────────────────────────────────────

function BrowseTab({ onJobStarted }: { onJobStarted: (id: string) => void }) {
  const [source, setSource] = useState<'coco' | 'imagenet'>('coco');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [count, setCount] = useState(100);
  const [split, setSplit] = useState<'val' | 'train'>('val');
  const [labeled, setLabeled] = useState(true);
  const [loading, setLoading] = useState(false);
  const [activeJob, setActiveJob] = useState<string | null>(null);

  const filtered = COCO_CATS.filter(c => !search || c.includes(search.toLowerCase()));

  function toggle(cat: string) {
    setSelected(s => { const n = new Set(s); n.has(cat) ? n.delete(cat) : n.add(cat); return n; });
  }

  async function handleDownload() {
    if (selected.size === 0) return;
    setLoading(true);
    try {
      const res = await api<{ job_id: string }>('POST', '/download', {
        source, categories: Array.from(selected), max_images: count, split, labeled,
      });
      setActiveJob(res.job_id);
      onJobStarted(res.job_id);
    } catch (e: any) {
      alert(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-4 space-y-3">
        <div className="flex gap-2">
          {(['coco', 'imagenet'] as const).map(s => (
            <button key={s} onClick={() => setSource(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${source === s ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-500'}`}>
              {s === 'coco' ? 'COCO 2017' : 'ImageNet (HF)'}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-3">
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">Images per category</label>
            <input type="number" min={10} max={5000} value={count} onChange={e => setCount(Number(e.target.value))}
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-1.5 text-sm text-slate-200 focus:outline-none focus:border-blue-500" />
          </div>
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">Split</label>
            <select value={split} onChange={e => setSplit(e.target.value as any)}
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-1.5 text-sm text-slate-200 focus:outline-none">
              <option value="val">Validation</option>
              <option value="train">Train</option>
            </select>
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer mb-1">
              <input type="checkbox" checked={labeled} onChange={e => setLabeled(e.target.checked)} className="accent-blue-500 w-4 h-4" />
              Include labels (YOLO)
            </label>
          </div>
          <div className="flex items-end">
            <button onClick={handleDownload} disabled={selected.size === 0 || loading}
              className="w-full flex items-center justify-center gap-2 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-lg disabled:opacity-40 transition-colors">
              {loading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              Download ({selected.size})
            </button>
          </div>
        </div>
      </div>

      {/* Category grid */}
      <div>
        <div className="flex items-center gap-3 mb-3">
          <div className="relative flex-1">
            <Search size={13} className="absolute left-3 top-2.5 text-slate-400" />
            <input className="w-full pl-8 pr-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-slate-200 focus:outline-none focus:border-blue-500"
              placeholder="Search categories…" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <span className="text-xs text-slate-400">{selected.size} selected</span>
          {selected.size > 0 && (
            <button onClick={() => setSelected(new Set())} className="text-xs text-slate-400 hover:text-white">Clear</button>
          )}
        </div>
        <div className="grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-7 gap-1.5 max-h-72 overflow-y-auto pr-1">
          {filtered.map(cat => (
            <button key={cat} onClick={() => toggle(cat)}
              className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-all text-left ${selected.has(cat) ? 'bg-blue-600/30 border-blue-500/60 text-blue-300' : 'bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-500 hover:text-white'}`}>
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Active job */}
      {activeJob && (
        <div>
          <p className="text-xs text-slate-400 mb-2">Download progress</p>
          <JobLogPanel jobId={activeJob} onDone={() => {}} />
        </div>
      )}
    </div>
  );
}

// ── Datasets Tab ──────────────────────────────────────────────────────────────

function DatasetsTab({ datasets, loading, onRefresh, onSelect }: {
  datasets: Dataset[]; loading: boolean; onRefresh: () => void;
  onSelect: (ds: Dataset) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    try {
      await api('POST', '/datasets/upload', fd);
      onRefresh();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(name: string) {
    if (!confirm(`Delete dataset "${name}"? This cannot be undone.`)) return;
    await api('DELETE', `/datasets/${name}`);
    onRefresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-sm text-slate-400">{datasets.length} local dataset{datasets.length !== 1 ? 's' : ''}</span>
        <div className="flex gap-2">
          <button onClick={onRefresh} className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
          <button onClick={() => fileRef.current?.click()} disabled={uploading}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white text-xs rounded-lg disabled:opacity-50 transition-colors">
            {uploading ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
            Upload ZIP
          </button>
          <input ref={fileRef} type="file" accept=".zip" className="hidden" onChange={handleUpload} />
        </div>
      </div>

      {loading && <div className="text-center py-12 text-slate-500 text-sm">Loading datasets…</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {datasets.map(ds => (
          <div key={ds.name} className="bg-slate-800/60 border border-slate-700 rounded-xl p-4 hover:border-slate-600 transition-colors">
            <div className="flex items-start justify-between mb-2">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-white">{ds.name}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded border ${SRC_COLOR[ds.source] ?? SRC_COLOR.unknown}`}>
                    {ds.source.toUpperCase()}
                  </span>
                  {ds.labeled && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded border bg-emerald-500/20 text-emerald-300 border-emerald-500/30">
                      labeled
                    </span>
                  )}
                </div>
                <div className="flex gap-3 mt-1.5 text-xs text-slate-400">
                  <span className="flex items-center gap-1"><ImageIcon size={10} />{ds.image_count} imgs</span>
                  {ds.labeled && <span className="flex items-center gap-1"><Tag size={10} />{ds.label_count} labels</span>}
                  <span className="flex items-center gap-1"><Package size={10} />{ds.size_mb} MB</span>
                  <span>{ds.split}</span>
                </div>
              </div>
              <div className="flex gap-1 shrink-0">
                <button onClick={() => onSelect(ds)} title="Use for training"
                  className="p-1.5 text-slate-400 hover:text-emerald-400 rounded-lg hover:bg-slate-700 transition-colors">
                  <Play size={14} />
                </button>
                <button onClick={() => handleDelete(ds.name)} title="Delete dataset"
                  className="p-1.5 text-slate-400 hover:text-red-400 rounded-lg hover:bg-slate-700 transition-colors">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            {ds.classes.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-2">
                {ds.classes.slice(0, 8).map(c => (
                  <span key={c} className="text-[10px] px-1.5 py-0.5 bg-slate-700 text-slate-300 rounded">{c}</span>
                ))}
                {ds.classes.length > 8 && (
                  <span className="text-[10px] px-1.5 py-0.5 text-slate-400">+{ds.classes.length - 8} more</span>
                )}
              </div>
            )}
          </div>
        ))}
        {!loading && datasets.length === 0 && (
          <div className="col-span-2 text-center py-16 text-slate-500 text-sm">
            No datasets yet. Use Chat or Browse to download from COCO / ImageNet, or upload a labeled ZIP.
          </div>
        )}
      </div>
    </div>
  );
}

// ── Training Tab ──────────────────────────────────────────────────────────────

const MODELS = [
  { id: 'yolov8n.pt', label: 'YOLOv8n', desc: 'Nano — fastest, least accurate', params: '3.2M' },
  { id: 'yolov8s.pt', label: 'YOLOv8s', desc: 'Small — good mobile baseline', params: '11.2M' },
  { id: 'yolov8m.pt', label: 'YOLOv8m', desc: 'Medium — accuracy/speed balance', params: '25.9M' },
  { id: 'yolov8l.pt', label: 'YOLOv8l', desc: 'Large — high accuracy', params: '43.7M' },
];

function TrainingTab({ datasets, preselect }: { datasets: Dataset[]; preselect?: Dataset }) {
  const [dataset, setDataset] = useState(preselect?.name ?? '');
  const [model, setModel] = useState('yolov8n.pt');
  const [epochs, setEpochs] = useState(30);
  const [batch, setBatch] = useState(16);
  const [imgSize, setImgSize] = useState(640);
  const [loading, setLoading] = useState(false);
  const [activeJob, setActiveJob] = useState<string | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);

  useEffect(() => { if (preselect) setDataset(preselect.name); }, [preselect]);

  useEffect(() => {
    api<Job[]>('GET', '/jobs').then(j => setJobs(j.filter(x => x.type === 'training'))).catch(() => {});
  }, [activeJob]);

  const selectedDs = datasets.find(d => d.name === dataset);

  async function startTraining() {
    if (!dataset) return;
    setLoading(true);
    try {
      const res = await api<{ job_id: string }>('POST', '/training/start', {
        dataset_name: dataset, base_model: model, epochs, batch, img_size: imgSize,
      });
      setActiveJob(res.job_id);
    } catch (e: any) {
      alert(e.message);
    } finally {
      setLoading(false);
    }
  }

  const inp = 'w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500';

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Config panel */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-white">Training Configuration</h3>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Dataset</label>
            <select className={inp} value={dataset} onChange={e => setDataset(e.target.value)}>
              <option value="">— Select a dataset —</option>
              {datasets.map(d => (
                <option key={d.name} value={d.name}>{d.name} ({d.image_count} imgs, {d.nc} classes)</option>
              ))}
            </select>
            {selectedDs && !selectedDs.labeled && (
              <p className="text-xs text-yellow-400 mt-1 flex items-center gap-1">
                <AlertCircle size={10} />This dataset has no labels — training requires YOLO annotations.
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-2">Base Model</label>
            <div className="grid grid-cols-2 gap-2">
              {MODELS.map(m => (
                <button key={m.id} onClick={() => setModel(m.id)}
                  className={`p-3 rounded-xl border text-left transition-colors ${model === m.id ? 'bg-blue-600/20 border-blue-500/50' : 'bg-slate-800 border-slate-700 hover:border-slate-600'}`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-semibold text-white">{m.label}</span>
                    <span className="text-[10px] text-slate-400">{m.params}</span>
                  </div>
                  <p className="text-[11px] text-slate-400">{m.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Epochs</label>
              <input className={inp} type="number" min={1} max={500} value={epochs} onChange={e => setEpochs(Number(e.target.value))} />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Batch Size</label>
              <select className={inp} value={batch} onChange={e => setBatch(Number(e.target.value))}>
                {[4, 8, 16, 32, 64].map(b => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Image Size</label>
              <select className={inp} value={imgSize} onChange={e => setImgSize(Number(e.target.value))}>
                {[320, 416, 640, 1280].map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>

          <button onClick={startTraining} disabled={!dataset || loading || (selectedDs && !selectedDs.labeled)}
            className="w-full flex items-center justify-center gap-2 py-3 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium rounded-xl disabled:opacity-40 transition-colors">
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
            Start Training
          </button>
        </div>

        {/* Active training job */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-white">Training Progress</h3>
          {activeJob ? (
            <JobLogPanel jobId={activeJob} onDone={() => {}} />
          ) : (
            <div className="rounded-xl border border-slate-700 bg-slate-800/40 flex items-center justify-center h-48 text-slate-500 text-sm">
              No active training job
            </div>
          )}

          {/* Past jobs */}
          {jobs.length > 0 && (
            <div>
              <p className="text-xs text-slate-400 mb-2">Previous Jobs</p>
              <div className="space-y-2">
                {jobs.slice(0, 5).map(j => (
                  <div key={j.id} className="flex items-center justify-between bg-slate-800 rounded-xl px-4 py-3">
                    <div>
                      <div className="text-sm text-white">{j.name}</div>
                      <div className={`text-xs ${STATUS_COLOR[j.status] ?? 'text-slate-400'}`}>{j.status}</div>
                    </div>
                    <div className="flex gap-2">
                      {j.status === 'completed' && j.result?.best_pt && (
                        <a href={`/ds-api/training/${j.id}/export`} download
                          className="flex items-center gap-1 px-2 py-1 bg-blue-600/20 text-blue-300 text-xs rounded-lg hover:bg-blue-600/40 transition-colors">
                          <Download size={10} />best.pt
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

type TabId = 'chat' | 'browse' | 'datasets' | 'training';
const TABS: { id: TabId; label: string; icon: any }[] = [
  { id: 'chat', label: 'AI Chat', icon: Bot },
  { id: 'browse', label: 'Browse', icon: Search },
  { id: 'datasets', label: 'My Datasets', icon: Database },
  { id: 'training', label: 'Training', icon: Cpu },
];

export function DatasetManager() {
  const [tab, setTab] = useState<TabId>('chat');
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [loadingDs, setLoadingDs] = useState(false);
  const [trainPreselect, setTrainPreselect] = useState<Dataset | undefined>();

  const fetchDatasets = useCallback(async () => {
    setLoadingDs(true);
    try { setDatasets(await api<Dataset[]>('GET', '/datasets')); } catch { /* ignore */ } finally { setLoadingDs(false); }
  }, []);

  useEffect(() => { fetchDatasets(); }, [fetchDatasets]);

  function handleDatasetReady() {
    fetchDatasets();
  }

  function handleSelectForTraining(ds: Dataset) {
    setTrainPreselect(ds);
    setTab('training');
  }

  // KPIs
  const totalImgs = datasets.reduce((s, d) => s + d.image_count, 0);
  const labeledCount = datasets.filter(d => d.labeled).length;
  const totalMB = datasets.reduce((s, d) => s + d.size_mb, 0);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 p-6 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-violet-600/20 border border-violet-500/30 flex items-center justify-center">
            <Database size={16} className="text-violet-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Dataset Manager</h1>
            <p className="text-xs text-slate-400">COCO · ImageNet · LLM-driven downloads · YOLOv8 training</p>
          </div>
        </div>
        <button onClick={fetchDatasets} className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors">
          <RefreshCw size={15} />
        </button>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-4 gap-3 mb-6 shrink-0">
        {[
          { label: 'Local Datasets', value: datasets.length, icon: FolderOpen, color: 'text-blue-400' },
          { label: 'Total Images', value: totalImgs.toLocaleString(), icon: ImageIcon, color: 'text-violet-400' },
          { label: 'Labeled Datasets', value: labeledCount, icon: Tag, color: 'text-emerald-400' },
          { label: 'Storage Used', value: `${totalMB.toFixed(1)} MB`, icon: Package, color: 'text-orange-400' },
        ].map(k => (
          <div key={k.label} className="bg-slate-800/60 border border-slate-700 rounded-xl p-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] text-slate-400">{k.label}</span>
              <k.icon size={13} className={k.color} />
            </div>
            <div className="text-xl font-bold text-white">{k.value}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-slate-900/60 rounded-xl p-1 w-fit border border-slate-800 shrink-0">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === t.id ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}>
            <t.icon size={14} />{t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
          className="flex-1 min-h-0">
          {tab === 'chat' && (
            <div className="h-full flex flex-col max-h-[65vh]">
              <ChatTab onDatasetReady={handleDatasetReady} />
            </div>
          )}
          {tab === 'browse' && <BrowseTab onJobStarted={() => setTimeout(fetchDatasets, 3000)} />}
          {tab === 'datasets' && (
            <DatasetsTab datasets={datasets} loading={loadingDs} onRefresh={fetchDatasets} onSelect={handleSelectForTraining} />
          )}
          {tab === 'training' && <TrainingTab datasets={datasets} preselect={trainPreselect} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
