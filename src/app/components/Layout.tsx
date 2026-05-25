import { useState, useEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { Sidebar } from './Sidebar';
import { auth } from '../lib/api';
import {
  Search, Bell, MapPin, ChevronRight,
  Camera, Cpu, Activity, ShieldAlert, X, TerminalSquare,
  Wrench, LogOut, User, ChevronDown
} from 'lucide-react';

export function Layout() {
  const location  = useLocation();
  const navigate  = useNavigate();
  const user      = auth.getUser();
  const initials  = user?.name?.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2) || 'U';

  const [isCommandOpen, setIsCommandOpen]       = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu]   = useState(false);
  const [searchQuery, setSearchQuery]           = useState('');
  const profileRef = useRef<HTMLDivElement>(null);

  // Validate token on mount — redirect to login if expired/invalid
  useEffect(() => {
    if (!auth.isLoggedIn()) {
      navigate('/login', { replace: true });
      return;
    }
    auth.me().catch(() => {
      auth.logout();
      navigate('/login', { replace: true });
    });
  }, [navigate]);

  // Close profile menu when clicking outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setShowProfileMenu(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleLogout = () => {
    auth.logout();
    navigate('/login', { replace: true });
  };

  // Handle Cmd+K / Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsCommandOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setIsCommandOpen(false);
        setShowNotifications(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const routeNames: Record<string, string> = {
    '/topology': 'Command Center',
    '/live': 'Live View',
    '/violations': 'Violation Dashboard',
    '/cameras': 'Camera Config',
    '/reports': 'Reports',
    '/kpi': 'KPI & API Gateway',
    '/health': 'System Health',
    '/models': 'AI Models & Auto-MLOps',
    '/users': 'User Management',
    '/alert-config': 'Alert Config',
    '/contractor': 'Contractor Portal',
    '/usecase-studio': 'Usecase Builder Studio',
    '/project-management': 'Project Management',
    '/usecase-management': 'Usecase Management'
  };

  const currentPageName = routeNames[location.pathname] || 'Dashboard';

  const navigateAndClose = (path: string) => {
    navigate(path);
    setIsCommandOpen(false);
    setSearchQuery('');
  };

  return (
    <div className="flex h-screen bg-gray-950 text-gray-100 overflow-hidden font-sans">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0 bg-gray-950">
        
        {/* GLOBAL TOP HEADER */}
        <header className="h-16 bg-gray-900 border-b border-gray-800 flex items-center justify-between px-6 shrink-0 z-20 shadow-sm">
          {/* Contextual Breadcrumbs */}
          <div className="flex items-center text-sm">
            <div className="flex items-center gap-1.5 text-gray-400 bg-gray-800/50 px-2 py-1 rounded">
              <MapPin className="w-3.5 h-3.5 text-blue-400" /> 
              <span className="font-medium tracking-wide">BPCL</span>
            </div>
            <ChevronRight className="w-4 h-4 text-gray-600 mx-1" />
            <span className="text-gray-400">Bina Refinery</span>
            <ChevronRight className="w-4 h-4 text-gray-600 mx-1" />
            <span className="text-white font-bold">{currentPageName}</span>
          </div>

          {/* Right Global Actions */}
          <div className="flex items-center gap-5">
            {/* Global Search Button */}
            <button
              onClick={() => setIsCommandOpen(true)}
              className="flex items-center gap-3 bg-gray-950 border border-gray-800 hover:border-gray-700 text-gray-400 px-3 py-1.5 rounded-lg text-sm transition-colors shadow-inner"
            >
              <Search className="w-4 h-4" />
              <span>Search everywhere...</span>
              <kbd className="hidden sm:inline-flex items-center gap-0.5 bg-gray-800 px-1.5 py-0.5 rounded text-[10px] font-mono text-gray-400 font-bold border border-gray-700">
                <span className="text-xs">⌘</span>K
              </kbd>
            </button>

            {/* Notification Drawer Trigger */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="relative p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              >
                <Bell className="w-5 h-5" />
                {/* Active Alert Dot */}
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-gray-900 animate-pulse"></span>
              </button>

              {/* Dropdown Menu */}
              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 bg-gray-900 border border-gray-800 rounded-xl shadow-2xl overflow-hidden z-50 animate-in fade-in slide-in-from-top-2">
                  <div className="p-4 border-b border-gray-800 flex items-center justify-between bg-gray-950/50">
                    <h3 className="font-bold text-white">Action Center</h3>
                    <span className="bg-red-500/20 text-red-400 text-xs px-2 py-0.5 rounded font-bold">2 Critical</span>
                  </div>
                  <div className="max-h-96 overflow-y-auto divide-y divide-gray-800">
                    <button onClick={() => { navigate('/models'); setShowNotifications(false); }} className="w-full text-left p-4 hover:bg-gray-800/50 transition-colors">
                      <div className="flex items-start gap-3">
                        <div className="bg-red-500/20 p-2 rounded shrink-0">
                          <ShieldAlert className="w-4 h-4 text-red-500" />
                        </div>
                        <div>
                          <div className="text-sm font-bold text-white mb-0.5">SLA Risk Detected</div>
                          <div className="text-xs text-gray-400 line-clamp-2">PPE v3.3 accuracy dropped to 81% on CAM-045. Auto-MLOps pipeline triggered.</div>
                          <div className="text-[10px] text-gray-500 mt-2">Just now</div>
                        </div>
                      </div>
                    </button>
                    <button onClick={() => { navigate('/models'); setShowNotifications(false); }} className="w-full text-left p-4 hover:bg-gray-800/50 transition-colors">
                      <div className="flex items-start gap-3">
                        <div className="bg-orange-500/20 p-2 rounded shrink-0">
                          <Wrench className="w-4 h-4 text-orange-500" />
                        </div>
                        <div>
                          <div className="text-sm font-bold text-white mb-0.5">Maintenance Diagnostic</div>
                          <div className="text-xs text-gray-400 line-clamp-2">LLM diagnosed camera dirt/oil buildup on CAM-012. Dispatch required.</div>
                          <div className="text-[10px] text-gray-500 mt-2">12m ago</div>
                        </div>
                      </div>
                    </button>
                    <button onClick={() => { navigate('/health'); setShowNotifications(false); }} className="w-full text-left p-4 hover:bg-gray-800/50 transition-colors">
                      <div className="flex items-start gap-3">
                        <div className="bg-blue-500/20 p-2 rounded shrink-0">
                          <Activity className="w-4 h-4 text-blue-500" />
                        </div>
                        <div>
                          <div className="text-sm font-bold text-white mb-0.5">Edge Node Sync Complete</div>
                          <div className="text-xs text-gray-400">All 16 local edge processors have synced logs with the master cloud.</div>
                          <div className="text-[10px] text-gray-500 mt-2">1h ago</div>
                        </div>
                      </div>
                    </button>
                  </div>
                  <div className="p-3 bg-gray-950/50 border-t border-gray-800 text-center">
                    <button className="text-sm text-blue-400 hover:text-blue-300 font-medium">Mark all as read</button>
                  </div>
                </div>
              )}
            </div>

            {/* Profile */}
            <div ref={profileRef} className="relative pl-5 border-l border-gray-800">
              <button
                onClick={() => setShowProfileMenu(v => !v)}
                className="flex items-center gap-3 cursor-pointer group"
              >
                <div className="text-right hidden sm:block">
                  <div className="text-sm font-bold text-white group-hover:text-blue-400 transition-colors">
                    {user?.name || 'Admin'}
                  </div>
                  <div className="text-[10px] font-bold uppercase text-gray-500">
                    {user?.role || 'Operator'}
                  </div>
                </div>
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-600 to-blue-800 flex items-center justify-center text-white font-bold text-sm shadow-inner border border-blue-500/50">
                  {initials}
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
              </button>

              {showProfileMenu && (
                <div className="absolute right-0 top-full mt-2 w-52 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-gray-800">
                    <div className="flex items-center gap-2 mb-0.5">
                      <User className="w-3.5 h-3.5 text-gray-500" />
                      <span className="text-sm font-semibold text-white">{user?.name || 'Admin'}</span>
                    </div>
                    <div className="text-xs text-gray-500 truncate">{user?.email || ''}</div>
                    <div className="text-xs text-blue-400 mt-0.5 font-medium">{user?.role}</div>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-4 py-3 text-sm text-red-400 hover:bg-red-900/20 hover:text-red-300 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* MAIN CONTENT AREA */}
        <main className="flex-1 overflow-y-auto relative">
          <Outlet />
        </main>
      </div>

      {/* COMMAND PALETTE OVERLAY */}
      {isCommandOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh]">
          {/* Backdrop */}
          <div 
            className="absolute inset-0 bg-gray-950/80 backdrop-blur-sm transition-opacity"
            onClick={() => setIsCommandOpen(false)}
          ></div>
          
          {/* Palette Modal */}
          <div className="relative w-full max-w-2xl bg-gray-900 border border-gray-700 rounded-xl shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
            
            {/* Search Input */}
            <div className="flex items-center px-4 py-4 border-b border-gray-800 bg-gray-950">
              <Search className="w-5 h-5 text-gray-400 shrink-0" />
              <input 
                type="text" 
                autoFocus
                placeholder="Search cameras, models, zones, or commands..." 
                className="flex-1 bg-transparent border-none text-white px-4 focus:outline-none focus:ring-0 placeholder:text-gray-500 text-lg"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <button 
                onClick={() => setIsCommandOpen(false)}
                className="bg-gray-800 hover:bg-gray-700 text-gray-400 p-1.5 rounded-md transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Simulated Search Results */}
            <div className="overflow-y-auto max-h-[60vh] p-2 space-y-4">
              {/* Category 1 */}
              <div>
                <div className="px-3 py-2 text-xs font-bold text-gray-500 uppercase tracking-wider">Quick Actions</div>
                <div className="space-y-1">
                  <button onClick={() => navigateAndClose('/usecase-studio')} className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-blue-600/10 hover:text-blue-400 text-gray-300 group transition-colors">
                    <div className="flex items-center gap-3">
                      <TerminalSquare className="w-4 h-4 text-gray-500 group-hover:text-blue-400" />
                      <span className="font-medium">Open Usecase Builder Studio</span>
                    </div>
                    <span className="text-[10px] text-gray-500 font-mono hidden group-hover:block">/usecase-studio</span>
                  </button>
                  <button onClick={() => navigateAndClose('/kpi')} className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-blue-600/10 hover:text-blue-400 text-gray-300 group transition-colors">
                    <div className="flex items-center gap-3">
                      <Activity className="w-4 h-4 text-gray-500 group-hover:text-blue-400" />
                      <span className="font-medium">Generate Custom KPI API</span>
                    </div>
                    <span className="text-[10px] text-gray-500 font-mono hidden group-hover:block">/kpi</span>
                  </button>
                </div>
              </div>

              {/* Category 2 */}
              <div>
                <div className="px-3 py-2 text-xs font-bold text-gray-500 uppercase tracking-wider">Cameras & Hardware</div>
                <div className="space-y-1">
                  <button onClick={() => navigateAndClose('/cameras')} className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-gray-800 text-gray-300 group transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="bg-gray-800 p-1.5 rounded group-hover:bg-gray-700"><Camera className="w-4 h-4 text-gray-400" /></div>
                      <div className="text-left">
                        <div className="font-medium text-white">CAM-045</div>
                        <div className="text-xs text-gray-500">Site: Bina • Zone: Tank Farm 2</div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 bg-red-900/30 text-red-400 text-[10px] rounded font-bold border border-red-900/50">SLA RISK</span>
                  </button>
                  <button onClick={() => navigateAndClose('/cameras')} className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-gray-800 text-gray-300 group transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="bg-gray-800 p-1.5 rounded group-hover:bg-gray-700"><Camera className="w-4 h-4 text-gray-400" /></div>
                      <div className="text-left">
                        <div className="font-medium text-white">CAM-012</div>
                        <div className="text-xs text-gray-500">Site: Bina • Zone: STF-01</div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 bg-orange-900/30 text-orange-400 text-[10px] rounded font-bold border border-orange-900/50">MAINT. REQ</span>
                  </button>
                </div>
              </div>

              {/* Category 3 */}
              <div>
                <div className="px-3 py-2 text-xs font-bold text-gray-500 uppercase tracking-wider">AI Models</div>
                <div className="space-y-1">
                  <button onClick={() => navigateAndClose('/models')} className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-gray-800 text-gray-300 group transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="bg-blue-900/20 p-1.5 rounded group-hover:bg-blue-900/40"><Cpu className="w-4 h-4 text-blue-400" /></div>
                      <div className="text-left">
                        <div className="font-medium text-white">PPE Detection Model v3.4</div>
                        <div className="text-xs text-gray-500">Pending Human Validation</div>
                      </div>
                    </div>
                    <span className="text-[10px] text-gray-500 font-mono hidden group-hover:block">Enter to view</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-4 py-3 bg-gray-950 border-t border-gray-800 flex items-center justify-between text-xs text-gray-500">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1"><kbd className="bg-gray-800 px-1.5 py-0.5 rounded border border-gray-700">↑</kbd><kbd className="bg-gray-800 px-1.5 py-0.5 rounded border border-gray-700">↓</kbd> to navigate</span>
                <span className="flex items-center gap-1"><kbd className="bg-gray-800 px-1.5 py-0.5 rounded border border-gray-700">Enter</kbd> to select</span>
                <span className="flex items-center gap-1"><kbd className="bg-gray-800 px-1.5 py-0.5 rounded border border-gray-700">Esc</kbd> to dismiss</span>
              </div>
              <div className="font-bold tracking-wider text-gray-600">VisionNxt Command</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}