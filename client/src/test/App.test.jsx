import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../context/ThemeContext';
import { ToastProvider } from '../context/ToastContext';
import { LoginPage } from '../pages/LoginPage';
import { RegisterCompanyPage } from '../pages/RegisterCompanyPage';
import { DashboardPage } from '../pages/DashboardPage';
import { ProjectDetailsPage } from '../pages/ProjectDetailsPage';
import { TeamReportsPage } from '../pages/TeamReportsPage';
import { AuditLogsPage } from '../pages/AuditLogsPage';
import { AdminUsersPage } from '../pages/AdminUsersPage';
import { PlatformCompaniesPage } from '../pages/PlatformCompaniesPage';
import { SettingsPage } from '../pages/SettingsPage';
import { SubmissionsPage } from '../pages/SubmissionsPage';
import { TasksPage } from '../pages/TasksPage';
import { AreaTrendChart, RadialRingGauge, SemicircleHealthGauge } from '../components/Charts';
import { DashboardSkeleton, CardGridSkeleton, TableSkeleton } from '../components/LoadingSkeleton';
import { WorkspaceLayout } from '../layouts/WorkspaceLayout';
import { StatusChip } from '../components/StatusChip';
import { BrandLogo } from '../components/BrandLogo';
import { NotificationPopover } from '../components/NotificationPopover';
import { ModalDialog } from '../components/ModalDialog';
import { TaskDetailsDrawer } from '../components/TaskDetailsDrawer';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { api } from '../services/api';

let mockSession = null;

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    session: mockSession,
    loading: false,
    isAuthenticated: Boolean(mockSession),
    login: vi.fn(),
    logout: vi.fn(),
    switchCompany: vi.fn(),
    refreshSession: vi.fn(),
  }),
}));

function LocationDisplay() {
  const loc = useLocation();
  return <div data-testid="location-display">{`${loc.pathname}${loc.search}`}</div>;
}

afterEach(() => {
  mockSession = null;
  vi.restoreAllMocks();
  const rootEl = document.getElementById('root');
  if (rootEl) {
    rootEl.inert = false;
    rootEl.removeAttribute('inert');
    rootEl.removeAttribute('aria-hidden');
  }
});

describe('TaskFlow Enterprise Frontend Components', () => {
  it('renders Workspace Login and switches to Platform Super Admin mode', () => {
    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter
            future={{
              v7_startTransition: true,
              v7_relativeSplatPath: true,
            }}
          >
            <LoginPage />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    expect(screen.getByText('TaskFlow Enterprise')).toBeInTheDocument();
    expect(screen.getByLabelText('Company Workspace Slug')).toBeInTheDocument();
    expect(screen.getByLabelText('Employee ID')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Super Admin$/i }));
    expect(screen.getByLabelText('Platform Admin Email')).toBeInTheDocument();
  });

  it('pre-fills local demo account identifier in DEV mode without embedding fixed passwords in client source', async () => {
    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <LoginPage />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Try a demo account/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Maya Chen/i }));

    expect(screen.getByLabelText('Company Workspace Slug')).toHaveValue('apex-systems');
    expect(screen.getByLabelText('Employee ID')).toHaveValue('ADM-001');
    expect(screen.getByLabelText('Password')).toHaveValue('');
  });

  it('auto-generates workspace slug on company self-registration form', () => {
    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter
            future={{
              v7_startTransition: true,
              v7_relativeSplatPath: true,
            }}
          >
            <RegisterCompanyPage />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    const companyInput = screen.getByLabelText(/Company Name/i);
    const slugInput = screen.getByLabelText(/Desired Workspace Slug/i);

    fireEvent.change(companyInput, { target: { value: 'Orbital Dynamics' } });
    expect(slugInput.value).toBe('orbital-dynamics');
  });

  it('renders accessible StatusChip labels with text indicators', () => {
    render(
      <>
        <StatusChip status="under_review" />
        <StatusChip status="revision_requested" />
        <StatusChip status="approved" />
      </>
    );

    expect(screen.getByText('Under Review')).toBeInTheDocument();
    expect(screen.getByText('Revision Requested')).toBeInTheDocument();
    expect(screen.getByText('Approved')).toBeInTheDocument();
  });

  it('renders custom geometric TaskFlow BrandLogo in full and compact modes', () => {
    const { container, rerender } = render(
      <ThemeProvider>
        <BrandLogo variant="full" title="TaskFlow Enterprise" subtitle="Enterprise SaaS" />
      </ThemeProvider>
    );
    expect(screen.getByText('TaskFlow Enterprise')).toBeInTheDocument();
    expect(container.querySelector('svg')).toBeInTheDocument();

    rerender(
      <ThemeProvider>
        <BrandLogo variant="compact" />
      </ThemeProvider>
    );
    expect(screen.queryByText('TaskFlow Enterprise')).not.toBeInTheDocument();
    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  it('renders portal NotificationPopover with unread/read states, mark-all-read, Escape, and outside-click dismissal', () => {
    const onClose = vi.fn();
    const onMarkAllRead = vi.fn();
    const onMarkRead = vi.fn();
    const onSelectNotification = vi.fn();
    const anchorBtn = document.createElement('button');
    document.body.appendChild(anchorBtn);

    const notifications = [
      {
        _id: 'n1',
        title: 'Task assigned: ORION-4',
        message: 'Implement portal notification behavior',
        resourceType: 'Task',
        resourceId: 'task-123',
        readAt: null,
        createdAt: new Date().toISOString(),
      },
      {
        _id: 'n2',
        title: 'Report approved',
        message: 'Weekly report approved by manager',
        resourceType: 'TeamReport',
        resourceId: 'rep-1',
        readAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      },
    ];

    render(
      <NotificationPopover
        open
        anchorRef={{ current: anchorBtn }}
        notifications={notifications}
        unreadCount={1}
        onClose={onClose}
        onRetry={vi.fn()}
        onMarkRead={onMarkRead}
        onMarkAllRead={onMarkAllRead}
        onSelectNotification={onSelectNotification}
      />
    );

    const dialog = screen.getByRole('dialog', { name: /Workspace notifications/i });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText('1 unread')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Mark all read/i }));
    expect(onMarkAllRead).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Mark read$/i }));
    expect(onMarkRead).toHaveBeenCalledWith('n1');

    fireEvent.click(screen.getByText('Task assigned: ORION-4'));
    expect(onSelectNotification).toHaveBeenCalledWith(notifications[0]);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.mouseDown(document.body);
    expect(onClose).toHaveBeenCalledTimes(2);
    anchorBtn.remove();
  });

  it('dismisses ModalDialog on Escape key press', () => {
    const onClose = vi.fn();
    render(
      <ModalDialog open onClose={onClose} title="Accessible Modal">
        <p>Modal content</p>
      </ModalDialog>
    );

    expect(screen.getByRole('dialog', { name: 'Accessible Modal' })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders NotificationPopover loading, error/retry, empty, and overflow count states', () => {
    const onRetry = vi.fn();
    const anchorBtn = document.createElement('button');
    document.body.appendChild(anchorBtn);

    const { rerender } = render(
      <NotificationPopover
        open
        anchorRef={{ current: anchorBtn }}
        loading
        notifications={[]}
        unreadCount={0}
        onClose={vi.fn()}
        onRetry={onRetry}
        onMarkRead={vi.fn()}
        onMarkAllRead={vi.fn()}
        onSelectNotification={vi.fn()}
      />
    );
    expect(screen.getByText('Loading notifications...')).toBeInTheDocument();

    rerender(
      <NotificationPopover
        open
        anchorRef={{ current: anchorBtn }}
        loading={false}
        error="Network timeout"
        notifications={[]}
        unreadCount={0}
        onClose={vi.fn()}
        onRetry={onRetry}
        onMarkRead={vi.fn()}
        onMarkAllRead={vi.fn()}
        onSelectNotification={vi.fn()}
      />
    );
    expect(screen.getByText('Network timeout')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <NotificationPopover
        open
        anchorRef={{ current: anchorBtn }}
        loading={false}
        notifications={[]}
        unreadCount={0}
        onClose={vi.fn()}
        onRetry={onRetry}
        onMarkRead={vi.fn()}
        onMarkAllRead={vi.fn()}
        onSelectNotification={vi.fn()}
      />
    );
    expect(screen.getByText(/You're all caught up/i)).toBeInTheDocument();

    rerender(
      <NotificationPopover
        open
        anchorRef={{ current: anchorBtn }}
        loading={false}
        notifications={[
          {
            _id: 'n1',
            title: 'Latest item',
            message: 'Detail',
            resourceType: 'Task',
            resourceId: 't1',
            readAt: null,
            createdAt: new Date().toISOString(),
          },
        ]}
        unreadCount={4}
        totalCount={15}
        onClose={vi.fn()}
        onRetry={onRetry}
        onMarkRead={vi.fn()}
        onMarkAllRead={vi.fn()}
        onSelectNotification={vi.fn()}
      />
    );
    expect(screen.getByText(/Showing latest 1 of 15 notifications \(4 unread total\)/i)).toBeInTheDocument();
    anchorBtn.remove();
  });

  it('integrates WorkspaceLayout notifications: badge updates, mark-read, mark-all-read, and record navigation', async () => {
    mockSession = {
      user: { id: 'u1', name: 'Chloe Kim', email: 'chloe@apex-demo.local' },
      company: { name: 'Apex Systems Inc.', slug: 'apex-systems' },
      membership: { role: 'employee', employeeId: 'EMP-002' },
      capabilities: {},
      otherCompanies: [],
    };

    const notifItems = [
      {
        _id: 'n-task',
        title: 'Task assigned: NOVA-1',
        message: 'Check contrast tokens',
        resourceType: 'Task',
        resourceId: 'task-101',
        readAt: null,
        createdAt: new Date().toISOString(),
      },
      {
        _id: 'n-sub',
        title: 'Submission ready',
        message: 'New submission waiting',
        resourceType: 'Submission',
        resourceId: 'sub-1',
        readAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      },
      {
        _id: 'n-rep',
        title: 'Report submitted',
        message: 'Sprint report ready',
        resourceType: 'TeamReport',
        resourceId: 'rep-1',
        readAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      },
      {
        _id: 'n-proj',
        title: 'Project updated',
        message: 'Nova Design System updated',
        resourceType: 'Project',
        resourceId: 'proj-202',
        readAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      },
    ];

    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({
      data: { data: { notifications: notifItems, unreadCount: 1 }, meta: { total: 4 } },
    });
    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValue({ data: { data: {} } });

    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter
            initialEntries={['/dashboard']}
            future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
          >
            <Routes>
              <Route element={<WorkspaceLayout />}>
                <Route path="/dashboard" element={<LocationDisplay />} />
                <Route path="/tasks" element={<LocationDisplay />} />
                <Route path="/submissions" element={<LocationDisplay />} />
                <Route path="/reports" element={<LocationDisplay />} />
                <Route path="/projects/:id" element={<LocationDisplay />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    const bellBtn = await screen.findByRole('button', { name: /Notifications \(1 unread\)/i });
    fireEvent.click(bellBtn);

    const popover = await screen.findByRole('dialog', { name: /Workspace notifications/i });
    expect(popover.contains(document.activeElement)).toBe(true);

    // Click already-read project, submission, and team report notifications
    fireEvent.click(screen.getByText('Project updated'));
    await waitFor(() => {
      expect(screen.getByTestId('location-display')).toHaveTextContent('/projects/proj-202');
    });

    fireEvent.click(screen.getByRole('button', { name: /Notifications \(1 unread\)/i }));
    fireEvent.click(await screen.findByText('Submission ready'));
    await waitFor(() => {
      expect(screen.getByTestId('location-display')).toHaveTextContent('/submissions');
    });

    fireEvent.click(screen.getByRole('button', { name: /Notifications \(1 unread\)/i }));
    fireEvent.click(await screen.findByText('Report submitted'));
    await waitFor(() => {
      expect(screen.getByTestId('location-display')).toHaveTextContent('/reports');
    });
    expect(patchSpy).not.toHaveBeenCalled();

    // Mark all read clears unread badge via PATCH /notifications/read-all
    fireEvent.click(screen.getByRole('button', { name: /Notifications \(1 unread\)/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Mark all read/i }));
    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('/notifications/read-all');
      expect(screen.getByRole('button', { name: /^Notifications$/i })).toBeInTheDocument();
    });

    // Click unread Task notification (simulate fresh unread) -> navigates to /tasks?taskId=task-101
    fireEvent.click(screen.getByText('Task assigned: NOVA-1'));
    await waitFor(() => {
      expect(screen.getByTestId('location-display')).toHaveTextContent('/tasks?taskId=task-101');
    });
    expect(getSpy).toHaveBeenCalledWith('/notifications?limit=12');
  });

  it('recovers gracefully in ProjectDetailsPage on network failure without HTTP response, Retry, and Back to Projects', async () => {
    const getSpy = vi
      .spyOn(api, 'get')
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce({
        data: {
          data: {
            project: { _id: 'p1', name: 'Recovered Project', code: 'REC', status: 'active', description: 'OK' },
            permissions: { canManageProject: false, canManageTasks: false },
            memberships: [],
            eligibleMembers: [],
            tasks: [],
            metrics: { totalTasks: 0, completedTasks: 0, overdueTasks: 0, progressPercent: 0 },
          },
        },
      });

    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter
            initialEntries={['/projects/bad-id']}
            future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
          >
            <Routes>
              <Route path="/projects/:id" element={<ProjectDetailsPage />} />
              <Route path="/projects" element={<LocationDisplay />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Network Error');

    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));
    expect(await screen.findByText('Recovered Project')).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('link', { name: /Back to Projects/i }));
    await waitFor(() => {
      expect(screen.getByTestId('location-display')).toHaveTextContent('/projects');
    });
  });

  it('enforces focus trap, inert root, backdrop isolation, and topmost-only Escape across stacked drawer and dialog', async () => {
    const rootDiv = document.createElement('div');
    rootDiv.id = 'root';
    const triggerBtn = document.createElement('button');
    triggerBtn.textContent = 'Trigger';
    rootDiv.appendChild(triggerBtn);
    document.body.appendChild(rootDiv);
    triggerBtn.focus();

    vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        data: {
          task: {
            _id: 't1',
            taskCode: 'NOVA-1',
            title: 'Stacked Escape Task',
            priority: 'high',
            status: 'in_progress',
            dueDate: new Date().toISOString(),
            progressPercent: 50,
            assignedTo: { _id: 'u1', name: 'Chloe Kim' },
            projectId: { name: 'Nova' },
            progressNotes: [],
          },
          permissions: { isAssignee: false, canManageTasks: false },
          submissions: [],
          reviews: [],
          history: [],
        },
      },
    });

    const onDrawerClose = vi.fn();
    const onConfirmCancel = vi.fn();

    const { rerender } = render(
      <ThemeProvider>
        <ToastProvider>
          <TaskDetailsDrawer taskId="t1" onClose={onDrawerClose} />
          <ConfirmDialog
            open
            title="Confirm Action"
            message="Are you sure?"
            onConfirm={vi.fn()}
            onCancel={onConfirmCancel}
          />
        </ToastProvider>
      </ThemeProvider>
    );

    expect(rootDiv.inert).toBe(true);
    const confirmDialog = screen.getByRole('dialog', { name: 'Confirm Action' });
    expect(confirmDialog.contains(document.activeElement)).toBe(true);

    // Click inside modal panel must NOT close dialog
    fireEvent.click(screen.getByText('Are you sure?'));
    expect(onConfirmCancel).not.toHaveBeenCalled();

    // Tab wraps within ConfirmDialog
    const confirmBtn = within(confirmDialog).getByRole('button', { name: 'Confirm' });
    confirmBtn.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(within(confirmDialog).getByRole('button', { name: 'Close dialog' })).toHaveFocus();

    // First Escape closes ONLY topmost ConfirmDialog, keeping TaskDetailsDrawer open
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onConfirmCancel).toHaveBeenCalledTimes(1);
    expect(onDrawerClose).not.toHaveBeenCalled();

    // Unmount ConfirmDialog -> TaskDetailsDrawer becomes topmost; second Escape closes drawer and restores root & focus
    rerender(
      <ThemeProvider>
        <ToastProvider>
          <TaskDetailsDrawer taskId="t1" onClose={onDrawerClose} />
          <ConfirmDialog
            open={false}
            title="Confirm Action"
            message="Are you sure?"
            onConfirm={vi.fn()}
            onCancel={onConfirmCancel}
          />
        </ToastProvider>
      </ThemeProvider>
    );

    expect(rootDiv.inert).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onDrawerClose).toHaveBeenCalledTimes(1);

    rerender(
      <ThemeProvider>
        <ToastProvider>
          <TaskDetailsDrawer taskId={null} onClose={onDrawerClose} />
        </ToastProvider>
      </ThemeProvider>
    );
    expect(rootDiv.inert).toBe(false);
    expect(triggerBtn).toHaveFocus();
    rootDiv.remove();
  });

  it('uses semantic table triggers without role=button on <tr> in DashboardPage', async () => {
    mockSession = {
      user: { id: 'u1', name: 'Chloe Kim' },
      company: { name: 'Apex Systems Inc.', slug: 'apex-systems' },
      membership: { role: 'employee', employeeId: 'EMP-002' },
      capabilities: {},
    };

    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/analytics/dashboard') {
        return Promise.resolve({
          data: {
            data: {
              summary: { totalTasks: 1, completedTasks: 0, inProgressTasks: 1, overdueTasks: 0, completionRate: 0 },
              upcomingTasks: [],
              projectProgress: [],
              dailyThroughput: [],
              recentActivities: [],
              myTasks: [
                {
                  _id: 'task-sem-1',
                  taskCode: 'NOVA-1',
                  title: 'Semantic Table Task',
                  priority: 'medium',
                  status: 'in_progress',
                  dueDate: new Date().toISOString(),
                  progressPercent: 40,
                  projectId: { name: 'Nova' },
                },
              ],
            },
          },
        });
      }
      return Promise.resolve({
        data: {
          data: {
            task: {
              _id: 'task-sem-1',
              taskCode: 'NOVA-1',
              title: 'Semantic Table Task',
              priority: 'medium',
              status: 'in_progress',
              dueDate: new Date().toISOString(),
              progressPercent: 40,
              assignedTo: { _id: 'u1', name: 'Chloe Kim' },
              projectId: { name: 'Nova' },
              progressNotes: [],
            },
            permissions: { isAssignee: true, canManageTasks: false },
            submissions: [],
            reviews: [],
            history: [],
          },
        },
      });
    });

    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <DashboardPage />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    const rowTrigger = await screen.findByRole('button', { name: /Open task NOVA-1: Semantic Table Task/i });
    const tr = rowTrigger.closest('tr');
    expect(tr).not.toHaveAttribute('role', 'button');

    fireEvent.click(rowTrigger);
    expect(await screen.findByRole('dialog', { name: 'Task Details' })).toBeInTheDocument();
  });

  it('supports draft report editing, keeps approved reports read-only, and handles 409 approval conflicts in TeamReportsPage', async () => {
    mockSession = {
      user: { id: 'u-tl', name: 'Noah Patel' },
      company: { name: 'Apex Systems Inc.', slug: 'apex-systems' },
      membership: { role: 'team_lead', employeeId: 'TL-001' },
      teamMemberships: [
        { teamId: { _id: 'team-1', name: 'Core Platform' }, teamRole: 'team_lead' },
        { teamId: { _id: 'team-1', name: 'Core Platform' }, teamRole: 'manager' },
      ],
      capabilities: {},
    };

    const reportsList = [
      {
        _id: 'rep-draft',
        title: 'Sprint 15 Draft',
        teamId: { _id: 'team-1', name: 'Core Platform' },
        createdBy: { name: 'Noah Patel' },
        revisionNumber: 1,
        status: 'draft',
        reportPeriodStart: '2026-12-01T00:00:00.000Z',
        reportPeriodEnd: '2026-12-07T00:00:00.000Z',
        content: { summary: 'Draft executive summary content', metricsSnapshot: { totalTasks: 4 } },
      },
      {
        _id: 'rep-approved',
        title: 'Sprint 13 Approved',
        teamId: { _id: 'team-1', name: 'Core Platform' },
        createdBy: { name: 'Noah Patel' },
        revisionNumber: 1,
        status: 'approved',
        reportPeriodStart: '2026-11-20T00:00:00.000Z',
        reportPeriodEnd: '2026-11-27T00:00:00.000Z',
        content: { summary: 'Final approved summary content', metricsSnapshot: { totalTasks: 5 } },
      },
      {
        _id: 'rep-pending',
        title: 'Sprint 14 Pending',
        teamId: { _id: 'team-1', name: 'Core Platform' },
        createdBy: { name: 'Noah Patel' },
        revisionNumber: 1,
        status: 'pending_review',
        reportPeriodStart: '2026-12-08T00:00:00.000Z',
        reportPeriodEnd: '2026-12-14T00:00:00.000Z',
        content: { summary: 'Pending review summary content', metricsSnapshot: { totalTasks: 6 } },
      },
    ];

    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url.startsWith('/team-reports')) {
        return Promise.resolve({
          data: { data: { reports: reportsList }, meta: { page: 1, totalPages: 1, total: 3 } },
        });
      }
      return Promise.resolve({ data: { data: { teams: [{ _id: 'team-1', name: 'Core Platform' }] } } });
    });

    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValue({ data: { data: {} } });
    const postSpy = vi.spyOn(api, 'post').mockRejectedValue({
      response: { status: 409, data: { error: { message: 'Already decided by another manager' } } },
    });

    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <TeamReportsPage />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    await screen.findByText('Sprint 15 Draft');
    // Draft has Edit Report; Approved is read-only (only 1 Edit Report button on screen)
    const editButtons = screen.getAllByRole('button', { name: /Edit Report/i });
    expect(editButtons).toHaveLength(1);

    fireEvent.click(editButtons[0]);
    const editDialog = await screen.findByRole('dialog', { name: /Edit Team Report/i });
    fireEvent.click(within(editDialog).getByRole('button', { name: /Save Changes/i }));
    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('/team-reports/rep-draft', expect.objectContaining({ title: 'Sprint 15 Draft' }));
    });

    // Manager confirmation + 409 conflict handling
    fireEvent.click(screen.getByRole('button', { name: /Approve Report/i }));
    const confirmModal = await screen.findByRole('dialog', { name: /Approve Team Report/i });
    fireEvent.click(within(confirmModal).getByRole('button', { name: 'Approve Report' }));
    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/team-reports/rep-pending/reviews', expect.objectContaining({ decision: 'approved' }));
      expect(screen.getByText(/Decision conflict:/i)).toBeInTheDocument();
    });
  });

  it('enforces RBAC on TaskDetailsDrawer editing and allows authorized Managers to edit scope & reassign', async () => {
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url.startsWith('/tasks/')) {
        return Promise.resolve({
          data: {
            data: {
              task: {
                _id: 'task-99',
                taskCode: 'ORION-9',
                title: 'Reassignable Task',
                description: 'Initial desc',
                priority: 'medium',
                status: 'in_progress',
                dueDate: '2026-12-25T00:00:00.000Z',
                progressPercent: 25,
                assignedTo: { _id: 'emp-1', name: 'Marcus Reed' },
                projectId: { _id: 'proj-1', name: 'Orion' },
                teamId: { _id: 'team-1', name: 'Core Platform' },
                progressNotes: [],
              },
              permissions: { isAssignee: false, canManageTasks: true },
              submissions: [],
              reviews: [],
              history: [],
            },
          },
        });
      }
      if (url.startsWith('/projects/')) {
        return Promise.resolve({
          data: {
            data: {
              eligibleMembers: [
                { userId: 'emp-1', name: 'Marcus Reed', source: 'Core Platform' },
                { userId: 'emp-2', name: 'Chloe Kim', source: 'Contributor' },
              ],
            },
          },
        });
      }
      return Promise.resolve({ data: { data: { teams: [{ _id: 'team-1', name: 'Core Platform' }] } } });
    });

    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValue({ data: { data: {} } });
    const postSpy = vi.spyOn(api, 'post').mockResolvedValue({ data: { data: {} } });

    render(
      <ThemeProvider>
        <ToastProvider>
          <TaskDetailsDrawer taskId="task-99" onClose={vi.fn()} />
        </ToastProvider>
      </ThemeProvider>
    );

    await screen.findByText('Reassignable Task');
    fireEvent.click(screen.getByRole('button', { name: /Edit Scope & Due Date/i }));
    fireEvent.change(screen.getByLabelText(/Task Title/i), { target: { value: 'Updated Scope Title' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Task Details/i }));
    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('/tasks/task-99', expect.objectContaining({ title: 'Updated Scope Title' }));
    });

    fireEvent.change(screen.getByLabelText(/Eligible Member/i), { target: { value: 'emp-2' } });
    fireEvent.click(screen.getByRole('button', { name: /^Reassign Task$/i }));
    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/tasks/task-99/assign', { assignedTo: 'emp-2', teamId: 'team-1' });
    });
  });

  it('filters & paginates AuditLogsPage while stripping sensitive metadata keys', async () => {
    mockSession = {
      user: { id: 'u-adm', name: 'Maya Chen' },
      company: { name: 'Apex Systems Inc.', slug: 'apex-systems' },
      membership: { role: 'company_admin', employeeId: 'ADM-001' },
      isPlatformMode: false,
      capabilities: {},
    };

    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        data: {
          logs: [
            {
              _id: 'log-1',
              createdAt: '2026-12-18T12:00:00.000Z',
              actorName: 'Maya Chen',
              actorRole: 'company_admin',
              action: 'task.created',
              resourceType: 'Task',
              metadata: { taskCode: 'ORION-1', passwordHash: 'secret123', token: 'jwt' },
            },
          ],
        },
        meta: { page: 1, totalPages: 2, total: 30 },
      },
    });

    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <AuditLogsPage />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    await screen.findByText('ORION-1', { exact: false });
    expect(screen.queryByText(/secret123/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Filter by resource type/i), { target: { value: 'Task' } });
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith('/audit-logs?page=1&limit=25&resourceType=Task');
    });

    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith('/audit-logs?page=2&limit=25&resourceType=Task');
    });
  });

  it('allows AdminUsersPage employee editing and PlatformCompaniesPage company details inspection', async () => {
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url.startsWith('/company/users')) {
        return Promise.resolve({
          data: {
            data: {
              users: [
                {
                  id: 'm1',
                  name: 'Marcus Reed',
                  email: 'marcus@apex-demo.local',
                  employeeId: 'EMP-001',
                  role: 'employee',
                  jobTitle: 'Engineer',
                  status: 'active',
                  teams: [],
                },
              ],
            },
            meta: { page: 1, totalPages: 1, total: 1 },
          },
        });
      }
      if (url === '/departments') return Promise.resolve({ data: { data: { departments: [] } } });
      if (url.startsWith('/platform/companies/c1')) {
        return Promise.resolve({
          data: {
            data: {
              company: {
                _id: 'c1',
                name: 'Apex Systems Inc.',
                slug: 'apex-systems',
                industry: 'Software',
                status: 'active',
                settings: { timezone: 'Asia/Kolkata', defaultTheme: 'dark', employeeIdPrefix: 'EMP' },
                operationalStats: { activeMembers: 7, activeTeams: 2, totalProjects: 3 },
              },
            },
          },
        });
      }
      return Promise.resolve({
        data: {
          data: { companies: [{ _id: 'c1', name: 'Apex Systems Inc.', slug: 'apex-systems', industry: 'Software', status: 'active', operationalStats: { activeMembers: 7, activeTeams: 2 } }] },
          meta: { page: 1, totalPages: 1, total: 1 },
        },
      });
    });
    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValue({ data: { data: {} } });

    const { unmount } = render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <AdminUsersPage />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    fireEvent.click(await screen.findByRole('button', { name: /Edit Marcus Reed/i }));
    const editEmpDialog = await screen.findByRole('dialog', { name: /Edit Employee: Marcus Reed/i });
    fireEvent.click(within(editEmpDialog).getByRole('button', { name: /Save Changes/i }));
    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('/company/users/m1', expect.objectContaining({ employeeId: 'EMP-001' }));
    });
    unmount();

    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <PlatformCompaniesPage />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    fireEvent.click(await screen.findByRole('button', { name: /Inspect details for Apex Systems Inc./i }));
    expect(await screen.findByText('Asia/Kolkata')).toBeInTheDocument();
  });

  it('renders accessible LoadingSkeleton variants with status and aria-busy attributes', () => {
    render(
      <div>
        <DashboardSkeleton />
        <CardGridSkeleton count={2} />
        <TableSkeleton rows={3} />
      </div>
    );

    const statuses = screen.getAllByRole('status');
    expect(statuses).toHaveLength(3);
    statuses.forEach((node) => {
      expect(node).toHaveAttribute('aria-busy', 'true');
    });
  });

  it('allows Company Admin to update workspace timezone in SettingsPage', async () => {
    mockSession = {
      user: { id: 'admin-1', name: 'Ava Admin', email: 'ava@apex.com' },
      membership: { role: 'company_admin', employeeId: 'EMP-001' },
      company: {
        name: 'Apex Systems',
        industry: 'Software',
        settings: { employeeIdPrefix: 'EMP', defaultTheme: 'dark', timezone: 'UTC' },
      },
      teamMemberships: [],
    };
    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValue({ data: { data: {} } });

    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <SettingsPage />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Company Workspace/i }));
    const tzSelect = await screen.findByLabelText(/Workspace Timezone/i);
    fireEvent.change(tzSelect, { target: { value: 'Asia/Kolkata' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Company Settings/i }));

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith(
        '/company/profile',
        expect.objectContaining({
          settings: expect.objectContaining({ timezone: 'Asia/Kolkata' }),
        })
      );
    });
  });

  it('paginates SubmissionsPage and withholds review actions from unrelated team leads on null-team tasks', async () => {
    mockSession = {
      user: { id: 'lead-1', name: 'Lena Lead', email: 'lena@apex.com' },
      membership: { role: 'team_lead', employeeId: 'EMP-002' },
      teamMemberships: [{ teamId: { _id: 'team-1', name: 'Core' }, teamRole: 'team_lead' }],
    };

    const getSpy = vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url.startsWith('/submissions')) {
        return Promise.resolve({
          data: {
            data: {
              submissions: [
                {
                  _id: 'sub-null-team-denied',
                  status: 'submitted',
                  revisionNumber: 1,
                  submittedAt: '2026-04-01T10:00:00Z',
                  workSummary: 'Completed API module',
                  employeeId: { _id: 'emp-9', name: 'Evan Employee' },
                  projectId: { _id: 'proj-1', name: 'Apollo' },
                  taskId: { _id: 'task-1', taskCode: 'APL-1', title: 'Build API' },
                  teamId: null,
                  canReview: false,
                  reviews: [],
                },
                {
                  _id: 'sub-null-team-direct-lead',
                  status: 'submitted',
                  revisionNumber: 1,
                  submittedAt: '2026-04-01T11:00:00Z',
                  workSummary: 'Direct lead project deliverable',
                  employeeId: { _id: 'emp-10', name: 'Nora Dev' },
                  projectId: { _id: 'proj-2', name: 'Orion' },
                  taskId: { _id: 'task-2', taskCode: 'ORI-1', title: 'Ship Orion Auth' },
                  teamId: null,
                  canReview: true,
                  reviews: [],
                },
              ],
            },
            meta: { page: 1, totalPages: 2, total: 21 },
          },
        });
      }
      return Promise.resolve({ data: { data: {} } });
    });

    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <SubmissionsPage />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    expect(await screen.findByText('Build API')).toBeInTheDocument();
    expect(screen.getByText('Ship Orion Auth')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Approve Submission/i })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /Request Revision/i })).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith('/submissions?page=2&limit=20');
    });
  });

  it('DEF-003: hides Settings navigation in Platform Super Admin mode while preserving it for Workspace users', async () => {
    const getSpy = vi
      .spyOn(api, 'get')
      .mockResolvedValue({ data: { data: { notifications: [], unreadCount: 0 }, meta: { total: 0 } } });

    mockSession = {
      isPlatformMode: true,
      user: { id: 'sa-1', name: 'Platform Root', email: 'root@taskflow.local', isPlatformSuperAdmin: true },
      capabilities: { isPlatformSuperAdmin: true, canManagePlatform: true },
    };

    const { unmount } = render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/platform/registrations']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <Routes>
              <Route path="/platform/*" element={<WorkspaceLayout />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    expect(screen.queryByRole('link', { name: /^Settings$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Profile & Settings/i })).not.toBeInTheDocument();
    unmount();

    mockSession = {
      isPlatformMode: false,
      user: { id: 'adm-1', name: 'Maya Chen', email: 'maya@apex.local' },
      company: { id: 'co-1', name: 'Apex Systems', slug: 'apex-systems', settings: { timezone: 'UTC' } },
      membership: { role: 'company_admin', employeeId: 'ADM-001' },
      capabilities: { isCompanyAdmin: true },
    };

    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/dashboard']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <Routes>
              <Route path="/dashboard" element={<WorkspaceLayout />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    expect(screen.getByRole('link', { name: /^Settings$/i })).toHaveAttribute('href', '/settings');
    expect(screen.getByRole('link', { name: /Profile & Settings/i })).toHaveAttribute('href', '/settings');
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith('/notifications?limit=12');
    });
  });

  it('DEF-007: renders safe http/https deliverable links and blocks javascript:/data: links on SubmissionsPage', async () => {
    mockSession = {
      user: { id: 'emp-1', name: 'Chloe Kim', email: 'chloe@apex.com' },
      membership: { role: 'employee', employeeId: 'EMP-002' },
      teamMemberships: [],
    };

    vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        data: {
          submissions: [
            {
              _id: 'sub-xss-1',
              status: 'submitted',
              revisionNumber: 1,
              submittedAt: '2026-04-01T10:00:00Z',
              workSummary: 'Mixed links check',
              employeeId: { _id: 'emp-1', name: 'Chloe Kim' },
              projectId: { _id: 'proj-1', name: 'Orion' },
              taskId: { _id: 'task-1', taskCode: 'ORI-1', title: 'Link Validation Check' },
              deliverableLinks: [
                { label: 'Safe PR', url: 'https://example.com/pr/1' },
                { label: 'Bad JS', url: 'javascript:alert(1)' },
                { label: 'Bad Data', url: 'data:text/html,xss' },
              ],
              reviews: [],
            },
          ],
        },
        meta: { page: 1, totalPages: 1, total: 1 },
      },
    });

    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <SubmissionsPage />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    const safeAnchor = await screen.findByRole('link', { name: /Safe PR/i });
    expect(safeAnchor).toHaveAttribute('href', 'https://example.com/pr/1');
    expect(safeAnchor).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByRole('link', { name: /Bad JS/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Bad Data/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Bad JS \(unsafe link blocked\)/i)).toBeInTheDocument();
  });

  it('DEF-008: preserves URL params, resets pagination on filter change, loads eligible project assignees, and prompts blockerReason for Blocked drops', async () => {
    mockSession = {
      user: { id: 'adm-1', name: 'Maya Chen', email: 'maya@apex.com' },
      membership: { role: 'company_admin', employeeId: 'ADM-001' },
      capabilities: { isCompanyAdmin: true, isManager: true, isTeamLead: true },
    };

    const getSpy = vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url.startsWith('/tasks')) {
        const currentPage = url.includes('page=2') ? 2 : 1;
        return Promise.resolve({
          data: {
            data: {
              tasks: [
                {
                  _id: 'task-drag-1',
                  taskCode: 'ORI-10',
                  title: 'Blocked Gate Task',
                  priority: 'high',
                  status: 'in_progress',
                  progressPercent: 50,
                  dueDate: '2026-12-28T00:00:00Z',
                  projectId: { _id: 'proj-1', name: 'Orion' },
                  assignedTo: { _id: 'u-elig', name: 'Eligible Member' },
                  progressNotes: [],
                },
              ],
            },
            meta: { page: currentPage, totalPages: 2, total: 35 },
          },
        });
      }
      if (url === '/projects') {
        return Promise.resolve({
          data: {
            data: {
              projects: [
                { _id: 'proj-1', name: 'Orion', code: 'ORI' },
                { _id: 'proj-2', name: 'Nova', code: 'NOVA' },
              ],
            },
          },
        });
      }
      if (url === '/projects/proj-1') {
        return Promise.resolve({
          data: {
            data: {
              eligibleMembers: [{ userId: 'u-elig', name: 'Eligible Member', employeeId: 'EMP-99' }],
              memberships: [{ targetType: 'team', teamId: { _id: 'team-1', name: 'Core Team' } }],
            },
          },
        });
      }
      return Promise.resolve({ data: { data: {} } });
    });
    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValue({ data: { data: {} } });

    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/tasks?scope=mine&search=Gate']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <TasksPage />
            <LocationDisplay />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    expect(await screen.findByText('Blocked Gate Task')).toBeInTheDocument();

    // Jump to page 2, then change priority filter -> resets page to 1 & preserves ?scope=mine & search=Gate
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    await waitFor(() => expect(getSpy).toHaveBeenCalledWith(expect.stringContaining('page=2')));

    fireEvent.change(screen.getByLabelText('Filter by priority'), { target: { value: 'high' } });
    await waitFor(() => {
      const loc = screen.getByTestId('location-display').textContent;
      expect(loc).toContain('scope=mine');
      expect(loc).toContain('search=Gate');
      expect(loc).toContain('priority=high');
    });

    // Open Add Task -> loads project-specific eligibleMembers instead of /company/directory
    fireEvent.click(screen.getByRole('button', { name: /Add Task/i }));
    expect(await screen.findByText('Eligible Member (EMP-99)')).toBeInTheDocument();
    expect(getSpy).not.toHaveBeenCalledWith('/company/directory');
    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));

    // Drag card onto Blocked lane -> opens blockerReason modal instead of blind PATCH
    const taskCard = screen.getByRole('button', { name: /Blocked Gate Task/i });
    fireEvent.dragStart(taskCard);
    const blockedHeading = screen.getByText('Blocked');
    fireEvent.drop(blockedHeading.closest('.kanban-lane'));

    const blockerInput = await screen.findByLabelText(/Blocker Reason/i);
    expect(patchSpy).not.toHaveBeenCalled();

    fireEvent.change(blockerInput, { target: { value: 'Waiting on upstream API schema' } });
    fireEvent.click(screen.getByRole('button', { name: /Mark Blocked/i }));

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('/tasks/task-drag-1', {
        status: 'blocked',
        blockerReason: 'Waiting on upstream API schema',
      });
    });
  });

  it('DEF-010A/B/C/D/E/F/I: generates unique chart SVG gradient IDs, preserves RegisterCompany slug after edit, syncs Settings on company switch, and fixes AdminUsers duplicate fetch & provisioning toast', async () => {
    // 1. DEF-010A: unique SVG gradient IDs across multiple chart instances
    const { container, unmount: unmountCharts } = render(
      <div>
        <RadialRingGauge percent={40} />
        <RadialRingGauge percent={80} />
        <SemicircleHealthGauge percent={60} />
        <SemicircleHealthGauge percent={90} />
        <AreaTrendChart items={[{ label: 'D1', activity: 2 }]} />
        <AreaTrendChart items={[{ label: 'D2', activity: 5 }]} />
      </div>
    );
    const gradIds = Array.from(container.querySelectorAll('linearGradient')).map((el) => el.id);
    expect(gradIds.length).toBe(6);
    expect(new Set(gradIds).size).toBe(6);
    unmountCharts();

    // 2. DEF-010B: RegisterCompany auto-slug keeps updating across full name typing until manually edited
    const { unmount: unmountReg } = render(
      <ThemeProvider>
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <RegisterCompanyPage />
        </MemoryRouter>
      </ThemeProvider>
    );
    const companyInput = screen.getByLabelText(/Company Name/i);
    const slugInput = screen.getByLabelText(/Desired Workspace Slug/i);
    fireEvent.change(companyInput, { target: { value: 'N' } });
    expect(slugInput).toHaveValue('n');
    fireEvent.change(companyInput, { target: { value: 'North Star Labs' } });
    expect(slugInput).toHaveValue('north-star-labs');
    fireEvent.change(slugInput, { target: { value: 'custom-slug' } });
    fireEvent.change(companyInput, { target: { value: 'North Star Global' } });
    expect(slugInput).toHaveValue('custom-slug');
    unmountReg();

    // 3. DEF-010C: SettingsPage syncs form fields when company switches while mounted
    mockSession = {
      user: { id: 'adm-1', name: 'Alice One', email: 'alice@co.com' },
      company: { id: 'c-1', name: 'Company One', industry: 'SaaS', settings: { timezone: 'UTC', employeeIdPrefix: 'ONE', defaultTheme: 'dark' } },
      membership: { role: 'company_admin', employeeId: 'ADM-001' },
    };
    const { rerender: rerenderSettings, unmount: unmountSettings } = render(
      <ThemeProvider>
        <ToastProvider>
          <SettingsPage />
        </ToastProvider>
      </ThemeProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /Company Workspace/i }));
    expect(screen.getByDisplayValue('Company One')).toBeInTheDocument();

    mockSession = {
      user: { id: 'adm-1', name: 'Alice One', email: 'alice@co.com' },
      company: { id: 'c-2', name: 'Company Two', industry: 'Biotech', settings: { timezone: 'Asia/Kolkata', employeeIdPrefix: 'TWO', defaultTheme: 'light' } },
      membership: { role: 'company_admin', employeeId: 'ADM-002' },
    };
    rerenderSettings(
      <ThemeProvider>
        <ToastProvider>
          <SettingsPage />
        </ToastProvider>
      </ThemeProvider>
    );
    expect(await screen.findByDisplayValue('Company Two')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Biotech')).toBeInTheDocument();
    unmountSettings();

    // 4. DEF-010D/E/I: AdminUsersPage avoids duplicate filter fetches from page 2 & shows accurate toast for existing multi-company users
    let usersGetCount = 0;
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url.startsWith('/company/users')) {
        usersGetCount += 1;
        const currentPage = url.includes('page=2') ? 2 : 1;
        return Promise.resolve({
          data: {
            data: { users: [{ id: 'm1', userId: 'u1', name: 'Maya', email: 'maya@a.com', employeeId: 'ADM-001', role: 'company_admin', status: 'active', teams: [] }] },
            meta: { page: currentPage, totalPages: 2, total: 22, summary: { activeCount: 20, oversightCount: 5 } },
          },
        });
      }
      if (url === '/departments') return Promise.resolve({ data: { data: { departments: [] } } });
      return Promise.resolve({ data: { data: {} } });
    });
    vi.spyOn(api, 'post').mockResolvedValue({
      data: { data: { member: { employeeId: 'EMP-77', mustChangePassword: false } } },
    });

    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <AdminUsersPage />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );
    expect(await screen.findByText('ADM-001')).toBeInTheDocument();
    // Server-backed summary rendered accurately
    expect(screen.getByText('20')).toBeInTheDocument();

    // Advance to page 2 then apply Filter -> single request with page=1&search=Maya
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    await waitFor(() => expect(usersGetCount).toBe(2));
    const countBeforeFilter = usersGetCount;
    fireEvent.change(screen.getByLabelText('Search company users'), { target: { value: 'Maya' } });
    fireEvent.click(screen.getByRole('button', { name: /^Filter$/i }));
    await waitFor(() => expect(usersGetCount).toBe(countBeforeFilter + 1));

    // Existing user toast mentions retaining existing password (not forcing temp password)
    fireEvent.click(screen.getByRole('button', { name: /Create Employee Account/i }));
    const createDialog = await screen.findByRole('dialog');
    const textInputs = createDialog.querySelectorAll('input');
    fireEvent.change(textInputs[0], { target: { value: 'Priya Nair' } });
    fireEvent.change(textInputs[1], { target: { value: 'priya@horizon.local' } });
    fireEvent.change(textInputs[textInputs.length - 1], { target: { value: 'Password123!' } });
    fireEvent.click(within(createDialog).getByRole('button', { name: /Create Account/i }));

    expect(await screen.findByText(/retains existing password/i)).toBeInTheDocument();
  });
});
