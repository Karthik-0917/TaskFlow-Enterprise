import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Reusable accessible pagination bar consuming backend `meta` ({ page, totalPages, total }).
 */
export function PaginationBar({ meta, onPageChange, loading = false }) {
  const page = meta?.page || 1;
  const totalPages = Math.max(1, meta?.totalPages || 1);
  const total = meta?.total ?? 0;

  if (total <= 0 && totalPages <= 1) return null;

  return (
    <nav
      aria-label="Pagination"
      className="glass-card"
      style={{
        padding: '10px 16px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
      }}
    >
      <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
        Page <strong style={{ color: 'var(--text-primary)' }}>{page}</strong> of{' '}
        <strong style={{ color: 'var(--text-primary)' }}>{totalPages}</strong> · {total} record
        {total === 1 ? '' : 's'}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          type="button"
          className="btn btn-sm"
          disabled={loading || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft size={14} /> Previous
        </button>
        <button
          type="button"
          className="btn btn-sm"
          disabled={loading || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next <ChevronRight size={14} />
        </button>
      </div>
    </nav>
  );
}
