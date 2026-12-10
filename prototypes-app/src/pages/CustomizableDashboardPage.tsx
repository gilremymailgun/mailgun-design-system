import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { Page } from '@ds/patterns/Page/Page';
import { Button } from '@ds/components/Button/Button';
import { Banner } from '@ds/components/Banner/Banner';
import { Toast } from '@ds/components/Toast/Toast';
import { COLS, MAX_H, MIN_H, MIN_W, bottomOf, compact, firstFit, moveItem, resizeItem } from './dashboard-grid';
import './customizable-dashboard.css';

/* Customizable dashboard prototype: add, remove and arrange widgets from the widget library.
   The free-plan "Upgrade to save" flow (preview banner, plans page, upgrade copy) is kept below
   but hidden behind UPGRADE_FLOW for a future iteration. */
const UPGRADE_FLOW = false;
/* The blue intro banners (home and customizing) are hidden for now. Set to true to bring them back. */
const SHOW_BANNERS = false;

type WidgetId =
  | 'delivery' | 'opened' | 'bounce' | 'failed' | 'clicked' | 'unsub' | 'complained'
  | 'tickets' | 'overview' | 'account' | 'domains' | 'movers' | 'fixfirst' | 'health' | 'healthalert';
type Size = 's' | 'l';
type Format = 'Number' | 'Bar' | 'Line' | 'List' | 'Summary';

interface WidgetDef {
  type: 'm' | 'b';
  title: string;
  desc: string;
  val?: string;
  sub?: string;
}

const DEFS: Record<WidgetId, WidgetDef> = {
  delivery: { type: 'm', title: 'Delivery rate', val: '100%', sub: '258/258', desc: 'Percentage of sent emails that were delivered.' },
  opened: { type: 'm', title: 'Opened rate', val: '1.16%', sub: '3/258', desc: 'Percentage of emails that are opened vs delivered.' },
  bounce: { type: 'm', title: 'Bounce rate', val: '0%', sub: '0/258', desc: 'Percentage of processed emails that received a hard bounce.' },
  failed: { type: 'm', title: 'Failed rate', val: '0%', sub: '0/258', desc: 'Messages that failed to reach recipients.' },
  clicked: { type: 'm', title: 'Clicked rate', val: '0%', sub: '0/258', desc: 'Percentage of emails that were clicked vs delivered.' },
  unsub: { type: 'm', title: 'Unsubscribed rate', val: '0%', sub: '0/2', desc: 'Percentage of emails that unsubscribed vs delivered.' },
  complained: { type: 'm', title: 'Complaint rate', val: '0%', sub: '0/258', desc: 'Percentage of delivered emails marked as spam.' },
  tickets: { type: 'b', title: 'Support tickets', desc: 'Open support tickets.' },
  overview: { type: 'b', title: 'Sending overview', desc: 'Accepted, delivered, opened, and clicked counts visualized over time.' },
  account: { type: 'b', title: 'Mailgun', desc: 'Plan and usage.' },
  domains: { type: 'b', title: 'Sending domains', desc: 'Sending domains and their verification status.' },
  health: { type: 'b', title: 'Email health score', desc: 'Your account score, or the score of one domain you choose to monitor.' },
  healthalert: { type: 'b', title: 'Email health score alert', desc: 'Tells you when your score goes up or down vs the previous 30 days, and what drove the change. Choose your account or one domain.' },
  fixfirst: { type: 'b', title: 'Fix these first', desc: 'Domains to work on first, ranked by how far they are below Healthy and how much email they deliver.' },
  movers: { type: 'b', title: 'Biggest movers', desc: 'Domains whose email health score changed the most vs the previous 30 days.' },
};

const SEND_IDS: WidgetId[] = ['overview', 'delivery', 'opened', 'clicked', 'bounce', 'failed', 'unsub', 'complained', 'domains'];
const ACCOUNT_IDS: WidgetId[] = ['account', 'tickets'];
const OPTIMIZE_IDS: WidgetId[] = ['health', 'healthalert', 'fixfirst', 'movers'];
/* Widgets offered in a small (metric tile) and a large format. */
const SIZED: WidgetId[] = ['health', 'fixfirst', 'movers'];
const LIBRARY: { cat: string; ids: WidgetId[] }[] = [
  { cat: 'Send', ids: SEND_IDS },
  { cat: 'Optimize', ids: OPTIMIZE_IDS },
  { cat: 'Account', ids: ACCOUNT_IDS },
];
const ALL_IDS = LIBRARY.flatMap((g) => g.ids);
/* A widget on the dashboard. The same widget can be added more than once, so each has its own key. */
interface Item { key: string; id: WidgetId; size: Size; x: number; y: number; w: number; h: number }
const MULTI: WidgetId[] = ['health', 'healthalert'];

/* Grid geometry: 12 columns. Every compact widget (metric tiles and small formats) is 2 x 3, the least height that fits the tightest one, so they line up; a full widget is 4 wide. */
const ROW_H = 52;
const GAP = 16;
const STACK_BELOW = 760;
const dimsFor = (id: WidgetId, size: Size): { w: number; h: number } => {
  if (SIZED.includes(id)) {
    if (size === 's') return { w: 2, h: 3 };
    return { w: 4, h: id === 'movers' || id === 'fixfirst' ? 8 : 6 };
  }
  if (DEFS[id].type === 'm') return { w: 2, h: 3 };
  return { w: 4, h: id === 'overview' ? 6 : 4 };
};
const COMPACT_H = 3;
const LARGE_MIN_H = 5;
const place = (items: Item[], id: WidgetId, size: Size, key: string): Item[] => {
  const d = dimsFor(id, size);
  return [...items, { key, id, size, ...d, ...firstFit(items, d.w, d.h) }];
};
const DEFAULT_LAYOUT: Item[] = (['delivery', 'opened', 'bounce', 'failed', 'clicked', 'unsub', 'tickets', 'overview', 'account'] as WidgetId[])
  .reduce<Item[]>((acc, id) => place(acc, id, 'l', id), []);

const formatsOf = (id: WidgetId): Format[] => {
  if (id === 'overview') return ['Bar', 'Line'];
  if (id === 'domains' || id === 'tickets' || id === 'movers' || id === 'fixfirst') return ['List'];
  if (id === 'health' || id === 'healthalert') return [];
  if (id === 'account') return ['Summary'];
  return ['Number', 'Bar', 'Line'];
};
const isTimed = (id: WidgetId) => DEFS[id].type === 'm' || id === 'overview';

/* Sample data from the Email health score page: biggest movers vs the previous 30 days,
   domains with 10,000+ emails and a move of 3+ points, best improvement first, biggest drop last. */
const MOVERS: { name: string; delta: number; score: number; color: string }[] = [
  { name: 'hello.acme.com', delta: 8, score: 92, color: '#23613c' },
  { name: 'events.acme.com', delta: 6, score: 86, color: '#23613c' },
  { name: 'alerts.acme.com', delta: 3, score: 89, color: '#23613c' },
  { name: 'sales.acme.com', delta: -7, score: 76, color: '#8f5509' },
  { name: 'eu.acme.com', delta: -8, score: 88, color: '#23613c' },
  { name: 'survey.acme.com', delta: -12, score: 63, color: '#b3302f' },
  { name: 'winback.acme.com', delta: -13, score: 48, color: '#b3302f' },
  { name: 'promo-eu.acme.com', delta: -14, score: 38, color: '#b3302f' },
];

/* Sample data from the Email health score page: top 5 domains by priority
   (shortfall below Healthy x delivered volume, boosted for sharp drops). */
const FIX_FIRST: { name: string; score: number; color: string; sent: string; count: string; pts: number }[] = [
  { name: 'winback.acme.com', score: 48, color: '#b3302f', sent: '460,000', count: '106 complaints', pts: 22 },
  { name: 'leads.acme.com', score: 55, color: '#b3302f', sent: '215,000', count: '26 complaints', pts: 11 },
  { name: 'promo.acme.com', score: 82, color: '#8f5509', sent: '1,020,000', count: '102 complaints', pts: 9 },
  { name: 'promo-eu.acme.com', score: 38, color: '#b3302f', sent: '76,000', count: '319 critical failures', pts: 20 },
  { name: 'survey.acme.com', score: 63, color: '#b3302f', sent: '140,000', count: '24 complaints', pts: 16 },
];

const BAR_VALUES: [number, number][] = [[130, 128], [0, 0], [135, 133], [2, 2], [1, 1], [0, 0], [3, 2], [1, 1]];

const OverviewChart = () => (
  <svg viewBox="0 0 290 112" width="100%" height="140" role="img" aria-label="Sending overview bar chart">
    <line x1="0" y1="100.5" x2="290" y2="100.5" stroke="#dfe3e6" />
    {BAR_VALUES.map(([a, d], i) => (
      <g key={i}>
        <rect x={14 + i * 34} y={100 - a * 0.7} width="6" height={Math.max(a * 0.7, 1)} fill="#53bd69" />
        <rect x={22 + i * 34} y={100 - d * 0.7} width="6" height={Math.max(d * 0.7, 1)} fill="#f26d6d" />
      </g>
    ))}
  </svg>
);

/* Sample domains from the Email health score page: name, score (null = not ready), delivered, points lost per measure. */
const HEALTH_DOMAINS: [string, number | null, number, number[] | null][] = [
  ['mg.acme.com', 94, 1240000, [2, 2, 0, 1, 1]], ['news.acme.com', 91, 860000, [3, 3, 1, 1, 1]], ['receipts.acme.com', 96, 410000, [1, 1, 0, 1, 1]],
  ['alerts.acme.com', 89, 220000, [3, 2, 2, 1, 3]], ['hello.acme.com', 92, 95000, [2, 3, 0, 1, 2]], ['billing.acme.com', 97, 61000, [1, 0, 0, 0, 2]],
  ['eu.acme.com', 88, 305000, [4, 3, 1, 2, 2]], ['support.acme.com', 90, 74000, [2, 2, 0, 3, 3]], ['onboarding.acme.com', 93, 133000, [2, 2, 0, 1, 2]],
  ['digest.acme.com', 87, 540000, [4, 3, 2, 2, 2]], ['careers.acme.com', 95, 18000, [1, 1, 0, 2, 1]], ['events.acme.com', 86, 47000, [3, 3, 3, 2, 3]],
  ['promo.acme.com', 82, 1020000, [3, 9, 2, 2, 2]], ['offers.acme.com', 78, 380000, [8, 4, 5, 2, 3]], ['partners.acme.com', 74, 52000, [6, 2, 1, 2, 15]],
  ['app.acme.com', 84, 690000, [4, 3, 1, 6, 2]], ['community.acme.com', 71, 29000, [5, 4, 10, 3, 7]], ['sales.acme.com', 76, 88000, [4, 3, 2, 10, 5]],
  ['winback.acme.com', 48, 460000, [10, 22, 8, 4, 8]], ['leads.acme.com', 55, 215000, [10, 11, 10, 4, 10]], ['survey.acme.com', 63, 140000, [7, 16, 3, 4, 7]],
  ['beta.acme.com', 67, 12500, [6, 6, 1, 10, 10]], ['promo-eu.acme.com', 38, 76000, [10, 18, 10, 4, 20]],
  ['pilot.acme.com', null, 6300, null], ['staging.acme.com', null, 1900, null],
];
const MEASURES = ['Bounces', 'Complaints', 'Spam traps', 'Full mailboxes', 'Critical failures'];
const READY_AT = 10000;
type Tone = 'ok' | 'warn' | 'bad' | 'none';
const TONE: Record<Tone, { label: string; fg: string; arc: string }> = {
  ok: { label: 'Healthy', fg: '#23613c', arc: '#53bd69' },
  warn: { label: 'Caution', fg: '#8f5509', arc: '#c97a12' },
  bad: { label: 'Urgent', fg: '#b3302f', arc: '#e24b4a' },
  none: { label: 'Not ready', fg: '#4b575e', arc: '#b9c3c9' },
};
const toneOf = (score: number): Tone => (score > 85 ? 'ok' : score >= 70 ? 'warn' : 'bad');
const SCORED_DOMAINS = HEALTH_DOMAINS.filter((d) => d[1] != null);
const ACCOUNT_SCORE = Math.round(
  SCORED_DOMAINS.reduce((a, d) => a + (d[1] as number) * d[2], 0) / SCORED_DOMAINS.reduce((a, d) => a + d[2], 0),
);

const HealthWidget = ({ size }: { size: Size }) => {
  const [domain, setDomain] = useState('all');
  const d = HEALTH_DOMAINS.find((x) => x[0] === domain);
  const px = size === 's' ? 72 : 104;
  const R = 30;
  const C = 2 * Math.PI * R;
  const SW = 7;

  let score: number | null;
  let tone: Tone;
  let frac: number;
  let info: ReactNode;
  if (!d) {
    score = ACCOUNT_SCORE; tone = toneOf(score); frac = score / 100;
    info = `${HEALTH_DOMAINS.length} domains, last 30 days`;
  } else if (d[1] == null) {
    score = null; tone = 'none'; frac = d[2] / READY_AT;
    info = <><b>{d[2].toLocaleString('en-US')}</b>{` of ${READY_AT.toLocaleString('en-US')} emails`}</>;
  } else {
    score = d[1]; tone = toneOf(score); frac = score / 100;
    const c = d[3] ?? [];
    const top = c.indexOf(Math.max(...c));
    info = tone === 'ok' ? 'No action needed' : <>{`${MEASURES[top]}:`}<br /><b>{`\u2212${c[top]} pts`}</b></>;
  }
  const t = TONE[tone];

  const counts = (['ok', 'warn', 'bad'] as Tone[]).map((k) => ({
    k,
    n: SCORED_DOMAINS.filter((x) => toneOf(x[1] as number) === k).length,
  }));
  const notReady = HEALTH_DOMAINS.length - SCORED_DOMAINS.length;

  return (
    <div className={`cd-w__body cd-hs cd-hs--${size}`}>
      <div className="cd-hs__top">
        <div className="cd-hs__ring" style={{ width: px, height: px }} role="img" aria-label={`${score ?? 'No'} score, ${t.label}`}>
          <svg width={px} height={px} viewBox="0 0 72 72" aria-hidden="true">
            <circle cx="36" cy="36" r={R} fill="none" stroke="#dfe3e6" strokeWidth={SW} />
            <circle className="cd-hs__arc" cx="36" cy="36" r={R} fill="none" stroke={t.arc} strokeWidth={SW} strokeLinecap="round"
              strokeDasharray={`${Math.max(frac * C - SW, 0.01)} ${C}`} strokeDashoffset={-SW / 2} transform="rotate(-90 36 36)" />
          </svg>
          <span className="cd-hs__val" style={{ fontSize: size === 's' ? 24 : 34, lineHeight: size === 's' ? '30px' : '40px' }}>{score ?? '—'}</span>
        </div>
        <div className="cd-hs__txt">
          <span className="cd-hs__band" style={{ color: t.fg }}>{t.label}</span>
          <div className="cd-hs__info">{info}</div>
        </div>
      </div>
      {size === 'l' && (
        <div className="cd-hs__stats">
          {!d ? (
            <>
              {counts.map(({ k, n }) => (
                <div key={k}><b style={{ color: TONE[k].fg }}>{n}</b><span>{TONE[k].label}</span></div>
              ))}
              <div><b style={{ color: TONE.none.fg }}>{notReady}</b><span>Not ready</span></div>
            </>
          ) : d[3] ? (
            d[3].map((n, i) => (
              <div key={MEASURES[i]}><b>{`\u2212${n}`}</b><span>{MEASURES[i]}</span></div>
            ))
          ) : (
            <div className="cd-hs__wait">Scores start once a domain has delivered {READY_AT.toLocaleString('en-US')} emails.</div>
          )}
        </div>
      )}
      <div className="cd-hs__sel">
        <select value={domain} onChange={(e) => setDomain(e.target.value)} aria-label="Domain to monitor">
          <option value="all">All domains</option>
          {HEALTH_DOMAINS.map((x) => <option key={x[0]} value={x[0]}>{x[0]}</option>)}
        </select>
      </div>
    </div>
  );
};

/* Alternate Email health score widget, styled like a credit score alert: it leads with how the score changed
   (up, down or unchanged) vs the previous 30 days, then what drove it. Previous scores are from the Email health score page. */
const PREV_SCORES: Record<string, number> = {
  'mg.acme.com': 93, 'news.acme.com': 92, 'receipts.acme.com': 96, 'alerts.acme.com': 86, 'hello.acme.com': 84, 'billing.acme.com': 97,
  'eu.acme.com': 96, 'support.acme.com': 89, 'onboarding.acme.com': 94, 'digest.acme.com': 87, 'careers.acme.com': 94, 'events.acme.com': 80,
  'promo.acme.com': 88, 'offers.acme.com': 80, 'partners.acme.com': 79, 'app.acme.com': 85, 'community.acme.com': 70, 'sales.acme.com': 83,
  'winback.acme.com': 61, 'leads.acme.com': 58, 'survey.acme.com': 75, 'beta.acme.com': 66, 'promo-eu.acme.com': 52,
};
const SCORED_SENT_TOTAL = SCORED_DOMAINS.reduce((a, d) => a + d[2], 0);
const ACCOUNT_PREV = Math.round(SCORED_DOMAINS.reduce((a, d) => a + (PREV_SCORES[d[0]] ?? (d[1] as number)) * d[2], 0) / SCORED_SENT_TOTAL);
const pts = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`;
const CHANGE = {
  down: { fg: '#b3302f', bg: '#fdf0ef', edge: '#e24b4a' },
  up: { fg: '#23613c', bg: '#edf7f0', edge: '#53bd69' },
  flat: { fg: '#4b575e', bg: '#f3f5f6', edge: '#b9c3c9' },
};

/* A 30-day series from the previous score to the current one, with a small steady wobble (sample data only). */
const WOBBLE = [0, 0.6, -0.4, 0.5, 0, -0.6, 0.4, 0.3, -0.5, 0.2, 0.5, -0.3, 0, 0.4, -0.2, 0];
const trendOf = (from: number, to: number): number[] =>
  WOBBLE.map((w, i) => (i === WOBBLE.length - 1 ? to : from + ((to - from) * i) / (WOBBLE.length - 1) + w * Math.min(2, Math.abs(to - from) / 3 + 0.5)));

/* Everything the alert widget and the alert banner show for one scope: the account ('all') or a single domain. */
const healthAlertData = (domain: string) => {
  const d = HEALTH_DOMAINS.find((x) => x[0] === domain);

  const score: number | null = d ? d[1] : ACCOUNT_SCORE;
  const prev: number | null = d ? (PREV_SCORES[d[0]] ?? null) : ACCOUNT_PREV;
  const tone: Tone = score == null ? 'none' : toneOf(score);
  const t = TONE[tone];
  const change = score != null && prev != null ? score - prev : 0;
  const dir = change < 0 ? 'down' : change > 0 ? 'up' : 'flat';
  const c = CHANGE[dir];

  let reason: ReactNode = null;
  if (score != null) {
    if (!d) {
      const mover = SCORED_DOMAINS
        .map((x) => ({ name: x[0], delta: ((x[1] as number) - (PREV_SCORES[x[0]] ?? (x[1] as number))) * x[2] }))
        .sort((a, b) => (change < 0 ? a.delta - b.delta : b.delta - a.delta))[0];
      const moved = Math.abs((SCORED_DOMAINS.find((x) => x[0] === mover.name)?.[1] as number) - PREV_SCORES[mover.name]);
      reason = change === 0 ? 'Your score is steady across all domains.' : <><b>{mover.name}</b>{` ${change < 0 ? 'fell' : 'rose'} ${pts(moved)}, the biggest effect on your account score.`}</>;
    } else {
      const counts = d[3] ?? [];
      const top = counts.indexOf(Math.max(...counts));
      reason = tone === 'ok' && change >= 0 ? 'No action needed.' : <><b>{MEASURES[top]}</b>{` cost ${pts(counts[top])}, your biggest drag.`}</>;
    }
  }

  const hasChange = score != null && prev != null;
  const trend = hasChange ? trendOf(prev, score) : [];
  const mid = (Math.min(...trend) + Math.max(...trend)) / 2;
  const half = Math.max((Math.max(...trend) - Math.min(...trend)) / 2 + 1, 4);
  const lo = mid - half;
  const hi = mid + half;
  const xy = trend.map((v, i) => [3 + (i * 94) / (trend.length - 1), 4 + (1 - (v - lo) / (hi - lo)) * (100 - 8)] as const);
  const end = xy[xy.length - 1];
  return { d, score, prev, change, dir, c, t, reason, hasChange, xy, end };
};

const AlertSpark = ({ xy, end, color, label }: { xy: (readonly [number, number])[]; end: readonly [number, number]; color: string; label: string }) => (
  <div className="cd-ha__spark">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={label}>
      <polyline points={xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
    <span className="cd-ha__dot" style={{ left: `${end[0]}%`, top: `${end[1]}%`, background: color }} />
  </div>
);

const HealthAlertWidget = () => {
  const [domain, setDomain] = useState('all');
  const { score, prev, change, dir, c, t, reason, hasChange, xy, end } = healthAlertData(domain);
  const spark = hasChange && <AlertSpark xy={xy} end={end} color={c.fg} label={`Score over the last 30 days, from ${prev} to ${score}`} />;
  const caption = hasChange
    ? dir === 'flat' ? 'vs the previous 30 days' : ''
    : score == null ? 'Score not ready yet' : 'No previous score to compare';
  const band = <span className="cd-ha__bandtxt" style={{ color: t.fg }}>{t.label}</span>;

  return (
    <div className="cd-w__body cd-hs cd-ha" role="status">
      <div className="cd-ha__hero">
        <div className="cd-ha__lead">
          <div className="cd-ha__main">
            <div className="cd-ha__delta" style={{ color: c.fg }}>
              {hasChange ? (
                <>
                  <svg className="cd-ha__arrow" viewBox="0 0 12 12" aria-hidden="true">
                    {dir === 'flat' ? <path d="M1.5 6h9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /> : <path d={dir === 'down' ? 'M6 10 1.5 3.5h9z' : 'M6 2 10.5 8.5h-9z'} fill="currentColor" />}
                  </svg>
                  <span className="cd-ha__figure">
                    <span className={`cd-ha__num${dir === 'flat' ? ' cd-ha__num--text' : ''}`}>{dir === 'flat' ? 'No change' : Math.abs(change)}</span>
                    {dir !== 'flat' && <span className="cd-ha__unit">pts</span>}
                  </span>
                </>
              ) : <span className="cd-ha__figure"><span className="cd-ha__num">{'\u2014'}</span></span>}
            </div>
            {score != null && <div className="cd-ha__nowside"><span>Now <b>{score}</b></span>{band}</div>}
          </div>
          {score != null && <div className="cd-ha__nowbelow"><span>Now <b>{score}</b></span>{band}</div>}
          {caption && <div className="cd-ha__cap">{caption}</div>}
        </div>
        {spark && <div className="cd-ha__trend">{spark}<span className="cd-ha__trendlbl">Last 30 days</span></div>}
      </div>
      {score != null && <div className="cd-ha__nowline">Now <b>{score}</b>, {band}</div>}
      {reason && <div className="cd-ha__reason">{reason}</div>}
      <div className="cd-hs__sel cd-ha__foot">
        <select value={domain} onChange={(e) => setDomain(e.target.value)} aria-label="Domain to monitor">
          <option value="all">All domains</option>
          {HEALTH_DOMAINS.map((x) => <option key={x[0]} value={x[0]}>{x[0]}</option>)}
        </select>
        <a className="cd-ha__more" href="#/email-health-score">
          <span className="cd-ha__more-long">See full report</span>
          <span className="cd-ha__more-short">See report</span>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h11m-4-4 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </a>
      </div>
    </div>
  );
};

/* Alternate presentation: the same alert as a banner across the top of the dashboard, for the account score. */
/* Banner copy: range names. The subtext is the same short reason the widget shows. */
const RANGE_NAME: Record<Tone, string> = { ok: 'Healthy', warn: 'At risk', bad: 'Requires attention', none: 'Not ready' };

/* Banner scenarios for the prototype: one is picked at random on each page load (never the same one twice in a row).
   Accounts with several domains name the domain that moved most; single-domain accounts name the metric instead, and
   may add a prior-period line (sample numbers here). */
type BannerScenario = {
  prev: number; score: number;
  metric: { drag: string; lift: string };
  mover?: [string, number];  /* multi-domain: [domain, points] */
  single?: number;           /* single-domain: points the metric moved the score */
  detail?: string;           /* single-domain: what changed in the metric */
};
const M = {
  complaints: { drag: 'Complaints', lift: 'Fewer complaints' },
  bounces: { drag: 'Bounces', lift: 'Fewer bounces' },
  unsubs: { drag: 'Unsubscribes', lift: 'Fewer unsubscribes' },
};
const BANNER_SCENARIOS: BannerScenario[] = [
  { prev: 86, score: 83, metric: M.bounces, mover: ['promo.acme.com', 6] },
  { prev: 70, score: 61, metric: M.complaints, mover: ['winback.acme.com', 13] },
  { prev: 90, score: 88, metric: M.unsubs, mover: ['eu.acme.com', 8] },
  { prev: 86, score: 90, metric: M.complaints, mover: ['hello.acme.com', 8] },
  { prev: 73, score: 78, metric: M.bounces, mover: ['alerts.acme.com', 3] },
  { prev: 60, score: 66, metric: M.complaints, mover: ['survey.acme.com', 12] },
  { prev: 70, score: 61, metric: M.complaints, single: 9, detail: 'Complaint rate rose from 0.1% to 0.4% in the last 30 days.' },
  { prev: 86, score: 83, metric: M.bounces, single: 5 },
  { prev: 73, score: 80, metric: M.bounces, single: 6, detail: 'Bounce rate fell from 3.2% to 1.1% in the last 30 days.' },
];
const pickScenario = () => {
  let last = -1;
  try { last = Number(window.sessionStorage.getItem('cd-banner-scenario') ?? -1); } catch { /* storage unavailable */ }
  let i = Math.floor(Math.random() * BANNER_SCENARIOS.length);
  if (i === last) i = (i + 1) % BANNER_SCENARIOS.length;
  try { window.sessionStorage.setItem('cd-banner-scenario', String(i)); } catch { /* storage unavailable */ }
  return BANNER_SCENARIOS[i];
};

const HealthAlertBanner = ({ onClose }: { onClose: () => void }) => {
  const [sc] = useState(pickScenario);
  const score = sc.score;
  const change = sc.score - sc.prev;
  const dir = change < 0 ? 'down' : change > 0 ? 'up' : 'flat';
  const c = CHANGE[dir];
  const down = dir === 'down';
  const reason: ReactNode = sc.mover
    ? <><b>{sc.mover[0]}</b>{` ${down ? 'fell' : 'rose'} ${pts(sc.mover[1])}, mostly from ${down ? sc.metric.drag.toLowerCase() : sc.metric.lift.toLowerCase()}.`}</>
    : sc.detail
      ?? `${down ? sc.metric.drag + ' cost' : sc.metric.lift + ' added'} ${pts(sc.single ?? Math.abs(change))}, the biggest ${down ? 'drag on' : 'lift to'} your score.`;
  const tone = toneOf(score);
  /* "still" when the range is unchanged, "now" when the score crossed into a new one. */
  const range = <>{toneOf(sc.prev) === tone ? 'still' : 'now'} <span style={{ color: TONE[tone].fg }}>{RANGE_NAME[tone]}</span></>;
  const icon = dir === 'down' ? 'M2 5l5 5 3-3 6 6M12 13h4v-4' : 'M2 13l5-5 3 3 6-6M12 5h4v4';
  /* One CTA for every scenario, drops and improvements alike. */
  /* Not linked to the score page for now: its data is a fixed account, so it would contradict the random scenarios. */
  const cta = 'See what changed';
  return (
    <div className="cd-hb-wrap">
      <section className="cd-hb" role="status" aria-label="Email health score alert">
        <span className="cd-hb__icon" style={{ color: c.fg }} aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg>
        </span>
        <div className="cd-hb__msg">
          <strong>
            Your email health score <span style={{ color: c.fg }}>{dir === 'down' ? 'dropped' : 'improved'} {pts(Math.abs(change))}</span> to {score}
            {' '}({range})
          </strong>
          <span>{reason}</span>
          <div className="cd-hb__action">
            <Button hierarchy="secondary" size="small" iconPosition="trailing" icon={<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M14.1608 8.565C14.4807 8.24512 14.4807 7.75463 14.1608 7.43475L10.962 4.23592C10.8059 4.12466 10.6154 4.07234 10.4244 4.08825C10.2334 4.10415 10.0542 4.18726 9.91863 4.3228C9.78309 4.45835 9.69998 4.63755 9.68407 4.82857C9.66817 5.0196 9.72049 5.21008 9.83175 5.36617L11.6551 7.20017H2.3998C2.18771 7.20017 1.9843 7.28442 1.83433 7.4344C1.68435 7.58437 1.6001 7.78778 1.6001 7.99988C1.6001 8.21197 1.68435 8.41538 1.83433 8.56535C1.9843 8.71533 2.18771 8.79958 2.3998 8.79958H11.6551L9.82109 10.6336C9.70983 10.7897 9.65751 10.9802 9.67341 11.1712C9.68932 11.3622 9.77243 11.5414 9.90797 11.6769C10.0435 11.8125 10.2227 11.8956 10.4137 11.9115C10.6048 11.9274 10.7952 11.8751 10.9513 11.7638L14.1502 8.565H14.1608Z" fill="currentColor" /></svg>}>{cta}</Button>
          </div>
        </div>
        <button type="button" className="cd-hb__close" onClick={onClose} aria-label="Dismiss alert">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="m3 3 8 8m0-8-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </button>
      </section>
    </div>
  );
};

/* Show only the rows that fit completely in the widget, so large list widgets never scroll:
   resizing a widget taller reveals more rows, shorter hides them. Rows are measured in the DOM, so it
   keeps working if row heights change. */
const useFitRows = (rowSelector: string) => {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const fit = () => {
      const rows = Array.from(el.querySelectorAll<HTMLElement>(rowSelector));
      rows.forEach((r) => { r.style.display = ''; r.style.borderBottomWidth = ''; });
      const top = el.getBoundingClientRect().top;
      const limit = el.clientHeight - parseFloat(getComputedStyle(el).paddingBottom) + 0.5;
      /* A row's own bottom padding and divider are only needed when another row follows it. */
      const contentBottom = (r: HTMLElement) => {
        const cs = getComputedStyle(r);
        return r.getBoundingClientRect().bottom - top - parseFloat(cs.paddingBottom) - parseFloat(cs.borderBottomWidth);
      };
      let n = rows.findIndex((r) => contentBottom(r) > limit);
      if (n < 0) n = rows.length;
      n = Math.max(1, n);
      rows.forEach((r, i) => { if (i >= n) r.style.display = 'none'; });
      rows[n - 1].style.borderBottomWidth = '0';
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [rowSelector]);
  return ref;
};

const FixFirstLarge = () => {
  const ref = useFitRows('.cd-fix');
  return (
      <div className="cd-w__body cd-w__body--list" ref={ref}>
        <div className="cd-w__sub">Ranked by score and email volume</div>
        {FIX_FIRST.map((f, i) => (
          <div key={f.name} className="cd-fix">
            <div className="cd-fix__main">
              <span className="cd-fix__name">
                <span className="cd-mover__name">{f.name}</span>
                <span className="cd-dots-p" role="img" aria-label={`Priority ${i + 1} of ${FIX_FIRST.length}`}>
                  {[0, 1, 2, 3, 4].map((k) => <span key={k} className={k < 5 - i ? 'is-on' : undefined} />)}
                </span>
              </span>
              <span className="cd-fix__sub">
                <span>Score: <b style={{ color: f.color }}>{f.score}</b></span>
                <span>Email delivered: <b>{f.sent}</b></span>
              </span>
            </div>
            <div className="cd-fix__driver"><span>{f.count}</span><b>{`\u2212${f.pts} pts`}</b></div>
          </div>
        ))}
      </div>
  );
};

const MoversLarge = () => {
  const ref = useFitRows('.cd-mover');
  return (
      <div className="cd-w__body cd-w__body--list" ref={ref}>
        <div className="cd-w__sub">Score change vs previous 30 days</div>
        {MOVERS.map((m) => (
          <div key={m.name} className="cd-mover">
            <span className="cd-mover__name">{m.name}</span>
            <span className="cd-mover__delta" style={{ color: m.delta < 0 ? '#b3302f' : '#23613c' }}>
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <path d={m.delta < 0 ? 'M6 10 1.5 3.5h9z' : 'M6 2 10.5 8.5h-9z'} fill="currentColor" />
              </svg>
              {Math.abs(m.delta)}
            </span>
            <strong className="cd-mover__score" style={{ color: m.color }}>{m.score}</strong>
          </div>
        ))}
      </div>
  );
};

const WidgetBody = ({ id, size = 'l' }: { id: WidgetId; size?: Size }) => {
  const d = DEFS[id];
  if (id === 'health') return <HealthWidget size={size} />;
  if (id === 'healthalert') return <HealthAlertWidget />;
  if (d.type === 'm') {
    return (
      <div className="cd-w__body">
        <div className="cd-w__num">{d.val}</div>
        <div className="cd-w__sub">{d.sub}</div>
        <div className="cd-w__range">Day ▾</div>
      </div>
    );
  }
  if (id === 'tickets') {
    return (
      <div className="cd-w__body">
        <div className="cd-w__num">2</div>
        <div className="cd-trows">
          {['10/05/26 5:53 AM', '10/05/26 5:10 AM'].map((t) => (
            <div key={t} className="cd-trow"><span className="cd-pill">Feedback Needed</span>{t}</div>
          ))}
        </div>
      </div>
    );
  }
  if (id === 'overview') {
    return (
      <div className="cd-w__body">
        <div className="cd-legend">
          <span><i style={{ background: '#53bd69' }} />Accepted</span>
          <span><i style={{ background: '#f26d6d' }} />Delivered</span>
          <span><i style={{ background: '#f0a020' }} />Opened</span>
          <span className="cd-legend__more">+1 more</span>
        </div>
        <OverviewChart />
        <div className="cd-w__range">Day ▾</div>
      </div>
    );
  }
  if (id === 'fixfirst' && size === 's') {
    return (
      <div className="cd-w__body cd-w__body--list">
        {FIX_FIRST.map((f, i) => (
          <div key={f.name} className="cd-it">
            <span className="cd-mover__name cd-it__name">{f.name}</span>
            <span className="cd-dots-p" role="img" aria-label={`Priority ${i + 1} of ${FIX_FIRST.length}`}>
              {[0, 1, 2, 3, 4].map((k) => <span key={k} className={k < 5 - i ? 'is-on' : undefined} />)}
            </span>
          </div>
        ))}
      </div>
    );
  }
  if (id === 'movers' && size === 's') {
    const up = MOVERS[0];
    const down = MOVERS[MOVERS.length - 1];
    return (
      <div className="cd-w__body cd-w__body--mv">
        {[up, down].map((m) => (
          <div key={m.name} className="cd-mv">
            <span className="cd-mv__d" style={{ color: m.delta < 0 ? '#b3302f' : '#23613c' }}>
              <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true">
                <path d={m.delta < 0 ? 'M6 10 1.5 3.5h9z' : 'M6 2 10.5 8.5h-9z'} fill="currentColor" />
              </svg>
              {Math.abs(m.delta)}<small>pts</small>
            </span>
            <span className="cd-mover__name cd-it__name">{m.name}</span>
          </div>
        ))}
        <div className="cd-w__sub cd-w__foot">vs previous 30 days</div>
      </div>
    );
  }
  if (id === 'fixfirst') return <FixFirstLarge />;
  if (id === 'movers') return <MoversLarge />;
  if (id === 'account') {
    const rows: [string, string][] = [
      ['Current billing period', '10/01 – 11/01'], ['Mailgun plan', 'Free'], ['Emails sent', '3 / 100'],
      ['Email preview', '216 / 4,000'], ['Log retention', '1 day'],
    ];
    return (
      <div className="cd-w__body">
        <dl className="cd-kv">{rows.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}</dl>
      </div>
    );
  }
  return (
    <div className="cd-w__body">
      {['sandbox.mailgun.org', 'mg.example.com'].map((n) => (
        <div key={n} className="cd-dom"><span>{n}</span><span className="cd-ok">Verified</span></div>
      ))}
    </div>
  );
};

const FormatTile = ({ f }: { f: Format }) => {
  const cls = f === 'Number' ? 'cd-ft cd-ft--num' : f === 'Bar' ? 'cd-ft cd-ft--bar' : f === 'Line' ? 'cd-ft cd-ft--line' : 'cd-ft cd-ft--list';
  return (
    <span className={cls} title={f}>
      {f === 'Number' && '123'}
      {f === 'Bar' && (<svg viewBox="0 0 18 18" fill="currentColor" aria-hidden="true"><rect x="3" y="4" width="2" height="11" /><rect x="7" y="8" width="2" height="7" /><rect x="11" y="6" width="2" height="9" /><rect x="15" y="10" width="1.5" height="5" /></svg>)}
      {f === 'Line' && (<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 12l4-4 3 3 7-6" /><path d="M2 15l4-3 3 2 7-5" opacity=".6" /></svg>)}
      {f === 'List' && (<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="4" cy="5" r="1.2" /><circle cx="4" cy="9" r="1.2" /><circle cx="4" cy="13" r="1.2" /><path d="M8 5h7M8 9h7M8 13h7" /></svg>)}
      {f === 'Summary' && (<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="3" y="3" width="12" height="12" rx="2" /><path d="M6 7h6M6 11h4" /></svg>)}
    </span>
  );
};

const Modal = ({ title, size, onClose, children, footer }: { title?: string; size: 'sm' | 'lg'; onClose: () => void; children: ReactNode; footer: ReactNode }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="cd-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`cd-modal cd-modal--${size}`} role="dialog" aria-modal="true" aria-label={title}>
        {title && (
          <div className="cd-modal__head">
            <h2>{title}</h2>
            <button type="button" className="cd-modal__close" onClick={onClose} aria-label="Close">×</button>
          </div>
        )}
        <div className="cd-modal__body">{children}</div>
        <div className="cd-modal__foot">{footer}</div>
      </div>
    </div>
  );
};

export const CustomizableDashboardPage = ({ healthBanner = false }: { healthBanner?: boolean }) => {
  const [screen, setScreen] = useState<'dash' | 'plans'>('dash');
  const [editing, setEditing] = useState(false);
  const [layout, setLayout] = useState<Item[]>(DEFAULT_LAYOUT);
  const [baseline, setBaseline] = useState<Item[]>(DEFAULT_LAYOUT);
  const nextKey = useRef(0);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [modal, setModal] = useState<'add' | 'leave' | null>(null);
  const [pickSize, setPickSize] = useState<Partial<Record<WidgetId, Size>>>({});
  const [tab, setTab] = useState('Send');
  const [flash, setFlash] = useState<string[]>([]);
  const [homeBanner, setHomeBanner] = useState(true);
  const [editBanner, setEditBanner] = useState(true);
  const [alertBanner, setAlertBanner] = useState(true);
  const [toast, setToast] = useState('');
  const boardRef = useRef<HTMLDivElement>(null);
  const [boardW, setBoardW] = useState(1000);
  const [drag, setDrag] = useState<{ key: string; left: number; top: number; width: number; height: number } | null>(null);
  const [preview, setPreview] = useState<Item[] | null>(null);
  const cancelDrag = useRef<(() => void) | null>(null);

  useEffect(() => {
    const el = boardRef.current;
    if (!el) return undefined;
    const measure = () => setBoardW(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [screen]);

  useEffect(() => () => cancelDrag.current?.(), []);

  const stack = boardW < STACK_BELOW;
  const colW = (boardW - GAP * (COLS - 1)) / COLS;
  const stepX = colW + GAP;
  const stepY = ROW_H + GAP;
  const shown = preview ?? layout;
  const rectPx = (it: Item) => ({ left: it.x * stepX, top: it.y * stepY, width: it.w * stepX - GAP, height: it.h * stepY - GAP });

  const countOf = (id: WidgetId) => layout.filter((i) => i.id === id).length;
  const canAdd = (id: WidgetId) => MULTI.includes(id) || countOf(id) === 0;
  const available = ALL_IDS.filter(canAdd).length;

  const customize = () => { setEditing(true); setEditBanner(true); setSaved(false); };
  const typeOf = (item: Item) => (SIZED.includes(item.id) ? (item.size === 's' ? 'm' : 'b') : DEFS[item.id].type);
  const openLibrary = () => { setTab('Send'); setPickSize({}); setModal('add'); };
  const remove = (key: string) => { setLayout(compact(layout.filter((i) => i.key !== key))); setDirty(true); };
  const cancel = () => {
    if (dirty) { setModal('leave'); return; }
    setEditing(false);
    setLayout(baseline);
  };
  const discard = () => {
    setModal(null); setEditing(false); setDirty(false); setSaved(false);
    setLayout(baseline);
    setToast('Changes discarded.');
  };
  const addWidget = (id: WidgetId) => {
    const size: Size = SIZED.includes(id) ? (pickSize[id] ?? 's') : 'l';
    const key = `${id}-new-${nextKey.current++}`;
    setLayout(compact(place(layout, id, size, key)));
    setFlash([key]);
    window.setTimeout(() => setFlash([]), 1400);
    setDirty(true);
    setToast(UPGRADE_FLOW ? `${DEFS[id].title} added to your preview. Upgrade to save it.` : `${DEFS[id].title} added to your dashboard.`);
  };
  const upgrade = () => { setModal(null); setScreen('plans'); };
  const save = () => {
    setBaseline(layout); setModal(null); setEditing(false); setDirty(false); setSaved(true);
    setToast('Dashboard saved.');
  };
  const primaryAction = UPGRADE_FLOW ? upgrade : save;
  const primaryLabel = UPGRADE_FLOW ? 'Upgrade to save' : 'Save changes';
  const choosePlan = () => {
    setScreen('dash'); setEditing(false); setModal(null); setDirty(false); setSaved(true);
    setToast('Dashboard saved.');
  };

  /* A SIZED widget switches format as it is resized: 2 columns wide is the compact tile (always 3 rows tall),
     3 or more columns is the large format (at least 5 rows tall). */
  const resizeFormat = (list: Item[], key: string, w: number, h: number) => {
    const it = list.find((i) => i.key === key);
    const sized = !!it && SIZED.includes(it.id);
    const large = w >= 3;
    const next = resizeItem(list, key, sized ? (large ? w : 2) : w, sized ? (large ? Math.max(h, LARGE_MIN_H) : COMPACT_H) : h);
    return next.map((i) => (SIZED.includes(i.id) ? { ...i, size: (i.w >= 3 ? 'l' : 's') as Size } : i));
  };

  /* One pointer gesture for both moving (grip) and resizing (corner). The widget follows the pointer
     smoothly; the layout snaps to whole cells and is only recomputed when the target cell changes. */
  const beginGesture = (e: ReactPointerEvent, item: Item, mode: 'move' | 'size') => {
    if (!editing || stack || e.button !== 0 || !boardRef.current) return;
    e.preventDefault();
    const start = layout;
    const px = rectPx(item);
    const b0 = boardRef.current.getBoundingClientRect();
    /* Remember where inside the widget (or its corner) the pointer grabbed. */
    const ox = e.clientX - b0.left - (mode === 'move' ? px.left : px.left + px.width);
    const oy = e.clientY - b0.top - (mode === 'move' ? px.top : px.top + px.height);
    let pointer = { x: e.clientX, y: e.clientY };
    let lastCell = '';
    let latest: Item[] = start;
    let raf = 0;

    const update = () => {
      const b = boardRef.current?.getBoundingClientRect();
      if (!b) return;
      const mx = pointer.x - b.left - ox;
      const my = pointer.y - b.top - oy;
      let box: { left: number; top: number; width: number; height: number };
      let cell: string;
      let compute: () => Item[];
      if (mode === 'move') {
        const left = Math.min(Math.max(0, mx), boardW - px.width);
        const top = Math.max(0, my);
        const cx = Math.round(left / stepX);
        const cy = Math.round(top / stepY);
        box = { left, top, width: px.width, height: px.height };
        cell = `${cx},${cy}`;
        compute = () => moveItem(start, item.key, cx, cy);
      } else {
        const width = Math.min(Math.max(MIN_W * stepX - GAP, mx - px.left), boardW - px.left);
        const height = Math.min(Math.max(MIN_H * stepY - GAP, my - px.top), MAX_H * stepY - GAP);
        const cw = Math.round((width + GAP) / stepX);
        const ch = Math.round((height + GAP) / stepY);
        box = { left: px.left, top: px.top, width, height };
        cell = `${cw},${ch}`;
        compute = () => resizeFormat(start, item.key, cw, ch);
      }
      setDrag({ key: item.key, ...box });
      if (cell !== lastCell) { lastCell = cell; latest = compute(); setPreview(latest); }
    };
    /* Scroll the page while the pointer is near the top or bottom edge. */
    const tick = () => {
      const edge = 90;
      if (pointer.y < edge) window.scrollBy(0, -Math.ceil((edge - pointer.y) / 6));
      else if (pointer.y > window.innerHeight - edge) window.scrollBy(0, Math.ceil((pointer.y - (window.innerHeight - edge)) / 6));
      update();
      raf = window.requestAnimationFrame(tick);
    };
    const onMove = (ev: PointerEvent) => { pointer = { x: ev.clientX, y: ev.clientY }; };
    const finish = (commit: boolean) => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKey);
      cancelDrag.current = null;
      if (commit) {
        const next = compact(latest);
        if (next.some((n, i) => n.x !== start[i].x || n.y !== start[i].y || n.w !== start[i].w || n.h !== start[i].h)) { setLayout(next); setDirty(true); }
      }
      setDrag(null);
      setPreview(null);
    };
    const onUp = () => finish(true);
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape') finish(false); };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('keydown', onKey);
    cancelDrag.current = () => finish(false);
    raf = window.requestAnimationFrame(tick);
  };

  /* Keyboard alternative: focus a grip, arrow keys move one step, Shift + arrow keys resize one step. */
  const keyMove = (e: ReactKeyboardEvent, item: Item) => {
    const d: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const step = d[e.key];
    if (!step || stack) return;
    e.preventDefault();
    setLayout(compact(e.shiftKey
      ? resizeFormat(layout, item.key, item.w + step[0], item.h + step[1])
      : moveItem(layout, item.key, item.x + step[0], item.y + step[1])));
    setDirty(true);
  };

  const renderWidget = (item: Item) => {
    const { key, id, size } = item;
    const dragging = drag?.key === key;
    const px = rectPx(item);
    const style = stack
      ? undefined
      : dragging && drag
        ? { left: drag.left, top: drag.top, width: drag.width, height: drag.height }
        : px;
    return (
      <div key={key} className={`cd-item${dragging ? ' is-dragging' : ''}`} style={style}>
        <section className={`cd-w${typeOf(item) === 'b' ? ' cd-w--big' : ''}${flash.includes(key) ? ' is-new' : ''}`} aria-label={DEFS[id].title}>
          <div className="cd-w__head">
            {editing && !stack && (
              <button
                type="button"
                className="cd-grip"
                aria-label={`Move ${DEFS[id].title}. Drag, or use the arrow keys. Hold Shift to resize.`}
                onPointerDown={(e) => beginGesture(e, item, 'move')}
                onKeyDown={(e) => keyMove(e, item)}
              >
                ⋮⋮
              </button>
            )}
            <span className="cd-w__title">{DEFS[id].title}</span>
            {editing
              ? <button type="button" className="cd-rm" onClick={() => remove(key)} aria-label={`Remove ${DEFS[id].title}`}>×</button>
              : <span className="cd-dots" aria-hidden="true">•••</span>}
          </div>
          <WidgetBody id={id} size={size} />
          {editing && !stack && (
            <button type="button" className="cd-corner" tabIndex={-1} aria-label={`Resize ${DEFS[id].title}`} onPointerDown={(e) => beginGesture(e, item, 'size')} />
          )}
        </section>
      </div>
    );
  };

  const ordered = [...shown].sort((a, b) => a.y - b.y || a.x - b.x);
  const dragged = drag ? shown.find((i) => i.key === drag.key) : undefined;
  const boardH = stack ? undefined : Math.max(0, bottomOf(shown)) * stepY - GAP + (drag ? 2 * stepY : 0);

  const plan = (name: string, price: string, list: string[], rec?: boolean) => (
    <div className={`cd-plan${rec ? ' is-rec' : ''}`}>
      <div className="cd-plan__head"><span>{name}</span>{rec && <span className="cd-tag">Recommended</span>}</div>
      <div className="cd-plan__price">{price}<small> /month</small></div>
      <ul className="cd-incl">{list.map((x) => <li key={x}>{x}</li>)}</ul>
      <Button hierarchy={rec ? 'primary' : 'secondary'} onClick={choosePlan}>{`Choose ${name}`}</Button>
    </div>
  );

  const group = LIBRARY.find((g) => g.cat === tab) ?? LIBRARY[0];

  return (
    <Page
      navigationProps={{ defaultActive: 'dashboard' }}
      headerProps={{ accountName: 'Bob', accountCompany: 'Acme, Inc.', hasSubAccountTag: false }}
      pageHeaderProps={{
        title: screen === 'plans' ? 'Choose a plan' : 'Dashboard',
        className: 'cd-header',
        actions: screen === 'plans' ? undefined : (
          <>
            {editing && UPGRADE_FLOW && <span className="cd-tag">Preview</span>}
            {editing ? (
              <>
                <Button hierarchy="secondary-neutral" onClick={cancel}>Cancel</Button>
                <Button hierarchy="secondary" onClick={openLibrary}>{`Widget library (${available})`}</Button>
                <Button hierarchy="primary" onClick={primaryAction}>{primaryLabel}</Button>
              </>
            ) : (
              <Button hierarchy="primary" onClick={customize}>Customize</Button>
            )}
          </>
        ),
      }}
    >
      <div className="cd">
        {screen === 'plans' ? (
          <>
            <div className="cd-bar">
              <Button hierarchy="tertiary" onClick={() => setScreen('dash')}>Back to dashboard</Button>
            </div>
            <Banner type="info">{`Your dashboard layout (${layout.length} widgets) will be saved when you upgrade.`}</Banner>
            <div className="cd-plans">
              {plan('Foundation', '$35', ['50,000 emails', 'Custom dashboard', '5-day log retention'])}
              {plan('Scale', '$90', ['100,000 emails', 'Custom dashboard', '30-day log retention', 'Dedicated IPs'], true)}
            </div>
            <p className="cd-fine">Placeholder plans and prices for the prototype.</p>
          </>
        ) : (
          <>
            {healthBanner && alertBanner && !editing && <HealthAlertBanner onClose={() => setAlertBanner(false)} />}
            {SHOW_BANNERS && editing && editBanner && (
              <Banner type="info" onClose={() => setEditBanner(false)}>
                {UPGRADE_FLOW
                  ? <><strong>Preview mode.</strong> Add widgets from the library, rearrange, and resize to see how your dashboard could look. Saving your layout requires a paid plan.</>
                  : <><strong>Customizing your dashboard.</strong> Add widgets from the library, rearrange, and resize them, then save your changes.</>}
              </Banner>
            )}
            {SHOW_BANNERS && !editing && !saved && homeBanner && (
              <Banner type="info" onClose={() => setHomeBanner(false)}>
                <strong>Customize your dashboard.</strong> {`Select from ${ALL_IDS.length} different widgets covering delivery, engagement, domains and more, then rearrange and resize them.${UPGRADE_FLOW ? ' Try it in preview mode.' : ''}`}
              </Banner>
            )}

            <div
              ref={boardRef}
              className={`cd-board${editing ? ' cd-edit' : ''}${stack ? ' cd-board--stack' : ''}`}
              style={boardH == null ? undefined : { height: boardH }}
            >
              {dragged && !stack && <div className="cd-ph" style={rectPx(dragged)} aria-hidden="true" />}
              {ordered.map(renderWidget)}
              {!layout.length && <div className="cd-empty">No widgets. Add some from the widget library.</div>}
            </div>
          </>
        )}
      </div>

      {modal === 'add' && (
        <Modal
          title="Widget library"
          size="lg"
          onClose={() => setModal(null)}
          footer={
            <>
              <span className="cd-modal__left">{`${layout.length} widgets on your dashboard`}</span>
              <Button hierarchy="primary" onClick={() => setModal(null)}>Done</Button>
            </>
          }
        >
          <div className="cd-tabs" role="tablist">
            {LIBRARY.map((g) => (
              <button key={g.cat} type="button" role="tab" aria-selected={tab === g.cat} onClick={() => setTab(g.cat)}>{`${g.cat} (${g.ids.length})`}</button>
            ))}
            <button type="button" role="tab" disabled>Inspect (coming soon)</button>
          </div>
          <p className="cd-msub"><b>{available}</b> {`of ${ALL_IDS.length} widgets available to add`}</p>
          <div className="cd-picks">
            {group.ids.map((id) => {
              const n = countOf(id);
              const sz = pickSize[id] ?? 's';
              const addable = canAdd(id);
              return (
                <div key={id} className={`cd-pickwrap${n ? ' is-have' : ''}`}>
                  <div className="cd-pick">
                    <span className="cd-pick__t">{DEFS[id].title}</span>
                    <p>{DEFS[id].desc}</p>
                    {!SIZED.includes(id) && <span className="cd-ftiles">{formatsOf(id).map((f) => <FormatTile key={f} f={f} />)}</span>}
                    {isTimed(id) && <span className="cd-pick__rng">Day ▾</span>}
                  </div>
                  <div className="cd-pickfoot">
                    {SIZED.includes(id) && (
                      <div className="cd-size" role="group" aria-label={`${DEFS[id].title} size`}>
                        {(['s', 'l'] as Size[]).map((z) => (
                          <button key={z} type="button" className="cd-size__opt" aria-pressed={sz === z} onClick={() => setPickSize({ ...pickSize, [id]: z })}>
                            {z === 's' ? 'Small' : 'Large'}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="cd-pickfoot__row">
                      <span className="cd-pick__have">{n ? (MULTI.includes(id) ? `${n} on dashboard` : 'On dashboard') : ''}</span>
                      <Button hierarchy="secondary" size="small" disabled={!addable} onClick={() => addWidget(id)}>{addable ? 'Add' : 'Added'}</Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Modal>
      )}

      {modal === 'leave' && (
        <Modal
          size="sm"
          onClose={() => setModal(null)}
          footer={
            <>
              <Button hierarchy="tertiary" onClick={discard}>Discard changes</Button>
              <Button hierarchy="secondary" onClick={() => setModal(null)}>Keep editing</Button>
              <Button hierarchy="primary" onClick={primaryAction}>{primaryLabel}</Button>
            </>
          }
        >
          <h2 className="cd-leave__t">Leave without saving?</h2>
          <p className="cd-leave__p">{UPGRADE_FLOW
            ? 'Your preview layout can’t be saved on the Free plan, so your changes will be discarded. You can upgrade to keep it.'
            : 'Your changes will be discarded if you leave without saving.'}</p>
        </Modal>
      )}

      {toast && <Toast onClose={() => setToast('')}>{toast}</Toast>}
    </Page>
  );
};

export default CustomizableDashboardPage;
