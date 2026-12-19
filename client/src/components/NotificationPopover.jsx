import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, BellOff, Check, CheckCheck, RefreshCw, ArrowUpRight, X } from 'lucide-react';
import { isTopmostOverlay, registerOverlay, focusFirstInContainer } from '../utils/overlayStack';

function formatRelativeTime(iso) {
  if (!iso) return '';
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString();
}

/**
 * Portal-rendered notification panel anchored to the topbar bell control.
 * Escapes parent overflow/backdrop stacking contexts, clamps to viewport bounds,
 * and supports Escape, outside-click dismissal, retry, mark-read, and record navigation.
 */
export function NotificationPopover({
  open,
  anchorRef,
  notifications = [],
  unreadCount = 0,
  totalCount = 0,
  loading = false,
  error = '',
  markingAll = false,
  onClose,
  onRetry,
  onMarkRead,
  onMarkAllRead,
  onSelectNotification,
}) {
  const overlayId = useId();
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [coords, setCoords] = useState({ top: 72, left: 16, width: 350, maxHeight: 420 });

  const updatePosition = useCallback(() => {
    const anchorEl = anchorRef?.current;
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const margin = 12;
    const width = Math.min(368, Math.max(260, vw - margin * 2));

    if (!anchorEl || typeof anchorEl.getBoundingClientRect !== 'function') {
      setCoords({
        top: 72,
        left: Math.max(margin, vw - width - margin),
        width,
        maxHeight: Math.max(220, Math.min(440, vh - 96)),
      });
      return;
    }

    const rect = anchorEl.getBoundingClientRect();
    const rawTop = rect.bottom > 0 ? rect.bottom + 10 : 72;
    const rawRight = rect.right > 0 ? rect.right : vw - margin;
    const clampedLeft = Math.min(
      Math.max(margin, rawRight - width),
      Math.max(margin, vw - width - margin)
    );
    const availableBelow = vh - rawTop - 16;
    const maxHeight = Math.max(220, Math.min(440, availableBelow));

    setCoords({
      top: Math.min(rawTop, Math.max(margin, vh - 240)),
      left: clampedLeft,
      width,
      maxHeight,
    });
  }, [anchorRef]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const unregister = registerOverlay({
      id: overlayId,
      modal: false,
      onEscape: () => {
        onCloseRef.current?.();
        anchorRef?.current?.focus?.();
      },
    });

    focusFirstInContainer(panelRef.current);

    const handlePointerDown = (e) => {
      if (!isTopmostOverlay(overlayId)) return;
      const target = e.target;
      if (panelRef.current?.contains(target)) return;
      if (anchorRef?.current?.contains(target)) return;
      onCloseRef.current?.();
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    return () => {
      unregister();
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [open, overlayId, anchorRef]);

  if (!open) return null;

  const panel = (
    <div
      ref={panelRef}
      tabIndex={-1}
      id="workspace-notifications-panel"
      role="dialog"
      aria-label="Workspace notifications"
      className="notif-popover"
      style={{
        position: 'fixed',
        top: coords.top,
        left: coords.left,
        width: coords.width,
        maxHeight: coords.maxHeight,
        zIndex: 95,
      }}
    >
      <div className="notif-popover__header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontSize: 14.5 }}>Notifications</strong>
          {unreadCount > 0 && (
            <span className="chip chip-violet" style={{ padding: '2px 8px', fontSize: 11 }}>
              {unreadCount} unread
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {unreadCount > 0 && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={onMarkAllRead}
              disabled={markingAll}
              style={{ fontSize: 11.5, padding: '4px 9px' }}
            >
              <CheckCheck size={13} /> {markingAll ? 'Marking...' : 'Mark all read'}
            </button>
          )}
          <button
            type="button"
            className="btn btn-icon btn-sm"
            onClick={() => {
              onClose();
              anchorRef?.current?.focus?.();
            }}
            aria-label="Close notifications"
            style={{ width: 28, height: 28 }}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="notif-popover__body">
        {loading && notifications.length === 0 ? (
          <div className="notif-state-box" role="status">
            <RefreshCw size={18} style={{ color: 'var(--accent-cyan)' }} />
            <span>Loading notifications...</span>
          </div>
        ) : error ? (
          <div className="notif-state-box" role="alert">
            <AlertCircle size={18} style={{ color: 'var(--status-danger)' }} />
            <span>{error}</span>
            <button type="button" className="btn btn-sm" onClick={onRetry}>
              <RefreshCw size={13} /> Retry
            </button>
          </div>
        ) : notifications.length === 0 ? (
          <div className="notif-state-box">
            <BellOff size={20} style={{ color: 'var(--text-muted)' }} />
            <span>You&apos;re all caught up — no notifications yet.</span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {totalCount > notifications.length && (
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '0 2px 4px' }}>
                Showing latest {notifications.length} of {totalCount} notifications
                {unreadCount > 0 ? ` (${unreadCount} unread total)` : ''}
              </div>
            )}
            {notifications.map((n) => {
              const isUnread = !n.readAt;
              return (
                <div
                  key={n._id}
                  className={`notif-item ${isUnread ? 'notif-item--unread' : ''}`}
                >
                  <button
                    type="button"
                    className="notif-item__trigger"
                    onClick={() => onSelectNotification(n)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        {isUnread && <span className="notif-dot" aria-label="Unread" />}
                        <span
                          style={{
                            fontSize: 12.5,
                            fontWeight: isUnread ? 700 : 600,
                            color: 'var(--text-primary)',
                            textAlign: 'left',
                          }}
                        >
                          {n.title}
                        </span>
                      </span>
                      <ArrowUpRight size={13} style={{ flexShrink: 0, color: 'var(--accent-cyan)' }} />
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4, textAlign: 'left', lineHeight: 1.45 }}>
                      {n.message}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, fontSize: 11, color: 'var(--text-muted)' }}>
                      <span>{n.resourceType || 'Workspace'}</span>
                      <span>{formatRelativeTime(n.createdAt)}</span>
                    </div>
                  </button>
                  {isUnread && (
                    <div style={{ marginTop: 6, display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="notif-mark-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMarkRead(n._id);
                        }}
                      >
                        <Check size={12} /> Mark read
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(panel, document.body);
}
