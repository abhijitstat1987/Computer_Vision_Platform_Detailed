import React, { useState, useRef, useEffect } from 'react';
import { DndProvider, useDrag, useDrop } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { 
  Camera, BrainCircuit, Database, HardDrive, Server, 
  Settings, Save, Play, Code2, Plus, Trash2, Maximize,
  MessageSquare, Wand2, CheckCircle, Zap, LayoutDashboard,
  BarChart, Globe, Copy, Cpu, ShieldAlert, DollarSign, Workflow
} from 'lucide-react';
import { usecaseTemplates, UsecaseTemplate } from '../lib/usecaseTemplates';
import { mockCameras, mockVAServers } from '../lib/mockData';
import { mockCompany } from '../lib/hierarchyData';

// Types
type NodeType = 'camera' | 'model' | 'database' | 'storage' | 'server' | 'cluster' | 'kpi_builder' | 'api_publisher' | 'llm_router';

interface PipelineNode {
  id: string;
  type: NodeType;
  name: string;
  config: any;
}

const ITEM_TYPE = 'PIPELINE_NODE';

// --- Draggable Sidebar Item ---
function SidebarItem({ type, name, icon: Icon, color }: { type: NodeType, name: string, icon: any, color: string }) {
  const [{ isDragging }, drag] = useDrag(() => ({
    type: ITEM_TYPE,
    item: { type, name },
    collect: (monitor) => ({
      isDragging: !!monitor.isDragging(),
    }),
  }));

  return (
    <div
      ref={drag}
      className={`p-3 mb-2 rounded-lg border border-gray-700 bg-gray-800 flex items-center gap-3 cursor-grab hover:bg-gray-750 transition-colors ${isDragging ? 'opacity-50' : 'opacity-100'}`}
    >
      <div className={`w-8 h-8 rounded flex items-center justify-center ${color}`}>
        <Icon className="w-4 h-4 text-white" />
      </div>
      <span className="font-medium text-white text-sm">{name}</span>
    </div>
  );
}

// --- Main Builder Component ---
export function UsecaseStudio() {
  const [nodes, setNodes] = useState<PipelineNode[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [showDeployModal, setShowDeployModal] = useState(false);

  // New States for Project and Hierarchy
  const [projectName, setProjectName] = useState('New Safety Pipeline');
  const [hierarchy, setHierarchy] = useState({ companyId: mockCompany.id, siteId: '', zoneId: '', areaId: '' });

  const sites = mockCompany.sites || [];
  const selectedSite = sites.find(s => s.id === hierarchy.siteId);
  const zones = selectedSite?.zones || [];
  const selectedZone = zones.find(z => z.id === hierarchy.zoneId);
  const areas = selectedZone?.areas || [];

  const handleDrop = (item: { type: NodeType, name: string }) => {
    const newNode: PipelineNode = {
      id: `${item.type}-${Date.now()}`,
      type: item.type,
      name: item.name,
      config: getDefaultConfig(item.type)
    };
    setNodes((prev) => [...prev, newNode]);
    setSelectedNodeId(newNode.id);
  };

  const getDefaultConfig = (type: NodeType) => {
    switch (type) {
      case 'camera': return { cameraId: '', roiType: 'none', roiCoordinates: [] };
      case 'model': return { templateId: '', subUsecases: [], generatedCode: '', customTemplateName: '', customTemplateDescription: '', baseModel: 'yolov8', targetCameraId: '' };
      case 'database': return { host: 'localhost', port: 5432, dbName: 'visionnxt', schema: 'public', table: 'alerts' };
      case 'storage': return { folderPath: '/mnt/data/visionnxt', logPath: '/var/log/visionnxt/app.log' };
      case 'server': return { serverId: '', framerate: 15 };
      case 'cluster': return { clusterMode: 'existing', clusterName: '', newClusterConfig: { provider: '', nodes: 3, instanceType: 't3.xlarge' } };
      case 'kpi_builder': return { instruction: '', generatedQuery: '', dashboardWidgetType: 'line_chart', metricName: '' };
      case 'api_publisher': return { endpointRoute: '/api/v1/kpi', method: 'GET', authType: 'api_key', isPublished: false };
      case 'llm_router': return { strategy: 'fallback', primary: { provider: 'openai', model: 'gpt-4-turbo', apiKey: '' }, fallback: { provider: 'huggingface', model: 'mistralai/Mixtral-8x7B-Instruct-v0.1', apiKey: '' } };
      default: return {};
    }
  };

  const updateNodeConfig = (id: string, newConfig: any) => {
    setNodes(nodes.map(n => n.id === id ? { ...n, config: { ...n.config, ...newConfig } } : n));
  };

  const updateNodeName = (id: string, newName: string) => {
    setNodes(nodes.map(n => n.id === id ? { ...n, name: newName } : n));
  };

  const removeNode = (id: string) => {
    setNodes(nodes.filter(n => n.id !== id));
    if (selectedNodeId === id) setSelectedNodeId(null);
  };

  const selectedNode = nodes.find(n => n.id === selectedNodeId);

  return (
    <DndProvider backend={HTML5Backend}>
      <div className="flex flex-col h-full w-full bg-[#0a0a0a] overflow-hidden">
        
        {/* Top Header - Project & Hierarchy */}
        <div className="h-16 border-b border-gray-800 bg-gray-900 flex items-center px-6 gap-6 shrink-0 z-10 relative">
          <div className="flex-1 flex items-center gap-4">
            <LayoutDashboard className="w-5 h-5 text-blue-500" />
            <input 
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="bg-transparent border-none text-white font-bold text-lg focus:ring-0 w-64 focus:outline-none focus:border-b border-transparent focus:border-blue-500 transition-all pb-1"
              placeholder="Project Name"
            />
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 mr-2">
              <span className="text-xs text-gray-500 font-medium uppercase tracking-wider">Hierarchy:</span>
            </div>
            <select 
              value={hierarchy.siteId}
              onChange={e => setHierarchy({...hierarchy, siteId: e.target.value, zoneId: '', areaId: ''})}
              className="bg-gray-800 border border-gray-700 text-white text-sm rounded-md px-3 py-1.5 focus:border-blue-500 focus:outline-none"
            >
              <option value="">-- Select Site --</option>
              {sites.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>

            <select 
              value={hierarchy.zoneId}
              disabled={!hierarchy.siteId}
              onChange={e => setHierarchy({...hierarchy, zoneId: e.target.value, areaId: ''})}
              className="bg-gray-800 border border-gray-700 text-white text-sm rounded-md px-3 py-1.5 focus:border-blue-500 focus:outline-none disabled:opacity-50"
            >
              <option value="">-- Select Zone --</option>
              {zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
            </select>

            <select 
              value={hierarchy.areaId}
              disabled={!hierarchy.zoneId}
              onChange={e => setHierarchy({...hierarchy, areaId: e.target.value})}
              className="bg-gray-800 border border-gray-700 text-white text-sm rounded-md px-3 py-1.5 focus:border-blue-500 focus:outline-none disabled:opacity-50"
            >
              <option value="">-- Select Area --</option>
              {areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            
            <button className="ml-4 px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-sm font-medium flex items-center gap-2 transition-colors">
              <Save className="w-4 h-4" /> Save Pipeline
            </button>
          </div>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Left Sidebar - Toolbox */}
          <div className="w-64 border-r border-gray-800 bg-gray-900 flex flex-col shrink-0">
            <div className="p-4 border-b border-gray-800">
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">Builder Toolbox</h2>
              <p className="text-xs text-gray-400 mt-1">Drag items to canvas</p>
            </div>
            <div className="p-4 flex-1 overflow-y-auto">
              <div className="mb-6">
                <h3 className="text-xs font-semibold text-gray-500 mb-3 uppercase">Sources</h3>
                <SidebarItem type="camera" name="Camera Stream" icon={Camera} color="bg-blue-600" />
              </div>
              
              <div className="mb-6">
                <h3 className="text-xs font-semibold text-gray-500 mb-3 uppercase">AI Engine</h3>
                <SidebarItem type="model" name="AI Model / Usecase" icon={BrainCircuit} color="bg-purple-600" />
                <SidebarItem type="llm_router" name="LLM Router & Gateway" icon={Workflow} color="bg-fuchsia-600" />
              </div>

              <div className="mb-6">
                <h3 className="text-xs font-semibold text-gray-500 mb-3 uppercase">Infrastructure</h3>
                <SidebarItem type="server" name="VA Server" icon={Server} color="bg-emerald-600" />
                <SidebarItem type="cluster" name="Kubernetes Cluster" icon={Zap} color="bg-cyan-600" />
              </div>
              
              <div className="mb-6">
                <h3 className="text-xs font-semibold text-gray-500 mb-3 uppercase">Outputs</h3>
                <SidebarItem type="database" name="Database Connection" icon={Database} color="bg-orange-600" />
                <SidebarItem type="storage" name="External Storage" icon={HardDrive} color="bg-rose-600" />
              </div>

              <div className="mb-6">
                <h3 className="text-xs font-semibold text-gray-500 mb-3 uppercase">Analytics & Integrations</h3>
                <SidebarItem type="kpi_builder" name="KPI Builder" icon={BarChart} color="bg-indigo-600" />
                <SidebarItem type="api_publisher" name="REST API Endpoint" icon={Globe} color="bg-teal-600" />
              </div>
            </div>
          </div>

          {/* Center - Canvas */}
          <PipelineCanvas 
            nodes={nodes} 
            onDrop={handleDrop} 
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
            onRemoveNode={removeNode}
            onDeploy={() => setShowDeployModal(true)}
          />

          {/* Right Sidebar - Configuration */}
          <div className="w-96 border-l border-gray-800 bg-gray-900 flex flex-col shrink-0">
            <div className="p-4 border-b border-gray-800 flex items-center justify-between">
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">Configuration</h2>
              <Settings className="w-4 h-4 text-gray-400" />
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {selectedNode ? (
                <div className="space-y-6">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-gray-500 uppercase tracking-wider">Node Name</label>
                    <input
                      type="text"
                      value={selectedNode.name}
                      onChange={(e) => updateNodeName(selectedNode.id, e.target.value)}
                      className="w-full bg-gray-950 border border-gray-800 rounded p-2 text-white text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div className="w-full h-px bg-gray-800" />
                  <NodeConfigurator 
                    node={selectedNode}
                    nodes={nodes}
                    updateConfig={(cfg) => updateNodeConfig(selectedNode.id, cfg)} 
                  />
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-gray-500">
                  <Settings className="w-12 h-12 mb-3 opacity-20" />
                  <p className="text-sm text-center">Select a node from the canvas<br/>to configure it.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {showDeployModal && (
        <DeploymentModal onClose={() => setShowDeployModal(false)} nodes={nodes} />
      )}
    </DndProvider>
  );
}

// --- Canvas Component ---
function PipelineCanvas({ nodes, onDrop, selectedNodeId, onSelectNode, onRemoveNode, onDeploy }: any) {
  const [{ isOver }, drop] = useDrop(() => ({
    accept: ITEM_TYPE,
    drop: (item: any) => onDrop(item),
    collect: (monitor) => ({
      isOver: !!monitor.isOver(),
    }),
  }));

  return (
    <div className="flex-1 flex flex-col bg-gray-950 relative overflow-hidden">
      <div className="absolute top-4 right-4 z-10">
        <button 
          onClick={onDeploy}
          disabled={nodes.length === 0}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-sm font-medium flex items-center gap-2 disabled:opacity-50"
        >
          <Play className="w-4 h-4" /> Build & Deploy Pipeline
        </button>
      </div>

      <div 
        ref={drop} 
        className={`flex-1 overflow-y-auto p-12 ${isOver ? 'bg-blue-900/10' : ''} transition-colors flex flex-col items-center`}
      >
        {nodes.length === 0 ? (
          <div className="m-auto flex flex-col items-center justify-center text-gray-500 border-2 border-dashed border-gray-800 rounded-xl p-12 w-full max-w-lg">
            <Plus className="w-12 h-12 mb-4 opacity-50" />
            <h3 className="text-lg font-medium text-gray-400 mb-2">Empty Pipeline</h3>
            <p className="text-center text-sm">Drag and drop components from the toolbox to build your AI usecase pipeline.</p>
          </div>
        ) : (
          <div className="w-full max-w-3xl space-y-4">
            {nodes.map((node: any, index: number) => (
              <React.Fragment key={node.id}>
                {/* Connector Line */}
                {index > 0 && (
                  <div className="w-0.5 h-8 bg-gray-700 mx-auto" />
                )}
                
                {/* Node Card */}
                <div 
                  onClick={() => onSelectNode(node.id)}
                  className={`relative p-4 rounded-xl border-2 cursor-pointer transition-all bg-gray-900 shadow-lg ${
                    selectedNodeId === node.id ? 'border-blue-500 shadow-blue-900/20' : 'border-gray-800 hover:border-gray-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${getNodeColor(node.type)}`}>
                        {getNodeIcon(node.type)}
                      </div>
                      <div>
                        <h4 className="font-bold text-white text-lg">{node.name}</h4>
                        <p className="text-xs text-gray-400 font-mono mt-1">{node.id}</p>
                      </div>
                    </div>
                    
                    <button 
                      onClick={(e) => { e.stopPropagation(); onRemoveNode(node.id); }}
                      className="p-2 text-gray-500 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function getNodeColor(type: string) {
  switch(type) {
    case 'camera': return 'bg-blue-600';
    case 'model': return 'bg-purple-600';
    case 'server': return 'bg-emerald-600';
    case 'cluster': return 'bg-cyan-600';
    case 'database': return 'bg-orange-600';
    case 'storage': return 'bg-rose-600';
    case 'kpi_builder': return 'bg-indigo-600';
    case 'api_publisher': return 'bg-teal-600';
    case 'llm_router': return 'bg-fuchsia-600';
    default: return 'bg-gray-600';
  }
}

function getNodeIcon(type: string) {
  switch(type) {
    case 'camera': return <Camera className="w-5 h-5 text-white" />;
    case 'model': return <BrainCircuit className="w-5 h-5 text-white" />;
    case 'server': return <Server className="w-5 h-5 text-white" />;
    case 'cluster': return <Zap className="w-5 h-5 text-white" />;
    case 'database': return <Database className="w-5 h-5 text-white" />;
    case 'storage': return <HardDrive className="w-5 h-5 text-white" />;
    case 'kpi_builder': return <BarChart className="w-5 h-5 text-white" />;
    case 'api_publisher': return <Globe className="w-5 h-5 text-white" />;
    case 'llm_router': return <Workflow className="w-5 h-5 text-white" />;
    default: return null;
  }
}

// --- Specific Configurators ---
function NodeConfigurator({ node, nodes, updateConfig }: { node: PipelineNode, nodes: PipelineNode[], updateConfig: (cfg: any) => void }) {
  switch (node.type) {
    case 'camera': return <CameraConfigurator config={node.config} updateConfig={updateConfig} />;
    case 'model': return <ModelConfigurator config={node.config} nodes={nodes} updateConfig={updateConfig} />;
    case 'database': return <DatabaseConfigurator config={node.config} updateConfig={updateConfig} />;
    case 'storage': return <StorageConfigurator config={node.config} updateConfig={updateConfig} />;
    case 'server': return <ServerConfigurator config={node.config} updateConfig={updateConfig} />;
    case 'cluster': return <ClusterConfigurator config={node.config} updateConfig={updateConfig} />;
    case 'kpi_builder': return <KPIBuilderConfigurator config={node.config} updateConfig={updateConfig} />;
    case 'api_publisher': return <APIPublisherConfigurator config={node.config} updateConfig={updateConfig} />;
    case 'llm_router': return <LLMRouterConfigurator config={node.config} updateConfig={updateConfig} />;
    default: return <div>Unknown node type</div>;
  }
}

// 1. Camera Configurator with ROI Drawing
function CameraConfigurator({ config, updateConfig }: any) {
  const [showROIModal, setShowROIModal] = useState(false);

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-gray-400 mb-1">Select Camera</label>
        <select 
          value={config.cameraId}
          onChange={e => updateConfig({ cameraId: e.target.value })}
          className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm"
        >
          <option value="">-- Choose Camera --</option>
          {mockCameras.map(c => (
            <option key={c.id} value={c.id}>{c.name} ({c.ipAddress})</option>
          ))}
        </select>
      </div>

      <div className="pt-4 border-t border-gray-800">
        <label className="block text-xs font-medium text-gray-400 mb-2">Region of Interest (ROI)</label>
        <div className="bg-gray-800 rounded-lg p-3 text-center mb-2">
          {config.roiCoordinates && config.roiCoordinates.length > 0 ? (
            <div className="text-sm text-green-400 font-medium flex items-center justify-center gap-2">
              <CheckCircle className="w-4 h-4" /> ROI Configured ({config.roiType})
            </div>
          ) : (
            <div className="text-sm text-gray-500">No ROI defined (Full Frame)</div>
          )}
        </div>
        <button 
          onClick={() => setShowROIModal(true)}
          disabled={!config.cameraId}
          className="w-full py-2 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-white rounded text-sm font-medium transition-colors"
        >
          Draw ROI
        </button>
      </div>

      {showROIModal && (
        <ROIDrawingModal 
          config={config} 
          updateConfig={updateConfig} 
          onClose={() => setShowROIModal(false)} 
        />
      )}
    </div>
  );
}

// ROI Drawing tool
function ROIDrawingModal({ config, updateConfig, onClose }: any) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [points, setPoints] = useState<{x: number, y: number}[]>(config.roiCoordinates || []);
  const [mode, setMode] = useState<'polygon' | 'square'>('polygon');

  useEffect(() => {
    drawCanvas();
  }, [points]);

  const drawCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Draw background image placeholder
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#333';
    ctx.textAlign = 'center';
    ctx.fillText('Camera Feed Simulation', canvas.width/2, canvas.height/2);

    if (points.length > 0) {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for(let i=1; i<points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      if (points.length > 2) ctx.closePath();
      
      ctx.fillStyle = 'rgba(59, 130, 246, 0.2)';
      ctx.fill();
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Draw points
      points.forEach(p => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.stroke();
      });
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (mode === 'polygon') {
      setPoints([...points, { x, y }]);
    } else if (mode === 'square') {
      if (points.length === 0) {
        setPoints([{ x, y }]);
      } else if (points.length === 1) {
        const start = points[0];
        setPoints([
          start,
          { x, y: start.y },
          { x, y },
          { x: start.x, y }
        ]);
      } else {
        setPoints([{ x, y }]);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-8 backdrop-blur-sm">
      <div className="bg-gray-900 rounded-xl border border-gray-700 w-full max-w-4xl flex flex-col overflow-hidden">
        <div className="p-4 border-b border-gray-800 flex justify-between items-center">
          <h3 className="text-lg font-bold text-white">Draw Region of Interest</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-white">✕</button>
        </div>
        
        <div className="p-4 flex gap-4 bg-gray-950">
          <div className="flex bg-gray-800 rounded-lg p-1">
            <button 
              onClick={() => { setMode('polygon'); setPoints([]); }}
              className={`px-4 py-1.5 rounded text-sm font-medium ${mode === 'polygon' ? 'bg-blue-600 text-white' : 'text-gray-400'}`}
            >
              Polygon
            </button>
            <button 
              onClick={() => { setMode('square'); setPoints([]); }}
              className={`px-4 py-1.5 rounded text-sm font-medium ${mode === 'square' ? 'bg-blue-600 text-white' : 'text-gray-400'}`}
            >
              Square
            </button>
          </div>
          <button 
            onClick={() => setPoints([])}
            className="px-4 py-1.5 bg-gray-800 text-gray-300 rounded text-sm hover:bg-gray-700"
          >
            Clear
          </button>
        </div>

        <div className="bg-black relative p-4 flex justify-center items-center">
          <canvas 
            ref={canvasRef}
            width={800}
            height={450}
            onClick={handleCanvasClick}
            className="border border-gray-800 cursor-crosshair rounded"
          />
        </div>
        
        <div className="p-4 border-t border-gray-800 flex justify-end gap-3 bg-gray-900">
          <button onClick={onClose} className="px-4 py-2 text-gray-400 hover:text-white text-sm">Cancel</button>
          <button 
            onClick={() => {
              updateConfig({ roiCoordinates: points, roiType: mode });
              onClose();
            }}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded text-sm font-medium"
          >
            Save ROI
          </button>
        </div>
      </div>
    </div>
  );
}

// 2. AI Model Configurator with LLM Chat
function ModelConfigurator({ config, nodes, updateConfig }: any) {
  const [activeTab, setActiveTab] = useState<'template' | 'llm'>('template');
  const [chatInput, setChatInput] = useState(config.prompt || '');
  const [isGenerating, setIsGenerating] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const selectedTemplate = usecaseTemplates.find(t => t.id === config.templateId);
  const cameraNodes = nodes?.filter((n: any) => n.type === 'camera') || [];

  const handleGenerateCode = () => {
    if (!chatInput.trim()) return;
    setIsGenerating(true);
    setSaveSuccess(false);
    // Simulate LLM Generation
    setTimeout(() => {
      const className = config.customTemplateName ? config.customTemplateName.replace(/[^a-zA-Z0-9]/g, '') : 'CustomUsecase';
      const base = config.baseModel === 'resnet' ? 'ResNet50' : config.baseModel === 'custom' ? 'CustomModel' : 'YOLO';
      const mockPythonCode = `import cv2\nimport numpy as np\nfrom ultralytics import ${base}\n\nclass ${className}Model:\n    def __init__(self, model_path, config):\n        self.vision_model = ${base}(model_path)\n        self.threshold = config.get('confidence', 0.5)\n        # Target Camera specific logic applied\n        # Generated Criterion: "${chatInput}"\n        self.target_camera_id = "${config.targetCameraId || 'all'}"\n\n    def process_frame(self, frame, camera_id=None, roi_coords=None):\n        if self.target_camera_id != 'all' and camera_id != self.target_camera_id:\n            return []\n            \n        results = self.vision_model(frame)\n        alerts = []\n        for r in results:\n            boxes = r.boxes\n            for box in boxes:\n                if box.conf > self.threshold:\n                    alerts.append({\n                        "type": "custom_alert",\n                        "bbox": box.xyxy.tolist(),\n                        "confidence": float(box.conf)\n                    })\n        return alerts`;
      updateConfig({ generatedCode: mockPythonCode, prompt: chatInput });
      setIsGenerating(false);
    }, 2000);
  };

  const handleSaveTemplate = () => {
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  return (
    <div className="space-y-4">
      <div className="flex border-b border-gray-700 mb-4">
        <button 
          className={`px-4 py-2 text-sm font-medium border-b-2 ${activeTab === 'template' ? 'border-blue-500 text-blue-400' : 'border-transparent text-gray-400'}`}
          onClick={() => setActiveTab('template')}
        >
          Templates
        </button>
        <button 
          className={`px-4 py-2 text-sm font-medium border-b-2 ${activeTab === 'llm' ? 'border-blue-500 text-blue-400' : 'border-transparent text-gray-400'}`}
          onClick={() => setActiveTab('llm')}
        >
          AI Builder
        </button>
      </div>

      {activeTab === 'template' && (
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1">Select Usecase</label>
            <select 
              value={config.templateId}
              onChange={e => updateConfig({ templateId: e.target.value, subUsecases: [] })}
              className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm"
            >
              <option value="">-- Choose Template --</option>
              {usecaseTemplates.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>

          {selectedTemplate && (
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-2">Enable Sub-Usecases</label>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {selectedTemplate.subUsecases.map(sub => (
                  <label key={sub.id} className="flex items-start gap-2 p-2 bg-gray-800 rounded text-sm cursor-pointer hover:bg-gray-750">
                    <input 
                      type="checkbox" 
                      className="mt-1"
                      checked={(config.subUsecases || []).includes(sub.id)}
                      onChange={(e) => {
                        const subs = config.subUsecases || [];
                        if (e.target.checked) updateConfig({ subUsecases: [...subs, sub.id] });
                        else updateConfig({ subUsecases: subs.filter((id: string) => id !== sub.id) });
                      }}
                    />
                    <div>
                      <div className="text-white font-medium">{sub.name}</div>
                      <div className="text-xs text-gray-400">{sub.description}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'llm' && (
        <div className="space-y-4 flex flex-col h-full">
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1">New Template Name</label>
            <input 
              type="text" 
              value={config.customTemplateName || ''} 
              onChange={e => updateConfig({ customTemplateName: e.target.value })}
              placeholder="e.g., Loading Bay Logic"
              className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1">Description</label>
            <input 
              type="text" 
              value={config.customTemplateDescription || ''} 
              onChange={e => updateConfig({ customTemplateDescription: e.target.value })}
              placeholder="e.g., Monitors loading bay for unauthorized personnel"
              className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1">Base Vision Model</label>
            <select 
              value={config.baseModel || 'yolov8'}
              onChange={e => updateConfig({ baseModel: e.target.value })}
              className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm"
            >
              <option value="yolov8">YOLOv8 (Object Detection)</option>
              <option value="resnet">ResNet50 (Classification)</option>
              <option value="custom">Custom Pre-trained Base</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1">Target Camera (Optional Binding)</label>
            <select 
              value={config.targetCameraId || ''}
              onChange={e => updateConfig({ targetCameraId: e.target.value })}
              className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm"
            >
              <option value="">-- Apply to Pipeline (All Cameras) --</option>
              {cameraNodes.map((cn: any) => (
                <option key={cn.id} value={cn.config.cameraId || cn.id}>
                  {cn.name} {cn.config.cameraId ? `(${cn.config.cameraId})` : ''}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-gray-500 mt-1">Bind this logic exclusively to one camera source in the pipeline.</p>
          </div>

          <div className="bg-blue-900/20 p-3 rounded-lg border border-blue-900/50 mt-2">
            <p className="text-xs text-blue-300 flex items-center gap-2">
              <Wand2 className="w-4 h-4 shrink-0" />
              Describe your custom logic / criterion. The AI will generate code extending the base model above.
            </p>
          </div>

          <div className="flex-1">
            <textarea
              value={chatInput}
              onChange={e => setChatInput(e.target.value)}
              placeholder="E.g., If more than 3 bounding boxes are detected, raise a custom alert..."
              className="w-full h-24 bg-gray-800 border border-gray-700 rounded p-3 text-white text-sm resize-none focus:border-blue-500 focus:outline-none"
            />
            <button 
              onClick={handleGenerateCode}
              disabled={isGenerating || !chatInput.trim()}
              className="mt-2 w-full py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded text-sm font-medium flex justify-center items-center gap-2 transition-all"
            >
              {isGenerating ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Code2 className="w-4 h-4" />}
              Generate Logic
            </button>
          </div>

          {config.generatedCode && (
            <div className="mt-4 border-t border-gray-800 pt-4">
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-medium text-gray-400">Generated Integration Code</label>
                <button className="text-xs text-blue-400 hover:text-blue-300">Copy</button>
              </div>
              <pre className="bg-[#1e1e1e] p-3 rounded-lg overflow-x-auto border border-gray-800 text-xs text-green-400 font-mono h-48 overflow-y-auto mb-3">
                {config.generatedCode}
              </pre>
              
              <button 
                onClick={handleSaveTemplate}
                className={`w-full py-2 flex justify-center items-center gap-2 rounded text-sm font-medium transition-colors ${
                  saveSuccess ? 'bg-green-600 hover:bg-green-700 text-white' : 'bg-gray-700 hover:bg-gray-600 text-white'
                }`}
              >
                {saveSuccess ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                {saveSuccess ? 'Template Saved!' : 'Save as New Template'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// 3. Database Configurator
function DatabaseConfigurator({ config, updateConfig }: any) {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-gray-400 mb-1">Host IP / URL</label>
        <input 
          type="text" value={config.host} onChange={e => updateConfig({ host: e.target.value })}
          className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-400 mb-1">Port</label>
          <input 
            type="number" value={config.port} onChange={e => updateConfig({ port: parseInt(e.target.value) })}
            className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-400 mb-1">DB Name</label>
          <input 
            type="text" value={config.dbName} onChange={e => updateConfig({ dbName: e.target.value })}
            className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm"
          />
        </div>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-400 mb-1">Schema</label>
        <input 
          type="text" value={config.schema} onChange={e => updateConfig({ schema: e.target.value })}
          className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-400 mb-1">Table Name</label>
        <input 
          type="text" value={config.table} onChange={e => updateConfig({ table: e.target.value })}
          className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm"
        />
      </div>
      <button className="w-full py-2 bg-gray-800 hover:bg-gray-700 text-blue-400 border border-gray-700 rounded text-sm font-medium">
        Test Connection
      </button>
    </div>
  );
}

// 4. Storage Configurator
function StorageConfigurator({ config, updateConfig }: any) {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-gray-400 mb-1">External Storage Folder Path</label>
        <input 
          type="text" value={config.folderPath} onChange={e => updateConfig({ folderPath: e.target.value })}
          placeholder="/mnt/nas/visionnxt-alerts"
          className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm font-mono"
        />
        <p className="text-xs text-gray-500 mt-1">Images and video clips will be saved here.</p>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-400 mb-1">Log File Path</label>
        <input 
          type="text" value={config.logPath} onChange={e => updateConfig({ logPath: e.target.value })}
          placeholder="/var/log/visionnxt/app.log"
          className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm font-mono"
        />
      </div>
    </div>
  );
}

// 5. Server Configurator
function ServerConfigurator({ config, updateConfig }: any) {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-gray-400 mb-1">Select VA Server</label>
        <select 
          value={config.serverId}
          onChange={e => updateConfig({ serverId: e.target.value })}
          className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm"
        >
          <option value="">-- Choose Server --</option>
          {mockVAServers.map(s => (
            <option key={s.id} value={s.id}>{s.name} ({s.gpuModel})</option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-400 mb-1">Processing FPS Limit</label>
        <input 
          type="range" min="1" max="30" value={config.framerate} 
          onChange={e => updateConfig({ framerate: parseInt(e.target.value) })}
          className="w-full"
        />
        <div className="text-center text-sm text-white font-medium mt-1">{config.framerate} FPS</div>
      </div>
    </div>
  );
}

// 6. Cluster Configurator
function ClusterConfigurator({ config, updateConfig }: any) {
  return (
    <div className="space-y-4">
      <div className="flex bg-gray-800 rounded p-1">
        <button 
          className={`flex-1 py-1 text-sm font-medium rounded ${config.clusterMode === 'existing' ? 'bg-gray-700 text-white shadow' : 'text-gray-400'}`}
          onClick={() => updateConfig({ clusterMode: 'existing' })}
        >
          Use Existing
        </button>
        <button 
          className={`flex-1 py-1 text-sm font-medium rounded ${config.clusterMode === 'create' ? 'bg-blue-600 text-white shadow' : 'text-gray-400'}`}
          onClick={() => updateConfig({ clusterMode: 'create' })}
        >
          Create New
        </button>
      </div>

      {config.clusterMode === 'existing' ? (
        <div>
          <label className="block text-xs font-medium text-gray-400 mb-1">Select Cluster</label>
          <select 
            value={config.clusterName}
            onChange={e => updateConfig({ clusterName: e.target.value })}
            className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm"
          >
            <option value="">-- Select Kubernetes Cluster --</option>
            <option value="prod-k8s-us-east">prod-k8s-us-east (Active)</option>
            <option value="dev-k8s-local">dev-k8s-local (Active)</option>
            <option value="edge-node-01">edge-node-01 (Active)</option>
          </select>
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1">Cluster Name</label>
            <input 
              type="text" placeholder="e.g. visionnxt-edge-new"
              value={config.clusterName || ''}
              onChange={e => updateConfig({ clusterName: e.target.value })}
              className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1">Provider / Server</label>
            <select 
              value={config.newClusterConfig?.provider || ''}
              onChange={e => updateConfig({ newClusterConfig: { ...config.newClusterConfig, provider: e.target.value } })}
              className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm"
            >
              <option value="">-- Select Provider --</option>
              <option value="aws">AWS (EKS)</option>
              <option value="azure">Azure (AKS)</option>
              <option value="gcp">Google Cloud (GKE)</option>
              <option value="on-prem">On-Premises Server</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1">Number of Nodes</label>
            <input 
              type="number" min="1" value={config.newClusterConfig?.nodes || 3}
              onChange={e => updateConfig({ newClusterConfig: { ...config.newClusterConfig, nodes: parseInt(e.target.value) } })}
              className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1">Instance Type</label>
            <select 
              value={config.newClusterConfig?.instanceType || 't3.large'}
              onChange={e => updateConfig({ newClusterConfig: { ...config.newClusterConfig, instanceType: e.target.value } })}
              className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm"
            >
              <option value="t3.large">Standard (t3.large)</option>
              <option value="t3.xlarge">High Performance (t3.xlarge)</option>
              <option value="g4dn.xlarge">GPU Enabled (g4dn.xlarge)</option>
            </select>
          </div>
          <button className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded text-sm font-medium mt-2">
            Provision Cluster
          </button>
        </div>
      )}
    </div>
  );
}

// --- New Analytics & Integration Configurators ---

function KPIBuilderConfigurator({ config, updateConfig }: any) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const handleGenerate = () => {
    if (!config.instruction?.trim()) return;
    setIsGenerating(true);
    setSaveSuccess(false);
    
    // Simulate generation
    setTimeout(() => {
      const mockQuery = `SELECT \n  zone_id, \n  COUNT(*) as total_violations, \n  DATE_TRUNC('hour', created_at) as time_bucket \nFROM visionnxt.alerts \nWHERE created_at >= NOW() - INTERVAL '24 HOURS' \nGROUP BY zone_id, time_bucket \nORDER BY time_bucket DESC;`;
      
      updateConfig({ 
        generatedQuery: mockQuery,
        metricName: config.instruction.split(' ').slice(0, 3).join('_').toLowerCase() + '_metric'
      });
      setIsGenerating(false);
    }, 1500);
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-gray-400 mb-1">KPI Instruction / Prompt</label>
        <textarea 
          value={config.instruction || ''} 
          onChange={e => updateConfig({ instruction: e.target.value })}
          placeholder="e.g. Calculate average safety violations per zone over the last 24 hours"
          className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm h-24 focus:border-indigo-500 focus:outline-none resize-none"
        />
        <button 
          onClick={handleGenerate}
          disabled={!config.instruction || isGenerating}
          className="mt-2 w-full py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded text-sm font-medium flex items-center justify-center gap-2 transition-colors"
        >
          {isGenerating ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Wand2 className="w-4 h-4" />}
          {isGenerating ? 'Generating Logic...' : 'Generate KPI Logic'}
        </button>
      </div>

      {config.generatedQuery && (
        <div className="pt-4 border-t border-gray-800 space-y-4 animate-in fade-in slide-in-from-top-2">
          <div className="bg-gray-800 border border-indigo-500/30 rounded-lg p-3 relative group">
            <div className="text-xs text-indigo-400 font-medium mb-2 flex items-center gap-2">
              <CheckCircle className="w-4 h-4" /> Generated Logic
            </div>
            <pre className="text-xs text-gray-300 font-mono overflow-x-auto whitespace-pre-wrap">
              {config.generatedQuery}
            </pre>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1">Dashboard Widget Type</label>
            <select 
              value={config.dashboardWidgetType || 'line_chart'}
              onChange={e => updateConfig({ dashboardWidgetType: e.target.value })}
              className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="line_chart">Line Chart (Time Series)</option>
              <option value="bar_chart">Bar Chart</option>
              <option value="number_card">Big Number / Card</option>
              <option value="gauge">Gauge Meter</option>
              <option value="data_table">Data Table</option>
            </select>
          </div>
          
          <div className="p-3 bg-indigo-900/20 border border-indigo-500/20 rounded-lg">
            <p className="text-xs text-indigo-200">
              This KPI will be available as <strong>{config.metricName || 'metric'}</strong> in your central Dashboard Builder automatically when deployed.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function APIPublisherConfigurator({ config, updateConfig }: any) {
  const handlePublishToggle = () => {
    updateConfig({ isPublished: !config.isPublished });
  };

  return (
    <div className="space-y-5">
      <div>
        <label className="block text-xs font-medium text-gray-400 mb-1">Endpoint Route</label>
        <div className="flex items-stretch bg-gray-800 border border-gray-700 rounded overflow-hidden">
          <span className="px-3 py-2 bg-gray-900 text-gray-500 text-sm border-r border-gray-700 shrink-0">
            POST
          </span>
          <input 
            type="text" 
            value={config.endpointRoute || ''} 
            onChange={e => updateConfig({ endpointRoute: e.target.value })}
            className="w-full bg-transparent p-2 text-white text-sm focus:outline-none"
            placeholder="/api/v1/alerts"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-400 mb-1">Authentication Required</label>
        <select 
          value={config.authType || 'api_key'}
          onChange={e => updateConfig({ authType: e.target.value })}
          className="w-full bg-gray-800 border border-gray-700 rounded p-2 text-white text-sm focus:border-teal-500 focus:outline-none"
        >
          <option value="none">No Auth (Public)</option>
          <option value="api_key">API Key Header (X-API-Key)</option>
          <option value="bearer">Bearer Token (OAuth2)</option>
          <option value="basic">Basic Auth</option>
        </select>
      </div>

      <div className="pt-4 border-t border-gray-800">
        <button 
          onClick={handlePublishToggle}
          className={`w-full py-2.5 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-all ${
            config.isPublished 
              ? 'bg-red-500/10 text-red-500 hover:bg-red-500/20 border border-red-500/30' 
              : 'bg-teal-600 text-white hover:bg-teal-700'
          }`}
        >
          {config.isPublished ? 'Unpublish Endpoint' : 'Publish to Gateway'}
        </button>
      </div>

      {config.isPublished && (
        <div className="p-4 bg-teal-900/10 border border-teal-500/20 rounded-xl space-y-3 animate-in fade-in">
          <div className="flex items-center gap-2 text-teal-400 text-sm font-medium">
            <Globe className="w-4 h-4" /> Endpoint Active
          </div>
          
          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold">Base URL</label>
            <div className="flex items-center gap-2">
              <code className="flex-1 bg-black p-2 rounded text-xs text-gray-300 border border-gray-800 overflow-hidden text-ellipsis">
                https://api.visionnxt.com{config.endpointRoute}
              </code>
              <button 
                onClick={() => navigator.clipboard.writeText(`https://api.visionnxt.com${config.endpointRoute}`)}
                className="p-2 bg-gray-800 hover:bg-gray-700 text-gray-400 rounded transition-colors"
                title="Copy to clipboard"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
          </div>
          
          {config.authType === 'api_key' && (
            <div className="space-y-1 mt-3">
              <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold">Required Headers</label>
              <pre className="bg-black p-2 rounded text-xs text-green-400 border border-gray-800">
                X-API-Key: vnxt_sk_...
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function LLMRouterConfigurator({ config, updateConfig }: any) {
  const providers = [
    { id: 'openai', name: 'OpenAI' },
    { id: 'anthropic', name: 'Anthropic' },
    { id: 'huggingface', name: 'Hugging Face' },
    { id: 'ollama', name: 'Local (Ollama)' }
  ];

  const modelOptions: any = {
    openai: ['gpt-4-turbo', 'gpt-4o', 'gpt-3.5-turbo'],
    anthropic: ['claude-3-opus-20240229', 'claude-3-sonnet-20240229', 'claude-3-haiku-20240307']
  };

  const updatePrimary = (key: string, val: any) => updateConfig({ primary: { ...config.primary, [key]: val } });
  const updateFallback = (key: string, val: any) => updateConfig({ fallback: { ...config.fallback, [key]: val } });

  return (
    <div className="space-y-6">
      {/* Strategy */}
      <div>
        <label className="block text-xs font-medium text-gray-400 mb-2">Routing Strategy</label>
        <div className="grid grid-cols-3 gap-2">
          <button 
            onClick={() => updateConfig({ strategy: 'fallback' })}
            className={`p-2 border rounded flex flex-col items-center gap-1 text-xs ${config.strategy === 'fallback' ? 'bg-fuchsia-600/20 border-fuchsia-500 text-fuchsia-300' : 'bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-600'}`}
          >
            <ShieldAlert className="w-4 h-4" /> High Availability
          </button>
          <button 
            onClick={() => updateConfig({ strategy: 'cost' })}
            className={`p-2 border rounded flex flex-col items-center gap-1 text-xs ${config.strategy === 'cost' ? 'bg-green-600/20 border-green-500 text-green-300' : 'bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-600'}`}
          >
            <DollarSign className="w-4 h-4" /> Cost Optimized
          </button>
          <button 
            onClick={() => updateConfig({ strategy: 'performance' })}
            className={`p-2 border rounded flex flex-col items-center gap-1 text-xs ${config.strategy === 'performance' ? 'bg-amber-600/20 border-amber-500 text-amber-300' : 'bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-600'}`}
          >
            <Zap className="w-4 h-4" /> Best Performance
          </button>
        </div>
        <p className="text-[10px] text-gray-500 mt-2">
          {config.strategy === 'fallback' && "Requests always hit Primary. If Primary is down/rate-limited, it routes to Fallback."}
          {config.strategy === 'cost' && "Dynamically routes to the cheapest model capable of the task."}
          {config.strategy === 'performance' && "Routes to the most capable model regardless of cost."}
        </p>
      </div>

      <div className="w-full h-px bg-gray-800" />

      {/* Primary Model */}
      <div className="space-y-3">
        <h4 className="text-sm font-bold text-white flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-fuchsia-500"></div>
          Primary Target
        </h4>
        
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] uppercase text-gray-500 mb-1">Provider</label>
            <select 
              value={config.primary?.provider} 
              onChange={e => updatePrimary('provider', e.target.value)}
              className="w-full bg-gray-950 border border-gray-700 rounded p-2 text-white text-xs"
            >
              {providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] uppercase text-gray-500 mb-1">Model Name / ID</label>
            {config.primary?.provider === 'huggingface' || config.primary?.provider === 'ollama' ? (
              <input 
                type="text"
                value={config.primary?.model}
                onChange={e => updatePrimary('model', e.target.value)}
                placeholder={config.primary?.provider === 'huggingface' ? "e.g. meta-llama/Llama-3-70b" : "e.g. llama3"}
                className="w-full bg-gray-950 border border-gray-700 rounded p-2 text-white text-xs focus:border-fuchsia-500 focus:outline-none"
              />
            ) : (
              <select 
                value={config.primary?.model} 
                onChange={e => updatePrimary('model', e.target.value)}
                className="w-full bg-gray-950 border border-gray-700 rounded p-2 text-white text-xs"
              >
                {modelOptions[config.primary?.provider]?.map((m: string) => <option key={m} value={m}>{m}</option>)}
              </select>
            )}
          </div>
        </div>

        <div>
          <label className="block text-[10px] uppercase text-gray-500 mb-1">API Key / Token</label>
          <input 
            type="password"
            value={config.primary?.apiKey}
            onChange={e => updatePrimary('apiKey', e.target.value)}
            placeholder={config.primary?.provider === 'huggingface' ? "hf_..." : "sk-..."}
            className="w-full bg-gray-950 border border-gray-700 rounded p-2 text-white text-xs focus:border-fuchsia-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Fallback Model */}
      <div className="space-y-3 pt-3 border-t border-gray-800">
        <h4 className="text-sm font-bold text-white flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-gray-600"></div>
          Fallback Target (Auto-Failover)
        </h4>
        
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] uppercase text-gray-500 mb-1">Provider</label>
            <select 
              value={config.fallback?.provider} 
              onChange={e => updateFallback('provider', e.target.value)}
              className="w-full bg-gray-950 border border-gray-700 rounded p-2 text-white text-xs"
            >
              {providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] uppercase text-gray-500 mb-1">Model Name / ID</label>
            {config.fallback?.provider === 'huggingface' || config.fallback?.provider === 'ollama' ? (
              <input 
                type="text"
                value={config.fallback?.model}
                onChange={e => updateFallback('model', e.target.value)}
                placeholder={config.fallback?.provider === 'huggingface' ? "e.g. mistralai/Mixtral-8x7B" : "e.g. mistral"}
                className="w-full bg-gray-950 border border-gray-700 rounded p-2 text-white text-xs focus:border-gray-500 focus:outline-none"
              />
            ) : (
              <select 
                value={config.fallback?.model} 
                onChange={e => updateFallback('model', e.target.value)}
                className="w-full bg-gray-950 border border-gray-700 rounded p-2 text-white text-xs"
              >
                {modelOptions[config.fallback?.provider]?.map((m: string) => <option key={m} value={m}>{m}</option>)}
              </select>
            )}
          </div>
        </div>

        <div>
          <label className="block text-[10px] uppercase text-gray-500 mb-1">API Key / Token</label>
          <input 
            type="password"
            value={config.fallback?.apiKey}
            onChange={e => updateFallback('apiKey', e.target.value)}
            placeholder={config.fallback?.provider === 'huggingface' ? "hf_..." : "sk-..."}
            className="w-full bg-gray-950 border border-gray-700 rounded p-2 text-white text-xs focus:border-gray-500 focus:outline-none"
          />
        </div>
      </div>
      
    </div>
  );
}

// Deployment Simulation Modal
function DeploymentModal({ onClose, nodes }: any) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (step < 5) {
      const timer = setTimeout(() => setStep(s => s + 1), 1500);
      return () => clearTimeout(timer);
    }
  }, [step]);

  const steps = [
    "Validating pipeline configuration...",
    "Provisioning resources on Kubernetes...",
    "Compiling generated Python/C++ models...",
    "Connecting to database and external storage...",
    "Initializing video streams and ROIs...",
    "Deployment Successful!"
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center backdrop-blur-sm">
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-8 w-full max-w-md text-center shadow-2xl">
        {step < 5 ? (
          <>
            <div className="w-16 h-16 border-4 border-blue-500/30 border-t-blue-500 rounded-full animate-spin mx-auto mb-6" />
            <h3 className="text-xl font-bold text-white mb-2">Deploying Pipeline</h3>
            <p className="text-blue-400 font-medium h-6">{steps[step]}</p>
          </>
        ) : (
          <>
            <div className="w-16 h-16 bg-green-500 rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle className="w-8 h-8 text-white" />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">Pipeline Active!</h3>
            <p className="text-gray-400 mb-6">Your customized AI usecase is now running.</p>
            <button 
              onClick={onClose}
              className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium"
            >
              Return to Studio
            </button>
          </>
        )}
        
        <div className="mt-8 space-y-2 text-left">
          {steps.map((s, i) => (
            <div key={i} className={`flex items-center gap-2 text-sm ${i < step ? 'text-green-400' : i === step ? 'text-white font-medium' : 'text-gray-600'}`}>
              <CheckCircle className={`w-4 h-4 ${i <= step ? 'opacity-100' : 'opacity-0'}`} />
              {s}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
