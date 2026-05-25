import { useState } from 'react';
import { useParams, Link } from 'react-router';
import { useStore } from '../lib/store';
import { StatusBadge } from '../components/StatusBadge';
import { ArrowLeft, Download, CheckCircle, X, User, Clock, MapPin, Camera } from 'lucide-react';
import { format } from 'date-fns';

export function ViolationDetail() {
  const { id } = useParams<{ id: string }>();
  const violations = useStore((state) => state.violations);
  const [activeTab, setActiveTab] = useState<'screenshot' | 'video'>('screenshot');
  const [acknowledgeNote, setAcknowledgeNote] = useState('');

  const violation = violations.find(v => v.id === id);

  if (!violation) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-400 mb-4">Violation not found</p>
          <Link to="/violations" className="text-blue-400 hover:text-blue-300">
            Back to violations
          </Link>
        </div>
      </div>
    );
  }

  const relatedViolations = violations.filter(
    v => v.cameraId === violation.cameraId && v.id !== violation.id
  ).slice(0, 5);

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="p-6">
        <Link
          to="/violations"
          className="inline-flex items-center gap-2 text-gray-400 hover:text-white mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Violations
        </Link>

        <div className="grid grid-cols-3 gap-6">
          {/* Main Content */}
          <div className="col-span-2 space-y-6">
            {/* Header */}
            <div className="bg-gray-900 rounded-lg p-6 border border-gray-800">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h1 className="text-2xl font-bold text-white mb-2">{violation.usecaseName}</h1>
                  <p className="text-gray-400">{violation.subType.replace(/_/g, ' ')}</p>
                </div>
                <StatusBadge status={violation.severity} variant="severity" />
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="flex items-center gap-2 text-gray-300">
                  <Camera className="w-4 h-4 text-gray-500" />
                  <span>{violation.cameraName}</span>
                </div>
                <div className="flex items-center gap-2 text-gray-300">
                  <MapPin className="w-4 h-4 text-gray-500" />
                  <span>{violation.zoneName} / {violation.areaName}</span>
                </div>
                <div className="flex items-center gap-2 text-gray-300">
                  <Clock className="w-4 h-4 text-gray-500" />
                  <span>{format(new Date(violation.detectedAt), 'PPpp')}</span>
                </div>
                <div className="flex items-center gap-2 text-gray-300">
                  <User className="w-4 h-4 text-gray-500" />
                  <span>Confidence: {(violation.confidence * 100).toFixed(0)}%</span>
                </div>
              </div>
            </div>

            {/* Evidence Tabs */}
            <div className="bg-gray-900 rounded-lg border border-gray-800">
              <div className="flex border-b border-gray-800">
                <button
                  onClick={() => setActiveTab('screenshot')}
                  className={`px-6 py-3 font-medium transition-colors ${
                    activeTab === 'screenshot'
                      ? 'text-white border-b-2 border-blue-500'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  Screenshot
                </button>
                <button
                  onClick={() => setActiveTab('video')}
                  className={`px-6 py-3 font-medium transition-colors ${
                    activeTab === 'video'
                      ? 'text-white border-b-2 border-blue-500'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  Video Clip (10s)
                </button>
              </div>

              <div className="p-6">
                {activeTab === 'screenshot' ? (
                  <div className="relative">
                    <img
                      src={violation.screenshotUrl}
                      alt="Violation evidence"
                      className="w-full rounded-lg"
                    />
                    {/* Bounding box overlay */}
                    <svg className="absolute inset-0 w-full h-full">
                      {violation.boundingBoxes.map((bbox, i) => (
                        <g key={i}>
                          <rect
                            x={`${(bbox.x / 1920) * 100}%`}
                            y={`${(bbox.y / 1080) * 100}%`}
                            width={`${(bbox.w / 1920) * 100}%`}
                            height={`${(bbox.h / 1080) * 100}%`}
                            fill="none"
                            stroke="#E74C3C"
                            strokeWidth="3"
                          />
                          <text
                            x={`${(bbox.x / 1920) * 100}%`}
                            y={`${(bbox.y / 1080) * 100 - 1}%`}
                            fill="#E74C3C"
                            fontSize="14"
                            fontWeight="bold"
                          >
                            {bbox.label} {(bbox.conf * 100).toFixed(0)}%
                          </text>
                        </g>
                      ))}
                    </svg>
                  </div>
                ) : (
                  <div className="aspect-video bg-gray-800 rounded-lg flex items-center justify-center">
                    <video
                      controls
                      className="w-full h-full rounded-lg"
                      poster={violation.screenshotUrl}
                    >
                      <source src={violation.clipUrl} type="application/x-mpegURL" />
                    </video>
                  </div>
                )}

                <div className="mt-4 flex gap-2">
                  <button className="flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg transition-colors">
                    <Download className="w-4 h-4" />
                    Download {activeTab === 'screenshot' ? 'Image' : 'Video'}
                  </button>
                </div>
              </div>
            </div>

            {/* Timeline */}
            {relatedViolations.length > 0 && (
              <div className="bg-gray-900 rounded-lg p-6 border border-gray-800">
                <h3 className="font-bold text-white mb-4">Recent violations from {violation.cameraName}</h3>
                <div className="space-y-3">
                  {relatedViolations.map(v => (
                    <Link
                      key={v.id}
                      to={`/violations/${v.id}`}
                      className="flex items-center gap-4 p-3 bg-gray-800 rounded-lg hover:bg-gray-700 transition-colors"
                    >
                      <img src={v.screenshotUrl} alt="" className="w-16 h-16 rounded object-cover" />
                      <div className="flex-1">
                        <div className="text-white font-medium text-sm">{v.usecaseName}</div>
                        <div className="text-gray-400 text-xs">{format(new Date(v.detectedAt), 'PPp')}</div>
                      </div>
                      <StatusBadge status={v.severity} variant="severity" />
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Status */}
            <div className="bg-gray-900 rounded-lg p-6 border border-gray-800">
              <h3 className="font-bold text-white mb-4">Status</h3>
              <StatusBadge status={violation.status} variant="violation" />

              {violation.acknowledgedBy && (
                <div className="mt-4 pt-4 border-t border-gray-800">
                  <div className="text-sm text-gray-400 mb-1">Acknowledged by</div>
                  <div className="text-white font-medium">{violation.acknowledgedBy}</div>
                  <div className="text-xs text-gray-500 mt-1">
                    {format(new Date(violation.acknowledgedAt!), 'PPp')}
                  </div>
                  {violation.status === 'ACKNOWLEDGED' && (
                    <div className="mt-3 p-3 bg-gray-800 rounded text-sm text-gray-300">
                      Violation acknowledged and assigned for resolution.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Actions */}
            {violation.status === 'OPEN' && (
              <div className="bg-gray-900 rounded-lg p-6 border border-gray-800">
                <h3 className="font-bold text-white mb-4">Actions</h3>
                <div className="space-y-3">
                  <textarea
                    value={acknowledgeNote}
                    onChange={(e) => setAcknowledgeNote(e.target.value)}
                    placeholder="Add acknowledgment note..."
                    className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    rows={3}
                  />
                  <button className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors">
                    <CheckCircle className="w-4 h-4" />
                    Acknowledge
                  </button>
                  <button className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg transition-colors">
                    <User className="w-4 h-4" />
                    Assign to Contractor
                  </button>
                  <button className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-red-900/30 hover:bg-red-900/50 text-red-400 rounded-lg transition-colors">
                    <X className="w-4 h-4" />
                    Mark False Positive
                  </button>
                </div>
              </div>
            )}

            {/* Detection Info */}
            <div className="bg-gray-900 rounded-lg p-6 border border-gray-800">
              <h3 className="font-bold text-white mb-4">Detection Info</h3>
              <div className="space-y-3 text-sm">
                <div>
                  <div className="text-gray-400 mb-1">Confidence</div>
                  <div className="text-white font-medium">{(violation.confidence * 100).toFixed(1)}%</div>
                </div>
                <div>
                  <div className="text-gray-400 mb-1">Usecase Type</div>
                  <div className="text-white font-medium">{violation.usecaseType}</div>
                </div>
                <div>
                  <div className="text-gray-400 mb-1">Sub Type</div>
                  <div className="text-white font-medium">{violation.subType}</div>
                </div>
                <div>
                  <div className="text-gray-400 mb-1">Notification Sent</div>
                  <div className="text-white font-medium">{violation.notifSent ? 'Yes' : 'No'}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
