import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@ds/components/Button/Button';
import { Icon } from '@ds/icons/Icon';

/* Table component, following the Figma "Table component" (node 4152:52628): bordered shell,
   optional tools bar (title, description, search, filters, action), sortable header, 24px cells,
   row actions, and a pagination slot. Promote into src/components when ready. */

export interface TableColumn<T> {
  id: string;
  header: string;
  /** Renders the cell. `primary` makes it the link-style first column. */
  cell: (row: T) => ReactNode;
  sortValue?: (row: T) => string;
  align?: 'start' | 'end';
  width?: number;
}

export interface RowAction<T> {
  label: string;
  onSelect: (row: T) => void;
}

export interface BulkAction {
  label: string;
  /** Receives the keys of the selected rows. */
  onSelect: (keys: string[]) => void;
  /** Keep the rows selected after the action, e.g. when it opens a confirmation the user may cancel. */
  keepSelection?: boolean;
}

interface TableProps<T> {
  columns: TableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  rowActions?: (row: T) => RowAction<T>[];
  rowLabel?: (row: T) => string;
  title?: string;
  description?: string;
  search?: { value: string; placeholder: string; onChange: (v: string) => void };
  /** Filters button with a popover panel. `active` is the number of filters applied. */
  filters?: { active: number; panel: ReactNode; /** Applied filters, shown as removable pills under the search row. */ chips?: ReactNode };
  /** Adds a checkbox column (select all in the header) and an Actions button next to Filters. */
  bulkActions?: BulkAction[];
  /** Buttons on the opposite side of the search, e.g. the page CTAs. */
  toolbarActions?: ReactNode;
  action?: ReactNode;
  footer?: ReactNode;
  empty?: ReactNode;
}

export const Table = <T,>({ columns, rows, rowKey, rowActions, rowLabel, title, description, search, filters, bulkActions, toolbarActions, action, footer, empty }: TableProps<T>) => {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState<{ id: string; dir: 'asc' | 'desc' } | null>(null);
  const col = columns.find((c) => c.id === sort?.id);
  const sorted =
    col?.sortValue && sort
      ? [...rows].sort((a, b) => (col.sortValue!(a) < col.sortValue!(b) ? -1 : col.sortValue!(a) > col.sortValue!(b) ? 1 : 0) * (sort.dir === 'asc' ? 1 : -1))
      : rows;

  const toggleSort = (id: string) =>
    setSort((s) => (s?.id === id ? (s.dir === 'asc' ? { id, dir: 'desc' } : null) : { id, dir: 'asc' }));

  // Only rows on the current page count as selected.
  const visibleKeys = rows.map(rowKey);
  const selectedKeys = visibleKeys.filter((k) => selected.has(k));
  const allSelected = visibleKeys.length > 0 && selectedKeys.length === visibleKeys.length;
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(visibleKeys));
  const toggleRow = (k: string) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (!next.delete(k)) next.add(k);
      return next;
    });

  const hasTools = Boolean(title || description || search || filters || toolbarActions || action);

  return (
    <div className="tbl">
      {hasTools && (
        <div className="tbl__tools">
          {(title || description || action) && (
            <div className="tbl__titlerow">
              <div className="tbl__titles">
                {title && <h2 className="tbl__title">{title}</h2>}
                {description && <p className="tbl__desc">{description}</p>}
              </div>
              {action}
            </div>
          )}
          {(search || filters || toolbarActions) && (
            <div className="tbl__filters">
              {search && (
                <div className="tbl__search">
                  <Icon name="ui/search-gen2" />
                  <input type="text" value={search.value} placeholder={search.placeholder} aria-label={search.placeholder} onChange={(e) => search.onChange(e.target.value)} />
                </div>
              )}
              {filters && <FiltersButton active={filters.active}>{filters.panel}</FiltersButton>}
              {bulkActions && (
                <BulkActionsButton
                  actions={bulkActions}
                  count={selectedKeys.length}
                  onSelect={(a) => {
                    a.onSelect(selectedKeys);
                    if (!a.keepSelection) setSelected(new Set());
                  }}
                />
              )}
              {toolbarActions && <div className="tbl__toolbar-actions">{toolbarActions}</div>}
            </div>
          )}
          {filters?.chips && <div className="tbl__chips">{filters.chips}</div>}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="tbl__empty">{empty}</div>
      ) : (
        <div className="tbl__scroll">
          <table className="tbl__table">
            <thead>
              <tr>
                {bulkActions && (
                  <th scope="col" className="tbl__th tbl__th--check">
                    <Checkbox label="Select all alerts" checked={allSelected} indeterminate={selectedKeys.length > 0 && !allSelected} onChange={toggleAll} />
                  </th>
                )}
                {columns.map((c, i) => {
                  const dir = sort?.id === c.id ? sort.dir : undefined;
                  return (
                    <th
                      key={c.id}
                      scope="col"
                      className={`tbl__th${i === 0 ? ' is-first' : ''}${c.align === 'end' ? ' is-end' : ''}`}
                      style={c.width ? { width: c.width } : undefined}
                      aria-sort={dir ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    >
                      {c.sortValue ? (
                        <button type="button" className="tbl__sort" onClick={() => toggleSort(c.id)}>
                          {c.header}
                          <Icon name={dir === 'asc' ? 'arrows/arrow-up-gen1' : dir === 'desc' ? 'arrows/arrow-down-gen1' : 'arrows/sort-arrow-double-gen1'} size={14} />
                        </button>
                      ) : (
                        c.header
                      )}
                    </th>
                  );
                })}
                {rowActions && <th scope="col" className="tbl__th tbl__th--actions" aria-label="Actions" />}
              </tr>
            </thead>
            <tbody>
              {sorted.map((row) => (
                <tr key={rowKey(row)} data-selected={selected.has(rowKey(row)) || undefined}>
                  {bulkActions && (
                    <td className="tbl__td tbl__td--check">
                      <Checkbox label={`Select ${rowLabel ? rowLabel(row) : 'row'}`} checked={selected.has(rowKey(row))} onChange={() => toggleRow(rowKey(row))} />
                    </td>
                  )}
                  {columns.map((c, i) => (
                    <td key={c.id} className={`tbl__td${i === 0 ? ' is-primary' : ''}${c.align === 'end' ? ' is-end' : ''}`}>
                      {c.cell(row)}
                    </td>
                  ))}
                  {rowActions && (
                    <td className="tbl__td tbl__td--actions">
                      <RowMenu label={rowLabel ? rowLabel(row) : 'row'} actions={rowActions(row)} row={row} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {footer && <div className="tbl__footer">{footer}</div>}
    </div>
  );
};

const RowMenu = <T,>({ label, actions, row }: { label: string; actions: RowAction<T>[]; row: T }) => {
  const [pos, setPos] = useState<CSSProperties | null>(null);
  const open = pos !== null;
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const close = () => setPos(null);
  // The list is portalled to <body> and fixed-positioned so the table's scroll area cannot clip it.
  const toggle = () => {
    if (open) return close();
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const height = actions.length * 38 + 10;
    const right = window.innerWidth - r.right;
    setPos(r.bottom + 4 + height > window.innerHeight ? { bottom: window.innerHeight - r.top + 4, right } : { top: r.bottom + 4, right });
  };
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !listRef.current?.contains(t)) close();
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [open]);
  return (
    <div className="tbl__menu" ref={ref}>
      <button type="button" className="tbl__kebab" aria-label={`Actions for ${label}`} aria-haspopup="menu" aria-expanded={open} onClick={toggle}>
        <Icon name="navigate/more-actions-gen2" />
      </button>
      {pos && createPortal(
        <ul className="al-select__menu tbl__menu-list" role="menu" ref={listRef} style={pos}>
          {actions.map((a) => (
            <li
              key={a.label}
              role="menuitem"
              tabIndex={0}
              className="al-select__option"
              onClick={() => {
                close();
                a.onSelect(row);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  close();
                  a.onSelect(row);
                }
              }}
            >
              {a.label}
            </li>
          ))}
        </ul>,
        document.body,
      )}
    </div>
  );
};

const FiltersButton = ({ active, children }: { active: number; children: ReactNode }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div className="tbl__filterwrap" ref={ref}>
      <Button hierarchy="secondary" iconPosition="leading" icon={<Icon name="ui/filter-b-gen2" />} onClick={() => setOpen((o) => !o)}>
        {active > 0 ? `Filters (${active})` : 'Filters'}
      </Button>
      {open && (
        <div className="tbl__filterpanel" role="dialog" aria-label="Filters">
          {children}
        </div>
      )}
    </div>
  );
};

const Checkbox = ({ label, checked, indeterminate, onChange }: { label: string; checked: boolean; indeterminate?: boolean; onChange: () => void }) => (
  <input
    type="checkbox"
    className="tbl__check"
    aria-label={label}
    checked={checked}
    ref={(el) => {
      if (el) el.indeterminate = Boolean(indeterminate);
    }}
    onChange={onChange}
  />
);

/** Actions menu for the selected rows. Disabled until at least one row is selected. */
const BulkActionsButton = ({ actions, count, onSelect }: { actions: BulkAction[]; count: number; onSelect: (a: BulkAction) => void }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const disabled = count === 0;
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);
  return (
    <div className="tbl__filterwrap" ref={ref}>
      <Button hierarchy="secondary" iconPosition="trailing" icon={<Icon name="navigate/chevron-down-gen2" />} disabled={disabled} onClick={() => setOpen((o) => !o)}>
        Actions
      </Button>
      {open && (
        <ul className="al-select__menu tbl__bulk-list" role="menu" aria-label={`Actions for ${count} selected`}>
          {actions.map((a) => (
            <li
              key={a.label}
              role="menuitem"
              tabIndex={0}
              className="al-select__option"
              onClick={() => {
                setOpen(false);
                onSelect(a);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  setOpen(false);
                  onSelect(a);
                }
              }}
            >
              {a.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
