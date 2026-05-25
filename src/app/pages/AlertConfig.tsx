import { useState } from 'react';
import { usecaseTypes } from '../lib/mockData';
import { Bell, Mail, MessageSquare, Save, TestTube } from 'lucide-react';

export function AlertConfig() {
  const [config, setConfig] = useState({
    globalConfidence: 0.7,
    cooldownSecs: 30,
    maxAlertsPerHour: 10,
    scheduleEnabled: true,
    scheduleHours: '06:00-22:00',
    scheduleDays: [1, 2, 3, 4, 5, 6, 7],
    emailEnabled: true,
    smsEnabled: false,
    criticalRoles: ['ADMIN', 'HSE_MANAGER', 'SUPERVISOR'],
    highRoles: ['HSE_MANAGER', 'SUPERVISOR'],
    smtpHost: 'smtp.gmail.com',
    smtpUser: 'alerts@dsms.io',
    twilioEnabled: false
  });

  const usecaseConfigs = usecaseTypes.map(uc => ({
    id: uc.id,
    name: uc.name,
    confidence: 0.6 + Math.random() * 0.2,
    cooldown: 30,
    maxPerHour: 10,
    enabled: true
  }));

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-white mb-1">Alert Configuration</h1>
            <p className="text-gray-400">Configure alert thresholds and notification settings</p>
          </div>
          <div className="flex gap-3">
            <button className="flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg transition-colors">
              <TestTube className="w-4 h-4" />
              Test Alert
            </button>
            <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors">
              <Save className="w-4 h-4" />
              Save Changes
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6">
          {/* Global Settings */}
          <div className="space-y-6">
            <div className="bg-gray-900 rounded-lg p-6 border border-gray-800">
              <h3 className="font-bold text-white mb-4 flex items-center gap-2">
                <Bell className="w-5 h-5" />
                Global Thresholds
              </h3>

              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-sm font-medium text-gray-400">
                      Confidence Threshold
                    </label>
                    <span className="text-white font-bold">{(config.globalConfidence * 100).toFixed(0)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={config.globalConfidence}
                    onChange={(e) => setConfig({ ...config, globalConfidence: parseFloat(e.target.value) })}
                    className="w-full"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Minimum confidence score to trigger an alert
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    Cooldown Period (seconds)
                  </label>
                  <input
                    type="number"
                    value={config.cooldownSecs}
                    onChange={(e) => setConfig({ ...config, cooldownSecs: parseInt(e.target.value) })}
                    className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Minimum gap between alerts for the same camera
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    Max Alerts per Hour
                  </label>
                  <input
                    type="number"
                    value={config.maxAlertsPerHour}
                    onChange={(e) => setConfig({ ...config, maxAlertsPerHour: parseInt(e.target.value) })}
                    className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Prevent alert fatigue by limiting alerts per camera
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-gray-900 rounded-lg p-6 border border-gray-800">
              <h3 className="font-bold text-white mb-4">Monitoring Schedule</h3>

              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="scheduleEnabled"
                    checked={config.scheduleEnabled}
                    onChange={(e) => setConfig({ ...config, scheduleEnabled: e.target.checked })}
                    className="w-4 h-4 rounded"
                  />
                  <label htmlFor="scheduleEnabled" className="text-sm text-gray-300">
                    Enable scheduled monitoring hours
                  </label>
                </div>

                {config.scheduleEnabled && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-gray-400 mb-2">
                        Active Hours (IST)
                      </label>
                      <input
                        type="text"
                        value={config.scheduleHours}
                        onChange={(e) => setConfig({ ...config, scheduleHours: e.target.value })}
                        className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="06:00-22:00"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-400 mb-2">
                        Active Days
                      </label>
                      <div className="flex gap-2">
                        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, i) => (
                          <button
                            key={day}
                            onClick={() => {
                              const dayNum = i + 1;
                              setConfig({
                                ...config,
                                scheduleDays: config.scheduleDays.includes(dayNum)
                                  ? config.scheduleDays.filter(d => d !== dayNum)
                                  : [...config.scheduleDays, dayNum]
                              });
                            }}
                            className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                              config.scheduleDays.includes(i + 1)
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-800 text-gray-400'
                            }`}
                          >
                            {day}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Notification Settings */}
          <div className="space-y-6">
            <div className="bg-gray-900 rounded-lg p-6 border border-gray-800">
              <h3 className="font-bold text-white mb-4 flex items-center gap-2">
                <Mail className="w-5 h-5" />
                Email Notifications
              </h3>

              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="emailEnabled"
                    checked={config.emailEnabled}
                    onChange={(e) => setConfig({ ...config, emailEnabled: e.target.checked })}
                    className="w-4 h-4 rounded"
                  />
                  <label htmlFor="emailEnabled" className="text-sm text-gray-300">
                    Enable email notifications
                  </label>
                </div>

                {config.emailEnabled && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-gray-400 mb-2">
                        SMTP Host
                      </label>
                      <input
                        type="text"
                        value={config.smtpHost}
                        onChange={(e) => setConfig({ ...config, smtpHost: e.target.value })}
                        className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-400 mb-2">
                        SMTP User
                      </label>
                      <input
                        type="email"
                        value={config.smtpUser}
                        onChange={(e) => setConfig({ ...config, smtpUser: e.target.value })}
                        className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-400 mb-2">
                        SMTP Password
                      </label>
                      <input
                        type="password"
                        placeholder="••••••••"
                        className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="bg-gray-900 rounded-lg p-6 border border-gray-800">
              <h3 className="font-bold text-white mb-4 flex items-center gap-2">
                <MessageSquare className="w-5 h-5" />
                SMS Notifications
              </h3>

              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="smsEnabled"
                    checked={config.smsEnabled}
                    onChange={(e) => setConfig({ ...config, smsEnabled: e.target.checked })}
                    className="w-4 h-4 rounded"
                  />
                  <label htmlFor="smsEnabled" className="text-sm text-gray-300">
                    Enable SMS notifications (via Twilio)
                  </label>
                </div>

                {config.smsEnabled && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-gray-400 mb-2">
                        Twilio Account SID
                      </label>
                      <input
                        type="text"
                        placeholder="ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                        className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-400 mb-2">
                        Twilio Auth Token
                      </label>
                      <input
                        type="password"
                        placeholder="••••••••"
                        className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-400 mb-2">
                        From Number
                      </label>
                      <input
                        type="tel"
                        placeholder="+91XXXXXXXXXX"
                        className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="bg-gray-900 rounded-lg p-6 border border-gray-800">
              <h3 className="font-bold text-white mb-4">Notification Recipients by Severity</h3>

              <div className="space-y-3 text-sm">
                <div>
                  <div className="text-gray-400 mb-2">CRITICAL Alerts</div>
                  <div className="flex gap-2 flex-wrap">
                    {['ADMIN', 'HSE_MANAGER', 'SUPERVISOR', 'OPERATOR'].map(role => (
                      <button
                        key={role}
                        className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                          config.criticalRoles.includes(role)
                            ? 'bg-red-600 text-white'
                            : 'bg-gray-800 text-gray-400'
                        }`}
                      >
                        {role.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-gray-400 mb-2">HIGH Alerts</div>
                  <div className="flex gap-2 flex-wrap">
                    {['ADMIN', 'HSE_MANAGER', 'SUPERVISOR', 'OPERATOR'].map(role => (
                      <button
                        key={role}
                        className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                          config.highRoles.includes(role)
                            ? 'bg-orange-600 text-white'
                            : 'bg-gray-800 text-gray-400'
                        }`}
                      >
                        {role.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Per-Usecase Config */}
        <div className="mt-6 bg-gray-900 rounded-lg border border-gray-800">
          <div className="p-6 border-b border-gray-800">
            <h3 className="font-bold text-white">Per-Usecase Configuration</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-800">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-400 uppercase">Usecase</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-400 uppercase">Confidence</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-400 uppercase">Cooldown (s)</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-400 uppercase">Max/Hour</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-400 uppercase">Enabled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {usecaseConfigs.map((uc) => (
                  <tr key={uc.id} className="hover:bg-gray-800/50 transition-colors">
                    <td className="px-6 py-3 text-sm text-white font-medium">{uc.name}</td>
                    <td className="px-6 py-3">
                      <input
                        type="number"
                        min="0"
                        max="1"
                        step="0.05"
                        value={uc.confidence.toFixed(2)}
                        className="w-20 px-2 py-1 bg-gray-800 border border-gray-700 rounded text-white text-sm"
                      />
                    </td>
                    <td className="px-6 py-3">
                      <input
                        type="number"
                        value={uc.cooldown}
                        className="w-20 px-2 py-1 bg-gray-800 border border-gray-700 rounded text-white text-sm"
                      />
                    </td>
                    <td className="px-6 py-3">
                      <input
                        type="number"
                        value={uc.maxPerHour}
                        className="w-20 px-2 py-1 bg-gray-800 border border-gray-700 rounded text-white text-sm"
                      />
                    </td>
                    <td className="px-6 py-3">
                      <input type="checkbox" checked={uc.enabled} className="w-4 h-4 rounded" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
