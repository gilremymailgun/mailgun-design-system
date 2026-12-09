import { useState } from 'react';
import type { ClipboardEvent, KeyboardEvent, ReactNode } from 'react';
import { Button } from '@ds/components/Button/Button';
import { Tag } from '@ds/components/Tag/Tag';
import { Toggle } from '@ds/components/Toggle/Toggle';
import { SLACK_CHANNELS, SLACK_COMMAND, SLACK_WORKSPACE } from './data';
import { FormField, Select, TextInput } from './controls';
import { SigningKey } from './SigningKey';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const URL_RE = /^https?:\/\/\S+$/i;

export type RecipientType = 'email' | 'slack' | 'webhook';
export const RECIPIENT_TYPES: Array<{ value: RecipientType; label: string }> = [
  { value: 'email', label: 'Email' },
  { value: 'slack', label: 'Slack' },
  { value: 'webhook', label: 'Webhook' },
];

export interface Recipients {
  emails: string[];
  slack: string[];
  webhooks: string[];
}

export const countRecipients = (r: Recipients) => r.emails.length + r.slack.length + r.webhooks.length;

/** Id of the control that adds a recipient of this type, for moving focus to it. */
export const adderId = (prefix: string, type: RecipientType) => `${prefix}-${type === 'email' ? 'email' : type === 'webhook' ? 'hook' : 'slack'}`;

interface AdderProps {
  value: Recipients;
  onChange: (next: Recipients) => void;
  type: RecipientType;
  onType: (t: RecipientType) => void;
  /** Prefix for the control ids, so two adders on a page never clash. */
  idPrefix: string;
  slackOn: boolean;
  onDisconnect: () => void;
  /** Shown in place of the Slack channel picker while Slack isn't connected. */
  slackOff: ReactNode;
  signingKey: string;
  onSigningKey: (k: string) => void;
}

/** Recipient type toggle plus the field that adds a recipient of that type. Shared by the group form and the custom recipients of an alert. */
export const RecipientAdder = ({ value, onChange, type, onType, idPrefix, slackOn, onDisconnect, slackOff, signingKey, onSigningKey }: AdderProps) => {
  const { emails, slack, webhooks } = value;
  const [emailIn, setEmailIn] = useState('');
  /** Addresses typed or pasted as tags, waiting for Add. */
  const [emailTags, setEmailTags] = useState<string[]>([]);
  const [hookIn, setHookIn] = useState('');
  const [emailErr, setEmailErr] = useState('');
  const [hookErr, setHookErr] = useState('');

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
      } else if (emails.includes(part)) err = 'That email address is already in this list.';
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
    if (all.length > 0) onChange({ ...value, emails: [...emails, ...all] });
    setEmailTags([]);
    setEmailIn(r.text);
    setEmailErr(r.err);
  };
  const addHook = () => {
    const v = hookIn.trim();
    if (v === '') return;
    if (!URL_RE.test(v)) return setHookErr('Enter a URL that starts with https://.');
    if (webhooks.includes(v)) return setHookErr('That URL is already in this list.');
    onChange({ ...value, webhooks: [...webhooks, v] });
    setHookIn('');
    setHookErr('');
  };
  const onEnter = (add: () => void) => (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      add();
    }
  };
  const allSlack = SLACK_CHANNELS.every((c) => slack.includes(c));

  return (
    <>
      <Toggle className="al-rtype" options={RECIPIENT_TYPES} value={type} onChange={(v) => onType(v as RecipientType)} />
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
        <FormField label="Add email addresses" htmlFor={adderId(idPrefix, 'email')} error={emailErr} help={emailErr ? undefined : 'Paste or type several addresses'} hideLabel>
          <div className="al-addrow" onKeyDown={onEnter(addEmail)}>
            <div className="al-taginput" data-invalid={emailErr !== '' || undefined} onClick={(e) => (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.focus()}>
              {emailTags.map((v) => (
                <Tag key={v} onRemove={() => setEmailTags(emailTags.filter((x) => x !== v))}>
                  {v}
                </Tag>
              ))}
              <input
                id={adderId(idPrefix, 'email')}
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

      {type === 'slack' &&
        (slackOn ? (
          <>
            <FormField label="Add Slack channel" htmlFor={adderId(idPrefix, 'slack')} hideLabel>
              <Select
                id={adderId(idPrefix, 'slack')}
                value=""
                placeholder={allSlack ? 'All channels added' : 'Choose a channel'}
                disabled={allSlack}
                options={SLACK_CHANNELS.filter((c) => !slack.includes(c)).map((c) => ({ value: c, label: c }))}
                onChange={(v) => onChange({ ...value, slack: [...slack, v] })}
              />
            </FormField>
            <div className="al-callout">
              <p>If the slack channel you’re looking for isn’t in the list, you can subscribe to it using this slack command:</p>
              <p className="al-callout__command">{SLACK_COMMAND}</p>
            </div>
          </>
        ) : (
          slackOff
        ))}

      {type === 'webhook' && (
        <>
          <FormField label="Webhook Post URL" htmlFor={adderId(idPrefix, 'webhook')} error={hookErr} hideLabel>
            <div className="al-addrow" onKeyDown={onEnter(addHook)}>
              <TextInput id={adderId(idPrefix, 'webhook')} value={hookIn} error={hookErr !== ''} placeholder="https://example.com" onChange={(v) => { setHookIn(v); setHookErr(''); }} />
              <Button hierarchy="primary" className="al-add" disabled={hookIn.trim() === ''} onClick={addHook}>
                Add
              </Button>
            </div>
          </FormField>
          <SigningKey value={signingKey} onChange={onSigningKey} />
        </>
      )}
    </>
  );
};

/** Everything added so far as one list of removable pills. */
export const RecipientPills = ({ value, onChange }: { value: Recipients; onChange: (next: Recipients) => void }) => (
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
);
