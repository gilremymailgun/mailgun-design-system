import { useEffect, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Button } from '@ds/components/Button/Button';
import { Tag } from '@ds/components/Tag/Tag';
import { SLACK_CHANNELS, SLACK_COMMAND, SLACK_WORKSPACE, destinationCount } from './data';
import type { Alert, ChannelSet } from './data';
import { CardSection, FormField, OverflowMenu, RadioGroup, Select, TextInput } from './controls';
import { useSlackConnection } from './useSlackConnection';
import { AlertPicker } from './AlertPicker';
import { Icon } from '@ds/icons/Icon';

/* Manage Notification groups in a side panel: a list of groups, then an edit / create form. */

interface Props {
  sets: ChannelSet[];
  alerts: Alert[];
  onChange: (sets: ChannelSet[]) => void;
  onClose: () => void;
  /** Group used by alerts that do not choose another. */
  defaultId: string;
  onDefaultChange: (id: string) => void;
  /** Sets which alerts use a group: listed alerts move to it, others that used it fall back to the Default group. */
  onAssign: (setId: string, alertIds: string[]) => void;
}

const LOCKED_REASON = 'Every alert needs a group. To change the notification group, edit the alert or select it from a different group.';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_RE = /^https?:\/\/\S+$/i;

type View = { kind: 'list' } | { kind: 'form'; id: string | null };

export const ChannelSettingsPanel = ({ sets, alerts, onChange, onClose, defaultId, onDefaultChange, onAssign }: Props) => {
  const [view, setView] = useState<View>({ kind: 'list' });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const usedBy = (id: string) => alerts.filter((a) => a.channelId === id);
  /** Deleting a group sends the alerts that used it back to the default group. */
  const deleteSet = (id: string) => {
    onAssign(defaultId, [...usedBy(defaultId), ...usedBy(id)].map((a) => a.id));
    onChange(sets.filter((x) => x.id !== id));
  };

  return (
    <div className="al-overlay al-overlay--top" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="al-panel" role="dialog" aria-modal="true" aria-label="Notification groups">
        {view.kind === 'list' ? (
          <>
            <header className="al-panel__head al-panel__head--display">
              <h1>Notification groups</h1>
            </header>
            <div className="al-panel__body">
              <p className="al-intro">Create groups of emails, Slack channels and webhooks so an alert can notify all of its recipients at once.</p>
              <CardSection
                title="Groups"
                action={
                  <button type="button" className="al-ghost" onClick={() => setView({ kind: 'form', id: null })}>
                    <Icon name="navigate/plus-gen2" />
                    Create group
                  </button>
                }
              >
                {[...sets].sort((a, b) => Number(b.id === defaultId) - Number(a.id === defaultId)).map((s) => (
                  <div className="al-pick-row" key={s.id}>
                    <div className="al-pick-row__text">
                      <p className="al-pick-row__name">
                        <button type="button" className="al-link al-link--bold" onClick={() => setView({ kind: 'form', id: s.id })}>
                          {s.name}
                        </button>
                        {s.id === defaultId && <span className="al-default-tag">Default</span>}
                      </p>
                      <div className="al-pick-row__meta">
                        <span className="al-pick-row__desc">
                          {destinationCount(s)} {destinationCount(s) === 1 ? 'recipient' : 'recipients'}
                        </span>
                        <span className="al-pick-row__dot" aria-hidden="true">
                          ·
                        </span>
                        <AlertPicker
                        compact
                        alerts={alerts}
                        value={usedBy(s.id).map((a) => a.id)}
                        groupName={(a) => sets.find((x) => x.id === a.channelId)?.name ?? 'another group'}
                        locked={s.id === defaultId ? (a) => a.channelId === s.id : undefined}
                        lockedReason={LOCKED_REASON}
                        onApply={(ids) => onAssign(s.id, ids)}
                        />
                      </div>
                    </div>
                    <OverflowMenu
                      label={`More actions for ${s.name}`}
                      items={[
                        { label: 'Edit', onSelect: () => setView({ kind: 'form', id: s.id }) },
                        ...(s.id !== defaultId ? [{ label: 'Make default', onSelect: () => onDefaultChange(s.id) }] : []),
                        ...(s.id !== defaultId ? [{ label: 'Delete', danger: true, onSelect: () => deleteSet(s.id) }] : []),
                      ]}
                    />
                  </div>
                ))}
              </CardSection>
            </div>
            <footer className="al-panel__foot">
              <div className="al-panel__actions">
                <Button hierarchy="secondary" onClick={onClose}>
                  Cancel
                </Button>
                <Button hierarchy="primary" onClick={onClose}>
                  Done
                </Button>
              </div>
            </footer>
          </>
        ) : (
          <ChannelForm
            key={view.id ?? 'new'}
            existing={view.id ? sets.find((s) => s.id === view.id) : undefined}
            taken={sets.filter((s) => s.id !== view.id).map((s) => s.name.toLowerCase())}
            onBack={() => setView({ kind: 'list' })}
            onSave={(set) => {
              onChange(view.id ? sets.map((s) => (s.id === set.id ? set : s)) : [...sets, set]);
              setView({ kind: 'list' });
            }}
          />
        )}
      </aside>
    </div>
  );
};

interface FormProps {
  existing?: ChannelSet;
  taken: string[];
  onBack: () => void;
  onSave: (set: ChannelSet) => void;
}

type RecipientType = 'email' | 'slack' | 'webhook';
const RECIPIENT_TYPES: Array<{ value: RecipientType; label: string }> = [
  { value: 'email', label: 'Email' },
  { value: 'slack', label: 'Slack channel' },
  { value: 'webhook', label: 'Webhook' },
];

const ChannelForm = ({ existing, taken, onBack, onSave }: FormProps) => {
  const [name, setName] = useState(existing?.name ?? '');
  const [nameTouched, setNameTouched] = useState(false);
  const [rtype, setRtype] = useState<RecipientType>('email');
  const [emails, setEmails] = useState<string[]>(existing?.emails ?? []);
  const [slack, setSlack] = useState<string[]>(existing?.slack ?? []);
  const [webhooks, setWebhooks] = useState<string[]>(existing?.webhooks ?? []);
  const [emailIn, setEmailIn] = useState('');
  const [hookIn, setHookIn] = useState('');
  const [emailErr, setEmailErr] = useState('');
  const [hookErr, setHookErr] = useState('');
  const [slackOn, setSlackOn] = useSlackConnection();
  const [signingKey, setSigningKey] = useState<string>(existing?.signingKey ?? '');
  const [revealKey, setRevealKey] = useState(false);
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [copied, setCopied] = useState(false);

  const nameErr = name.trim() === '' ? 'Name this group.' : taken.includes(name.trim().toLowerCase()) ? 'That name is already used.' : '';
  const total = emails.length + slack.length + webhooks.length;
  const valid = nameErr === '' && total > 0;

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(signingKey);
    } catch {
      /* clipboard unavailable: still show the confirmation so the flow is testable */
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const addEmail = () => {
    const v = emailIn.trim();
    if (v === '') return;
    if (!EMAIL_RE.test(v)) return setEmailErr('Enter a valid email address.');
    if (emails.includes(v)) return setEmailErr('That email address is already in this group.');
    setEmails([...emails, v]);
    setEmailIn('');
    setEmailErr('');
  };
  const addHook = () => {
    const v = hookIn.trim();
    if (v === '') return;
    if (!URL_RE.test(v)) return setHookErr('Enter a URL that starts with https://.');
    if (webhooks.includes(v)) return setHookErr('That URL is already in this group.');
    setWebhooks([...webhooks, v]);
    if (signingKey === '') setSigningKey(newKey());
    setHookIn('');
    setHookErr('');
  };
  const onEnter = (add: () => void) => (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      add();
    }
  };

  const save = () => {
    if (!valid) return;
    onSave({ id: existing?.id ?? `set${Date.now()}`, name: name.trim(), emails, slack, webhooks, signingKey: webhooks.length > 0 ? signingKey || newKey() : undefined });
  };

  return (
    <>
      <header className="al-panel__head al-panel__head--display">
        <h1>{existing ? 'Edit group' : 'Create group'}</h1>
      </header>
      <div className="al-panel__body">
        {existing && (
          <button type="button" className="al-link al-link--bold al-back al-back--icon" onClick={onBack}>
            <Icon name="navigate/chevron-left-gen2" />
            Back
          </button>
        )}
        <FormField label="Name" htmlFor="cs-name" error={nameTouched ? nameErr : ''}>
          <TextInput id="cs-name" value={name} error={nameTouched && nameErr !== ''} placeholder="For example: Deliverability team" onChange={setName} onBlur={() => setNameTouched(true)} />
        </FormField>

        <section className="al-box" aria-labelledby="box-add">
          <div className="al-box__head">
            <h2 className="al-box__title" id="box-add">
              Add recipients
            </h2>
            {slackOn && <OverflowMenu label="Add recipients options" items={[{ label: 'Disconnect Slack', danger: true, onSelect: () => setSlackOn(false) }]} />}
          </div>
          <div className="al-box__body">
            <RadioGroup name="recipient-type" label="Recipient type" value={rtype} options={RECIPIENT_TYPES} onChange={(v) => setRtype(v as RecipientType)} />
            {slackOn && (
              <p className="al-connected">
                Connected to <strong>{SLACK_WORKSPACE.replace(/ workspace$/, "")}</strong> Slack workspace
              </p>
            )}

            {rtype === 'email' && (
              <FormField label="Add email address" htmlFor="cs-email" error={emailErr}>
                <div className="al-addrow" onKeyDown={onEnter(addEmail)}>
                  <TextInput id="cs-email" value={emailIn} error={emailErr !== ''} placeholder="name@company.com" onChange={(v) => { setEmailIn(v); setEmailErr(''); }} />
                  <Button hierarchy="primary" className="al-add" disabled={emailIn.trim() === ''} onClick={addEmail}>
                    Add
                  </Button>
                </div>
              </FormField>
            )}

            {rtype === 'slack' &&
              (slackOn ? (
                <>
                  <FormField label="Add Slack channel" htmlFor="cs-slack">
                    <Select
                      id="cs-slack"
                      value=""
                      placeholder={SLACK_CHANNELS.every((c) => slack.includes(c)) ? 'All channels added' : 'Choose a channel'}
                      disabled={SLACK_CHANNELS.every((c) => slack.includes(c))}
                      options={SLACK_CHANNELS.filter((c) => !slack.includes(c)).map((c) => ({ value: c, label: c }))}
                      onChange={(v) => setSlack([...slack, v])}
                    />
                  </FormField>
                  <div className="al-callout">
                    <p>If the slack channel you’re looking for isn’t in the list, you can subscribe to it using this slack command:</p>
                    <p className="al-callout__command">{SLACK_COMMAND}</p>
                  </div>
                </>
              ) : (
                <>
                  <p className="al-help al-help--body">Connect Slack to send notifications to your Slack channels.</p>
                  <Button hierarchy="secondary" size="small" className="al-start" onClick={() => setSlackOn(true)}>
                    Connect Slack
                  </Button>
                  {slack.length > 0 && <p className="al-help">Notifications to this group’s Slack channels are paused until Slack is connected again.</p>}
                </>
              ))}

            {rtype === 'webhook' && (
              <>
                <FormField label="Add webhook URL" htmlFor="cs-hook" error={hookErr}>
                  <div className="al-addrow" onKeyDown={onEnter(addHook)}>
                    <TextInput id="cs-hook" value={hookIn} error={hookErr !== ''} placeholder="https://" onChange={(v) => { setHookIn(v); setHookErr(''); }} />
                    <Button hierarchy="primary" className="al-add" disabled={hookIn.trim() === ''} onClick={addHook}>
                      Add
                    </Button>
                  </div>
                </FormField>
                {webhooks.length > 0 && signingKey !== '' && (
                  <div className="al-key">
                    <p className="al-label">HTTP webhook signing key (optional)</p>
                    <div className="al-key__row">
                      <code className="al-key__value">{revealKey ? signingKey : `**********${signingKey.slice(-5)}`}</code>
                      <div className="al-key__actions">
                        <button type="button" className="al-keybtn" aria-label="Copy signing key" title="Copy" onClick={copyKey}>
                          <Icon name="ui/copy-gen2" />
                        </button>
                        <button type="button" className="al-keybtn" aria-label={revealKey ? 'Hide signing key' : 'Show signing key'} aria-pressed={revealKey} title={revealKey ? 'Hide' : 'Show'} onClick={() => setRevealKey(!revealKey)}>
                          <EyeIcon off={revealKey} />
                        </button>
                        <button type="button" className="al-keybtn" aria-label="Regenerate signing key" title="Regenerate" onClick={() => setConfirmRegen(true)}>
                          <Icon name="arrows/restart-gen1" />
                        </button>
                      </div>
                    </div>
                    <p className="al-help" role="status">
                      {copied ? 'Copied to clipboard.' : 'This key is used to sign all HTTP payloads that we send to your webhook receivers.'}
                    </p>
                    {confirmRegen && (
                      <div className="al-key__confirm" role="alert">
                        <p className="al-help al-help--body">Regenerate the key? The current key stops working, so update your webhook receivers with the new one.</p>
                        <div className="al-key__confirm-actions">
                          <Button
                            hierarchy="secondary-dark"
                            size="small"
                            onClick={() => {
                              setSigningKey(newKey());
                              setRevealKey(true);
                              setConfirmRegen(false);
                            }}
                          >
                            Regenerate
                          </Button>
                          <Button hierarchy="tertiary" size="small" onClick={() => setConfirmRegen(false)}>
                            Cancel
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        <section className="al-box" aria-labelledby="box-recipients">
          <div className="al-box__head">
            <h2 className="al-box__title" id="box-recipients" role="status">
              Recipients ({total})
            </h2>
            {total > 0 && (
              <OverflowMenu
                label="Recipients options"
                items={[
                  {
                    label: 'Remove all recipients',
                    danger: true,
                    onSelect: () => {
                      setEmails([]);
                      setSlack([]);
                      setWebhooks([]);
                    },
                  },
                ]}
              />
            )}
          </div>
          <div className="al-box__body">
            {total === 0 ? (
              <p className="al-help">Add at least one recipient.</p>
            ) : (
              <div className="al-chips">
                {emails.map((v) => (
                  <Tag key={`e:${v}`} onRemove={() => setEmails(emails.filter((x) => x !== v))}>
                    {v}
                  </Tag>
                ))}
                {slack.map((v) => (
                  <Tag key={`s:${v}`} onRemove={() => setSlack(slack.filter((x) => x !== v))}>
                    {v}
                  </Tag>
                ))}
                {webhooks.map((v) => (
                  <Tag key={`w:${v}`} onRemove={() => setWebhooks(webhooks.filter((x) => x !== v))}>
                    {v}
                  </Tag>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
      <footer className="al-panel__foot">
        <div className="al-panel__actions">
          <Button hierarchy="tertiary" onClick={onBack}>
            Cancel
          </Button>
          <Button hierarchy="primary" onClick={save} disabled={!valid}>
            {existing ? 'Save' : 'Create'}
          </Button>
        </div>
      </footer>
    </>
  );
};

/* ---------------- Webhook signing key helpers ---------------- */

const newKey = (): string => {
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

const EyeIcon = ({ off }: { off: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M1.5 8s2.3-4.5 6.5-4.5S14.5 8 14.5 8 12.2 12.5 8 12.5 1.5 8 1.5 8z" />
    <circle cx="8" cy="8" r="2" />
    {off && <path d="M2.5 2.5l11 11" />}
  </svg>
);
