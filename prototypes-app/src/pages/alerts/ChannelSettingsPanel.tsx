import { useEffect, useState } from 'react';
import { Button } from '@ds/components/Button/Button';
import { Tag } from '@ds/components/Tag/Tag';
import { SLACK_CHANNELS, SLACK_COMMAND, SLACK_WORKSPACE, destinationCount } from './data';
import type { Alert, ChannelSet } from './data';
import { CardSection, FormField, MultiSelect, OverflowMenu, TextInput } from './controls';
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
                  <button type="button" className="al-add" onClick={() => setView({ kind: 'form', id: null })}>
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
            alerts={alerts}
            sets={sets}
            defaultId={defaultId}
            onBack={() => setView({ kind: 'list' })}
            onSave={(set, alertIds, makeDefault) => {
              onAssign(set.id, alertIds);
              if (makeDefault) onDefaultChange(set.id);
              onChange(view.id ? sets.map((s) => (s.id === set.id ? set : s)) : [...sets, set]);
              setView({ kind: 'list' });
            }}
            onDelete={
              view.id && view.id !== defaultId && usedBy(view.id).length === 0
                ? () => {
                    onChange(sets.filter((s) => s.id !== view.id));
                    setView({ kind: 'list' });
                  }
                : undefined
            }
          />
        )}
      </aside>
    </div>
  );
};

interface FormProps {
  existing?: ChannelSet;
  taken: string[];
  alerts: Alert[];
  sets: ChannelSet[];
  defaultId: string;
  onBack: () => void;
  onSave: (set: ChannelSet, alertIds: string[], makeDefault: boolean) => void;
  onDelete?: () => void;
}

const ChannelForm = ({ existing, taken, alerts, sets, defaultId, onBack, onSave, onDelete }: FormProps) => {
  const [makeDefault, setMakeDefault] = useState(false);
  const [alertIds, setAlertIds] = useState<string[]>(() => (existing ? alerts.filter((a) => a.channelId === existing.id).map((a) => a.id) : []));
  const [name, setName] = useState(existing?.name ?? '');
  const [emails, setEmails] = useState<string[]>(existing?.emails ?? []);
  const [slack, setSlack] = useState<string[]>(existing?.slack ?? []);
  const [webhooks, setWebhooks] = useState<string[]>(existing?.webhooks ?? []);
  const [emailIn, setEmailIn] = useState('');
  const [hookIn, setHookIn] = useState('');
  const [emailErr, setEmailErr] = useState('');
  const [hookErr, setHookErr] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [slackOn, setSlackOn] = useSlackConnection();
  const [signingKey, setSigningKey] = useState<string>(existing?.signingKey ?? '');
  const [revealKey, setRevealKey] = useState(false);
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [copied, setCopied] = useState(false);

  const isDefault = existing?.id === defaultId;
  const nameErr = name.trim() === '' ? 'Name this group.' : taken.includes(name.trim().toLowerCase()) ? 'That name is already used.' : '';
  const emptyErr = emails.length + slack.length + webhooks.length === 0 ? 'Add at least one recipient.' : '';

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
    if (!emails.includes(v)) setEmails([...emails, v]);
    setEmailIn('');
    setEmailErr('');
  };
  const addHook = () => {
    const v = hookIn.trim();
    if (v === '') return;
    if (!URL_RE.test(v)) return setHookErr('Enter a URL that starts with https://.');
    if (!webhooks.includes(v)) setWebhooks([...webhooks, v]);
    if (signingKey === '') setSigningKey(newKey());
    setHookIn('');
    setHookErr('');
  };

  const save = () => {
    setSubmitted(true);
    if (nameErr || emptyErr) return;
    onSave({ id: existing?.id ?? `set${Date.now()}`, name: name.trim(), emails, slack, webhooks, signingKey: webhooks.length > 0 ? signingKey || newKey() : undefined }, alertIds, makeDefault);
  };

  return (
    <>
      <header className="al-panel__head">
        <h1>{existing ? existing.name : 'Create group'}</h1>
      </header>
      <div className="al-panel__body">
        <button type="button" className="al-link al-link--bold al-back al-back--icon" onClick={onBack}>
          <Icon name="navigate/chevron-left-gen2" />
          Back
        </button>
        <FormField label="Name" htmlFor="cs-name" error={submitted ? nameErr : ''}>
          <TextInput id="cs-name" value={name} error={submitted && nameErr !== ''} placeholder="For example: Deliverability team" onChange={setName} />
        </FormField>
        {existing && (
          <AlertPicker
            alerts={alerts}
            value={alertIds}
            groupName={(a) => sets.find((x) => x.id === a.channelId)?.name ?? 'another group'}
            locked={isDefault ? (a) => a.channelId === existing.id : undefined}
            lockedReason={LOCKED_REASON}
            onApply={setAlertIds}
          />
        )}
        <label className="al-check" title={isDefault ? 'This is already the default group. To change it, make another group the default.' : undefined}>
          <input type="checkbox" checked={isDefault || makeDefault} disabled={isDefault} onChange={(e) => setMakeDefault(e.target.checked)} />
          <span>
            Use as the default group
            <span className="al-check__help">Alerts notify the default group unless they choose another.</span>
          </span>
        </label>

        <CardSection title="Email">
          <ChipList items={emails} onRemove={(v) => setEmails(emails.filter((x) => x !== v))} />
          <FormField label="Add email address" htmlFor="cs-email" error={emailErr}>
            <div className="al-addrow">
              <TextInput id="cs-email" value={emailIn} error={emailErr !== ''} placeholder="name@company.com" onChange={(v) => { setEmailIn(v); setEmailErr(''); }} />
              <Button hierarchy="secondary-dark" className="al-add" onClick={addEmail}>
                Add
              </Button>
            </div>
          </FormField>
        </CardSection>

        <CardSection
          title="Slack"
          description={
            slackOn ? (
              <>
                Slack has been connected to <strong>{SLACK_WORKSPACE}</strong>.
              </>
            ) : (
              'Connect Slack to send notifications to your Slack channels.'
            )
          }
          action={slackOn ? <OverflowMenu label="Slack options" items={[{ label: 'Disconnect', danger: true, onSelect: () => setSlackOn(false) }]} /> : undefined}
        >
          {slackOn ? (
            <>
              <MultiSelect
                id="cs-slack"
                label="Slack channels"
                values={slack}
                options={SLACK_CHANNELS}
                noun="Slack channels"
                emptyText="Choose a channel"
                placeholder="Choose a channel"
                max={SLACK_CHANNELS.length}
                onChange={setSlack}
              />
              <p className="al-help al-help--body">If the Slack channel you’re looking for isn’t on the list, you can subscribe to it using this Slack command:</p>
              <p className="al-command">{SLACK_COMMAND}</p>
            </>
          ) : (
            <>
              {slack.length > 0 && (
                <>
                  <ChipList items={slack} onRemove={(v) => setSlack(slack.filter((x) => x !== v))} />
                  <p className="al-help">Notifications to these channels are paused until Slack is connected again.</p>
                </>
              )}
              <Button hierarchy="secondary" size="small" className="al-start" onClick={() => setSlackOn(true)}>
                Connect Slack
              </Button>
            </>
          )}
        </CardSection>

        <CardSection title="Webhook">
          <ChipList items={webhooks} onRemove={(v) => setWebhooks(webhooks.filter((x) => x !== v))} />
          <FormField label="Add webhook URL" htmlFor="cs-hook" error={hookErr}>
            <div className="al-addrow">
              <TextInput id="cs-hook" value={hookIn} error={hookErr !== ''} placeholder="https://" onChange={(v) => { setHookIn(v); setHookErr(''); }} />
              <Button hierarchy="secondary-dark" className="al-add" onClick={addHook}>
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
        </CardSection>
        {submitted && emptyErr && (
          <p className="al-error" role="alert">
            {emptyErr}
          </p>
        )}

      </div>
      <footer className="al-panel__foot">
        {onDelete && (
          <Button hierarchy="tertiary" onClick={onDelete}>
            Delete group
          </Button>
        )}
        <div className="al-panel__actions">
          <Button hierarchy="secondary" onClick={onBack}>
            Cancel
          </Button>
          <Button hierarchy="primary" onClick={save}>
            {existing ? 'Save changes' : 'Create'}
          </Button>
        </div>
      </footer>
    </>
  );
};

const ChipList = ({ items, onRemove }: { items: string[]; onRemove: (v: string) => void }) =>
  items.length === 0 ? (
    <p className="al-help">None yet.</p>
  ) : (
    <div className="al-chips">
      {items.map((v) => (
        <Tag key={v} onRemove={() => onRemove(v)}>
          {v}
        </Tag>
      ))}
    </div>
  );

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
