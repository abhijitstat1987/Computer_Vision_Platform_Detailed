import { useState } from 'react';
import { mockAIModels } from '../lib/mockData';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from 'recharts';
import { 
  Upload, RotateCcw, CheckCircle, AlertCircle, TrendingUp,
  Activity, Wrench, BrainCircuit, RefreshCw, AlertTriangle,
  Camera, Network, Zap, ShieldAlert, BarChart3, Database,
  UserCheck, FileText, X, MapPin, Clock, Calendar, Mail
} from 'lucide-react';

export function ModelManagement() {
  const [models, setModels] = useState(mockAIModels);
  const [activeTab, setActiveTab] = useState<'registry' | 'performance'>('performance');
  const [showJustification, setShowJustification] = useState(false);

  const areaTrendData = Array.from({ length: 7 }, (_, i) => ({
    day: `Day ${i + 1}`,
    kochi: 91 + Math.random() * 8,
    bina: 94 + Math.random() * 5,
    mumbai: 85 + Math.random() * 10,
  }));

  const getStatusColor = (status: string) => {
    const colors = {
      DEPLOYED: 'bg-green-500/10 text-green-400 border-green-500/20',
      STAGING: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
      DEPRECATED: 'bg-gray-500/10 text-gray-400 border-gray-500/20'
    };
    return colors[status as keyof typeof colors] || colors.STAGING;
  };

  return (
    <div className="flex-1 overflow-y-auto relative">
      <div className="p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-white mb-2">Model Performance & Auto-MLOps</h1>
            <p className="text-gray-400">Monitor model health, validate human-in-the-loop deployments, and analyze daily area trends</p>
          </div>
          <div className="flex bg-gray-900 p-1 rounded-lg border border-gray-800">
            <button
              onClick={() => setActiveTab('performance')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${
                activeTab === 'performance' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              <Activity className="w-4 h-4" />
              Diagnostics & Auto-MLOps
            </button>
            <button
              onClick={() => setActiveTab('registry')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${
                activeTab === 'registry' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              <Database className="w-4 h-4" />
              Model Registry
            </button>
          </div>
        </div>

        {activeTab === 'performance' ? (
          <div className="space-y-6">
            {/* SLA Penalty & Overview Banner */}
            <div className="grid grid-cols-4 gap-4">
              <div className="bg-gray-900 border border-red-500/50 rounded-xl p-5 shadow-[0_0_15px_rgba(239,68,68,0.1)] relative overflow-hidden">
                <div className="absolute top-0 right-0 w-16 h-16 bg-red-500/10 rounded-bl-full" />
                <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-500"/> SLA Penalty Risk
                </h3>
                <div className="text-2xl font-black text-white">1 Model At Risk</div>
                <div className="text-xs text-red-400 mt-2">Accuracy drop below 95% threshold detected.</div>
              </div>

              <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
                <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-green-500"/> Global Accuracy
                </h3>
                <div className="text-2xl font-black text-white">96.8%</div>
                <div className="text-xs text-green-400 mt-2 flex items-center gap-1">
                  <TrendingUp className="w-3 h-3" /> +0.4% from auto-finetuning
                </div>
              </div>

              <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
                <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-yellow-500"/> Global False Positives
                </h3>
                <div className="text-2xl font-black text-white">1.2%</div>
                <div className="text-xs text-green-400 mt-2">Well below 2.0% maximum SLA.</div>
              </div>

              <div className="bg-gray-900 border border-orange-500/30 rounded-xl p-5">
                <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-orange-500"/> Pending Validation
                </h3>
                <div className="text-2xl font-black text-white text-orange-400">1 Review Req.</div>
                <div className="text-xs text-orange-400 mt-2">Human-in-the-loop action needed.</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-6">
              {/* Hardware / Camera Diagnostic Alert */}
              <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
                <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-gray-500" /> Maintenance Diagnosis
                </h3>
                <div className="bg-gray-950 rounded-lg p-4 border border-gray-800">
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex items-center gap-2">
                      <div className="p-2 bg-gray-800 rounded">
                        <Camera className="w-5 h-5 text-gray-400" />
                      </div>
                      <div>
                        <div className="font-bold text-white">CAM-012 (Site: BINA)</div>
                        <div className="text-xs text-gray-400">Fire Detection Model • Zone: STF-01</div>
                      </div>
                    </div>
                    <span className="px-2 py-1 bg-gray-800 text-gray-400 text-[10px] font-bold uppercase rounded">
                      Image Quality Issue
                    </span>
                  </div>
                  <div className="text-sm text-gray-300 mb-4">
                    <strong className="text-gray-400">LLM Diagnostic:</strong> Severe performance drop detected (from 98% to 81%). Vision LLM analysis confirms heavy dirt/oil buildup on the camera lens. This is not a model drift issue.
                  </div>
                  <div className="flex gap-2">
                    <button className="flex-1 bg-gray-800 hover:bg-gray-700 text-white py-2 rounded text-sm font-medium transition-colors">
                      Dispatch Maintenance Team
                    </button>
                  </div>
                </div>
              </div>

              {/* Active MLOps Pipeline */}
              <div className="bg-gray-900 border border-blue-900/50 rounded-xl p-6 shadow-[0_0_20px_rgba(59,130,246,0.05)]">
                <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                  <BrainCircuit className="w-5 h-5 text-blue-500" /> Auto-MLOps Pipeline Running
                </h3>
                <div className="bg-gray-950 rounded-lg p-4 border border-gray-800">
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex items-center gap-2">
                      <div className="p-2 bg-blue-500/20 rounded">
                        <Zap className="w-5 h-5 text-blue-400" />
                      </div>
                      <div>
                        <div className="font-bold text-white">PPE Detection v3.3</div>
                        <div className="text-xs text-red-400">Accuracy drop to 89% detected (Target: {'>'}95%)</div>
                      </div>
                    </div>
                    <span className="px-2 py-1 bg-orange-500/20 text-orange-400 text-[10px] font-bold uppercase rounded flex items-center gap-1 border border-orange-500/30">
                      <UserCheck className="w-3 h-3" /> Awaiting Human
                    </span>
                  </div>

                  {/* LLM Pipeline Steps */}
                  <div className="space-y-3 relative before:absolute before:inset-0 before:ml-[11px] before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-gray-700 before:to-transparent">
                    <div className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
                      <div className="flex items-center justify-center w-6 h-6 rounded-full border-2 border-green-500 bg-gray-900 text-green-500 shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 z-10">
                        <CheckCircle className="w-3 h-3" />
                      </div>
                      <div className="w-[calc(100%-2.5rem)] md:w-[calc(50%-1.5rem)] text-xs bg-gray-800 p-2 rounded">
                        <strong className="text-white">Diagnostic:</strong> LLM identified failure scenario: "Winter low-light shadows on high-vis vests."
                      </div>
                    </div>
                    
                    <div className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
                      <div className="flex items-center justify-center w-6 h-6 rounded-full border-2 border-green-500 bg-gray-900 text-green-500 shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 z-10">
                        <CheckCircle className="w-3 h-3" />
                      </div>
                      <div className="w-[calc(100%-2.5rem)] md:w-[calc(50%-1.5rem)] text-xs bg-gray-800 p-2 rounded">
                        <strong className="text-white">Data Sourcing:</strong> Collected 1000 relevant low-light images. (800 internal, 200 via internet fallback).
                      </div>
                    </div>

                    <div className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
                      <div className="flex items-center justify-center w-6 h-6 rounded-full border-2 border-green-500 bg-gray-900 text-green-500 shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 z-10">
                        <CheckCircle className="w-3 h-3" />
                      </div>
                      <div className="w-[calc(100%-2.5rem)] md:w-[calc(50%-1.5rem)] text-xs bg-gray-800 p-2 rounded">
                        <strong className="text-white">LLM Auto-labeling & Cleaning:</strong> 100% complete. Shadow augmentations applied.
                      </div>
                    </div>

                    <div className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
                      <div className="flex items-center justify-center w-6 h-6 rounded-full border-2 border-orange-500 bg-gray-900 text-orange-500 shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 z-10">
                        <UserCheck className="w-3 h-3" />
                      </div>
                      <div className="w-[calc(100%-2.5rem)] md:w-[calc(50%-1.5rem)] text-xs bg-orange-900/20 border border-orange-800/50 p-3 rounded">
                        <div className="flex items-center justify-between mb-2">
                          <strong className="text-orange-400">Human-in-the-Loop Validation</strong>
                          <span className="bg-orange-500/20 text-orange-400 px-1.5 py-0.5 rounded text-[10px] uppercase font-bold">Action Req</span>
                        </div>
                        <p className="text-gray-300 mb-3">Model fine-tuning complete. Awaiting QA Safety Team review before production deployment.</p>
                        <div className="flex flex-col gap-2">
                          <button 
                            onClick={() => setShowJustification(true)} 
                            className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2 rounded text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-lg"
                          >
                            <FileText className="w-3.5 h-3.5" /> View Justification & Approve
                          </button>
                          <button className="w-full bg-gray-800 hover:bg-gray-700 text-white py-1.5 rounded text-xs font-medium flex items-center justify-center gap-1.5 transition-colors">
                            <Mail className="w-3.5 h-3.5" /> Notify QA Team Group
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                </div>
              </div>
            </div>

            {/* Daily Monitoring & Weak Area Analysis */}
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 mt-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Activity className="w-5 h-5 text-purple-500" /> Daily Monitoring & Weak Area Analysis
                </h3>
                <select className="bg-gray-950 border border-gray-800 text-white text-sm rounded px-3 py-1.5">
                  <option>Last 7 Days</option>
                  <option>Last 30 Days</option>
                </select>
              </div>

              <div className="grid grid-cols-3 gap-6">
                {/* Accuracy Trend Chart */}
                <div className="col-span-2 bg-gray-950 rounded-lg border border-gray-800 p-4">
                  <h4 className="text-sm font-bold text-gray-400 mb-4">Model Accuracy Trend by Area</h4>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={areaTrendData} id="area-trend-chart">
                        <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                        <XAxis dataKey="day" stroke="#9CA3AF" fontSize={12} />
                        <YAxis stroke="#9CA3AF" fontSize={12} domain={[70, 100]} />
                        <Tooltip contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }} />
                        <Line type="monotone" dataKey="kochi" name="Kochi Site" stroke="#3B82F6" strokeWidth={2} dot={{r: 3}} isAnimationActive={false} />
                        <Line type="monotone" dataKey="bina" name="Bina Site" stroke="#10B981" strokeWidth={2} dot={{r: 3}} isAnimationActive={false} />
                        <Line type="monotone" dataKey="mumbai" name="Mumbai Site" stroke="#EF4444" strokeWidth={3} dot={{r: 4}} isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="space-y-4">
                  {/* Weak Areas List */}
                  <div className="bg-red-900/10 border border-red-900/30 rounded-lg p-4">
                    <h4 className="text-sm font-bold text-red-400 mb-3 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4" /> Detected Weak Areas
                    </h4>
                    <div className="space-y-3">
                      <div className="bg-gray-900/50 p-3 rounded border border-red-900/20">
                        <div className="flex justify-between items-start mb-1">
                          <span className="text-sm font-bold text-white flex items-center gap-1"><MapPin className="w-3 h-3 text-red-400"/> Mumbai - Tank Farm 2</span>
                          <span className="text-xs text-red-400 font-bold bg-red-900/30 px-1.5 py-0.5 rounded">82% Acc</span>
                        </div>
                        <div className="text-xs text-gray-400 mt-1">Consistent night shift performance drop detected due to low lighting.</div>
                      </div>
                      <div className="bg-gray-900/50 p-3 rounded border border-yellow-900/20">
                        <div className="flex justify-between items-start mb-1">
                          <span className="text-sm font-bold text-white flex items-center gap-1"><MapPin className="w-3 h-3 text-yellow-400"/> Kochi - Gate 4</span>
                          <span className="text-xs text-yellow-400 font-bold bg-yellow-900/30 px-1.5 py-0.5 rounded">88% Acc</span>
                        </div>
                        <div className="text-xs text-gray-400 mt-1">High false positive rate on delivery driver reflective jackets.</div>
                      </div>
                    </div>
                  </div>

                  {/* Camera Timeline */}
                  <div className="bg-gray-950 rounded-lg border border-gray-800 p-4">
                     <h4 className="text-sm font-bold text-gray-400 mb-3 flex items-center gap-2">
                      <Clock className="w-4 h-4" /> 24h Timeline by Camera
                    </h4>
                    <div className="space-y-3">
                      {[
                        { id: 'CAM-012', issue: false },
                        { id: 'CAM-045', issue: true },
                        { id: 'CAM-089', issue: false }
                      ].map((cam, i) => (
                        <div key={i} className="flex flex-col gap-1">
                          <div className="text-[10px] text-gray-500 font-mono">{cam.id}</div>
                          <div className="flex gap-0.5">
                            {Array.from({length: 24}).map((_, j) => {
                              const isError = cam.issue && (j > 18 || j < 4); // simulate night shift errors
                              return (
                                <div 
                                  key={j} 
                                  className={`h-3 flex-1 rounded-sm ${isError ? 'bg-red-500' : 'bg-green-500/80'}`} 
                                  title={`Hour ${j}: ${isError ? 'Errors detected' : 'OK'}`} 
                                />
                              )
                            })}
                          </div>
                        </div>
                      ))}
                      <div className="flex justify-between text-[10px] text-gray-600 mt-1">
                        <span>00:00</span>
                        <span>12:00</span>
                        <span>23:59</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Deployed Model Performance Log */}
            <div className="bg-gray-900 rounded-xl border border-gray-800 p-6 mt-6">
              <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                <Network className="w-5 h-5" /> Cross-Camera Performance Metrics
              </h3>
              <p className="text-sm text-gray-400 mb-4">
                Validating model deployments across all 152 camera streams. SLA Target: &gt;95% Accuracy, {'<'}2% False Positives.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-800">
                      <th className="py-3 px-4 text-xs font-semibold text-gray-500 uppercase">Camera Node</th>
                      <th className="py-3 px-4 text-xs font-semibold text-gray-500 uppercase">Deployed Model</th>
                      <th className="py-3 px-4 text-xs font-semibold text-gray-500 uppercase">Accuracy</th>
                      <th className="py-3 px-4 text-xs font-semibold text-gray-500 uppercase">False Positives</th>
                      <th className="py-3 px-4 text-xs font-semibold text-gray-500 uppercase">Status</th>
                      <th className="py-3 px-4 text-xs font-semibold text-gray-500 uppercase text-right">Action taken</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800">
                    <tr className="hover:bg-gray-800/30">
                      <td className="py-3 px-4 font-medium text-white text-sm">CAM-001 (Bina)</td>
                      <td className="py-3 px-4 text-gray-300 text-sm">Fire Detection v2.1</td>
                      <td className="py-3 px-4 text-green-400 font-bold text-sm">98.2%</td>
                      <td className="py-3 px-4 text-green-400 text-sm">0.4%</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-1 bg-green-900/30 text-green-400 text-[10px] rounded">SLA MET</span>
                      </td>
                      <td className="py-3 px-4 text-right text-gray-500 text-xs">Monitoring</td>
                    </tr>
                    <tr className="hover:bg-gray-800/30">
                      <td className="py-3 px-4 font-medium text-white text-sm">CAM-012 (Bina)</td>
                      <td className="py-3 px-4 text-gray-300 text-sm">Fire Detection v2.1</td>
                      <td className="py-3 px-4 text-red-400 font-bold text-sm">81.5%</td>
                      <td className="py-3 px-4 text-yellow-400 text-sm">1.8%</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-1 bg-orange-900/30 text-orange-400 text-[10px] rounded">CAMERA FAULT</span>
                      </td>
                      <td className="py-3 px-4 text-right text-orange-400 text-xs">Maint. Notified</td>
                    </tr>
                    <tr className="hover:bg-gray-800/30 bg-red-900/10">
                      <td className="py-3 px-4 font-medium text-white text-sm">CAM-045 (Kochi)</td>
                      <td className="py-3 px-4 text-gray-300 text-sm">PPE Detection v3.3</td>
                      <td className="py-3 px-4 text-red-400 font-bold text-sm">89.1%</td>
                      <td className="py-3 px-4 text-red-400 text-sm">3.5%</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-1 bg-red-900/30 text-red-400 text-[10px] rounded font-bold">SLA BREACH</span>
                      </td>
                      <td className="py-3 px-4 text-right text-blue-400 text-xs font-bold">Auto-MLOps Triggered</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-white">Model Version History</h2>
              <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors">
                <Upload className="w-4 h-4" />
                Upload Manual Weights
              </button>
            </div>
            <div className="grid grid-cols-3 gap-6">
              {models.map((model) => {
                const isDeployed = model.status === 'DEPLOYED';
                const hasNewerVersion = models.some(m =>
                  m.usecaseType === model.usecaseType &&
                  m.status === 'STAGING' &&
                  (m.mapAt50 || 0) > (model.mapAt50 || 0)
                );

                return (
                  <div key={model.id} className="bg-gray-900 rounded-lg border border-gray-800 p-6">
                    <div className="flex items-start justify-between mb-4">
                      <div>
                        <h3 className="font-bold text-white text-lg mb-1">
                          {model.usecaseType.toUpperCase()}
                          {model.subType && ` - ${model.subType}`}
                        </h3>
                        <p className="text-sm text-gray-400">Version {model.version}</p>
                      </div>
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusColor(model.status)}`}>
                        {model.status}
                      </span>
                    </div>

                    {hasNewerVersion && isDeployed && (
                      <div className="mb-4 p-3 bg-blue-900/20 border border-blue-800 rounded-lg flex items-start gap-2">
                        <TrendingUp className="w-4 h-4 text-blue-400 mt-0.5" />
                        <div className="text-xs text-blue-300">
                          A newer model version with better accuracy is available
                        </div>
                      </div>
                    )}

                    <div className="space-y-3 mb-4">
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-gray-400">Accuracy (mAP@50)</span>
                        <span className="text-white font-bold">
                          {model.mapAt50 ? `${(model.mapAt50 * 100).toFixed(1)}%` : 'N/A'}
                        </span>
                      </div>
                      <div className="w-full bg-gray-800 rounded-full h-2">
                        <div
                          className="bg-green-500 h-2 rounded-full"
                          style={{ width: `${(model.mapAt50 || 0) * 100}%` }}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <div className="text-gray-400 mb-1">Precision</div>
                          <div className="text-white font-medium">
                            {model.precision ? `${(model.precision * 100).toFixed(1)}%` : 'N/A'}
                          </div>
                        </div>
                        <div>
                          <div className="text-gray-400 mb-1">False Positives</div>
                          <div className="text-white font-medium">
                            {model.recall ? `${((1 - model.recall) * 10).toFixed(1)}%` : 'N/A'}
                          </div>
                        </div>
                      </div>
                    </div>

                    {model.deployedAt && (
                      <div className="text-xs text-gray-500 mb-4">
                        Deployed on {new Date(model.deployedAt).toLocaleDateString()}
                      </div>
                    )}

                    <div className="space-y-2">
                      {model.status === 'STAGING' ? (
                        <button className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors">
                          <CheckCircle className="w-4 h-4" />
                          Deploy to Production
                        </button>
                      ) : model.status === 'DEPLOYED' ? (
                        <button className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg transition-colors">
                          <RotateCcw className="w-4 h-4" />
                          Rollback
                        </button>
                      ) : null}

                      <button className="w-full px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-sm transition-colors">
                        View Metrics
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Human-in-the-loop Justification Modal */}
      {showJustification && (
        <div className="absolute inset-0 bg-black/80 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
          <div className="bg-gray-900 border border-gray-700 rounded-xl w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-2xl relative">
            <div className="sticky top-0 bg-gray-900/95 backdrop-blur border-b border-gray-800 p-5 flex items-center justify-between z-10">
              <div>
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-blue-500" />
                  Model Finetune Justification Document
                </h2>
                <div className="text-sm text-gray-400 mt-1 flex items-center gap-4">
                  <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5"/> Generated Today</span>
                  <span>• PPE Detection v3.4</span>
                </div>
              </div>
              <button onClick={() => setShowJustification(false)} className="p-2 hover:bg-gray-800 rounded-lg text-gray-400 hover:text-white transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>
            
            <div className="p-6 space-y-6">
              {/* Executive Summary */}
              <div className="bg-gray-950 p-5 rounded-lg border border-gray-800">
                <h3 className="text-lg font-bold text-white mb-3">1. Executive Summary & Context</h3>
                <p className="text-gray-300 text-sm leading-relaxed mb-5">
                  Over the past 72 hours, <strong>CAM-045 (Kochi)</strong> and <strong>CAM-012 (Mumbai)</strong> exhibited a 14% drop in PPE Detection accuracy (falling to 81%, below our 95% SLA threshold). 
                  Vision LLM Diagnostics confirmed this is <strong>not a hardware/lens failure</strong>, but a model drift issue caused by the recent transition to winter shifts. 
                  Low-sun angles and long shadows at dawn/dusk are creating false negatives on high-visibility vests.
                </p>
                <div className="grid grid-cols-3 gap-4">
                  <div className="bg-gray-900 p-4 rounded-lg border border-gray-800">
                    <div className="text-gray-500 text-xs uppercase font-bold mb-1">Impacted Nodes</div>
                    <div className="text-white font-bold text-base flex items-center gap-2"><Camera className="w-4 h-4 text-blue-400"/> 4 Cameras across 2 Sites</div>
                  </div>
                  <div className="bg-gray-900 p-4 rounded-lg border border-red-900/30">
                    <div className="text-red-500/80 text-xs uppercase font-bold mb-1">Financial Risk</div>
                    <div className="text-red-400 font-bold text-base flex items-center gap-2"><ShieldAlert className="w-4 h-4 text-red-500"/> SLA Penalty Triggered</div>
                  </div>
                  <div className="bg-gray-900 p-4 rounded-lg border border-green-900/30">
                    <div className="text-green-500/80 text-xs uppercase font-bold mb-1">Proposed Action</div>
                    <div className="text-green-400 font-bold text-base flex items-center gap-2"><Upload className="w-4 h-4 text-green-500"/> Deploy v3.4 Weights</div>
                  </div>
                </div>
              </div>

              {/* Visual Evidence */}
              <div>
                <h3 className="text-lg font-bold text-white mb-4">2. Visual Evidence & Edge Cases</h3>
                <div className="grid grid-cols-2 gap-6">
                  <div className="bg-gray-950 rounded-lg border border-red-900/50 overflow-hidden shadow-[0_0_15px_rgba(239,68,68,0.05)]">
                    <div className="p-3 bg-red-900/20 border-b border-red-900/30">
                      <span className="text-red-400 font-bold text-sm flex items-center gap-2"><AlertTriangle className="w-4 h-4"/> Previous Model (v3.3) - False Negative</span>
                    </div>
                    <div className="h-48 bg-gray-900 relative flex items-center justify-center">
                      {/* Simulated image bg */}
                      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-gray-800 to-gray-950"></div>
                      <div className="border-2 border-red-500 border-dashed w-24 h-40 absolute right-[30%] top-4 bg-red-500/10">
                        <span className="bg-red-500 text-white text-[10px] px-1.5 py-0.5 font-bold absolute -top-5 -left-0.5 whitespace-nowrap shadow-sm">Vest Not Detected</span>
                      </div>
                      <div className="z-10 flex flex-col items-center opacity-50">
                        <Camera className="w-8 h-8 mb-2 text-gray-500"/>
                        <span className="text-xs text-gray-500 font-medium">CAM-045 Frame 8821</span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="bg-gray-950 rounded-lg border border-green-900/50 overflow-hidden shadow-[0_0_15px_rgba(34,197,94,0.05)]">
                    <div className="p-3 bg-green-900/20 border-b border-green-900/30">
                      <span className="text-green-400 font-bold text-sm flex items-center gap-2"><CheckCircle className="w-4 h-4"/> Proposed Model (v3.4) - True Positive</span>
                    </div>
                    <div className="h-48 bg-gray-900 relative flex items-center justify-center">
                       {/* Simulated image bg */}
                      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-gray-800 to-gray-950"></div>
                      <div className="border-2 border-green-500 w-24 h-40 absolute right-[30%] top-4 bg-green-500/10">
                        <span className="bg-green-500 text-white text-[10px] px-1.5 py-0.5 font-bold absolute -top-5 -left-0.5 whitespace-nowrap shadow-sm">Vest (98% Conf)</span>
                      </div>
                      <div className="z-10 flex flex-col items-center opacity-50">
                        <Camera className="w-8 h-8 mb-2 text-gray-500"/>
                        <span className="text-xs text-gray-500 font-medium">Validation Frame 8821</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Data Sourcing & Finetuning Metrics */}
              <div className="bg-gray-950 p-5 rounded-lg border border-gray-800">
                <h3 className="text-lg font-bold text-white mb-4">3. Resolution & Retraining Data</h3>
                <div className="grid grid-cols-2 gap-8">
                  <div>
                    <h4 className="text-sm font-bold text-gray-400 mb-3 flex items-center gap-2"><Database className="w-4 h-4"/> Dataset Augmentation Strategy</h4>
                    <ul className="space-y-3 text-sm text-gray-300">
                      <li className="flex items-start gap-2">
                        <CheckCircle className="w-4 h-4 text-green-500 mt-0.5 shrink-0"/> 
                        <span>Sourced 800 hard-negative internal frames matching exact shadow profiles.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle className="w-4 h-4 text-green-500 mt-0.5 shrink-0"/> 
                        <span>Scraped 200 external internet images (low light safety vests) to prevent overfitting.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle className="w-4 h-4 text-green-500 mt-0.5 shrink-0"/> 
                        <span>Applied AI Auto-Labeling and Synthetic Gamma/Shadow adjustments.</span>
                      </li>
                    </ul>
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-gray-400 mb-3 flex items-center gap-2"><Activity className="w-4 h-4"/> Validation Results (v3.4)</h4>
                     <div className="space-y-3">
                      <div className="bg-gray-900 p-3 rounded border border-gray-800 flex items-center justify-between">
                        <span className="text-sm text-gray-300">Global Accuracy:</span> 
                        <span className="text-green-400 font-bold flex items-center gap-1">96.8% <TrendingUp className="w-3 h-3"/></span>
                      </div>
                      <div className="bg-gray-900 p-3 rounded border border-gray-800 flex items-center justify-between">
                        <span className="text-sm text-gray-300">False Positive Rate:</span> 
                        <span className="text-green-400 font-bold flex items-center gap-1">1.1% (SLA Met)</span>
                      </div>
                      <div className="bg-gray-900 p-3 rounded border border-gray-800 flex items-center justify-between">
                        <span className="text-sm text-gray-300">Inference Speed:</span> 
                        <span className="text-gray-400 font-bold">24ms (No Change)</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

            </div>
            
            {/* Footer Actions */}
            <div className="sticky bottom-0 bg-gray-900/95 backdrop-blur border-t border-gray-800 p-5 flex justify-end gap-3 rounded-b-xl z-10">
              <button onClick={() => setShowJustification(false)} className="px-6 py-2.5 bg-gray-800 hover:bg-gray-700 text-white rounded-lg font-medium text-sm transition-colors">
                Request Changes / Reject
              </button>
              <button 
                onClick={() => setShowJustification(false)}
                className="px-6 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium text-sm transition-colors flex items-center gap-2 shadow-[0_0_15px_rgba(22,163,74,0.3)]"
              >
                <UserCheck className="w-4 h-4" />
                Approve & Deploy to Production
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}