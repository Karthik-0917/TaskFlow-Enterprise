import { Component } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { WorkspaceLayout } from './layouts/WorkspaceLayout';
import { LoginPage } from './pages/LoginPage';
import { LandingPage } from './pages/LandingPage';
import { RegisterCompanyPage } from './pages/RegisterCompanyPage';
import { ForcePasswordChangePage } from './pages/ForcePasswordChangePage';
import { DashboardPage } from './pages/DashboardPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ProjectDetailsPage } from './pages/ProjectDetailsPage';
import { TasksPage } from './pages/TasksPage';
import { SubmissionsPage } from './pages/SubmissionsPage';
import { TeamReportsPage } from './pages/TeamReportsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { OrganizationPage } from './pages/OrganizationPage';
import { PlatformRegistrationsPage } from './pages/PlatformRegistrationsPage';
import { PlatformCompaniesPage } from './pages/PlatformCompaniesPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { SettingsPage } from './pages/SettingsPage';

function ProtectedShell({ requirePlatform = false, requireWorkspace = false, allowedRoles = null }) {
  const { session, loading, isAuthenticated } = useAuth();

  if (loading) {
    return (
      <div className="workspace-backdrop" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div className="glass-card" style={{ padding: '24px 36px' }}>
          Restoring workspace session...
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (session.user?.mustChangePassword) {
    return <Navigate to="/force-password-change" replace />;
  }

  if (requirePlatform && !session.isPlatformMode) {
    return <Navigate to="/dashboard" replace />;
  }

  if (requireWorkspace && session.isPlatformMode) {
    return <Navigate to="/platform/registrations" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(session.membership?.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <WorkspaceLayout />;
}

function DefaultRedirect() {
  const { session, loading, isAuthenticated } = useAuth();
  if (loading) return null;
  if (!isAuthenticated) return <LandingPage />;
  if (session.user?.mustChangePassword) return <Navigate to="/force-password-change" replace />;
  return <Navigate to={session.isPlatformMode ? '/platform/registrations' : '/dashboard'} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<DefaultRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register-company" element={<RegisterCompanyPage />} />
      <Route path="/force-password-change" element={<ForcePasswordChangePage />} />

      {/* Workspace Routes */}
      <Route element={<ProtectedShell requireWorkspace />}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/projects/:id" element={<ProjectDetailsPage />} />
        <Route path="/tasks" element={<TasksPage />} />
        <Route path="/submissions" element={<SubmissionsPage />} />
        <Route path="/reports" element={<TeamReportsPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/teams" element={<OrganizationPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>

      {/* Company Admin & Manager Governance Routes */}
      <Route element={<ProtectedShell requireWorkspace allowedRoles={['company_admin']} />}>
        <Route path="/admin/users" element={<AdminUsersPage />} />
        <Route path="/admin/organization" element={<OrganizationPage />} />
      </Route>

      <Route element={<ProtectedShell requireWorkspace allowedRoles={['company_admin', 'manager']} />}>
        <Route path="/audit-logs" element={<AuditLogsPage />} />
      </Route>

      {/* Platform Super Admin Routes */}
      <Route element={<ProtectedShell requirePlatform />}>
        <Route path="/platform/registrations" element={<PlatformRegistrationsPage />} />
        <Route path="/platform/companies" element={<PlatformCompaniesPage />} />
        <Route path="/platform/audit-logs" element={<AuditLogsPage />} />
      </Route>

      <Route path="*" element={<DefaultRedirect />} />
    </Routes>
  );
}

export class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="workspace-backdrop"
          style={{ alignItems: 'center', justifyContent: 'center', padding: 24 }}
        >
          <div
            role="alert"
            className="glass-card"
            style={{ width: 'min(480px, 100%)', padding: 28, textAlign: 'center', borderRadius: 22 }}
          >
            <h1 style={{ margin: '0 0 8px', fontSize: 20 }}>Something went wrong</h1>
            <p style={{ margin: '0 0 18px', fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              An unexpected display error occurred in this workspace view. Your data has not been lost.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  this.setState({ hasError: false });
                  window.location.reload();
                }}
              >
                Reload Workspace
              </button>
              <a
                href="/login"
                className="btn"
                onClick={() => this.setState({ hasError: false })}
              >
                Return to Login
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <AppErrorBoundary>
            <BrowserRouter
              future={{
                v7_startTransition: true,
                v7_relativeSplatPath: true,
              }}
            >
              <AppRoutes />
            </BrowserRouter>
          </AppErrorBoundary>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
