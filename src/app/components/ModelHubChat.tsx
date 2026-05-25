import { useState, useRef, useEffect, useCallback } from 'react';
import {
  X, Send, Loader2, Download, ExternalLink, Database, Cpu,
  Image as ImageIcon, RefreshCw, ChevronDown, ChevronUp, Bot, User
} from 'lucide-react';

interface HfModel {
  id: string;
  name: string;
  downloads: number;
  likes: number;
  tags: string[];
  url: string;
  pt_files: string[];
  description: string;
}

interface GithubRepo {
  full_name: string;
  description: string;
  stars: number;
  url: string;
  releases_url: string;
  release_assets: { name: string; download_url: string; size_mb: number }[];
}

interface HfDataset {
  id: string;
  downloads: number;
  likes: number;
  tags: string[];
  url: string;
  sample_images: string[];
}

interface RoboflowLink {
  query: string;
  url: string;
  description: string;
}

interface KaggleLink {
  query: string;
  url: string;
  description: string;
}

interface ChatResult {
  message: string;
  parsed: {
    search_query: string;
    usecase: string;
    model_size: string;
    framework: string;
    want_dataset: boolean;
    want_images: boolean;
    want_model: boolean;
  };
  hf_models: HfModel[];
  github_repos: GithubRepo[];
  hf_datasets: HfDataset[];
  roboflow: RoboflowLink[];
  kaggle: KaggleLink[];
  annotated_image_links: { source: string; url: string; description: string }[];
  total_models_found: number;
  total_datasets_found: number;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  result?: ChatResult;
  loading?: boolean;
}

interface DownloadingUrl {
  url: string;
  save_as: string;
  progress: 'pending' | 'done' | 'failed';
  error?: string;
}

interface Props {
  onClose: () => void;
}

const INFER_BASE = 'http://localhost:5001';

const EXAMPLE_PROMPTS = [
  'Find a PPE detection model for hardhat and vest',
  'Get a fire and smoke detection YOLO model',
  'Download annotated fall detection images',
  'Find intrusion detection model for construction sites',
  'Get a small fast model for person detection',
];

export function ModelHubChat({ onClose }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Hi! I can help you find and download AI models or annotated datasets from HuggingFace, GitHub, Roboflow, and Kaggle. Tell me what you need — e.g. "find a PPE detection YOLO model" or "download fire detection annotated images".',
    },
  ]);
  const [input, setInput]               = useState('');
  const [sending, setSending]           = useState(false);
  const [downloading, setDownloading]   = useState<Record<string, DownloadingUrl>>({});
  const [expandedCard, setExpandedCard] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef  = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = useCallback(async (text: string) => {
    if (!text.trim() || sending) return;
    const userMsg: ChatMessage = { role: 'user', text: text.trim() };
    const loadingMsg: ChatMessage = { role: 'assistant', text: '', loading: true };
    setMessages(prev => [...prev, userMsg, loadingMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await fetch(`${INFER_BASE}/hub/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text.trim() }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: ChatResult = await res.json();
      setMessages(prev => [
        ...prev.slice(0, -1),
        { role: 'assistant', text: data.message, result: data },
      ]);
    } catch (err: any) {
      setMessages(prev => [
        ...prev.slice(0, -1),
        { role: 'assistant', text: `Error: ${err.message || 'Could not reach inference service. Make sure it is running on port 5001.'}` },
      ]);
    } finally {
      setSending(false);
    }
  }, [sending]);

  const downloadUrl = async (url: string, save_as: string, key: string) => {
    setDownloading(prev => ({ ...prev, [key]: { url, save_as, progress: 'pending' } }));
    try {
      const res = await fetch(`${INFER_BASE}/hub/download-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, save_as }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.detail || `HTTP ${res.status}`);
      }
      setDownloading(prev => ({ ...prev, [key]: { ...prev[key], progress: 'done' } }));
    } catch (err: any) {
      setDownloading(prev => ({ ...prev, [key]: { ...prev[key], progress: 'failed', error: err.message } }));
    }
  };

  const downloadImages = async (dataset_id: string) => {
    const key = `img_${dataset_id}`;
    setDownloading(prev => ({ ...prev, [key]: { url: '', save_as: '', progress: 'pending' } }));
    try {
      const res = await fetch(`${INFER_BASE}/hub/download-images`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataset_id, n: 20 }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setDownloading(prev => ({ ...prev, [key]: { ...prev[key], progress: 'done' } }));
      setMessages(prev => [...prev, {
        role: 'assistant',
        text: `Downloaded ${data.count} sample images from "${dataset_id}" to services/inference-engine/test_images/`,
      }]);
    } catch (err: any) {
      setDownloading(prev => ({ ...prev, [key]: { ...prev[key], progress: 'failed', error: err.message } }));
    }
  };

  const dlIcon = (key: string) => {
    const s = downloading[key];
    if (!s) return <Download className="w-3.5 h-3.5" />;
    if (s.progress === 'pending') return <Loader2 className="w-3.5 h-3.5 animate-spin" />;
    if (s.progress === 'done')    return <span className="text-green-400 text-xs">✓</span>;
    return <span className="text-red-400 text-xs">✗</span>;
  };

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-4xl h-[90vh] flex flex-col shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-violet-900/40 border border-violet-700/50 flex items-center justify-center">
              <Bot className="w-5 h-5 text-violet-400" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">AI Model Hub</h2>
              <p className="text-xs text-gray-400">Chat to find &amp; download models from HuggingFace · GitHub · Roboflow · Kaggle</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((msg, idx) => (
            <div key={idx} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {msg.role === 'assistant' && (
                <div className="w-7 h-7 rounded-full bg-violet-800 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4 text-violet-200" />
                </div>
              )}

              <div className={`max-w-[85%] ${msg.role === 'user' ? 'items-end' : 'items-start'} flex flex-col gap-2`}>
                {/* Bubble */}
                <div className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-violet-600 text-white rounded-br-sm'
                    : 'bg-gray-800 text-gray-200 rounded-bl-sm'
                }`}>
                  {msg.loading
                    ? <span className="flex items-center gap-2 text-gray-400"><Loader2 className="w-4 h-4 animate-spin" />Searching…</span>
                    : msg.text
                  }
                </div>

                {/* Results */}
                {msg.result && <ResultCards result={msg.result} expandedCard={expandedCard} setExpandedCard={setExpandedCard} downloading={downloading} downloadUrl={downloadUrl} downloadImages={downloadImages} dlIcon={dlIcon} />}
              </div>

              {msg.role === 'user' && (
                <div className="w-7 h-7 rounded-full bg-gray-700 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-4 h-4 text-gray-300" />
                </div>
              )}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Example prompts */}
        {messages.length <= 2 && (
          <div className="px-4 pb-2 flex flex-wrap gap-2">
            {EXAMPLE_PROMPTS.map(p => (
              <button
                key={p}
                onClick={() => send(p)}
                className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white text-xs rounded-lg border border-gray-700 transition-colors"
              >
                {p}
              </button>
            ))}
          </div>
        )}

        {/* Input */}
        <div className="p-4 border-t border-gray-800 shrink-0">
          <div className="flex gap-2 items-end">
            <textarea
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }}
              placeholder="Ask: 'find a PPE hardhat detection model' or 'download annotated fire images'…"
              rows={2}
              className="flex-1 px-3 py-2.5 bg-gray-800 border border-gray-700 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-violet-500 resize-none"
            />
            <button
              onClick={() => send(input)}
              disabled={!input.trim() || sending}
              className="p-3 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl transition-colors"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-xs text-gray-600 mt-1.5">Enter to send · Shift+Enter for newline</p>
        </div>
      </div>
    </div>
  );
}


// ── Result cards sub-component ─────────────────────────────────────────────────

interface ResultCardsProps {
  result: ChatResult;
  expandedCard: string | null;
  setExpandedCard: (k: string | null) => void;
  downloading: Record<string, DownloadingUrl>;
  downloadUrl: (url: string, save_as: string, key: string) => void;
  downloadImages: (dataset_id: string) => void;
  dlIcon: (key: string) => React.ReactNode;
}

function ResultCards({ result, expandedCard, setExpandedCard, downloading, downloadUrl, downloadImages, dlIcon }: ResultCardsProps) {
  const toggle = (k: string) => setExpandedCard(expandedCard === k ? null : k);

  return (
    <div className="w-full space-y-3">
      {/* Stats bar */}
      <div className="flex gap-4 text-xs text-gray-400">
        {result.total_models_found > 0   && <span className="flex items-center gap-1"><Cpu className="w-3 h-3 text-indigo-400" />{result.total_models_found} models</span>}
        {result.total_datasets_found > 0 && <span className="flex items-center gap-1"><Database className="w-3 h-3 text-teal-400" />{result.total_datasets_found} datasets</span>}
        {result.parsed?.usecase          && <span className="px-2 py-0.5 bg-gray-800 rounded text-gray-400">usecase: {result.parsed.usecase}</span>}
      </div>

      {/* HuggingFace models */}
      {result.hf_models?.length > 0 && (
        <Section title="HuggingFace Models" icon={<Cpu className="w-4 h-4 text-indigo-400" />} count={result.hf_models.length} expandKey="hf_models" expandedCard={expandedCard} toggle={toggle}>
          {result.hf_models.map((m, i) => (
            <ModelCard key={m.id} title={m.name || m.id} sub={m.id} meta={`↓ ${(m.downloads/1000).toFixed(0)}k  ♥ ${m.likes}`} url={m.url} tags={m.tags.slice(0, 4)}>
              {m.pt_files.length > 0
                ? m.pt_files.map((f, fi) => {
                    const dlUrl = `https://huggingface.co/${m.id}/resolve/main/${f}`;
                    const key   = `hf_${m.id}_${fi}`;
                    return (
                      <button key={f} onClick={() => downloadUrl(dlUrl, f, key)}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs rounded-lg transition-colors">
                        {dlIcon(key)} {f}
                      </button>
                    );
                  })
                : <span className="text-xs text-gray-500">No .pt files found — open HF page to download manually</span>
              }
            </ModelCard>
          ))}
        </Section>
      )}

      {/* GitHub repos */}
      {result.github_repos?.length > 0 && (
        <Section title="GitHub Repositories" icon={<Cpu className="w-4 h-4 text-gray-400" />} count={result.github_repos.length} expandKey="github" expandedCard={expandedCard} toggle={toggle}>
          {result.github_repos.map((r, i) => (
            <ModelCard key={r.full_name} title={r.full_name} sub={r.description || ''} meta={`★ ${r.stars}`} url={r.url} tags={[]}>
              {r.release_assets?.length > 0
                ? r.release_assets.map((a, ai) => {
                    const key = `gh_${r.full_name}_${ai}`.replace(/\//g, '_');
                    return (
                      <button key={a.name} onClick={() => downloadUrl(a.download_url, a.name, key)}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-gray-700 hover:bg-gray-600 text-white text-xs rounded-lg transition-colors">
                        {dlIcon(key)} {a.name} ({a.size_mb} MB)
                      </button>
                    );
                  })
                : <a href={r.releases_url} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs text-blue-400 hover:underline">
                    View releases <ExternalLink className="w-3 h-3" />
                  </a>
              }
            </ModelCard>
          ))}
        </Section>
      )}

      {/* HuggingFace datasets */}
      {result.hf_datasets?.length > 0 && (
        <Section title="HuggingFace Datasets" icon={<Database className="w-4 h-4 text-teal-400" />} count={result.hf_datasets.length} expandKey="hf_ds" expandedCard={expandedCard} toggle={toggle}>
          {result.hf_datasets.map((ds, i) => {
            const imgKey = `img_${ds.id}`;
            return (
              <ModelCard key={ds.id} title={ds.id} sub="" meta={`↓ ${(ds.downloads/1000).toFixed(0)}k  ♥ ${ds.likes}`} url={ds.url} tags={ds.tags.slice(0, 4)}>
                <button onClick={() => downloadImages(ds.id)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs rounded-lg transition-colors">
                  {dlIcon(imgKey)}<ImageIcon className="w-3.5 h-3.5" /> Download sample images
                </button>
              </ModelCard>
            );
          })}
        </Section>
      )}

      {/* Roboflow + Kaggle links */}
      {(result.roboflow?.length > 0 || result.kaggle?.length > 0 || result.annotated_image_links?.length > 0) && (
        <Section title="Annotated Datasets &amp; Images" icon={<ImageIcon className="w-4 h-4 text-orange-400" />} count={(result.roboflow?.length ?? 0) + (result.kaggle?.length ?? 0) + (result.annotated_image_links?.length ?? 0)} expandKey="annot" expandedCard={expandedCard} toggle={toggle}>
          {[
            ...(result.roboflow ?? []).map(r => ({ label: 'Roboflow', ...r })),
            ...(result.kaggle ?? []).map(k => ({ label: 'Kaggle', ...k })),
            ...(result.annotated_image_links ?? []).map(a => ({ label: a.source, url: a.url, description: a.description, query: '' })),
          ].map((item, i) => (
            <a key={i} href={item.url} target="_blank" rel="noreferrer"
              className="flex items-center justify-between p-3 bg-gray-800 hover:bg-gray-750 border border-gray-700 rounded-xl text-sm group transition-colors">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="px-1.5 py-0.5 bg-orange-800/50 text-orange-300 text-xs rounded">{item.label}</span>
                  <span className="text-white font-medium truncate">{item.query || item.description}</span>
                </div>
                <p className="text-xs text-gray-500 truncate">{item.url}</p>
              </div>
              <ExternalLink className="w-4 h-4 text-gray-500 group-hover:text-blue-400 shrink-0 ml-2" />
            </a>
          ))}
        </Section>
      )}
    </div>
  );
}


// ── Helpers ────────────────────────────────────────────────────────────────────

function Section({ title, icon, count, expandKey, expandedCard, toggle, children }: {
  title: string; icon: React.ReactNode; count: number; expandKey: string;
  expandedCard: string | null; toggle: (k: string) => void; children: React.ReactNode;
}) {
  const open = expandedCard === expandKey || count <= 2;
  return (
    <div className="border border-gray-800 rounded-xl overflow-hidden">
      <button onClick={() => toggle(expandKey)}
        className="w-full flex items-center justify-between p-3 bg-gray-800/60 hover:bg-gray-800 transition-colors">
        <div className="flex items-center gap-2">
          {icon}
          <span className="text-sm font-semibold text-white">{title}</span>
          <span className="px-1.5 py-0.5 bg-gray-700 text-gray-400 text-xs rounded">{count}</span>
        </div>
        {count > 2 && (open ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />)}
      </button>
      {open && <div className="p-3 space-y-2 bg-gray-900">{children}</div>}
    </div>
  );
}

function ModelCard({ title, sub, meta, url, tags, children }: {
  title: string; sub: string; meta: string; url: string; tags: string[]; children: React.ReactNode;
}) {
  return (
    <div className="p-3 bg-gray-800 border border-gray-700 rounded-xl">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex-1 min-w-0">
          <div className="font-medium text-sm text-white truncate">{title}</div>
          {sub && <div className="text-xs text-gray-500 truncate">{sub}</div>}
          <div className="text-xs text-gray-500 mt-0.5">{meta}</div>
        </div>
        <a href={url} target="_blank" rel="noreferrer" className="text-gray-500 hover:text-blue-400 shrink-0">
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-2">
          {tags.map(t => <span key={t} className="px-1.5 py-0.5 bg-gray-700 text-gray-400 text-xs rounded">{t}</span>)}
        </div>
      )}
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
