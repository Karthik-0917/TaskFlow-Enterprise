import { useEffect, useState } from 'react';
import { User, Palette, LockKeyhole, Building2 } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';

export function SettingsPage() {
  const { session, refreshSession } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [tab, setTab] = useState('appearance');
  const [name, setName] = useState(session?.user?.name || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [savingPass, setSavingPass] = useState(false);

  const isCompanyAdmin = session?.membership?.role === 'company_admin';
  const [companyForm, setCompanyForm] = useState({
    name: session?.company?.name || '',
    industry: session?.company?.industry || '',
    employeeIdPrefix: session?.company?.settings?.employeeIdPrefix || 'EMP',
    defaultTheme: session?.company?.settings?.defaultTheme || 'dark',
    timezone: session?.company?.settings?.timezone || 'UTC',
  });
  const [savingCompany, setSavingCompany] = useState(false);

  useEffect(() => {
    setName(session?.user?.name || '');
    setCompanyForm({
      name: session?.company?.name || '',
      industry: session?.company?.industry || '',
      employeeIdPrefix: session?.company?.settings?.employeeIdPrefix || 'EMP',
      defaultTheme: session?.company?.settings?.defaultTheme || 'dark',
      timezone: session?.company?.settings?.timezone || 'UTC',
    });
    if (session?.membership?.role !== 'company_admin' && tab === 'company') {
      setTab('appearance');
    }
  }, [
    session?.user?.name,
    session?.company?.id,
    session?.company?.name,
    session?.company?.industry,
    session?.company?.settings?.employeeIdPrefix,
    session?.company?.settings?.defaultTheme,
    session?.company?.settings?.timezone,
    session?.membership?.role,
  ]);

  const handleToggleDark = async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try {
      await api.patch('/auth/preferences', { themePreference: next });
      showToast(`Switched to ${next} theme`, 'success');
    } catch {
      // Saved locally
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.patch('/auth/preferences', { name });
      await refreshSession();
      showToast('Profile updated', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwords.newPassword !== passwords.confirm) {
      showToast('New password confirmation does not match.', 'error');
      return;
    }
    setSavingPass(true);
    try {
      await api.post('/auth/change-password', {
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });
      setPasswords({ currentPassword: '', newPassword: '', confirm: '' });
      showToast('Password updated successfully', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSavingPass(false);
    }
  };

  const handleSaveCompany = async (e) => {
    e.preventDefault();
    setSavingCompany(true);
    try {
      await api.patch('/company/profile', {
        name: companyForm.name,
        industry: companyForm.industry,
        settings: {
          employeeIdPrefix: companyForm.employeeIdPrefix,
          defaultTheme: companyForm.defaultTheme,
          timezone: companyForm.timezone,
        },
      });
      await refreshSession();
      showToast('Company workspace settings updated', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSavingCompany(false);
    }
  };

  const sections = [
    { key: 'appearance', label: 'Appearance', icon: Palette },
    { key: 'profile', label: 'Profile', icon: User },
    { key: 'security', label: 'Security & Password', icon: LockKeyhole },
    ...(isCompanyAdmin ? [{ key: 'company', label: 'Company Workspace', icon: Building2 }] : []),
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="glass-card animate-fade-up" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 17 }}>Workspace & Account Settings</h2>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            Manage theme appearance, user identity, account security, and tenant preferences.
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="chip chip-violet">{theme === 'dark' ? 'Dark Glass' : 'Light Glass'}</span>
          {session?.membership?.employeeId && (
            <span className="chip chip-neutral">{session.membership.employeeId}</span>
          )}
          {session?.company?.settings?.timezone && (
            <span className="chip chip-info">{session.company.settings.timezone}</span>
          )}
        </div>
      </div>

      <div className="glass-card settings-layout-grid animate-fade-up stagger-1">
      {/* Left Settings Category Navigation (Image 7 inspired) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)', padding: '0 10px 8px' }}>
          Preferences
        </div>
        {sections.map((s) => {
          const Icon = s.icon;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => setTab(s.key)}
              className={`nav-item ${tab === s.key ? 'active' : ''}`}
            >
              <Icon size={17} />
              <span>{s.label}</span>
            </button>
          );
        })}
      </div>

      {/* Right Settings Content Panel */}
      <div style={{ minWidth: 0 }}>
        {tab === 'appearance' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h2 style={{ margin: 0, fontSize: 19 }}>Appearance & Glass Workspace</h2>
            <div
              style={{
                padding: 16,
                borderRadius: 16,
                border: '1px solid var(--border-glass)',
                background: 'var(--input-bg)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <div style={{ fontWeight: 600 }}>Dark Frosted-Glass Theme</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  Toggle between dark architectural glass and light pastel glass themes.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={theme === 'dark'}
                aria-label="Toggle dark theme"
                className={`toggle-switch ${theme === 'dark' ? 'on' : ''}`}
                onClick={handleToggleDark}
              >
                <span className="toggle-knob" />
              </button>
            </div>
          </div>
        )}

        {tab === 'profile' && (
          <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 460 }}>
            <h2 style={{ margin: 0, fontSize: 19 }}>User Profile</h2>
            <div>
              <label className="label">Full Name</label>
              <input className="input" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className="label">Email</label>
              <input className="input" disabled value={session?.user?.email || ''} />
            </div>
            {session?.membership && (
              <div>
                <label className="label">Employee ID & Role</label>
                <input
                  className="input"
                  disabled
                  value={`${session.membership.employeeId} · ${session.membership.role}`}
                />
              </div>
            )}
            <button type="submit" className="btn btn-primary" disabled={savingProfile} style={{ alignSelf: 'flex-start' }}>
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        )}

        {tab === 'security' && (
          <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 460 }}>
            <h2 style={{ margin: 0, fontSize: 19 }}>Change Password</h2>
            <div>
              <label className="label">Current Password</label>
              <input
                type="password"
                className="input"
                required
                value={passwords.currentPassword}
                onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
              />
            </div>
            <div>
              <label className="label">New Password (min 8 chars)</label>
              <input
                type="password"
                className="input"
                required
                minLength={8}
                value={passwords.newPassword}
                onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Confirm New Password</label>
              <input
                type="password"
                className="input"
                required
                minLength={8}
                value={passwords.confirm}
                onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={savingPass} style={{ alignSelf: 'flex-start' }}>
              {savingPass ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        )}

        {tab === 'company' && isCompanyAdmin && (
          <form onSubmit={handleSaveCompany} style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 480 }}>
            <h2 style={{ margin: 0, fontSize: 19 }}>Company Workspace Settings</h2>
            <div>
              <label className="label">Company Name</label>
              <input
                className="input"
                required
                value={companyForm.name}
                onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
              />
            </div>
            <div className="form-grid-2">
              <div>
                <label className="label">Industry</label>
                <input
                  className="input"
                  value={companyForm.industry}
                  onChange={(e) => setCompanyForm({ ...companyForm, industry: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Employee ID Prefix</label>
                <input
                  className="input"
                  maxLength={10}
                  value={companyForm.employeeIdPrefix}
                  onChange={(e) =>
                    setCompanyForm({ ...companyForm, employeeIdPrefix: e.target.value.toUpperCase() })
                  }
                />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="company-timezone-select">
                Workspace Timezone
              </label>
              <select
                id="company-timezone-select"
                className="select"
                value={companyForm.timezone}
                onChange={(e) => setCompanyForm({ ...companyForm, timezone: e.target.value })}
              >
                <option value="UTC">UTC</option>
                <option value="Asia/Kolkata">Asia/Kolkata (UTC+05:30)</option>
                <option value="America/New_York">America/New_York (ET)</option>
                <option value="America/Los_Angeles">America/Los_Angeles (PT)</option>
                <option value="Europe/London">Europe/London (UK)</option>
                <option value="Asia/Tokyo">Asia/Tokyo (JST)</option>
                <option value="Australia/Sydney">Australia/Sydney (AEST)</option>
              </select>
            </div>
            <button type="submit" className="btn btn-primary" disabled={savingCompany} style={{ alignSelf: 'flex-start' }}>
              {savingCompany ? 'Saving...' : 'Save Company Settings'}
            </button>
          </form>
        )}
      </div>
      </div>
    </div>
  );
}
