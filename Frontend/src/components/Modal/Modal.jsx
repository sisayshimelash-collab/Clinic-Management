import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../Icon/Icon.jsx';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const SIZES = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-2xl' };

// `bare` drops the white panel (used by the ID card dialog, where the card itself is the panel).
export default function Modal({ open, onClose, title, children, size = 'md', bare = false }) {
  const panelRef = useRef(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    const panel = panelRef.current;
    // A form can mark the field to start in with data-autofocus; otherwise the first control gets focus.
    const first = panel?.querySelector('[data-autofocus]') || panel?.querySelector(FOCUSABLE);
    (first || panel)?.focus();

    function onKey(e) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const items = [...panel.querySelectorAll(FOCUSABLE)];
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstItem) {
        e.preventDefault();
        lastItem.focus();
      } else if (!e.shiftKey && document.activeElement === lastItem) {
        e.preventDefault();
        firstItem.focus();
      }
    }

    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener && typeof opener.focus === 'function') opener.focus();
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className="modal-root fixed inset-0 z-[75]">
      <div className="no-print absolute inset-0 bg-slate-900/60" onClick={() => onCloseRef.current?.()} data-testid="modal-backdrop" />
      <div className="pointer-events-none absolute inset-0 grid place-items-center p-4">
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className={`modal-panel pointer-events-auto w-full ${SIZES[size] || SIZES.md} animate-pop ${
            bare ? '' : 'rounded-2xl bg-white p-5 shadow-2xl'
          }`}
        >
          <div className={`no-print mb-4 flex items-center justify-between ${bare ? 'text-white' : ''}`}>
            <h3 id={titleId} className="text-lg font-bold">{title}</h3>
            <button
              type="button"
              onClick={() => onCloseRef.current?.()}
              aria-label="Close"
              className={`grid h-9 w-9 place-items-center rounded-lg ${
                bare ? 'text-white hover:bg-white/10' : 'text-slate-500 hover:bg-slate-100'
              }`}
            >
              <Icon name="x" />
            </button>
          </div>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
