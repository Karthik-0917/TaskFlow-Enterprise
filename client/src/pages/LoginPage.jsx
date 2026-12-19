import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Shield, LogIn, Sun, Moon, KeyRound, Eye, EyeOff, ArrowLeft } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { ModalDialog } from '../components/ModalDialog';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage } from '../services/api';

const DEMO_GROUPS =
  import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO_LOGIN !== 'false'
    ? [
      {
        group: 'Company Administration',
        accounts: [
          { label: 'Maya Chen · Company Admin', context: 'apex-systems · ADM-001', mode: 'workspace', slug: 'apex-systems', empId: 'ADM-001' },
          { label: 'Dr. Arthur Wells · Company B Admin', context: 'horizon-biolabs · ADM-001', mode: 'workspace', slug: 'horizon-biolabs', empId: 'ADM-001' },
        ],
      },
      {
        group: 'Management & Team Leads',
        accounts: [
          { label: 'Liam Vance · Manager', context: 'apex-systems · MGR-001', mode: 'workspace', slug: 'apex-systems', empId: 'MGR-001' },
          { label: 'Elena Rostova · Multi-Team Manager', context: 'apex-systems · MGR-002', mode: 'workspace', slug: 'apex-systems', empId: 'MGR-002' },
          { label: 'Noah Patel · Team Lead', context: 'apex-systems · TL-001', mode: 'workspace', slug: 'apex-systems', empId: 'TL-001' },
        ],
      },
      {
        group: 'Employees',
        accounts: [
          { label: 'Marcus Reed · Employee / Hybrid Lead', context: 'apex-systems · EMP-001', mode: 'workspace', slug: 'apex-systems', empId: 'EMP-001' },
          { label: 'Chloe Kim · Employee', context: 'apex-systems · EMP-002', mode: 'workspace', slug: 'apex-systems', empId: 'EMP-002' },
        ],
      },
      {
        group: 'Platform Administration',
        accounts: [
          { label: 'Platform Super Admin', context: 'Platform-level governance', mode: 'platform', email: 'superadmin@taskflow-demo.local' },
        ],
      },
    ]
  : [];

export function LoginPage() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState('workspace');
  const [workspaceSlug, setWorkspaceSlug] = useState('apex-systems');
  const [employeeId, setEmployeeId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [demoModalOpen, setDemoModalOpen] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload =
        mode === 'platform'
          ? { mode: 'platform', email, password }
          : { mode: 'workspace', workspaceSlug, employeeId, password };
      const data = await login(payload);
      showToast(`Welcome back, ${data.user.name}`, 'success');
      if (data.user.mustChangePassword) {
        navigate('/force-password-change');
      } else if (data.isPlatformMode) {
        navigate('/platform/registrations');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to sign in. Please verify your credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  const applyDemo = (acct) => {
    if (!(import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO_LOGIN !== 'false')) return;
    setError('');
    setMode(acct.mode);
    const configuredDevPass =
      acct.mode === 'platform'
        ? import.meta.env.VITE_DEMO_SUPERADMIN_PASSWORD || ''
        : import.meta.env.VITE_DEMO_USER_PASSWORD || '';
    if (acct.mode === 'platform') {
      setEmail(acct.email);
      setPassword(configuredDevPass);
    } else {
      setWorkspaceSlug(acct.slug);
      setEmployeeId(acct.empId);
      setPassword(configuredDevPass);
    }
    if (!configuredDevPass) {
      showToast(`Filled ${acct.label}. Enter your local demo password to sign in.`, 'info');
    }
    setDemoModalOpen(false);
  };

  return (
    <div
      className="workspace-backdrop"
      style={{ alignItems: 'center', justifyContent: 'center', padding: 20 }}
    >
      <div className="backdrop-orb backdrop-orb--violet" />
      <div className="backdrop-orb backdrop-orb--cyan" />

      <div style={{ position: 'fixed', top: 20, left: 20, zIndex: 10 }}>
        <Link to="/" className="btn btn-sm" aria-label="Back to TaskFlow overview">
          <ArrowLeft size={14} /> Overview
        </Link>
      </div>

      <div style={{ position: 'fixed', top: 20, right: 20, zIndex: 10 }}>
        <button
          type="button"
          className="btn btn-icon"
          onClick={toggleTheme}
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>

      <div
        className="glass-card animate-fade-up"
        style={{
          position: 'relative',
          zIndex: 2,
          width: 'min(460px, 100%)',
          padding: 32,
          borderRadius: 24,
        }}
      >
        <div style={{ marginBottom: 20 }}>
          <BrandLogo
            variant="full"
            size="lg"
            title="TaskFlow Enterprise"
            subtitle="Sign in to your organization workspace"
            headingLevel
          />
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            padding: 4,
            borderRadius: 14,
            background: 'var(--input-bg)',
            border: '1px solid var(--border-glass)',
            marginBottom: 20,
          }}
        >
          <button
            type="button"
            onClick={() => setMode('workspace')}
            className={`btn btn-sm ${mode === 'workspace' ? 'btn-primary' : ''}`}
            style={{ border: mode === 'workspace' ? undefined : 'none', background: mode === 'workspace' ? undefined : 'transparent' }}
          >
            <Building2 size={14} /> Workspace Login
          </button>
          <button
            type="button"
            onClick={() => setMode('platform')}
            className={`btn btn-sm ${mode === 'platform' ? 'btn-primary' : ''}`}
            style={{ border: mode === 'platform' ? undefined : 'none', background: mode === 'platform' ? undefined : 'transparent' }}
          >
            <Shield size={14} /> Super Admin
          </button>
        </div>

        {error && (
          <div role="alert" className="alert-error" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {mode === 'workspace' ? (
            <>
              <div>
                <label className="label" htmlFor="login-slug">
                  Company Workspace Slug
                </label>
                <input
                  id="login-slug"
                  className="input"
                  required
                  value={workspaceSlug}
                  onChange={(e) => setWorkspaceSlug(e.target.value)}
                  placeholder="e.g. apex-systems"
                />
              </div>
              <div>
                <label className="label" htmlFor="login-empid">
                  Employee ID
                </label>
                <input
                  id="login-empid"
                  className="input"
                  required
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  placeholder="e.g. EMP-001 or ADM-001"
                />
              </div>
            </>
          ) : (
            <div>
              <label className="label" htmlFor="login-email">
                Platform Admin Email
              </label>
              <input
                id="login-email"
                type="email"
                className="input"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="superadmin@taskflow-demo.local"
              />
            </div>
          )}

          <div>
            <label className="label" htmlFor="login-password">
              Password
            </label>
            <div style={{ position: 'relative' }}>
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                className="input"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                style={{ paddingRight: 42 }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                style={{
                  position: 'absolute',
                  right: 8,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: 6,
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting}
            style={{ marginTop: 6, height: 44 }}
          >
            <LogIn size={16} />
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div
          style={{
            marginTop: 18,
            paddingTop: 16,
            borderTop: '1px solid var(--border-glass)',
            display: 'flex',
            justifyContent:
              import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO_LOGIN !== 'false'
                ? 'space-between'
                : 'flex-end',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            fontSize: 13,
          }}
        >
          {import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO_LOGIN !== 'false' ? (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setDemoModalOpen(true)}
              style={{ gap: 6 }}
            >
              <KeyRound size={13} color="var(--accent-cyan)" /> Try a demo account
            </button>
          ) : null}
          <Link to="/register-company" style={{ color: 'var(--accent-cyan)', fontWeight: 600 }}>
            Register Company →
          </Link>
        </div>
      </div>

      {import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO_LOGIN !== 'false' ? (
        <ModalDialog
          open={demoModalOpen}
          onClose={() => setDemoModalOpen(false)}
          title="Local Demo Account Presets"
          maxWidth={540}
        >
          <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.5 }}>
            Select an assessment account below to pre-fill workspace or email identifiers in local development. Passwords are never hardcoded in client source.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {DEMO_GROUPS.map((grp) => (
              <div key={grp.group}>
                <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: 6 }}>
                  {grp.group}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {grp.accounts.map((acct) => (
                    <button
                      key={acct.label}
                      type="button"
                      className="btn btn-sm"
                      onClick={() => applyDemo(acct)}
                      style={{ justifyContent: 'space-between', padding: '10px 12px', textAlign: 'left', width: '100%' }}
                    >
                      <span style={{ fontWeight: 600 }}>{acct.label}</span>
                      <span style={{ fontSize: 11.5, color: 'var(--accent-cyan)' }}>{acct.context}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </ModalDialog>
      ) : null}
    </div>
  );
}
