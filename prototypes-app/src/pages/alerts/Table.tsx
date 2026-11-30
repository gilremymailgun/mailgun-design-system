import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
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
  filters?: { active: number; panel: ReactNode };
  /** Buttons on the opposite side of the search, e.g. the page CTAs. */
  toolbarActions?: ReactNode;
  action?: ReactNode;
  footer?: ReactNode;
  empty?: ReactNode;
}

export const Table = <T,>({ columns, rows, rowKey, rowActions, rowLabel, title, description, search, filters, toolbarActions, action, footer, empty }: TableProps<T>) => {
  const [sort, setSort] = useState<{ id: string; dir: 'asc' | 'desc' } | null>(null);
  const col = columns.find((c) => c.id === sort?.id);
  const sorted =
    col?.sortValue && sort
      ? [...rows].sort((a, b) => (col.sortValue!(a) < col.sortValue!(b) ? -1 : col.sortValue!(a) > col.sortValue!(b) ? 1 : 0) * (sort.dir === 'asc' ? 1 : -1))
      : rows;

  const toggleSort = (id: string) =>
    setSort((s) => (s?.id === id ? (s.dir === 'asc' ? { id, dir: 'desc' } : null) : { id, dir: 'asc' }));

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
              {toolbarActions && <div className="tbl__toolbar-actions">{toolbarActions}</div>}
            </div>
          )}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="tbl__empty">{empty}</div>
      ) : (
        <div className="tbl__scroll">
          <table className="tbl__table">
            <thead>
              <tr>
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
                <tr key={rowKey(row)}>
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
    <div className="tbl__menu" ref={ref}>
      <button type="button" className="tbl__kebab" aria-label={`Actions for ${label}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="navigate/more-actions-gen2" />
      </button>
      {open && (
        <ul className="al-select__menu tbl__menu-list" role="menu">
          {actions.map((a) => (
            <li
              key={a.label}
              role="menuitem"
              tabIndex={0}
              className="al-select__option"
              onClick={() => {
                setOpen(false);
                a.onSelect(row);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  setOpen(false);
                  a.onSelect(row);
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
