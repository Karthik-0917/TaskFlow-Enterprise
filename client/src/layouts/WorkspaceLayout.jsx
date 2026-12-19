import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderKanban,
  CheckSquare,
  FileCheck2,
  ClipboardList,
  BarChart3,
  Users,
  Network,
  ShieldCheck,
  Building2,
  FileSpreadsheet,
  Settings,
  LogOut,
  Search,
  Bell,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { api, extractErrorMessage } from '../services/api';
import { AvatarInitials } from '../components/StatusChip';
import { BrandLogo } from '../components/BrandLogo';
import { NotificationPopover } from '../components/NotificationPopover';
import { registerOverlay } from '../utils/overlayStack';

const PAGE_TITLES = {
  '/dashboard': 'Workspace Dashboard',
  '/projects': 'Projects Workspace',
  '/tasks': 'Task Management',
  '/submissions': 'Work Submissions & Reviews',
  '/reports': 'Team Reports & Approvals',
  '/analytics': 'Operational Analytics',
  '/admin/users': 'Company Users & Employee IDs',
  '/admin/organization': 'Departments & Flexible Teams',
  '/teams': 'My Teams & Memberships',
  '/audit-logs': 'Company Audit History',
  '/platform/registrations': 'Company Registration Queue',
  '/platform/companies': 'Platform Companies',
  '/platform/audit-logs': 'Platform Audit History',
  '/settings': 'Settings & Preferences',
};

export function WorkspaceLayout() {
  const { session, logout, switchCompany } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [totalNotifications, setTotalNotifications] = useState(0);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState('');
  const [markingAll, setMarkingAll] = useState(false);
  const notifBtnRef = useRef(null);
  const touchStartRef = useRef(null);

  const isPlatform = Boolean(session?.isPlatformMode);
  const role = session?.membership?.role;
  const user = session?.user;
  const company = session?.company;
  const caps = session?.capabilities || {};

  const currentTitle =
    Object.entries(PAGE_TITLES).find(([path]) => location.pathname.startsWith(path))?.[1] ||
    'TaskFlow Enterprise';

  const loadNotifications = useCallback(
    async ({ showLoading = false } = {}) => {
      if (isPlatform) return;
      if (showLoading) setNotifLoading(true);
      setNotifError('');
      try {
        const res = await api.get('/notifications?limit=12');
        const list = res.data.data.notifications || [];
        setNotifications(list);
        setUnreadCount(res.data.data.unreadCount || 0);
        setTotalNotifications(res.data.meta?.total ?? list.length);
      } catch (err) {
        if (showLoading) {
          setNotifError(extractErrorMessage(err, 'Unable to load notifications.'));
        }
      } finally {
        if (showLoading) setNotifLoading(false);
      }
    },
    [isPlatform]
  );

  useEffect(() => {
    loadNotifications();
  }, [location.pathname, loadNotifications]);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth > 900) {
        setMobileOpen(false);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    return registerOverlay({
      id: 'mobile-sidebar-nav',
      modal: false,
      onEscape: () => setMobileOpen(false),
    });
  }, [mobileOpen]);

  const handleToggleTheme = async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    toggleTheme();
    try {
      await api.patch('/auth/preferences', { themePreference: next });
    } catch {
      // Preference still persisted locally
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!searchQuery.trim() || isPlatform) return;
    navigate(`/tasks?search=${encodeURIComponent(searchQuery.trim())}`);
    setMobileOpen(false);
  };

  const handleMarkRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((item) => (item._id === id && !item.readAt ? { ...item, readAt: new Date().toISOString() } : item))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await api.patch('/notifications/read-all');
      const nowIso = new Date().toISOString();
      setNotifications((prev) => prev.map((item) => ({ ...item, readAt: item.readAt || nowIso })));
      setUnreadCount(0);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleSelectNotification = async (notification) => {
    if (!notification.readAt) {
      await handleMarkRead(notification._id);
    }
    setNotifOpen(false);
    const rType = notification.resourceType;
    const rId = notification.resourceId;
    if (rType === 'Task') {
      navigate(rId ? `/tasks?taskId=${encodeURIComponent(rId)}` : '/tasks');
    } else if (rType === 'Submission') {
      navigate('/submissions');
    } else if (rType === 'TeamReport') {
      navigate('/reports');
    } else if (rType === 'Project') {
      navigate(rId ? `/projects/${encodeURIComponent(rId)}` : '/projects');
    } else {
      navigate('/dashboard');
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleSwitchWorkspace = async (slug) => {
    try {
      await switchCompany(slug);
      showToast(`Switched workspace to ${slug}`, 'success');
      navigate('/dashboard');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const navItems = isPlatform
    ? [
        { to: '/platform/registrations', label: 'Registrations', icon: FileSpreadsheet },
        { to: '/platform/companies', label: 'Companies', icon: Building2 },
        { to: '/platform/audit-logs', label: 'Platform Audit', icon: ShieldCheck },
      ]
    : [
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/projects', label: 'Projects', icon: FolderKanban },
        { to: '/tasks', label: 'Tasks', icon: CheckSquare },
        { to: '/submissions', label: 'Submissions', icon: FileCheck2 },
        { to: '/reports', label: 'Team Reports', icon: ClipboardList },
        { to: '/analytics', label: 'Analytics', icon: BarChart3 },
        ...(role === 'company_admin'
          ? [
              { to: '/admin/users', label: 'Users & IDs', icon: Users },
              { to: '/admin/organization', label: 'Teams & Depts', icon: Network },
            ]
          : [{ to: '/teams', label: 'My Teams', icon: Network }]),
        ...(['company_admin', 'manager'].includes(role)
          ? [{ to: '/audit-logs', label: 'Audit History', icon: ShieldCheck }]
          : []),
        { to: '/settings', label: 'Settings', icon: Settings },
      ];

  return (
    <div className="workspace-backdrop">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <div className="backdrop-orb backdrop-orb--violet" />
      <div className="backdrop-orb backdrop-orb--cyan" />

      <div className="glass-shell">
        {mobileOpen && (
          <div className="mobile-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />
        )}
        {/* Sidebar */}
        <aside
          className={`glass-sidebar ${collapsed ? 'collapsed' : ''} ${
            mobileOpen ? 'mobile-open' : ''
          }`}
          aria-label="Primary Navigation"
          onTouchStart={(e) => {
            const touch = e.touches?.[0];
            if (touch) touchStartRef.current = { x: touch.clientX, y: touch.clientY };
          }}
          onTouchEnd={(e) => {
            const start = touchStartRef.current;
            const touch = e.changedTouches?.[0];
            touchStartRef.current = null;
            if (!start || !touch || !mobileOpen) return;
            const dx = touch.clientX - start.x;
            const dy = touch.clientY - start.y;
            if (dx < -55 && Math.abs(dy) < 42) {
              setMobileOpen(false);
            }
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: collapsed ? 'column' : 'row',
              alignItems: 'center',
              justifyContent: collapsed ? 'center' : 'space-between',
              gap: collapsed ? 10 : 8,
              padding: '4px 6px 16px',
            }}
          >
            <BrandLogo
              variant={collapsed ? 'compact' : 'full'}
              size="sm"
              title="TaskFlow"
              subtitle="Enterprise SaaS"
            />
            <button
              type="button"
              className="btn btn-icon btn-sm"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            </button>
          </div>

          {!collapsed && (
            <div
              className="glass-card"
              style={{
                padding: '10px 12px',
                marginBottom: 12,
                borderRadius: 14,
              }}
            >
              <div style={{ fontSize: 10.5, textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 700 }}>
                {isPlatform ? 'Authority Scope' : 'Active Workspace'}
              </div>
              {isPlatform ? (
                <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 3, color: 'var(--status-info-text)' }}>
                  Platform Super Admin
                </div>
              ) : session?.otherCompanies?.length > 1 ? (
                <select
                  aria-label="Switch active company workspace"
                  className="select"
                  style={{ marginTop: 6, padding: '6px 8px', fontSize: 12.5 }}
                  value={company?.slug || ''}
                  onChange={(e) => handleSwitchWorkspace(e.target.value)}
                >
                  {session.otherCompanies.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name} ({c.employeeId})
                    </option>
                  ))}
                </select>
              ) : (
                <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 3 }}>
                  {company?.name || 'Workspace'}
                </div>
              )}
            </div>
          )}

          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 3 }}>
            {!collapsed && <div className="nav-section-label">Pages</div>}
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                  title={collapsed ? item.label : undefined}
                >
                  <Icon size={18} style={{ flexShrink: 0 }} />
                  {!collapsed && <span>{item.label}</span>}
                </NavLink>
              );
            })}

            {!collapsed && !isPlatform && (
              <>
                <div className="nav-section-label" style={{ marginTop: 10 }}>
                  Quick Filters
                </div>
                <button
                  type="button"
                  className="nav-item"
                  onClick={() => {
                    navigate('/tasks?priority=urgent');
                    setMobileOpen(false);
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: '#f43f5e',
                    }}
                  />
                  <span>Urgent Tasks</span>
                </button>
                <button
                  type="button"
                  className="nav-item"
                  onClick={() => {
                    navigate('/tasks?status=under_review');
                    setMobileOpen(false);
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: '#8b5cf6',
                    }}
                  />
                  <span>Under Review</span>
                </button>
                <button
                  type="button"
                  className="nav-item"
                  onClick={() => {
                    navigate('/tasks?status=blocked');
                    setMobileOpen(false);
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: '#f59e0b',
                    }}
                  />
                  <span>Blocked Work</span>
                </button>
              </>
            )}
          </div>

          <div
            style={{
              borderTop: '1px solid var(--border-glass)',
              paddingTop: 14,
              marginTop: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: collapsed ? 'center' : 'space-between',
              gap: 10,
            }}
          >
            {!collapsed && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <AvatarInitials name={user?.name} />
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {user?.name}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {isPlatform
                      ? 'Super Admin'
                      : `${session?.membership?.employeeId} · ${role?.replace('_', ' ')}`}
                  </div>
                </div>
              </div>
            )}
            <button
              type="button"
              className="btn btn-icon btn-sm"
              onClick={handleLogout}
              title="Sign Out"
              aria-label="Sign out"
            >
              <LogOut size={16} />
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="glass-main">
          <header className="glass-topbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                type="button"
                className="btn btn-icon btn-sm mobile-menu-btn"
                onClick={() => setMobileOpen((o) => !o)}
                aria-label="Toggle navigation menu"
              >
                {mobileOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
              <div>
                <h1 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.01em' }}>
                  {currentTitle}
                </h1>
                {!isPlatform && company && (
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {company.slug} · {caps.isTeamLead ? 'Team Lead scope active' : caps.isManager ? 'Manager scope active' : role?.replace('_', ' ')}
                  </div>
                )}
              </div>
            </div>

            {!isPlatform && (
              <form
                onSubmit={handleSearchSubmit}
                className="glass-topbar-search"
                style={{ flex: 1, maxWidth: 380, position: 'relative' }}
              >
                <Search
                  size={15}
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    left: 13,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                  }}
                />
                <input
                  type="search"
                  aria-label="Search tasks by title or code"
                  className="input"
                  placeholder="Search tasks by title or code..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ paddingLeft: 38, borderRadius: 999, height: 38, fontSize: 13 }}
                />
              </form>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="btn btn-icon btn-sm"
                onClick={handleToggleTheme}
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
                title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              >
                {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
              </button>

              {!isPlatform && (
                <>
                  <button
                    ref={notifBtnRef}
                    type="button"
                    className="btn btn-icon btn-sm"
                    onClick={() => {
                      const next = !notifOpen;
                      setNotifOpen(next);
                      if (next) loadNotifications({ showLoading: true });
                    }}
                    aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
                    aria-expanded={notifOpen}
                    aria-haspopup="dialog"
                    aria-controls="workspace-notifications-panel"
                    style={{ position: 'relative' }}
                  >
                    <Bell size={17} />
                    {unreadCount > 0 && (
                      <span
                        aria-hidden="true"
                        style={{
                          position: 'absolute',
                          top: -4,
                          right: -4,
                          minWidth: 18,
                          height: 18,
                          borderRadius: 999,
                          background: '#f43f5e',
                          color: '#fff',
                          fontSize: 10,
                          fontWeight: 700,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: '0 4px',
                        }}
                      >
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>

                  <NotificationPopover
                    open={notifOpen}
                    anchorRef={notifBtnRef}
                    notifications={notifications}
                    unreadCount={unreadCount}
                    totalCount={totalNotifications}
                    loading={notifLoading}
                    error={notifError}
                    markingAll={markingAll}
                    onClose={() => setNotifOpen(false)}
                    onRetry={() => loadNotifications({ showLoading: true })}
                    onMarkRead={handleMarkRead}
                    onMarkAllRead={handleMarkAllRead}
                    onSelectNotification={handleSelectNotification}
                  />
                </>
              )}

              {isPlatform ? (
                <div
                  title={`${user?.name || 'Platform Super Admin'} (Platform Mode)`}
                  aria-label="Platform Super Admin profile"
                >
                  <AvatarInitials name={user?.name} />
                </div>
              ) : (
                <NavLink to="/settings" title="Profile & Settings" aria-label="Profile & Settings">
                  <AvatarInitials name={user?.name} />
                </NavLink>
              )}
            </div>
          </header>

          <main id="main-content" tabIndex={-1} className="glass-content">
            <div key={location.pathname} className="page-transition">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
