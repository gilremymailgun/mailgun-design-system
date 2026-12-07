/* Sample data and helpers for the Alerts prototype. All values are fictional. */

export type GroupId = 'Sending' | 'Usage' | 'Reputation' | 'Placement and validation' | 'Insights';
export type TypeId =
  | 'rate'
  | 'limit'
  | 'domain'
  | 'ip'
  | 'content'
  | 'pmdom'
  | 'pmfbl'
  | 'seed'
  | 'bulk'
  | 'preview'
  | 'insight';

export interface AlertType {
  id: TypeId;
  name: string;
  desc: string;
  group: GroupId;
  /** Fallback condition text for event-only types. */
  when?: string;
  /** Everyday words people may search for (not shown). */
  keywords?: string;
}

export const GROUPS: GroupId[] = ['Sending', 'Usage', 'Reputation', 'Placement and validation', 'Insights'];

export const ALERT_TYPES: AlertType[] = [
  { id: 'rate', group: 'Sending', name: 'Sending rate', desc: 'Complaint, bounce, delivery or temporary fail rates reach a set limit', keywords: 'bounce complaint delivery deliverability fail rate' },
  { id: 'limit', group: 'Usage', name: 'Subaccount usage limit', desc: 'Subaccount nears its monthly feature limit', keywords: 'usage quota cap subaccount limit' },
  { id: 'domain', group: 'Reputation', name: 'Domain blocklist', desc: 'Monitored domain is listed or delisted', keywords: 'blacklist listed delisted dnsbl' },
  { id: 'ip', group: 'Reputation', name: 'IP blocklist', desc: 'Monitored IP is listed or delisted', keywords: 'blacklist listed delisted dnsbl' },
  { id: 'content', group: 'Reputation', name: 'Content blocklist', desc: 'Threat is detected in your content', when: 'a threat is detected in your content', keywords: 'malware phishing threat spam content' },
  { id: 'pmdom', group: 'Reputation', name: 'Google postmaster: Domain spam rate', desc: 'Domain spam rate reaches a threshold', keywords: 'gmail google postmaster spam reputation' },
  { id: 'pmfbl', group: 'Reputation', name: 'Google postmaster: FBL spam rate', desc: 'Feedback-loop spam rate reaches a threshold', keywords: 'gmail google postmaster spam feedback loop complaint' },
  { id: 'seed', group: 'Placement and validation', name: 'Inbox placement: Seed list', desc: 'Placement results change for a seed list', when: 'placement results change for a seed list', keywords: 'inbox spam folder placement seed' },
  { id: 'bulk', group: 'Placement and validation', name: 'Validations: Bulk job', desc: 'Bulk validation job completes', when: 'a bulk validation job completes', keywords: 'validate verification email list' },
  { id: 'preview', group: 'Placement and validation', name: 'Validations: Preview', desc: 'Email preview completes', when: 'an email preview completes', keywords: 'render email client preview' },
  { id: 'insight', group: 'Insights', name: 'AI insight', desc: 'Critical insight is created', when: 'a critical insight is created', keywords: 'ai anomaly insight' },
];

export const typeById = (id: TypeId): AlertType => ALERT_TYPES.find((t) => t.id === id) ?? ALERT_TYPES[0];

/* ---------------- Sending rate ---------------- */

export type MetricId = 'complaint' | 'delivery' | 'hard' | 'temp';
export const METRICS: Record<MetricId, { label: string; def: string; rec: string | null }> = {
  complaint: { label: 'Complaint rate', def: '0.06', rec: '0.06' },
  delivery: { label: 'Delivery rate', def: '', rec: null },
  hard: { label: 'Hard bounce rate', def: '2', rec: '2' },
  temp: { label: 'Temporary fail rate', def: '5', rec: '5' },
};
/** Delivery rate alerts when it drops, the other rates when they rise. */
export const rateDirection = (m: MetricId): 'above' | 'below' => (m === 'delivery' ? 'below' : 'above');
export const METRIC_IDS = Object.keys(METRICS) as MetricId[];

export type PeriodId = '1h' | '24h';
export const PERIODS: Record<PeriodId, string> = { '1h': '1 hour', '24h': '24 hours' };

export type WatchId = 'domain' | 'ip' | 'pool' | 'provider' | 'sub';
export const WATCH: Record<WatchId, { label: string; plural: string; all: string; items: string[] }> = {
  domain: { label: 'Sending domain', plural: 'sending domains', all: 'all sending domains', items: ['mail.acme.com', 'news.acme.com', 'promo.acme.com', 'billing.acme.com', 'support.acme.com'] },
  ip: { label: 'IP address', plural: 'IP addresses', all: 'all IP addresses', items: ['198.51.100.10', '198.51.100.11', '198.51.100.12', '203.0.113.7', '203.0.113.8'] },
  pool: { label: 'IP pool', plural: 'IP pools', all: 'all IP pools', items: ['transactional', 'marketing', 'dedicated-eu'] },
  provider: { label: 'Mailbox provider', plural: 'mailbox providers', all: 'all mailbox providers', items: ['Gmail', 'Outlook', 'Yahoo', 'iCloud', 'AOL'] },
  sub: { label: 'Subaccount', plural: 'subaccounts', all: 'all subaccounts', items: ['Marketing', 'Support', 'Billing EU'] },
};
export const WATCH_IDS = Object.keys(WATCH) as WatchId[];
export const MAX_WATCH = 10;

export type EventMode = 'both' | 'listed' | 'delisted';
export const EVENT_LABEL: Record<EventMode, string> = { both: 'Listed or delisted', listed: 'Listed only', delisted: 'Delisted only' };

/** Recommended Postmaster spam rate thresholds, in percent. */
export const PM_REC: Record<'pmdom' | 'pmfbl', string> = { pmdom: '0.3', pmfbl: '3' };
export const LIMIT_REC = ['50', '75'];
/** Most editable thresholds before the fixed 100% one. */
export const MAX_LIMITS = 4;

/* ---------------- Alert model ---------------- */

/** One source type in an alert's filter. No values selected means all of that type. */
export interface SourceFilter {
  type: WatchId;
  values: string[];
}

export interface AlertConfig {
  metric: MetricId;
  value: string;
  period: PeriodId;
  /** Source types the alert monitors (union), each with up to MAX_WATCH values. */
  sources: SourceFilter[];
  event: EventMode;
  pmValue: string;
  limits: string[];
}

/** Recipients typed for one alert only (the "Custom for this alert only" option). */
export interface CustomDest {
  emails: string[];
  slack: string[];
  webhooks: string[];
}

export interface Alert {
  id: string;
  name: string;
  typeId: TypeId;
  /** Recipient groups this alert sends to (at least one). May include CUSTOM_CHANNEL. */
  channelIds: string[];
  /** Set when channelIds includes CUSTOM_CHANNEL. */
  custom?: CustomDest;
  enabled: boolean;
  updated: string;
  config: AlertConfig;
}

export const defaultConfig = (typeId: TypeId = 'rate'): AlertConfig => ({
  metric: 'complaint',
  value: METRICS.complaint.def,
  period: '1h',
  sources: [],
  event: 'both',
  pmValue: typeId === 'pmdom' ? PM_REC.pmdom : PM_REC.pmfbl,
  limits: [...LIMIT_REC],
});

/* ---------------- Channel settings ---------------- */

export interface ChannelSet {
  id: string;
  name: string;
  emails: string[];
  slack: string[];
  webhooks: string[];
  /** Signs HTTP payloads sent to this channel's webhooks. Created with the first webhook. */
  signingKey?: string;
}

export const DEFAULT_CHANNEL = 'default';
export const CUSTOM_CHANNEL = 'custom';
/** Slack is connected once per account; the prototype starts connected. */
export const SLACK_WORKSPACE = 'Acme workspace';
export const SLACK_COMMAND = '/mailgun-alerts subscribe [event]';
export const SLACK_CHANNELS = ['#alerts', '#deliverability', '#oncall', '#email-ops', '#general'];

/** The signed-in account's email; the Default set starts with only this address. */
export const ACCOUNT_EMAIL = 'john.doe@acme.com';

export const CHANNEL_SETS: ChannelSet[] = [
  { id: DEFAULT_CHANNEL, name: 'Default', emails: [ACCOUNT_EMAIL], slack: [], webhooks: [] },
];

export const channelName = (sets: ChannelSet[], id: string): string =>
  id === CUSTOM_CHANNEL ? 'Custom' : sets.find((c) => c.id === id)?.name ?? 'Default';

/** Table label: up to two group names, then "+N". */
export const channelsLabel = (sets: ChannelSet[], ids: string[]): string =>
  `${ids.slice(0, 2).map((id) => channelName(sets, id)).join(', ')}${ids.length > 2 ? ` +${ids.length - 2}` : ''}`;

export const destinationCount = (c: ChannelSet): number => c.emails.length + c.slack.length + c.webhooks.length;

/* ---------------- Text helpers ---------------- */

const lower = (s: string) => s.toLowerCase();

const joinAnd = (parts: string[]): string =>
  parts.length <= 2 ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;

export const scopeText = (cfg: AlertConfig): string =>
  joinAnd(
    cfg.sources.map((s) => {
      const w = WATCH[s.type];
      return s.values.length ? `${s.values.length} ${s.values.length === 1 ? (s.type === "ip" ? w.label : lower(w.label)) : w.plural}` : w.all;
    }),
  );

const joinOr = (parts: string[]): string =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} or ${parts[parts.length - 1]}`;

export const limitValues = (cfg: AlertConfig): number[] =>
  cfg.limits
    .filter((v) => v.trim() !== '')
    .map((v) => Number(v))
    .filter((n) => !Number.isNaN(n))
    .sort((a, b) => a - b)
    .concat([100]);

/** Value for the recap: **bold** when it is a usable percentage, otherwise a [[label|field]] marker the recap renders as a link to that field. */
const pctOrBlank = (v: string, key: string): string => {
  const n = Number(v.trim());
  return v.trim() !== '' && !Number.isNaN(n) && n > 0 && n <= 100 ? `**${v.trim()}%**` : `[[enter a value|${key}]]`;
};

/** Condition for the table. Read straight after the Type column, e.g. "Domain blocklist" then "Is listed or delisted". */
export const conditionShort = (typeId: TypeId, cfg: AlertConfig): string => {
  switch (typeId) {
    case 'rate':
      return `${METRICS[cfg.metric].label} is ${rateDirection(cfg.metric)} ${cfg.value || '?'}% in the last ${PERIODS[cfg.period]}`;
    case 'pmdom':
    case 'pmfbl':
      return `Is at or above ${cfg.pmValue || '?'}%`;
    case 'limit':
      return `Usage reaches ${joinOr(limitValues(cfg).map((n) => `${n}%`))} of the monthly limit`;
    case 'domain':
    case 'ip':
      return `Is ${cfg.event === 'both' ? 'listed or delisted' : cfg.event}`;
    case 'content':
      return 'Threat is detected';
    case 'seed':
      return 'Placement results change';
    case 'bulk':
    case 'preview':
      return 'Completes';
    case 'insight':
      return 'Critical insight is created';
    default:
      return typeById(typeId).desc;
  }
};

/** Sentence for the panel summary (without the leading "This alert will notify …"). Editable values are wrapped in ** for bold. */
export const conditionSentence = (typeId: TypeId, cfg: AlertConfig): string => {
  switch (typeId) {
    case 'rate':
      return `when the **${lower(METRICS[cfg.metric].label)}** is ${rateDirection(cfg.metric)} ${pctOrBlank(cfg.value, 'value')} in the last **${PERIODS[cfg.period]}**, across ${cfg.sources.length === 0 ? '[[select a source|sources]]' : `**${scopeText(cfg)}**`}.`;
    case 'pmdom':
    case 'pmfbl':
      return `when the ${typeId === 'pmdom' ? 'domain' : 'feedback-loop'} spam rate reaches ${pctOrBlank(cfg.pmValue, 'pm')} or more, across all Postmaster domains.`;
    case 'limit':
      return `when a subaccount's usage reaches ${cfg.limits.some((v) => v.trim() !== '') ? `**${joinOr(limitValues(cfg).map((n) => `${n}%`))}**` : '[[add a value|limits]]'} of its monthly limit.`;
    case 'domain':
    case 'ip': {
      const noun = typeId === 'domain' ? 'domain' : 'IP';
      return `when a monitored ${noun} is **${cfg.event === 'both' ? 'listed or delisted' : cfg.event}**.`;
    }
    default:
      return `when ${typeById(typeId).when ?? lower(typeById(typeId).desc)}.`;
  }
};

/* ---------------- Sample alerts ---------------- */

const cfg = (typeId: TypeId, patch: Partial<AlertConfig> = {}): AlertConfig => ({ ...defaultConfig(typeId), ...patch });

export const SAMPLE_ALERTS: Alert[] = [
  { id: 'a1', name: 'Complaints, marketing domains', typeId: 'rate', channelIds: ['deliv'], enabled: true, updated: 'Nov 24, 2026', config: cfg('rate', { metric: 'complaint', value: '0.06', sources: [{ type: 'domain', values: ['news.acme.com', 'promo.acme.com'] }] }) },
  { id: 'a2', name: 'Hard bounces, all domains', typeId: 'rate', channelIds: [DEFAULT_CHANNEL], enabled: true, updated: 'Nov 20, 2026', config: cfg('rate', { metric: 'hard', value: '2', period: '24h' }) },
  { id: 'a3', name: 'Temp fails, dedicated pool', typeId: 'rate', channelIds: ['oncall'], enabled: false, updated: 'Nov 12, 2026', config: cfg('rate', { metric: 'temp', value: '5', sources: [{ type: 'pool', values: ['dedicated-eu'] }] }) },
  { id: 'a4', name: 'Domain blocklist', typeId: 'domain', channelIds: [DEFAULT_CHANNEL], enabled: true, updated: 'Oct 30, 2026', config: cfg('domain') },
  { id: 'a7', name: 'Google postmaster: Domain spam rate', typeId: 'pmdom', channelIds: ['deliv'], enabled: true, updated: 'Oct 18, 2026', config: cfg('pmdom') },
  { id: 'a8', name: 'Inbox placement: Seed list', typeId: 'seed', channelIds: [DEFAULT_CHANNEL], enabled: false, updated: 'Sep 29, 2026', config: cfg('seed') },
  { id: 'a9', name: 'Subaccount Feature Limit Alert', typeId: 'limit', channelIds: ['owners'], enabled: true, updated: 'Sep 2, 2026', config: cfg('limit') },
];

/** Types that can be added only once (everything except Sending rate, which can have many). */
export const SINGLE_TYPES: TypeId[] = ALERT_TYPES.filter((t) => t.id !== 'rate').map((t) => t.id);

/* ---------------- Suggested alerts (empty state) ---------------- */

export interface Preset {
  typeId: TypeId;
  name: string;
  config: AlertConfig;
}

export const STARTER_ALERTS: Preset[] = [
  { typeId: 'rate', name: 'High complaint rate', config: defaultConfig('rate') },
  { typeId: 'rate', name: 'High hard bounce rate', config: { ...defaultConfig('rate'), metric: 'hard', value: METRICS.hard.def } },
  { typeId: 'domain', name: typeById('domain').name, config: defaultConfig('domain') },
];

/** Subaccounts and their monthly sending limit (null = no limit set). Prototype data: none have a limit yet. */
export const SUBACCOUNT_LIMITS: { name: string; limit: number | null }[] = [
  { name: 'Marketing', limit: null },
  { name: 'Support', limit: null },
  { name: 'Billing EU', limit: null },
];
