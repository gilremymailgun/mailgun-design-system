import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Button } from '@ds/components/Button/Button';
import { Icon } from '@ds/icons/Icon';
import { typeById } from './data';
import type { Alert } from './data';

/* "Used by" control: a link that opens a dropdown of alerts with checkboxes, search,
   select all / clear and Apply / Cancel. Checked = the alert uses this group. */

interface Props {
  alerts: Alert[];
  /** Ids of alerts that use the group. */
  value: string[];
  /** Name of the group each alert currently belongs to (shown for alerts in another group). */
  groupName: (alert: Alert) => string;
  /** Alerts that cannot be unchecked (the Default group keeps its alerts until they are moved elsewhere). */
  locked?: (alert: Alert) => boolean;
  /** Explains why a checkbox is disabled, in a tooltip on hover and keyboard focus. */
  lockedReason?: string;
  onApply: (ids: string[]) => void;
  /** Inline form for list rows: the whole trigger reads "Used by 3 alerts". */
  compact?: boolean;
}

export const AlertPicker = ({ alerts, value, groupName, locked, lockedReason, onApply, compact }: Props) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>(value);
  const [query, setQuery] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const tipId = useId();
  const [tip, setTip] = useState<{ x: number; y: number; above: boolean } | null>(null);
  // Anchored to the checkbox: the arrow points at its centre. Below by default so it never covers the search box.
  const showTip = (row: HTMLElement) => {
    const box = row.querySelector('input');
    const r = (box ?? row).getBoundingClientRect();
    const above = r.bottom + 100 > window.innerHeight;
    setTip({ x: r.left + r.width / 2 - 11.5, y: above ? r.top : r.bottom, above });
  };
  const searchRef = useRef<HTMLInputElement>(null);
  const panelId = useId();

  const close = () => setOpen(false);
  const openMenu = () => {
    setDraft(value);
    setQuery('');
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? alerts.filter((a) => a.name.toLowerCase().includes(q) || typeById(a.typeId).name.toLowerCase().includes(q)) : alerts;
  }, [alerts, query]);

  const toggle = (id: string) => setDraft((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));
  const selectAll = () => setDraft((d) => Array.from(new Set([...d, ...visible.map((a) => a.id)])));
  const clear = () => setDraft((d) => d.filter((id) => alerts.some((a) => a.id === id && locked?.(a))));

  const count = `${value.length} ${value.length <= 1 ? 'alert' : 'alerts'}`;
  const label = compact ? `Used by ${count}` : value.length === 0 ? 'No alerts' : count;

  return (
    <div className={`al-picker${compact ? ' al-picker--compact' : ''}`} ref={ref}>
      {!compact && (
        <>
          <span className="al-picker__label">Used by:</span>{' '}
        </>
      )}
      <button type="button" className="al-link al-picker__trigger" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => (open ? close() : openMenu())}>
        {compact ? (
          <>
            <span className="al-picker__used">Used by</span> <span>{count}</span>
            <Icon name={open ? 'navigate/chevron-up-gen2' : 'navigate/chevron-down-gen2'} />
          </>
        ) : (
          <>
            {label}
            <Icon name={open ? 'navigate/chevron-up-gen2' : 'navigate/chevron-down-gen2'} />
          </>
        )}
      </button>
      {open && (
        <div className="al-picker__panel" id={panelId} role="dialog" aria-label="Alerts using this group">
          <input ref={searchRef} className="al-picker__search" type="search" placeholder="Search…" aria-label="Search alerts" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="al-picker__bulk">
            <button type="button" className="al-link" onClick={selectAll}>
              select all
            </button>
            <span aria-hidden="true">/</span>
            <button type="button" className="al-link" onClick={clear}>
              clear
            </button>
          </div>
          <ul className="al-picker__list">
            {visible.length === 0 && <li className="al-picker__empty">{alerts.length === 0 ? 'You haven’t created any alert' : 'No alerts match.'}</li>}
            {visible.map((a) => {
              const checked = draft.includes(a.id);
              const isLocked = !!locked?.(a);
              return (
                <li key={a.id}>
                  <label
                    className="al-picker__item"
                    data-locked={isLocked || undefined}
                    tabIndex={isLocked ? 0 : undefined}
                    aria-describedby={isLocked && tip ? tipId : undefined}
                    onMouseEnter={isLocked ? (e) => showTip(e.currentTarget) : undefined}
                    onMouseLeave={isLocked ? () => setTip(null) : undefined}
                    onFocus={isLocked ? (e) => showTip(e.currentTarget) : undefined}
                    onBlur={isLocked ? () => setTip(null) : undefined}
                  >
                    <input type="checkbox" checked={checked} disabled={isLocked} onChange={() => toggle(a.id)} />
                    <span className="al-picker__text">
                      <span className="al-picker__name">{a.name}</span>
                      <span className="al-picker__meta">
                        {typeById(a.typeId).name}
                        {!checked || !isLocked ? ` · ${value.includes(a.id) ? 'In this group' : `Now in ${groupName(a)}`}` : ''}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          {tip && lockedReason && (
            <div id={tipId} role="tooltip" className="al-tip" data-above={tip.above || undefined} style={{ left: tip.x, top: tip.y }}>
              {lockedReason}
            </div>
          )}
          <div className="al-picker__foot">
            <Button hierarchy="tertiary" size="small" onClick={close}>
              Cancel
            </Button>
            <Button
              hierarchy="primary"
              size="small"
              onClick={() => {
                onApply(draft);
                close();
              }}
            >
              Apply
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
