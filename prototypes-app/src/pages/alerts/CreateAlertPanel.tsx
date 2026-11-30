import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Button } from '@ds/components/Button/Button';
import { Tag } from '@ds/components/Tag/Tag';
import { Icon } from '@ds/icons/Icon';
import {
  ALERT_TYPES,
  CUSTOM_CHANNEL,
  EVENT_LABEL,
  GROUPS,
  LIMIT_REC,
  MAX_WATCH,
  METRICS,
  METRIC_IDS,
  PERIODS,
  PM_REC,
  SINGLE_TYPES,
  SLACK_CHANNELS,
  WATCH,
  WATCH_IDS,
  conditionSentence,
  defaultConfig,
  typeById,
} from './data';
import type { Alert, AlertConfig, ChannelSet, EventMode, Preset, MetricId, PeriodId, TypeId, WatchId } from './data';
import { CardSection, FormField, PercentInput, RadioGroup, Select, Switch, TextInput } from './controls';

/* Create / edit alert in a side panel. Step 1 picks a type (create only), step 2 is the form. */

interface CustomDest {
  emails: string[];
  slack: string;
  webhook: string;
}

interface Draft {
  typeId: TypeId;
  name: string;
  config: AlertConfig;
  channelId: string;
  custom: CustomDest;
  enabled: boolean;
}

export interface CreateAlertPanelProps {
  mode: 'create' | 'edit';
  /** Start a new alert from a suggestion (opens on the form). */
  preset?: Preset;
  /** The alert being edited. */
  initial?: Alert;
  /** Types that already have an alert (single-instance types show as "Added"). */
  takenTypes: TypeId[];
  channelSets: ChannelSet[];
  onClose: () => void;
  onSave: (alert: Alert, enabled: boolean) => void;
  onOpenChannelSettings: () => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const num = (v: string): number => Number(v.trim());
const isNum = (v: string): boolean => v.trim() !== '' && !Number.isNaN(num(v));

interface Problem {
  key: string;
  message: string;
}

const validate = (d: Draft): Problem[] => {
  const p: Problem[] = [];
  if (d.name.trim() === '') p.push({ key: 'name', message: 'Name your alert.' });
  if (d.typeId === 'rate') {
    if (d.config.value.trim() === '') p.push({ key: 'value', message: 'Enter a value.' });
    else if (!isNum(d.config.value) || num(d.config.value) <= 0 || num(d.config.value) > 100)
      p.push({ key: 'value', message: 'Enter a number between 0 and 100.' });
  }
  if (d.typeId === 'pmdom' || d.typeId === 'pmfbl') {
    if (d.config.pmValue.trim() === '') p.push({ key: 'pm', message: 'Enter a value.' });
    else if (!isNum(d.config.pmValue) || num(d.config.pmValue) <= 0 || num(d.config.pmValue) > 100)
      p.push({ key: 'pm', message: 'Enter a number between 0 and 100.' });
  }
  if (d.typeId === 'limit') {
    const filled = d.config.limits.filter((v) => v.trim() !== '');
    const bad = filled.some((v) => !isNum(v) || num(v) <= 0 || num(v) >= 100);
    if (filled.length === 0) p.push({ key: 'limits', message: 'Add at least one value below 100%.' });
    else if (bad) p.push({ key: 'limits', message: 'Each value must be a number above 0 and below 100.' });
    else if (new Set(filled.map(num)).size !== filled.length) p.push({ key: 'limits', message: 'Values must be different.' });
  }
  if (d.channelId === CUSTOM_CHANNEL && d.custom.emails.length === 0 && d.custom.slack === '' && d.custom.webhook.trim() === '')
    p.push({ key: 'custom', message: 'Add at least one destination.' });
  if (d.channelId === CUSTOM_CHANNEL && d.custom.webhook.trim() !== '' && !/^https?:\/\//i.test(d.custom.webhook.trim()))
    p.push({ key: 'webhook', message: 'Enter a URL that starts with https://.' });
  return p;
};

const draftFrom = (a: Alert | undefined): Draft => ({
  typeId: a?.typeId ?? 'rate',
  name: a?.name ?? '',
  config: a ? { ...a.config, watch: [...a.config.watch], limits: [...a.config.limits] } : defaultConfig('rate'),
  channelId: a?.channelId ?? 'default',
  custom: { emails: [], slack: '', webhook: '' },
  enabled: a?.enabled ?? true,
});

export const CreateAlertPanel = ({ mode, preset, initial, takenTypes, channelSets, onClose, onSave, onOpenChannelSettings }: CreateAlertPanelProps) => {
  const [step, setStep] = useState<'pick' | 'form'>(mode === 'edit' || preset ? 'form' : 'pick');
  const [draft, setDraft] = useState<Draft>(() => (preset ? { ...draftFrom(undefined), ...preset, config: { ...preset.config, watch: [...preset.config.watch], limits: [...preset.config.limits] } } : draftFrom(initial)));
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && document.querySelectorAll('.al-overlay').length === 1) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [step]);

  const update = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const updateConfig = (patch: Partial<AlertConfig>) => setDraft((d) => ({ ...d, config: { ...d.config, ...patch } }));
  const touch = (key: string) => setTouched((t) => ({ ...t, [key]: true }));

  const problems = validate(draft);
  const shown = (key: string): string => {
    const p = problems.find((x) => x.key === key);
    return p && (touched[key] || submitted) ? p.message : '';
  };

  const pickType = (typeId: TypeId) => {
    setDraft((d) => ({
      ...d,
      typeId,
      name: typeId === 'rate' ? '' : typeById(typeId).name,
      config: defaultConfig(typeId),
    }));
    setTouched({});
    setSubmitted(false);
    setStep('form');
  };

  const save = () => {
    setSubmitted(true);
    if (problems.length > 0) {
      const first = problems[0].key;
      const target = document.querySelector<HTMLElement>(`[data-field="${first}"] input, [data-field="${first}"] button`);
      target?.focus();
      return;
    }
    const channelId = draft.channelId;
    onSave(
      {
        id: initial?.id ?? `a${Date.now()}`,
        name: draft.name.trim(),
        typeId: draft.typeId,
        channelId,
        enabled: draft.enabled,
        updated: 'Today',
        config: draft.config,
      },
      draft.enabled,
    );
  };

  /* ---------------- Step 1: picker ---------------- */

  const renderPicker = () => (
    <div className="al-panel__body al-panel__body--pick" ref={bodyRef}>
      {GROUPS.map((g) => (
        <CardSection key={g} title={g}>
          {ALERT_TYPES.filter((t) => t.group === g).map((t) => {
            const added = SINGLE_TYPES.includes(t.id) && takenTypes.includes(t.id);
            return (
              <div className="al-pick-row" key={t.id}>
                <div className="al-pick-row__text">
                  <p className="al-pick-row__name">{t.name}</p>
                  <p className="al-pick-row__desc">{t.desc}</p>
                </div>
                <Button
                  hierarchy="secondary-dark"
                  size="small"
                  className="al-add"
                  disabled={added}
                  onClick={() => pickType(t.id)}
                >
                  {added ? 'Added' : 'Add'}
                  <span className="al-sr"> {t.name}</span>
                </Button>
              </div>
            );
          })}
        </CardSection>
      ))}
    </div>
  );

  /* ---------------- Step 2: form ---------------- */

  const t = typeById(draft.typeId);

  const renderCondition = () => {
    const c = draft.config;
    if (draft.typeId === 'rate') {
      const m = METRICS[c.metric];
      return (
        <CardSection title="Condition">
          <FormField label="Metric" htmlFor="metric">
            <Select
              id="metric"
              className="al-w-260"
              value={c.metric}
              options={METRIC_IDS.map((k) => ({ value: k, label: METRICS[k].label }))}
              onChange={(v) => updateConfig({ metric: v as MetricId, value: METRICS[v as MetricId].def })}
            />
          </FormField>
          <div className="al-row">
            <FormField label="Alert when above" htmlFor="value" error={shown('value')} className="al-w-130">
              <div data-field="value">
                <PercentInput id="value" value={c.value} error={shown('value') !== ''} onChange={(v) => updateConfig({ value: v })} onBlur={() => touch('value')} />
              </div>
            </FormField>
            <FormField label="Over a period of" htmlFor="period" className="al-w-170">
              <Select
                id="period"
                value={c.period}
                options={(Object.keys(PERIODS) as PeriodId[]).map((k) => ({ value: k, label: PERIODS[k] }))}
                onChange={(v) => updateConfig({ period: v as PeriodId })}
              />
            </FormField>
          </div>
          <p className="al-help">
            {m.rec === null ? (
              'No recommended value for this metric.'
            ) : (
              <>
                Recommended:{' '}
                <button type="button" className="al-link" onClick={() => updateConfig({ value: m.rec ?? '' })} title="Use the recommended value">
                  {m.rec}%
                </button>
              </>
            )}
          </p>
        </CardSection>
      );
    }
    if (draft.typeId === 'pmdom' || draft.typeId === 'pmfbl') {
      const rec = PM_REC[draft.typeId];
      return (
        <CardSection title="Condition">
          <FormField label="Alert when spam rate is at or above" htmlFor="pmValue" error={shown('pm')} className="al-w-130">
            <div data-field="pm">
              <PercentInput id="pmValue" value={c.pmValue} error={shown('pm') !== ''} onChange={(v) => updateConfig({ pmValue: v })} onBlur={() => touch('pm')} />
            </div>
          </FormField>
          <p className="al-help">
            Recommended:{' '}
            <button type="button" className="al-link" onClick={() => updateConfig({ pmValue: rec })} title="Use the recommended value">
              {rec}%
            </button>
            . Applies to all Postmaster domains.
          </p>
        </CardSection>
      );
    }
    if (draft.typeId === 'domain' || draft.typeId === 'ip') {
      return (
        <CardSection title="Condition">
          <RadioGroup
            name="event"
            label="Notify when"
            value={c.event}
            options={(Object.keys(EVENT_LABEL) as EventMode[]).map((k) => ({ value: k, label: EVENT_LABEL[k] }))}
            onChange={(v) => updateConfig({ event: v as EventMode })}
          />
        </CardSection>
      );
    }
    if (draft.typeId === 'limit') {
      const setLimit = (i: number, v: string) => updateConfig({ limits: c.limits.map((x, j) => (j === i ? v : x)) });
      return (
        <CardSection title="Condition">
          <p className="al-help al-help--lead">Alert when a subaccount&apos;s usage reaches these shares of its monthly limit.</p>
          <div className="al-limits" data-field="limits">
            {c.limits.map((v, i) => (
              <div className="al-limit-row" key={i}>
                <div className="al-w-130">
                  <PercentInput id={`limit-${i}`} label={`Threshold ${i + 1}, percent`} value={v} error={shown('limits') !== ''} onChange={(x) => setLimit(i, x)} onBlur={() => touch('limits')} />
                </div>
                <button type="button" className="al-link al-link--muted" onClick={() => updateConfig({ limits: c.limits.filter((_, j) => j !== i) })}>
                  Remove
                </button>
              </div>
            ))}
            <div className="al-limit-row">
              <div className="al-w-130">
                <PercentInput id="limit-fixed" label="Final threshold, fixed at 100 percent" value="100" disabled onChange={() => undefined} />
              </div>
              <span className="al-help al-help--inline">Always on. The limit applies here.</span>
            </div>
          </div>
          {shown('limits') && (
            <p className="al-error" role="alert">
              {shown('limits')}
            </p>
          )}
          <p className="al-help">
            Recommended:{' '}
            <button type="button" className="al-link" onClick={() => updateConfig({ limits: [...LIMIT_REC] })} title="Use the recommended values">
              50%, 75%, 100%
            </button>
            {c.limits.length < 2 && (
              <>
                {' '}
                <button type="button" className="al-link" onClick={() => updateConfig({ limits: [...c.limits, ''] })}>
                  Add value
                </button>
              </>
            )}
          </p>
          <p className="al-help">A subaccount only triggers this alert once it has a monthly limit.</p>
        </CardSection>
      );
    }
    return (
      <CardSection title="Condition">
        <p className="al-help al-help--lead">{t.desc}</p>
      </CardSection>
    );
  };

  const renderFilter = () => {
    if (draft.typeId !== 'rate') return null;
    const c = draft.config;
    const w = WATCH[c.watchType];
    return (
      <CardSection
        title="Filter"
        action={
          c.watch.length > 0 ? (
            <Button hierarchy="tertiary" size="small" iconPosition="leading" icon={<Icon name="arrows/restart-gen1" />} onClick={() => updateConfig({ watch: [] })}>
              Clear
            </Button>
          ) : undefined
        }
      >
        <p className="al-help al-help--lead">
          Choose what this alert looks at. Add up to {MAX_WATCH} of one type, or leave it empty to include all.
        </p>
        <div className="al-row al-row--filter">
          <Select
            id="watchType"
            className="al-w-170"
            value={c.watchType}
            options={WATCH_IDS.map((k) => ({ value: k, label: WATCH[k].label }))}
            onChange={(v) => updateConfig({ watchType: v as WatchId, watch: [] })}
          />
          <WatchPicker
            key={c.watchType}
            items={w.items}
            selected={c.watch}
            max={MAX_WATCH}
            onAdd={(item) => updateConfig({ watch: [...c.watch, item] })}
          />
        </div>
        {c.watch.length > 0 ? (
          <div className="al-chips">
            {c.watch.map((item) => (
              <Tag key={item} onRemove={() => updateConfig({ watch: c.watch.filter((x) => x !== item) })}>
                {item}
              </Tag>
            ))}
          </div>
        ) : (
          <div className="al-chips">
            <Tag>All {w.plural}</Tag>
          </div>
        )}
        <p className="al-help">
          {c.watch.length === 0 ? `Applies to ${w.all}` : `${c.watch.length} of ${MAX_WATCH} selected`}
        </p>
      </CardSection>
    );
  };

  const selectedSet = channelSets.find((s) => s.id === draft.channelId);

  const renderChannels = () => (
    <CardSection title="Channel settings">
      <Select
        id="channel"
        value={draft.channelId}
        options={[
          ...channelSets.map((s) => ({ value: s.id, label: s.name })),
          { value: CUSTOM_CHANNEL, label: 'Custom for this alert only' },
        ]}
        onChange={(v) => update({ channelId: v })}
      />
      {draft.channelId !== CUSTOM_CHANNEL && selectedSet && (
        <>
          <dl className="al-dest">
            <DestRow label="Email" values={selectedSet.emails} />
            <DestRow label="Slack" values={selectedSet.slack} />
            <DestRow label="Webhook" values={selectedSet.webhooks} />
          </dl>
          <button type="button" className="al-link" onClick={onOpenChannelSettings}>
            Edit in Channel settings
          </button>
        </>
      )}
      {draft.channelId === CUSTOM_CHANNEL && (
        <div className="al-custom" data-field="custom">
          <EmailChips emails={draft.custom.emails} onChange={(emails) => update({ custom: { ...draft.custom, emails } })} />
          <FormField label="Slack channel" htmlFor="slack">
            <Select
              id="slack"
              value={draft.custom.slack}
              options={[{ value: '', label: 'Choose a channel' }, ...SLACK_CHANNELS.map((c) => ({ value: c, label: c }))]}
              onChange={(v) => update({ custom: { ...draft.custom, slack: v } })}
            />
          </FormField>
          <FormField label="Webhook URL" htmlFor="webhook" error={shown('webhook')}>
            <div data-field="webhook">
              <TextInput
                id="webhook"
                placeholder="https://"
                value={draft.custom.webhook}
                error={shown('webhook') !== ''}
                onChange={(v) => update({ custom: { ...draft.custom, webhook: v } })}
                onBlur={() => touch('webhook')}
              />
            </div>
          </FormField>
          {shown('custom') && (
            <p className="al-error" role="alert">
              {shown('custom')}
            </p>
          )}
        </div>
      )}
    </CardSection>
  );

  const who =
    draft.channelId === CUSTOM_CHANNEL
      ? 'custom destinations'
      : `${selectedSet?.name ?? 'Default'} Channel settings`;

  const renderForm = () => (
    <div className="al-panel__body" ref={bodyRef}>
      <FormField label="Alert type" htmlFor="typeRow">
        <div className="al-input al-typerow" id="typeRow">
          <span>{t.name}</span>
          {mode === 'create' && (
            <button type="button" className="al-link al-link--bold" onClick={() => setStep('pick')}>
              Change
            </button>
          )}
        </div>
      </FormField>
      <FormField label="Alert name" htmlFor="name" error={shown('name')}>
        <div data-field="name">
          <TextInput
            id="name"
            value={draft.name}
            error={shown('name') !== ''}
            placeholder={draft.typeId === 'rate' ? 'For example: High complaint rate, marketing' : 'Alert name'}
            onChange={(v) => update({ name: v })}
            onBlur={() => touch('name')}
          />
        </div>
      </FormField>
      {renderCondition()}
      {renderFilter()}
      {renderChannels()}
      <div className="al-summary" aria-live="polite">
        <p className="al-summary__title">What this alert will do</p>
        <p className="al-summary__text">
          Notify <strong>{who}</strong> {conditionSentence(draft.typeId, draft.config)}
        </p>
      </div>
    </div>
  );

  return (
    <div className="al-overlay" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="al-panel" role="dialog" aria-modal="true" aria-label={mode === 'edit' ? 'Edit alert' : 'Create alert'}>
        <header className="al-panel__head">
          <h1>{mode === 'edit' ? 'Edit alert' : 'Create alert'}</h1>
        </header>
        {step === 'pick' ? renderPicker() : renderForm()}
        <footer className="al-panel__foot">
          {step === 'form' && <Switch checked={draft.enabled} onChange={(v) => update({ enabled: v })} label="Turn on" />}
          <div className="al-panel__actions">
            <Button hierarchy="secondary" onClick={onClose}>
              Cancel
            </Button>
            {step === 'form' ? (
              <Button hierarchy="primary" onClick={save}>
                {mode === 'edit' ? 'Save changes' : 'Create alerts'}
              </Button>
            ) : (
              <Button hierarchy="primary" disabled>
                Create alerts
              </Button>
            )}
          </div>
        </footer>
      </aside>
    </div>
  );
};

/* ---------------- Small pieces ---------------- */

const DestRow = ({ label, values }: { label: string; values: string[] }) =>
  values.length === 0 ? null : (
    <div className="al-dest__row">
      <dt>{label}</dt>
      <dd>{values.join(', ')}</dd>
    </div>
  );

interface WatchPickerProps {
  items: string[];
  selected: string[];
  max: number;
  onAdd: (item: string) => void;
}

const WatchPicker = ({ items, selected, max, onAdd }: WatchPickerProps) => {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const options = items.filter((i) => !selected.includes(i) && i.toLowerCase().includes(q.trim().toLowerCase()));
  const full = selected.length >= max;
  return (
    <div className="al-watch">
      <input
        className="al-input"
        type="text"
        autoComplete="off"
        placeholder="Search"
        aria-label="Search"
        value={q}
        disabled={full}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      />
      {open && options.length > 0 && (
        <ul className="al-select__menu" role="listbox" aria-label="Suggestions">
          {options.map((o) => (
            <li
              key={o}
              role="option"
              aria-selected={false}
              className="al-select__option"
              onMouseDown={(e) => {
                e.preventDefault();
                onAdd(o);
                setQ('');
              }}
            >
              {o}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

interface EmailChipsProps {
  emails: string[];
  onChange: (emails: string[]) => void;
}

const EmailChips = ({ emails, onChange }: EmailChipsProps) => {
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  const commit = () => {
    const v = q.trim().replace(/,$/, '');
    if (v === '') return;
    if (!EMAIL_RE.test(v)) return setErr('Enter a valid email address.');
    if (!emails.includes(v)) onChange([...emails, v]);
    setQ('');
    setErr('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commit();
    }
  };
  return (
    <FormField label="Email addresses" htmlFor="emails" error={err} help="Press Enter to add.">
      <TextInput id="emails" value={q} error={err !== ''} placeholder="name@company.com" onChange={(v) => { setQ(v); setErr(''); }} onBlur={commit} />
      {emails.length > 0 && (
        <div className="al-chips">
          {emails.map((e) => (
            <Tag key={e} onRemove={() => onChange(emails.filter((x) => x !== e))}>
              {e}
            </Tag>
          ))}
        </div>
      )}
      <span className="al-onkey" onKeyDown={onKey} />
    </FormField>
  );
};
