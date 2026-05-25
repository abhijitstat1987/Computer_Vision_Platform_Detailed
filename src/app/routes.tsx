import { createBrowserRouter, Navigate } from 'react-router';
import { Layout } from './components/Layout';
import { Login } from './pages/Login';
import { LiveView } from './pages/LiveView';
import { ViolationDashboard } from './pages/ViolationDashboard';
import { ViolationDetail } from './pages/ViolationDetail';
import { CameraConfig } from './pages/CameraConfig';
import { Reports } from './pages/Reports';
import { ContractorPortal } from './pages/ContractorPortal';
import { UserManagement } from './pages/UserManagement';
import { ModelManagement } from './pages/ModelManagement';
import { SystemHealth } from './pages/SystemHealth';
import { KPIDashboard } from './pages/KPIDashboard';
import { AlertConfig } from './pages/AlertConfig';
import { UsecaseStudio } from './pages/UsecaseStudio';
import { SystemTopology } from './pages/SystemTopology';
import { ProjectManagement } from './pages/ProjectManagement';
import { UsecaseManagement } from './pages/UsecaseManagement';
import { KubernetesManager } from './pages/KubernetesManager';
import { DatasetManager } from './pages/DatasetManager';

export const router = createBrowserRouter([
  {
    path: '/login',
    Component: Login
  },
  {
    path: '/',
    Component: Layout,
    children: [
      { index: true, element: <Navigate to="/topology" replace /> },
      { path: 'topology', Component: SystemTopology },
      { path: 'live', Component: LiveView },
      { path: 'violations', Component: ViolationDashboard },
      { path: 'violations/:id', Component: ViolationDetail },
      { path: 'cameras', Component: CameraConfig },
      { path: 'reports', Component: Reports },
      { path: 'kpi', Component: KPIDashboard },
      { path: 'health', Component: SystemHealth },
      { path: 'models', Component: ModelManagement },
      { path: 'users', Component: UserManagement },
      { path: 'alert-config', Component: AlertConfig },
      { path: 'contractor', Component: ContractorPortal },
      { path: 'usecase-studio', Component: UsecaseStudio },
      { path: 'project-management', Component: ProjectManagement },
      { path: 'usecase-management', Component: UsecaseManagement },
      { path: 'kubernetes', Component: KubernetesManager },
      { path: 'datasets', Component: DatasetManager }
    ]
  }
]);
