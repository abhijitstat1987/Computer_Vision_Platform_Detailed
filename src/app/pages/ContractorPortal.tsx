import { useState } from 'react';
import { useStore } from '../lib/store';
import { StatusBadge } from '../components/StatusBadge';
import { CheckCircle, X, Clock, Upload, AlertTriangle, FileText, Download, TrendingUp } from 'lucide-react';
import { format } from 'date-fns';

// Mock worker data for contractor
const mockWorkers = [
  { id: 'w1', name: 'Rajesh Kumar', contractorId: 'c1', violationCount: 8, recentViolations: 3 },
  { id: 'w2', name: 'Amit Singh', contractorId: 'c1', violationCount: 5, recentViolations: 2 },
  { id: 'w3', name: 'Suresh Patel', contractorId: 'c1', violationCount: 12, recentViolations: 5 },
  { id: 'w4', name: 'Vijay Sharma', contractorId: 'c1', violationCount: 3, recentViolations: 1 }
];

export function ContractorPortal() {
  const violations = useStore((state) => state.violations);
  const [filter, setFilter] = useState<'all' | 'open' | 'completed'>('open');
  const [selectedViolation, setSelectedViolation] = useState<string | null>(null);
  const [actionNote, setActionNote] = useState('');
  const [showWorkerReport, setShowWorkerReport] = useState(false);
  const [selectedWorker, setSelectedWorker] = useState<string | null>(null);

  const contractorViolations = violations.filter(v => {
    if (filter === 'open') return v.status === 'OPEN' || v.status === 'ACKNOWLEDGED';
    if (filter === 'completed') return v.status === 'RESOLVED';
    return true;
  }).slice(0, 20);

  const selectedV = violations.find(v => v.id === selectedViolation);

  const workerViolations = mockWorkers.map(worker => ({
    ...worker,
    violations: violations.filter(() => Math.random() > 0.7).slice(0, worker.violationCount)
  }));

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="p-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-white mb-2">Contractor Portal - ABC Contractors</h1>
          <p className="text-gray-400">Manage safety violations and worker compliance</p>
        </div>

        {/* Worker Performance Dashboard */}
        <div className="mb-6 grid grid-cols-4 gap-4">
          <div className="bg-gradient-to-br from-blue-600 to-blue-700 rounded-lg p-4">
            <div className="text-blue-100 text-sm mb-1">Total Workers</div>
            <div className="text-3xl font-bold text-white">{mockWorkers.length}</div>
          </div>
          <div className="bg-gradient-to-br from-red-600 to-red-700 rounded-lg p-4">
            <div className="text-red-100 text-sm mb-1">Open Violations</div>
            <div className="text-3xl font-bold text-white">
              {violations.filter(v => v.status === 'OPEN' || v.status === 'ACKNOWLEDGED').length}
            </div>
          </div>
          <div className="bg-gradient-to-br from-yellow-600 to-yellow-700 rounded-lg p-4">
            <div className="text-yellow-100 text-sm mb-1">Pending Response</div>
            <div className="text-3xl font-bold text-white">
              {violations.filter(v => v.status === 'ACKNOWLEDGED').length}
            </div>
          </div>
          <div className="bg-gradient-to-br from-green-600 to-green-700 rounded-lg p-4">
            <div className="text-green-100 text-sm mb-1">Resolved This Week</div>
            <div className="text-3xl font-bold text-white">
              {violations.filter(v => v.status === 'RESOLVED').length}
            </div>
          </div>
        </div>

        {/* Worker List with Violation Count */}
        <div className="mb-6 bg-gray-900 rounded-lg border border-gray-800">
          <div className="p-4 border-b border-gray-800 flex items-center justify-between">
            <h3 className="font-bold text-white">Worker Violation Summary</h3>
            <button
              onClick={() => setShowWorkerReport(!showWorkerReport)}
              className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm"
            >
              <FileText className="w-4 h-4" />
              View Detailed Report
            </button>
          </div>
          <div className="divide-y divide-gray-800">
            {workerViolations.map(worker => (
              <div
                key={worker.id}
                className="p-4 hover:bg-gray-800/50 transition-colors cursor-pointer"
                onClick={() => setSelectedWorker(worker.id)}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-gray-700 rounded-full flex items-center justify-center text-white font-bold">
                      {worker.name.charAt(0)}
                    </div>
                    <div>
                      <div className="font-medium text-white">{worker.name}</div>
                      <div className="text-xs text-gray-400">Worker ID: {worker.id.toUpperCase()}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="text-center">
                      <div className="text-2xl font-bold text-red-400">{worker.recentViolations}</div>
                      <div className="text-xs text-gray-400">Last 7 Days</div>
                    </div>
                    <div className="text-center">
                      <div className="text-2xl font-bold text-gray-300">{worker.violationCount}</div>
                      <div className="text-xs text-gray-400">Total</div>
                    </div>
                    {worker.recentViolations > 3 && (
                      <div className="flex items-center gap-1 text-red-400 text-sm">
                        <AlertTriangle className="w-4 h-4" />
                        <span>High Risk</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex gap-2 mb-6">
          <button
            onClick={() => setFilter('all')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              filter === 'all'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
            }`}
          >
            All Violations
          </button>
          <button
            onClick={() => setFilter('open')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              filter === 'open'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
            }`}
          >
            Open ({violations.filter(v => v.status === 'OPEN' || v.status === 'ACKNOWLEDGED').length})
          </button>
          <button
            onClick={() => setFilter('completed')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              filter === 'completed'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
            }`}
          >
            Completed ({violations.filter(v => v.status === 'RESOLVED').length})
          </button>
        </div>

        {/* Automated Email Notification Alert */}
        <div className="mb-6 bg-blue-900/20 border border-blue-800 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-blue-400 mt-0.5" />
            <div className="flex-1">
              <h4 className="font-medium text-blue-300 mb-1">Automatic Violation Notifications Active</h4>
              <p className="text-sm text-blue-200">
                You receive instant email notifications with images and incident reports when any worker from your company violates safety protocols.
                All violations require your acknowledgment within 24 hours.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6">
          {/* Violation List */}
          <div className="space-y-4">
            {contractorViolations.map(violation => (
              <div
                key={violation.id}
                onClick={() => setSelectedViolation(violation.id)}
                className={`bg-gray-900 rounded-lg border cursor-pointer transition-all ${
                  selectedViolation === violation.id
                    ? 'border-blue-500 ring-2 ring-blue-500/20'
                    : 'border-gray-800 hover:border-gray-700'
                }`}
              >
                <div className="p-4">
                  <div className="flex gap-4">
                    <img
                      src={violation.screenshotUrl}
                      alt="Violation"
                      className="w-24 h-24 rounded object-cover"
                    />
                    <div className="flex-1">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <h3 className="font-bold text-white">{violation.usecaseName}</h3>
                          <p className="text-sm text-gray-400">{violation.subType.replace(/_/g, ' ')}</p>
                        </div>
                        <StatusBadge status={violation.severity} variant="severity" />
                      </div>

                      <div className="space-y-1 text-xs text-gray-400">
                        <div>📍 {violation.cameraName}</div>
                        <div>🕐 {format(new Date(violation.detectedAt), 'PPp')}</div>
                        <div>🎯 {violation.zoneName}</div>
                      </div>
                    </div>
                  </div>
                </div>

                {violation.status === 'RESOLVED' && (
                  <div className="px-4 pb-4 pt-2 border-t border-gray-800">
                    <div className="flex items-center gap-2 text-sm text-green-400">
                      <CheckCircle className="w-4 h-4" />
                      <span>Resolved by {violation.acknowledgedBy}</span>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Action Panel */}
          <div className="sticky top-6">
            {selectedV ? (
              <div className="bg-gray-900 rounded-lg border border-gray-800">
                <div className="p-6 border-b border-gray-800">
                  <h3 className="font-bold text-white text-lg mb-2">{selectedV.usecaseName}</h3>
                  <StatusBadge status={selectedV.status} variant="violation" />
                </div>

                <div className="p-6">
                  <div className="mb-6">
                    <img
                      src={selectedV.screenshotUrl}
                      alt="Evidence"
                      className="w-full rounded-lg"
                    />
                  </div>

                  <div className="mb-6 space-y-3 text-sm">
                    <div>
                      <div className="text-gray-400 mb-1">Location</div>
                      <div className="text-white">{selectedV.zoneName} / {selectedV.areaName}</div>
                    </div>
                    <div>
                      <div className="text-gray-400 mb-1">Camera</div>
                      <div className="text-white">{selectedV.cameraName}</div>
                    </div>
                    <div>
                      <div className="text-gray-400 mb-1">Detected</div>
                      <div className="text-white">{format(new Date(selectedV.detectedAt), 'PPpp')}</div>
                    </div>
                    <div>
                      <div className="text-gray-400 mb-1">Severity</div>
                      <div className="text-white">{selectedV.severity}</div>
                    </div>
                  </div>

                  {(selectedV.status === 'OPEN' || selectedV.status === 'ACKNOWLEDGED') && (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-400 mb-2">Action Note</label>
                        <textarea
                          value={actionNote}
                          onChange={(e) => setActionNote(e.target.value)}
                          placeholder="Describe the corrective action taken..."
                          className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          rows={4}
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-400 mb-2">
                          Upload Evidence (After remediation)
                        </label>
                        <button className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gray-800 hover:bg-gray-700 border-2 border-dashed border-gray-700 rounded-lg text-gray-400 transition-colors">
                          <Upload className="w-5 h-5" />
                          <span>Upload Photo</span>
                        </button>
                      </div>

                      <div className="space-y-2">
                        <button className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-colors">
                          <CheckCircle className="w-5 h-5" />
                          Accept & Resolve
                        </button>
                        <button className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-yellow-600 hover:bg-yellow-700 text-white rounded-lg font-medium transition-colors">
                          <Clock className="w-5 h-5" />
                          Defer (Need More Time)
                        </button>
                        <button className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors">
                          <X className="w-5 h-5" />
                          Reject as False Positive
                        </button>
                      </div>
                    </div>
                  )}

                  {selectedV.status === 'RESOLVED' && (
                    <div className="p-4 bg-green-900/20 border border-green-800 rounded-lg">
                      <div className="flex items-center gap-2 text-green-400 font-medium mb-2">
                        <CheckCircle className="w-5 h-5" />
                        <span>Resolved</span>
                      </div>
                      <p className="text-sm text-gray-300">
                        This violation has been resolved. Thank you for your prompt action.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-gray-900 rounded-lg p-12 border border-gray-800 text-center">
                <p className="text-gray-400">Select a violation to view details and take action</p>
              </div>
            )}
          </div>
        </div>

        {/* Worker Detailed Report Modal */}
        {showWorkerReport && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
            <div className="bg-gray-900 rounded-lg border border-gray-800 max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
              <div className="p-6 border-b border-gray-800 flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-bold text-white">Worker Violation Report</h3>
                  <p className="text-sm text-gray-400">ABC Contractors - Safety Compliance Summary</p>
                </div>
                <button
                  onClick={() => setShowWorkerReport(false)}
                  className="text-gray-400 hover:text-white text-2xl"
                >
                  ✕
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6">
                {/* Report Header */}
                <div className="mb-6 grid grid-cols-4 gap-4">
                  <div className="bg-gray-800 rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-white">{mockWorkers.length}</div>
                    <div className="text-xs text-gray-400">Active Workers</div>
                  </div>
                  <div className="bg-gray-800 rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-red-400">
                      {mockWorkers.reduce((sum, w) => sum + w.recentViolations, 0)}
                    </div>
                    <div className="text-xs text-gray-400">Violations (7 Days)</div>
                  </div>
                  <div className="bg-gray-800 rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-yellow-400">
                      {mockWorkers.filter(w => w.recentViolations > 3).length}
                    </div>
                    <div className="text-xs text-gray-400">High Risk Workers</div>
                  </div>
                  <div className="bg-gray-800 rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-green-400">
                      {((mockWorkers.filter(w => w.recentViolations < 2).length / mockWorkers.length) * 100).toFixed(0)}%
                    </div>
                    <div className="text-xs text-gray-400">Compliance Rate</div>
                  </div>
                </div>

                {/* Detailed Worker Table */}
                <div className="bg-gray-800 rounded-lg overflow-hidden">
                  <table className="w-full">
                    <thead className="bg-gray-700">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-300">Worker Name</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-300">ID</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-gray-300">Last 7 Days</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-gray-300">Total</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-gray-300">Most Common</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-gray-300">Risk Level</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-700">
                      {workerViolations.map(worker => (
                        <tr key={worker.id} className="hover:bg-gray-750">
                          <td className="px-4 py-3 text-white font-medium">{worker.name}</td>
                          <td className="px-4 py-3 text-gray-400 text-sm">{worker.id.toUpperCase()}</td>
                          <td className="px-4 py-3 text-center">
                            <span className={`font-bold ${worker.recentViolations > 3 ? 'text-red-400' : 'text-gray-300'}`}>
                              {worker.recentViolations}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center text-gray-300">{worker.violationCount}</td>
                          <td className="px-4 py-3 text-center text-sm text-gray-400">PPE Violation</td>
                          <td className="px-4 py-3 text-center">
                            {worker.recentViolations > 3 ? (
                              <span className="px-2 py-1 bg-red-900/30 text-red-400 rounded text-xs font-medium">
                                High Risk
                              </span>
                            ) : worker.recentViolations > 1 ? (
                              <span className="px-2 py-1 bg-yellow-900/30 text-yellow-400 rounded text-xs font-medium">
                                Medium
                              </span>
                            ) : (
                              <span className="px-2 py-1 bg-green-900/30 text-green-400 rounded text-xs font-medium">
                                Low Risk
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Notification History */}
                <div className="mt-6 bg-gray-800 rounded-lg p-4">
                  <h4 className="font-bold text-white mb-3">Recent Notifications Sent</h4>
                  <div className="space-y-2">
                    {[
                      { date: '2 hours ago', worker: 'Suresh Patel', type: 'No Helmet', notified: 'Email + SMS' },
                      { date: '5 hours ago', worker: 'Rajesh Kumar', type: 'No Safety Jacket', notified: 'Email' },
                      { date: '1 day ago', worker: 'Suresh Patel', type: 'Barricade Violation', notified: 'Email + SMS' }
                    ].map((notif, i) => (
                      <div key={i} className="flex items-center justify-between p-2 bg-gray-700 rounded">
                        <div className="flex-1">
                          <div className="text-sm text-white font-medium">{notif.worker} - {notif.type}</div>
                          <div className="text-xs text-gray-400">{notif.date}</div>
                        </div>
                        <div className="text-xs text-blue-400">{notif.notified}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-6 border-t border-gray-800 flex gap-3">
                <button
                  onClick={() => {
                    /* Generate PDF report */
                  }}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg"
                >
                  <Download className="w-4 h-4" />
                  Download PDF Report
                </button>
                <button
                  onClick={() => {
                    /* Export Excel */
                  }}
                  className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg"
                >
                  <FileText className="w-4 h-4" />
                  Export to Excel
                </button>
                <button
                  onClick={() => setShowWorkerReport(false)}
                  className="flex-1 px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
