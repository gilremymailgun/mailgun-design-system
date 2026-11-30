import { useState } from 'react';
import { Page } from '@ds/patterns/Page/Page';
import { Button } from '@ds/components/Button/Button';
import { Pagination } from '@ds/components/Pagination/Pagination';
import type { PageSize } from '@ds/components/Pagination/Pagination';
import { Toast } from '@ds/components/Toast/Toast';
import { accountMenuWithAlerts } from './accountMenu';
import {
  ACCOUNT_EMAIL,
  ALERT_TYPES,
  CHANNEL_SETS,
  STARTER_ALERTS,
  channelName,
  conditionShort,
  typeById,
} from './data';
import type { Alert, ChannelSet, Preset, TypeId } from './data';
import { CreateAlertPanel } from './CreateAlertPanel';
import { FormField, RadioGroup, Select, Switch } from './controls';
import { Table } from './Table';
import { useSessionState } from './useSessionState';
import { ChannelSettingsPanel } from './ChannelSettingsPanel';
import './alerts.css';

/* Alerts section: the Alerts list (with create / edit panel) and Channel settings. */

const go = (path: string) => {
  window.location.hash = path;
};

// Alerts lives in the account menu, so no main nav item is highlighted.
const navProps = { defaultActive: 'none' as const };

type Panel = { mode: 'create'; preset?: Preset } | { mode: 'edit'; alert: Alert } | null;

export const AlertsPage = () => {
  const [alerts, setAlerts] = useSessionState<Alert[]>('mg-alerts-prototype:alerts', []);
  const [sets, setSets] = useSessionState<ChannelSet[]>('mg-alerts-prototype:channel-sets:v2', CHANNEL_SETS);
  const [channelsOpen, setChannelsOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | TypeId>('all');
  const [query, setQuery] = useState('');
  const [panel, setPanel] = useState<Panel>(null);
  const [toast, setToast] = useState('');
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<'all' | 'on' | 'off'>('all');
  const [channelFilter, setChannelFilter] = useState('all');
  const [pageSize, setPageSize] = useState<PageSize>(10);

  const rows = alerts.filter((a) => {
    if (typeFilter !== 'all' && a.typeId !== typeFilter) return false;
    if (status !== 'all' && a.enabled !== (status === 'on')) return false;
    if (channelFilter !== 'all' && a.channelId !== channelFilter) return false;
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
      navigationProps={{ ...navProps, onActiveChange: () => go('/') }}
      headerProps={{ accountMenuSections: accountMenuWithAlerts() }}
      pageHeaderProps={{
        title: 'Alerts',
        description: 'Get notified when sending, usage, reputation or placement needs your attention.',
      }}
    >
      <div className="al-page">
        <Table
          rows={rows.slice((page - 1) * pageSize, page * pageSize)}
          rowKey={(a) => a.id}
          rowLabel={(a) => a.name}
          filters={{
            active: (typeFilter !== 'all' ? 1 : 0) + (status !== 'all' ? 1 : 0) + (channelFilter !== 'all' ? 1 : 0),
            panel: (
              <div className="al-filters">
                <FormField label="Alert type" htmlFor="f-type">
                  <Select
                    id="f-type"
                    value={typeFilter}
                    options={[{ value: 'all', label: 'All types' }, ...ALERT_TYPES.map((t) => ({ value: t.id, label: t.name }))]}
                    onChange={(v) => { setTypeFilter(v as 'all' | TypeId); setPage(1); }}
                  />
                </FormField>
                <p className="al-label">Status</p>
                <RadioGroup
                  name="f-status"
                  label="Status"
                  value={status}
                  options={[{ value: 'all', label: 'All' }, { value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]}
                  onChange={(v) => { setStatus(v as 'all' | 'on' | 'off'); setPage(1); }}
                />
                <FormField label="Channel" htmlFor="f-channel">
                  <Select
                    id="f-channel"
                    value={channelFilter}
                    options={[{ value: 'all', label: 'All channels' }, ...sets.map((c) => ({ value: c.id, label: c.name }))]}
                    onChange={(v) => { setChannelFilter(v); setPage(1); }}
                  />
                </FormField>
                <button type="button" className="al-link" onClick={() => { setTypeFilter('all'); setStatus('all'); setChannelFilter('all'); setPage(1); }}>
                  Clear filters
                </button>
              </div>
            ),
          }}
          toolbarActions={
            <>
              <Button hierarchy="secondary" onClick={() => setChannelsOpen(true)}>
                Channel settings
              </Button>
              <Button hierarchy="primary" onClick={() => setPanel({ mode: 'create' })}>
                Create alert
              </Button>
            </>
          }
          search={{ value: query, placeholder: 'Search alerts', onChange: (v) => { setQuery(v); setPage(1); } }}
          columns={[
            {
              id: 'name',
              header: 'Name',
              sortValue: (a) => a.name.toLowerCase(),
              cell: (a) => (
                <>
                  <button type="button" className="tbl__link" onClick={() => setPanel({ mode: 'edit', alert: a })}>
                    {a.name}
                  </button>
                  <span className="tbl__sub">{typeById(a.typeId).name}</span>
                </>
              ),
            },
            { id: 'cond', header: 'Condition', sortValue: (a) => conditionShort(a.typeId, a.config), cell: (a) => conditionShort(a.typeId, a.config) },
            { id: 'ch', header: 'Channel', sortValue: (a) => channelName(sets, a.channelId), cell: (a) => channelName(sets, a.channelId) },
            { id: 'on', header: 'On', width: 72, cell: (a) => <Switch checked={a.enabled} onChange={(v) => toggle(a.id, v)} label={`${a.name} on`} hideLabel /> },
          ]}
          rowActions={(a) => [
            { label: 'Edit', onSelect: () => setPanel({ mode: 'edit', alert: a }) },
            { label: 'Delete', onSelect: () => remove(a.id) },
          ]}
          empty={
            alerts.length === 0 ? (
              <div className="al-empty">
                <h2 className="al-empty__title">Get notified when something needs attention</h2>
                <p className="al-empty__text">
                  Alerts tell you when sending, usage, reputation or inbox placement needs a look. Notifications go to your Default Channel settings ({ACCOUNT_EMAIL}).
                </p>
                <div className="al-suggest">
                  <p className="al-label">Suggested alerts</p>
                  {STARTER_ALERTS.filter((p) => !alerts.some((a) => a.typeId === p.typeId && (p.typeId !== 'rate' || a.config.metric === p.config.metric))).map((p) => (
                    <div className="al-pick-row" key={p.name}>
                      <div className="al-pick-row__text">
                        <p className="al-pick-row__name">{p.name}</p>
                        <p className="al-pick-row__desc">{conditionShort(p.typeId, p.config)}</p>
                      </div>
                      <Button hierarchy="secondary-dark" size="small" className="al-add" onClick={() => setPanel({ mode: 'create', preset: p })}>
                        Add<span className="al-sr"> {p.name}</span>
                      </Button>
                    </div>
                  ))}
                </div>
                <div className="al-empty__actions">
                  <Button hierarchy="primary" onClick={() => setPanel({ mode: 'create' })}>
                    Create alert
                  </Button>
                  <Button hierarchy="tertiary" onClick={() => setChannelsOpen(true)}>
                    Channel settings
                  </Button>
                </div>
              </div>
            ) : (
              <div className="al-empty">
                <h2 className="al-empty__title">No alerts match</h2>
                <p className="al-empty__text">Try another filter or search.</p>
              </div>
            )
          }
          footer={
            rows.length === 0 ? undefined : (
            <Pagination
              variant="complete"
              currentPage={page}
              totalPages={Math.max(1, Math.ceil(rows.length / pageSize))}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(n) => { setPageSize(n); setPage(1); }}
            />
            )
          }
        />
      </div>

      {panel && (
        <CreateAlertPanel
          key={panel.mode === 'edit' ? panel.alert.id : panel.preset ? `new-${panel.preset.name}` : 'new'}
          mode={panel.mode}
          initial={panel.mode === 'edit' ? panel.alert : undefined}
          preset={panel.mode === 'create' ? panel.preset : undefined}
          takenTypes={takenTypes}
          channelSets={sets}
          onClose={() => setPanel(null)}
          onSave={onSave}
          onOpenChannelSettings={() => setChannelsOpen(true)}
        />
      )}

      {channelsOpen && <ChannelSettingsPanel sets={sets} alerts={alerts} onChange={setSets} onClose={() => setChannelsOpen(false)} />}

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
