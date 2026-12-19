import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FolderKanban,
  Layers,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useTheme } from '../context/ThemeContext';

const CAPABILITIES = [
  {
    icon: FolderKanban,
    title: 'Project Portfolio Governance',
    desc: 'Organize multi-team initiatives with explicit project memberships, milestones, health gauges, and lifecycle archival.',
  },
  {
    icon: Layers,
    title: 'Multi-View Task Execution',
    desc: 'Coordinate work across interactive Kanban boards, sortable Tables, and Calendars with atomic task codes.',
  },
  {
    icon: Users,
    title: 'Flexible Multi-Team Roles',
    desc: 'Assign multiple Managers and Team Leads per team, and allow individuals to hold distinct roles across teams.',
  },
  {
    icon: ClipboardCheck,
    title: 'Revisioned Work Submissions',
    desc: 'Separate task completion from formal work approval with immutable submission revisions and structured feedback.',
  },
  {
    icon: CheckCircle2,
    title: 'Atomic Manager Approvals',
    desc: 'First valid Manager decision wins per report revision with HTTP 409 conflict protection and traceable amendments.',
  },
  {
    icon: BarChart3,
    title: 'Operational Intelligence',
    desc: 'Monitor 7-day throughput, status distributions, overdue counts, and ranked project progress in company timezones.',
  },
  {
    icon: Building2,
    title: 'Dual Company Onboarding',
    desc: 'Support self-service company registration with Platform Super Admin approval or manual workspace provisioning.',
  },
  {
    icon: ShieldCheck,
    title: 'Strict Tenant Isolation',
    desc: 'Every workspace record is scoped by companyId on the server with independent membership-level session revocation.',
  },
  {
    icon: Lock,
    title: 'Sanitized Audit Trails',
    desc: 'Track governance actions and role-scoped notifications while stripping sensitive credentials from audit metadata.',
  },
];

export function LandingPage() {
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return undefined;
    const nodes = document.querySelectorAll('.reveal-section');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="workspace-backdrop" style={{ flexDirection: 'column', alignItems: 'center', padding: '18px 20px 60px' }}>
      <div className="backdrop-orb backdrop-orb--violet" />
      <div className="backdrop-orb backdrop-orb--cyan" />

      <div style={{ width: 'min(1180px, 100%)', position: 'relative', zIndex: 2, display: 'flex', flexDirection: 'column', gap: 56 }}>
        {/* Sticky Top Navigation */}
        <header className="landing-nav" style={{ padding: '12px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>
          <BrandLogo variant="full" size="sm" title="TaskFlow Enterprise" subtitle="Multi-Tenant SaaS" />
          <nav aria-label="Landing Navigation" style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
            <a href="#features" style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--text-secondary)' }}>Features</a>
            <a href="#workflows" style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--text-secondary)' }}>Workflows</a>
            <a href="#security" style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--text-secondary)' }}>Security</a>
          </nav>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="btn btn-icon btn-sm"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <Link to="/login" className="btn btn-sm">Sign In</Link>
            <Link to="/register-company" className="btn btn-primary btn-sm">
              Register Company <ArrowRight size={14} />
            </Link>
          </div>
        </header>

        {/* Hero Section */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 32, alignItems: 'center', paddingTop: 12 }}>
          <div className="animate-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <span className="chip chip-info" style={{ alignSelf: 'flex-start' }}>
              Multi-Company Project, Review & Approval Platform
            </span>
            <h1 style={{ margin: 0, fontSize: 'clamp(32px, 4.2vw, 48px)', lineHeight: 1.12, letterSpacing: '-0.03em' }}>
              Coordinate enterprise work from assignment to{' '}
              <span style={{ color: 'var(--accent-cyan)' }}>audited approval</span>.
            </h1>
            <p style={{ margin: 0, fontSize: 16, lineHeight: 1.6, color: 'var(--text-secondary)', maxWidth: 540 }}>
              TaskFlow Enterprise unites multi-tenant company workspaces, flexible team-specific roles,
              revisioned employee work submissions, and atomic Manager team-report approvals inside one
              refined glassmorphism platform.
            </p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 4 }}>
              <Link to="/register-company" className="btn btn-primary" style={{ padding: '12px 20px' }}>
                Register Company Workspace <ArrowRight size={16} />
              </Link>
              <Link to="/login" className="btn" style={{ padding: '12px 20px' }}>
                Sign In to Workspace
              </Link>
            </div>
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4 }}>
              <span>5 Role-Scoped Experiences</span>
              <span>·</span>
              <span>Company-Timezone Analytics</span>
              <span>·</span>
              <span>HTTP 409 Concurrency Guard</span>
            </div>
          </div>

          {/* Floating Hero Product Preview (Clearly Labeled Marketing Sample) */}
          <div className="glass-card animate-fade-up stagger-2" style={{ padding: 22, borderRadius: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <strong style={{ fontSize: 14 }}>Executive Operations Preview</strong>
              <span className="chip chip-neutral" style={{ fontSize: 11 }}>Marketing Preview · Sample Data</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              <div style={{ padding: 12, borderRadius: 14, background: 'var(--input-bg)', border: '1px solid var(--border-glass)' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Active Projects</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>14</div>
              </div>
              <div style={{ padding: 12, borderRadius: 14, background: 'var(--input-bg)', border: '1px solid var(--border-glass)' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Completion Rate</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4, color: 'var(--status-success-text)' }}>84%</div>
              </div>
              <div style={{ padding: 12, borderRadius: 14, background: 'var(--input-bg)', border: '1px solid var(--border-glass)' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Reports Ready</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4, color: 'var(--accent-cyan)' }}>3</div>
              </div>
            </div>
            <div style={{ padding: 14, borderRadius: 14, background: 'var(--input-bg)', border: '1px solid var(--border-glass)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                <span><strong>Enterprise Portal Modernization</strong></span>
                <span style={{ color: 'var(--accent-cyan)' }}>82%</span>
              </div>
              <div className="progress-track"><div className="progress-fill" style={{ width: '82%' }} /></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)' }}>
                <span>Platform Engineering · 2 Team Leads · 1 Manager</span>
                <span className="chip chip-success" style={{ fontSize: 10.5 }}>Revision #2 Approved</span>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities Grid */}
        <section id="features" className="reveal-section" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div>
            <h2 style={{ margin: '0 0 6px', fontSize: 26 }}>Built for Complex Multi-Team Delivery</h2>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14.5 }}>
              Every module enforces server-side tenant isolation while keeping daily execution intuitive.
            </p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 16 }}>
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div key={cap.title} className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ width: 38, height: 38, borderRadius: 12, background: 'var(--accent-violet-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-cyan)' }}>
                    <Icon size={18} />
                  </div>
                  <h3 style={{ margin: 0, fontSize: 16 }}>{cap.title}</h3>
                  <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55, color: 'var(--text-secondary)' }}>{cap.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Workflow & Security Summary */}
        <section id="workflows" className="reveal-section" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 18 }}>
          <div className="glass-card" style={{ padding: 26 }}>
            <h2 style={{ margin: '0 0 12px', fontSize: 20 }}>End-to-End Governance Loop</h2>
            <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              <li><strong>Onboard & Structure:</strong> Register workspace, approve via Platform Super Admin, and configure departments and multi-role teams.</li>
              <li><strong>Assign & Execute:</strong> Create projects, allocate atomic task codes, and track progress across Kanban, Table, and Calendar views.</li>
              <li><strong>Submit & Review:</strong> Employees submit revisioned deliverables for Team Lead approval or structured revision requests.</li>
              <li><strong>Report & Approve:</strong> Team Leads compile metrics-snapshotted reports; any authorized Manager approves atomically without race conflicts.</li>
            </ol>
          </div>
          <div id="security" className="glass-card" style={{ padding: 26 }}>
            <h2 style={{ margin: '0 0 12px', fontSize: 20 }}>Enterprise Isolation Architecture</h2>
            <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              <li><strong>Company-Scoped Queries:</strong> Every tenant record carries <code>companyId</code> derived from verified server session context.</li>
              <li><strong>Dual Session Revocation:</strong> Deactivating one company membership increments <code>membership.tokenVersion</code> without disrupting other companies.</li>
              <li><strong>Platform Admin Boundary:</strong> Platform Super Admins manage onboarding and lifecycle status without accessing private company work content.</li>
              <li><strong>Timezone-Correct Reporting:</strong> Calendar deadlines, throughput buckets, and report snapshots resolve in each company&apos;s configured IANA timezone.</li>
            </ul>
          </div>
        </section>

        {/* Bottom CTA & Footer */}
        <footer className="glass-card reveal-section" style={{ padding: '24px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <strong style={{ fontSize: 16 }}>Ready to launch your workspace?</strong>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
              TaskFlow Enterprise · MERN Multi-Tenant SaaS Platform
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link to="/login" className="btn btn-sm">Sign In</Link>
            <Link to="/register-company" className="btn btn-primary btn-sm">
              Register Company <ArrowRight size={14} />
            </Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
