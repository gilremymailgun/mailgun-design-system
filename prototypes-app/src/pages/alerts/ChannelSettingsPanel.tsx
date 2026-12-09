import { useEffect, useState } from 'react';
import { Button } from '@ds/components/Button/Button';
import { Tag } from '@ds/components/Tag/Tag';
import { destinationCount } from './data';
import type { Alert, ChannelSet } from './data';
import { FormField, OverflowMenu, TextInput } from './controls';
import { useSlackConnection } from './useSlackConnection';
import { AlertPicker } from './AlertPicker';
import { newKey } from './SigningKey';
import { RecipientAdder, RecipientPills, adderId, countRecipients } from './RecipientAdder';
import type { RecipientType } from './RecipientAdder';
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
  const [slackOn, setSlackOn] = useSlackConnection();
  const [signingKey, setSigningKey] = useState<string>(() => existing?.signingKey || newKey());

  const nameErr = name.trim() === '' ? 'Name this group.' : taken.includes(name.trim().toLowerCase()) ? 'That name is already used.' : '';
  const recipients = { emails, slack, webhooks };
  const setRecipients = (r: { emails: string[]; slack: string[]; webhooks: string[] }) => {
    setEmails(r.emails);
    setSlack(r.slack);
    setWebhooks(r.webhooks);
  };
  const total = countRecipients(recipients);
  const valid = nameErr === '' && total > 0;
  useEffect(() => {
    if (total > 0) setRecipientsTried(false);
  }, [total]);

  /** Focuses the control that adds a recipient of the type currently shown. */
  const focusAdder = () => {
    const el = document.getElementById(adderId('cs', rtype)) ?? document.querySelector<HTMLElement>('.al-start');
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
              <RecipientAdder
                value={recipients}
                onChange={setRecipients}
                type={rtype}
                onType={setRtype}
                idPrefix="cs"
                slackOn={slackOn}
                onDisconnect={() => setSlackOn(false)}
                slackOff={
                  <>
                    <p className="al-help al-help--body">Connect Slack to send alerts to your Slack channels.</p>
                    <Button hierarchy="secondary" size="small" className="al-start" onClick={() => setSlackOn(true)}>
                      Connect Slack
                    </Button>
                    {slack.length > 0 && <p className="al-help">Alerts to this group’s Slack channels are paused until Slack is connected again.</p>}
                  </>
                }
                signingKey={signingKey}
                onSigningKey={setSigningKey}
              />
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
                <RecipientPills value={recipients} onChange={setRecipients} />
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
