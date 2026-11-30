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
}

export const FormField = ({ label, htmlFor, error, help, children, className }: FormFieldProps) => (
  <div className={`al-field${className ? ` ${className}` : ''}`}>
    <label className="al-label" htmlFor={htmlFor}>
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
  /** Label of the "All" option and of the tag shown while nothing is picked, e.g. "All IP addresses". */
  allLabel: string;
  /** Shown after the pills once specific values are picked, to invite adding more. */
  placeholder?: string;
  max: number;
  onChange: (values: string[]) => void;
}

export const MultiSelect = ({ id, label, values, options, allLabel, placeholder, max, onChange }: MultiSelectProps) => {
  const [open, setOpen] = useState(false);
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

  const toggle = (item: string) => onChange(values.includes(item) ? values.filter((v) => v !== item) : [...values, item]);
  const full = values.length >= max;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div className="al-select" ref={wrapRef}>
      <div
        id={id}
        className={`al-input al-multi${open ? ' is-open' : ''}`}
        role="combobox"
        aria-label={label}
        tabIndex={0}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={(e) => !(e.target as HTMLElement).closest('.mg-tag__remove') && setOpen((o) => !o)}
        onKeyDown={onKeyDown}
      >
        <div className="al-multi__tags">
          {values.length === 0 ? (
            <Tag>{allLabel}</Tag>
          ) : (
            values.map((v) => (
              <Tag key={v} onRemove={() => toggle(v)}>
                {v}
              </Tag>
            ))
          )}
          {values.length > 0 && placeholder && <span className="al-multi__placeholder">{placeholder}</span>}
        </div>
        <span className="al-multi__chevron">
          <Icon name="navigate/chevron-down-gen2" />
        </span>
      </div>
      {open && (
        <ul className="al-select__menu" role="listbox" id={listId} aria-multiselectable="true">
          <li
            role="option"
            aria-selected={values.length === 0}
            className="al-select__option al-multi__option"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onChange([])}
          >
            <span className={`al-check${values.length === 0 ? ' is-on' : ''}`} aria-hidden="true">{values.length === 0 && <Icon name="navigate/check-small-gen2" />}</span>
            <span>{allLabel}</span>
          </li>
          {options.map((o) => {
            const on = values.includes(o);
            const blocked = !on && full;
            return (
              <li
                key={o}
                role="option"
                aria-selected={on}
                aria-disabled={blocked}
                className={`al-select__option al-multi__option${blocked ? ' is-disabled' : ''}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => !blocked && toggle(o)}
              >
                <span className={`al-check${on ? ' is-on' : ''}`} aria-hidden="true">{on && <Icon name="navigate/check-small-gen2" />}</span>
                <span>{o}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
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
  /** One-line lead under the title, shown at the top of the card body. */
  description?: string;
  /** Right-aligned header action, e.g. a tertiary "Clear" button. */
  action?: ReactNode;
  children: ReactNode;
}

export const CardSection = ({ title, description, action, children }: CardSectionProps) => (
  <section className="al-card">
    <div className="al-card__head">
      <h2 className="al-card__title">{title}</h2>
      {action}
    </div>
    <div className="al-card__body">
      {description && <p className="al-help al-help--lead">{description}</p>}
      {children}
    </div>
  </section>
);
