import { useMemo, useState } from 'react';
import { Page } from '@ds/patterns/Page/Page';
import { Button } from '@ds/components/Button/Button';
import { Tabs } from '@ds/components/Tabs/Tabs';
import { Toast } from '@ds/components/Toast/Toast';
import type { SectionId } from '@ds/components/Navigation/NavigationMenu';
import {
  ALERT_TYPES,
  CHANNEL_SETS,
  GROUPS,
  SAMPLE_ALERTS,
  channelName,
  conditionShort,
  destinationCount,
  typeById,
} from './data';
import type { Alert, ChannelSet, GroupId } from './data';
import { CreateAlertPanel } from './CreateAlertPanel';
import { Switch } from './controls';
import './alerts.css';

/* Alerts section: the Alerts list (with create / edit panel) and Channel settings. */

const NAV_SECTIONS: SectionId[] = ['dashboard', 'reporting', 'send', 'inspect', 'optimize', 'alerts', 'validate', 'sms', 'integrations'];

const go = (path: string) => {
  window.location.hash = path;
};

const navProps = {
  sections: NAV_SECTIONS,
  defaultActive: 'alerts' as const,
};

type Panel = { mode: 'create' } | { mode: 'edit'; alert: Alert } | null;

export const AlertsPage = () => {
  const [alerts, setAlerts] = useState<Alert[]>(SAMPLE_ALERTS);
  const [sets] = useState<ChannelSet[]>(CHANNEL_SETS);
  const [tab, setTab] = useState<'all' | GroupId>('all');
  const [query, setQuery] = useState('');
  const [panel, setPanel] = useState<Panel>(null);
  const [toast, setToast] = useState('');

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: alerts.length };
    GROUPS.forEach((g) => {
      c[g] = alerts.filter((a) => typeById(a.typeId).group === g).length;
    });
    return c;
  }, [alerts]);

  const rows = alerts.filter((a) => {
    if (tab !== 'all' && typeById(a.typeId).group !== tab) return false;
    const q = query.trim().toLowerCase();
    return q === '' || `${a.name} ${typeById(a.typeId).name}`.toLowerCase().includes(q);
  });

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 4000);
  };

  const toggle = (id: string, enabled: boolean) => setAlerts((list) => list.map((a) => (a.id === id ? { ...a, enabled } : a)));
  const remove = (id: string) => {
    setAlerts((list) => list.filter((a) => a.id !== id));
    flash('Alert deleted.');
  };

  const onSave = (alert: Alert, enabled: boolean) => {
    const exists = alerts.some((a) => a.id === alert.id);
    setAlerts((list) => (exists ? list.map((a) => (a.id === alert.id ? alert : a)) : [alert, ...list]));
    setPanel(null);
    flash(`${alert.name} ${exists ? 'is saved' : enabled ? 'is on' : 'is saved, and off'}.`);
  };

  const takenTypes = alerts.map((a) => a.typeId);

  return (
    <Page
      navigationProps={{ ...navProps, onActiveChange: (id) => id !== 'alerts' && go('/') }}
      pageHeaderProps={{
        title: 'Alerts',
        description: 'Get notified when sending, usage, reputation or placement needs your attention.',
        secondaryButtonLabel: 'Channel settings',
        onSecondaryClick: () => go('/alerts/channel-settings'),
        primaryButtonLabel: 'Create alert',
        onPrimaryClick: () => setPanel({ mode: 'create' }),
      }}
    >
      <div className="al-page">
        <Tabs
          activeId={tab}
          onChange={(id) => setTab(id as 'all' | GroupId)}
          showSupportingText
          tabs={[
            { id: 'all', label: 'All', supportingText: String(counts.all) },
            ...GROUPS.map((g) => ({ id: g, label: g, supportingText: String(counts[g]) })),
          ]}
        />
        <div className="al-toolbar">
          <input
            className="al-input al-toolbar__search"
            type="text"
            placeholder="Search alerts"
            aria-label="Search alerts"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {rows.length === 0 ? (
          <div className="al-empty">
            <p className="al-empty__title">{alerts.length === 0 ? 'No alerts yet' : 'No alerts match'}</p>
            <p className="al-empty__text">
              {alerts.length === 0 ? 'Create an alert to get notified when something needs attention.' : 'Try another category or search.'}
            </p>
            {alerts.length === 0 && (
              <Button hierarchy="primary" onClick={() => setPanel({ mode: 'create' })}>
                Create alert
              </Button>
            )}
          </div>
        ) : (
          <table className="al-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Condition</th>
                <th scope="col">Channel settings</th>
                <th scope="col">Updated</th>
                <th scope="col" className="al-table__narrow">
                  On
                </th>
                <th scope="col" className="al-table__actions">
                  <span className="al-sr">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td>
                    <button type="button" className="al-table__name" onClick={() => setPanel({ mode: 'edit', alert: a })}>
                      {a.name}
                    </button>
                    <span className="al-table__sub">{typeById(a.typeId).name}</span>
                  </td>
                  <td>{conditionShort(a.typeId, a.config)}</td>
                  <td>{channelName(sets, a.channelId)}</td>
                  <td>{a.updated}</td>
                  <td className="al-table__narrow">
                    <Switch checked={a.enabled} onChange={(v) => toggle(a.id, v)} label={`${a.name} on`} hideLabel />
                  </td>
                  <td className="al-table__actions">
                    <Button hierarchy="tertiary" size="small" onClick={() => setPanel({ mode: 'edit', alert: a })}>
                      Edit<span className="al-sr"> {a.name}</span>
                    </Button>
                    <Button hierarchy="tertiary" size="small" onClick={() => remove(a.id)}>
                      Delete<span className="al-sr"> {a.name}</span>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {panel && (
        <CreateAlertPanel
          key={panel.mode === 'edit' ? panel.alert.id : 'new'}
          mode={panel.mode}
          initial={panel.mode === 'edit' ? panel.alert : undefined}
          takenTypes={takenTypes}
          channelSets={sets}
          onClose={() => setPanel(null)}
          onSave={onSave}
          onOpenChannelSettings={() => go('/alerts/channel-settings')}
        />
      )}

      {toast && (
        <div className="al-toast">
          <Toast type="default" onClose={() => setToast('')}>
            {toast}
          </Toast>
        </div>
      )}
    </Page>
  );
};

/* ---------------- Channel settings page ---------------- */

export const ChannelSettingsPage = () => {
  const [sets, setSets] = useState<ChannelSet[]>(CHANNEL_SETS);
  const [selectedId, setSelectedId] = useState(sets[0].id);
  const [draftName, setDraftName] = useState('');
  const [adding, setAdding] = useState(false);
  const [emailInput, setEmailInput] = useState('');

  const selected = sets.find((s) => s.id === selectedId) ?? sets[0];
  const usedBy = SAMPLE_ALERTS.filter((a) => a.channelId === selected.id);

  const patch = (p: Partial<ChannelSet>) => setSets((list) => list.map((s) => (s.id === selected.id ? { ...s, ...p } : s)));

  const addEmail = () => {
    const v = emailInput.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || selected.emails.includes(v)) return;
    patch({ emails: [...selected.emails, v] });
    setEmailInput('');
  };

  const create = () => {
    const name = draftName.trim();
    if (name === '') return;
    const id = `set${Date.now()}`;
    setSets((list) => [...list, { id, name, emails: [], slack: [], webhooks: [] }]);
    setSelectedId(id);
    setDraftName('');
    setAdding(false);
  };

  return (
    <Page
      navigationProps={{ ...navProps, onActiveChange: (id) => id !== 'alerts' && go('/') }}
      pageHeaderProps={{
        title: 'Channel settings',
        description: 'Choose where alerts are sent. Reuse a set across alerts, or keep the Default.',
        breadcrumbType: 'back',
        backLabel: 'Alerts',
        onBack: () => go('/alerts'),
        primaryButtonLabel: 'New channel settings',
        onPrimaryClick: () => setAdding(true),
      }}
    >
      <div className="al-page al-cs">
        <nav className="al-cs__list" aria-label="Channel settings">
          {sets.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`al-cs__item${s.id === selected.id ? ' is-active' : ''}`}
              aria-current={s.id === selected.id ? 'true' : undefined}
              onClick={() => setSelectedId(s.id)}
            >
              <span className="al-cs__item-name">{s.name}</span>
              <span className="al-cs__item-sub">{destinationCount(s)} destinations</span>
            </button>
          ))}
          {adding && (
            <div className="al-cs__new">
              <input
                className="al-input"
                autoFocus
                placeholder="Name"
                aria-label="Channel settings name"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && create()}
              />
              <div className="al-cs__new-actions">
                <Button hierarchy="secondary-neutral" size="small" onClick={() => setAdding(false)}>
                  Cancel
                </Button>
                <Button hierarchy="primary" size="small" onClick={create} disabled={draftName.trim() === ''}>
                  Create
                </Button>
              </div>
            </div>
          )}
        </nav>

        <div className="al-cs__detail">
          <h2 className="al-card__title">{selected.name}</h2>
          {selected.id === 'default' && <p className="al-help">The Default is used by every alert that does not choose another set.</p>}

          <section className="al-cs__block">
            <h3 className="al-cs__h3">Email</h3>
            {selected.emails.length === 0 && <p className="al-help">No email addresses.</p>}
            <ul className="al-cs__rows">
              {selected.emails.map((e) => (
                <li key={e}>
                  <span>{e}</span>
                  <button type="button" className="al-link al-link--muted" onClick={() => patch({ emails: selected.emails.filter((x) => x !== e) })}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <div className="al-cs__add">
              <input
                className="al-input"
                placeholder="name@company.com"
                aria-label="Add email address"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addEmail()}
              />
              <Button hierarchy="secondary-dark" className="al-add" onClick={addEmail}>
                Add
              </Button>
            </div>
          </section>

          <section className="al-cs__block">
            <h3 className="al-cs__h3">Slack</h3>
            <p className="al-cs__value">{selected.slack.length ? selected.slack.join(', ') : 'Not connected'}</p>
          </section>

          <section className="al-cs__block">
            <h3 className="al-cs__h3">Webhook</h3>
            <p className="al-cs__value">{selected.webhooks.length ? selected.webhooks.join(', ') : 'None'}</p>
          </section>

          <section className="al-cs__block">
            <h3 className="al-cs__h3">Used by</h3>
            {usedBy.length === 0 ? (
              <p className="al-help">No alerts use this set yet.</p>
            ) : (
              <ul className="al-cs__rows">
                {usedBy.map((a) => (
                  <li key={a.id}>
                    <span>{a.name}</span>
                    <span className="al-help">{ALERT_TYPES.find((t) => t.id === a.typeId)?.name}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </Page>
  );
};
