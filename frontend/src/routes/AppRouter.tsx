import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { LoadingState } from '@/components/common/LoadingState';
import { useAuth } from '@/context/AuthContext';

const Login = lazy(() => import('@/pages/Login'));
const Dashboard = lazy(() => import('@/pages/Dashboard'));
const Projects = lazy(() => import('@/pages/Projects'));
const ProjectDetails = lazy(() => import('@/pages/ProjectDetails'));
const Datasets = lazy(() => import('@/pages/Datasets'));
const SpatialAnalysis = lazy(() => import('@/pages/SpatialAnalysis'));
const Agents = lazy(() => import('@/pages/Agents'));
const Literature = lazy(() => import('@/pages/Literature'));
const Reports = lazy(() => import('@/pages/Reports'));
const Settings = lazy(() => import('@/pages/Settings'));
const Profile = lazy(() => import('@/pages/Profile'));
const NotFound = lazy(() => import('@/pages/NotFound'));

function RouteFallback() {
  return (
    <div className="bio-card p-6 animate-fade-in">
      <LoadingState rows={5} />
    </div>
  );
}

function ProtectedShell() {
  const { isAuthenticated, isPreviewMode, isInitializing } = useAuth();

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center p-6">
        <div className="bio-card w-full max-w-md p-6">
          <LoadingState rows={3} />
        </div>
      </div>
    );
  }

  if (!isAuthenticated && !isPreviewMode) {
    return <Navigate to="/login" replace />;
  }

  return <AppLayout />;
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<ProtectedShell />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/projects/:projectId" element={<ProjectDetails />} />
            <Route path="/datasets" element={<Datasets />} />
            <Route path="/analysis" element={<SpatialAnalysis />} />
            <Route path="/agents" element={<Agents />} />
            <Route path="/literature" element={<Literature />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
