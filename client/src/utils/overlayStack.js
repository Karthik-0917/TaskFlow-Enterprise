const overlayStack = [];
let modalInertCount = 0;
let keyListenerAttached = false;

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function handleGlobalKeyDown(e) {
  if (e.key !== 'Escape' || overlayStack.length === 0) return;
  const topmost = overlayStack[overlayStack.length - 1];
  if (topmost?.onEscape) {
    e.preventDefault();
    e.stopPropagation();
    topmost.onEscape();
  }
}

function syncKeyListener() {
  if (overlayStack.length > 0 && !keyListenerAttached) {
    document.addEventListener('keydown', handleGlobalKeyDown, true);
    keyListenerAttached = true;
  } else if (overlayStack.length === 0 && keyListenerAttached) {
    document.removeEventListener('keydown', handleGlobalKeyDown, true);
    keyListenerAttached = false;
  }
}

function applyRootInert(isInert) {
  const rootEl = document.getElementById('root');
  if (!rootEl) return;
  rootEl.inert = isInert;
  if (isInert) {
    rootEl.setAttribute('inert', '');
    rootEl.setAttribute('aria-hidden', 'true');
  } else {
    rootEl.removeAttribute('inert');
    rootEl.removeAttribute('aria-hidden');
  }
}

export function registerOverlay({ id, onEscape, modal = false }) {
  const existingIdx = overlayStack.findIndex((item) => item.id === id);
  if (existingIdx !== -1) {
    overlayStack.splice(existingIdx, 1);
  }
  overlayStack.push({ id, onEscape, modal });
  syncKeyListener();

  if (modal) {
    modalInertCount += 1;
    if (modalInertCount === 1) {
      applyRootInert(true);
    }
  }

  return () => {
    const idx = overlayStack.findIndex((item) => item.id === id);
    if (idx !== -1) {
      overlayStack.splice(idx, 1);
    }
    syncKeyListener();

    if (modal && modalInertCount > 0) {
      modalInertCount -= 1;
      if (modalInertCount === 0) {
        applyRootInert(false);
      }
    }
  };
}

export function isTopmostOverlay(id) {
  if (overlayStack.length === 0) return false;
  return overlayStack[overlayStack.length - 1].id === id;
}

export function getFocusableElements(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('hidden') && el.getAttribute('aria-hidden') !== 'true'
  );
}

export function focusFirstInContainer(container) {
  if (!container) return;
  const focusables = getFocusableElements(container);
  if (focusables.length > 0) {
    focusables[0].focus();
  } else {
    container.focus();
  }
}

export function trapFocusKeyDown(e, container, overlayId) {
  if (e.key !== 'Tab' || !container) return;
  if (overlayId && !isTopmostOverlay(overlayId)) return;

  const focusables = getFocusableElements(container);
  if (focusables.length === 0) {
    e.preventDefault();
    container.focus();
    return;
  }

  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;

  if (e.shiftKey) {
    if (!container.contains(active) || active === first || active === container) {
      e.preventDefault();
      last.focus();
    }
  } else if (!container.contains(active) || active === last) {
    e.preventDefault();
    first.focus();
  }
}
