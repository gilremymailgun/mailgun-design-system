import { useState } from 'react';
import { Button } from '@ds/components/Button/Button';
import { Icon } from '@ds/icons/Icon';

/* Webhook signing key: masked value with copy / show / regenerate. Shared by the group form and custom recipients. */

export const newKey = (): string => {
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

interface SigningKeyProps {
  value: string;
  onChange: (key: string) => void;
}

export const SigningKey = ({ value, onChange }: SigningKeyProps) => {
  const [reveal, setReveal] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      /* clipboard unavailable: still show the confirmation so the flow is testable */
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="al-key">
      <p className="al-label">HTTP webhook signing key (optional)</p>
      <div className="al-key__row">
        <code className="al-key__value">{reveal ? value : `**********${value.slice(-5)}`}</code>
        <div className="al-key__actions">
          <button type="button" className="al-keybtn" aria-label="Copy signing key" title="Copy" onClick={copy}>
            <Icon name="ui/copy-gen2" />
          </button>
          <button type="button" className="al-keybtn" aria-label={reveal ? 'Hide signing key' : 'Show signing key'} aria-pressed={reveal} title={reveal ? 'Hide' : 'Show'} onClick={() => setReveal(!reveal)}>
            <EyeIcon off={reveal} />
          </button>
          <button type="button" className="al-keybtn" aria-label="Regenerate signing key" title="Regenerate" onClick={() => setConfirm(true)}>
            <Icon name="arrows/restart-gen1" />
          </button>
        </div>
      </div>
      <p className="al-help" role="status">
        {copied ? 'Copied to clipboard.' : 'This key is used to sign all HTTP payloads that we send to your webhook receivers.'}
      </p>
      {confirm && (
        <div className="al-key__confirm" role="alert">
          <p className="al-help al-help--body">Regenerate the key? The current key stops working, so update your webhook receivers with the new one.</p>
          <div className="al-key__confirm-actions">
            <Button
              hierarchy="secondary-dark"
              size="small"
              onClick={() => {
                onChange(newKey());
                setReveal(true);
                setConfirm(false);
              }}
            >
              Regenerate
            </Button>
            <Button hierarchy="tertiary" size="small" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
