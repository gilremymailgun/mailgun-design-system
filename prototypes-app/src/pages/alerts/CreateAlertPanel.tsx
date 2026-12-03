import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Button } from '@ds/components/Button/Button';
import { Banner } from '@ds/components/Banner/Banner';
import { Tag } from '@ds/components/Tag/Tag';
import { Toggle } from '@ds/components/Toggle/Toggle';
import { Icon } from '@ds/icons/Icon';
import {
  ALERT_TYPES,
  CUSTOM_CHANNEL,
  EVENT_LABEL,
  LIMIT_REC,
  MAX_WATCH,
  METRICS,
  METRIC_IDS,
  PERIODS,
  PM_REC,
  SINGLE_TYPES,
  SLACK_CHANNELS,
  SLACK_COMMAND,
  WATCH,
  WATCH_IDS,
  conditionSentence,
  defaultConfig,
  typeById,
  SUBACCOUNT_LIMITS,
  MAX_LIMITS,
} from './data';
import type { Alert, AlertConfig, ChannelSet, EventMode, GroupId, Preset, MetricId, PeriodId, SourceFilter, TypeId, WatchId } from './data';
import { useSlackConnection } from './useSlackConnection';
import { CardSection, FormField, MultiSelect, PercentInput, RadioGroup, Select, TextInput } from './controls';

/* Create / edit alert in a side panel. Step 1 picks a type (create only), step 2 is the form. */

interface CustomDest {
  emails: string[];
  slack: string[];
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
  /** Group new alerts notify unless another is chosen. */
  defaultChannelId: string;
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
  if (d.channelId === CUSTOM_CHANNEL && d.custom.emails.length === 0 && d.custom.slack.length === 0 && d.custom.webhook.trim() === '')
    p.push({ key: 'custom', message: 'Add at least one recipient.' });
  if (d.channelId === CUSTOM_CHANNEL && d.custom.webhook.trim() !== '' && !/^https?:\/\//i.test(d.custom.webhook.trim()))
    p.push({ key: 'webhook', message: 'Enter a URL that starts with https://.' });
  return p;
};

const cloneConfig = (c: AlertConfig): AlertConfig => ({ ...c, sources: c.sources.map((x) => ({ ...x, values: [...x.values] })), limits: [...c.limits] });

const draftFrom = (a: Alert | undefined, defaultChannelId: string): Draft => ({
  typeId: a?.typeId ?? 'rate',
  name: a?.name ?? '',
  config: a ? cloneConfig(a.config) : defaultConfig('rate'),
  channelId: a?.channelId ?? defaultChannelId,
  custom: { emails: [], slack: [], webhook: '' },
  enabled: a?.enabled ?? true,
});

export const CreateAlertPanel = ({ mode, preset, initial, takenTypes, channelSets, defaultChannelId, onClose, onSave, onOpenChannelSettings }: CreateAlertPanelProps) => {
  const [step, setStep] = useState<'pick' | 'form'>(mode === 'edit' || preset ? 'form' : 'pick');
  const [draft, setDraft] = useState<Draft>(() => (preset ? { ...draftFrom(undefined, defaultChannelId), ...preset, config: cloneConfig(preset.config) } : draftFrom(initial, defaultChannelId)));
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [pickQuery, setPickQuery] = useState('');
  const [slackOn] = useSlackConnection();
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

  const renderPickRow = (t: (typeof ALERT_TYPES)[number]) => {
    const added = SINGLE_TYPES.includes(t.id) && takenTypes.includes(t.id);
    return (
      <li key={t.id}>
        <button type="button" className="al-type" aria-disabled={added || undefined} onClick={() => !added && pickType(t.id)}>
          <span className="al-type__icon" data-group={t.group} aria-hidden="true">
            <GroupIcon group={t.group} typeId={t.id} />
          </span>
          <span className="al-type__text">
            <span className="al-type__name">{t.name}</span>
            <span className="al-type__desc">{t.desc}</span>
          </span>
          {added ? (
            <span className="al-type__meta">
              <Icon name="navigate/check-small-gen2" /> Created
            </span>
          ) : (
            <span className="al-type__meta" aria-hidden="true">
              <Icon name="navigate/chevron-right-gen2" />
            </span>
          )}
        </button>
      </li>
    );
  };

  const renderPicker = () => {
    const q = pickQuery.trim().toLowerCase();
    const matches = ALERT_TYPES.filter((t) => `${t.name} ${t.desc} ${t.keywords ?? ''}`.toLowerCase().includes(q));
    const recommended = RECOMMENDED_TYPES.map((id) => typeById(id));
    const more = ALERT_TYPES.filter((t) => !RECOMMENDED_TYPES.includes(t.id));
    return (
      <div className="al-panel__body al-panel__body--pick" ref={bodyRef}>
        <div className="al-psearch">
          <Icon name="ui/search-gen2" />
          <input type="text" value={pickQuery} placeholder="Search alert types" aria-label="Search alert types" onChange={(e) => setPickQuery(e.target.value)} />
        </div>
        {q === '' ? (
          <>
            <h2 className="al-plabel">Recommended</h2>
            <ul className="al-types">{recommended.map(renderPickRow)}</ul>
            <h2 className="al-plabel">More alert types</h2>
            <ul className="al-types">{more.map(renderPickRow)}</ul>
          </>
        ) : (
          <>
            <h2 className="al-plabel">{matches.length === 1 ? '1 result' : `${matches.length} results`}</h2>
            <ul className="al-types">{matches.map(renderPickRow)}</ul>
            {matches.length === 0 && <p className="al-types__empty">{`No alert types match “${pickQuery.trim()}”.`}</p>}
          </>
        )}
      </div>
    );
  };

  /* ---------------- Step 2: form ---------------- */

  const t = typeById(draft.typeId);

  const renderCondition = () => {
    const c = draft.config;
    if (draft.typeId === 'rate') {
      const m = METRICS[c.metric];
      return (
        <CardSection title="Condition" description="Trigger alert when this happens">
          <FormField label="Metric" htmlFor="metric">
            <Select
              id="metric"
              value={c.metric}
              options={METRIC_IDS.map((k) => ({ value: k, label: METRICS[k].label }))}
              onChange={(v) => updateConfig({ metric: v as MetricId, value: METRICS[v as MetricId].def })}
            />
          </FormField>
          <div className="al-row">
            <FormField label="Is above" htmlFor="value" error={shown('value')} className="al-w-130">
              <div data-field="value">
                <PercentInput id="value" value={c.value} error={shown('value') !== ''} onChange={(v) => updateConfig({ value: v })} onBlur={() => touch('value')} />
              </div>
            </FormField>
            <FormField label="In the last" htmlFor="period">
              <Toggle
                className="al-period"
                options={(Object.keys(PERIODS) as PeriodId[]).map((k) => ({ value: k, label: PERIODS[k] }))}
                value={c.period}
                onChange={(v) => updateConfig({ period: v as PeriodId })}
              />
            </FormField>
          </div>
          <p className="al-help al-help--rec">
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
        <CardSection title="Condition" description="Trigger alert when this happens">
          <FormField label="Spam rate is at or above" htmlFor="pmValue" error={shown('pm')} className="al-w-130">
            <div data-field="pm">
              <PercentInput id="pmValue" value={c.pmValue} error={shown('pm') !== ''} onChange={(v) => updateConfig({ pmValue: v })} onBlur={() => touch('pm')} />
            </div>
          </FormField>
          <p className="al-help al-help--rec">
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
        <CardSection title="Condition" description="Trigger alert when this happens">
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
        <CardSection title="Condition" description="Trigger alert when this happens">
          <p className="al-help al-help--lead">A subaccount&apos;s usage reaches these shares of its monthly limit.</p>
          <div className="al-limits" data-field="limits">
            {c.limits.map((v, i) => (
              <div className="al-limit-row" key={i}>
                <div className="al-w-130">
                  <PercentInput id={`limit-${i}`} label={`Threshold ${i + 1}, percent`} value={v} error={shown('limits') !== ''} onChange={(x) => setLimit(i, x)} onBlur={() => touch('limits')} />
                </div>
                <button type="button" className="al-icon-btn" aria-label={`Remove threshold ${i + 1}`} onClick={() => updateConfig({ limits: c.limits.filter((_, j) => j !== i) })}>
                  <Icon name="ui/bin-gen2" size={24} />
                </button>
              </div>
            ))}
            <div className="al-limit-row">
              <div className="al-w-130">
                <PercentInput id="limit-fixed" label="Final threshold, fixed at 100 percent" value="100" disabled onChange={() => undefined} />
              </div>
              {c.limits.length < MAX_LIMITS && (
                <button type="button" className="al-icon-btn" aria-label="Add threshold" onClick={() => updateConfig({ limits: [...c.limits, ''] })}>
                  <Icon name="feedback/add-circle-gen1" size={24} />
                </button>
              )}
            </div>
          </div>
          {shown('limits') && (
            <p className="al-error" role="alert">
              {shown('limits')}
            </p>
          )}
          <p className="al-help al-help--rec">
            Recommended:{' '}
            <button type="button" className="al-link" onClick={() => updateConfig({ limits: [...LIMIT_REC] })} title="Use the recommended values">
              50%, 75%, 100%
            </button>
          </p>
          {renderSubaccountLimits()}
        </CardSection>
      );
    }
    return (
      <CardSection title="Condition" description="Trigger alert when this happens">
        <p className="al-help al-help--lead">{t.desc}</p>
      </CardSection>
    );
  };

  const renderFilter = () => {
    if (draft.typeId !== 'rate') return null;
    const sources = draft.config.sources;
    const used = sources.map((x) => x.type);
    const free = WATCH_IDS.filter((k) => !used.includes(k));
    const setSources = (next: SourceFilter[]) => updateConfig({ sources: next });
    const patchRow = (i: number, patch: Partial<SourceFilter>) => setSources(sources.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    return (
      <CardSection title="Filter" description="Which sources this alert monitors.">
        <div className="al-sources">
          {sources.map((src, i) => {
            const w = WATCH[src.type];
            return (
              <div className="al-source" key={src.type}>
                <div className="al-source__head">
                  <FormField label="Source" htmlFor={`watchType-${i}`}>
                    <Select
                      id={`watchType-${i}`}
                      value={src.type}
                      options={WATCH_IDS.filter((k) => k === src.type || !used.includes(k)).map((k) => ({ value: k, label: WATCH[k].label }))}
                      onChange={(v) => patchRow(i, { type: v as WatchId, values: [] })}
                    />
                  </FormField>
                  {sources.length > 1 && (
                    <button type="button" className="al-link al-link--bold al-source__remove" onClick={() => setSources(sources.filter((_, j) => j !== i))} aria-label={`Remove ${w.label} filter`}>
                      Remove
                    </button>
                  )}
                </div>
                <div className="al-field">
                  <MultiSelect
                    key={src.type}
                    id={`watchValues-${i}`}
                    label={w.label}
                    values={src.values}
                    options={w.items}
                    allLabel={`All ${w.plural}`}
                    placeholder={`Pick ${w.plural}`}
                    max={MAX_WATCH}
                    onChange={(values) => patchRow(i, { values })}
                  />
                </div>
              </div>
            );
          })}
          {sources.length > 1 && <p className="al-help">This alert monitors sources that match any of the above.</p>}
          {free.length > 0 && (
            <button type="button" className="al-add" onClick={() => setSources([...sources, { type: free[0], values: [] }])}>
              <Icon name="navigate/plus-gen2" />
              Add source type
            </button>
          )}
        </div>
      </CardSection>
    );
  };

  const selectedSet = channelSets.find((s) => s.id === draft.channelId);

  const renderChannels = () => (
    <CardSection title="Notify" description="Where notifications are sent.">
      <FormField label="Notification" htmlFor="channel">
        <Select
          id="channel"
          value={draft.channelId}
          options={[
            ...channelSets.map((s) => ({ value: s.id, label: s.id === defaultChannelId && s.name !== 'Default' ? `${s.name} (default)` : s.name })),
            { value: CUSTOM_CHANNEL, label: 'Custom for this alert only' },
          ]}
          onChange={(v) => update({ channelId: v })}
        />
      </FormField>
      {draft.channelId !== CUSTOM_CHANNEL && selectedSet && (
        <>
          <Recipients set={selectedSet} />
          <button type="button" className="al-link al-link--start" onClick={onOpenChannelSettings}>
            Manage notification groups
          </button>
        </>
      )}
      {draft.channelId === CUSTOM_CHANNEL && (
        <div className="al-custom" data-field="custom">
          <EmailChips emails={draft.custom.emails} onChange={(emails) => update({ custom: { ...draft.custom, emails } })} />
          <FormField label="Slack channels" htmlFor="slack">
            {slackOn ? (
              <>
                <MultiSelect
                  id="slack"
                  label="Slack channels"
                  values={draft.custom.slack}
                  options={SLACK_CHANNELS}
                  noun="Slack channels"
                  emptyText="Pick Slack channels"
                  placeholder="Pick Slack channels"
                  max={SLACK_CHANNELS.length}
                  onChange={(slack) => update({ custom: { ...draft.custom, slack } })}
                />
                <p className="al-help">
                  Slack channel not listed? Subscribe to it in Slack with <strong>{SLACK_COMMAND}</strong>
                </p>
              </>
            ) : (
              <p className="al-help">
                Slack isn’t connected.{' '}
                <button type="button" className="al-link" onClick={onOpenChannelSettings}>
                  Connect it in Notification groups
                </button>
              </p>
            )}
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
    draft.channelId === CUSTOM_CHANNEL ? (
      <strong>custom recipients</strong>
    ) : (
      <>
        the <strong>{selectedSet?.name ?? 'Default'}</strong> group
      </>
    );

  const renderSubaccountLimits = () => {
    const withLimit = SUBACCOUNT_LIMITS.filter((x) => x.limit !== null).length;
    const total = SUBACCOUNT_LIMITS.length;
    return (
      <div className="al-sublimits" data-state={withLimit === 0 ? 'none' : 'some'}>
        <p className="al-sublimits__title">
          <strong>
            {withLimit} of {total} subaccounts
          </strong>{' '}
          {withLimit === 1 ? 'has' : 'have'} a monthly limit
        </p>
        <p className="al-help">
          {withLimit === 0
            ? 'No alert will be triggered until at least one subaccount has a monthly limit.'
            : 'Only subaccounts with a monthly limit can trigger this alert.'}
        </p>
        <button type="button" className="al-link al-link--bold al-link--start" onClick={() => undefined}>
          Manage subaccount limits
        </button>
      </div>
    );
  };

  const typeBody = (
    <>
      <span className="al-type__icon" data-group={t.group} aria-hidden="true">
        <GroupIcon group={t.group} typeId={t.id} />
      </span>
      <span className="al-type__text">
        <span className="al-type__name">{t.name}</span>
        <span className="al-type__desc">{t.desc}</span>
      </span>
    </>
  );

  const renderForm = () => (
    <div className="al-panel__body" ref={bodyRef}>
      {mode === 'create' && (
        <button type="button" className="al-link al-link--bold al-back al-back--icon" onClick={() => setStep('pick')}>
          <Icon name="navigate/chevron-left-gen2" />
          Back
        </button>
      )}
      {mode === 'create' ? (
        <button type="button" className="al-type al-type--selected" onClick={() => setStep('pick')} aria-label={`Alert type: ${t.name}. Change alert type`}>
          {typeBody}
          <span className="al-type__meta" aria-hidden="true">
            <Icon name="ui/pencil-gen2" />
          </span>
        </button>
      ) : (
        <div className="al-type al-type--selected al-type--static" role="group" aria-label={`Alert type: ${t.name}`}>
          {typeBody}
        </div>
      )}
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
          {step === 'form' && (
            <div className="al-panel__summary">
              <Banner type="info">
                This alert will notify {who} {renderBold(conditionSentence(draft.typeId, draft.config))}
              </Banner>
            </div>
          )}
          <div className="al-panel__row">
          <div className="al-panel__actions">
            <Button hierarchy="secondary" onClick={onClose}>
              Cancel
            </Button>
            {step === 'form' && (
              <Button hierarchy="primary" onClick={save}>
                {mode === 'edit' ? 'Save' : 'Create alerts'}
              </Button>
            )}
          </div>
          </div>
        </footer>
      </aside>
    </div>
  );
};

/* ---------------- Small pieces ---------------- */

/** Renders **bold** markers from conditionSentence. */
const renderBold = (text: string) =>
  text.split('**').map((part, i) => (i % 2 === 1 ? <strong key={i}>{part}</strong> : part));

/** Recipients of a notification group as flat chips; the rest collapse into "+N more". */
const RECIPIENTS_SHOWN = 4;
const Recipients = ({ set }: { set: ChannelSet }) => {
  const all = [...set.emails, ...set.slack, ...set.webhooks];
  if (all.length === 0) return null;
  const extra = all.length - RECIPIENTS_SHOWN;
  return (
    <div className="al-recipients">
      {all.slice(0, RECIPIENTS_SHOWN).map((v) => (
        <span className="al-recipient" key={v}>
          {v}
        </span>
      ))}
      {extra > 0 && <span className="al-recipient">+{extra} more</span>}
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

/** Shown first in step 1. */
const RECOMMENDED_TYPES: TypeId[] = ['rate', 'domain', 'limit'];

/* ---------------- Alert group icons (step 1) ---------------- */

const GROUP_PATHS: Record<GroupId, string> = {
  Sending: 'M3 9.5L16 3l-4 13-3-5.5z M9 10.5L16 3',
  Usage: 'M3 13a6 6 0 0 1 12 0 M9 13l3-4',
  Reputation: 'M9 2.5l5.5 2v4.2c0 3.3-2.3 5.7-5.5 6.8-3.2-1.1-5.5-3.5-5.5-6.8V4.5z',
  'Placement and validation': 'M2.5 9.5l2-5.5h9l2 5.5v4.5h-13z M2.5 9.5h4l1 2h3l1-2h4',
  Insights: 'M9 2.5l1.6 4.4 4.4 1.6-4.4 1.6L9 14.5 7.4 10.1 3 8.5l4.4-1.6z',
};

// Email validation types get an envelope-with-check glyph, in the same 18px line style as the group icons.
const VALIDATION_PATH = 'M9.5 12.5H3.5a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1V9 M2.8 4.8L8.5 9l5.7-4.2 M11 13.8l1.8 1.8 3.2-3.6';
const TYPE_PATHS: Partial<Record<TypeId, string>> = { bulk: VALIDATION_PATH, preview: VALIDATION_PATH };

const GroupIcon = ({ group, typeId }: { group: GroupId; typeId?: TypeId }) => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d={(typeId && TYPE_PATHS[typeId]) || GROUP_PATHS[group]} />
  </svg>
);
