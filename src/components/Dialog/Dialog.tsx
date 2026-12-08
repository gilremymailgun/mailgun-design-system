import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import './Dialog.css';

export interface DialogProps {
  /** Centered in the header. */
  title: string;
  /** Body content. */
  children: React.ReactNode;
  /** Buttons on the right of the footer, e.g. a tertiary Cancel and a primary or destructive action. */
  actions: React.ReactNode;
  /** Optional button on the left of the footer. */
  leftAction?: React.ReactNode;
  /** Called by the close icon, the Escape key and a click on the scrim. */
  onClose: () => void;
  className?: string;
}

/** Modal "Dialog overlay" from the design system: grey header with a centered title and close icon, body, footer, on a scrim. */
export const Dialog = ({ title, children, actions, leftAction, onClose, className }: DialogProps) => {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    // Focus the first footer action (the safe one) so Enter never confirms by accident.
    ref.current?.querySelector<HTMLElement>('.mg-dialog__footer button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
      if (e.key === 'Tab' && ref.current) {
        const items = ref.current.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      previous?.focus?.();
    };
  }, [onClose]);

  return createPortal(
    <div className="mg-dialog__scrim" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`mg-dialog${className ? ` ${className}` : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="mg-dialog__header">
          <h2 className="mg-dialog__title" id={titleId}>{title}</h2>
          <button type="button" className="mg-dialog__close" onClick={onClose} aria-label="Close">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M4 4l12 12M16 4L4 16" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
            </svg>
          </button>
        </header>
        <div className="mg-dialog__body">{children}</div>
        <footer className="mg-dialog__footer">
          {leftAction && <div className="mg-dialog__left">{leftAction}</div>}
          <div className="mg-dialog__actions">{actions}</div>
        </footer>
      </div>
    </div>,
    document.body,
  );
};

export default Dialog;
