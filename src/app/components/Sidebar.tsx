import { Link, useLocation } from 'react-router';
import {
  LayoutDashboard,
  Camera,
  AlertTriangle,
  FileText,
  Users,
  Settings,
  Activity,
  BarChart3,
  Cpu,
  Bell,
  Wand2,
  FolderTree,
  PlayCircle,
  Network,
  Layers,
  FlaskConical,
} from 'lucide-react';

const navigation = [
  { name: 'Command Center', href: '/topology', icon: Network },
  { name: 'Live View', href: '/live', icon: Camera },
  { name: 'Project Management', href: '/project-management', icon: FolderTree },
  { name: 'Usecase Studio', href: '/usecase-studio', icon: Wand2 },
  { name: 'Usecase Management', href: '/usecase-management', icon: PlayCircle },
  { name: 'Violations', href: '/violations', icon: AlertTriangle },
  { name: 'Cameras', href: '/cameras', icon: Camera },
  { name: 'Reports', href: '/reports', icon: FileText },
  { name: 'KPI Dashboard', href: '/kpi', icon: BarChart3 },
  { name: 'System Health', href: '/health', icon: Activity },
  { name: 'K8s Clusters', href: '/kubernetes', icon: Layers },
  { name: 'Dataset Manager', href: '/datasets', icon: FlaskConical },
  { name: 'AI Models', href: '/models', icon: Cpu },
  { name: 'Users', href: '/users', icon: Users },
  { name: 'Alert Config', href: '/alert-config', icon: Bell },
  { name: 'Contractor Portal', href: '/contractor', icon: Settings }
];

export function Sidebar() {
  const location = useLocation();

  return (
    <div className="flex flex-col w-64 bg-gray-900 border-r border-gray-800">
      <div className="flex items-center h-16 px-6 border-b border-gray-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center">
            <Camera className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="font-bold text-white">VisionNxt</div>
            <div className="text-xs text-gray-400">DSMS-Camera</div>
          </div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navigation.map((item) => {
          const isActive = location.pathname === item.href;
          return (
            <Link
              key={item.name}
              to={item.href}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${
                isActive
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-300 hover:bg-gray-800 hover:text-white'
              }`}
            >
              <item.icon className="w-5 h-5" />
              <span>{item.name}</span>
            </Link>
          );
        })}
      </nav>

      <div className="px-3 py-4 border-t border-gray-800">
        <div className="px-3 py-2 text-xs text-gray-400">
          <div className="font-semibold text-white mb-1">BPCL Bina Refinery</div>
          <div>Admin User</div>
        </div>
      </div>
    </div>
  );
}
