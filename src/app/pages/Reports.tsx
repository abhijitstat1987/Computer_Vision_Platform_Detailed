import { useState } from 'react';
import { mockZones, usecaseTypes } from '../lib/mockData';
import { useStore } from '../lib/store';
import { Download, FileText, FileSpreadsheet, Filter } from 'lucide-react';

export function Reports() {
  const violations = useStore((state) => state.violations);
  const [reportType, setReportType] = useState('violation_summary');
  const [selectedZones, setSelectedZones] = useState<string[]>([]);
  const [selectedUsecases, setSelectedUsecases] = useState<string[]>([]);
  const [dateRange, setDateRange] = useState({ start: '', end: '' });

  const reportTypes = [
    { id: 'violation_summary', name: 'Violation Summary', icon: FileText },
    { id: 'usecase_kpi', name: 'Usecase KPI Analysis', icon: FileText },
    { id: 'camera_health', name: 'Camera Health Report', icon: FileText },
    { id: 'false_alarm', name: 'False Alarm Analysis', icon: FileText },
    { id: 'shift_report', name: 'Shift Report', icon: FileText }
  ];

  const filteredViolations = violations.filter(v => {
    if (selectedZones.length && !selectedZones.includes(v.zoneName)) return false;
    if (selectedUsecases.length && !selectedUsecases.includes(v.usecaseType)) return false;
    return true;
  });

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="p-6">
        <h1 className="text-2xl font-bold text-white mb-6">Reports</h1>

        <div className="grid grid-cols-3 gap-6">
          {/* Filter Panel */}
          <div className="space-y-6">
            <div className="bg-gray-900 rounded-lg p-6 border border-gray-800">
              <h3 className="font-bold text-white mb-4 flex items-center gap-2">
                <Filter className="w-5 h-5" />
                Filters
              </h3>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">Report Type</label>
                  <select
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {reportTypes.map(type => (
                      <option key={type.id} value={type.id}>{type.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">Date Range</label>
                  <div className="space-y-2">
                    <input
                      type="date"
                      value={dateRange.start}
                      onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
                      className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <input
                      type="date"
                      value={dateRange.end}
                      onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
                      className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">Zones</label>
                  <div className="space-y-2">
                    {mockZones.map(zone => (
                      <label key={zone.id} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedZones.includes(zone.name)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedZones([...selectedZones, zone.name]);
                            } else {
                              setSelectedZones(selectedZones.filter(z => z !== zone.name));
                            }
                          }}
                          className="w-4 h-4 rounded bg-gray-800 border-gray-700"
                        />
                        <span className="text-sm text-gray-300">{zone.name}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">Usecases</label>
                  <div className="space-y-2">
                    {usecaseTypes.map(uc => (
                      <label key={uc.id} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedUsecases.includes(uc.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedUsecases([...selectedUsecases, uc.id]);
                            } else {
                              setSelectedUsecases(selectedUsecases.filter(u => u !== uc.id));
                            }
                          }}
                          className="w-4 h-4 rounded bg-gray-800 border-gray-700"
                        />
                        <span className="text-sm text-gray-300">{uc.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Preview & Export */}
          <div className="col-span-2 space-y-6">
            <div className="bg-gray-900 rounded-lg p-6 border border-gray-800">
              <h3 className="font-bold text-white mb-4">Report Preview</h3>

              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-4">
                  <div className="bg-gray-800 rounded-lg p-4">
                    <div className="text-xs text-gray-400 mb-1">Total Records</div>
                    <div className="text-2xl font-bold text-white">{filteredViolations.length}</div>
                  </div>
                  <div className="bg-gray-800 rounded-lg p-4">
                    <div className="text-xs text-gray-400 mb-1">Critical</div>
                    <div className="text-2xl font-bold text-red-500">
                      {filteredViolations.filter(v => v.severity === 'CRITICAL').length}
                    </div>
                  </div>
                  <div className="bg-gray-800 rounded-lg p-4">
                    <div className="text-xs text-gray-400 mb-1">Resolved</div>
                    <div className="text-2xl font-bold text-green-500">
                      {filteredViolations.filter(v => v.status === 'RESOLVED').length}
                    </div>
                  </div>
                </div>

                <div className="bg-gray-800 rounded-lg p-4">
                  <div className="text-sm font-medium text-white mb-3">Sample Data (First 10 records)</div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-xs text-gray-400">
                          <th className="pb-2">ID</th>
                          <th className="pb-2">Camera</th>
                          <th className="pb-2">Type</th>
                          <th className="pb-2">Severity</th>
                          <th className="pb-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="text-gray-300">
                        {filteredViolations.slice(0, 10).map(v => (
                          <tr key={v.id} className="border-t border-gray-700">
                            <td className="py-2">{v.id}</td>
                            <td className="py-2">{v.cameraName}</td>
                            <td className="py-2">{v.usecaseType}</td>
                            <td className="py-2">{v.severity}</td>
                            <td className="py-2">{v.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-gray-900 rounded-lg p-6 border border-gray-800">
              <h3 className="font-bold text-white mb-4">Export Options</h3>
              <div className="grid grid-cols-2 gap-4">
                <button className="flex items-center justify-center gap-2 px-6 py-4 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors">
                  <FileText className="w-5 h-5" />
                  <div className="text-left">
                    <div className="font-medium">Export as PDF</div>
                    <div className="text-xs opacity-80">With charts and images</div>
                  </div>
                </button>
                <button className="flex items-center justify-center gap-2 px-6 py-4 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors">
                  <FileSpreadsheet className="w-5 h-5" />
                  <div className="text-left">
                    <div className="font-medium">Export as Excel</div>
                    <div className="text-xs opacity-80">Multi-sheet workbook</div>
                  </div>
                </button>
              </div>
            </div>

            <div className="bg-gray-900 rounded-lg p-6 border border-gray-800">
              <h3 className="font-bold text-white mb-4">Scheduled Reports</h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 bg-gray-800 rounded-lg">
                  <div>
                    <div className="text-white font-medium">Daily Shift Report</div>
                    <div className="text-xs text-gray-400">Sent daily at 08:00 IST to HSE Team</div>
                  </div>
                  <button className="text-blue-400 hover:text-blue-300 text-sm">Edit</button>
                </div>
                <div className="flex items-center justify-between p-3 bg-gray-800 rounded-lg">
                  <div>
                    <div className="text-white font-medium">Weekly Summary</div>
                    <div className="text-xs text-gray-400">Sent every Monday at 09:00 IST to Management</div>
                  </div>
                  <button className="text-blue-400 hover:text-blue-300 text-sm">Edit</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
