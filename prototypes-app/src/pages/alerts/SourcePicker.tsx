import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Icon } from '@ds/icons/Icon';
import { Tag } from '@ds/components/Tag/Tag';
import { Button } from '@ds/components/Button/Button';
import { Select } from './controls';
import { MAX_WATCH, WATCH, WATCH_IDS } from './data';
import type { SourceFilter, WatchId } from './data';

interface SourcePickerProps {
  sources: SourceFilter[];
  /** Shown under the labels once the user has opened the list and left without picking. */
  error?: string;
  onTouch?: () => void;
  onChange: (next: SourceFilter[]) => void;
}

type Entry = { kind: 'all' } | { kind: 'item'; value: string };

interface RowProps {
  index: number;
  type: WatchId;
  /** null = type chosen but nothing picked yet. Empty array = all of that type. */
  values: string[] | null;
  /** Types already used by the other rows. */
  taken: WatchId[];
  removable: boolean;
  error?: string;
  onTouch?: () => void;
  onType: (t: WatchId) => void;
  onValues: (v: string[] | null) => void;
  onRemove: () => void;
}

/** One filter row: a source type, then "All" or specific values of that type. */
const SourceRow = ({ index, type, values, taken, removable, error = '', onTouch, onType, onValues, onRemove }: RowProps) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const typeId = index === 0 ? 'watchType' : `watchType-${index}`;
  const valuesId = index === 0 ? 'watchValues' : `watchValues-${index}`;

  const w = WATCH[type];
  const isAll = values !== null && values.length === 0;
  const picked = values ?? [];
  const full = picked.length >= MAX_WATCH;

  const close = (refocus: boolean) => {
    onTouch?.();
    setOpen(false);
    setQuery('');
    if (refocus) fieldRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) close(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  useEffect(() => {
    if (open) searchRef.current?.focus();
  }, [open]);

  const q = query.trim().toLowerCase();
  const entries: Entry[] = [
    ...(q === '' ? [{ kind: 'all' } as Entry] : []),
    ...w.items.filter((v) => !picked.includes(v) && v.toLowerCase().includes(q)).map((value) => ({ kind: 'item', value }) as Entry),
  ];
  const activeIndex = Math.min(active, Math.max(entries.length - 1, 0));

  const choose = (e: Entry) => {
    if (e.kind === 'all') onValues([]);
    else if (!full) onValues([...picked, e.value]);
    else return;
    setActive(0);
    close(true);
  };

  const removeValue = (value: string) => {
    const left = picked.filter((v) => v !== value);
    onValues(left.length > 0 ? left : null);
  };

  const onFieldKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
    }
  };

  const onSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(Math.min(entries.length - 1, activeIndex + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(Math.max(0, activeIndex - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (entries[activeIndex]) choose(entries[activeIndex]);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      close(true);
    }
  };

  const fieldText = isAll ? `All ${w.plural}` : picked.length > 0 ? `${picked.length} selected (max ${MAX_WATCH})` : `Select ${w.plural}`;

  return (
    <div className="al-srcrow">
      <div className="al-srcrow__head">
        <label className="al-label" htmlFor={typeId}>
          {index === 0 ? 'Source' : 'Also include'}
        </label>
        {removable && (
          <button type="button" className="al-link" onClick={onRemove}>
            Remove
          </button>
        )}
      </div>
      <Select
        id={typeId}
        value={type}
        options={WATCH_IDS.filter((k) => k === type || !taken.includes(k)).map((k) => ({ value: k, label: WATCH[k].label }))}
        onChange={(v) => {
          onType(v as WatchId);
          setOpen(false);
          setQuery('');
        }}
      />
      <div className="al-select" ref={wrapRef}>
        <div
          id={valuesId}
          ref={fieldRef}
          className={`al-input al-multi${open ? ' is-open' : ''}${error ? ' is-error' : ''}`}
          role="combobox"
          aria-label={w.label}
          tabIndex={0}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-invalid={error ? true : undefined}
          aria-controls={listId}
          onClick={() => (open ? close(false) : setOpen(true))}
          onKeyDown={onFieldKeyDown}
        >
          <div className="al-multi__tags">
            <span className={isAll || picked.length > 0 ? 'al-multi__all' : 'al-multi__placeholder'}>{fieldText}</span>
          </div>
          <span className="al-multi__chevron">
            <Icon name="navigate/chevron-down-gen2" />
          </span>
        </div>
        {open && (
          <div className="al-select__menu al-multi__menu">
            <div className="al-multi__search">
              <input
                ref={searchRef}
                type="text"
                className="al-multi__search-input"
                value={query}
                placeholder={`Search ${w.plural}`}
                aria-label={`Search ${w.plural}`}
                autoComplete="off"
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onSearchKeyDown}
              />
            </div>
            <ul className="al-multi__list" role="listbox" id={listId} aria-multiselectable="true">
              {entries.map((e, i) => (
                <li
                  key={e.kind === 'all' ? '__all' : e.value}
                  role="option"
                  aria-selected={e.kind === 'all' && isAll}
                  aria-disabled={e.kind === 'item' && full}
                  className={`al-select__option al-multi__option${e.kind === 'all' ? ' al-multi__option--all' : ''}${i === activeIndex ? ' is-active' : ''}${e.kind === 'item' && full ? ' is-disabled' : ''}`}
                  onMouseDown={(ev) => ev.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(e)}
                >
                  {e.kind === 'all' ? `All ${w.plural}` : e.value}
                </li>
              ))}
              {entries.length === 0 && (
                <li className="al-multi__empty" role="presentation">
                  {q === '' ? `No more ${w.plural}` : `No ${w.plural} match “${query.trim()}”`}
                </li>
              )}
              {full && (
                <li className="al-multi__empty" role="presentation">
                  Limit of {MAX_WATCH} {w.plural} reached
                </li>
              )}
            </ul>
          </div>
        )}
      </div>
      {values !== null && (
        <div className="al-chips">
          {isAll ? (
            <Tag onRemove={() => onValues(null)}>All {w.plural}</Tag>
          ) : (
            picked.map((v) => (
              <Tag key={v} onRemove={() => removeValue(v)}>
                {v}
              </Tag>
            ))
          )}
        </div>
      )}
      {error && (
        <p className="al-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
};

interface Row {
  key: number;
  type: WatchId;
  values: string[] | null;
}

/** Filter picker: one row per source type, each with its own type and values. "Add filter" adds another row. */
export const SourcePicker = ({ sources, error = '', onTouch, onChange }: SourcePickerProps) => {
  const nextKey = useRef(1);
  const [rows, setRows] = useState<Row[]>(() =>
    sources.length > 0
      ? sources.map((s) => ({ key: nextKey.current++, type: s.type, values: s.values }))
      : [{ key: nextKey.current++, type: WATCH_IDS[0], values: null }],
  );

  const commit = (next: Row[]) => {
    setRows(next);
    onChange(next.filter((r) => r.values !== null).map((r) => ({ type: r.type, values: r.values as string[] })));
  };
  const patch = (key: number, p: Partial<Row>) => commit(rows.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const unused = WATCH_IDS.filter((t) => !rows.some((r) => r.type === t));

  return (
    <div className="al-sources">
      {rows.map((r, i) => (
        <SourceRow
          key={r.key}
          index={i}
          type={r.type}
          values={r.values}
          taken={rows.filter((x) => x.key !== r.key).map((x) => x.type)}
          removable={rows.length > 1}
          error={i === 0 ? error : ''}
          onTouch={onTouch}
          onType={(t) => patch(r.key, { type: t, values: null })}
          onValues={(v) => patch(r.key, { values: v })}
          onRemove={() => commit(rows.filter((x) => x.key !== r.key))}
        />
      ))}
      {unused.length > 0 && (
        <div>
          <Button
            hierarchy="tertiary"
            size="small"
            iconPosition="leading"
            icon={<span aria-hidden="true">+</span>}
            onClick={() => commit([...rows, { key: nextKey.current++, type: unused[0], values: null }])}
          >
            Add filter
          </Button>
        </div>
      )}
    </div>
  );
};
