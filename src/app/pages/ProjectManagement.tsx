import { useState } from 'react';
import { mockCompany, Site, Zone, Area } from '../lib/hierarchyData';
import { mockVAServers } from '../lib/mockData';
import { usecaseTemplates } from '../lib/usecaseTemplates';
import {
  Building2,
  MapPin,
  Boxes,
  Grid3x3,
  Camera,
  Server,
  Plus,
  Edit,
  Trash2,
  ChevronRight,
  Settings,
  Map,
  Network,
  ListFilter,
  Activity,
  Video
} from 'lucide-react';

export function ProjectManagement() {
  const [company] = useState(mockCompany);
  const [activeTab, setActiveTab] = useState<'hierarchy' | 'usecases'>('hierarchy');
  const [usecaseView, setUsecaseView] = useState<'byHierarchy' | 'byUsecase'>('byHierarchy');

  const [selectedSite, setSelectedSite] = useState<Site | null>(company.sites[0]);
  const [selectedZone, setSelectedZone] = useState<Zone | null>(null);
  const [selectedArea, setSelectedArea] = useState<Area | null>(null);
  const [showAddModal, setShowAddModal] = useState<'site' | 'zone' | 'area' | null>(null);

  // Helper for View 2: Usecase -> Camera -> Hierarchy
  const getDeployedUsecases = () => {
    const usecaseMap = new Map<string, { template: any, deployments: any[] }>();
    
    company.sites.forEach(site => {
      site.zones.forEach(zone => {
        zone.areas.forEach(area => {
          area.enabledUsecases.forEach(ucId => {
            if (!usecaseMap.has(ucId)) {
              usecaseMap.set(ucId, {
                template: usecaseTemplates.find(t => t.id === ucId),
                deployments: []
              });
            }
            area.cameras.forEach(camId => {
              usecaseMap.get(ucId)?.deployments.push({ camId, area, zone, site });
            });
          });
        });
      });
    });

    return Array.from(usecaseMap.values()).filter(u => u.template);
  };

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="p-6">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white mb-2">Project Management</h1>
            <p className="text-gray-400">Manage company hierarchy, sites, zones, areas, and deployed AI usecases</p>
          </div>
          <div className="flex bg-gray-900 p-1 rounded-lg border border-gray-800">
            <button
              onClick={() => setActiveTab('hierarchy')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                activeTab === 'hierarchy' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              Hierarchy & Assets
            </button>
            <button
              onClick={() => setActiveTab('usecases')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                activeTab === 'usecases' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              Deployed Usecases
            </button>
          </div>
        </div>

        {activeTab === 'hierarchy' ? (
          <>
            {/* Company Header */}
        <div className="mb-6 bg-gradient-to-r from-blue-900 to-blue-800 rounded-lg p-6 border border-blue-700">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 bg-blue-600 rounded-lg flex items-center justify-center">
                <Building2 className="w-8 h-8 text-white" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-white">{company.name}</h2>
                <p className="text-blue-200">{company.industry}</p>
                <div className="flex items-center gap-4 mt-2 text-sm text-blue-300">
                  <span>{company.sites.length} Sites</span>
                  <span>•</span>
                  <span>{company.sites.reduce((sum, s) => sum + s.zones.length, 0)} Zones</span>
                  <span>•</span>
                  <span>{company.sites.reduce((sum, s) => s.zones.reduce((zsum, z) => zsum + z.areas.length, 0) + sum, 0)} Areas</span>
                </div>
              </div>
            </div>
            <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg">
              <Settings className="w-4 h-4" />
              Company Settings
            </button>
          </div>
        </div>

        {/* 3-Column Layout: Sites | Zones | Areas */}
        <div className="grid grid-cols-3 gap-6">
          {/* Sites */}
          <div className="bg-gray-900 rounded-lg border border-gray-800">
            <div className="p-4 border-b border-gray-800 flex items-center justify-between">
              <h3 className="font-bold text-white flex items-center gap-2">
                <MapPin className="w-5 h-5" />
                Sites
              </h3>
              <button
                onClick={() => setShowAddModal('site')}
                className="p-1.5 bg-blue-600 hover:bg-blue-700 rounded text-white"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <div className="divide-y divide-gray-800 max-h-[600px] overflow-y-auto">
              {company.sites.map((site) => (
                <button
                  key={site.id}
                  onClick={() => {
                    setSelectedSite(site);
                    setSelectedZone(null);
                    setSelectedArea(null);
                  }}
                  className={`w-full text-left p-4 hover:bg-gray-800 transition-colors ${
                    selectedSite?.id === site.id ? 'bg-gray-800 border-l-4 border-blue-500' : ''
                  }`}
                >
                  <div className="font-medium text-white mb-1">{site.name}</div>
                  <div className="text-xs text-gray-400">{site.code}</div>
                  <div className="text-xs text-gray-500 mt-1">
                    {site.city}, {site.state}
                  </div>
                  <div className="flex items-center gap-2 mt-2 text-xs">
                    <span className="px-2 py-0.5 bg-blue-900/30 text-blue-400 rounded">
                      {site.zones.length} zones
                    </span>
                    <span className="px-2 py-0.5 bg-green-900/30 text-green-400 rounded">
                      {site.zones.reduce((sum, z) => sum + z.areas.length, 0)} areas
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Zones */}
          <div className="bg-gray-900 rounded-lg border border-gray-800">
            <div className="p-4 border-b border-gray-800 flex items-center justify-between">
              <h3 className="font-bold text-white flex items-center gap-2">
                <Boxes className="w-5 h-5" />
                Zones
              </h3>
              {selectedSite && (
                <button
                  onClick={() => setShowAddModal('zone')}
                  className="p-1.5 bg-blue-600 hover:bg-blue-700 rounded text-white"
                >
                  <Plus className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="divide-y divide-gray-800 max-h-[600px] overflow-y-auto">
              {selectedSite ? (
                selectedSite.zones.map((zone) => (
                  <button
                    key={zone.id}
                    onClick={() => {
                      setSelectedZone(zone);
                      setSelectedArea(null);
                    }}
                    className={`w-full text-left p-4 hover:bg-gray-800 transition-colors ${
                      selectedZone?.id === zone.id ? 'bg-gray-800 border-l-4 border-blue-500' : ''
                    }`}
                  >
                    <div className="font-medium text-white mb-1">{zone.name}</div>
                    <div className="text-xs text-gray-400 mb-2">{zone.code}</div>
                    <div className="text-xs text-gray-500 mb-2">{zone.description}</div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded text-xs ${
                        zone.zoneType === 'process' ? 'bg-red-900/30 text-red-400' :
                        zone.zoneType === 'storage' ? 'bg-orange-900/30 text-orange-400' :
                        zone.zoneType === 'loading' ? 'bg-purple-900/30 text-purple-400' :
                        'bg-gray-700 text-gray-300'
                      }`}>
                        {zone.zoneType}
                      </span>
                      <span className="px-2 py-0.5 bg-green-900/30 text-green-400 rounded text-xs">
                        {zone.areas.length} areas
                      </span>
                      {zone.assignedServerIds.length > 0 && (
                        <span className="px-2 py-0.5 bg-blue-900/30 text-blue-400 rounded text-xs">
                          {zone.assignedServerIds.length} servers
                        </span>
                      )}
                    </div>
                  </button>
                ))
              ) : (
                <div className="p-8 text-center text-gray-500">
                  Select a site to view zones
                </div>
              )}
            </div>
          </div>

          {/* Areas */}
          <div className="bg-gray-900 rounded-lg border border-gray-800">
            <div className="p-4 border-b border-gray-800 flex items-center justify-between">
              <h3 className="font-bold text-white flex items-center gap-2">
                <Grid3x3 className="w-5 h-5" />
                Areas
              </h3>
              {selectedZone && (
                <button
                  onClick={() => setShowAddModal('area')}
                  className="p-1.5 bg-blue-600 hover:bg-blue-700 rounded text-white"
                >
                  <Plus className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="divide-y divide-gray-800 max-h-[600px] overflow-y-auto">
              {selectedZone ? (
                selectedZone.areas.map((area) => (
                  <button
                    key={area.id}
                    onClick={() => setSelectedArea(area)}
                    className={`w-full text-left p-4 hover:bg-gray-800 transition-colors ${
                      selectedArea?.id === area.id ? 'bg-gray-800 border-l-4 border-blue-500' : ''
                    }`}
                  >
                    <div className="font-medium text-white mb-1">{area.name}</div>
                    <div className="text-xs text-gray-400 mb-2">{area.code}</div>
                    <div className="text-xs text-gray-500 mb-2">{area.description}</div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded text-xs ${
                        area.riskLevel === 'high' ? 'bg-red-900/30 text-red-400' :
                        area.riskLevel === 'medium' ? 'bg-yellow-900/30 text-yellow-400' :
                        'bg-green-900/30 text-green-400'
                      }`}>
                        {area.riskLevel} risk
                      </span>
                      <span className="px-2 py-0.5 bg-blue-900/30 text-blue-400 rounded text-xs">
                        {area.cameras.length} cameras
                      </span>
                      <span className="px-2 py-0.5 bg-purple-900/30 text-purple-400 rounded text-xs">
                        {area.enabledUsecases.length} usecases
                      </span>
                    </div>
                  </button>
                ))
              ) : (
                <div className="p-8 text-center text-gray-500">
                  Select a zone to view areas
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Details Panel */}
        {selectedArea && (
          <div className="mt-6 bg-gray-900 rounded-lg border border-gray-800">
            <div className="p-6 border-b border-gray-800">
              <div className="flex items-center gap-2 text-sm text-gray-400 mb-4">
                <span>{selectedSite?.name}</span>
                <ChevronRight className="w-4 h-4" />
                <span>{selectedZone?.name}</span>
                <ChevronRight className="w-4 h-4" />
                <span className="text-white font-medium">{selectedArea.name}</span>
              </div>

              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-xl font-bold text-white mb-2">{selectedArea.name}</h3>
                  <p className="text-gray-400">{selectedArea.description}</p>
                </div>
                <div className="flex gap-2">
                  <button className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-sm flex items-center gap-2">
                    <Edit className="w-4 h-4" />
                    Edit
                  </button>
                  <button className="px-3 py-1.5 bg-red-900/30 hover:bg-red-900/50 text-red-400 rounded-lg text-sm flex items-center gap-2">
                    <Trash2 className="w-4 h-4" />
                    Delete
                  </button>
                </div>
              </div>
            </div>

            <div className="p-6 grid grid-cols-2 gap-6">
              {/* Camera Assignment */}
              <div>
                <h4 className="font-bold text-white mb-3 flex items-center gap-2">
                  <Camera className="w-5 h-5" />
                  Assigned Cameras ({selectedArea.cameras.length})
                </h4>
                <div className="space-y-2">
                  {selectedArea.cameras.map((camId) => (
                    <div key={camId} className="flex items-center justify-between p-3 bg-gray-800 rounded-lg">
                      <span className="text-white font-medium">{camId}</span>
                      <button className="text-red-400 hover:text-red-300">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  <button className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm">
                    <Plus className="w-4 h-4" />
                    Assign Camera
                  </button>
                </div>
              </div>

              {/* Server Mapping */}
              <div>
                <h4 className="font-bold text-white mb-3 flex items-center gap-2">
                  <Server className="w-5 h-5" />
                  VA Server Assignment
                </h4>
                <div className="space-y-2">
                  {selectedZone?.assignedServerIds.map((serverId) => {
                    const server = mockVAServers.find(s => s.id === serverId);
                    return server ? (
                      <div key={serverId} className="p-3 bg-gray-800 rounded-lg">
                        <div className="font-medium text-white">{server.name}</div>
                        <div className="text-xs text-gray-400">
                          {server.gpuModel} × {server.gpuCount} - {server.totalVramGB}GB VRAM
                        </div>
                        <div className="text-xs text-green-400 mt-1">Zone Level Assignment</div>
                      </div>
                    ) : null;
                  })}
                  <button className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm">
                    <Plus className="w-4 h-4" />
                    Assign Server to Zone
                  </button>
                </div>
              </div>

              {/* Enabled Usecases */}
              <div className="col-span-2">
                <h4 className="font-bold text-white mb-3">Enabled Usecases ({selectedArea.enabledUsecases.length})</h4>
                <div className="flex gap-2 flex-wrap">
                  {selectedArea.enabledUsecases.map((uc) => (
                    <span key={uc} className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm font-medium">
                      {uc.toUpperCase()}
                    </span>
                  ))}
                  <button className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-sm">
                    Configure Usecases →
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
          </>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center gap-2 border-b border-gray-800 pb-4">
              <button
                onClick={() => setUsecaseView('byHierarchy')}
                className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors ${
                  usecaseView === 'byHierarchy' ? 'bg-blue-600/20 text-blue-400' : 'bg-gray-900 text-gray-400 hover:bg-gray-800'
                }`}
              >
                <Network className="w-4 h-4" />
                Hierarchy → Cameras → Usecases
              </button>
              <button
                onClick={() => setUsecaseView('byUsecase')}
                className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors ${
                  usecaseView === 'byUsecase' ? 'bg-purple-600/20 text-purple-400' : 'bg-gray-900 text-gray-400 hover:bg-gray-800'
                }`}
              >
                <Activity className="w-4 h-4" />
                Usecases → Cameras → Hierarchy
              </button>
            </div>

            {usecaseView === 'byHierarchy' ? (
              <div className="space-y-6">
                {company.sites.map(site => (
                  <div key={site.id} className="bg-gray-900 rounded-xl border border-gray-800 p-6 shadow-lg">
                    <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-3">
                      <div className="w-8 h-8 rounded bg-blue-900/50 flex items-center justify-center">
                        <MapPin className="w-4 h-4 text-blue-400"/>
                      </div>
                      Site: {site.name}
                    </h3>
                    <div className="space-y-6">
                      {site.zones.map(zone => (
                        <div key={zone.id} className="pl-6 border-l-2 border-gray-800">
                          <h4 className="text-lg font-bold text-gray-200 mb-4 flex items-center gap-2">
                            <Boxes className="w-5 h-5 text-purple-500"/> Zone: {zone.name}
                          </h4>
                          <div className="space-y-6">
                            {zone.areas.map(area => (
                              <div key={area.id} className="pl-6 border-l-2 border-gray-800">
                                <h5 className="font-medium text-gray-300 mb-3 flex items-center gap-2">
                                  <Grid3x3 className="w-4 h-4 text-green-500"/> Area: {area.name}
                                </h5>
                                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mt-2">
                                  {area.cameras.map(camId => (
                                    <div key={camId} className="bg-gray-950 p-4 rounded-lg border border-gray-800">
                                      <div className="font-bold text-white mb-3 flex items-center gap-2">
                                        <div className="w-6 h-6 rounded bg-gray-800 flex items-center justify-center">
                                          <Video className="w-3 h-3 text-gray-400"/>
                                        </div>
                                        Camera: {camId}
                                      </div>
                                      <div className="space-y-2">
                                        {area.enabledUsecases.length > 0 ? area.enabledUsecases.map(ucId => {
                                          const template = usecaseTemplates.find(t => t.id === ucId);
                                          if(!template) return null;
                                          return (
                                            <div key={ucId} className="bg-gray-900 p-3 rounded border border-gray-700 hover:border-blue-500/50 transition-colors">
                                              <div className="font-medium text-sm text-blue-400 flex items-center justify-between">
                                                {template.name}
                                                <span className="text-[10px] px-1.5 py-0.5 bg-blue-900/30 rounded text-blue-300">Active</span>
                                              </div>
                                              <div className="text-xs text-gray-500 mt-1 line-clamp-1">{template.description}</div>
                                            </div>
                                          );
                                        }) : (
                                          <div className="text-xs text-gray-600 italic p-2 bg-gray-900 rounded">No usecases active on this camera</div>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                  {area.cameras.length === 0 && (
                                    <div className="text-sm text-gray-600 italic p-4 bg-gray-950 rounded-lg border border-gray-800">
                                      No cameras assigned to this area
                                    </div>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-6">
                {getDeployedUsecases().map(({ template, deployments }) => (
                  <div key={template.id} className="bg-gray-900 rounded-xl border border-gray-800 p-6 shadow-lg">
                    <div className="flex items-start justify-between mb-6">
                      <div className="flex items-start gap-4">
                        <div className={`w-12 h-12 rounded-lg flex items-center justify-center bg-purple-600/20 text-purple-400`}>
                           <Activity className="w-6 h-6" />
                        </div>
                        <div>
                          <h3 className="text-xl font-bold text-white">{template.name}</h3>
                          <p className="text-gray-400 text-sm mt-1">{template.description}</p>
                        </div>
                      </div>
                      <div className="text-sm font-medium bg-purple-900/30 text-purple-400 px-3 py-1.5 rounded-lg border border-purple-500/20">
                        Active on {deployments.length} Camera{deployments.length !== 1 && 's'}
                      </div>
                    </div>
                    
                    <div className="bg-gray-950 rounded-xl p-5 border border-gray-800">
                      <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-4 flex items-center gap-2">
                        <ListFilter className="w-4 h-4" /> Configured Cameras Mapping
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {deployments.map((dep, idx) => (
                          <div key={idx} className="bg-gray-900 p-4 rounded-lg flex flex-col gap-3 border border-gray-700 hover:border-purple-500/50 transition-colors">
                            <div className="font-bold text-white flex items-center gap-2 text-sm">
                              <Video className="w-4 h-4 text-purple-400"/> {dep.camId}
                            </div>
                            <div className="text-xs text-gray-400 flex flex-wrap items-center gap-1.5 bg-gray-950 p-2 rounded">
                              <span className="text-blue-400/80">{dep.site.code}</span>
                              <ChevronRight className="w-3 h-3 text-gray-600" />
                              <span className="text-green-400/80">{dep.zone.code}</span>
                              <ChevronRight className="w-3 h-3 text-gray-600" />
                              <span className="text-gray-200 font-medium">{dep.area.name}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
                
                {getDeployedUsecases().length === 0 && (
                  <div className="p-12 text-center text-gray-500 bg-gray-900 rounded-lg border border-gray-800 flex flex-col items-center gap-4">
                    <Activity className="w-12 h-12 opacity-20" />
                    <p>No usecases are currently deployed across any site.</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
