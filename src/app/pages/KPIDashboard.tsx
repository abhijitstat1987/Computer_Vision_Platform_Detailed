import { useState } from 'react';
import { useStore } from '../lib/store';
import { usecaseTypes } from '../lib/mockData';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { TrendingUp, TrendingDown, Activity, AlertTriangle, CheckCircle, Clock, Bot, Code, Database, Copy, Play, Save, Table2, LineChart as LineChartIcon, BarChart2, Terminal } from 'lucide-react';

export function KPIDashboard() {
  const violations = useStore((state) => state.violations);
  const [activeTab, setActiveTab] = useState<'monitoring' | 'builder'>('builder');
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedKPI, setGeneratedKPI] = useState<any>(null);

  // New states for testing and visualization
  const [previewData, setPreviewData] = useState<any[] | null>(null);
  const [chartType, setChartType] = useState<'table' | 'line' | 'bar'>('table');

  const [publishedAPIs, setPublishedAPIs] = useState([
    {
      id: 'api-1',
      name: 'High-Risk Zone Safety Index',
      endpoint: '/api/v1/kpi/safety-index-high-risk',
      method: 'GET',
      status: 'Active',
      calls: 12450
    },
    {
      id: 'api-2',
      name: 'Contractor PPE Compliance',
      endpoint: '/api/v1/kpi/contractor-ppe-daily',
      method: 'GET',
      status: 'Active',
      calls: 8320
    }
  ]);

  const handleGenerateKPI = () => {
    if (!prompt) return;
    setIsGenerating(true);
    setPreviewData(null); // Reset previous preview
    setTimeout(() => {
      setGeneratedKPI({
        name: "Custom Safety Violation Trend",
        description: prompt,
        sql: "SELECT DATE_TRUNC('hour', timestamp) as time, COUNT(*) as violations FROM events WHERE zone_type = 'high_risk' GROUP BY 1",
        schema: {
          time: "timestamp",
          violations: "integer"
        }
      });
      setIsGenerating(false);
    }, 1500);
  };

  const handleTestAndVisualize = () => {
    // Generate mock data representing the results of the KPI's underlying SQL
    const mockData = Array.from({ length: 7 }, (_, i) => ({
      time: `2023-11-0${i + 1}`,
      violations: Math.floor(Math.random() * 40) + 5
    }));
    setPreviewData(mockData);
    setChartType('bar'); // Default to a chart view to show it off
  };

  const handlePublishAPI = () => {
    if (!generatedKPI) return;
    setPublishedAPIs(prev => [...prev, {
      id: `api-${Date.now()}`,
      name: generatedKPI.name,
      endpoint: `/api/v1/kpi/custom-${Date.now().toString().slice(-4)}`,
      method: 'GET',
      status: 'Active',
      calls: 0
    }]);
    setGeneratedKPI(null);
    setPreviewData(null);
    setPrompt('');
  };

  const overallKPIs = {
    systemUptime: 99.7,
    falseAlarmRate: 2.3,
    avgResponseTime: 8.5,
    totalDetections: violations.length
  };

  const usecaseKPIs = usecaseTypes.map(uc => {
    const ucViolations = violations.filter(v => v.usecaseType === uc.id);
    const totalCameras = 16;
    const enabledCameras = Math.floor(totalCameras * (0.5 + Math.random() * 0.5));
    const avgConfidence = ucViolations.reduce((sum, v) => sum + v.confidence, 0) / ucViolations.length || 0;
    const faRate = (Math.random() * 5).toFixed(1);
    const targetMet = parseFloat(faRate) < 3 && avgConfidence > 0.75;

    return {
      id: uc.id,
      name: uc.name,
      enabledCameras,
      totalCameras,
      detections: ucViolations.length,
      faRate: parseFloat(faRate),
      avgConfidence: avgConfidence,
      targetMet
    };
  });

  const trendData = Array.from({ length: 30 }, (_, i) => ({
    day: `Day ${i + 1}`,
    violations: Math.floor(20 + Math.random() * 30),
    falseAlarms: Math.floor(1 + Math.random() * 3)
  }));

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-white mb-2">KPIs & API Gateway</h1>
            <p className="text-gray-400">Monitor system performance or build custom KPIs via Plain English to publish as REST APIs</p>
          </div>
          <div className="flex bg-gray-900 p-1 rounded-lg border border-gray-800">
            <button
              onClick={() => setActiveTab('monitoring')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${
                activeTab === 'monitoring' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              <Activity className="w-4 h-4" />
              Standard Dashboard
            </button>
            <button
              onClick={() => setActiveTab('builder')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${
                activeTab === 'builder' ? 'bg-purple-600 text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              <Bot className="w-4 h-4" />
              LLM KPI Builder & APIs
            </button>
          </div>
        </div>

        {activeTab === 'monitoring' ? (
          <>
            {/* Overall KPIs */}
            <div className="grid grid-cols-4 gap-4 mb-8">
              <div className="bg-gradient-to-br from-blue-600 to-blue-700 rounded-lg p-6">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-blue-100 text-sm">System Uptime</div>
                  <Activity className="w-5 h-5 text-blue-200" />
                </div>
                <div className="text-3xl font-bold text-white mb-1">{overallKPIs.systemUptime}%</div>
                <div className="flex items-center gap-1 text-xs text-blue-200">
                  <TrendingUp className="w-3 h-3" />
                  <span>+0.2% from last month</span>
                </div>
              </div>

              <div className="bg-gradient-to-br from-green-600 to-green-700 rounded-lg p-6">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-green-100 text-sm">False Alarm Rate</div>
                  <CheckCircle className="w-5 h-5 text-green-200" />
                </div>
                <div className="text-3xl font-bold text-white mb-1">{overallKPIs.falseAlarmRate}/hr</div>
                <div className="flex items-center gap-1 text-xs text-green-200">
                  <TrendingDown className="w-3 h-3" />
                  <span>-0.5 from last week</span>
                </div>
              </div>

              <div className="bg-gradient-to-br from-orange-600 to-orange-700 rounded-lg p-6">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-orange-100 text-sm">Avg Response Time</div>
                  <Clock className="w-5 h-5 text-orange-200" />
                </div>
                <div className="text-3xl font-bold text-white mb-1">{overallKPIs.avgResponseTime} min</div>
                <div className="flex items-center gap-1 text-xs text-orange-200">
                  <TrendingDown className="w-3 h-3" />
                  <span>-1.2 min improvement</span>
                </div>
              </div>

              <div className="bg-gradient-to-br from-purple-600 to-purple-700 rounded-lg p-6">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-purple-100 text-sm">Total Detections</div>
                  <AlertTriangle className="w-5 h-5 text-purple-200" />
                </div>
                <div className="text-3xl font-bold text-white mb-1">{overallKPIs.totalDetections}</div>
                <div className="text-xs text-purple-200">Last 7 days</div>
              </div>
            </div>

            {/* Trend Chart */}
            <div className="bg-gray-900 rounded-lg p-6 border border-gray-800 mb-8">
              <h3 className="font-bold text-white mb-4">30-Day Violation Trend</h3>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={trendData} id="kpi-trend-chart">
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis dataKey="day" stroke="#9CA3AF" />
                  <YAxis stroke="#9CA3AF" />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151' }}
                    labelStyle={{ color: '#fff' }}
                  />
                  <Line type="monotone" dataKey="violations" stroke="#3B82F6" strokeWidth={2} isAnimationActive={false} />
                  <Line type="monotone" dataKey="falseAlarms" stroke="#EF4444" strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Per-Usecase KPIs */}
            <div className="bg-gray-900 rounded-lg border border-gray-800">
              <div className="p-6 border-b border-gray-800">
                <h3 className="font-bold text-white">Per-Usecase Performance</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800">
                    <tr>
                      <th className="px-6 py-4 text-left text-xs font-medium text-gray-400 uppercase">Usecase</th>
                      <th className="px-6 py-4 text-left text-xs font-medium text-gray-400 uppercase">Enabled Cameras</th>
                      <th className="px-6 py-4 text-left text-xs font-medium text-gray-400 uppercase">Detections</th>
                      <th className="px-6 py-4 text-left text-xs font-medium text-gray-400 uppercase">FA Rate/hr</th>
                      <th className="px-6 py-4 text-left text-xs font-medium text-gray-400 uppercase">Avg Confidence</th>
                      <th className="px-6 py-4 text-left text-xs font-medium text-gray-400 uppercase">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800">
                    {usecaseKPIs.map((kpi) => (
                      <tr key={kpi.id} className="hover:bg-gray-800/50 transition-colors">
                        <td className="px-6 py-4">
                          <div className="font-medium text-white">{kpi.name}</div>
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-300">
                          {kpi.enabledCameras} / {kpi.totalCameras}
                        </td>
                        <td className="px-6 py-4 text-sm text-white font-bold">{kpi.detections}</td>
                        <td className="px-6 py-4">
                          <span className={`text-sm font-medium ${kpi.faRate < 3 ? 'text-green-400' : 'text-red-400'}`}>
                            {kpi.faRate}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`text-sm font-medium ${kpi.avgConfidence > 0.75 ? 'text-green-400' : 'text-yellow-400'}`}>
                            {(kpi.avgConfidence * 100).toFixed(0)}%
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          {kpi.targetMet ? (
                            <div className="flex items-center gap-2 text-green-400 text-sm">
                              <CheckCircle className="w-4 h-4" />
                              <span>Target Met</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 text-yellow-400 text-sm">
                              <AlertTriangle className="w-4 h-4" />
                              <span>Below Target</span>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-6">
            {/* LLM KPI Builder */}
            <div className="bg-gray-900 rounded-xl border border-purple-900/50 p-6 shadow-[0_0_20px_rgba(168,85,247,0.05)]">
              <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                <Bot className="w-5 h-5 text-purple-400" />
                Plain English KPI Builder
              </h3>
              
              <div className="flex gap-4 mb-6">
                <div className="flex-1 relative">
                  <input 
                    type="text" 
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="e.g., 'Show me safety violations in high-risk zones over the last 24 hours grouped by contractor'"
                    className="w-full bg-gray-950 border border-gray-700 text-white rounded-lg pl-4 pr-12 py-3 focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition-all"
                  />
                  <div className="absolute right-3 top-3.5 text-gray-500">
                    <Database className="w-5 h-5" />
                  </div>
                </div>
                <button 
                  onClick={handleGenerateKPI}
                  disabled={!prompt || isGenerating}
                  className="bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 py-3 rounded-lg font-medium transition-colors flex items-center gap-2"
                >
                  {isGenerating ? <Activity className="w-5 h-5 animate-spin" /> : <Play className="w-5 h-5" />}
                  Generate Query
                </button>
              </div>

              {generatedKPI && (
                <div className="bg-gray-950 rounded-lg p-5 border border-gray-800 mb-6 animate-in fade-in slide-in-from-bottom-4">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h4 className="text-white font-bold text-lg">{generatedKPI.name}</h4>
                      <p className="text-gray-400 text-sm mt-1">Interpreted from: "{generatedKPI.description}"</p>
                    </div>
                    <span className="bg-green-900/30 text-green-400 px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1 border border-green-500/20">
                      <CheckCircle className="w-3 h-3"/> Validated
                    </span>
                  </div>

                  <div className="bg-gray-900 rounded p-4 font-mono text-sm text-blue-300 border border-gray-800 mb-4 overflow-x-auto">
                    {generatedKPI.sql}
                  </div>

                  <div className="flex justify-end gap-3">
                    <button 
                      onClick={handleTestAndVisualize}
                      className="px-4 py-2 bg-blue-600/10 hover:bg-blue-600/20 border border-blue-500/30 text-blue-400 rounded font-medium text-sm transition-colors flex items-center gap-2"
                    >
                      <Play className="w-4 h-4" />
                      Test Query & Visualize
                    </button>
                    <button 
                      onClick={handlePublishAPI}
                      className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded font-medium text-sm transition-colors flex items-center gap-2"
                    >
                      <Code className="w-4 h-4" />
                      Publish as REST API
                    </button>
                  </div>

                  {/* Dynamic Preview & Visualization Section */}
                  {previewData && (
                    <div className="mt-6 pt-6 border-t border-gray-800 animate-in fade-in slide-in-from-top-2">
                      <div className="flex items-center justify-between mb-4">
                        <h4 className="text-white font-medium flex items-center gap-2">
                          <Terminal className="w-4 h-4 text-gray-400" />
                          Query Results & Visualization
                        </h4>
                        
                        <div className="flex items-center gap-2 bg-gray-900 p-1 rounded-lg border border-gray-800">
                          <button
                            onClick={() => setChartType('table')}
                            className={`p-1.5 rounded ${chartType === 'table' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}`}
                            title="Table View"
                          >
                            <Table2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setChartType('line')}
                            className={`p-1.5 rounded ${chartType === 'line' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}`}
                            title="Line Chart"
                          >
                            <LineChartIcon className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setChartType('bar')}
                            className={`p-1.5 rounded ${chartType === 'bar' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}`}
                            title="Bar Chart"
                          >
                            <BarChart2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 h-[300px]">
                        {chartType === 'table' && (
                          <div className="overflow-x-auto h-full">
                            <table className="w-full text-left text-sm">
                              <thead className="bg-gray-800/50 text-gray-400">
                                <tr>
                                  <th className="p-3 font-medium rounded-tl">Time</th>
                                  <th className="p-3 font-medium rounded-tr text-right">Violations</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-800">
                                {previewData.map((row, i) => (
                                  <tr key={i} className="hover:bg-gray-800/30">
                                    <td className="p-3 text-gray-300">{row.time}</td>
                                    <td className="p-3 text-white font-medium text-right">{row.violations}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {chartType === 'line' && (
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={previewData} id="kpi-preview-line-chart">
                              <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                              <XAxis dataKey="time" stroke="#9CA3AF" fontSize={12} />
                              <YAxis stroke="#9CA3AF" fontSize={12} />
                              <Tooltip contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151' }} />
                              <Line type="monotone" dataKey="violations" stroke="#A855F7" strokeWidth={2} dot={{ fill: '#A855F7' }} isAnimationActive={false} />
                            </LineChart>
                          </ResponsiveContainer>
                        )}

                        {chartType === 'bar' && (
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={previewData} id="kpi-preview-bar-chart">
                              <CartesianGrid strokeDasharray="3 3" stroke="#374151" vertical={false} />
                              <XAxis dataKey="time" stroke="#9CA3AF" fontSize={12} />
                              <YAxis stroke="#9CA3AF" fontSize={12} allowDecimals={false} />
                              <Tooltip contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151' }} cursor={{ fill: '#374151' }} />
                              <Bar dataKey="violations" fill="#A855F7" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                            </BarChart>
                          </ResponsiveContainer>
                        )}
                      </div>

                      <div className="mt-4 flex justify-between items-center bg-purple-900/10 p-3 rounded-lg border border-purple-500/20">
                        <div className="text-sm text-purple-200">
                          Chart generated! You can save this widget to your standard dashboard.
                        </div>
                        <button className="flex items-center gap-2 px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-medium rounded transition-colors">
                          <Save className="w-3.5 h-3.5" />
                          Save Widget
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex gap-2 text-xs text-gray-500">
                <span className="font-bold text-gray-400">Suggestions:</span>
                <button onClick={() => setPrompt("Calculate average response time to fire alarms per site this month")} className="hover:text-purple-400 transition-colors">"Calculate average response time to fire alarms..."</button> •
                <button onClick={() => setPrompt("List top 5 cameras with highest false positive rates for PPE detection")} className="hover:text-purple-400 transition-colors">"List top 5 cameras with highest false..."</button>
              </div>
            </div>

            {/* Published REST APIs */}
            <div className="bg-gray-900 rounded-xl border border-gray-800 p-6">
              <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                <Code className="w-5 h-5 text-blue-400" />
                Published REST API Endpoints
              </h3>

              <div className="space-y-4">
                {publishedAPIs.map((api) => (
                  <div key={api.id} className="bg-gray-950 border border-gray-800 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-gray-700 transition-colors">
                    <div>
                      <div className="flex items-center gap-3 mb-2">
                        <span className="bg-blue-600/20 text-blue-400 px-2 py-0.5 rounded text-xs font-bold">
                          {api.method}
                        </span>
                        <h4 className="text-white font-bold">{api.name}</h4>
                        <span className="flex items-center gap-1.5 text-xs text-green-400 bg-green-900/20 px-2 py-0.5 rounded-full border border-green-500/20">
                          <span className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse"></span>
                          {api.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 bg-gray-900 px-3 py-1.5 rounded border border-gray-800 w-fit">
                        <code className="text-sm text-gray-400">{api.endpoint}</code>
                        <button className="text-gray-500 hover:text-white transition-colors" title="Copy endpoint">
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-6 md:border-l border-gray-800 md:pl-6">
                      <div className="text-center">
                        <div className="text-2xl font-bold text-white">{api.calls.toLocaleString()}</div>
                        <div className="text-xs text-gray-500">API Calls (30d)</div>
                      </div>
                      <div className="flex flex-col gap-2">
                        <button className="text-xs font-medium text-blue-400 hover:text-blue-300 bg-blue-900/20 hover:bg-blue-900/40 px-3 py-1.5 rounded transition-colors">
                          View Documentation
                        </button>
                        <button className="text-xs font-medium text-purple-400 hover:text-purple-300 bg-purple-900/20 hover:bg-purple-900/40 px-3 py-1.5 rounded transition-colors">
                          Generate API Key
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
