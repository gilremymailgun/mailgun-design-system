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
  METRICS,
  METRIC_IDS,
  rateDirection,
  PERIODS,
  PM_REC,
  SINGLE_TYPES,
  SLACK_CHANNELS,
  SLACK_COMMAND,
  SLACK_WORKSPACE,
  conditionSentence,
  defaultConfig,
  typeById,
  SUBACCOUNT_LIMITS,
  MAX_LIMITS,
} from './data';
import type { Alert, AlertConfig, ChannelSet, CustomDest, EventMode, GroupId, Preset, MetricId, PeriodId, TypeId } from './data';
import { SourcePicker } from './SourcePicker';
import { useSlackConnection } from './useSlackConnection';
import { SigningKey, newKey } from './SigningKey';
import { CardSection, FormField, PercentInput, RadioGroup, Select, TextInput } from './controls';

/* Create / edit alert in a side panel. Step 1 picks a type (create only), step 2 is the form. */


interface Draft {
  typeId: TypeId;
  name: string;
  config: AlertConfig;
  channelIds: string[];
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
    if (d.config.sources.length === 0) p.push({ key: 'sources', message: 'Select at least one source.' });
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
  if (d.channelIds.length === 0) p.push({ key: 'groups', message: 'Add a group or custom recipients.' });
  if (d.channelIds.includes(CUSTOM_CHANNEL) && d.custom.emails.length === 0 && d.custom.slack.length === 0 && d.custom.webhooks.length === 0)
    p.push({ key: 'custom', message: 'Add at least one recipient.' });
  return p;
};

const cloneConfig = (c: AlertConfig): AlertConfig => ({ ...c, sources: c.sources.map((x) => ({ ...x, values: [...x.values] })), limits: [...c.limits] });

const draftFrom = (a: Alert | undefined, defaultChannelId: string): Draft => ({
  typeId: a?.typeId ?? 'rate',
  name: a?.name ?? '',
  config: a ? cloneConfig(a.config) : defaultConfig('rate'),
  channelIds: a?.channelIds ?? [defaultChannelId],
  custom: a?.custom ?? { emails: [], slack: [], webhooks: [] },
  enabled: a?.enabled ?? true,
});

export const CreateAlertPanel = ({ mode, preset, initial, takenTypes, channelSets, defaultChannelId, onClose, onSave, onOpenChannelSettings }: CreateAlertPanelProps) => {
  const [step, setStep] = useState<'pick' | 'form'>(mode === 'edit' || preset ? 'form' : 'pick');
  const [draft, setDraft] = useState<Draft>(() => (preset ? { ...draftFrom(undefined, defaultChannelId), ...preset, config: cloneConfig(preset.config) } : draftFrom(initial, defaultChannelId)));
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [pickQuery, setPickQuery] = useState('');
  const [slackOn, setSlackOn] = useSlackConnection();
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
  /** Errors show on blur only; editing a field clears its error until the next blur. */
  const untouch = (key: string) => setTouched((t) => (t[key] ? { ...t, [key]: false } : t));

  const problems = validate(draft);
  const shown = (key: string): string => {
    const p = problems.find((x) => x.key === key);
    return p && touched[key] ? p.message : '';
  };

  const pickType = (typeId: TypeId) => {
    setDraft((d) => ({
      ...d,
      typeId,
      name: typeId === 'rate' ? '' : typeById(typeId).name,
      config: defaultConfig(typeId),
    }));
    setTouched({});
    setStep('form');
  };

  const fieldTarget = (key: string) =>
    document.querySelector<HTMLElement>(key === 'sources' ? '#watchValues' : `[data-field="${key}"] input:not([type="radio"]), [data-field="${key}"] button`);

  /** Scrolls to and focuses the field behind a recap link or a failed save. */
  const focusField = (key: string) => {
    const target = fieldTarget(key);
    target?.scrollIntoView({ block: 'center' });
    target?.focus();
  };

  /** The first field with a problem, in the order the user sees them on screen. */
  const focusFirstProblem = (keys: string[]) => {
    const targets = keys.map(fieldTarget).filter((t): t is HTMLElement => t !== null);
    targets.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    targets[0]?.scrollIntoView({ block: 'center' });
    targets[0]?.focus();
  };

  const save = () => {
    if (problems.length > 0) {
      problems.forEach((x) => touch(x.key));
      focusFirstProblem(problems.map((x) => x.key));
      return;
    }
    onSave(
      {
        id: initial?.id ?? `a${Date.now()}`,
        name: draft.name.trim(),
        typeId: draft.typeId,
        channelIds: draft.channelIds,
        custom: draft.channelIds.includes(CUSTOM_CHANNEL) ? draft.custom : undefined,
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
          <span className="al-type__icon" data-group={t.group} data-type={t.id} aria-hidden="true">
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
            <FormField label={rateDirection(c.metric) === 'below' ? 'Is below' : 'Is above'} htmlFor="value" error={shown('value')} className="al-w-130">
              <div data-field="value">
                <PercentInput id="value" value={c.value} error={shown('value') !== ''} onChange={(v) => { updateConfig({ value: v }); untouch('value'); }} onBlur={() => touch('value')} />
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
          {m.rec !== null && (
            <p className="al-help al-help--rec">
              Recommended:{' '}
              <button type="button" className="al-link" onClick={() => updateConfig({ value: m.rec ?? '' })} title="Use the recommended value">
                {m.rec}%
              </button>
            </p>
          )}
        </CardSection>
      );
    }
    if (draft.typeId === 'pmdom' || draft.typeId === 'pmfbl') {
      const rec = PM_REC[draft.typeId];
      return (
        <CardSection title="Condition" description="Trigger alert when this happens">
          <FormField label="Spam rate is at or above" htmlFor="pmValue" error={shown('pm')} className="al-w-130">
            <div data-field="pm">
              <PercentInput id="pmValue" value={c.pmValue} error={shown('pm') !== ''} onChange={(v) => { updateConfig({ pmValue: v }); untouch('pm'); }} onBlur={() => touch('pm')} />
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
      const setLimit = (i: number, v: string) => {
        updateConfig({ limits: c.limits.map((x, j) => (j === i ? v : x)) });
        untouch('limits');
      };
      return (
        <CardSection title="Condition" description="Trigger alert when this happens">
          <p className="al-help al-help--lead">A subaccount&apos;s usage reaches these shares of its monthly limit.</p>
          <div className="al-limits" data-field="limits">
            {c.limits.map((v, i) => (
              <div className="al-limit-row" key={i}>
                <div className="al-w-130">
                  <PercentInput id={`limit-${i}`} label={`Threshold ${i + 1}, percent`} value={v} error={shown('limits') !== ''} onChange={(x) => setLimit(i, x)} onBlur={() => touch('limits')} />
                </div>
                <button type="button" className="al-icon-btn" aria-label={`Remove threshold ${i + 1}`} onClick={() => { updateConfig({ limits: c.limits.filter((_, j) => j !== i) }); untouch('limits'); }}>
                  <Icon name="ui/bin-gen2" size={16} />
                </button>
              </div>
            ))}
            <div className="al-limit-row">
              <div className="al-w-130">
                <PercentInput id="limit-fixed" label="Final threshold, fixed at 100 percent" value="100" disabled onChange={() => undefined} />
              </div>
              {c.limits.length < MAX_LIMITS && (
                <button type="button" className="al-icon-btn" aria-label="Add threshold" onClick={() => { updateConfig({ limits: [...c.limits, ''] }); untouch('limits'); }}>
                  <Icon name="feedback/add-circle-gen1" size={16} />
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
    return (
      <CardSection title="Filter" description="Which sources this alert monitors.">
        <SourcePicker sources={draft.config.sources} error={shown('sources')} onTouch={() => touch('sources')} onChange={(sources) => { updateConfig({ sources }); untouch('sources'); }} />
      </CardSection>
    );
  };

  const groupName = (id: string) => channelSets.find((s) => s.id === id)?.name ?? 'Default';
  const addGroup = (id: string) => {
    if (id === '' || draft.channelIds.includes(id)) return;
    update({ channelIds: [...draft.channelIds, id] });
    untouch('groups');
  };
  const removeGroup = (id: string) => {
    const channelIds = draft.channelIds.filter((x) => x !== id);
    // Removing the Custom chip also discards what was typed for this alert.
    update(id === CUSTOM_CHANNEL ? { channelIds, custom: { emails: [], slack: [], webhooks: [] } } : { channelIds });
    if (channelIds.length === 0) touch('groups');
  };
  const addable = [
    ...channelSets.filter((s) => !draft.channelIds.includes(s.id)).map((s) => ({ value: s.id, label: s.id === defaultChannelId && s.name !== 'Default' ? `${s.name} (default)` : s.name })),
    ...(draft.channelIds.includes(CUSTOM_CHANNEL) ? [] : [{ value: CUSTOM_CHANNEL, label: 'Custom for this alert only' }]),
  ];
  const customOn = draft.channelIds.includes(CUSTOM_CHANNEL);
  const customCount = draft.custom.emails.length + draft.custom.slack.length + draft.custom.webhooks.length;

  const renderChannels = () => (
    <CardSection title="Recipients" description="Where alerts are sent.">
      <FormField label="Recipient groups" htmlFor="channel" error={shown('groups')}>
        <div data-field="groups">
          <Select id="channel" value="" placeholder={addable.length === 0 ? 'All groups added' : 'Add a group'} disabled={addable.length === 0} options={addable} onChange={addGroup} />
        </div>
      </FormField>
      {draft.channelIds.length > 0 && (
        <div className="al-chips">
          {draft.channelIds.map((id) => (
            <Tag key={id} onRemove={() => removeGroup(id)}>
              {id === CUSTOM_CHANNEL ? `Custom (${customCount})` : groupName(id)}
            </Tag>
          ))}
        </div>
      )}
      {draft.channelIds.length > 1 && <p className="al-help">Someone in more than one group gets a single message.</p>}
      <button type="button" className="al-link al-link--start" onClick={onOpenChannelSettings}>
        Manage recipient groups
      </button>
      {customOn && (
        <div className="al-custom" data-field="custom">
          <h3 className="al-custom__title" role="status">
            Custom recipients ({customCount})
          </h3>
          <CustomRecipients
            value={draft.custom}
            slackOn={slackOn}
            onDisconnect={() => setSlackOn(false)}
            onChange={(custom) => { update({ custom }); untouch('custom'); }}
            onOpenChannelSettings={onOpenChannelSettings}
          />
          {shown('custom') && (
            <p className="al-error" role="alert">
              {shown('custom')}
            </p>
          )}
        </div>
      )}
    </CardSection>
  );

  const who = (() => {
    const groups = draft.channelIds.filter((id) => id !== CUSTOM_CHANNEL).map((id) => `**${groupName(id)}**`);
    const list = groups.length > 1 ? `${groups.slice(0, -1).join(', ')} and ${groups[groups.length - 1]}` : groups[0];
    const parts = [
      groups.length === 0 ? '' : groups.length === 1 ? `the ${list} group` : `the ${list} groups`,
      customOn ? (draft.custom.emails.length + draft.custom.slack.length + draft.custom.webhooks.length === 0 ? '[[add a recipient|custom]]' : '**custom recipients**') : '',
    ].filter(Boolean);
    return parts.length === 0 ? '[[choose a group|groups]]' : parts.join(' and ');
  })();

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
            ? 'This alert will not be triggered until at least one subaccount has a monthly limit.'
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
      <span className="al-type__icon" data-group={t.group} data-type={t.id} aria-hidden="true">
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
            autoFocus={mode !== 'edit'}
            value={draft.name}
            error={shown('name') !== ''}
            placeholder={draft.typeId === 'rate' ? 'For example: High complaint rate, marketing' : 'Alert name'}
            onChange={(v) => { update({ name: v }); untouch('name'); }}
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
                {renderRecap(
                  `${draft.name.trim() === '' ? '[[name this alert|name]]' : `**${draft.name.trim()}**`} will notify ${who} ${conditionSentence(draft.typeId, draft.config)}`,
                  focusField,
                )}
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
                {mode === 'edit' ? 'Save' : 'Create alert'}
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

/** Renders the recap: **bold** for chosen values, [[label|field]] for values still missing (a link to that field). */
const renderRecap = (text: string, onFocus: (key: string) => void) =>
  text.split(/(\*\*.+?\*\*|\[\[.+?\]\])/).map((part, i) => {
    if (part.startsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('[[')) {
      const [label, key] = part.slice(2, -2).split('|');
      return (
        <button type="button" className="al-link al-link--inline" key={i} onClick={() => onFocus(key)}>
          [{label}]
        </button>
      );
    }
    return part;
  });

/** Recipients of a group as flat chips; the rest collapse into "+N more". */
type CustomType = 'email' | 'slack' | 'webhook';
const CUSTOM_TYPES: { value: CustomType; label: string }[] = [
  { value: 'email', label: 'Email' },
  { value: 'slack', label: 'Slack channel' },
  { value: 'webhook', label: 'Webhook' },
];

interface CustomRecipientsProps {
  value: CustomDest;
  slackOn: boolean;
  onDisconnect: () => void;
  onChange: (v: CustomDest) => void;
  onOpenChannelSettings: () => void;
}

/** Same layout as "Add recipients" + "Recipients (N)" in the Create group form. */
const CustomRecipients = ({ value, slackOn, onDisconnect, onChange, onOpenChannelSettings }: CustomRecipientsProps) => {
  const [type, setType] = useState<CustomType>('email');
  const [emailIn, setEmailIn] = useState('');
  const [hookIn, setHookIn] = useState('');
  const [emailErr, setEmailErr] = useState('');
  const [hookErr, setHookErr] = useState('');
  const [signingKey, setSigningKey] = useState(() => newKey());
  const total = value.emails.length + value.slack.length + value.webhooks.length;

  const addEmail = () => {
    const v = emailIn.trim();
    if (v === '') return;
    if (!EMAIL_RE.test(v)) return setEmailErr('Enter a valid email address.');
    if (value.emails.includes(v)) return setEmailErr('That address is already added.');
    onChange({ ...value, emails: [...value.emails, v] });
    setEmailIn('');
    setEmailErr('');
  };
  const addHook = () => {
    const v = hookIn.trim();
    if (v === '') return;
    if (!/^https?:\/\//i.test(v)) return setHookErr('Enter a URL that starts with https://.');
    if (value.webhooks.includes(v)) return setHookErr('That URL is already added.');
    onChange({ ...value, webhooks: [...value.webhooks, v] });
    setHookIn('');
    setHookErr('');
  };
  const onEnter = (add: () => void) => (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      add();
    }
  };
  const left = SLACK_CHANNELS.filter((c) => !value.slack.includes(c));

  return (
    <>
      <div className="al-custom__section">
        <RadioGroup name="custom-type" label="Recipient type" value={type} options={CUSTOM_TYPES} onChange={(v) => setType(v as CustomType)} />
        {slackOn && type === 'slack' && (
          <div className="al-connected-row">
            <p className="al-connected">
              Connected to <strong>{SLACK_WORKSPACE.replace(/ workspace$/, '')}</strong> Slack workspace
            </p>
            <button type="button" className="al-link" onClick={onDisconnect}>
              Disconnect
            </button>
          </div>
        )}
        {type === 'email' && (
          <FormField label="Add email address" htmlFor="custom-email" error={emailErr}>
            <div className="al-addrow" onKeyDown={onEnter(addEmail)}>
              <TextInput id="custom-email" value={emailIn} error={emailErr !== ''} placeholder="name@company.com" onChange={(v) => { setEmailIn(v); setEmailErr(''); }} />
              <Button hierarchy="primary" className="al-add" disabled={emailIn.trim() === ''} onClick={addEmail}>
                Add
              </Button>
            </div>
          </FormField>
        )}
        {type === 'slack' &&
          (slackOn ? (
            <>
              <FormField label="Add Slack channel" htmlFor="custom-slack">
                <Select
                  id="custom-slack"
                  value=""
                  placeholder={left.length === 0 ? 'All channels added' : 'Choose a channel'}
                  disabled={left.length === 0}
                  options={left.map((c) => ({ value: c, label: c }))}
                  onChange={(v) => onChange({ ...value, slack: [...value.slack, v] })}
                />
              </FormField>
              <div className="al-callout">
                <p>If the slack channel you’re looking for isn’t in the list, you can subscribe to it using this slack command:</p>
                <p className="al-callout__command">{SLACK_COMMAND}</p>
              </div>
            </>
          ) : (
            <p className="al-help">
              Slack isn’t connected.{' '}
              <button type="button" className="al-link" onClick={onOpenChannelSettings}>
                Connect it in Alert settings
              </button>
            </p>
          ))}
        {type === 'webhook' && (
          <FormField label="Webhook Post URL" htmlFor="custom-hook" error={hookErr}>
            <div className="al-addrow" onKeyDown={onEnter(addHook)}>
              <TextInput id="custom-hook" value={hookIn} error={hookErr !== ''} placeholder="https://example.com" onChange={(v) => { setHookIn(v); setHookErr(''); }} />
              <Button hierarchy="primary" className="al-add" disabled={hookIn.trim() === ''} onClick={addHook}>
                Add
              </Button>
            </div>
          </FormField>
        )}
        {type === 'webhook' && <SigningKey value={signingKey} onChange={setSigningKey} />}
      </div>
      <div className="al-custom__section al-custom__section--tight">
        {total === 0 ? (
          <p className="al-help al-help--body">No custom recipients yet.</p>
        ) : (
          <div className="al-chips">
            {value.emails.map((v) => (
              <Tag key={`e:${v}`} onRemove={() => onChange({ ...value, emails: value.emails.filter((x) => x !== v) })}>
                {v}
              </Tag>
            ))}
            {value.slack.map((v) => (
              <Tag key={`s:${v}`} onRemove={() => onChange({ ...value, slack: value.slack.filter((x) => x !== v) })}>
                {v}
              </Tag>
            ))}
            {value.webhooks.map((v) => (
              <Tag key={`w:${v}`} onRemove={() => onChange({ ...value, webhooks: value.webhooks.filter((x) => x !== v) })}>
                {v}
              </Tag>
            ))}
          </div>
        )}
      </div>
    </>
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
// Spam rate types (Google Postmaster) get a "ban" glyph, with their own red tile (see alerts.css).
const SPAM_PATH = 'M9 2.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z M4.4 4.4l9.2 9.2';
const TYPE_PATHS: Partial<Record<TypeId, string>> = { bulk: VALIDATION_PATH, preview: VALIDATION_PATH, pmdom: SPAM_PATH, pmfbl: SPAM_PATH };

const GroupIcon = ({ group, typeId }: { group: GroupId; typeId?: TypeId }) => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d={(typeId && TYPE_PATHS[typeId]) || GROUP_PATHS[group]} />
  </svg>
);
