import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, CheckCircle2, ArrowLeft, Sun, Moon } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useTheme } from '../context/ThemeContext';
import { BrandLogo } from '../components/BrandLogo';

export function RegisterCompanyPage() {
  const { theme, toggleTheme } = useTheme();
  const [form, setForm] = useState({
    companyName: '',
    desiredSlug: '',
    businessEmail: '',
    contactName: '',
    phone: '',
    industry: 'Technology',
    companySize: '10-50',
    notes: '',
  });
  const [slugTouched, setSlugTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(null);

  const handleNameChange = (value) => {
    const autoSlug = value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60);
    setForm((prev) => ({
      ...prev,
      companyName: value,
      desiredSlug: slugTouched ? prev.desiredSlug : autoSlug,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.post('/company-registrations', form);
      setSubmitted(res.data.data.registration);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="workspace-backdrop"
      style={{ alignItems: 'center', justifyContent: 'center', padding: 20 }}
    >
      <div className="backdrop-orb backdrop-orb--violet" />
      <div className="backdrop-orb backdrop-orb--cyan" />

      <div style={{ position: 'fixed', top: 20, right: 20, zIndex: 10 }}>
        <button type="button" className="btn btn-icon" onClick={toggleTheme} aria-label="Toggle theme">
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>

      <div className="glass-card" style={{ position: 'relative', zIndex: 2, width: 'min(620px, 100%)', padding: 32, borderRadius: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
          <Link to="/login" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--accent-cyan)' }}>
            <ArrowLeft size={14} /> Back to Sign In
          </Link>
          <BrandLogo variant="full" size="sm" title="TaskFlow" subtitle="Enterprise Onboarding" />
        </div>

        {submitted ? (
          <div style={{ textAlign: 'center', padding: '16px 8px' }}>
            <CheckCircle2 size={46} color="#10b981" style={{ marginBottom: 12 }} />
            <h2 style={{ margin: '0 0 8px' }}>Registration Request Submitted</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.6 }}>
              Your workspace request for <strong>{submitted.companyName}</strong> (slug:{' '}
              <code>{submitted.desiredSlug}</code>) is now <strong>pending</strong> Platform Super Admin review.
            </p>
            <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              Once approved, your company workspace and initial Company Admin account will be provisioned.
            </p>
            <Link to="/login" className="btn btn-primary" style={{ marginTop: 14 }}>
              Return to Login
            </Link>
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <Building2 size={22} color="var(--accent-violet)" />
              <h1 style={{ margin: 0, fontSize: 22 }}>Register Your Company</h1>
            </div>
            <p style={{ margin: '0 0 20px', fontSize: 13.5, color: 'var(--text-muted)' }}>
              Submit your organization details for Platform Super Admin approval and isolated workspace provisioning.
            </p>

            {error && (
              <div role="alert" className="alert-error" style={{ marginBottom: 16 }}>
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="form-grid-2" style={{ gap: 12 }}>
                <div>
                  <label className="label" htmlFor="reg-name">Company Name *</label>
                  <input
                    id="reg-name"
                    className="input"
                    required
                    value={form.companyName}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="Acme Corp"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="reg-slug">Desired Workspace Slug *</label>
                  <input
                    id="reg-slug"
                    className="input"
                    required
                    pattern="^[a-z0-9\-]+$"
                    value={form.desiredSlug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setForm({ ...form, desiredSlug: e.target.value.toLowerCase() });
                    }}
                    placeholder="acme-corp"
                  />
                </div>
              </div>

              <div className="form-grid-2" style={{ gap: 12 }}>
                <div>
                  <label className="label" htmlFor="reg-contact">Representative Name *</label>
                  <input
                    id="reg-contact"
                    className="input"
                    required
                    value={form.contactName}
                    onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                    placeholder="Alex Morgan"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="reg-email">Business Email *</label>
                  <input
                    id="reg-email"
                    type="email"
                    className="input"
                    required
                    value={form.businessEmail}
                    onChange={(e) => setForm({ ...form, businessEmail: e.target.value })}
                    placeholder="admin@company.com"
                  />
                </div>
              </div>

              <div className="form-grid-3">
                <div>
                  <label className="label" htmlFor="reg-phone">Phone</label>
                  <input
                    id="reg-phone"
                    className="input"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="reg-industry">Industry</label>
                  <input
                    id="reg-industry"
                    className="input"
                    value={form.industry}
                    onChange={(e) => setForm({ ...form, industry: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="reg-size">Team Size</label>
                  <select
                    id="reg-size"
                    className="select"
                    value={form.companySize}
                    onChange={(e) => setForm({ ...form, companySize: e.target.value })}
                  >
                    <option value="1-10">1-10</option>
                    <option value="10-50">10-50</option>
                    <option value="50-200">50-200</option>
                    <option value="200+">200+</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="label" htmlFor="reg-notes">Onboarding Notes</label>
                <textarea
                  id="reg-notes"
                  className="textarea"
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional details about your teams or departments"
                />
              </div>

              <button type="submit" className="btn btn-primary" disabled={submitting} style={{ height: 44 }}>
                {submitting ? 'Submitting Request...' : 'Submit Registration Request'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
