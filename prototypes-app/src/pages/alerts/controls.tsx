import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { Icon } from '@ds/icons/Icon';
import { Tag } from '@ds/components/Tag/Tag';

/* Form controls the design system does not have yet (select with menu, radio group, switch,
   percent input). They follow the Figma input and radio specs and use design tokens, so they can
   be promoted into src/components when we add them progressively. */

/* ---------------- Label + help + error wrapper ---------------- */

interface FormFieldProps {
  label: string;
  htmlFor: string;
  error?: string;
  help?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Keep the label for screen readers only, when the surrounding heading and placeholder already say what the field is. */
  hideLabel?: boolean;
}

export const FormField = ({ label, htmlFor, error, help, children, className, hideLabel }: FormFieldProps) => (
  <div className={`al-field${className ? ` ${className}` : ''}`}>
    <label className={`al-label${hideLabel ? ' al-sr-only' : ''}`} htmlFor={htmlFor}>
      {label}
    </label>
    {children}
    {error && (
      <p className="al-error" id={`${htmlFor}-error`} role="alert">
        {error}
      </p>
    )}
    {help && !error && <p className="al-help">{help}</p>}
  </div>
);

/* ---------------- Text input ---------------- */

interface TextInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  error?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
}

export const TextInput = ({ id, value, onChange, onBlur, placeholder, error, disabled, autoFocus }: TextInputProps) => (
  <input
    id={id}
    className={`al-input${error ? ' is-error' : ''}`}
    type="text"
    autoComplete="off"
    value={value}
    placeholder={placeholder}
    disabled={disabled}
    autoFocus={autoFocus}
    aria-invalid={error ? true : undefined}
    aria-describedby={error ? `${id}-error` : undefined}
    onChange={(e) => onChange(e.target.value)}
    onBlur={onBlur}
  />
);

/* ---------------- Percent input ---------------- */

interface PercentInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: boolean;
  disabled?: boolean;
  label?: string;
}

export const PercentInput = ({ id, value, onChange, onBlur, error, disabled, label }: PercentInputProps) => (
  <div className={`al-unit${error ? ' is-error' : ''}${disabled ? ' is-disabled' : ''}`}>
    <input
      id={id}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={value}
      disabled={disabled}
      aria-label={label}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${id}-error` : undefined}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
    />
    <span aria-hidden="true">%</span>
  </div>
);

/* ---------------- Select (custom menu, not native) ---------------- */

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface SelectProps {
  id: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Extra class on the wrapper, e.g. to set a width. */
  className?: string;
}

export const Select = ({ id, value, options, onChange, placeholder = 'Choose', disabled, className }: SelectProps) => {
  const [open, setOpen] = useState(false);
  const selectedIndex = options.findIndex((o) => o.value === value);
  const [active, setActive] = useState(Math.max(selectedIndex, 0));
  const wrapRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const openMenu = () => {
    setActive(Math.max(selectedIndex, 0));
    setOpen(true);
  };
  const choose = (i: number) => {
    onChange(options[i].value);
    setOpen(false);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return openMenu();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((a) => (a + step + options.length) % options.length);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!open) openMenu();
      else choose(active);
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  const current = options[selectedIndex];

  return (
    <div className={`al-select${className ? ` ${className}` : ''}`} ref={wrapRef}>
      <button
        id={id}
        type="button"
        className={`al-input al-select__button${open ? ' is-open' : ''}`}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
      >
        <span className={current ? '' : 'al-select__placeholder'}>{current ? current.label : placeholder}</span>
        <Icon name="navigate/chevron-down-gen2" />
      </button>
      {open && (
        <ul className="al-select__menu" role="listbox" id={listId}>
          {options.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              className={`al-select__option${i === active ? ' is-active' : ''}${o.value === value ? ' is-selected' : ''}`}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(i)}
            >
              <span>{o.label}</span>
              {o.hint && <span className="al-select__hint">{o.hint}</span>}
              {o.value === value && <Icon name="navigate/check-small-gen2" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

/* ---------------- Multi select ---------------- */

interface MultiSelectProps {
  id: string;
  /** Accessible name; the field has no visible label. */
  label: string;
  /** Selected items. Empty means "All", which is the default. */
  values: string[];
  options: string[];
  /** Plain text shown while nothing is picked, and the row that returns to it, e.g. "All IP addresses". Omit when empty does not mean "all". */
  allLabel?: string;
  /** Plural noun for the search placeholder and empty messages. Defaults to allLabel without "All ". */
  noun?: string;
  /** For fields where empty means "none": muted text shown while nothing is picked, and no "All" row. */
  emptyText?: string;
  /** Shown after the pills once specific values are picked, to invite adding more. */
  placeholder?: string;
  max: number;
  onChange: (values: string[]) => void;
}

export const MultiSelect = ({ id, label, values, options, allLabel = '', noun: nounProp, emptyText, placeholder, max, onChange }: MultiSelectProps) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const noun = nounProp ?? allLabel.replace(/^All /, '');
  const noAll = emptyText !== undefined;

  const close = (refocus: boolean) => {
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
  const rows = options.filter((o) => !values.includes(o) && o.toLowerCase().includes(q));
  const full = values.length >= max;
  const hasValues = values.length > 0;
  const activeIndex = Math.min(active, Math.max(rows.length - 1, 0));

  const pick = (item: string) => {
    if (full) return;
    onChange([...values, item]);
    setActive(0);
    close(true);
  };
  const remove = (item: string) => onChange(values.filter((v) => v !== item));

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
      setActive(Math.min(rows.length - 1, activeIndex + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(Math.max(0, activeIndex - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (rows[activeIndex]) pick(rows[activeIndex]);
    } else if (e.key === 'Backspace' && query === '' && hasValues) {
      remove(values[values.length - 1]);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      close(true);
    }
  };

  return (
    <>
    <div className="al-select" ref={wrapRef}>
      <div
        id={id}
        ref={fieldRef}
        className={`al-input al-multi${open ? ' is-open' : ''}`}
        role="combobox"
        aria-label={label}
        tabIndex={0}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={(e) => !(e.target as HTMLElement).closest('.mg-tag__remove') && (open ? close(false) : setOpen(true))}
        onKeyDown={onFieldKeyDown}
      >
        <div className="al-multi__tags">
          {hasValues ? (
            values.map((v) => (
              <Tag key={v} onRemove={() => remove(v)}>
                {v}
              </Tag>
            ))
          ) : (
            <span className={noAll ? 'al-multi__placeholder' : 'al-multi__all'}>{noAll ? emptyText : allLabel}</span>
          )}
          {hasValues && placeholder && <span className="al-multi__placeholder">{placeholder}</span>}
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
              placeholder={`Search ${noun}`}
              aria-label={`Search ${noun}`}
              autoComplete="off"
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onSearchKeyDown}
            />
          </div>
          <ul className="al-multi__list" role="listbox" id={listId} aria-multiselectable="true">
            {hasValues && q === '' && !noAll && (
              <li
                role="option"
                aria-selected={false}
                className="al-select__option al-multi__option al-multi__option--all"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange([]);
                  close(true);
                }}
              >
                {allLabel}
              </li>
            )}
            {rows.map((o, i) => (
              <li
                key={o}
                role="option"
                aria-selected={false}
                aria-disabled={full}
                className={`al-select__option al-multi__option${i === activeIndex ? ' is-active' : ''}${full ? ' is-disabled' : ''}`}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(o)}
              >
                {o}
              </li>
            ))}
            {rows.length === 0 && (
              <li className="al-multi__empty" role="presentation">
                {q === '' ? `No more ${noun}` : `No ${noun} match “${query.trim()}”`}
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
    {hasValues && (
      <div className="al-multi__meta">
        <span>{noAll ? `${values.length} selected` : `${values.length} selected (max ${max})`}</span>
        <button type="button" className="al-link" onClick={() => onChange([])}>
          Clear
        </button>
      </div>
    )}
    </>
  );
};

/* ---------------- Radio group ---------------- */

interface RadioGroupProps {
  name: string;
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}

export const RadioGroup = ({ name, label, value, options, onChange }: RadioGroupProps) => (
  <div role="radiogroup" aria-label={label} className="al-radios">
    {options.map((o) => (
      <label key={o.value} className="al-radio">
        <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
        <span className="al-radio__dot" aria-hidden="true" />
        <span>{o.label}</span>
      </label>
    ))}
  </div>
);

/* ---------------- Switch ---------------- */

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  /** Hides the visible label; keeps it for assistive tech. */
  hideLabel?: boolean;
}

export const Switch = ({ checked, onChange, label, hideLabel }: SwitchProps) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={hideLabel ? label : undefined}
    className={`al-switch${checked ? ' is-on' : ''}`}
    onClick={() => onChange(!checked)}
  >
    <span className="al-switch__track" aria-hidden="true">
      <span className="al-switch__thumb" />
    </span>
    {!hideLabel && <span className="al-switch__label">{label}</span>}
  </button>
);

/* ---------------- Card section (header + body) ---------------- */

interface CardSectionProps {
  title: string;
  /** One-line definition shown under the title in the card header. */
  description?: ReactNode;
  /** Right-aligned header action, e.g. a tertiary "Clear" button. */
  action?: ReactNode;
  children: ReactNode;
}

export const CardSection = ({ title, description, action, children }: CardSectionProps) => (
  <section className="al-card">
    <div className="al-card__head">
      <div className="al-card__heading">
        <h2 className="al-card__title">{title}</h2>
        {description && <p className="al-card__desc">{description}</p>}
      </div>
      {action}
    </div>
    <div className="al-card__body">
      {children}
    </div>
  </section>
);

/* ---------------- Overflow ("more") menu ---------------- */

interface OverflowMenuProps {
  label: string;
  items: Array<{ label: string; danger?: boolean; onSelect: () => void }>;
}

export const OverflowMenu = ({ label, items }: OverflowMenuProps) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);
  return (
    <div className="al-ovf" ref={ref}>
      <button type="button" className="al-ovf__btn" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="navigate/more-actions-gen2" />
      </button>
      {open && (
        <ul className="al-ovf__menu" role="menu">
          {items.map((it) => (
            <li key={it.label} role="none">
              <button
                type="button"
                role="menuitem"
                className={`al-ovf__item${it.danger ? ' is-danger' : ''}`}
                onClick={() => {
                  setOpen(false);
                  it.onSelect();
                }}
              >
                {it.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
