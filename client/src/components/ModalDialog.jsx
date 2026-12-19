import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import {
  focusFirstInContainer,
  registerOverlay,
  trapFocusKeyDown,
} from '../utils/overlayStack';

/**
 * Accessible glassmorphism modal dialog rendered via React portal
 * with shared Escape stacking, Tab focus trapping, inert root management,
 * backdrop click dismissal, and focus restoration.
 */
export function ModalDialog({
  open,
  onClose,
  title,
  icon = null,
  maxWidth = 560,
  children,
}) {
  const titleId = useId();
  const overlayId = useId();
  const panelRef = useRef(null);
  const prevFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement;

    const unregister = registerOverlay({
      id: overlayId,
      modal: true,
      onEscape: () => onCloseRef.current?.(),
    });

    focusFirstInContainer(panelRef.current);

    const handleTab = (e) => {
      trapFocusKeyDown(e, panelRef.current, overlayId);
    };
    document.addEventListener('keydown', handleTab);

    return () => {
      document.removeEventListener('keydown', handleTab);
      unregister();
      if (prevFocusRef.current && typeof prevFocusRef.current.focus === 'function') {
        prevFocusRef.current.focus();
      }
    };
  }, [open, overlayId]);

  if (!open) return null;

  return createPortal(
    <div className="overlay-center" onClick={onClose}>
      <div
        ref={panelRef}
        tabIndex={-1}
        className="modal-panel"
        style={{ maxWidth }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            {icon}
            <h2 id={titleId} style={{ margin: 0, fontSize: 18, lineHeight: 1.3 }}>
              {title}
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-icon btn-sm"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}
