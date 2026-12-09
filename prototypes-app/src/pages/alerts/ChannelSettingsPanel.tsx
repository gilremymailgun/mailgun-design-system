import { useEffect, useState } from 'react';
import type { ClipboardEvent, KeyboardEvent } from 'react';
import { Button } from '@ds/components/Button/Button';
import { Tag } from '@ds/components/Tag/Tag';
import { Toggle } from '@ds/components/Toggle/Toggle';
import { SLACK_CHANNELS, SLACK_COMMAND, SLACK_WORKSPACE, destinationCount } from './data';
import type { Alert, ChannelSet } from './data';
import { FormField, OverflowMenu, Select, TextInput } from './controls';
import { useSlackConnection } from './useSlackConnection';
import { AlertPicker } from './AlertPicker';
import { SigningKey, newKey } from './SigningKey';
import { Icon } from '@ds/icons/Icon';
import { Dialog } from '@ds/components/Dialog/Dialog';

/* Alert settings side panel: manage recipient groups: a list of groups, then an edit / create form. */

interface Props {
  sets: ChannelSet[];
  alerts: Alert[];
  onChange: (sets: ChannelSet[]) => void;
  onClose: () => void;
  /** Group used by alerts that do not choose another. */
  defaultId: string;
  /** Sets which alerts use a group: listed alerts add it, the others drop it. An alert left with no group falls back to the Default group. */
  onAssign: (setId: string, alertIds: string[]) => void;
}

const LOCKED_REASON = 'Alerts need at least 1 recipient. Assign a different group or recipients to this alert first.';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_RE = /^https?:\/\/\S+$/i;

type View = { kind: 'list' } | { kind: 'form'; id: string | null };

export const ChannelSettingsPanel = ({ sets, alerts, onChange, onClose, defaultId, onAssign }: Props) => {
  const [view, setView] = useState<View>({ kind: 'list' });
  /** Group waiting for the user to confirm its deletion. */
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const usedBy = (id: string) => alerts.filter((a) => a.channelIds.includes(id));
  /** Deleting a group removes it from every alert; an alert left with no group goes back to the Default group. */
  const deleteSet = (id: string) => {
    onAssign(id, []);
    onChange(sets.filter((x) => x.id !== id));
  };
  /** Alerts that send only to this group: they would move to the Default group. Deleting a group nobody depends on needs no confirmation. */
  const dependents = (id: string) => alerts.filter((a) => a.channelIds.length === 1 && a.channelIds[0] === id);
  const requestDelete = (id: string) => (dependents(id).length > 0 ? setConfirmId(id) : deleteSet(id));
  const confirming = confirmId ? sets.find((x) => x.id === confirmId) : undefined;
  const confirmingAlerts = confirmId ? dependents(confirmId) : [];
  const defaultName = sets.find((x) => x.id === defaultId)?.name ?? 'Default';

  return (
    <div className="al-overlay al-overlay--top" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="al-panel" role="dialog" aria-modal="true" aria-label="Alert settings">
        {view.kind === 'list' ? (
          <>
            <header className="al-panel__head al-panel__head--display">
              <h1>Alert settings</h1>
            </header>
            <div className="al-panel__body">
              <p className="al-intro">Create groups of emails, Slack channels and webhooks so an alert can notify all of its recipients at once.</p>
              <section className="al-groups" aria-labelledby="groups-label">
                <div className="al-groups__head">
                  <h2 className="al-groups__label" id="groups-label">
                    Recipient groups
                  </h2>
                  <Button hierarchy="secondary" size="small" iconPosition="leading" icon={<Icon name="navigate/plus-gen2" />} onClick={() => setView({ kind: 'form', id: null })}>
                    Create
                  </Button>
                </div>
                <div className="al-groups__list">
                  {[...sets].sort((a, b) => Number(b.id === defaultId) - Number(a.id === defaultId)).map((s) => (
                    <div className="al-grp" key={s.id}>
                      <span className={`al-grp__tile${s.id === defaultId ? ' al-grp__tile--default' : ''}`} title={s.id === defaultId ? 'Default group' : undefined} aria-hidden="true">
                        <BellIcon />
                      </span>
                      <div className="al-grp__text">
                        <p className="al-grp__name">
                          <button type="button" className="al-link al-link--bold" onClick={() => setView({ kind: 'form', id: s.id })}>
                            {s.name}
                          </button>
                          {s.id === defaultId && <span className="al-sr"> (default group)</span>}
                        </p>
                        <div className="al-grp__meta">
                          <span>
                            {destinationCount(s)} {destinationCount(s) === 1 ? 'recipient' : 'recipients'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <AlertPicker
                            compact
                            alerts={alerts}
                            value={usedBy(s.id).map((a) => a.id)}
                            locked={s.id === defaultId ? (a) => a.channelIds.length === 1 && a.channelIds[0] === s.id : undefined}
                            lockedReason={LOCKED_REASON}
                            onApply={(ids) => onAssign(s.id, ids)}
                          />
                        </div>
                      </div>
                      <OverflowMenu
                        label={`More actions for ${s.name}`}
                        items={[
                          { label: 'Edit', onSelect: () => setView({ kind: 'form', id: s.id }) },
                          ...(s.id !== defaultId ? [{ label: 'Delete', danger: true, onSelect: () => requestDelete(s.id) }] : []),
                        ]}
                      />
                    </div>
                  ))}
                </div>
              </section>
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
            isDefault={view.id === defaultId}
            taken={sets.filter((s) => s.id !== view.id).map((s) => s.name.toLowerCase())}
            onBack={() => setView({ kind: 'list' })}
            onSave={(set) => {
              onChange(view.id ? sets.map((s) => (s.id === set.id ? set : s)) : [...sets, set]);
              setView({ kind: 'list' });
            }}
          />
        )}
      </aside>
      {confirming && (
        <Dialog
          title="Are you sure?"
          onClose={() => setConfirmId(null)}
          actions={
            <>
              <Button hierarchy="tertiary" onClick={() => setConfirmId(null)}>Cancel</Button>
              <Button
                hierarchy="destructive"
                onClick={() => {
                  setConfirmId(null);
                  deleteSet(confirming.id);
                }}
              >
                Delete
              </Button>
            </>
          }
        >
          <p style={{ margin: 0 }}>
            {confirmingAlerts.length === 1 ? (
              <>Deleting the <strong>"{confirming.name}"</strong> group means the <strong>"{confirmingAlerts[0].name}"</strong> alert will use the <strong>{defaultName}</strong> group instead, because it has no other recipients.</>
            ) : (
              <>Deleting the <strong>"{confirming.name}"</strong> group means <strong>{confirmingAlerts.length} alerts</strong> will use the <strong>{defaultName}</strong> group instead, because they have no other recipients.</>
            )}
          </p>
        </Dialog>
      )}
    </div>
  );
};

interface FormProps {
  existing?: ChannelSet;
  /** The default group keeps its name. */
  isDefault?: boolean;
  taken: string[];
  onBack: () => void;
  onSave: (set: ChannelSet) => void;
}

type RecipientType = 'email' | 'slack' | 'webhook';
const RECIPIENT_TYPES: Array<{ value: RecipientType; label: string }> = [
  { value: 'email', label: 'Email' },
  { value: 'slack', label: 'Slack' },
  { value: 'webhook', label: 'Webhook' },
];

const ChannelForm = ({ existing, isDefault, taken, onBack, onSave }: FormProps) => {
  const [name, setName] = useState(existing?.name ?? '');
  const [nameTouched, setNameTouched] = useState(false);
  /** An empty name is only flagged once the user has typed in the field, so leaving it untouched never shifts the form while they click the recipient type. */
  const [nameDirty, setNameDirty] = useState(false);
  /** Set when Create/Save is pressed with no recipient, so the empty state turns into an error. */
  const [recipientsTried, setRecipientsTried] = useState(false);
  const [rtype, setRtype] = useState<RecipientType>('email');
  const [emails, setEmails] = useState<string[]>(existing?.emails ?? []);
  const [slack, setSlack] = useState<string[]>(existing?.slack ?? []);
  const [webhooks, setWebhooks] = useState<string[]>(existing?.webhooks ?? []);
  const [emailIn, setEmailIn] = useState('');
  /** Addresses typed or pasted as tags, waiting for Add. */
  const [emailTags, setEmailTags] = useState<string[]>([]);
  const [hookIn, setHookIn] = useState('');
  const [emailErr, setEmailErr] = useState('');
  const [hookErr, setHookErr] = useState('');
  const [slackOn, setSlackOn] = useSlackConnection();
  const [signingKey, setSigningKey] = useState<string>(() => existing?.signingKey || newKey());

  const nameErr = name.trim() === '' ? 'Name this group.' : taken.includes(name.trim().toLowerCase()) ? 'That name is already used.' : '';
  const total = emails.length + slack.length + webhooks.length;
  const valid = nameErr === '' && total > 0;
  useEffect(() => {
    if (total > 0) setRecipientsTried(false);
  }, [total]);

  /**
   * Splits typed or pasted text on commas, spaces, semicolons and new lines. Valid new addresses become tags;
   * anything invalid stays in the field with an error. Returns the tags plus the text left over.
   */
  const tokenize = (text: string, finish: boolean) => {
    const parts = text.split(/[\s,;]+/);
    const tail = finish ? '' : (parts.pop() ?? '');
    const tags: string[] = [];
    const rest: string[] = [];
    let err = '';
    for (const part of parts.filter(Boolean)) {
      if (!EMAIL_RE.test(part)) {
        rest.push(part);
        err = rest.length === 1 ? 'Enter a valid email address.' : `${rest.length} addresses aren’t valid.`;
      } else if (emails.includes(part)) err = 'That email address is already in this group.';
      else if (![...emailTags, ...tags].includes(part)) tags.push(part);
    }
    return { tags, text: [...rest, tail].filter(Boolean).join(' '), err };
  };
  const onEmailText = (v: string) => {
    if (!/[\s,;]/.test(v)) {
      setEmailIn(v);
      setEmailErr('');
      return;
    }
    const r = tokenize(v, false);
    setEmailTags([...emailTags, ...r.tags]);
    setEmailIn(r.text);
    setEmailErr(r.err);
  };
  const onEmailPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const r = tokenize(`${emailIn} ${e.clipboardData.getData('text')}`, true);
    setEmailTags([...emailTags, ...r.tags]);
    setEmailIn(r.text);
    setEmailErr(r.err);
  };
  const addEmail = () => {
    const r = tokenize(emailIn, true);
    const all = [...emailTags, ...r.tags];
    if (all.length > 0) setEmails([...emails, ...all]);
    setEmailTags([]);
    setEmailIn(r.text);
    setEmailErr(r.err);
  };
  const addHook = () => {
    const v = hookIn.trim();
    if (v === '') return;
    if (!URL_RE.test(v)) return setHookErr('Enter a URL that starts with https://.');
    if (webhooks.includes(v)) return setHookErr('That URL is already in this group.');
    setWebhooks([...webhooks, v]);
    setHookIn('');
    setHookErr('');
  };
  const onEnter = (add: () => void) => (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      add();
    }
  };

  /** Focuses the control that adds a recipient of the type currently shown. */
  const focusAdder = () => {
    const el = document.getElementById(rtype === 'email' ? 'cs-email' : rtype === 'webhook' ? 'cs-hook' : 'cs-slack') ?? document.querySelector<HTMLElement>('.al-start');
    el?.scrollIntoView({ block: 'center' });
    el?.focus();
  };

  const save = () => {
    if (!valid) {
      // The button stays enabled: show what is missing and move focus to the first field that needs it.
      setNameTouched(true);
      setRecipientsTried(true);
      if (nameErr !== '' && !isDefault) document.getElementById('cs-name')?.focus();
      else focusAdder();
      return;
    }
    onSave({ id: existing?.id ?? `set${Date.now()}`, name: name.trim(), emails, slack, webhooks, signingKey: webhooks.length > 0 ? signingKey : undefined });
  };

  return (
    <>
      <header className="al-panel__head al-panel__head--display">
        <h1>{existing ? 'Edit group' : 'Create group'}</h1>
      </header>
      <div className="al-panel__body al-panel__body--form">
        {existing && (
          <button type="button" className="al-link al-link--bold al-back al-back--icon" onClick={onBack}>
            <Icon name="navigate/chevron-left-gen2" />
            Back
          </button>
        )}
        <section className="al-box al-box--group" aria-label="Group details">
          <div className="al-box__form">
            <FormField label="Name" htmlFor="cs-name" error={nameTouched ? nameErr : ''}>
              <TextInput id="cs-name" disabled={isDefault} autoFocus={!existing} value={name} error={nameTouched && nameErr !== ''} placeholder="For example: Deliverability team" onChange={(v) => { setName(v); setNameDirty(true); setNameTouched(false); }} onBlur={() => setNameTouched(nameDirty)} />
            </FormField>

            <div className="al-addblock">
              <h2 className="al-box__label">Add recipients</h2>
              <Toggle className="al-rtype" options={RECIPIENT_TYPES} value={rtype} onChange={(v) => setRtype(v as RecipientType)} />
              {slackOn && rtype === 'slack' && (
                <div className="al-connected-row">
                  <p className="al-connected">
                    Connected to <strong>{SLACK_WORKSPACE.replace(/ workspace$/, '')}</strong> Slack workspace
                  </p>
                  <button type="button" className="al-link" onClick={() => setSlackOn(false)}>
                    Disconnect
                  </button>
                </div>
              )}

              {rtype === 'email' && (
                <FormField label="Add email addresses" htmlFor="cs-email" error={emailErr} help={emailErr ? undefined : 'Paste or type several addresses'} hideLabel>
                  <div className="al-addrow" onKeyDown={onEnter(addEmail)}>
                    <div className="al-taginput" data-invalid={emailErr !== '' || undefined} onClick={(e) => (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.focus()}>
                      {emailTags.map((v) => (
                        <Tag key={v} onRemove={() => setEmailTags(emailTags.filter((x) => x !== v))}>
                          {v}
                        </Tag>
                      ))}
                      <input
                        id="cs-email"
                        className="al-taginput__input"
                        value={emailIn}
                        placeholder={emailTags.length === 0 ? 'name@company.com' : ''}
                        aria-invalid={emailErr !== '' || undefined}
                        onChange={(e) => onEmailText(e.target.value)}
                        onPaste={onEmailPaste}
                        onKeyDown={(e) => {
                          if (e.key === 'Backspace' && emailIn === '' && emailTags.length > 0) setEmailTags(emailTags.slice(0, -1));
                        }}
                      />
                    </div>
                    <Button hierarchy="primary" className="al-add" disabled={emailTags.length === 0 && emailIn.trim() === ''} onClick={addEmail}>
                      Add
                    </Button>
                  </div>
                </FormField>
              )}

              {rtype === 'slack' &&
                (slackOn ? (
                  <>
                    <FormField label="Add Slack channel" htmlFor="cs-slack" hideLabel>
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
                    <p className="al-help al-help--body">Connect Slack to send alerts to your Slack channels.</p>
                    <Button hierarchy="secondary" size="small" className="al-start" onClick={() => setSlackOn(true)}>
                      Connect Slack
                    </Button>
                    {slack.length > 0 && <p className="al-help">Alerts to this group’s Slack channels are paused until Slack is connected again.</p>}
                  </>
                ))}

              {rtype === 'webhook' && (
                <>
                  <FormField label="Webhook Post URL" htmlFor="cs-hook" error={hookErr} hideLabel>
                    <div className="al-addrow" onKeyDown={onEnter(addHook)}>
                      <TextInput id="cs-hook" value={hookIn} error={hookErr !== ''} placeholder="https://example.com" onChange={(v) => { setHookIn(v); setHookErr(''); }} />
                      <Button hierarchy="primary" className="al-add" disabled={hookIn.trim() === ''} onClick={addHook}>
                        Add
                      </Button>
                    </div>
                  </FormField>
                  <SigningKey value={signingKey} onChange={setSigningKey} />
                </>
              )}
            </div>

            <div className="al-recips">
              <div className="al-recips__head">
                <h2 className="al-box__title" id="box-recipients" role="status">
                  Recipients ({total})
                </h2>
                {total > 0 && (
                  <button
                    type="button"
                    className="al-link"
                    onClick={() => {
                      setEmails([]);
                      setSlack([]);
                      setWebhooks([]);
                    }}
                  >
                    Clear all
                  </button>
                )}
              </div>
              {total === 0 ? (
                <p className={recipientsTried ? 'al-error' : 'al-help'} role={recipientsTried ? 'alert' : undefined}>
                  Add at least one recipient.
                </p>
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
          </div>
        </section>
      </div>
      <footer className="al-panel__foot">
        <div className="al-panel__actions">
          <Button hierarchy="tertiary" onClick={onBack}>
            Cancel
          </Button>
          <Button hierarchy="primary" onClick={save}>
            {existing ? 'Save' : 'Create'}
          </Button>
        </div>
      </footer>
    </>
  );
};

const BellIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 3.5a5.5 5.5 0 0 0-5.5 5.5v3.2c0 .7-.3 1.4-.8 1.9L4.5 15.3a.8.8 0 0 0 .6 1.3h13.8a.8.8 0 0 0 .6-1.3l-1.2-1.2a2.7 2.7 0 0 1-.8-1.9V9A5.5 5.5 0 0 0 12 3.5z" />
    <path d="M10 18h4a2 2 0 0 1-4 0z" />
  </svg>
);
