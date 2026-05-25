import { useState } from 'react';
import { Link } from 'react-router';
import { useStore } from '../lib/store';
import { mockZones, mockAreas, usecaseTypes } from '../lib/mockData';
import { StatusBadge } from '../components/StatusBadge';
import { TestUploadModal } from '../components/TestUploadModal';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { ChevronRight, Download, Filter, TrendingUp, AlertTriangle, CheckCircle, Clock, FlaskConical } from 'lucide-react';
import { format } from 'date-fns';

export function ViolationDashboard() {
  const violations = useStore((state) => state.violations);
  const filters = useStore((state) => state.filters);
  const setFilters = useStore((state) => state.setFilters);
  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [selectedArea, setSelectedArea] = useState<string | null>(null);
  const [showTestModal, setShowTestModal] = useState(false);

  const filteredViolations = violations.filter(v => {
    if (filters.zones.length && !filters.zones.includes(v.zoneName)) return false;
    if (filters.usecases.length && !filters.usecases.includes(v.usecaseType)) return false;
    if (filters.severity.length && !filters.severity.includes(v.severity)) return false;
    if (filters.status.length && !filters.status.includes(v.status)) return false;
    return true;
  });

  const stats = {
    total: filteredViolations.length,
    critical: filteredViolations.filter(v => v.severity === 'CRITICAL').length,
    open: filteredViolations.filter(v => v.status === 'OPEN').length,
    responseRate: Math.round((filteredViolations.filter(v => v.status !== 'OPEN').length / filteredViolations.length) * 100) || 0
  };

  const usecaseData = usecaseTypes.map(uc => ({
    name: uc.name,
    count: filteredViolations.filter(v => v.usecaseType === uc.id).length,
    color: uc.color
  })).filter(d => d.count > 0);

  const severityData = [
    { name: 'Critical', value: filteredViolations.filter(v => v.severity === 'CRITICAL').length, color: '#C0392B' },
    { name: 'High', value: filteredViolations.filter(v => v.severity === 'HIGH').length, color: '#E67E22' },
    { name: 'Medium', value: filteredViolations.filter(v => v.severity === 'MEDIUM').length, color: '#F39C12' },
    { name: 'Low', value: filteredViolations.filter(v => v.severity === 'LOW').length, color: '#3498DB' }
  ].filter(d => d.value > 0);

  return (
    <>
    <div className="flex-1 overflow-y-auto">
      <div className="p-6">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-sm text-gray-400 mb-6">
          <span className="text-white font-medium">BPCL Bina Refinery</span>
          {selectedZone && (
            <>
              <ChevronRight className="w-4 h-4" />
              <span className="text-white font-medium">{selectedZone}</span>
            </>
          )}
          {selectedArea && (
            <>
              <ChevronRight className="w-4 h-4" />
              <span className="text-white font-medium">{selectedArea}</span>
            </>
          )}
        </div>

        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-white">Violation Dashboard</h1>
          <div className="flex gap-3">
            <button
              onClick={() => setShowTestModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-purple-700 hover:bg-purple-600 text-white rounded-lg transition-colors text-sm font-medium"
            >
              <FlaskConical className="w-4 h-4" />
              Test Inference
            </button>
            <button className="flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg transition-colors">
              <Filter className="w-4 h-4" />
              Filters
            </button>
            <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors">
              <Download className="w-4 h-4" />
              Export Report
            </button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-4 gap-4 mb-6">
          <div className="bg-gradient-to-br from-blue-600 to-blue-700 rounded-lg p-6">
            <div className="flex items-center justify-between mb-2">
              <div className="text-blue-100">Total Violations</div>
              <TrendingUp className="w-5 h-5 text-blue-200" />
            </div>
            <div className="text-3xl font-bold text-white">{stats.total}</div>
            <div className="text-xs text-blue-200 mt-1">Last 7 days</div>
          </div>

          <div className="bg-gradient-to-br from-red-600 to-red-700 rounded-lg p-6">
            <div className="flex items-center justify-between mb-2">
              <div className="text-red-100">Critical</div>
              <AlertTriangle className="w-5 h-5 text-red-200" />
            </div>
            <div className="text-3xl font-bold text-white">{stats.critical}</div>
            <div className="text-xs text-red-200 mt-1">Require immediate action</div>
          </div>

          <div className="bg-gradient-to-br from-orange-600 to-orange-700 rounded-lg p-6">
            <div className="flex items-center justify-between mb-2">
              <div className="text-orange-100">Open</div>
              <Clock className="w-5 h-5 text-orange-200" />
            </div>
            <div className="text-3xl font-bold text-white">{stats.open}</div>
            <div className="text-xs text-orange-200 mt-1">Pending acknowledgment</div>
          </div>

          <div className="bg-gradient-to-br from-green-600 to-green-700 rounded-lg p-6">
            <div className="flex items-center justify-between mb-2">
              <div className="text-green-100">Response Rate</div>
              <CheckCircle className="w-5 h-5 text-green-200" />
            </div>
            <div className="text-3xl font-bold text-white">{stats.responseRate}%</div>
            <div className="text-xs text-green-200 mt-1">Acknowledged violations</div>
          </div>
        </div>

        {/* Charts */}
        <div className="grid grid-cols-2 gap-6 mb-6">
          <div className="bg-gray-900 rounded-lg p-6 border border-gray-800">
            <h3 className="font-bold text-white mb-4">Violations by Use Case</h3>
            <ResponsiveContainer width="100%" height={300} key="rc-usecase">
              <BarChart data={usecaseData} id="usecase-bar-chart">
                <CartesianGrid key="cg" strokeDasharray="3 3" stroke="#374151" />
                <XAxis key="xa" dataKey="name" stroke="#9CA3AF" angle={-45} textAnchor="end" height={100} />
                <YAxis key="ya" stroke="#9CA3AF" allowDecimals={false} />
                <Tooltip
                  key="tt"
                  contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151' }}
                  labelStyle={{ color: '#fff' }}
                />
                <Bar key="bar" dataKey="count" fill="#3B82F6" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-gray-900 rounded-lg p-6 border border-gray-800">
            <h3 className="font-bold text-white mb-4">Severity Distribution</h3>
            <ResponsiveContainer width="100%" height={300} key="rc-severity">
              <PieChart id="severity-pie-chart">
                <Pie
                  key="pie"
                  data={severityData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                  outerRadius={100}
                  fill="#8884d8"
                  dataKey="value"
                  isAnimationActive={false}
                >
                  {severityData.map((entry) => (
                    <Cell key={`severity-${entry.name}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Violations Table */}
        <div className="bg-gray-900 rounded-lg border border-gray-800">
          <div className="p-4 border-b border-gray-800">
            <h3 className="font-bold text-white">Recent Violations</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-800">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Time</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Camera</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Zone</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Type</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Severity</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Confidence</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {filteredViolations.slice(0, 20).map((violation) => (
                  <tr key={violation.id} className="hover:bg-gray-800/50 transition-colors">
                    <td className="px-4 py-3 text-sm text-gray-300">
                      {format(new Date(violation.detectedAt), 'MMM dd, HH:mm')}
                    </td>
                    <td className="px-4 py-3 text-sm text-white font-medium">{violation.cameraName}</td>
                    <td className="px-4 py-3 text-sm text-gray-300">{violation.zoneName}</td>
                    <td className="px-4 py-3 text-sm text-gray-300">{violation.usecaseName}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={violation.severity} variant="severity" />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={violation.status} variant="violation" />
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-300">
                      {(violation.confidence * 100).toFixed(0)}%
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/violations/${violation.id}`}
                        className="text-blue-400 hover:text-blue-300 text-sm font-medium"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    {showTestModal && (
      <TestUploadModal
        onClose={() => setShowTestModal(false)}
        onViolationCreated={() => setShowTestModal(false)}
      />
    )}
    </>
  );
}
