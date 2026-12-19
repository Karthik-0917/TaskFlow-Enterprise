import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LockKeyhole } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { BrandLogo } from '../components/BrandLogo';

export function ForcePasswordChangePage() {
  const { refreshSession, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await logout();
    } catch {
      // Logout is best-effort; clear local state and route back to login
    } finally {
      setSigningOut(false);
      navigate('/login', { replace: true });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      const data = await refreshSession();
      showToast('Password updated! Welcome to your workspace.', 'success');
      navigate(data?.isPlatformMode ? '/platform/registrations' : '/dashboard');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="workspace-backdrop" style={{ alignItems: 'center', justifyContent: 'center' }}>
      <div className="backdrop-orb backdrop-orb--violet" />
      <div className="backdrop-orb backdrop-orb--cyan" />
      <div className="glass-card" style={{ position: 'relative', zIndex: 2, width: 'min(460px, 100%)', padding: 30, borderRadius: 24 }}>
        <div style={{ marginBottom: 16 }}>
          <BrandLogo variant="full" size="sm" title="TaskFlow" subtitle="Account Security Setup" />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <LockKeyhole size={22} color="var(--accent-violet)" />
          <h1 style={{ margin: 0, fontSize: 20 }}>Password Update Required</h1>
        </div>
        <p style={{ color: 'var(--text-secondary)', fontSize: 13.5, margin: '0 0 18px', lineHeight: 1.5 }}>
          Your account was provisioned with a temporary password. Please set a new personal password (minimum 8 characters) to continue.
        </p>

        {error && (
          <div role="alert" className="alert-error" style={{ marginBottom: 14 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label className="label" htmlFor="fp-curr">Temporary / Current Password</label>
            <input
              id="fp-curr"
              type="password"
              className="input"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="fp-new">New Password</label>
            <input
              id="fp-new"
              type="password"
              className="input"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="fp-conf">Confirm New Password</label>
            <input
              id="fp-conf"
              type="password"
              className="input"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
            <button type="button" className="btn" disabled={signingOut || submitting} onClick={handleSignOut}>
              {signingOut ? 'Signing Out...' : 'Sign Out'}
            </button>
            <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={submitting}>
              {submitting ? 'Updating...' : 'Set Password & Continue'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
