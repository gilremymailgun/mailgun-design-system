import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Icon } from '@ds/icons/Icon';
import { Tag } from '@ds/components/Tag/Tag';
import { FormField, Select } from './controls';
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

/** Filter picker: choose a source type, then pick "All" or specific values from that type's list.
 *  Everything picked, across types, shows as removable labels underneath. */
export const SourcePicker = ({ sources, error = '', onTouch, onChange }: SourcePickerProps) => {
  const [type, setType] = useState<WatchId>('domain');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const w = WATCH[type];
  const row = sources.find((s) => s.type === type);
  const isAll = row !== undefined && row.values.length === 0;
  const picked = row?.values ?? [];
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

  const setRow = (values: string[]) =>
    onChange(row ? sources.map((s) => (s.type === type ? { ...s, values } : s)) : [...sources, { type, values }]);

  const choose = (e: Entry) => {
    if (e.kind === 'all') setRow([]);
    else if (!full) setRow([...picked, e.value]);
    else return;
    setActive(0);
    close(true);
  };

  const removeValue = (t: WatchId, value: string) => {
    const s = sources.find((x) => x.type === t);
    if (!s) return;
    if (s.values.length > 1) onChange(sources.map((x) => (x.type === t ? { ...x, values: x.values.filter((v) => v !== value) } : x)));
    else onChange(sources.filter((x) => x.type !== t));
  };
  const removeAll = (t: WatchId) => onChange(sources.filter((x) => x.type !== t));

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
  const multi = sources.length > 1;

  return (
    <div className="al-sources">
      <FormField label="Source" htmlFor="watchType">
        <Select
          id="watchType"
          value={type}
          options={WATCH_IDS.map((k) => ({ value: k, label: WATCH[k].label }))}
          onChange={(v) => {
            setType(v as WatchId);
            setOpen(false);
            setQuery('');
          }}
        />
      </FormField>
      <div className="al-select" ref={wrapRef}>
        <div
          id="watchValues"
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
      {sources.length > 0 && (
      <div className="al-source-groups">
        {sources.map((s) => {
          const sw = WATCH[s.type];
          return (
            <div className="al-source-group" key={s.type}>
              {multi && <span className="al-source-group__label">{sw.label}</span>}
              <div className="al-chips">
                {s.values.length === 0 ? (
                  <Tag onRemove={() => removeAll(s.type)}>All {sw.plural}</Tag>
                ) : (
                  s.values.map((v) => (
                    <Tag key={v} onRemove={() => removeValue(s.type, v)}>
                      {v}
                    </Tag>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
      )}
      {error && (
        <p className="al-error" role="alert">
          {error}
        </p>
      )}
      {multi && <p className="al-help">This alert monitors sources that match any of the above.</p>}
    </div>
  );
};
