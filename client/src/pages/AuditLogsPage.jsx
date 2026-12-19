import { useEffect, useState } from 'react';
import { ShieldCheck, RotateCcw } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PaginationBar } from '../components/PaginationBar';
import { TableSkeleton } from '../components/LoadingSkeleton';

const RESOURCE_TYPES = [
  'Company',
  'CompanyRegistration',
  'CompanyMembership',
  'Department',
  'Team',
  'TeamMembership',
  'Project',
  'ProjectMembership',
  'Task',
  'Submission',
  'Review',
  'TeamReport',
  'ReportReview',
  'User',
];

const SENSITIVE_KEY_RX = /password|token|secret|hash|authorization|cookie|key/i;

function sanitizeMetadata(metaObj) {
  if (!metaObj || typeof metaObj !== 'object') return '{}';
  const cleaned = Object.fromEntries(
    Object.entries(metaObj).filter(([k]) => !SENSITIVE_KEY_RX.test(k))
  );
  return JSON.stringify(cleaned);
}

export function AuditLogsPage() {
  const { session } = useAuth();
  const { showToast } = useToast();
  const [logs, setLogs] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [resourceType, setResourceType] = useState('');
  const [actionInput, setActionInput] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const isPlatform = Boolean(session?.isPlatformMode);

  const loadLogs = async (targetPage = page) => {
    setLoading(true);
    try {
      const base = isPlatform ? '/platform/audit-logs' : '/audit-logs';
      const params = new URLSearchParams({ page: String(targetPage), limit: '25' });
      if (!isPlatform) {
        if (resourceType) params.set('resourceType', resourceType);
        if (actionFilter.trim()) params.set('action', actionFilter.trim());
      }
      const res = await api.get(`${base}?${params.toString()}`);
      setLogs(res.data.data.logs || []);
      setMeta(res.data.meta || null);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs(page);
  }, [isPlatform, page, resourceType, actionFilter]);

  const handleReset = () => {
    setResourceType('');
    setActionInput('');
    setActionFilter('');
    setPage(1);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="grid-kpi">
        <div className="glass-card animate-fade-up stagger-1" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Audit Events</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{meta?.total ?? logs.length}</div>
          <div style={{ fontSize: 11.5, color: 'var(--accent-cyan)', marginTop: 2 }}>{isPlatform ? 'Platform-level scope' : 'Company-scoped log'}</div>
        </div>
        <div className="glass-card animate-fade-up stagger-2" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Active Resource Filter</div>
          <div style={{ fontSize: 17, fontWeight: 700, marginTop: 8 }}>{resourceType || 'All Resources'}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>{actionFilter ? `Action: ${actionFilter}` : 'All actions'}</div>
        </div>
        <div className="glass-card animate-fade-up stagger-3" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Metadata Protection</div>
          <div style={{ fontSize: 17, fontWeight: 700, marginTop: 8, color: 'var(--status-success-text)' }}>Secrets Sanitized</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>Tokens & passwords stripped</div>
        </div>
      </div>

      <div className="glass-card" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ShieldCheck size={18} color="var(--accent-cyan)" />
          <h2 style={{ margin: 0, fontSize: 17 }}>
            {isPlatform ? 'Platform Governance Audit Trail' : 'Company Audit History'}
          </h2>
        </div>

        {!isPlatform && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setActionFilter(actionInput);
            }}
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}
          >
            <select
              aria-label="Filter by resource type"
              className="select"
              style={{ width: 175 }}
              value={resourceType}
              onChange={(e) => {
                setResourceType(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Resource: All</option>
              {RESOURCE_TYPES.map((rt) => (
                <option key={rt} value={rt}>{rt}</option>
              ))}
            </select>
            <input
              aria-label="Filter by exact action"
              className="input"
              style={{ width: 190 }}
              placeholder="Action (e.g. task.created)"
              value={actionInput}
              onChange={(e) => setActionInput(e.target.value)}
            />
            <button type="submit" className="btn btn-sm">Apply</button>
            {(resourceType || actionFilter || actionInput) && (
              <button type="button" className="btn btn-sm" onClick={handleReset}>
                <RotateCcw size={13} /> Reset
              </button>
            )}
          </form>
        )}
      </div>

      <div className="glass-card">
        {loading ? (
          <TableSkeleton rows={6} />
        ) : logs.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 13.5, textAlign: 'center', padding: 24 }}>
            No audit records match the selected criteria.
          </div>
        ) : (
          <div className="glass-table-wrap">
            <table className="glass-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Actor</th>
                  <th>Role</th>
                  <th>Action</th>
                  <th>Resource</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log._id}>
                    <td style={{ whiteSpace: 'nowrap', fontSize: 12.5 }}>
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td><strong>{log.actorName}</strong></td>
                    <td><span className="chip chip-neutral">{log.actorRole}</span></td>
                    <td><code style={{ fontSize: 12 }}>{log.action}</code></td>
                    <td>{log.resourceType}</td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {sanitizeMetadata(log.metadata)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <PaginationBar meta={meta} onPageChange={setPage} loading={loading} />
    </div>
  );
}
