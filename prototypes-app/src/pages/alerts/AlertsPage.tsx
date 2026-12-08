import { useState } from 'react';
import { Page } from '@ds/patterns/Page/Page';
import { Button } from '@ds/components/Button/Button';
import { Tag } from '@ds/components/Tag/Tag';
import { Pagination } from '@ds/components/Pagination/Pagination';
import type { PageSize } from '@ds/components/Pagination/Pagination';
import { Toast } from '@ds/components/Toast/Toast';
import { Dialog } from '@ds/components/Dialog/Dialog';
import { accountMenuWithAlerts } from './accountMenu';
import {
  ALERT_TYPES,
  CHANNEL_SETS,
  DEFAULT_CHANNEL,
  STARTER_ALERTS,
  channelName,
  channelsLabel,
  conditionShort,
  typeById,
} from './data';
import type { Alert, ChannelSet, Preset, TypeId } from './data';
import { CreateAlertPanel } from './CreateAlertPanel';
import { FormField, RadioGroup, Select } from './controls';
import { Table } from './Table';
import { useSessionState } from './useSessionState';
import { ChannelSettingsPanel } from './ChannelSettingsPanel';
import './alerts.css';

/* Alerts section: the Alerts list (with create / edit panel) and Channel settings. */

const plural = (n: number) => `${n} ${n === 1 ? 'alert' : 'alerts'}`;

const go = (path: string) => {
  window.location.hash = path;
};

// Alerts lives in the account menu, so no main nav item is highlighted.
const navProps = { defaultActive: 'none' as const };

type Panel = { mode: 'create'; preset?: Preset } | { mode: 'edit'; alert: Alert } | null;

export const AlertsPage = () => {
  const [alerts, setAlerts] = useSessionState<Alert[]>('mg-alerts-prototype:alerts:v2', []);
  const [sets, setSets] = useSessionState<ChannelSet[]>('mg-alerts-prototype:channel-sets:v3', CHANNEL_SETS);
  const [defaultId] = useSessionState<string>('mg-alerts-prototype:default-group:v1', DEFAULT_CHANNEL);
  const [channelsOpen, setChannelsOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | TypeId>('all');
  const [query, setQuery] = useState('');
  const [panel, setPanel] = useState<Panel>(null);
  const [toast, setToast] = useState('');
  /** Alerts waiting for the user to confirm their deletion. */
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<'all' | 'on' | 'off'>('all');
  const [channelFilter, setChannelFilter] = useState('all');
  const [pageSize, setPageSize] = useState<PageSize>(10);

  const rows = alerts.filter((a) => {
    if (typeFilter !== 'all' && a.typeId !== typeFilter) return false;
    if (status !== 'all' && a.enabled !== (status === 'on')) return false;
    if (channelFilter !== 'all' && !a.channelIds.includes(channelFilter)) return false;
    const q = query.trim().toLowerCase();
    return q === '' || `${a.name} ${typeById(a.typeId).name}`.toLowerCase().includes(q);
  });

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 4000);
  };

  const toggle = (id: string, enabled: boolean) => setAlerts((list) => list.map((a) => (a.id === id ? { ...a, enabled } : a)));
  const confirmedDelete = () => {
    const ids = confirmDelete ?? [];
    setConfirmDelete(null);
    setAlerts((list) => list.filter((a) => !ids.includes(a.id)));
    flash(ids.length === 1 ? 'Alert deleted.' : `${plural(ids.length)} deleted.`);
  };
  const deleting = confirmDelete ? alerts.filter((a) => confirmDelete.includes(a.id)) : [];

  const onSave = (alert: Alert, enabled: boolean) => {
    const exists = alerts.some((a) => a.id === alert.id);
    setAlerts((list) => (exists ? list.map((a) => (a.id === alert.id ? alert : a)) : [alert, ...list]));
    setPanel(null);
    flash(`${alert.name} ${exists ? 'is saved' : enabled ? 'is active' : 'is saved, and paused'}.`);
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
            chips:
              typeFilter !== 'all' || status !== 'all' || channelFilter !== 'all' ? (
                <>
                  {typeFilter !== 'all' && (
                    <Tag onRemove={() => { setTypeFilter('all'); setPage(1); }}>Alert type: {typeById(typeFilter).name}</Tag>
                  )}
                  {status !== 'all' && (
                    <Tag onRemove={() => { setStatus('all'); setPage(1); }}>Status: {status === 'on' ? 'Active' : 'Paused'}</Tag>
                  )}
                  {channelFilter !== 'all' && (
                    <Tag onRemove={() => { setChannelFilter('all'); setPage(1); }}>Recipient group: {channelName(sets, channelFilter)}</Tag>
                  )}
                </>
              ) : undefined,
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
                  options={[{ value: 'all', label: 'All' }, { value: 'on', label: 'Active' }, { value: 'off', label: 'Paused' }]}
                  onChange={(v) => { setStatus(v as 'all' | 'on' | 'off'); setPage(1); }}
                />
                <FormField label="Recipient group" htmlFor="f-channel">
                  <Select
                    id="f-channel"
                    value={channelFilter}
                    options={[{ value: 'all', label: 'All groups' }, ...sets.map((c) => ({ value: c.id, label: c.name }))]}
                    onChange={(v) => { setChannelFilter(v); setPage(1); }}
                  />
                </FormField>
                <button type="button" className="al-link" onClick={() => { setTypeFilter('all'); setStatus('all'); setChannelFilter('all'); setPage(1); }}>
                  Clear filters
                </button>
              </div>
            ),
          }}
          bulkActions={[
            { label: 'Pause', onSelect: (ids) => { setAlerts((l) => l.map((a) => (ids.includes(a.id) ? { ...a, enabled: false } : a))); flash(`${plural(ids.length)} paused.`); } },
            { label: 'Resume', onSelect: (ids) => { setAlerts((l) => l.map((a) => (ids.includes(a.id) ? { ...a, enabled: true } : a))); flash(`${plural(ids.length)} active again.`); } },
            { label: 'Delete', keepSelection: true, onSelect: (ids) => setConfirmDelete(ids) },
          ]}
          toolbarActions={
            <>
              <Button hierarchy="secondary" onClick={() => setChannelsOpen(true)}>
                Settings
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
                </>
              ),
            },
            { id: 'type', header: 'Type', sortValue: (a) => typeById(a.typeId).name.toLowerCase(), cell: (a) => typeById(a.typeId).name },
            { id: 'cond', header: 'Condition', sortValue: (a) => conditionShort(a.typeId, a.config), cell: (a) => <span className="al-cond">{conditionShort(a.typeId, a.config)}</span> },
            { id: 'ch', header: 'Recipient group', sortValue: (a) => channelsLabel(sets, a.channelIds), cell: (a) => <span title={a.channelIds.map((id) => channelName(sets, id)).join(', ')}>{channelsLabel(sets, a.channelIds)}</span> },
            {
              id: 'on',
              header: 'Status',
              width: 110,
              sortValue: (a) => (a.enabled ? 'Active' : 'Paused'),
              cell: (a) => (
                <span className="al-status" data-on={a.enabled}>
                  <span className="al-status__dot" aria-hidden="true" />
                  {a.enabled ? 'Active' : 'Paused'}
                </span>
              ),
            },
          ]}
          rowActions={(a) => [
            { label: 'Edit', onSelect: () => setPanel({ mode: 'edit', alert: a }) },
            { label: a.enabled ? 'Pause' : 'Resume', onSelect: () => { toggle(a.id, !a.enabled); flash(`${a.name} is ${a.enabled ? 'paused' : 'active again'}.`); } },
            { label: 'Delete', onSelect: () => setConfirmDelete([a.id]) },
          ]}
          empty={
            alerts.length === 0 ? (
              <div className="al-empty">
                <h2 className="al-empty__title">You don’t have any alerts yet</h2>
                <p className="al-empty__text">
                  Start by <button type="button" className="al-link" onClick={() => setPanel({ mode: 'create' })}>creating an alert</button> or{' '}
                  choose who gets notified in <button type="button" className="al-link" onClick={() => setChannelsOpen(true)}>Settings</button>.
                </p>
                <div className="al-suggest">
                  <p className="al-label">Recommended alerts</p>
                  <div className="al-pills">
                    {STARTER_ALERTS.filter((p) => !alerts.some((a) => a.typeId === p.typeId && (p.typeId !== 'rate' || a.config.metric === p.config.metric))).map((p) => (
                      <Button hierarchy="secondary-neutral" size="small" iconPosition="leading" icon={<span aria-hidden="true">+</span>} key={p.name} onClick={() => setPanel({ mode: 'create', preset: p })}>
                        {p.name}
                      </Button>
                    ))}
                  </div>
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
          defaultChannelId={defaultId}
          onClose={() => setPanel(null)}
          onSave={onSave}
          onOpenChannelSettings={() => setChannelsOpen(true)}
        />
      )}

      {channelsOpen && <ChannelSettingsPanel
          sets={sets}
          alerts={alerts}
          onChange={setSets}
          onClose={() => setChannelsOpen(false)}
          defaultId={defaultId}
          onAssign={(setId, ids) => {
            // Listed alerts send to this group too; the others stop using it. An alert never ends up with no group:
            // one left with none moves to the default group, and the person is told.
            const moved = setId === defaultId ? [] : alerts.filter((a) => a.channelIds.length === 1 && a.channelIds[0] === setId && !ids.includes(a.id));
            if (moved.length > 0) flash(`${plural(moved.length)} moved to the ${sets.find((x) => x.id === defaultId)?.name ?? 'Default'} group.`);
            setAlerts((list) =>
              list.map((a) => {
                const has = a.channelIds.includes(setId);
                const want = ids.includes(a.id);
                if (has === want) return a;
                const next = want ? [...a.channelIds, setId] : a.channelIds.filter((c) => c !== setId);
                return { ...a, channelIds: next.length > 0 ? next : [defaultId] };
              }),
            );
          }}
        />}

      {confirmDelete && (
        <Dialog
          title="Are you sure?"
          onClose={() => setConfirmDelete(null)}
          actions={
            <>
              <Button hierarchy="tertiary" onClick={() => setConfirmDelete(null)}>Cancel</Button>
              <Button hierarchy="destructive" onClick={confirmedDelete}>Delete</Button>
            </>
          }
        >
          <p style={{ margin: 0 }}>
            {deleting.length === 1 ? (
              <>Are you sure you want to delete your <strong>"{deleting[0].name}"</strong> alert?</>
            ) : (
              <>Are you sure you want to delete these <strong>{confirmDelete.length} alerts</strong>?</>
            )}
          </p>
        </Dialog>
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
