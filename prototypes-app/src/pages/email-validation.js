/* Mailgun prototype: "Validate your email list" guide step. Simulated in the browser; nothing is uploaded.
   Mounted by EmailValidationPage.tsx via window.EmailValidation.mount(host). */
(function () {
'use strict';
/* Mailgun onboarding prototype: "Validate your email list" step.
   Everything is simulated in the browser. No data leaves the page. */

const CFG = {
  limit: 5000,         // validations included in the plan per billing period (Starter) [CONFIRM]
  startUsed: 500,
  // Overage rates beyond the included validations: price per 100 validations, by tier [CONFIRM]
  tiers: [{ size: 45000, per100: 0.80 }, { size: 50000, per100: 0.50 }, { size: 150000, per100: 0.35 }, { size: 250000, per100: 0.25 }],
  minRows: 100,
  maxMB: 25,           // [CONFIRM]
  billingEnd: '01/01/27',
  expiresDays: 13,
};

/* ---------- pure logic (also exported for tests) ---------- */
const fmt = (n) => Number(n).toLocaleString('en-US');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}

const ROLE_RE = /^(info|admin|support|sales|hello|contact|office|billing|postmaster|noreply|no-reply)\d*$/i;
const DISPOSABLE_RE = /@(mailinator|guerrillamail|10minutemail|trashmail|tempmail|yopmail)\./i;
const TYPO_RE = /@(gmial|gamil|gmal|exmaple|yahooo|hotmial|outlok)\./i;

/* Deterministic fake validation so the same address always gets the same result. */
function evaluate(raw) {
  const email = String(raw).trim();
  const key = email.toLowerCase();
  const valid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
  const local = valid ? email.split('@')[0] : '';
  const out = { email, result: 'deliverable', risk: 'low', reason: [], role: false, disposable: false, engagement: 'no_data', engaging: false, bot: false };
  if (!valid) { out.result = 'undeliverable'; out.risk = 'high'; out.reason = ['invalid_syntax']; return out; }
  if (DISPOSABLE_RE.test(email)) { out.result = 'do_not_send'; out.risk = 'high'; out.reason = ['disposable']; out.disposable = true; return out; }
  if (TYPO_RE.test(email)) { out.result = 'undeliverable'; out.risk = 'high'; out.reason = ['no_mx']; return out; }
  const r = hash(key);
  if (r < 0.886) { out.result = 'deliverable'; out.risk = hash(key + '#k') < 0.97 ? 'low' : 'medium'; }
  else if (r < 0.887) { out.result = 'do_not_send'; out.risk = 'high'; out.reason = ['known_complainer']; }
  else if (r < 0.946) { out.result = 'undeliverable'; out.risk = 'high'; out.reason = ['mailbox_not_found']; }
  else if (r < 0.949) { out.result = 'catch_all'; out.risk = 'medium'; out.reason = ['catch_all']; }
  else { out.result = 'unknown'; out.risk = 'unknown'; out.reason = ['unknown_provider']; }
  if (ROLE_RE.test(local) && out.result === 'deliverable') { out.role = true; out.risk = 'medium'; out.reason = ['role_address']; }
  if (out.result === 'deliverable') {
    const e = hash(key + '#e');
    out.engagement = e < 0.32 ? 'highly_engaged' : e < 0.65 ? 'engaged' : e < 0.653 ? 'bot' : e < 0.657 ? 'complainer' : e < 0.88 ? 'disengaged' : 'no_data';
    out.engaging = out.engagement === 'highly_engaged' || out.engagement === 'engaged';
    out.bot = out.engagement === 'bot';
  }
  return out;
}

/* Largest-remainder rounding so percentages always add to 100. */
function pcts(counts) {
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  const raw = counts.map((c) => (c / total) * 100);
  const base = raw.map(Math.floor);
  let left = 100 - base.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; k < order.length && left > 0; k++, left--) base[order[k][1]]++;
  return base;
}

const GROUPS = {
  summary: { title: 'Summary', info: 'Overall deliverability of each address.', field: 'result', big: 'deliverable', bigLabel: 'Deliverable',
    cats: [['deliverable', 'Deliverable', '#357A58'], ['do_not_send', 'Do not send', '#E8A317'], ['undeliverable', 'Undeliverable', '#E5484D'], ['catch_all', 'Catch-all', '#A64B8F'], ['unknown', 'Unknown', '#9CD3BC']] },
  risk: { title: 'Sending risk', info: 'How likely an address is to hurt your sender reputation.', field: 'risk', big: 'low', bigLabel: 'Low risk',
    cats: [['low', 'Low', '#357A58'], ['medium', 'Medium', '#E8A317'], ['high', 'High', '#E5484D'], ['unknown', 'Unknown', '#9CD3BC']] },
  engagement: { title: 'Engaging behavior', info: 'How recipients have interacted with email.', field: 'engagement', big: 'highly_engaged', bigLabel: 'Highly engaged',
    cats: [['highly_engaged', 'Highly engaged', '#357A58'], ['engaged', 'Engaged', '#A64B8F'], ['bot', 'Bot', '#1A6FD4'], ['complainer', 'Complainer', '#E8A317'], ['disengaged', 'Disengaged', '#E5484D'], ['no_data', 'No data', '#9CD3BC']] },
};

function aggregate(rows) {
  const out = {};
  for (const [id, g] of Object.entries(GROUPS)) {
    const counts = g.cats.map(([k]) => rows.filter((r) => r[g.field] === k).length);
    out[id] = { counts, pct: pcts(counts) };
  }
  out.total = rows.length;
  out.curated = rows.filter((r) => r.risk === 'low' || r.risk === 'medium').length;
  out.highUnknown = rows.filter((r) => r.risk === 'high' || r.risk === 'unknown').length;
  return out;
}

/* Overage: validations past the included amount are billed per 100 in tiers. */
function overage(usedBefore, n) {
  const o0 = Math.max(0, usedBefore - CFG.limit);
  const o1 = Math.max(0, usedBefore + n - CFG.limit);
  const lines = []; let start = 0; let cost = 0;
  CFG.tiers.forEach((t, i) => {
    const end = i === CFG.tiers.length - 1 ? Infinity : start + t.size;
    const units = Math.max(0, Math.min(o1, end) - Math.max(o0, start));
    if (units > 0) { const c = units / 100 * t.per100; lines.push({ units, per100: t.per100, cost: c }); cost += c; }
    start += t.size;
  });
  return { units: o1 - o0, inPlan: n - (o1 - o0), cost, lines };
}
const money = (c) => '$' + c.toFixed(2);

function splitCSVLine(line) {
  const cells = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (c === ',' && !q) { cells.push(cur); cur = ''; }
    else cur += c;
  }
  cells.push(cur);
  return cells.map((s) => s.trim());
}

/* Returns { ok:true, emails } or { ok:false, error:{title,msg,action} } */
function parseCSV(name, size, text) {
  if (!/\.(csv|gz|gzip)$/i.test(name)) return { ok: false, error: { msg: 'We can only read .csv or .gzip files.', fix: 'Export your list as CSV from your spreadsheet or email tool, then try again.' } };
  if (size > CFG.maxMB * 1024 * 1024) return { ok: false, error: { msg: `This file is over the ${CFG.maxMB} MB limit.`, fix: 'Split it into smaller files and validate each one, or compress it as .gzip.' } };
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (!lines.length) return { ok: false, error: { msg: 'This file is empty.', fix: 'Add your addresses under a column titled “email”, or start from our template.' } };
  const header = splitCSVLine(lines[0]).map((h) => h.toLowerCase());
  const col = header.indexOf('email');
  if (col === -1) return { ok: false, error: { msg: 'We couldn’t find a column titled “email”.', fix: 'Rename the column that holds addresses to “email”, or start from our template.' } };
  const emails = [];
  for (let i = 1; i < lines.length; i++) { const v = splitCSVLine(lines[i])[col]; if (v) emails.push(v); }
  if (emails.length < CFG.minRows) return { ok: false, error: { msg: `This file has ${fmt(emails.length)} addresses. Lists need at least ${CFG.minRows}.`, fix: 'Check these one at a time instead, or add more addresses to the file.', switchSingle: true } };
  return { ok: true, emails };
}

function sampleEmails(n = 4210) {
  const first = ['alex', 'sam', 'jordan', 'taylor', 'morgan', 'casey', 'riley', 'jamie', 'avery', 'quinn'];
  const doms = ['example.com', 'example.org', 'example.net'];
  const roles = ['info', 'admin', 'support', 'sales', 'hello'];
  const out = [];
  for (let i = 0; i < n; i++) {
    let e;
    if (i % 97 === 0) e = `${roles[i % roles.length]}${i}@${doms[i % 3]}`;
    else if (i % 211 === 0) e = `${first[i % 10]}${i}@exmaple.com`;
    else if (i % 331 === 0) e = `${first[i % 10]}${i}@mailinator.com`;
    else e = `${first[i % 10]}.${i}@${doms[(i >> 1) % 3]}`;
    out.push(e);
  }
  return out;
}

function toCSV(rows) {
  return 'email,result,risk,engagement\n' + rows.map((r) => [r.email, r.result, r.risk, r.engagement].map((v) => (/[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v)).join(',')).join('\n') + '\n';
}

if (typeof module !== 'undefined') module.exports = { overage, CFG, evaluate, aggregate, pcts, parseCSV, sampleEmails, toCSV, splitCSVLine, hash };

/* ---------- UI ---------- */

function mount(root) {
  const $ = (s, r = root) => r.querySelector(s);
  const store = { get() { try { return JSON.parse(sessionStorage.getItem('mg-proto') || 'null'); } catch (e) { return null; } }, set(v) { try { sessionStorage.setItem('mg-proto', JSON.stringify(v)); } catch (e) { /* ignore */ } } };


  root.classList.add('gs', 'ev');
  root.innerHTML = `
    <header class="gs-header">
      <div><h1 class="gs-header__title">Get started guide</h1><p class="gs-header__sub">Welcome to Mailgun! Let’s get some of the basics set up.</p></div>
      <div class="gs-progress"><div class="gs-progress__main">
        <div class="gs-progress__row"><span class="gs-progress__label">Guide completion</span><span id="progress-text">7 / 8</span></div>
        <div class="gs-progress__bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="88" aria-label="Guide completion"><div id="progress-fill" class="gs-progress__fill" style="width:88%"></div></div>
      </div></div>
    </header>
    <div class="gs-body">
      <nav class="gs-steps" aria-label="Guide steps" id="steps-list"></nav>
      <div class="gs-panel-col"><section id="card" class="gs-panel" aria-labelledby="card-title"></section></div>
    </div>
    <button id="proto-toggle" class="proto-toggle" aria-expanded="false" aria-controls="proto">Prototype controls</button>
    <aside id="proto" class="proto" hidden aria-label="Prototype controls"></aside>
    <dialog id="confirm" class="modal" aria-labelledby="confirm-title">
      <h2 id="confirm-title">This will incur overage charges</h2>
      <div id="confirm-body"></div>
      <div class="row-end" style="margin-top:20px"><button class="btn btn-primary" id="confirm-go" data-action="confirm-overage">Validate</button><button class="btn btn-link" data-action="close-confirm">Cancel</button></div>
    </dialog>
    <dialog id="modal" class="modal" aria-labelledby="modal-title">
      <h2 id="modal-title">Upgrade plan</h2>
      <p id="modal-text">Placeholder. In the product this would take the user to plan selection. The prototype stops here.</p>
      <div class="row-end"><button class="btn btn-primary" data-action="close-modal">Close</button></div>
    </dialog>`;

  const presets = { plenty: 500, tight: 3500, full: 5000, over: 7200 };
  const presetLabels = { plenty: 'Plenty left', tight: 'File exceeds plan', full: 'Limit reached', over: 'Already in overage' };

  const saved = store.get() || {};
  const params = new URLSearchParams((location.hash.split('?')[1] || location.search.slice(1)));
  const S = {
    used: presets[params.get('usage')] ?? saved.used ?? CFG.startUsed,
    completed: false, // only becomes true once at least one address has been validated this visit
    tab: 'list', stage: 'idle', file: null, error: null, progress: 0, run: null, results: null,
    preset: null, mode: 'pct', menu: false, sub: null, tip: false, strip: false, single: { addr: '', result: null }, focus: null, proto: false,
  };
  const persist = () => store.set({ used: S.used });
  const remaining = () => Math.max(0, CFG.limit - S.used);
  const isFull = () => remaining() <= 0;
  /* "File exceeds plan" preset: whatever file is loaded, leave room for only about half of it. */
  const fitTight = () => { if (S.preset === 'tight' && S.file && S.file.emails.length && remaining() >= S.file.emails.length) { S.used = CFG.limit - Math.max(1, Math.floor(S.file.emails.length / 2)); persist(); } };
  const presetKey = () => S.preset || Object.keys(presets).find((k) => presets[k] === S.used);
  const rateText = (o) => (o.lines.length === 1 ? `$${o.lines[0].per100.toFixed(2)} per 100` : 'tiered rates');

  /* ----- icons ----- */
  const ICON = {
    check: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" style="flex:none"><circle cx="10" cy="10" r="10" fill="#1F7A55"/><path d="M5.6 10.3l3 3 5.8-6.2" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    shield: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0B63C5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/></svg>',
    up: '<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0B63C5" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3"/></svg>',
    doc: '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1B2733" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5"/><path d="M9 14.5l2 2 4-4"/></svg>',
    err: '<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#8C2342" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/></svg>',
    plus: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    copy: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 012-2h10"/></svg>',
  };

  /* ----- view pieces ----- */
  const btn = (label, action, kind = 'primary', extra = '') => `<button class="btn btn-${kind}" data-action="${action}" ${extra}>${label}</button>`;

  function usageBlock({ msg, fileN = 0, warn = false }) {
    const used = Math.min(100, (S.used / CFG.limit) * 100);
    const rem = remaining();
    const fileW = Math.min(fileN, rem) / CFG.limit * 100;
    const after = rem - fileN;
    const color = fileN > rem ? '#F0B429' : (after < CFG.limit * 0.15 && fileN > 1 ? '#F0B429' : '#BFD9FA');
    const top = msg
      ? `<div class="usage-msg" role="${warn ? 'alert' : 'status'}">${msg}</div>`
      : `<div class="usage-top"><strong>${fmt(rem)} validations left</strong>${billing()}</div>`;
    const alt = `${fmt(S.used)} of ${fmt(CFG.limit)} validations used${fileN ? `, this will use ${fmt(fileN)}` : ''}`;
    return `<div class="usage${warn ? ' warn' : ''}">${top}
      <div class="bar" role="img" aria-label="${alt}"><div class="used" style="width:${used}%"></div>${fileW ? `<div class="file" style="width:${Math.max(fileW, 0.6)}%;background:${color}"></div>` : ''}</div>
      ${msg ? billing() : ''}
      ${S.tip ? `<div class="tip" role="tooltip">Allotment is for this billing period ending on ${CFG.billingEnd} for both US/EU regions.</div>` : ''}</div>`;
  }
  const billing = () => `<span class="bill">Billing period ends ${CFG.billingEnd}<button class="info" data-action="tip" aria-label="About your validation allotment" aria-expanded="${S.tip}"><i>i</i></button></span>`;

  const tabs = () => `<div class="ev-tabs" role="tablist" aria-label="Validation method">
    <button class="tab" role="tab" id="tab-list" aria-selected="${S.tab === 'list'}" data-action="tab-list" ${S.stage === 'processing' ? 'disabled' : ''}>Upload a list</button>
    <button class="tab" role="tab" id="tab-single" aria-selected="${S.tab === 'single'}" data-action="tab-single" ${S.stage === 'processing' ? 'disabled' : ''}>Single address</button></div>`;


  const limitNotice = () => `<div class="banner amber" role="alert"><div class="grow"><strong>You’ve used all ${fmt(CFG.limit)} validations in your plan</strong><div class="drop-sub">You can keep validating. Additional validations are billed as overages, starting at $${CFG.tiers[0].per100.toFixed(2)} per 100. Billing period ends ${CFG.billingEnd}.</div></div>${btn('Upgrade plan', 'upgrade', 'outline')}</div>`;

  function errorBanner(title, html) {
    if (window.EmailValidationBanner) return window.EmailValidationBanner('error', title, html);
    return `<div class="verdict bad" role="alert"><div><span class="rt">${esc(title)}</span><div class="res-meta">${html}</div></div></div>`;
  }
  function dropzone(err) {
    const idle = dropzoneIdle();
    if (!err) return idle;
    const fix = esc(err.fix)
      .replace('start from our template', '<a href="#" data-action="template">start from our template</a>')
      .replace('Check these one at a time', '<a href="#" data-action="switch-single">Check these one at a time</a>');
    return `<div class="ev-stack">${errorBanner(err.msg, fix)}${idle}</div>`;
  }
  function dropzoneIdle() {
    return `<div class="drop" data-drop>${ICON.up}<div class="drop-text"><div class="drop-title">Drag and drop a .csv or .gzip file here</div><div class="drop-sub">Needs an “email” column and at least ${CFG.minRows} addresses · <a href="#" data-action="template">Template</a></div></div>${btn('Choose a file', 'pick')}</div>`;
  }

  function fileRow() {
    return `<div class="filerow">${ICON.doc}<div class="grow"><div class="nm">${esc(S.file.name)}</div><div class="dt">${esc(S.file.sizeLabel)} · ${fmt(S.file.emails.length)} addresses</div></div><button class="btn btn-quiet" data-action="remove">Remove</button></div>`;
  }

  function listIdle() {
    return (isFull() ? limitNotice() : '') + dropzone(null);
  }
  function listError() {
    return (isFull() ? limitNotice() : '') + dropzone(S.error);
  }
  function listSelected() {
    const n = S.file.emails.length; const rem = remaining();
    const o = overage(S.used, n);
    if (o.units === 0) {
      const msg = `Validating this file will use ${fmt(n)} of the ${fmt(rem)} remaining validations included in your plan.`;
      return `${usageBlock({ msg, fileN: n })}${fileRow()}<div class="row-end">${btn(`Validate ${fmt(n)} addresses`, 'validate')}</div>`;
    }
    const covered = o.inPlan > 0
      ? `${fmt(o.inPlan)} of its ${fmt(n)} addresses are included in your plan. The other ${fmt(o.units)} will be billed as overages at ${rateText(o)}, an estimated <strong>${money(o.cost)}</strong>.`
      : `All ${fmt(n)} addresses will be billed as overages at ${rateText(o)}, an estimated <strong>${money(o.cost)}</strong>.`;
    const msg = `<strong>Validating this file will incur overages.</strong> ${covered}`;
    const only = o.inPlan > 0 ? btn(`Validate first ${fmt(o.inPlan)} addresses`, 'validate-first', 'outline') : '';
    return `${usageBlock({ msg, fileN: n, warn: true })}${fileRow()}<div class="row-start">${btn(`Validate ${fmt(n)} addresses`, 'validate')}${only}${btn('Upgrade plan', 'upgrade', 'link')}</div>`;
  }
  function listProcessing() {
    const n = S.run.rows.length; const p = Math.round(S.progress * 100);
    return `<div class="run" role="status"><div class="run-top">${ICON.doc}<div class="grow"><strong>Validating ${esc(S.file.name)}…</strong></div><span id="run-pct">${p}%</span></div>
      <div class="bar" aria-hidden="true"><div class="used" id="run-bar" style="width:${p}%"></div></div>
      <div class="drop-sub" id="run-text">${fmt(Math.round(n * S.progress))} of ${fmt(n)} addresses checked. You can leave this page. We’ll email you when it’s done.</div></div>`;
  }

  function donutCard(id) {
    const g = GROUPS[id]; const a = S.results.agg[id]; const total = a.counts.reduce((x, y) => x + y, 0) || 1;
    let acc = 0; const stops = [];
    g.cats.forEach(([, , color], i) => { const c = a.counts[i]; const s = acc / total * 100; const e = (acc + c) / total * 100; if (c > 0) { stops.push(`${color} ${s}% ${Math.max(s, e - 0.3)}%`, `#fff ${Math.max(s, e - 0.3)}% ${e}%`); } acc += c; });
    const bigIdx = g.cats.findIndex(([k]) => k === g.big);
    const bigVal = S.mode === 'pct' ? a.pct[bigIdx] + '%' : fmt(a.counts[bigIdx]);
    const rows = g.cats.map(([, label, color], i) => `<li><span class="dot" style="background:${color}"></span><span class="grow">${label}</span><span class="v">${S.mode === 'pct' ? a.pct[i] + '%' : fmt(a.counts[i])}</span></li>`).join('');
    const alt = `${g.title}: ` + g.cats.map(([, l], i) => `${l} ${a.pct[i]}%`).join(', ');
    return `<section class="dcard" aria-label="${g.title}"><h3>${g.title} <span title="${esc(g.info)}" aria-label="${esc(g.info)}" role="img" style="font-weight:400;color:#4A5866;cursor:help">ⓘ</span></h3>
      <div class="donut" role="img" aria-label="${alt}" style="background:conic-gradient(${stops.join(',')})"><div class="hole"><div class="big">${bigVal}</div><div class="lab">${g.bigLabel}</div></div></div>
      <ul class="legend">${rows}</ul></section>`;
  }

  function listResults() {
    const R = S.results; const a = R.agg; const n = a.total; const rem = remaining();
    const sum = a.summary; const sumBar = GROUPS.summary.cats.map(([, , c], i) => sum.counts[i] ? `<div style="width:${sum.counts[i] / n * 100}%;min-width:2px;background:${c}"></div>` : '').join('');
    const depth = sum.pct[0];
    return `<div class="res">
      <div class="res-head"><div><div class="res-name">${esc(R.name)}</div><div class="res-meta">${fmt(n)} addresses · Results expire in ${CFG.expiresDays} days${R.partial ? ' · First ' + fmt(n) + ' addresses only' : ''}</div></div>
        <div class="res-actions">
          <div class="ev-sw"><button type="button" class="ev-switch" id="sw-focus" role="switch" aria-checked="${S.mode === 'pct'}" aria-labelledby="sw-label" data-action="mode-toggle"></button><label class="ev-sw__label" id="sw-label" for="sw-focus">Percent</label></div>
          ${btn(ICON.plus + 'Validate another list', 'another', 'outline')}
          <button class="btn btn-primary" data-action="menu" id="dl-btn" aria-haspopup="menu" aria-expanded="${S.menu}">Download ▾</button>
          ${S.menu ? `<div class="ev-menu" role="menu">${[['curated', 'Download curated list', fmt(a.curated) + ' low and medium-risk addresses. Recommended for sending.'], ['full', 'Download full address list', 'All ' + fmt(n) + ' addresses with their results.']].map(([k, t, d]) => `<div class="ev-mi${S.sub === k ? ' open' : ''}"><button role="menuitem" aria-haspopup="menu" aria-expanded="${S.sub === k}" data-action="sub" data-key="${k}"><span><span class="t">${t}</span><span class="d">${d}</span></span><span class="chev" aria-hidden="true">▸</span></button><div class="ev-sub" role="menu"><button role="menuitem" data-action="dl" data-key="${k}" data-fmt="csv">.CSV</button><button role="menuitem" data-action="dl" data-key="${k}" data-fmt="json">.JSON</button></div></div>`).join('')}</div>` : ''}
        </div></div>
      <div class="stack" aria-hidden="true">${sumBar}</div>
      <div class="callout"><strong>${depth}% of your list is deliverable.</strong> ${fmt(a.highUnknown)} addresses are high risk or unknown and should be removed. <a href="#" data-action="dl-curated">Download curated list</a></div>
      <div class="donuts">${donutCard('summary')}${donutCard('risk')}${donutCard('engagement')}</div></div>
      <div class="vlink"><div class="grow"><strong>More lists to check?</strong> Validate them, and track every result, on the Validate page.</div><a class="btn btn-outline" href="#/validations">Go to Validate <span aria-hidden="true">→</span></a></div>`;
  }

  function listBody() {
    switch (S.stage) {
      case 'selected': return listSelected();
      case 'processing': return listProcessing();
      case 'results': return listResults();
      case 'error': return listError();
      default: return listIdle();
    }
  }

  function singleBody() {
    const r = S.single.result;
    if (r) return singleResult(r);
    const o1 = overage(S.used, 1);
    const head = o1.units
      ? `<div class="banner amber" role="alert"><div class="grow"><strong>You’ve used all ${fmt(CFG.limit)} validations in your plan</strong><div class="drop-sub">Validating this address will incur an overage, billed at ${rateText(o1)} (about ${money(o1.cost)}). Billing period ends ${CFG.billingEnd}.</div></div>${btn('Upgrade plan', 'upgrade', 'outline')}</div>`
      : usageBlock({ msg: `Validating this address will use 1 of the ${fmt(remaining())} remaining validations included in your plan.`, fileN: 1 });
    return `${head}
      <form class="field" data-form="single" novalidate><label for="addr">Check a single address</label><div class="field-row"><input class="input" id="addr" type="email" autocomplete="off" placeholder="e.g. “email@example.com”" value="${esc(S.single.addr)}"><button class="btn btn-primary" id="single-go" ${S.single.addr.trim() ? '' : 'disabled'}>Validate</button></div></form>`;
  }

  /* Uses the design system Banner (rendered by EmailValidationPage) when available. */
  function verdict(tone, label, risk, advice) {
    const riskLabel = risk.charAt(0).toUpperCase() + risk.slice(1) + ' risk';
    const type = tone === 'ok' ? 'success' : tone === 'warn' ? 'warning' : 'error';
    if (window.EmailValidationBanner) return window.EmailValidationBanner(type, label + ' · ' + riskLabel, esc(advice));
    return `<div class="verdict ${tone}" role="status"><div><span class="rt">${label}</span><span class="chip">${riskLabel}</span><div class="res-meta">${advice}</div></div></div>`;
  }

  function singleResult(r) {
    const tone = r.result === 'deliverable' ? (r.risk === 'low' ? 'ok' : 'warn') : 'bad';
    const label = { deliverable: 'Deliverable', undeliverable: 'Undeliverable', do_not_send: 'Do not send', catch_all: 'Catch-all', unknown: 'Unknown' }[r.result];
    const advice = tone === 'ok' ? 'Safe to send to.' : r.role ? 'Reaches a shared inbox. Consider whether to send.' : r.result === 'undeliverable' ? 'This will bounce. Remove it from your list.' : r.result === 'do_not_send' ? 'Sending to this address can hurt your reputation. Leave it out.' : 'We can’t be sure this address works. Send with care.';
    const reasonMap = { role_address: 'Role address', invalid_syntax: 'Invalid format', no_mx: 'Domain has no mail server', disposable: 'Disposable address', mailbox_not_found: 'Mailbox not found', known_complainer: 'Known complainer', catch_all: 'Catch-all domain', unknown_provider: 'Unknown provider' };
    const reason = r.reason.length ? r.reason.map((x) => reasonMap[x] || x).join(', ') : 'None';
    const beh = { highly_engaged: 'Highly engaged', engaged: 'Engaged', bot: 'Bot', complainer: 'Complainer', disengaged: 'Disengaged', no_data: 'No data' }[r.engagement];
    const yn = (b) => (b ? 'Yes' : 'No');
    return `<form class="field" data-form="single" novalidate><label for="addr">Check a single address</label><div class="field-row"><input class="input" id="addr" type="email" autocomplete="off" value="${esc(S.single.addr)}"><button class="btn btn-primary" id="single-go">Validate</button></div></form>
      ${verdict(tone, label, r.risk, advice)}
      <div class="rcard"><div class="two"><div class="box"><h3>Address checks</h3><dl><dt>Disposable address</dt><dd>${yn(r.disposable)}</dd><dt>Role address</dt><dd>${yn(r.role)}</dd><dt>Reason</dt><dd>${esc(reason)}</dd></dl></div>
      <div class="box"><h3>Engagement</h3><dl><dt>Engaging</dt><dd>${yn(r.engaging)}</dd><dt>Behavior</dt><dd>${beh}</dd><dt>Bot</dt><dd>${yn(r.bot)}</dd></dl></div></div>
      <hr class="rsep">
      <div class="savenote"><p class="grow"><strong>Please note:</strong> Single email address validation results will not be saved, we recommend saving the result to a local file.</p>${btn(ICON.copy + '<span id="copy-label">Copy JSON</span>', 'copy-json', 'outline btn-sm')}</div></div>
      <div class="vlink"><div class="grow"><strong>More lists to check?</strong> Validate them, and track every result, on the Validate page.</div><a class="btn btn-outline" href="#/validations">Go to Validate <span aria-hidden="true">→</span></a></div>`;
  }

  function cardHTML() {
    const promo = '<p class="promo">Customers who use email validation see <strong>+65% average open rate</strong> and <strong>2× average click-through rate</strong>.</p>';
    return `      <div class="gs-panel__header"><div class="gs-panel__titles"><h2 class="gs-panel__title" id="card-title" tabindex="-1">Validate your email list</h2><p class="gs-panel__desc">Remove invalid and high-risk addresses before you send, so fewer emails bounce.</p></div></div>
      ${promo}${tabs()}
      <div role="tabpanel" aria-labelledby="tab-${S.tab}" style="display:flex;flex-direction:column;gap:20px">${S.tab === 'list' ? listBody() : singleBody()}</div>
      <input class="hidden-input" id="file" type="file" accept=".csv,.gz,.gzip,text/csv,application/gzip" tabindex="-1" aria-hidden="true">`;
  }

  function stepsHTML() {
    const done = `<svg class="gs-svg" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="10" fill="var(--gs-success)"/><path d="m7.5 12.5 3 3 6-6.5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const heart = '<svg class="gs-svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/></svg>';
    const row = (label, isDone, current) => `<li><button type="button" class="gs-step"${current ? ' aria-current="true"' : ''}><span class="gs-step__icon">${isDone ? done : heart}</span><span class="gs-step__label">${label}${isDone ? '<span class="gs-sr"> (completed)</span>' : ''}</span></button></li>`;
    const group = (title, hint, rows) => `<div class="ev-group"><p class="ev-group__title">${title}</p><p class="ev-group__hint">${hint}</p><ul class="gs-steps__list">${rows.join('')}</ul></div>`;
    $('#steps-list').innerHTML =
      group('Send', 'Email API &amp; SMTP services to send, receive, and track emails', ['Activate your account', 'Invite a teammate', 'Send a test email', 'Set up a custom domain', 'Send a production email'].map((l) => row(l, true, false)))
      + group('Optimize', 'Tools and services to improve your email deliverability', [row('Conduct a placement test', true, false), row('Review your email health score', true, false), row('Validate your email list', S.completed, true)]);
    $('#progress-text').textContent = S.completed ? '8 / 8' : '7 / 8';
    $('#progress-fill').style.width = S.completed ? '100%' : '88%';
    $('.gs-progress__bar').setAttribute('aria-valuenow', S.completed ? '100' : '88');
  }

  function protoHTML() {
    const chip = (label, action, data = '', pressed = '') => `<button class="chip-btn" data-action="${action}" ${data}${pressed ? ` aria-pressed="${pressed}"` : ''}>${label}</button>`;
    const plan = Object.keys(presets).map((k) => chip(presetLabels[k], 'preset', `data-k="${k}"`, String(presetKey() === k))).join('');
    const over = Math.max(0, S.used - CFG.limit);
    const usage = `${fmt(S.used)} of ${fmt(CFG.limit)} used${over ? `, ${fmt(over)} in overage (${money(overage(CFG.limit, over).cost)})` : ''}`;
    const errs = [['Wrong file type', 'type'], ['No email column', 'col'], ['Too few rows', 'rows']].map(([l, k]) => chip(l, 'try-error', `data-k="${k}"`)).join('');
    const singles = [['Deliverable', 'alex.1@example.com'], ['Role address', 'info@example.com'], ['Undeliverable', 'a@exmaple.com'], ['Do not send', 'x@mailinator.com']].map(([l, a]) => chip(l, 'try-single', `data-addr="${a}"`)).join('');
    $('#proto').innerHTML = `<h2>Prototype controls</h2>
      <div><p class="ph">Plan usage: ${usage}</p><div class="chips">${plan}</div></div>
      <div><p class="ph">Upload a list</p><div class="chips">${chip('Load sample file (4,210)', 'sample')}${errs}</div></div>
      <div><p class="ph">Single address</p><div class="chips">${singles}</div></div>
      <div class="chips">${btn('Reset prototype', 'reset', 'link', 'style="min-height:36px;padding:0;font-size:13px"')}</div>
      <p>All results are simulated in your browser. Nothing is uploaded.</p>`;
    $('#proto').hidden = !S.proto;
    $('#proto-toggle').setAttribute('aria-expanded', String(S.proto));
  }

  function render() {
    stepsHTML();
    $('#card').innerHTML = cardHTML();
    protoHTML();
    if (S.focus) { const el = root.querySelector('#' + S.focus); if (el) el.focus({ preventScroll: false }); S.focus = null; }
  }

  /* ----- actions ----- */
  function exportList(kind, fmtKey) {
    const R = S.results; const base = R.name.replace(/\.[^.]+$/, '') + (kind === 'curated' ? '-curated' : '-full');
    const rows = kind === 'curated' ? R.rows.filter((r) => r.risk === 'low' || r.risk === 'medium') : R.rows;
    if (fmtKey === 'json') download(base + '.json', JSON.stringify(rows.map((r) => ({ email: r.email, result: r.result, risk: r.risk, engagement: r.engagement })), null, 2) + '\n');
    else download(base + '.csv', toCSV(rows));
  }
  function download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function readFile(file) {
    let text;
    if (/\.(gz|gzip)$/i.test(file.name) && typeof DecompressionStream !== 'undefined') {
      text = await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text();
    } else if (/\.(gz|gzip)$/i.test(file.name)) {
      return { ok: false, error: { msg: 'Your browser can’t open .gzip files here.', fix: 'Upload the file as .csv for this prototype.' } };
    } else text = await file.text();
    return parseCSV(file.name, file.size, text);
  }

  async function handleFile(file) {
    S.file = { name: file.name, sizeLabel: file.size >= 1048576 ? (file.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(file.size / 1024)) + ' KB', emails: [] };
    let res;
    try { res = await readFile(file); } catch (e) { res = { ok: false, error: { msg: 'We couldn’t read this file.', fix: 'Check that it’s a valid CSV and try again.' } }; }
    if (res.ok) { S.file.emails = res.emails; S.stage = 'selected'; S.error = null; S.focus = 'card-title'; fitTight(); }
    else { S.stage = 'error'; S.error = res.error; }
    render();
  }

  function loadSample() {
    S.tab = 'list'; S.file = { name: 'customers-q4.csv', sizeLabel: '1.2 MB', emails: sampleEmails(4210) }; S.stage = 'selected'; S.error = null; S.focus = 'card-title'; fitTight(); render();
  }

  function startValidate(rows, partial) {
    if (!rows.length) return;
    S.stage = 'processing'; S.progress = 0; S.run = { rows, partial: !!partial }; S.focus = 'card-title'; render();
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dur = Math.min(4000, 1200 + rows.length * 0.4); const t0 = performance.now();
    const tick = () => {
      S.progress = Math.min(1, (performance.now() - t0) / dur);
      const p = Math.round(S.progress * 100);
      const bar = $('#run-bar'); if (bar) bar.style.width = p + '%';
      const pc = $('#run-pct'); if (pc) pc.textContent = p + '%';
      const tx = $('#run-text'); if (tx) tx.textContent = `${fmt(Math.round(rows.length * S.progress))} of ${fmt(rows.length)} addresses checked. You can leave this page. We’ll email you when it’s done.`;
      if (S.progress < 1) requestAnimationFrame(tick); else finish();
    };
    if (reduce) finish(); else requestAnimationFrame(tick);
  }

  function finish() {
    const rows = S.run.rows.map(evaluate);
    S.used = S.used + rows.length;
    if (rows.length > 0) { S.completed = true; S.strip = true; } persist();
    S.results = { name: S.file.name, rows, agg: aggregate(rows), usedNow: S.used, partial: S.run.partial };
    S.stage = 'results'; S.menu = false; S.focus = 'card-title'; render();
  }

  function runSingle(a) {
    S.single.addr = a; S.single.result = evaluate(a); S.used = S.used + 1; S.completed = true; S.strip = true; persist(); S.focus = 'card-title'; render();
  }

  function resetFlow() { S.stage = 'idle'; S.file = null; S.error = null; S.results = null; S.run = null; S.menu = false; S.tip = false; S.strip = false; S.focus = 'card-title'; }

  const actions = {
    'tab-list'() { S.tab = 'list'; S.tip = false; S.menu = false; S.focus = 'tab-list'; render(); },
    'tab-single'() { S.tab = 'single'; S.tip = false; S.menu = false; S.focus = 'tab-single'; render(); },
    'switch-single'() { S.tab = 'single'; S.focus = 'addr'; render(); },
    pick() { $('#file').click(); },
    sample: loadSample,
    template() {
      // Served from the prototype's public folder (a 104-address sample list for testing).
      if (window.EmailValidationTemplateUrl) {
        const a = document.createElement('a'); a.href = window.EmailValidationTemplateUrl; a.download = 'mailgun-validation-template.csv'; document.body.appendChild(a); a.click(); a.remove();
      } else download('mailgun-validation-template.csv', 'email\nname@example.com\n');
    },
    remove() { resetFlow(); render(); },
    validate() {
      const o = overage(S.used, S.file.emails.length);
      if (o.units === 0) { startValidate(S.file.emails, false); return; }
      const rows = o.lines.map((l) => `<tr><td>${fmt(l.units)} validations</td><td>$${l.per100.toFixed(2)} per 100</td><td>${money(l.cost)}</td></tr>`).join('');
      $('#confirm-body').innerHTML = `<p>${o.inPlan > 0 ? `${fmt(o.inPlan)} of the ${fmt(S.file.emails.length)} addresses are covered by your plan. ` : ''}The other ${fmt(o.units)} are billed as overages.</p>
        <table class="ov-table"><tbody>${rows}</tbody><tfoot><tr><td colspan="2">Estimated overage charge</td><td>${money(o.cost)}</td></tr></tfoot></table>`;
      $('#confirm-go').textContent = `Validate and incur ${money(o.cost)}`;
      $('#confirm').showModal();
    },
    'confirm-overage'() { $('#confirm').close(); startValidate(S.file.emails, false); },
    'close-confirm'() { $('#confirm').close(); },
    'validate-first'() { startValidate(S.file.emails.slice(0, remaining()), true); },
    another() { resetFlow(); render(); },
    menu() { S.sub = null; S.menu = !S.menu; S.focus = S.menu ? null : 'dl-btn'; render(); },
    'mode-toggle'() { S.mode = S.mode === 'pct' ? 'count' : 'pct'; S.focus = 'sw-focus'; render(); },
    'dl-curated'() { S.menu = false; S.sub = null; exportList('curated', 'csv'); render(); },
    sub(el) { S.sub = S.sub === el.dataset.key ? null : el.dataset.key; render(); },
    dl(el) { const k = el.dataset.key, f = el.dataset.fmt; S.menu = false; S.sub = null; exportList(k, f); render(); },
    tip() { S.tip = !S.tip; render(); },
    upgrade() { $('#modal-title').textContent = 'Upgrade plan'; $('#modal-text').textContent = 'Placeholder. In the product this would take the user to plan selection. The prototype stops here.'; $('#modal').showModal(); },
    validations() { $('#modal-title').textContent = 'Validate page'; $('#modal-text').textContent = 'Placeholder. In the product this opens the Validate page, where users see usage, billing period and past list results and can validate more lists. The prototype stops here.'; $('#modal').showModal(); },
    'close-modal'() { $('#modal').close(); },
    'copy-json'() {
      const r = S.single.result;
      const json = JSON.stringify({ address: r.email, is_disposable_address: r.disposable, is_role_address: r.role, reason: r.reason, result: r.result, risk: r.risk, engagement: { engaging: r.engaging, behavior: r.engagement, is_bot: r.bot } }, null, 2);
      const done = () => { const l = $('#copy-label'); if (l) l.textContent = 'Copied'; };
      if (navigator.clipboard) navigator.clipboard.writeText(json).then(done, done); else done();
    },
    'try-error'(el) {
      const f = { type: ['x'], col: ['name\nsam'], rows: ['email\na@example.com\nb@example.com\nc@example.com'] }[el.dataset.k];
      const name = { type: 'notes.txt', col: 'contacts.csv', rows: 'small.csv' }[el.dataset.k];
      resetFlow(); S.tab = 'list'; handleFile(new File(f, name));
    },
    'try-single'(el) { resetFlow(); S.tab = 'single'; S.single = { addr: '', result: null }; runSingle(el.dataset.addr); },
    preset(el) { S.preset = el.dataset.k; S.used = presets[el.dataset.k]; fitTight(); persist(); if (S.stage === 'results') resetFlow(); render(); },
    reset() { S.preset = null; S.used = CFG.startUsed; S.completed = false; S.tab = 'list'; S.single = { addr: '', result: null }; resetFlow(); S.strip = false; persist(); render(); },
  };

  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-action]');
    if (!t) { if (S.menu || S.tip) { const inside = e.target.closest(".ev-menu,.tip"); if (!inside) { S.menu = false; S.tip = false; render(); } } return; }
    e.preventDefault();
    const fn = actions[t.dataset.action]; if (fn) fn(t);
  });
  $('#proto-toggle').addEventListener('click', () => { S.proto = !S.proto; protoHTML(); });
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (S.menu || S.tip) { S.menu = false; S.tip = false; render(); }
    else if (S.proto) { S.proto = false; protoHTML(); $('#proto-toggle').focus(); }
  });
  root.addEventListener('change', (e) => { if (e.target.id === 'file' && e.target.files[0]) handleFile(e.target.files[0]); });
  root.addEventListener('input', (e) => {
    if (e.target.id === 'addr') { S.single.addr = e.target.value; const go = $('#single-go'); if (go) go.disabled = !e.target.value.trim(); }
  });
  root.addEventListener('submit', (e) => {
    if (e.target.dataset.form !== 'single') return; e.preventDefault();
    const a = (S.single.addr || '').trim(); if (!a) return;
    runSingle(a);
  });
  ['dragenter', 'dragover'].forEach((ev) => root.addEventListener(ev, (e) => { const d = e.target.closest('[data-drop]'); if (d) { e.preventDefault(); d.classList.add('over'); } }));
  ['dragleave', 'drop'].forEach((ev) => root.addEventListener(ev, (e) => { const d = e.target.closest('[data-drop]'); if (d) d.classList.remove('over'); }));
  root.addEventListener('drop', (e) => { if (e.target.closest('[data-drop]')) { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleFile(f); } });

  render();
}

if (typeof window !== 'undefined') window.EmailValidation = { mount };
})();
