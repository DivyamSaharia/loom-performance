// W2 Looms · app/fabric.js — Fabric integration stages 2 to 4 (10 Nov 2026), database mode, admin only:
//   #masters      the reviewed first import, then the protected masters, the not-imported list and the switches
//   #links        style-to-fabric links: suggested from the 4-digit code and width, confirmed by the admin
//   #approvals    the inbox: pending, rejected and history; impact preview; undo
//   #realisation  sale value, realisation and profit (hidden until the owner switches it on)
// Every change goes through a database function of migration 0007, which checks the role and writes append-only rows. The
// arithmetic lives in fabric_calc.js. Rates are read from the database behind sign-in only, never from the public site.
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step).
'use strict';

const FX_OWNER = 'dsaharia00@gmail.com';
const FX_START = '2026-11-01';
const FX_COVER_MIN = 0.9;   // below this share of picks priced, a figure is greyed out with its reasons (case 40)
let FX = null, FXP = null;  // the loaded masters (one frozen copy per load: case 25), and its loading promise
let FXSHOW = 'pending', FXLINKS = 'unlinked', FXBASIS = FC_ASSOLD;
let FXLSYNC = null;   // Round F-2: fcSyncLine for Head-group links, set when the page loads
let FXAPP = [], FXBYK = 'lc', FXBY_ALL = false;
// Round V2, item 4a: By loom over time, kept in memory for the visit: the loom and the head group picked, its figure and reference
let FXOT = {loom: null, hg: null}, FXOTK = 'lc', FXOTR = 'run';   // Round Y: the By loom card opens on Profit (loom cost) on every load   // the days a money approval took effect; the By loom card's figure and length
// Product ranking (12 Nov 2026, second round): what it ranks (product / loom / head group) and the figure (profit or realisation
// per pick, or realisation per loom per day), and the By card's reference (running, benchmark, best, target). They are kept
// against the signed-in email (prefGet / prefSet in db.js), so they hold across reloads and devices.
const fxRk = () => ['profit', 'real', 'loomreal'].includes(prefGet('fx_rank_fig')) ? prefGet('fx_rank_fig') : 'profit';
const fxRkBy = () => ['loom', 'hg'].includes(prefGet('fx_rank_by')) ? prefGet('fx_rank_by') : 'hg';   // 12 Nov 2026: no Product option, a head group carries its fabric's name
const fxByRef = () => ['run', 'bm', 'best', 'tg'].includes(prefGet('fx_by_ref')) ? prefGet('fx_by_ref') : 'run';
const fxSet = {};           // fm_settings, by key, as last loaded
const fxWhen = (t) => t ? new Date(t).toLocaleString('en-IN', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata'}) : '—';
const fxToday = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
// N chain N4 (0023): fxIsAdmin() = the Admin (the owner email with role admin): every control, as before. fxIsOwner() = may
// see money: the Admin or the Owner role (the database's may_see_money()); it gates figures and screens, never a control.
const fxIsAdmin = () => isAdmin() && !!ME && String(ME.email || '').toLowerCase() === FX_OWNER;
const fxIsOwner = () => fxIsAdmin() || (typeof isOwnerRole === 'function' && isOwnerRole());
const fxAnalysisOn = () => fxIsOwner() && fxSet.analysis_on === true;

// All rows of a table, 1,000 at a time (the database answers at most 1,000 rows per request).
async function sbAll(table, cols, order = 'id') {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const rows = await sbRows(table, (q) => q.select(cols).order(order, {ascending: true}).range(from, from + 999));
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}
async function fxRpc(fn, args) {
  const c = await sbClient();
  const {data, error} = await c.rpc(fn, args);
  if (error) throw sbFail(error);
  return data;
}
async function fxSettings() {
  const rows = await sbRows('fm_settings', (q) => q.select('key, value, set_at'));
  for (const k of Object.keys(fxSet)) delete fxSet[k];
  for (const r of rows) { fxSet[r.key] = r.value; fxSet[r.key + '__at'] = r.set_at; }
  return fxSet;
}
// Sidebar badge: pending approvals (money and descriptive; "cannot read" notices are not counted).
function setApprovalsBadge(n) { for (const b of document.querySelectorAll('[data-badge="approvals"]')) { b.hidden = !n; b.textContent = n ? String(n) : ''; } }
async function fxBadge() {
  try {
    const r = await sbRows('fm_requests_now', (q) => q.select('id').eq('status', 'pending').neq('cls', 'info'));
    setApprovalsBadge(r.length);
  } catch (e) { setApprovalsBadge(0); }
}
// Realisation corrections (Round B, 17 Nov 2026; migration 0017): a day already announced in the hourly notification whose
// realisation or profit later moved by ₹500 or more (a back-dated approval, an undo, a head-group link, a costing re-read).
// The pipeline (realisation_notice.py) writes fm_corrections; the owner reads them here. The Realisation item carries a badge
// while one is unread; the Corrections card on Realisation lists them and marks them read (fm_corrections_seen).
let FXCOR = null, FXCOR_ERR = null;
const fxCorSeen = () => +(fxSet.corrections_seen || 0);
function setCorrectionsBadge(n) { for (const b of document.querySelectorAll('[data-badge="corrections"]')) { b.hidden = !n; b.textContent = n ? String(n) : ''; b.title = n ? `${n} corrected day${n === 1 ? '' : 's'} not read yet` : ''; } }
async function fxCorrLoad() {
  FXCOR = await sbRows('fm_corrections', (q) => q.select('id, created_at, days').order('id', {ascending: false}).limit(30));
  FXCOR_ERR = null;
  setCorrectionsBadge(FXCOR.filter((c) => c.id > fxCorSeen()).reduce((a, c) => a + (c.days || []).length, 0));   // one per corrected day, as the card's rows
  return FXCOR;
}
function fxCorrSeen() {
  if (!fxIsAdmin()) return;   // N4: the Owner reads the corrections; the read mark stays the Admin's
  const top = FXCOR && FXCOR.length ? FXCOR[0].id : 0;
  if (!top || top <= fxCorSeen()) return;
  fxRpc('fm_corrections_seen', {p_id: top}).then((v) => { fxSet.corrections_seen = v; setCorrectionsBadge(0); }, () => {});
}
// MB3 (rebuild spec 3.F): said once here, as one line, and once in the hourly notification (realisation_notice.py method_line)
const fxFoldNote = () => 'Folding rule changed (decided 25 Dec 2026): each quality\'s folding % now stays at the last day folding was caught up (after ' + LIM('fold_held_max') + ' costing days without one, the day nearest to normal), so cloth folded late no longer moves realisation or profit. The last 31 days announced were worked again on it once; that is no correction. Folded cost per pick in November moved once too, as its 30 costing days now count October\'s picks. Next: nothing to do.';
const fxFoldNotes = () => notePh(fxFoldNote(), 'Folding rule changed (decided 25 Dec 2026): each quality\'s folding % stays at the last day folding was caught up, so late folding no longer moves realisation or profit. Past days were worked again on it once; that is no correction. Next: nothing to do.');   // on a phone, 280 characters or fewer
function fxCorrectionsCard(cors) {
  // Round B2 (Q4): corrections are worked on Actual only, as the hourly notification, whatever the switch at the top says;
  // on Plant file the card says so, since this tab's profit then differs from it by the POWER correction
  const onPf = typeof BASIS !== 'undefined' && BASIS === 'plant' && typeof cHasFix === 'function' && cHasFix();
  const title = 'Corrections', what = 'Days already announced in the hourly notification whose realisation or profit (loom cost basis) later moved by ' + fxCorMin() + ' or more, As sold, as in the notification.'
    + (onPf ? ' Worked on Actual, as the notification. With Plant file chosen, this tab\'s profit uses POWER as the plant entered it, so it differs from these figures by the POWER correction.' : '');
  if (!cors) return card(title, what, el('p', {class: 'err', text: `Could not load the corrections${FXCOR_ERR ? ` (${FXCOR_ERR})` : ''}. Press the Refresh icon (the round arrow) to try again; if it keeps failing, the daily run's notification still carries every correction.`}));
  if (!cors.length) return card(title, what, el('p', {class: 'note', text: 'No corrections yet. Nothing to do: a day shows here, and in the hourly notification, if its figures move by ' + fxCorMin() + ' or more after it was announced (the last 31 days are checked every hour the daily run runs, 10:40 to 16:40 IST).'}), ...fxFoldNotes());
  const seen = fxCorSeen(), arrow = (o, n, k) => `${fxMoney(o[k])} → ${fxMoney(n[k])}`;
  const arrowCell = (o, n, k) => el('span', {style: 'white-space:normal'}, el('span', {style: 'white-space:nowrap', text: `${fxMoney(o[k])} →`}), ' ', el('span', {style: 'white-space:nowrap', text: fxMoney(n[k])}));   // 18 Nov 2026: breaks after the arrow on a laptop
  const chg = (o, n, k) => ok(o[k]) && ok(n[k]) ? (n[k] - o[k] >= 0 ? '+' : '') + fxMoney(n[k] - o[k]) : '—';
  const days = cors.flatMap((c) => (c.days || []).map((d) => ({c, d, o: d.old || {}, n: d.new || {}, open: () => openDayAny(d.date)})));
  const tag = (x) => x.c.id > seen ? el('span', {class: 'pill warn', text: 'new', style: 'margin-left:6px'}) : null;
  const keys = (x) => ({tabindex: '0', title: 'Open this day', onclick: x.open, onkeydown: (e) => { if (e.key === 'Enter') x.open(); }});
  // On a phone (below 560 px) one block per day, so the day and the reason stay beside the figures with no sideways scroll.
  const body = window.matchMedia('(max-width: 560px)').matches
    ? el('div', {class: 'corrlist'}, days.map((x) => el('div', Object.assign({class: 'pick corr', style: 'padding:10px 0;border-top:1px solid var(--line, #ddd);cursor:pointer'}, keys(x)),
        el('div', {}, el('strong', {text: dfmt(x.d.date)}), tag(x), el('span', {class: 'note', text: ` · sent ${fxWhen(x.c.created_at)} IST`})),
        el('div', {class: 'note', text: (x.d.cause || []).join('; ')}),
        el('div', {text: `Realisation ${chg(x.o, x.n, 'real')} (told → now: ${arrow(x.o, x.n, 'real')})`}),
        el('div', {text: `Profit (loom cost) ${chg(x.o, x.n, 'profit_lc')} (told → now: ${arrow(x.o, x.n, 'profit_lc')})`}),
        el('div', {class: 'note', text: `Sale value, told → now: ${arrow(x.o, x.n, 'sale')}`}))))
    : table(['Day', 'Why', ['Realisation change', '₹'], ['Profit (loom cost) change', '₹'], ['Realisation', 'told → now'], ['Profit (loom cost)', 'told → now'], ['Sale value', 'told → now'], 'Sent'],
        days.map((x) => el('tr', Object.assign({class: 'pick corr'}, keys(x)), [el('span', {}, dfmt(x.d.date), tag(x)),
          el('span', {style: 'display:inline-block;min-width:160px', text: (x.d.cause || []).join('; ')}),
          chg(x.o, x.n, 'real'), chg(x.o, x.n, 'profit_lc'), arrowCell(x.o, x.n, 'real'), arrowCell(x.o, x.n, 'profit_lc'), arrowCell(x.o, x.n, 'sale'),
          (() => { const w = fxWhen(x.c.created_at), i = w.indexOf(', '); return i < 0 ? w + ' IST' : el('span', {}, el('span', {style: 'white-space:nowrap', text: w.slice(0, i + 1)}), ' ', el('span', {style: 'white-space:nowrap', text: w.slice(i + 2) + ' IST'})); })()].map((v, i) => el('td', {class: i >= 2 && i <= 6 ? 'num' : null}, v)))), [2, 3, 4, 5, 6]);
  return card(title, `${what} Last sent ${fxWhen(cors[0].created_at)} IST. Tap a day to open it.`, body,
    ...fxFoldNotes(),
    el('p', {class: 'note', text: '"new" marks a day not read yet; "—" is a figure that could not be worked out (nothing priced, no costing day, or for the loom cost basis no loom data), or a profit told before the loom cost method of 24 Nov 2026 (the method changed again on 25 Nov 2026: the 2 paise a pick came out, then the folded basis came in), never a zero; a day is re-checked at the folding shortage it was told with, so a move only from the shortage is never a correction; corrections sent before 23 Nov 2026 have no loom cost figure. The last 31 days are checked every hour the daily run runs (10:40 to 16:40 IST); the card keeps the last 30 corrections sent. The phone notice for a correction names the days only.'}));
}
// After sign-in (the admin and the Owner role): settings for the nav (the Realisation item shows only when switched on) and the badges.
async function fxAfterSignIn() {
  if (!isAdmin() && !(typeof isOwnerRole === 'function' && isOwnerRole())) return;
  // the owner's screens (database: 0008); N4: the Owner role keeps Daily Brief and Realisation, not Approvals, Fabric masters or Head-group links
  for (const a of document.querySelectorAll('.sb-fx')) if (!fxIsOwner() || (!fxIsAdmin() && FX_ADMIN_TABS.includes(a.dataset.tab))) a.hidden = true;
  if (!fxIsOwner()) return;
  try { await fxSettings(); } catch (e) {}
  if (typeof briefLoad === 'function') { navOwnerBar(true); await briefLoad(); }   // Round D1: the owner's phone bar (first: it rebuilds More) and Daily Brief
  if (fxIsAdmin()) fxBadge();
  fxNavRealisation();
  if (fxAnalysisOn()) fxCorrLoad().catch(() => setCorrectionsBadge(0));
}
// The fabric screens with controls: the Admin's alone (N4). The Owner role sees neither them nor a link into them.
const FX_ADMIN_TABS = ['approvals', 'masters', 'links'];
// The Realisation item (sidebar and More sheet) shows only once the analysis is switched on.
function fxNavRealisation() { for (const a of document.querySelectorAll('[data-tab="realisation"]')) a.hidden = !fxAnalysisOn(); if (typeof sbGroups === 'function') sbGroups(); }

// The masters, loom-days and the version stamp, loaded together.
async function fxLoad(force) {
  if (FX && !force) return FX;
  if (FXP && !force) return FXP;
  FXP = (async () => {
    const [fv, sr, yv, yr, sl, ld, hist, imp] = await Promise.all([
      sbAll('fm_fabric_versions', 'id, fabric_uid, field, value, eff_from, mode, void_of, request_id, created_at, created_by'),
      sbAll('fm_sale_rates', 'id, fabric_uid, field, value, eff_from, mode, void_of, request_id, created_at, created_by'),
      sbAll('fm_yarn_versions', 'id, yarn_uid, field, value, eff_from, mode, void_of, request_id, created_at, created_by'),
      sbAll('fm_yarn_rates', 'id, yarn_uid, rate, eff_from, src_date, mode, void_of, request_id, created_at, created_by'),
      sbAll('fm_style_links', 'id, style, width, greige_uid, rfd_uid, eff_from, mode, void_of, note, created_at, created_by'),
      sbAll('fab_loomdays', 'day, loom, hg, hg0, width, panna, picks, fpicks, styles', 'day'),
      sbRows('fm_history', (q) => q.select('id, at').order('id', {ascending: false}).limit(1)),
      sbRows('fm_imports', (q) => q.select('id, start_date, accepted_at, accepted_by').order('id').limit(1))]);
    // Round GL1: the guess store (fm_settings 'link_guesses', owner-only) only while link_guesses_on is 1; else none (Off = today)
    const gs = fcGuessRows(appLim('link_guesses_on'), fxSet.link_guesses);
    const M = fcMasters({fabric_versions: fv, sale_rates: sr, yarn_versions: yv, yarn_rates: yr, style_links: sl, version: hist[0] || null, guesses: gs});
    const srcOf = {}, fabOf = {}, yarnOf = {};
    for (const uid of Object.keys(M.fab)) { const s = fcVal(M.fab[uid], '_src', '9999-12-31'); if (s) { srcOf[uid] = s; fabOf[s] = +uid; } }
    for (const uid of Object.keys(M.yarn)) { const s = fcVal(M.yarn[uid], '_src', '9999-12-31'); if (s) yarnOf[s] = +uid; }
    // raw: the master rows as read (fcMasters copies them, never changes them), for the ask bot's base (bot.js botInp: the
    // Daily Brief's bcBase builds its masters from these rows, as the brief's pack does)
    const of = fxWhole(); FX = {M, ld, of, sg: fxPanna(), loomdays: fxLoomdays(ld, of), fabOf, srcOf, yarnOf, imp: imp[0] || null, at: Date.now(), raw: {fabric_versions: fv, sale_rates: sr, yarn_versions: yv, yarn_rates: yr, style_links: sl, guesses: gs}};
    FXP = null;
    return FX;
  })();
  try { return await FXP; } catch (e) { FXP = null; throw e; }
}
// The loom-days the realisation is worked on, from the copy the fabric read keeps (ld, fab_loomdays) and the app's own loom data L. L is always the latest day's, whole, whatever day is on the screen (MB14): read while an
// earlier day was looked at, they missed the days after it (the plant's own figures of a missing reading above all); from the first part of a quick first load, whole days of the other looms.
const fxWhole = () => (typeof LATEST !== 'undefined' && LATEST) || (typeof D !== 'undefined' ? D : null);
function fxLoomdays(ld, L) {
  // fabric picks from machine picks and the app's own panna switch now, the same rule as every loom tab (case 39)
  // the name each loom-day carries now, from its Style-map name (rows outside the page's 60 days keep the name they were written with)
  const now = (x) => { const r = x.hg0 || x.hg; return !r || r === 'Unassigned' ? x.hg : hgNameOf(x.width, r, L); };
  // CQ6 (24 Dec 2026): fab_loomdays is a copy the fabric read makes, twice a day; a new day, or a head group answered since, is not in it until the next one.
  // So every day the page's own loom data holds is taken from it (what the copy itself is made from), and only the older days from the copy.
  const own = (L && L.loomdays) || [], held = new Set(own.map((x) => x.date)), at = (x) => String(x.day).slice(0, 10);
  const row = (date, x, hg, hg0) => ({date, loom: x.loom, hg, hg0, width: String(x.width), panna: pf(x.width, hg), picks: +x.picks || 0, fpicks: (+x.picks || 0) * pf(x.width, hg), styles: x.styles || []});
  return ld.filter((x) => !held.has(at(x))).map((x) => row(at(x), x, now(x), x.hg0 || x.hg)).concat(own.map((x) => row(x.date, x, x.hg, x.hg0 || x.hg)))
    .concat(plantFigs(L).rows)   // MB2: the plant's own figure of a loom-shift whose reading is missing; not in the copy, so only over the loom data's 60 days
    .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
}
// New loom data is in (the older days after a quick first draw, or a Refresh with a new day), or a saved panna: the masters read before it take its loom-days (loader.js show and loadState, panel.js refreshAll)
const fxPanna = () => [...SINGLE].sort().join('|');
function fxNewData() { const of = fxWhole(), sg = fxPanna(); if (FX && FX.ld && (FX.of !== of || FX.sg !== sg)) FX = {...FX, of, sg, loomdays: fxLoomdays(FX.ld, of)}; }
// The costing on the basis chosen at the top (Round B2: fxCost, Actual by default), its folded cost per pick (Divyam, 10 Nov 2026).
// Round Y (Divyam, 23 Nov 2026): the looms that ran each day for the loom cost basis, from the loom data (run minutes > 0, the
// same count as Break-even, both widths); a day the loom data holds with no loom running is [], a day it does not hold is absent.
let FXRUN = null;
function fxRunning() {
  if (FXRUN && FXRUN.D === D) return FXRUN.r;
  // Round A3: each loom's air in the day (CFM × run minutes, ft³; null with no CFM reading) for the compressor by air, and its
  // picks (fabric picks ÷ 39.37) for a loom with no fabric record. Round D1: brief_calc.js bcRunning, shared with the brief's pack
  const r = bcRunning(ldAll(D));   // MB2: with the looms whose reading is missing
  FXRUN = {D, r}; return r;
}
// Round A3: the compressor's rupees on each day that has a reading (power.json, incl. the 5-19 Nov meter readings), never borrowed
const fxComp = () => bcComp(D && D.power);   // Round D1: brief_calc.js, shared with the brief's pack
// Round A7 (Divyam, 25 Nov 2026; design 2026-11-25_folded-basis-design.md): realisation is on folded metres, × (1 − s), s =
// each quality's own folding % (Round A10, fcShortQ; was the plant's month to date) as at the date chip's day (fcShortAt: the latest earlier day's figure when the
// day has none, named); a card whose period crosses a month uses the picks-weighted s of its months (fcShortPeriod). The
// folding figures (each day's cut piece picks and floor PICK) give every row its A-grade folded picks, the same helper as
// Folded cost per pick by quality. Cached per costing load.
let FXSB = null;
function fxFoldBase() {
  if (FXSB && FXSB.C === COST) return FXSB;
  const days = typeof foldSrc === 'function' ? foldSrc() : (COST && COST.days) || [];   // Round B1: one set on both bases (R6)
  const B = bcFoldBase(days, (COST && COST.bq) || {}, COST && COST.fold_early);   // Round D1: brief_calc.js, shared with the brief's pack
  return (FXSB = {C: COST, fd: B.fd, fold: B.fold, picks: B.picks});
}
// Round A10 (Divyam, 26 Nov 2026, D0–D3; design 2026-11-27_folding-shortage-design.md): each quality at its own folding %
// (fcShortQ, from the loom data's picks, so every role's By quality table and the realisation use the same figures). S.s is
// the map the engine takes (null with no plant figure at all: a gap, as before); S.ps the plant's figure, S.key the cache key.
let FXSQ = null;
function fxSQDay(date) {
  if (!COST) return null;
  if (!FXSQ || FXSQ.C !== COST || FXSQ.D !== D || FXSQ.p !== D.panna_n) FXSQ = {C: COST, D, p: D.panna_n, m: new Map()};
  if (!FXSQ.m.has(date)) FXSQ.m.set(date, fcShortQ(fxFoldBase().fd, (D && D.loomdays) || [], date));
  return FXSQ.m.get(date);
}
const fxSWrap = (Q) => Object.assign({}, Q, {s: fcSOk(Q) ? Q : null, q: Q, key: `${Q.key}|${(D && D.panna_n) || 0}`});
// A quality's figure in words, with its source (design section 4): "4.71%, its own, 20 of 23 days"; "its own October figure,
// 4.80%"; "the plant's 4.50%, it ran 5 days"; "the plant's 4.43% of 24 Nov". Q: fcShortQ's map; e: its entry for the quality.
const fxPc2 = (v) => ok(v) ? (100 * v).toFixed(2) + '%' : '—';
function fxSQWords(e, Q) {
  const ran = (n) => `it ran ${n} day${n === 1 ? '' : 's'} with a figure`;
  if (!e) return Q && ok(Q.ps) ? `the plant's ${fxPc2(Q.ps)}` : `no folding figure yet. Next: ${typeof tcNext === 'function' ? tcNext() : 'see Files per day on Data health'}`;   // Round B2 (A10 backlog): its next step
  if (e.src === 'own') return `${fxPc2(e.s)}, its own, from ${e.n} costing days of ${Q.mdays}`;
  if (e.src === 'own-last') return `its own ${new Date(e.from + '-01T00:00:00Z').toLocaleString('en-IN', {month: 'long', timeZone: 'UTC'})} figure, ${fxPc2(e.s)} (${ran(e.n)} this month, under ${Q.min})`;
  if (e.late) return `the plant's ${fxPc2(e.s)} (it did not run in the ${Q.mdays} costing days to ${dfmt(Q.at)})`;
  if (e.src === 'plant') return `the plant's ${fxPc2(e.s)}, ${ran(e.n)} (under ${Q.min})`;
  if (e.src === 'plant-earlier') return `the plant's ${fxPc2(e.s)} of ${dfmt(e.at)}, ${ran(e.n)} (under ${Q.min})`;
  if (e.src === 'period') return `${fxPc2(e.s)}, its months weighted by its picks in the period`;
  return 'no folding figure yet';
}
// The Style-map name (hg0) of a head group shown under its fabric name on a width, from the loom data (D2: the key of its figure)
const fxQOf = (hg, w) => { const x = ((D && D.loomdays) || []).find((y) => y.hg === hg && String(y.width) === String(w) && y.hg0); return x ? String(x.hg0) : String(hg); };
const fxSQName = (Q, hg, w) => fxSQWords(Q && Q.by ? Q.by[fxQOf(hg, w)] : null, Q);
const fxSDay = () => COST ? fxSWrap(fxSQDay(D.latest)) : {s: null, ps: null, key: 'none', why: 'the costing is not loaded'};
const fxSPer = (from, to) => !COST ? {s: null, ps: null, key: 'none', why: 'the costing is not loaded'} : (from || D.latest).slice(0, 7) === D.latest.slice(0, 7) && (to || D.latest).slice(0, 7) === D.latest.slice(0, 7) ? fxSDay()
  : fxSWrap(fcShortQPeriod(fxFoldBase().fd, (D && D.loomdays) || [], from, to, D.latest, fxFoldBase().picks));
// The words for the figures a card used: "after each quality's own folding % (this month's, up to 23 Nov; the plant's 4.0%)";
// the fallback and a period across months are named; no figure = the reason with its next step.
function fxSTxt(S, short) {
  if (!S || !S.s) return `no folding shortage yet, so no realisation (shrinkage is counted in it). Next: ${typeof tcNext === 'function' ? tcNext() : 'see Files per day on Data health'}`;
  const pc = (v) => (v * 100).toFixed(1) + '%', go = short ? '' : '; see By quality under Folding shortage on Actions';
  // MB3 (rebuild spec 3.F): the held day of the figures, and of a month already closed
  if (S.held && !S.weighted) return `after each quality's own folding % (${S.closed ? `${fxMonthName(S.month)}'s folding settled on ${dfmt(S.at)}` : foldNow(S.held) ? `up to ${dfmt(S.at)}` : `folding % held at ${dfmt(S.at)}`}; the plant's over ${S.held.n} costing days: ${pc(S.ps)}, for comparison${go})`;
  if (S.weighted) return `after each quality's own folding %${short ? '' : ` (its months weighted by its picks in the period; the plant's: ${S.months.map((m) => `${fxMonthName(m.m)} ${pc(m.s)}${m.closed == null || !m.at ? '' : m.closed ? `, settled on ${dfmt(m.at)}` : `, ${m.now ? 'up to' : 'held at'} ${dfmt(m.at)}`}`).join('; ')}${S.out.length ? `; left out, no figure: ${S.out.map(fxMonthName).join(', ')}` : ''}${go})`}`;
  return `after each quality's own folding % (this month's, up to ${dfmt(S.at)}${S.fallback ? `; ${dfmt(D.latest)} has no figure yet, so the latest day's is used` : ''}; the plant's own ${pc(S.ps)}, for comparison${go})`;
}
// The same in a few words, for a tile of Today and Money (MB15A): the day the folding % stands at, and the plant's own %. Months of their own: the last one's day. No figure: nothing (the tile says why it is a dash)
function fxSAt(S) {
  if (!S || !S.s) return null; const M = S.weighted ? S.months[S.months.length - 1] : null, pc = (v) => (v * 100).toFixed(1) + '%', at = M ? M.at : S.at; if (!at) return null;
  const st = M ? (M.closed ? 'settled on' : M.now ? 'up to' : 'held at') : !S.held ? 'up to' : S.closed ? 'settled on' : foldNow(S.held) ? 'up to' : 'held at';
  const own = M && S.months.some((m) => m.at !== M.at || m.closed);   // an earlier month settled on its own day; months still open are held at the same one
  return `folding % ${st} ${dfmt(at)}${own ? ', earlier months at their own' : ` (the plant's ${pc(M ? M.s : S.ps)})`}`;
}
const fxMonthName = (m) => new Date(m + '-01T00:00:00Z').toLocaleString('en-IN', {month: 'short', timeZone: 'UTC'});
// Round B2: the costing days on the basis chosen at the top (bDays: Plant file or Actual); the folding figures stay on one set (fold)
const fxCost = () => typeof bDays === 'function' ? bDays() : (COST && COST.days) || [];
const fxB = () => typeof BASIS !== 'undefined' ? BASIS : 'actual';
const fxInput = () => ({M: FX.M, loomdays: FX.loomdays, costing: fxCost(), reg: (COST && COST.bq && COST.bq.reg) || [], running: fxRunning(), comp: fxComp(),
  s: fxSDay().s, fold: COST ? fxFoldBase().fold : {}, bfc: fxBfc()});
// Round E2 (Divyam, 29 Nov 2026, call 1; design 2026-11-29_round-e2-b-grade-sale-value-design.md): the folded cost per pick
// each B grade metre is valued at is always read on Actual (COST.days), whatever the switch says, so realisation and sale
// value never move with it: each quality's month to date as at the date chip's day (fcBFold, with its fallbacks), from one
// Actual run with no B grade valuation. Cached per load, day and folding figures.
let FXBFC = null;
function fxBfc() {
  if (!FX || !COST || !D || !D.latest) return null;
  const S = fxSDay();
  if (FXBFC && FXBFC.F === FX && FXBFC.C === COST && FXBFC.D === D && FXBFC.k === S.key) return FXBFC.v;
  const reg = (COST.bq && COST.bq.reg) || [], fold = fxFoldBase().fold;
  const rows = fcAnalyse({M: FX.M, loomdays: FX.loomdays, costing: COST.days || [], reg, running: fxRunning(), comp: fxComp(), s: S.s, fold, basis: FC_ASSOLD});
  const m1 = fcAddDays(D.latest.slice(0, 7) + '-01', -1), sp = fcShortQPeriod(fxFoldBase().fd, D.loomdays || [], m1.slice(0, 8) + '01', m1, D.latest, fxFoldBase().picks);   // MB3: last month as closed (or held)
  const v = fcBFold(rows, reg, fold, S.s, D.latest, fcSOk(sp) ? sp : null);
  FXBFC = {F: FX, C: COST, D, k: S.key, v};
  return v;
}
const fxName = (uid) => uid == null ? '—' : fcFabricName(FX.M, uid);
// Width rule (29 Dec 2026; a warning, the Save is never stopped): what to check before linking these records to a head group (or a name) on a loom
// width, in words; '' when each fits or none is picked. fabric_calc.js fcWidthFlag; single panna by the head group's switch.
function fxWidthWarn(uids, width, hg) {
  const d = fxToday(), seen = new Set(), out = [];
  for (const u of uids || []) {
    if (u == null || !FX.M.fab[u]) continue;
    const rs = fcNum(fcVal(FX.M.fab[u], 'reed_space_in', d)), c = fcWidthFlag(rs, width, pf(width, hg) === 1);
    if (c && !seen.has(c + '|' + rs)) { seen.add(c + '|' + rs); out.push(fcWidthTxt(c, fxName(u), rs, width) + '.'); }
  }
  return out.join(' ');
}
const fxYarnName = (uid) => { const Y = FX.M.yarn[uid]; return Y ? (fcVal(Y, 'name', '9999-12-31') || 'Yarn ' + uid) : 'Yarn ' + uid; };
const fxMoney = (x) => !ok(x) ? '—' : (x < 0 ? '−₹' : '₹') + Math.round(Math.abs(x)).toLocaleString('en-IN');
// Round C1 (audit #7): the Realisation tiles' amount and its unit (fabric_calc.js fcLk, fcLkU)
const fxLk = (x) => fcLk(x), fxLkU = (x) => fcLkU(x);
const fxPaise = (x) => !ok(x) ? '—' : x.toFixed(2);
const fxShow = (v) => v == null || v === '' ? 'blank' : Array.isArray(v) ? v.map((l) => `${l.side} ${l.yarn_src || l.yarn}${l.ends ? ' × ' + l.ends : ''}${l.parts ? ' (' + l.parts + ' parts)' : ''}`).join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v);
const fxLoading = () => el('div', {class: 'loading', text: 'Loading…'});
// The cards a setup tab draws go into its box. MB13A: on Fix (page_fix.js) the box carries `to`, which gives each card to the row or the section that asks for it, so a card redraws itself there as it does on its tab
const cardsTo = (box, L) => { const X = L.filter(Boolean); if (box.to) box.to(X); else box.replaceChildren(...X); };
const fxErr = (box, e) => { box.className = ''; cardsTo(box, [el('p', {class: 'err', text: /fm_|relation|schema cache/i.test(sbErr(e)) ? 'The database has no fabric masters yet: the 0007 migration has not been applied.' : 'Could not load: ' + sbErr(e)})]); };
function fxPage(id, lead, h2) {
  const s = el('section', {class: 'page', id});
  s.append(el('div', {}, h2 ? el('h2', {text: h2}) : null, lead ? el('p', {class: 'lead', text: lead}) : null));
  if (id === 'realisation' ? !fxIsOwner() : !fxIsAdmin()) { s.append(el('p', {class: 'note', text: 'Only Divyam can see this screen.'})); return [s, null]; }   // N4: Realisation for the Owner role too
  const box = fxLoading(); s.append(box);
  return [s, box];
}
const fxDateIn = (v, label) => el('input', {type: 'date', value: v || '', 'aria-label': label, style: 'font:inherit;padding:6px 8px;border:1px solid var(--line);border-radius:9px;background:var(--panel);color:var(--ink)'});

// ================================================================ #masters: the first import, then the masters
function pageMasters() {
  const [s, box] = fxPage('masters', 'The dashboard keeps its own copy of the Weavelon 2 fabrics, yarns and rates. Nothing is ever overwritten: each change is a new dated entry, and only your approval adds one.');
  if (!box) return s;
  (async () => {
    try {
      await fxSettings();
      const imp = await sbRows('fm_imports', (q) => q.select('id, start_date, accepted_at, accepted_by').limit(1));
      if (!imp.length) return drawImport(box);
      await fxLoad(true);
      return drawMasters(box);
    } catch (e) { fxErr(box, e); }
  })();
  return s;
}

async function drawImport(box) {
  const ps = await sbRows('fm_import_proposals', (q) => q.select('id, created_at, fp, proposal').order('id', {ascending: false}).limit(1));
  box.className = 'fxpage';   // 18 Nov 2026: cards keep the page's 16 px gap
  if (!ps.length) { cardsTo(box, [card('First import', 'Waiting for the first read', el('p', {class: 'note', text: 'The proposal is built after the next read of the fabric sheet (hourly from 10:40, or Check now on Fabric health).'}))]); return; }
  const P = ps[0], p = P.proposal, keep = new Map();
  const names = new Map(p.yarns.map((y) => [y.src_id, y.fields.name || y.src_id]));
  const msg = el('span', {class: 'meta'});
  const rows = p.fabrics.map((f) => {
    const cb = el('input', {type: 'checkbox', 'aria-label': 'Import ' + f.shown, checked: !f.suggest_skip ? true : null, disabled: f.blocked ? true : null});
    keep.set(f.src_id, cb);
    const fl = (f.flags || []).map((x) => el('span', {class: 'pill ' + (FAB_BAD.has(x.code) ? 'bad' : 'warn'), text: x.text, style: 'white-space:normal'}));
    const lines = (f.lines || []).map((l) => `${l.side}: ${names.get(l.yarn) || l.yarn}${l.ends ? ' × ' + l.ends : ''}`).join(' · ');
    return [cb, el('span', {}, el('b', {text: f.shown}), el('div', {class: 'note', text: `${f.fields.finish || 'finish blank'} · ${f.src_id}${f.blocked ? ' · cannot be imported yet: ' + f.state : ''}`})),
      ok(f.sale.price) ? '₹' + f.sale.price : 'blank', f.fields.ppi ?? '—', f.fields.reed_space_in ?? '—', el('span', {class: 'note', text: lines || 'no lines'}),
      fl.length ? el('div', {style: 'display:flex;flex-wrap:wrap;gap:4px'}, fl) : el('span', {class: 'pill good', text: 'no flags'})];
  });
  const yrows = p.yarns.map((y) => [el('b', {text: y.fields.name || y.src_id}), y.fields.kind === 'tpm' ? `TPM on ${names.get(y.fields.base_yarn_id) || y.fields.base_yarn_id}, extra ${y.fields.tpm_delta ?? '50 (blank)'}` : 'base',
    `${y.fields.count ?? '—'} ${y.fields.count_unit || ''}`, y.fields.kind === 'tpm' ? el('span', {class: 'note', text: 'base rate + extra'}) : (y.rates || []).map((r) => `₹${r.rate} from ${dfmt(r.date)}`).join(' · ') || '—',
    y.rate_note ? el('span', {class: 'pill warn', text: y.rate_note, style: 'white-space:normal'}) : '']);
  const go = el('button', {type: 'button', class: 'primary', text: 'Accept the import', onclick: async () => {
    const skip = [...keep].filter(([, cb]) => !cb.checked).map(([id]) => id);
    const n = p.fabrics.length - skip.length;
    if (!confirm(`Write ${n} fabrics and their yarns into the masters as version 1, with first rates from ${dfmt(p.start)}? ${skip.length} go to the not-imported list.`)) return;
    go.disabled = true; msg.className = 'meta'; msg.textContent = 'Writing…';
    try { const r = await fxRpc('fm_accept_import', {p_proposal: P.id, p_fp: P.fp, p_skip: skip}); msg.textContent = `Done: ${r.fabrics} fabrics, ${r.yarns} yarns, ${r.rates} rates. Requests start with the next reads; Head-group links is open now.`; FX = null; setTimeout(() => render(), 1200); }
    catch (e) { go.disabled = false; msg.className = 'err'; msg.textContent = saveFail(e, 'write the import', 'Accept the import'); }
  }});
  cardsTo(box, [
    card('First import', `Proposed from the read at ${fxWhen(P.created_at)} · first rates from ${dfmt(p.start)}`,
      el('p', {class: 'note', text: 'Untick any fabric to leave it out; it waits in a not-imported list and can be brought in later. Samples and tests start unticked. Records that cannot be read or are incomplete cannot be ticked until the fabric app is fixed. Nothing is written until you accept, and a newer read that changes anything replaces this proposal.'}),
      table(['Import', 'Fabric', 'Price', 'PPI', 'Reed space', 'Yarn lines', 'Flags'], rows)),
    card('Yarns these fabrics use', `${p.yarns.length} · a TPM yarn is priced as its base yarn's rate plus its extra, as the fabric app does`, table(['Yarn', 'Kind', 'Count', 'Rates', ''], yrows)),
    el('div', {class: 'toolbar'}, go, msg)]);
  collapseTables(box);
}

async function drawMasters(box) {
  const M = FX.M, today = fxToday();
  const [bl, pend, hist, held] = await Promise.all([
    sbAll('fm_baselines', 'id, key, value'),
    sbRows('fm_requests_now', (q) => q.select('id').eq('status', 'pending').neq('cls', 'info')),
    sbRows('fm_history', (q) => q.select('id, at, by, action, entity, uid, field, old, new, eff_from, mode, detail').order('id', {ascending: false}).limit(40)),
    sbRows('fabric_hold', (q) => q.select('id, raw').eq('kind', 'fabric'))]);
  setApprovalsBadge(pend.length);
  const presence = new Map();
  for (const b of bl) if (/^f\|.*\|presence$/.test(b.key)) presence.set(b.key.split('|')[1], b.value);
  const rawOf = new Map(held.map((h) => [h.id, h.raw]));
  const skipped = [...presence].filter(([, v]) => v === 'skipped').map(([s]) => s);
  const uids = Object.keys(M.fab).map(Number).filter((u) => FX.srcOf[u] || fcVal(M.fab[u], 'status', today) === 'active');
  const frows = uids.sort((a, b) => fxName(a).localeCompare(fxName(b))).map((u) => {
    const f = fcFabricAt(M, u, today), pm = f ? fcPerMetre(M, f, today) : null;
    const st = fcVal(M.fab[u], 'status', today);
    return [el('span', {}, el('b', {text: fxName(u)}), el('div', {class: 'note', text: `${f.finish || '—'} · ${FX.srcOf[u] || 'no longer fed by the fabric app'}${st === 'retired' ? ' · retired' : ''}`})),
      ok(f.price) ? '₹' + f.price : 'blank', f.ppi ?? '—', f.reed_space_in ?? '—', pm && ok(pm.rm) ? '₹' + pm.rm.toFixed(2) : el('span', {class: 'pill warn', text: pm ? pm.missing.join(', ') : '—'}),
      pm && ok(pm.real) ? '₹' + pm.real.toFixed(2) : '—'];
  });
  const yrows = Object.keys(M.yarn).map(Number).map((y) => {
    const r = fcYarnRate(M, y, today), Y = M.yarn[y];
    return [el('b', {text: fxYarnName(y)}), fcVal(Y, 'kind', today) === 'tpm' ? `TPM on ${fxYarnName(fcVal(Y, 'base_yarn_id', today))}` : 'base',
      `${fcVal(Y, 'count', today) ?? '—'} ${fcVal(Y, 'count_unit', today) || ''}`, r ? '₹' + r.rate + (r.extra ? ` (base ${r.base} + ${r.extra})` : '') : el('span', {class: 'pill warn', text: 'no rate in force'})];
  });
  const brows = skipped.map((sid) => {
    const raw = rawOf.get(sid) || {}, m = el('span', {class: 'meta'});
    return [el('b', {text: raw.name ? fxRawName(raw) : sid}), el('span', {class: 'note', text: sid}), el('span', {}, el('button', {type: 'button', class: 'ghost', text: 'Bring in', onclick: async () => {
      try { await fxRpc('fm_bring_in', {p_src: sid}); m.textContent = 'It comes back as a new-fabric request after the next two reads.'; } catch (e) { m.className = 'err'; m.textContent = saveFail(e, 'bring it in', ''); } }}), ' ', m)];
  });
  const hrows = hist.map((h) => [fxWhen(h.at), h.action, el('span', {class: 'note', text: [h.field, h.old != null ? fxShow(h.old) + ' →' : '', h.new != null ? fxShow(h.new) : ''].filter(Boolean).join(' ').slice(0, 160)}), h.eff_from ? dfmt(h.eff_from) + (h.mode && h.mode !== 'new' ? ' · ' + h.mode : '') : '', h.by]);
  // ---- switches
  const sm = el('span', {class: 'meta'});
  const paused = fxSet.sync_paused === true;
  const pause = el('button', {type: 'button', class: paused ? 'primary' : 'ghost', text: paused ? 'Resume the sync' : 'Pause the sync', onclick: async () => {
    try { await fxRpc('fm_pause', {p_on: !paused}); render(); } catch (e) { sm.className = 'err'; sm.textContent = saveFail(e, 'change the sync', ''); } }});
  const reviewed = fxSet.analysis_review && fxSet.analysis_review.passed === true;
  const am = el('span', {class: 'meta'});
  const on = fxSet.analysis_on === true;
  const sw = fxIsAdmin() ? el('button', {type: 'button', class: on ? 'ghost' : 'primary', text: on ? 'Switch the analysis off' : 'Switch the analysis on', onclick: async () => {
    try { await fxRpc('fm_set_analysis', {p_on: !on}); await fxSettings(); fxNavRealisation(); render(); } catch (e) { am.className = 'err'; am.textContent = saveFail(e, 'switch the analysis', ''); } }}) : el('span', {class: 'note', text: 'Only Divyam can switch it on.'});
  box.className = 'fxpage';   // 18 Nov 2026: cards keep the page's 16 px gap
  cardsTo(box, [
    el('div', {class: 'kpis'},
      el('div', {class: 'card kpi'}, el('div', {class: 'label', text: 'Fabrics'}), el('div', {class: 'val', text: String(frows.length)}), el('div', {class: 'note', text: `first import ${FX.imp ? dfmt(String(FX.imp.accepted_at).slice(0, 10)) : '—'}`})),
      el('div', {class: 'card kpi'}, el('div', {class: 'label', text: 'Yarns'}), el('div', {class: 'val', text: String(yrows.length)})),
      el('div', {class: 'card kpi'}, el('div', {class: 'label', text: 'Waiting for approval'}), el('div', {class: 'val'}, el('a', {href: '#approvals', text: String(pend.length)}))),
      el('div', {class: 'card kpi'}, el('div', {class: 'label', text: 'Masters version'}), el('div', {class: 'val', style: 'font-size:18px', text: M.version ? fxWhen(M.version.at) : '—'}), el('div', {class: 'note', text: 'the last change of any kind'}))),
    card('Fabrics', `As they stand today. Yarn cost is the standard cost from the approved yarn rates, lines and shortage, not what was consumed (case 42).`,
      table(['Fabric', 'Price', 'PPI', 'Reed space', ['Yarn cost', '₹/greige m'], ['Realisation', '₹/greige m']], frows)),
    card('Yarns', 'Rates in force today', table(['Yarn', 'Kind', 'Count', ['Rate', '₹/kg']], yrows)),
    card('Not imported', skipped.length ? `${skipped.length} · skipped at import or as a new fabric` : 'Nothing skipped', skipped.length ? table(['Fabric', 'Id', ''], brows) : null),
    card('Switches', null,
      el('p', {class: 'note', text: paused ? `The sync is paused (since ${fxWhen(fxSet.sync_paused__at)}): no reads and no new requests. The masters stay exactly as they are.` : 'The sync reads the fabric app after each hourly run. Pausing it stops the reads and the requests; the masters stay exactly as they are.'}),
      el('div', {class: 'toolbar'}, pause, sm),
      el('p', {class: 'note', text: `Realisation analysis: ${on ? 'on' : 'hidden'}. You can switch it on once the first import is accepted and the independent review is recorded${reviewed ? ' (recorded)' : ' (not yet recorded)'}. Figures stay greyed out until 90% of the picks are linked and priced. Only you see it; plant view never does.`}),
      el('div', {class: 'toolbar'}, sw, am)),
    card('History', 'The latest 40 changes; nothing in the masters is ever erased', table(['When', 'What', 'Detail', 'From', 'By'], hrows))]);
  collapseTables(box);
}
// The fabric app's on-screen name from a held row (name + reed space rounded + " (RFD)"), for records not in the masters.
const fxRawName = (raw) => `${raw.name || ''}${ok(+raw.reed_space_in) && raw.reed_space_in !== '' ? ' ' + Math.floor(+raw.reed_space_in + 0.5) : ''}${raw.finish === 'RFD' ? ' (RFD)' : ''}`.trim();

// ================================================================ #links: style-to-fabric links
function pageLinks() {
  const [s, box] = fxPage('links', 'Each loom head group (the quality, as you grouped the looms’ style names) needs a fabric from the fabric app before its picks can be valued; one link covers every style name in the group. Suggestions come from the 4-digit codes in those names and the loom width; nothing links until you confirm it, and a name alone never suggests anything. A linked head group takes the fabric’s name as the fabric app shows it (the greige record’s, else the RFD record’s without “(RFD)”) across the app from the next hourly run, with its loom width beside it.');
  if (!box) return s;
  (async () => {
    try {
      const imp = await sbRows('fm_imports', (q) => q.select('id').limit(1));
      if (!imp.length) { box.className = ''; cardsTo(box, [el('p', {class: 'note', text: 'Links can be confirmed once the first import is accepted on Fabric masters.'})]); return; }
      await fxOneStepLoad(true);   // Round LNK: the masters, the fabrics waiting on Approvals and the snapshot, for the waiting names
      // Round F-2 (6 Dec 2026): the snapshot gives code matches; the list itself comes from the loom data (fcLinkRows), and the
      // sync's last save is shown against the last good read so a stopped sync is seen here, not only on GitHub
      const [sug, rd] = await Promise.all([
        sbRows('fm_link_suggestions', (q) => q.select('id, created_at, rows').order('id', {ascending: false}).limit(1)),
        sbRows('fabric_reads', (q) => q.select('started_at').eq('status', 'ok').order('started_at', {ascending: false}).limit(1)),
        fxSettings().catch(() => null)]);
      FXLSYNC = fcSyncLine({saved: sug[0] && sug[0].created_at, lastOk: rd[0] && rd[0].started_at, now: Date.now(), paused: fxSet.sync_paused === true, ctl: true}, fxWhen);
      drawLinks(box, sug[0] || {rows: []});
    } catch (e) { fxErr(box, e); }
  })();
  return s;
}
// The fabrics to pick from (greige, RFD), and a list of them with its ★ code matches first
function fxLinkPools() {
  const M = FX.M, today = fxToday();
  const all = Object.keys(M.fab).map(Number).filter((u) => FX.srcOf[u] && fcVal(M.fab[u], 'status', today) !== 'retired');
  const greigeAll = all.filter((u) => fcVal(M.fab[u], 'finish', today) !== 'RFD').sort((a, b) => fxName(a).localeCompare(fxName(b)));
  const rfdAll = all.filter((u) => fcVal(M.fab[u], 'finish', today) === 'RFD').sort((a, b) => fxName(a).localeCompare(fxName(b)));
  return {greigeAll, rfdAll};
}
function fxLinkSel(label, cands, pick, pool, curv) {
  const s = el('select', {'aria-label': label, style: 'max-width:260px'});
  s.append(el('option', {value: '', text: '— none —'}));
  if (cands.length) s.append(el('optgroup', {label: 'Code matches'}, cands.map((u) => el('option', {value: u, text: '★ ' + fxName(u), selected: (curv ?? pick) === u ? true : null}))));
  s.append(el('optgroup', {label: 'All'}, pool.filter((u) => !cands.includes(u)).map((u) => el('option', {value: u, text: fxName(u), selected: curv === u ? true : null}))));
  return s;
}
// One head group on one width: its link as it stands, and the form that changes it. r: its row (fcLinkRows, cur = the link in force), rows: every row, redraw: draws what holds it again. MB13A: its own function, so Fix can open the form of one name
function fxLinkRow(r, rows, redraw, {greigeAll, rfdAll} = fxLinkPools()) {
  const M = FX.M, today = fxToday(), sel = fxLinkSel;
  const cur = r.cur && r.cur.value, root = fcHgName(r.style), isHg = fcIsHg(r.style);
  // 12 Nov 2026: the head group is called by its linked fabric's name; the link stays saved under its Style-map name (root)
  const name = isHg ? fxHgNow(root, r.width, r.name) : root;
  const applied = ((D && D.hg_names) || []).find((x) => x.root === root && String(x.width) === String(r.width));
  const want = cur ? (cur.greige != null ? cur.greige : cur.rfd) : null;
  const next = isHg && want != null && (!applied || +applied.uid !== +want) ? fxHgNext(cur) : null;   // linked, not yet renamed
  const grp = isHg ? (hgGroups()[String(r.width) + '|' + name] || []) : [], mates = grp.filter((x) => x !== root);   // merged under one name
  const other = isHg ? rows.find((o) => o.style === r.style && o.width !== r.width) : null;   // the same head group on the other loom width
  const g = sel('Greige fabric for ' + name, r.greige || [], r.pick_greige, greigeAll, cur ? cur.greige : undefined);
  const f = sel('RFD fabric for ' + name, r.rfd || [], r.pick_rfd, rfdAll, cur ? cur.rfd : undefined);
  const d = fxDateIn(cur ? r.cur.eff_from : (r.first && r.first < FX_START ? r.first : FX_START), 'Links from');
  const m = el('span', {class: 'meta'});
  // the link's default basis for "As sold" rides in its note as JSON (R1, 11 Nov 2026) and is carried into every later row
  const noteOf = (basis) => basis ? JSON.stringify({basis}) : null;
  const save = (gu, ru, mode, both) => async () => {
    if (gu == null && ru == null && !confirm(`Mark ${name} on ${r.width} cm as not a fabric to value? Its picks stay out of the analysis and are counted as a gap.`)) return;
    m.className = 'meta'; m.textContent = 'Saving…';
    try {
      for (const w of both && other ? [r.width, other.width] : [r.width]) await fxRpc('fm_link_style', {p_style: r.style, p_width: w, p_greige: gu, p_rfd: ru, p_eff: d.value || null, p_mode: mode, p_note: noteOf(cur && cur.basis)});
      m.textContent = 'Linked.'; await fxLoad(true); redraw();
    } catch (e) { m.className = 'err'; m.textContent = saveFail(e, 'link', ''); }
  };
  // one tap sets which record "As sold" values this link on: a correction row with the same fabrics and the new note
  const def = cur ? fcLinkDefault(cur) : null;
  const setBasis = (v) => async () => {
    if (v === def) return;
    m.className = 'meta'; m.textContent = 'Saving…';
    try { await fxRpc('fm_link_style', {p_style: r.style, p_width: r.width, p_greige: cur.greige, p_rfd: cur.rfd, p_eff: r.cur.eff_from, p_mode: 'correction', p_note: noteOf(v)}); m.textContent = `As sold on ${v}.`; await fxLoad(true); redraw(); }
    catch (e) { m.className = 'err'; m.textContent = saveFail(e, 'save', ''); }
  };
  const basisSeg = cur && (cur.greige != null || cur.rfd != null) ? el('div', {class: 'toolbar', style: 'margin:6px 0 0'}, el('label', {text: 'As sold on'}),
    el('div', {class: 'seg', role: 'group', 'aria-label': 'As sold basis for ' + name}, ['Greige', 'RFD'].map((v) => el('button', {type: 'button', 'aria-pressed': def === v ? 'true' : 'false', text: v,
      disabled: (v === 'Greige' ? cur.greige == null : cur.rfd == null) ? true : null, title: (v === 'Greige' ? cur.greige == null : cur.rfd == null) ? `No ${v} record linked` : `Value this head group on its ${v} record in the As sold view`, onclick: setBasis(v)}))),
    el('span', {class: 'note', text: cur.basis ? 'set by you' : 'default: greige where linked, else RFD'})) : null;
  const num = (s) => s.value === '' ? null : +s.value;
  const ww = el('div', {class: 'err fx-width', role: 'status'}), both = !cur && other && !other.cur, wpaint = () => { const t2 = both ? fxWidthWarn([num(g), num(f)], other.width, isHg ? fxHgNow(root, other.width, other.name) : root) : '', t = [fxWidthWarn([num(g), num(f)], r.width, name), t2 ? `If confirmed for ${other.width} cm too: ${t2}` : ''].filter(Boolean).join(' '); ww.textContent = t ? `${t} You can still save it.` : ''; ww.hidden = !t; };   // width rule
  g.addEventListener('change', wpaint); f.addEventListener('change', wpaint); wpaint();
  return el('div', {class: 'req', style: 'padding:10px 0;border-top:1px solid var(--line)'},
    el('div', {}, el('b', {text: name}), wTag(r.width), ' ', isHg ? el('span', {class: 'pill muted', text: 'head group'}) : null, ' ',
      r.fresh ? el('span', {class: 'pill warn', text: 'new on the looms'}) : null, ' ',
      el('span', {class: 'note', text: `${r.loomdays} loom-day${r.loomdays === 1 ? '' : 's'}${r.fresh ? ' in the loom data' : ''} · ${f2((r.fpicks || 0) / FC_PICKS_PER_INCH / 1e5)} lakh picks · ${dfmt(r.first)} to ${dfmt(r.last)}`})),
    r.fresh ? el('div', {class: 'note', text: `Not in the suggestions the sync last saved, so it has no ★ code matches yet; its picks are valued once a fabric read has copied its loom-days. Next: pick its fabric below and confirm, or wait for the next fabric read for its code matches.`}) : null,
    isHg && name !== root ? el('div', {class: 'note', text: `Style-map name: ${root}`}) : null,
    mates.length ? el('div', {}, el('span', {class: 'pill info', style: 'white-space:normal', text: `One head group with ${mates.join(', ')} on ${r.width} cm${grp[0] === root ? '; its targets and switches are used' : `; targets and switches from ${grp[0]}`}. Each keeps its own link.`})) : null,
    next ? el('div', {}, el('span', {class: 'pill info', style: 'white-space:normal', text: `Takes the name ${next} on the next hourly run`})) : null,
    isHg && (r.styles || []).length ? fxNamesCovered(r, name, root, sel, greigeAll, rfdAll, redraw) : null,
    isHg && !cur && r.direct_all ? el('div', {}, el('span', {class: 'pill info', style: 'white-space:normal', text: `Valued through its names' direct links (${r.direct} of ${r.pagedays} loom-day${r.pagedays === 1 ? '' : 's'} in the loom data)`})) : null,
    cur ? el('div', {class: 'note', text: `Linked from ${dfmt(r.cur.eff_from)}: greige ${fxName(cur.greige)}, RFD ${fxName(cur.rfd)}${cur.greige == null && cur.rfd == null ? ' (not valued)' : ''}`}) : null,
    // Round GL2 (design 3.4): a head group with no link, priced for now on its open sure guess: "<fabric> (guessed)"
    !cur && isHg ? (() => { const gg = fxGuessOfSlot(r.style, r.width); return gg ? el('div', {class: 'note'}, `Valued for now as ${fxGuessFab(gg)} from ${dfmt(gg.first_day)} `, el('span', {class: 'gtag', text: 'guessed'}), '. Next: approve or fix it in Guessed links on Actions, or link it here.') : null; })() : null,
    basisSeg,
    (() => { const tw = cur && fcTwinCheck(M, cur, today); return tw ? el('div', {}, el('span', {class: 'pill bad', text: `The greige price ₹${tw.greige} is above the RFD price ₹${tw.rfd}: one is probably on the wrong basis (case 35)`, style: 'white-space:normal'})) : null; })(),
    (r.why || []).length ? el('div', {class: 'note', text: (r.why || []).join(' · ')}) : null,
    el('div', {class: 'toolbar', style: 'margin-top:8px;flex-wrap:wrap'}, el('label', {text: 'Greige'}), g, el('label', {text: 'RFD'}), f, el('label', {text: 'from'}), d,
      el('button', {type: 'button', class: 'primary', text: cur ? 'Change from this date' : 'Confirm', onclick: () => save(num(g), num(f), 'new')()}),
      !cur && other && !other.cur ? el('button', {type: 'button', class: 'primary', text: `Confirm for ${r.width} and ${other.width} cm`, title: 'The same fabric on both loom widths', onclick: () => save(num(g), num(f), 'new', true)()}) : null,
      cur ? el('button', {type: 'button', class: 'ghost', text: 'Correct the link', title: 'Replace the current link for its whole period', onclick: () => save(num(g), num(f), 'correction')()}) : null,
      el('button', {type: 'button', class: 'ghost', text: 'Not a fabric to value', onclick: () => save(null, null, cur ? 'new' : 'new')()}),
      cur ? el('button', {type: 'button', class: 'ghost', text: 'Undo this link', onclick: async () => { if (!confirm('Undo this link? It is kept in history; the style becomes unlinked for that period.')) return; try { await fxRpc('fm_unlink', {p_link: r.cur.id}); await fxLoad(true); redraw(); } catch (e) { m.className = 'err'; m.textContent = saveFail(e, 'undo', ''); } }}) : null, m),
    ww);
}
// The rows of Head-group links with the link in force now: every name the loom data the page holds has, and the snapshot's (sug: the sync's last suggestions)
const fxLinkRowsNow = (sug) => fcLinkRows((D && D.loomdays) || [], sug || [], FX.M).map((r) => Object.assign(r, {cur: fcInForce(FX.M.links[r.style + '|' + r.width], '9999-12-31')}));
function drawLinks(box, sug) {
  const rows = fxLinkRowsNow(sug.rows), P = fxLinkPools(), {greigeAll, rfdAll} = P, sel = fxLinkSel;
  const unlinked = rows.filter((r) => !r.cur && !r.direct_all);   // Round LNK: a row whose loom-days are all valued by direct links is not waiting
  const at = box.to ? box.shown || 'all' : FXLINKS, shown = at === 'all' ? rows : unlinked;   // MB13A: Fix opens on every head group, and keeps its own pick
  const items = shown.map((r) => fxLinkRow(r, rows, () => drawLinks(box, sug), P));
  const seg = el('div', {class: 'seg', role: 'group', 'aria-label': 'Styles shown'}, [['unlinked', `Unlinked (${unlinked.length})`], ['all', `All (${rows.length})`]].map(([v, t]) =>
    el('button', {type: 'button', 'aria-pressed': at === v ? 'true' : 'false', text: t, onclick: () => { if (box.to) box.shown = v; else FXLINKS = v; drawLinks(box, sug); }})));
  box.className = 'fxpage';   // 18 Nov 2026: cards keep the page's 16 px gap
  const sy = FXLSYNC || {k: 'none', text: ''};
  cardsTo(box, [fxWaitingCard(() => drawLinks(box, sug)), fxSplitCard(() => drawLinks(box, sug)), fxGuessReport(), card('Head-group links', `Listed from the loom data the page holds · one greige and one RFD fabric per head group and loom width (case 18). ★ marks a fabric carrying a code from the group's style names.`,
    sy.text ? el('p', {class: 'note', id: 'links-sync'}, sy.k === 'behind' ? el('span', {class: 'pill bad', text: 'sync behind'}) : sy.k === 'paused' ? el('span', {class: 'pill muted', text: 'sync paused'}) : null, sy.k === 'behind' || sy.k === 'paused' ? ' ' : null, sy.text) : null,
    el('div', {class: 'toolbar'}, seg), items.length ? el('div', {}, items) : el('div', {class: 'empty', text: at === 'unlinked' ? 'Every head group the looms ran is linked.' : 'No head groups yet: they come from the loom data. Next: they are listed once the looms have run a head group set on the Style map.'})),
    fxDirectCard(sel, greigeAll, rfdAll, () => drawLinks(box, sug))]);   // Round GL2: the Guessed links report (null while the switch is Off)
}
// Round LNK: "Names waiting for a fabric (n)", the first card on Head-group links: the names Needs a head group lists (from the
// loom files), each linked to its fabric in one step (assignRow, pages-looms.js)
function fxWaitingCard(redraw) {
  const un = ((D && D.unassigned) || []).filter((u) => !u.costing);
  // WD1: the saved ones wait in the same folded block as on Actions
  const rows = typeof assignRow === 'function' ? un.filter((u) => !asSaved(u)).map((u) => assignRow(u, {redraw})) : [], done = un.filter(asSaved), last = flashShow('as-last', el('div', {class: 'meta', role: 'status'}));
  return card(`Names waiting for a fabric (${un.length})`, 'New names from the loom files: pick each one\'s fabric as the fabric app shows it, for the loom width it ran on, then Save. The app puts it with the head group that carries that fabric, else makes one named after the fabric.',
    un.length ? el('div', {class: 'assign'}, rows.map((R) => R.node), rows.length ? null : el('p', {class: 'note asall', text: 'All saved. They apply on the next daily run, or press Reload data on Actions.'}), last.textContent ? last : null, assignSaved(done, redraw))
      : el('div', {class: 'empty', text: 'No name is waiting. New names from the loom files show here and under Waiting for you.'}));
}
// Round WD1 (Divyam, 24 Dec 2026; spec 2026-12-24_weft-drilldowns-and-loom-dashboard-plan.md section 2): "Head groups holding two qualities (n)", drawn only
// while there is one (the Admin's screen). Another reed space is another quality; fcSplits (fabric_calc.js) lists each such head group and what one press
// writes: the answers of the leaving width's names, the new head group's link from the old link's own date, then the old link undone. The press is his alone.
const fxSplitRows = () => fcSplits({M: FX.M, today: fxToday(), loomdays: (D && D.loomdays) || [], all: FX.loomdays, hg_names: D.hg_names, hg_merged: D.hg_merged, head_groups: D.head_groups, pending: assigned, overrides: D.loom_overrides,
  targets: TG_RAW || {}, single: [...(SINGLE_RAW || [])]});
async function fxSplitWrite(R) {
  const W = R.writes, w = R.leave.width, link = (l) => fxRpc('fm_link_style', {p_style: l.style, p_width: l.width, p_greige: l.greige, p_rfd: l.rfd, p_eff: l.eff_from, p_mode: 'new', p_note: l.basis ? JSON.stringify({basis: l.basis}) : null});
  for (const a of W.answers) await fxOsWrite(a.style, {answer: a, links: [], unlink: []});
  for (const t of W.targets) { await db.collection('targets').doc(tgtId(w, t.hg)).set(Object.assign({}, t, {at: new Date().toISOString()})); if (TG_RAW) TG_RAW[key(w, t.hg)] = t; }
  for (const h of W.single) { await db.collection('targets').doc(pannaId(w, h)).set({width: w, hg: h}); if (SINGLE_RAW) SINGLE_RAW.add(h); }
  for (const l of W.links) await link(l);
  for (const l of W.close) await link(l);
  for (const k of W.unlink) await fxRpc('fm_unlink', {p_link: k});
}
function fxSplitCard(redraw) {
  const rows = fxSplitRows(), last = flashShow('split', el('p', {class: 'meta', role: 'status'}));
  if (!rows.length && !last.textContent) return null;
  const loomsTxt = (n, s) => `loom${n.looms.length === 1 ? '' : 's'} ${n.looms.join(', ')} (${s.shown})`;
  const items = rows.map((R) => {
    const m = el('span', {class: 'meta'}), S = R.leave, sideRow = (s) => el('div', {class: 'note'}, el('b', {text: s.shown}), wTag(s.width), ' ', s.names.length ? s.names.map((n) => `${n.name}: ${loomsTxt(n, s)}`).join(' · ') : 'no name on the looms in the loom data');
    const go = async () => {
      const W = R.writes, n = S.names.length;
      if (!confirm([`Make ${S.shown} on ${S.width} cm its own quality, apart from ${R.root}?`, '',
        `Moves: ${n ? S.names.map((x) => `${x.name} (${x.looms.length} loom${x.looms.length === 1 ? '' : 's'})`).join(', ') : 'no name (none ran in the loom data)'}, to ${R.is_new ? 'a new head group' : 'the head group'} ${R.to}.`,
        `${R.to} is linked to ${S.shown} on ${S.width} cm from ${dfmt(R.leave.from || (W.links[0] || {}).eff_from || '')}; ${R.root} keeps ${R.keep.shown} on ${R.keep.width} cm and ${R.older ? `its ${S.width} cm link ends on ${dfmt(R.older)}` : `its ${S.width} cm link is undone (kept in history)`}.`,
        W.targets.length || W.single.length ? `The targets saved for ${S.shown} on ${S.width} cm go with it.` : null,
        'Folding %, folded cost per pick and Production check of both qualities are worked again, past days too.',
        `Until the next daily run its looms on ${S.width} cm show as not linked: press Reload data${TAB === 'fix' ? '' : ' on Actions'} straight after.`].filter((x) => x != null).join('\n'))) return;
      btn.disabled = true; m.className = 'meta'; m.textContent = 'Saving…';
      await holdState(async () => {
        try { await fxSplitWrite(R); flashSet('split', 'saved', `Saved: ${S.shown} on ${S.width} cm is its own quality from the next daily run. Next: press Reload data; until it has run, its looms show as not linked.`); }
        catch (e) { flashSet('split', 'err', saveFail(e, 'save', '') + ` Press Make ${S.shown} its own quality again: it writes only what is missing.`); }
        await fxOneStepLoad(true).catch(() => {});
      });
      redraw();
    };
    const btn = el('button', {type: 'button', class: 'primary', text: `Make ${S.shown} its own quality`, disabled: !db, onclick: go});
    return el('div', {class: 'splitrow'}, el('div', {}, el('b', {text: R.root}), ' ', el('span', {class: 'note', text: `holds ${fcSidesTxt(R)}`})), sideRow(R.keep), sideRow(S),
      R.ok ? el('div', {class: 'toolbar'}, btn, m) : el('p', {class: 'note', style: 'margin:0'}, el('span', {class: 'pill warn', text: 'not offered'}), ` ${R.why}. ${R.next}.`));
  });
  const c = card(`Head groups holding two qualities (${rows.length})`, 'Another reed space is another quality. A head group linked to one fabric on 190 cm and another on 280 cm mixes the two in the folding %, Folded cost per pick by quality on All widths and Production check.',
    last.textContent ? last : null, ...items, last.textContent ? reloadBox() : null);
  c.id = 'links-split';
  return c;
}
// Round LNK (design section 5): the style names a head group covers, each with "Value as another fabric…": a direct link
// ('nm:' + its Style-map key) that values that name as another fabric from a date; the name keeps its head group
const FXNM_OPEN = new Set();
function fxNamesCovered(r, name, root, sel, greigeAll, rfdAll, redraw) {
  const M = FX.M;
  return el('div', {class: 'note'}, 'Style names it covers: ', r.styles.flatMap((st, i) => {
    const k = FC_NM + fcStyleKey(st), key = k + '|' + r.width, have = fcInForce(M.links[key], '9999-12-31'), open = FXNM_OPEN.has(key);
    const tog = el('button', {type: 'button', class: 'link', text: have ? 'linked directly' : 'Value as another fabric…', title: have ? 'See Names linked directly below' : `Value ${st} as another fabric from a date; it stays in ${name}`,
      onclick: () => { if (have) { const c = document.getElementById('links-direct'); if (c) c.scrollIntoView({block: 'start'}); return; } if (open) FXNM_OPEN.delete(key); else FXNM_OPEN.add(key); redraw(); }});
    const parts = [i ? ', ' : '', st, ' (', tog, ')'];
    if (!open || have) return parts;
    const g = sel('Greige fabric for ' + st, [], null, greigeAll), f = sel('RFD fabric for ' + st, [], null, rfdAll);
    const d = fxDateIn(fxToday(), 'Valued as another fabric from'), m = el('span', {class: 'meta'});
    const ww = el('div', {class: 'err fx-width', role: 'status', hidden: true}), wpaint = () => { const t = fxWidthWarn([g.value === '' ? null : +g.value, f.value === '' ? null : +f.value], r.width, name); ww.textContent = t ? `${t} You can still save it.` : ''; ww.hidden = !t; };   // width rule, a name linked directly
    g.addEventListener('change', wpaint); f.addEventListener('change', wpaint);
    const go = async () => {
      const gu = g.value === '' ? null : +g.value, ru = f.value === '' ? null : +f.value;
      if (gu == null && ru == null) { m.className = 'err'; m.textContent = 'Pick its greige or RFD fabric first.'; return; }
      m.className = 'meta'; m.textContent = 'Saving…';
      try { await fxRpc('fm_link_style', {p_style: k, p_width: r.width, p_greige: gu, p_rfd: ru, p_eff: d.value || null, p_mode: 'new', p_note: null}); FXNM_OPEN.delete(key); await fxOneStepLoad(true); redraw(); }
      catch (e) { m.className = 'err'; m.textContent = saveFail(e, 'link', ''); }
    };
    return parts.concat([el('div', {class: 'req', style: 'margin:6px 0;padding:8px;border:1px solid var(--line);border-radius:9px'},
      el('div', {class: 'note', text: `Values ${st} on ${r.width} cm as the fabric picked here from the date, before its head group's link. Its head group stays ${name}. If this is a different quality, ask the plant to set a new style text on the panels, or add a loom override on Data health.`}),
      el('div', {class: 'toolbar', style: 'margin-top:6px;flex-wrap:wrap'}, el('label', {text: 'Greige'}), g, el('label', {text: 'RFD'}), f, el('label', {text: 'from'}), d,
        el('button', {type: 'button', class: 'primary', text: 'Save the direct link', onclick: go}),
        el('button', {type: 'button', class: 'ghost', text: 'Cancel', onclick: () => { FXNM_OPEN.delete(key); redraw(); }}), m), ww)]);
  }));
}
// Round LNK: "Names linked directly (n)": each direct link now, its head group and that group's fabric, the disagreement
// (data issue F7 says the same), and Change from this date, Correct, Undo
function fxDirectCard(sel, greigeAll, rfdAll, redraw) {
  const M = FX.M, today = fxToday(), rows = fcDirectRows(M, (D && D.loomdays) || [], today);
  const fab = (v) => !v ? '—' : v.greige == null && v.rfd == null ? 'not a fabric to value' : [v.greige != null ? fxName(v.greige) : null, v.rfd != null ? fxName(v.rfd) : null].filter(Boolean).join(' and ');
  const items = rows.map((x) => {
    const v = x.link.value, gname = x.hg0 ? fxHgNow(x.hg0, x.width, x.hg || x.hg0) : null, m = el('span', {class: 'meta'});
    const g = sel('Greige fabric for ' + x.name, [], null, greigeAll, v.greige), f = sel('RFD fabric for ' + x.name, [], null, rfdAll, v.rfd);
    const d = fxDateIn(x.link.eff_from, 'Direct link from');
    const num = (s) => s.value === '' ? null : +s.value;
    const ww = el('div', {class: 'err fx-width', role: 'status'}), wpaint = () => { const t = fxWidthWarn([num(g), num(f)], x.width, gname || x.name); ww.textContent = t ? `${t} You can still save it.` : ''; ww.hidden = !t; };   // width rule
    g.addEventListener('change', wpaint); f.addEventListener('change', wpaint); wpaint();
    const put = (mode) => async () => {
      m.className = 'meta'; m.textContent = 'Saving…';
      try { await fxRpc('fm_link_style', {p_style: x.style, p_width: x.width, p_greige: num(g), p_rfd: num(f), p_eff: d.value || null, p_mode: mode, p_note: null}); await fxOneStepLoad(true); redraw(); }
      catch (e) { m.className = 'err'; m.textContent = saveFail(e, 'link', ''); }
    };
    const undo = async () => {
      if (!confirm(`Undo the direct link of ${x.name} on ${x.width} cm? It is kept in history; the name is valued by its head group's link again.`)) return;
      try { await fxRpc('fm_unlink', {p_link: x.link.id}); await fxOneStepLoad(true); redraw(); } catch (e) { m.className = 'err'; m.textContent = saveFail(e, 'undo', ''); }
    };
    return el('div', {class: 'req', style: 'padding:10px 0;border-top:1px solid var(--line)'},
      el('div', {}, el('b', {text: x.name}), wTag(x.width), ' ', el('span', {class: 'note', text: `valued as ${fab(v)} from ${dfmt(x.link.eff_from)}`})),
      el('div', {class: 'note', text: gname ? `Head group ${gname}${x.group ? `, linked to ${fab(x.group.value)}` : ', not linked'}` : 'Not on the looms in the loom data the page holds: no head group to compare with'}),
      x.differs ? el('div', {}, el('span', {class: 'pill warn', style: 'white-space:normal', text: `${x.name} is in ${gname} (linked to ${fab(x.group.value)} on ${x.width} cm); its looms are valued as ${fab(v)} from ${dfmt(x.link.eff_from)}`})) : null,
      x.differs ? el('div', {class: 'note', text: `Next: undo the direct link if the name is the head group's fabric after all, or correct the head group's link above if ${fab(x.group.value)} is wrong for the whole group.`}) : null,
      el('div', {class: 'toolbar', style: 'margin-top:8px;flex-wrap:wrap'}, el('label', {text: 'Greige'}), g, el('label', {text: 'RFD'}), f, el('label', {text: 'from'}), d,
        el('button', {type: 'button', class: 'primary', text: 'Change from this date', onclick: put('new')}),
        el('button', {type: 'button', class: 'ghost', text: 'Correct', title: 'Replace the direct link for its whole period', onclick: put('correction')}),
        el('button', {type: 'button', class: 'ghost', text: 'Undo', onclick: undo}), m), ww);
  });
  const c = card(`Names linked directly (${rows.length})`, 'A name valued as another fabric than its head group\'s, from a date. It keeps its head group for benchmarks, targets and the folding %.',
    items.length ? el('div', {}, items) : el('div', {class: 'empty', text: 'No name is linked directly. "Value as another fabric…" beside a name under a head group makes one.'}));
  c.id = 'links-direct';
  return c;
}

// The name a head group carries now (the pipeline's, from the data) and the one its current link gives it on the next run.
const fxHgNow = (root, w, fallback) => { const n = ((D && D.hg_names) || []).find((x) => x.root === root && String(x.width) === String(w)); return n ? n.name : (fallback || root); };
const fxHgNext = (v) => v && v.greige != null ? fxName(v.greige) : v && v.rfd != null ? fxName(v.rfd).replace(/\s*\(RFD\)\s*/i, ' ').replace(/\s+/g, ' ').trim() : null;

// ================================================================ Round LNK (B chain, 21 Dec 2026): one-step linking
// Design claude/2026-12-21_one-step-linking-design.md (docs branch). On Needs a head group (Actions) and Names waiting
// for a fabric (Head-group links), the Admin picks a new name's fabric as the fabric app shows it, for each loom width it ran
// on, and presses Save once. fcOneStep (fabric_calc.js) picks the head group and the writes: the head-group answer
// (assignments, as the picker writes it) and, only where that group has no link on the width, its link (fm_link_style 'hg:').
let FXWAIT = null;   // {at: FX.at, rows: the fabrics waiting on Approvals (pending new_fabric requests), snap: the latest suggestions' rows}
const FXOS_OLD = new Set();   // names switched to "No fabric yet" (today's head group picker), kept across redraws
const FXOS_DRAFT = new Map();   // a name's picks not yet saved ({pick: {width: uid}, noTwin: {width: true}, from, newq}), kept across redraws
const fxOneStepReady = () => !!FX && !!FXWAIT && FXWAIT.at === FX.at;
const fxOneStepOn = () => typeof fxIsAdmin === 'function' && fxIsAdmin() && fxOneStepReady() && !!FX.imp;
let FXOSP = null;
async function fxOneStepLoad(force) {
  if (FXOSP && !force) return FXOSP;
  const p = fxOneStepLoad0(force);
  FXOSP = p; try { return await p; } finally { if (FXOSP === p) FXOSP = null; }
}
async function fxOneStepLoad0(force) {
  const F = await fxLoad(force);
  if (!FXWAIT || FXWAIT.at !== F.at) {
    const [rq, sg] = await Promise.all([
      sbRows('fm_requests_now', (q) => q.select('id, src_id, title, payload').eq('kind', 'new_fabric').eq('status', 'pending').limit(200)).catch(() => []),
      sbRows('fm_link_suggestions', (q) => q.select('id, rows').order('id', {ascending: false}).limit(1)).catch(() => [])]);
    FXWAIT = {at: F.at, snap: (sg[0] && sg[0].rows) || [],
      rows: rq.map((r) => { const f = ((r.payload || {}).fabric || {}).fields; return {id: r.id, name: f && f.name ? fxRawName(f) : String(r.title || '').replace(/^New fabric:\s*/i, '')}; })};
  }
  return F;
}
// The fabric slots a pick fills: the record picked in its own slot, its twin (same name and reed space, the other finish) in
// the other unless cleared
function fxOsSlots(uid, noTwin) {
  if (uid == null) return {greige: null, rfd: null};
  const f = fcFabricAt(FX.M, uid, fxToday()), rfd = !!f && f.finish === 'RFD', t = noTwin ? null : fcTwin(FX.M, uid, fxToday());
  return rfd ? {greige: t, rfd: +uid} : {greige: +uid, rfd: t};
}
// The writes of one one-step Save (fcOneStep's writes): the head-group answer (assignments, as the picker writes it), then the
// head group's link where it has none on that width, then any link an earlier Save of this name made that is undone. Round
// GL2: a guess's Approve and Fix (case a, a name with no head group) write through here too.
async function fxOsWrite(style, W) {
  if (W.answer) {
    await db.collection('assignments').doc(style.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 120) || 'blank').set(Object.assign({}, W.answer, {status: 'pending', at: new Date().toISOString()}));
    assigned[style] = Object.assign({}, W.answer, {status: 'pending'});
  }
  for (const l of W.links) await fxRpc('fm_link_style', {p_style: l.style, p_width: l.width, p_greige: l.greige, p_rfd: l.rfd, p_eff: l.eff_from, p_mode: 'new', p_note: null});
  for (const k of W.unlink) await fxRpc('fm_unlink', {p_link: k});
}
// One name's one-step row: {ctl (the Fabric lists, twin lines, from date and the outcome line), act (Save, No fabric yet),
// msg, save}. o: {redraw, toOld}.
function fxOneStepRow(u, o) {
  const M = FX.M, today = fxToday(), id = 'os-' + u.style.replace(/[^A-Za-z0-9]/g, '_').slice(0, 60);
  const ws = u.costing ? [''] : [...new Set((u.looms || []).map((l) => String(((D.machine || {})[l] || {}).width || '')).filter(Boolean))].sort();
  const dr = FXOS_DRAFT.get(u.style) || {pick: {}, noTwin: {}, from: null, newq: false};
  FXOS_DRAFT.set(u.style, dr);
  const msg = el('div', {class: 'meta'}), out = el('div', {class: 'note os-out'});
  const prev = assigned[u.style];
  if (prev) { msg.className = 'saved'; msg.textContent = `Saved as ${asSavedAs(u)}. Applies on the next daily run, or press Reload data.`; }
  flashShow('os:' + u.style, msg);
  const waiting = (FXWAIT && FXWAIT.rows) || [];
  const lists = ws.map((w) => {
    const sel = el('select', {'aria-label': `Fabric for ${u.style}${w ? ` on ${w} cm` : ''}`, class: 'os-fab'}, el('option', {value: '', text: 'Choose its fabric…'}));
    if (u.costing) {   // design 6.8: only fabrics a head group carries now, each with its group
      const by = new Map(), nw = asWidths(u), onW = new Set();   // MB2: nw = the widths the name ran on (the READING sheet); the fabrics a head group carries on them come first
      for (const c of fcCarried(M, today)) { (by.get(c.uid) || by.set(c.uid, new Set()).get(c.uid)).add(`${fxHgNow(c.root, c.width)} · ${c.width}`); if (nw.includes(String(c.width))) onW.add(c.uid); }
      const all = fcFabricList(M, u.style, '', today, FX.srcOf), yes0 = all.filter((f) => by.has(f.uid)), same = nw.length ? yes0.filter((f) => onW.has(f.uid)) : [], yes = yes0.filter((f) => !same.includes(f)), no = all.filter((f) => !by.has(f.uid));
      if (same.length) sel.append(el('optgroup', {label: `Carried by a head group on ${nw.join(' + ')} cm`}, same.map((f) => el('option', {value: f.uid, text: `${f.label} · ${[...by.get(f.uid)].join(', ')}`}))));
      if (yes.length) sel.append(el('optgroup', {label: same.length ? 'Carried on another width' : 'Carried by a head group'}, yes.map((f) => el('option', {value: f.uid, text: `${f.label} · ${[...by.get(f.uid)].join(', ')}`}))));
      if (no.length) sel.append(el('optgroup', {label: 'No loom has run it yet'}, no.map((f) => el('option', {value: f.uid, disabled: true, text: `${f.label} · no loom has run it yet`}))));
    } else {
      const all = fcFabricList(M, u.style, w, today, FX.srcOf), st = all.filter((f) => f.star), rest = all.filter((f) => !f.star);
      if (st.length) sel.append(el('optgroup', {label: 'Code matches'}, st.map((f) => el('option', {value: f.uid, text: '★ ' + f.label}))));
      sel.append(el('optgroup', {label: 'All'}, rest.map((f) => el('option', {value: f.uid, text: f.label}))));
    }
    if (waiting.length) sel.append(el('optgroup', {label: 'Waiting on Approvals'}, waiting.map((x) => el('option', {value: 'w' + x.id, disabled: true, text: `${x.name} · waiting on Approvals`}))));
    sel.value = dr.pick[w] != null ? String(dr.pick[w]) : '';
    if (sel.value === '' && dr.pick[w] != null) delete dr.pick[w];   // a draft pick no longer listed (retired since)
    const twin = el('div', {class: 'note os-twin'});
    sel.addEventListener('change', () => { if (sel.value) dr.pick[w] = +sel.value; else delete dr.pick[w]; delete dr.noTwin[w]; FLASH.delete('os:' + u.style); paint(); });
    return {w, sel, twin};
  });
  const from = fxDateIn(dr.from || (u.first && u.first < FX_START ? u.first : FX_START), 'Links from');
  from.addEventListener('change', () => { dr.from = from.value || null; paint(); });
  const qsel = el('select', {'aria-label': 'Quality for ' + u.style, class: 'os-fab', hidden: true});
  qsel.addEventListener('change', () => { dr.newq = qsel.value === 'new'; paint(); });
  const btn = el('button', {class: 'primary', type: 'button', text: 'Save', disabled: true});
  const calc = () => fcOneStep({M, name: u.style, widths: u.costing ? [] : ws, pick: dr.pick, slots: Object.fromEntries(ws.map((w) => [w, fxOsSlots(dr.pick[w], dr.noTwin[w])])),
    first: u.first, today, from: from.value || null, loomdays: (D && D.loomdays) || [], snap: (FXWAIT && FXWAIT.snap) || [], hg_names: D.hg_names, hg_merged: D.hg_merged,
    head_groups: D.head_groups, pending: assigned, quality: !dr.newq});
  const picked = () => ws.some((w) => dr.pick[w] != null);
  function paint() {
    for (const L of lists) {
      L.twin.replaceChildren();
      const p = dr.pick[L.w]; if (p == null || u.costing) continue;
      const f = fcFabricAt(M, p, today), t = fcTwin(M, p, today), other = f && f.finish === 'RFD' ? 'greige' : 'RFD';
      if (t == null) continue;
      L.twin.append(dr.noTwin[L.w]
        ? el('span', {}, `Its ${other} record is left empty. `, el('button', {type: 'button', class: 'link', text: `Use ${fxName(t)}`, onclick: () => { delete dr.noTwin[L.w]; paint(); }}))
        : el('span', {}, `and its ${other} record: ${fxName(t)} `, el('button', {type: 'button', class: 'link', 'aria-label': `Leave the ${other} record empty`, title: `Leave the ${other} record empty`, text: '✕', onclick: () => { dr.noTwin[L.w] = true; paint(); }})));
    }
    if (!picked()) { out.className = 'note os-out'; out.textContent = ''; qsel.hidden = true; btn.disabled = true; return; }
    const r = calc();
    qsel.hidden = !(r.ok && r.alt);
    if (r.ok && r.alt) qsel.replaceChildren(el('option', {value: 'same', selected: dr.newq ? null : true, text: `Same quality as ${r.alt.shown} on ${r.alt.width} cm (same name in ${TAB === 'fix' ? 'Fabric Database' : 'the fabric app'})`}), el('option', {value: 'new', selected: dr.newq ? true : null, text: 'A new quality'}));
    out.className = r.ok ? 'note os-out' : 'err os-out';
    // MB2: a costing name on a width its head group does not run on is saved only by its own press, after the warning
    const w = !r.ok ? '' : u.costing ? asWarn(u, r.root, r.shown) : ws.map((x) => fxWidthWarn(Object.values(fxOsSlots(dr.pick[x], dr.noTwin[x])), x, r.is_new ? r.shown : fxHgNow(r.root, x))).filter(Boolean).join(' ');   // 29 Dec 2026: and the width rule on a loom name
    out.textContent = r.ok ? r.line + '.' + (w ? ` ${w}` : '') : `Cannot save: ${r.why}. ${r.next}.`; if (w) out.className = 'err os-out';
    btn.textContent = w ? 'Save anyway' : 'Save'; btn.disabled = !db || !r.ok;
  }
  const save = async (onlyChanged) => {
    if (!picked()) return 'none';
    const r = calc();
    if (!r.ok) { msg.className = 'err'; msg.textContent = `Not saved: ${r.why}. ${r.next}.`; return 'bad'; }
    if (onlyChanged && r.writes.answer && u.costing && asWarn(u, r.root, r.shown)) { msg.className = 'err'; msg.textContent = 'Not saved with the others: read the warning, then press Save anyway on this row.'; return 'bad'; }
    const W = r.writes;
    if (!W.answer && !W.links.length && !W.unlink.length) { if (!onlyChanged) { msg.className = 'saved'; msg.textContent = 'Already saved: nothing is missing. ' + r.saved.replace(/^Saved: /, ''); } return 'same'; }
    btn.disabled = true; msg.className = 'meta'; msg.textContent = 'Saving…';
    let res = 'saved';
    await holdState(async () => {
      try {
        await fxOsWrite(u.style, W);
        if (W.links.length || W.unlink.length) await fxOneStepLoad(true);
        msg.className = 'saved'; msg.textContent = r.saved;
      } catch (e) {
        msg.className = 'err'; msg.textContent = saveFail(e, 'save', 'Save') + ' Press Save again: it writes only what is missing.'; res = 'err';
        await fxOneStepLoad(true).catch(() => {});
      }
      if (res === 'saved') { AS_CHG.delete(u.style); FLASH.delete('os:' + u.style); flashSet('as-last', 'saved', `${u.style}: ${msg.textContent}`); } else flashSet('os:' + u.style, msg.className, msg.textContent);
    });
    btn.disabled = !db;
    return res;
  };
  btn.addEventListener('click', async () => { const r = await save(false); if (r === 'saved' || (r === 'same' && AS_CHG.has(u.style))) o.done(); });   // WD1: a saved row folds away
  const old = el('button', {type: 'button', class: 'ghost', text: 'No fabric yet', title: 'Not in the fabric app yet: give it a head group as before', onclick: () => o.toOld()});
  const wnote = waiting.length ? el('div', {class: 'note'}, `${waiting.length} fabric${waiting.length === 1 ? ' is' : 's are'} waiting on Approvals: greyed in the list until approved. `,
    el('a', {href: '#approvals', text: 'Approvals ›'})) : null;
  const ctl = el('div', {class: 'os-ctl'},
    lists.map((L) => el('div', {class: 'os-w'}, ws.length > 1 || L.w ? el('label', {class: 'note', text: L.w ? `Fabric on ${L.w} cm` : 'Fabric'}) : null, L.sel, L.twin)),
    u.costing ? null : el('div', {class: 'os-w'}, el('label', {class: 'note', text: 'Links from'}), from),
    qsel, out, wnote);
  paint();
  return {ctl, act: el('div', {class: 'os-act'}, btn, old, o.cancel || null), msg, save};
}

// ================================================================ Round GL2 (B chain, 22 Dec 2026): guessed links on screen
// Design claude/2026-12-21_guessed-links-design.md (docs branch), sections 2.5 and 3. The guess store (fm_settings
// 'link_guesses', owner-only, written only by the fabric read) is read only while the app setting link_guesses_on is 1. A
// guess is never written as a link: Approve and Fix write today's links (LNK's one-step Save for a name with no head group,
// fcOneStep; the head group's own link for a group with none on that width), Not a fabric writes a "not a fabric to value"
// link; the next fabric read closes the guess from that link. Owner role: one line, no control. Plant: no money, no store.
const fxGuessOn = () => typeof appLim === 'function' && appLim('link_guesses_on') === 1;
const fxGuessStore = () => fxGuessOn() && fxIsOwner() && fxSet.link_guesses && typeof fxSet.link_guesses === 'object' ? fxSet.link_guesses : null;
const fxGuessNext = () => fxIsAdmin() ? 'Next: Guessed links on Actions.' : 'Next: nothing to do here; Divyam approves or fixes it on Actions.';
// The "guessed" tag (design 3.4) beside a figure resting on a guessed link. t: a sum with guessed (the share) and guess_ld
// (fcSum; wtGroups and wtOfRecs for a warp type, o.warp, which every role sees: no money). Pointing shows its line; a tap or
// Enter opens the line under the tag (a phone), and never opens the row or chart it sits on. o.tip: the line itself, where what rests on the link is one price and not a sum (Fix, MB13A).
function fxGuessTag(t, o) {
  o = o || {};
  const nx = o.next || fxGuessNext();
  const tip = o.tip ? o.tip : !t || !(t.guessed > 0) ? null : o.warp
    ? `Its warp type comes from a guessed link on ${t.guess_ld} loom-day${t.guess_ld === 1 ? '' : 's'} (${fcGuessPct(t.guessed)} of the picks). ${nx}` : fcGuessTip(t, nx);
  if (!tip) return null;
  const tg = el('span', {class: 'gtag', tabindex: '0', role: 'note', title: tip, 'aria-label': 'guessed. ' + tip, text: 'guessed'});
  const show = (e) => { e.stopPropagation(); e.preventDefault(); const n = tg.nextElementSibling; if (n && n.classList.contains('gtip')) { n.remove(); return; } tg.after(el('span', {class: 'gtip note', text: tip})); };
  tg.addEventListener('click', show);
  tg.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') show(e); });
  return tg;
}
// A line under a chart or a card whose figures rest partly on guessed links: the tag, then the words. rows: analysis rows.
function fxGuessLine(rows, what) {
  const G = fcGuessDays(rows); if (!G.length) return null;
  const t = fcSum(rows), list = G.length > 6 ? `${G.length} days, ${dfmt(G[0].date)} to ${dfmt(G[G.length - 1].date)}` : G.map((g) => `${dfmt(g.date)} (${fcGuessPct(g.guessed)})`).join(', ');
  return el('p', {class: 'note gline'}, fxGuessTag(t), ` ${what || 'These figures'} rest partly on guessed links: ${list}. Each day's point or bar counts them as priced. ${fxIsAdmin() ? 'Next: approve or fix them in Guessed links on Actions.' : 'Next: nothing to do; Divyam approves or fixes them on Actions.'}`);
}
const fxGuessName = (g) => fcIsHg(g.key) ? `${fxHgNow(fcHgName(g.key), g.width)} (head group)` : (g.names || []).join(', ') || g.key;
const fxGuessFab = (v) => !v ? '—' : v.greige != null && v.rfd != null ? `${fxName(v.greige)} (greige) and ${fxName(v.rfd)} (RFD)` : v.greige == null && v.rfd == null ? 'not a fabric to value' : fxName(v.greige != null ? v.greige : v.rfd);
// What the Admin has already saved for a guess, seen before the next fabric read closes it (fcGuessSaved; null = waiting).
// Every "n waiting" counts fxGuessWaiting, never the answered ones.
const fxGuessSaved = (g) => FX && FX.M ? fcGuessSaved(FX.M, g, assigned, (D && D.loomdays) || []) : null;
const fxGuessWaiting = (list) => list.filter((g) => !fxGuessSaved(g));
// What one Save writes for a guess (design 2.5): slots {greige, rfd}, the guess's own (Approve) or another fabric (Fix).
// A head group with no link on that width ('hg:<root>'): its link from the guess's first day. A name with no head group
// ('nm:<key>'): LNK's one-step Save for its first name on the guess's width (fcOneStep: the head-group answer, and the group's
// link where it has none), its other spellings joining the same head group. → fcOneStep's result, or {ok: true, saved}.
async function fxGuessWrite(g, slots) {
  const w = String(g.width), uid = slots.greige != null ? slots.greige : slots.rfd;
  if (uid == null) return {ok: false, why: 'no fabric picked', next: 'Next: pick its fabric'};
  if (!fcIsNm(g.key)) {
    await fxRpc('fm_link_style', {p_style: g.key, p_width: w, p_greige: slots.greige, p_rfd: slots.rfd, p_eff: g.first_day, p_mode: 'new', p_note: null});
    return {ok: true, saved: `Saved: ${fxHgNow(fcHgName(g.key), w)} on ${w} cm is linked to ${fxGuessFab(slots)} from ${dfmt(g.first_day)}. Its looms are valued on that link now; the guessed link closes at the next fabric read.`};
  }
  const names = [...new Set((g.names || []).filter(Boolean))];
  if (!names.length) return {ok: false, why: 'the guess names no style', next: 'Next: link the name under Needs a head group'};
  const r = fcOneStep({M: FX.M, name: names[0], widths: [w], pick: {[w]: uid}, slots: {[w]: slots}, first: g.first_day, today: fxToday(), from: g.first_day,
    loomdays: (D && D.loomdays) || [], snap: (FXWAIT && FXWAIT.snap) || [], hg_names: D.hg_names, hg_merged: D.hg_merged, head_groups: D.head_groups, pending: assigned, quality: true});
  if (!r.ok) return r;
  await fxOsWrite(names[0], r.writes);
  for (const n of names.slice(1)) if (!assigned[n] || assigned[n].head_group !== r.root) await fxOsWrite(n, {answer: {style: n, head_group: r.root, is_new: r.is_new}, links: [], unlink: []});
  return r;
}
// The one-step line a guess's Approve would give (design 3.1): "Joins …" / "Makes a new head group, shown as …", or for a head
// group its own link
function fxGuessLineOf(g) {
  const w = String(g.width);
  if (!fcIsNm(g.key)) return `Links ${fxHgNow(fcHgName(g.key), w)} on ${w} cm to it from ${dfmt(g.first_day)}`;
  const uid = g.greige != null ? g.greige : g.rfd;
  const r = fcOneStep({M: FX.M, name: (g.names || [])[0] || '', widths: [w], pick: {[w]: uid}, slots: {[w]: {greige: g.greige, rfd: g.rfd}}, first: g.first_day, today: fxToday(), from: g.first_day,
    loomdays: (D && D.loomdays) || [], snap: (FXWAIT && FXWAIT.snap) || [], hg_names: D.hg_names, hg_merged: D.hg_merged, head_groups: D.head_groups, pending: assigned, quality: true});
  return r.ok ? r.line : `Approve cannot save as it stands: ${r.why}. ${r.next}`;
}
const FXGFIX = new Map();   // a guess's Fix list open, and its pick not yet saved ({uid, noTwin}), kept across redraws
// The figures priced on one guess so far (owner): the analysis rows that rest on it (fcSum), or null while loading
function fxGuessRows(g) { const A = fxOn() ? fxAll() : null; return A ? fcSum(A.rows.filter((r) => r.guess === g.id)) : null; }
const fxGuessMeta = (g) => `${g.looms || 0} loom${g.looms === 1 ? '' : 's'} · ${dfmt(g.first_day)}${g.last_day && g.last_day !== g.first_day ? '–' + dfmt(g.last_day) : ''} · ${g.loomdays || 0} loom-day${g.loomdays === 1 ? '' : 's'} · ${f2((+g.picks || 0) / 1e5)} lakh picks`;
// Actions, at the top of the tab (design 3.1): "Guessed links: n waiting for you" (the Admin), sure guesses first (Approve,
// Fix…, Not a fabric; Approve all sure), then "Pick the fabric: n" (Not sure: the candidates as buttons, Another fabric…,
// Not a fabric). The Owner role: one line, no control. Not drawn while none is open or the switch is Off.
function fxGuessCard() {
  const store = fxGuessStore(); if (!store) return null;
  const G = fcGuessOpen(store); if (!G.n) return null;
  if (!fxIsAdmin()) {
    if (!FX && typeof fxLoad === 'function' && !FXP) fxLoad().then(() => { if (TAB === 'actions') render(); }, () => {});
    const n = fxGuessWaiting([...G.sure, ...G.ask]).length;
    return n ? el('div', {class: 'card attn', id: 'act-guess'}, el('p', {style: 'margin:0', text: `${n} guessed link${n === 1 ? ' is' : 's are'} waiting for Divyam; figures resting on them are marked guessed. Next: nothing to do here; he approves or fixes them.`})) : null;
  }
  let c = null;
  const redraw = () => { if (c && c.isConnected) c.replaceWith(fxGuessCard() || el('div')); };
  let title = 'Guessed links';   // the count waits for the masters: only then is it known which are answered
  if (!fxOneStepReady()) {
    fxOneStepLoad().then(redraw, (e) => { if (c && c.isConnected) { const x = card(title, null, el('p', {class: 'err', text: `The fabric masters could not be loaded (${sbErr(e)}). Next: press Refresh (the round-arrow icon); if it stays, see Fabric health.`})); x.id = 'act-guess'; c.replaceWith(x); c = x; } });
    c = card(title, null, fxLoading()); c.id = 'act-guess'; return c;
  }
  if (!FX.imp) { c = card(title, null, el('p', {class: 'note', text: 'Guessed links open once the first import is accepted. Next: accept it on Fabric masters.'})); c.id = 'act-guess'; return c; }
  const {todo, asks, waiting, sureRow, askRow, allBtn, allMsg} = fxGuessParts(G, redraw);
  title = `Guessed links: ${waiting.length} waiting for you`;
  // still priced on the guess: the waiting sure ones, and a name's answer not yet applied
  const priced = G.sure.filter((g) => { const s = fxGuessSaved(g); return !s || s.st === 'answered'; }).length;
  const oldest = waiting.map((g) => String(g.first_day)).sort()[0];
  c = el('div', {class: 'card attn', id: 'act-guess'}, el('div', {class: 'cardhead'}, el('h3', {text: title}),
      el('span', {class: 'note', text: [priced ? `${priced} priced on a guessed link, marked guessed on every figure` : '', asks.length ? `${asks.length} to pick` : '', oldest ? `oldest since ${dfmt(oldest)}` : ''].filter(Boolean).join(' · ')})),
    el('p', {class: 'note', style: 'margin:0 0 6px', text: 'The app\'s best guess of the fabric for each new Toyota name, from the codes and reed space in the name and the names you have linked. Nothing is saved as a link until you press a button here; a fix re-prices its looms from the first day.'}),
    allBtn || allMsg.textContent ? el('div', {class: 'toolbar'}, allBtn, allMsg) : null,
    el('div', {class: 'assign'}, G.sure.map(sureRow)),
    G.ask.length ? el('h4', {class: 'trh', text: `Pick the fabric: ${asks.length}`}) : null,
    G.ask.length ? el('div', {class: 'assign'}, G.ask.map(askRow)) : null,
    el('div', {class: 'note'}, 'Every guessed link, its evidence and the decisions of the last 90 days: ', el('a', {href: '#links', text: 'Guessed links report on Head-group links ›', onclick: (e) => { e.preventDefault(); navGoCard('links', 'Guessed links report'); }})));
  return c;
}
// What the card is made of: the guesses waiting (todo: the sure ones, asks: those to pick), a row each with its evidence and its buttons, and Approve all sure. redraw: draws what holds them again. MB13A: its own function, so Fix can open the row of one guess
function fxGuessParts(G, redraw) {
  const M = FX.M, today = fxToday(), wide = typeof matchMedia === 'function' && matchMedia('(min-width: 560px)').matches;
  const save = async (g, slots, msg) => {
    msg.className = 'meta'; msg.textContent = 'Saving…';
    let res = 'saved';
    await holdState(async () => {
      try { const r = await fxGuessWrite(g, slots); if (!r.ok) { msg.className = 'err'; msg.textContent = `Not saved: ${r.why}. ${r.next}.`; res = 'bad'; return; } FXGFIX.delete(g.id); await fxOneStepLoad(true); }
      catch (e) { msg.className = 'err'; msg.textContent = saveFail(e, 'save', 'Save') + ' Press it again: it writes only what is missing.'; res = 'err'; await fxOneStepLoad(true).catch(() => {}); }
    });
    return res;
  };
  const pin = async (g, msg) => {
    if (!confirm(`Set ${fxGuessName(g)} on ${g.width} cm as not a fabric to value from ${dfmt(g.first_day)}? Its looms stop being priced, the way a sample is. You can undo it on Head-group links.`)) return 'none';
    msg.className = 'meta'; msg.textContent = 'Saving…';
    try { await fxRpc('fm_link_style', {p_style: g.key, p_width: String(g.width), p_greige: null, p_rfd: null, p_eff: g.first_day, p_mode: 'new', p_note: 'not a fabric (from a guess)'}); await fxOneStepLoad(true); return 'saved'; }
    catch (e) { msg.className = 'err'; msg.textContent = saveFail(e, 'save', 'Not a fabric'); return 'err'; }
  };
  const doneText = (g, s) => s.st === 'pinned' ? 'Set as not a fabric to value. The guessed link closes at the next fabric read. Next: undo it on Head-group links, if that was wrong.'
    : s.st === 'moved' ? `Now in head group ${fxHgNow(s.hg, g.width)}, with no fabric link on ${g.width} cm. This guess closes at the next fabric read and one is made for the group. Next: link it on Head-group links.`
    : s.st === 'linked' ? `Saved: linked to ${fxGuessFab(s.value)}. The guessed link closes at the next fabric read. Next: nothing to do.`
    : !s.value ? `Saved under head group ${s.hg}, which has no fabric link on ${g.width} cm. Applies on the next daily run (or Reload data). Next: link it on Head-group links.`
    : `${s.value.greige === g.greige && s.value.rfd === g.rfd ? 'Approved' : 'Saved'}: ${fxGuessFab(s.value)}. Applies on the next daily run (or Reload data); until then the guessed link keeps pricing its looms. Next: nothing to do.`;
  const done = (g, s) => el('div', {class: 'row os grow gdone'}, el('div', {}, el('div', {class: 'name'}, fxGuessName(g), wTag(g.width)), el('div', {class: 'meta', text: fxGuessMeta(g)})),
    el('div', {class: 'saved', text: doneText(g, s)}));
  // the Fix list: the guess's candidates first (★), then every fabric; its twin fills the other slot unless cleared
  const fixBox = (g, msg) => {
    const w = String(g.width), F = FXGFIX.get(g.id) || {uid: null, noTwin: false};
    FXGFIX.set(g.id, F);
    const cands = [...new Set((g.candidates || []).map((x) => +x.uid).filter((u) => M.fab[u]))];
    const sel = el('select', {'aria-label': `Fabric for ${fxGuessName(g)} on ${w} cm`, class: 'os-fab'}, el('option', {value: '', text: 'Choose its fabric…'}),
      cands.length ? el('optgroup', {label: 'Its candidates'}, cands.map((u) => el('option', {value: u, text: '★ ' + fxName(u)}))) : null,
      el('optgroup', {label: 'All'}, fcFabricList(M, (g.names || []).join(' '), w, today, FX.srcOf).filter((f) => !cands.includes(f.uid)).map((f) => el('option', {value: f.uid, text: f.label}))));
    sel.value = F.uid != null ? String(F.uid) : '';
    const twin = el('div', {class: 'note os-twin'}), go = el('button', {type: 'button', class: 'primary', text: 'Save this fabric', disabled: F.uid == null});
    const paint = () => {
      twin.replaceChildren(); go.disabled = F.uid == null;
      if (F.uid == null) return;
      const f = fcFabricAt(M, F.uid, today), t = fcTwin(M, F.uid, today), other = f && f.finish === 'RFD' ? 'greige' : 'RFD';
      if (t == null) return;
      twin.append(F.noTwin ? el('span', {}, `Its ${other} record is left empty. `, el('button', {type: 'button', class: 'link', text: `Use ${fxName(t)}`, onclick: () => { F.noTwin = false; paint(); }}))
        : el('span', {}, `and its ${other} record: ${fxName(t)} `, el('button', {type: 'button', class: 'link', 'aria-label': `Leave the ${other} record empty`, title: `Leave the ${other} record empty`, text: '✕', onclick: () => { F.noTwin = true; paint(); }})));
    };
    sel.addEventListener('change', () => { F.uid = sel.value === '' ? null : +sel.value; F.noTwin = false; paint(); });
    go.addEventListener('click', async () => { go.disabled = true; if (await save(g, fxOsSlots(F.uid, F.noTwin), msg) === 'saved') redraw(); else go.disabled = false; });
    paint();
    return el('div', {class: 'os-ctl gfix'}, el('label', {class: 'note', text: `Fabric on ${w} cm, from ${dfmt(g.first_day)}`}), sel, twin,
      el('div', {class: 'os-act'}, go, el('button', {type: 'button', class: 'ghost', text: 'Cancel', onclick: () => { FXGFIX.delete(g.id); redraw(); }})));
  };
  const why = (lines, open) => (lines || []).length ? el('details', {class: 'gwhy', open: open ? true : null}, el('summary', {text: 'Why ›'}), el('ul', {class: 'gev'}, lines.map((t) => el('li', {text: t})))) : null;
  const sureRow = (g) => {
    const st = fxGuessSaved(g); if (st) return done(g, st);
    const msg = el('div', {class: 'meta'}), T = fxGuessRows(g);
    const money = T && T.priced_ld ? `Priced on it so far: sale value ${fxMoney(T.sale)}, realisation ${fxMoney(T.real)} over ${T.priced_ld} loom-day${T.priced_ld === 1 ? '' : 's'}.` : null;
    const fix = FXGFIX.has(g.id);
    return el('div', {class: 'row os grow', 'data-name': fxGuessName(g)},
      el('div', {}, el('div', {class: 'name'}, fxGuessName(g), wTag(g.width), ' ', el('span', {class: 'gtag', text: 'guessed'})), el('div', {class: 'meta', text: fxGuessMeta(g)}), money ? el('div', {class: 'note', text: money}) : null),
      el('div', {class: 'gbody'}, el('div', {}, el('b', {text: 'Guessed: '}), fxGuessFab(g)), el('div', {class: 'note', text: fxGuessLineOf(g) + '.'}), why(g.evidence, wide)),
      fix ? fixBox(g, msg) : el('div', {class: 'os-act'},
        el('button', {type: 'button', class: 'primary', text: 'Approve', onclick: async (e) => { e.currentTarget.disabled = true; if (await save(g, {greige: g.greige, rfd: g.rfd}, msg) === 'saved') redraw(); else e.currentTarget.disabled = false; }}),
        el('button', {type: 'button', class: 'ghost', text: 'Fix…', title: 'Pick another fabric: its candidates first', onclick: () => { FXGFIX.set(g.id, {uid: null, noTwin: false}); redraw(); }}),
        el('button', {type: 'button', class: 'ghost', text: 'Not a fabric', onclick: async () => { if (await pin(g, msg) === 'saved') redraw(); }})), msg);
  };
  const askRow = (g) => {
    const st = fxGuessSaved(g); if (st) return done(g, st);
    const msg = el('div', {class: 'meta'}), fix = FXGFIX.has(g.id);
    const cands = (g.candidates || []).filter((x) => M.fab[+x.uid]);
    return el('div', {class: 'row os grow', 'data-name': fxGuessName(g)},
      el('div', {}, el('div', {class: 'name'}, fxGuessName(g), wTag(g.width)), el('div', {class: 'meta', text: fxGuessMeta(g)}),
        el('div', {class: 'note', text: `Nothing priced yet: its looms are an unlinked gap${g.why ? ` (${g.why})` : ''}. Next: pick its fabric.`})),
      el('div', {class: 'gbody'}, cands.length ? cands.map((x) => el('div', {class: 'gcand'},
        el('button', {type: 'button', class: 'ghost', text: fxName(+x.uid) + (x.rfd_uid != null && M.fab[+x.rfd_uid] ? ' and its RFD record' : ''), onclick: async (e) => { e.currentTarget.disabled = true; if (await save(g, fxOsSlots(+x.uid, false), msg) === 'saved') redraw(); else e.currentTarget.disabled = false; }}),
        el('div', {class: 'note', text: (x.evidence || []).join('; ')}))) : el('p', {class: 'note', text: 'No candidate is left in the masters. Next: Another fabric…, or Not a fabric.'}),
        why(g.evidence, false)),
      fix ? fixBox(g, msg) : el('div', {class: 'os-act'},
        el('button', {type: 'button', class: 'ghost', text: 'Another fabric…', onclick: () => { FXGFIX.set(g.id, {uid: null, noTwin: false}); redraw(); }}),
        el('button', {type: 'button', class: 'ghost', text: 'Not a fabric', title: 'Not a fabric to value (a sample or trial), or not in the fabric app yet: its looms are not priced', onclick: async () => { if (await pin(g, msg) === 'saved') redraw(); }})), msg);
  };
  const todo = fxGuessWaiting(G.sure), asks = fxGuessWaiting(G.ask), waiting = [...todo, ...asks], allMsg = flashShow('act-guess-all', el('span', {class: 'meta'}));
  const allBtn = todo.length > 1 ? el('button', {type: 'button', class: 'primary', text: `Approve all sure (${todo.length})`, onclick: async () => {
    allBtn.disabled = true; allMsg.className = 'meta'; allMsg.textContent = 'Saving…';
    let n = 0, bad = 0;
    for (const g of todo) { if (await save(g, {greige: g.greige, rfd: g.rfd}, el('span')) === 'saved') n++; else bad++; }
    flashSet('act-guess-all', bad ? 'err' : 'saved', `${n} approved${bad ? ` · ${bad} could not be: press Approve on each for the reason` : ''}.`);
    redraw();
  }}) : null;
  return {todo, asks, waiting, save, sureRow, askRow, allBtn, allMsg};
}
// Daily Brief, above the brief (design 3.2): "Waiting for you: n guessed links", one line each, while any guess is open,
// whatever day the date chip shows. Fabric names once the masters are in (loading them redraws the page).
function fxGuessBrief() {
  const store = fxGuessStore(); if (!store) return null;
  const G = fcGuessOpen(store); if (!G.n) return null;
  if (!FX && typeof fxLoad === 'function' && !FXP) fxLoad().then(() => { if (TAB === 'brief' || TAB === 'daily') render(); }, () => {});
  const nw = TAB === 'daily' && tabAllowed('fix'), at = nw ? 'Fix' : 'Actions', adm = fxIsAdmin(), go = (t) => adm ? el('button', {type: 'button', class: 'link', text: t, onclick: () => nw ? npGo('fix/f-wait') : navGoCard('actions', 'Guessed links')}) : null;   // MB13A: the brief's new page opens Fix
  const fab = (g) => FX ? fxGuessFab(g) : 'its guessed fabric';
  const nm = (g) => FX ? fxGuessName(g) : (g.names || []).join(', ');
  const sure = fxGuessWaiting(G.sure), ask = fxGuessWaiting(G.ask), n = sure.length + ask.length;
  if (!n) return null;
  return el('div', {class: 'card attn brguess', id: 'brief-guess'}, el('div', {class: 'cardhead'}, el('h3', {text: `${adm ? 'Waiting for you' : 'Waiting for Divyam'}: ${n} guessed link${n === 1 ? '' : 's'}`})),
    sure.length ? el('ul', {class: 'bralso'}, sure.map((g) => el('li', {text: `${nm(g)} on ${g.width} cm → ${fab(g)}, since ${dfmt(g.first_day)}, ${g.loomdays || 0} loom-day${g.loomdays === 1 ? '' : 's'}`}))) : null,
    ask.length ? el('p', {class: 'note'}, `${ask.length} name${ask.length === 1 ? ' needs' : 's need'} ${adm ? 'you' : 'Divyam'} to pick ${ask.length === 1 ? 'its' : 'their'} fabric. `, go(`Pick on ${at} ›`)) : null,
    el('p', {class: 'note'}, adm ? go(`Approve or fix on ${at} ›`) : `Next: nothing to do here; Divyam approves or fixes them on ${at}. Figures resting on them are marked guessed in this brief and on every tab.`));
}
// Head-group links → "Guessed links report" (design 3.3), the Admin, under Names waiting for a fabric: every open guess with its
// evidence, candidates and what rests on it (owner money; the warp type it gives, marked guessed), the names no fabric could
// be guessed for (why), and the decisions of the last 90 days (approved, fixed from → to with its re-work, pinned, picked,
// withdrawn and why). New since the last read: marked "new".
const FX_GSTATE = {approved: 'approved as guessed', fixed: 'fixed', pinned: 'set as not a fabric', picked: 'picked', withdrawn: 'withdrawn'};
const FXGRW = new Map();   // the re-work of a fixed guess, by guess id, for one load of the masters and costing
// The realisation over a fixed guess's loom-days on the guessed fabric (before) and as they are now (after): the engine run
// twice over its days, the "before" with a direct link per name back to the guessed fabric from its first day (owner).
function fxGuessRework(g) {
  if (!fxOn() || !fxAll() || g.state !== 'fixed' || (g.greige == null && g.rfd == null)) return null;
  const k = g.id + '|' + FX.at + '|' + (COST && COST.at || '') + '|' + fxB();
  if (FXGRW.has(k)) return FXGRW.get(k);
  const w = String(g.width), to = g.last_day || g.first_day, names = new Set(g.names || []), root = fcIsHg(g.key) ? fcHgName(g.key) : null;
  const keys = new Set(FX.loomdays.filter((x) => x.date >= g.first_day && x.date <= to && String(x.width) === w && (root ? (x.hg0 || x.hg) === root : (x.styles || []).some((s) => names.has(s)))).map((x) => x.date + '|' + x.loom));
  const S = fxSPer(g.first_day, to), inp = Object.assign(fxInput(), {basis: FC_ASSOLD, s: S.s, from: g.first_day, to});
  const styles = new Set(); for (const x of FX.loomdays) if (keys.has(x.date + '|' + x.loom)) for (const s of x.styles || []) if (root || names.has(s)) styles.add(s);
  const M2 = fcWith(FX.M, [...styles].map((s) => ({table: 'links', uid: FC_NM + fcStyleKey(s) + '|' + w, value: {greige: g.greige, rfd: g.rfd, basis: null}, eff_from: g.first_day, mode: 'new'}))).M;
  const sum = (rows) => { const R = rows.filter((r) => keys.has(r.date + '|' + r.loom)); const t = fcSum(R); return {real: t.priced_ld ? t.real : null, ld: t.priced_ld, days: new Set(R.map((r) => r.date)).size}; };
  const v = {before: sum(fcAnalyse(Object.assign({}, inp, {M: M2}))), after: sum(fcAnalyse(inp)), n: keys.size};
  FXGRW.set(k, v);
  return v;
}
function fxGuessReport() {
  if (!fxGuessOn() || !fxIsAdmin()) return null;
  const store = fxGuessStore(), G = fcGuessOpen(store), M = FX.M, A = fxOn() ? fxAll() : null;
  const isNew = (g) => !!store && !!store.made_at && (g.made_at === store.made_at || g.changed_at === store.made_at);
  const warp = (g) => {
    const r = (D && Array.isArray(D.warp_links) ? D.warp_links : []).find((x) => x.key === 'guess:' + g.key && String(x.width) === String(g.width));
    return r ? el('div', {class: 'note'}, `Warp it gives: ${r.type ? `${r.yarn_name || '—'} · ${typeof wtName === 'function' ? wtName(r.type) : r.type}` : `not known (${r.why || 'no warp yarn'})`} `, el('span', {class: 'gtag', text: 'guessed'})) : null;
  };
  const open = (g) => {
    const T = A ? fcSum(A.rows.filter((r) => r.guess === g.id)) : null, sure = G.sure.includes(g);
    return el('div', {class: 'req grep', style: 'padding:10px 0;border-top:1px solid var(--line)', 'data-name': fxGuessName(g)},
      el('div', {}, el('b', {text: fxGuessName(g)}), wTag(g.width), ' ', el('span', {class: 'pill ' + (sure ? 'warn' : 'muted'), text: sure ? 'sure: priced, marked guessed' : 'not sure: to pick'}), isNew(g) ? el('span', {class: 'pill info', text: 'new', style: 'margin-left:6px'}) : null),
      el('div', {class: 'note', text: `${fxGuessMeta(g)} · made ${fxWhen(g.made_at)}`}),
      sure ? el('div', {}, el('b', {text: 'Guessed: '}), fxGuessFab(g)) : el('div', {class: 'note', text: g.why ? `Why it asks: ${g.why}.` : 'It asks you to pick.'}),
      (g.evidence || []).length ? el('div', {class: 'note', text: 'Evidence: ' + g.evidence.join('; ')}) : null,
      (g.candidates || []).length ? el('div', {class: 'note'}, 'Candidates weighed (up to three; each fits the loom\'s width, matches a width written in the name, and no name you linked with the same code points to another fabric):',
        el('ul', {class: 'gev'}, g.candidates.map((x) => el('li', {text: `${M.fab[+x.uid] ? fxName(+x.uid) : 'fabric ' + x.uid}: ${(x.evidence || []).join('; ') || 'shares no evidence'}`})))) : null,
      sure && T && T.priced_ld ? el('div', {class: 'note', text: `Resting on it: ${T.priced_ld} loom-day${T.priced_ld === 1 ? '' : 's'}, ${f2(T.picks / 1e5)} lakh picks; sale value ${fxMoney(T.sale)}, realisation ${fxMoney(T.real)}${T.lc_ld ? `, profit (loom cost) ${fxMoney(T.profit_lc)}` : ''}.`}) : null,
      sure ? warp(g) : null);
  };
  const dec = (g) => {
    const v = g.decided_to, rw = g.state === 'fixed' ? fxGuessRework(g) : null;
    const what = g.state === 'fixed' ? `fixed from ${fxGuessFab(g)} to ${fxGuessFab(v)}` : g.state === 'approved' ? `approved as guessed: ${fxGuessFab(g)}` : g.state === 'picked' ? `picked: ${fxGuessFab(v)}`
      : g.state === 'withdrawn' ? `withdrawn (${g.why || 'its fabric no longer fits'}); its looms are an unlinked gap again` : `set as not a fabric to value`;
    return el('div', {class: 'req', style: 'padding:8px 0;border-top:1px solid var(--line)'},
      el('div', {}, el('b', {text: fxGuessName(g)}), wTag(g.width), ' ', el('span', {class: 'note', text: `${FX_GSTATE[g.state] || g.state}, seen at the read of ${fxWhen(g.decided_at)}`})),
      el('div', {class: 'note', text: what.charAt(0).toUpperCase() + what.slice(1) + '.'}),
      rw ? el('div', {class: 'note', text: `Re-worked from ${dfmt(g.first_day)}: ${rw.n} loom-day${rw.n === 1 ? '' : 's'}; realisation on the guessed link ${fxMoney(rw.before.real)} → ${rw.after.real == null ? 'none priced now (Next: see Coverage on Realisation)' : `now ${fxMoney(rw.after.real)}${rw.after.ld < rw.n ? ` (${rw.n - rw.after.ld} not priced now: see Coverage on Realisation)` : ''}`}. Days the hourly notification had told are in Corrections on Realisation when they moved by ${fxCorMin()} or more.`}) : null);
  };
  const none = G.none;
  const body = !store ? [el('p', {class: 'empty', text: 'No guessed link has been worked out yet: the fabric read makes them. Next: wait for the next fabric read (hourly), or press Check now on Fabric health.'})]
    : [el('p', {class: 'note', text: `Worked out at the fabric read of ${fxWhen(store.made_at)} over the loom-days of the last 31 days. A guessed link is never saved as a link: only Approve, Fix or Not a fabric on Actions writes one.`}),
      el('h4', {class: 'trh', text: `Open: ${G.n}`}), G.n ? el('div', {}, [...G.sure, ...G.ask].map(open)) : el('p', {class: 'note', text: 'No guessed link is open: every name the looms ran in the last 31 days has a link. Next: nothing to do.'}),
      none.length ? el('h4', {class: 'trh', text: `No fabric could be guessed: ${none.length}`}) : null,
      none.length ? el('ul', {class: 'gev'}, none.map((x) => el('li', {text: `${fcIsHg(x.key) ? fxHgNow(fcHgName(x.key), x.width) : (x.names || []).join(', ')} on ${x.width} cm (${x.loomdays || 0} loom-day${x.loomdays === 1 ? '' : 's'}): ${x.why || 'no candidate'}. Next: link it under Needs a head group on Actions, or above.`}))) : null,
      el('h4', {class: 'trh', text: `Decided in the last 90 days: ${G.decided.length}`}), G.decided.length ? el('div', {}, G.decided.map(dec)) : el('p', {class: 'note', text: 'None yet. Each Approve, Fix and Not a fabric shows here once the next fabric read has seen it. Next: nothing to do.'})];
  const c = card('Guessed links report', 'Every guessed link, its evidence and what rests on it, and every decision of the last 90 days', ...body);
  c.id = 'links-guess';
  return c;
}
// A head group's or name's link words with its open sure guess (design 3.4: "<fabric> (guessed)"), or null: on Head-group
// links' list and the head group panel's fabric line
function fxGuessOfSlot(key, w) { if (!FX || !FX.M) return null; const g = fcGuessOpen(fxGuessStore()).sure.find((x) => x.key === key && String(x.width) === String(w)); return g || null; }

// ================================================================ #approvals: the inbox
const FX_KIND = {new_fabric: 'New fabric', value: 'Changed value', sale: 'Rate change', yarn_value: 'Yarn change', rate: 'Rate change', rate_removed: 'Rate removed',
  different: 'Possibly a different fabric', removed: 'Removed or deleted', unreadable: 'Cannot read'};
function pageApprovals() {
  const [s, box] = fxPage('approvals', 'Every change the fabric app makes to a Weavelon 2 fabric, yarn or rate waits here until you decide. Money changes are approved one at a time with an effective-from date; descriptive ones together in one tap.');
  if (!box) return s;
  (async () => {
    try {
      const imp = await sbRows('fm_imports', (q) => q.select('id').limit(1));
      if (!imp.length) { box.className = ''; cardsTo(box, [el('p', {class: 'note', text: 'Requests start after the first import is accepted on Fabric masters.'})]); return; }
      await fxLoad(true);
      await drawApprovals(box);
    } catch (e) { fxErr(box, e); }
  })();
  return s;
}
async function drawApprovals(box) {
  const [reqs, hold, hist] = await Promise.all([
    sbRows('fm_requests_now', (q) => q.select('id, gkey, kind, cls, entity, src_id, field, title, created_at, event_id, status, payload, base, changes, status_at, status_by, detail').in('status', ['pending', 'rejected', 'approved']).order('id', {ascending: false}).limit(300)),
    sbRows('fabric_hold', (q) => q.select('kind, id, raw').in('kind', ['fabric', 'yarn'])),
    sbRows('fm_history', (q) => q.select('id, at, by, action, request_id, entity, uid, field, old, new, eff_from, mode, detail').order('id', {ascending: false}).limit(100))]);
  const raw = new Map(hold.map((h) => [h.kind + '|' + h.id, h.raw || {}]));
  const pending = reqs.filter((r) => r.status === 'pending'), rejected = reqs.filter((r) => r.status === 'rejected');
  const approved = new Map(reqs.filter((r) => r.status === 'approved').map((r) => [r.id, r]));
  setApprovalsBadge(pending.filter((r) => r.cls !== 'info').length);
  const seg = el('div', {class: 'seg', role: 'group', 'aria-label': 'List'}, [['pending', `Pending (${pending.filter((r) => r.cls !== 'info').length})`], ['rejected', `Rejected (${rejected.length})`], ['history', 'History']].map(([v, t]) =>
    el('button', {type: 'button', 'aria-pressed': FXSHOW === v ? 'true' : 'false', text: t, onclick: () => { FXSHOW = v; drawApprovals(box); }})));
  const redraw = async () => { await fxLoad(true); await drawApprovals(box); };
  // MB13A: each list is its own function, so Fix can have them side by side; the tab shows the one picked
  const waits = () => {
    const out = [], info = pending.filter((r) => r.cls === 'info'), desc = pending.filter((r) => r.cls === 'descriptive'), money = pending.filter((r) => r.cls === 'money');
    if (!pending.length) out.push(el('div', {class: 'empty', text: 'Nothing waiting. A change in the fabric app shows here after it has held for about 30 minutes.'}));
    if (desc.length) {
      const cbs = desc.map((r) => el('input', {type: 'checkbox', checked: true, 'aria-label': r.title}));
      const m = el('span', {class: 'meta'});
      out.push(card('Descriptive changes', `${desc.length} · names, weave, notes and other words that change no figure`,
        (() => { const x = table(['', 'Change', 'Was', 'Now', 'Waiting'], desc.map((r, i) => [cbs[i], r.title, fxShow(r.base), fxShow(r.payload.value), fxAge(r)])); x.firstChild.classList.add('sortrows'); return x; })(),
        el('div', {class: 'toolbar', style: 'margin-top:10px'}, el('button', {type: 'button', class: 'primary', text: 'Approve the ticked ones together', onclick: async () => {
          const pick = desc.filter((r, i) => cbs[i].checked);
          if (!pick.length) return;
          m.textContent = 'Approving…';
          try { const x = await fxRpc('fm_approve_descriptive', {p_reqs: pick.map((r) => r.id), p_tokens: pick.map((r) => r.event_id)}); m.textContent = `${x.approved} approved.`; redraw(); }
          catch (e) { m.className = 'err'; m.textContent = saveFail(e, 'approve', ''); }
        }}), m)));
    }
    for (const r of money) out.push(fxRequestCard(r, raw, redraw));
    if (info.length) out.push(card('Cannot read', `${info.length} · these clear by themselves once the fabric app's value can be read; the dashboard keeps its last good value meanwhile`,
      el('ul', {class: 'alerts'}, info.map((r) => el('li', {}, el('span', {class: 'pill warn', text: 'read'}), el('span', {text: `${r.title}: ${(r.payload.problems || []).map((p) => `${p.field} ${p.why}${p.value != null ? ' (' + p.value + ')' : ''}`).join('; ')}`}))))));
    return out;
  };
  const no = () => [rejected.length ? card('Rejected', 'The fabric app says one thing, you kept another. A rejection is remembered until the fabric app changes the value again.',
    el('div', {}, rejected.map((r) => fxRequestCard(r, raw, redraw, true)))) : el('div', {class: 'empty', text: 'Nothing rejected.'})];
  const past = () => {
    const rows = hist.map((h) => {
      const r = h.request_id && approved.get(h.request_id), m = el('span', {class: 'meta'});
      const undo = r && h.action === 'approved' || r && /fabric added|linked to existing|retired|rate removed|added as a new/.test(h.action) ? el('button', {type: 'button', class: 'ghost', text: 'Undo', onclick: async () => {
        if (!confirm(`Undo "${r.title}"? The reversal is saved as a new version and the change goes back to Pending.`)) return;
        try { await fxRpc('fm_undo', {p_req: r.id}); redraw(); } catch (e) { m.className = 'err'; m.textContent = saveFail(e, 'undo', ''); } }}) : null;
      return [fxWhen(h.at), el('span', {}, h.action, h.detail && h.detail.title ? el('div', {class: 'note', text: h.detail.title}) : null),
        el('span', {class: 'note', text: [h.field ? fcLinkLabel(h.field) : '', h.old != null ? fxShow(h.old) + ' →' : '', h.new != null ? fxShow(h.new) : ''].filter(Boolean).join(' ').slice(0, 160)}),
        h.eff_from ? dfmt(h.eff_from) + (h.mode && h.mode !== 'new' ? ' · ' + h.mode : '') : '', h.by, el('span', {}, undo, m)];
    });
    return [card('History', 'Everything approved, rejected, undone or imported, newest first', table(['When', 'What', 'Detail', 'From', 'By', ''], rows))];
  };
  box.className = 'fxpage';   // 18 Nov 2026: cards keep the page's 16 px gap
  if (box.to) return box.to([...waits(), ...no(), ...past()]);
  box.replaceChildren(el('div', {class: 'toolbar'}, seg), ...(FXSHOW === 'pending' ? waits() : FXSHOW === 'rejected' ? no() : past()));
  collapseTables(box);
}
const fxAge = (r) => { const d = Math.floor((Date.now() - new Date(r.created_at)) / 864e5); return d < 1 ? 'today' : `${d} day${d === 1 ? '' : 's'}`; };

// The edit a request would make, in the masters' terms, for the impact preview (null when it cannot be previewed).
function fxEditOf(r, eff, mode) {
  const p = r.payload || {};
  if (r.kind === 'sale') return {table: 'sale', uid: FX.fabOf[r.src_id], field: r.field, value: p.value, eff_from: eff, mode};
  if (r.kind === 'value' && r.field === 'lines') {
    const ls = (p.value || []).map((l) => Object.assign({}, l, {yarn: FX.yarnOf[l.yarn], yarn_src: l.yarn}));
    return ls.some((l) => l.yarn == null) ? null : {table: 'fab', uid: FX.fabOf[r.src_id], field: 'lines', value: ls, eff_from: eff, mode};
  }
  if (r.kind === 'value') return {table: 'fab', uid: FX.fabOf[r.src_id], field: r.field, value: p.value, eff_from: eff, mode};
  if (r.kind === 'yarn_value') return {table: 'yarn', uid: FX.yarnOf[r.src_id], field: r.field, value: r.field === 'base_yarn_id' ? FX.yarnOf[p.value] : p.value, eff_from: eff, mode};
  if (r.kind === 'rate') return {table: 'rate', uid: FX.yarnOf[r.src_id], value: p.value, eff_from: eff, mode};
  if (r.kind === 'different') {   // "update the existing fabric": every changed field at once (review 13)
    const u = FX.fabOf[r.src_id], out = [];
    for (const [k, v] of Object.entries(p.changes || {})) {
      if (['name', 'weave', 'design_note', 'end_use'].includes(k)) continue;
      if (k === 'lines') { const ls = (v || []).map((l) => Object.assign({}, l, {yarn: FX.yarnOf[l.yarn], yarn_src: l.yarn})); if (ls.some((l) => l.yarn == null)) return null; out.push({table: 'fab', uid: u, field: k, value: ls, eff_from: eff, mode}); }
      else out.push({table: FC_SALE.includes(k) ? 'sale' : 'fab', uid: u, field: k, value: v, eff_from: eff, mode});
    }
    return out.length && u != null ? out : null;
  }
  return null;
}
// The dashboard's own value today, for "you have".
function fxOurs(r) {
  const t = fxToday();
  if (r.kind === 'sale') { const u = FX.fabOf[r.src_id]; return u == null ? null : fcVal(FX.M.sale[u], r.field, t); }
  if (r.kind === 'value') { const u = FX.fabOf[r.src_id]; const v = u == null ? null : fcVal(FX.M.fab[u], r.field, t); return r.field === 'lines' && Array.isArray(v) ? v.map((l) => Object.assign({}, l, {yarn_src: l.yarn_src || fxYarnName(l.yarn)})) : v; }
  if (r.kind === 'yarn_value') { const u = FX.yarnOf[r.src_id]; const v = u == null ? null : fcVal(FX.M.yarn[u], r.field, t); return r.field === 'base_yarn_id' && v != null ? fxYarnName(v) : v; }
  if (r.kind === 'rate' || r.kind === 'rate_removed') { const u = FX.yarnOf[r.src_id]; const e = u == null ? null : fcInForce(FX.M.rate[u], r.field); return e ? e.value : null; }
  return null;
}
function fxDefaultDate(r) {
  const p = r.payload || {}, t = fxToday();
  if (r.kind === 'rate') return p.date > FX_START ? p.date : FX_START;
  if (r.kind === 'sale' && r.field === 'price' && p.sale_date && p.sale_date >= FX_START) return p.sale_date;
  if (r.kind === 'new_fabric') return FX_START;
  return t;
}
function fxRequestCard(r, raw, redraw, isRejected) {
  const p = r.payload || {}, rw = raw.get((r.entity === 'rate' ? 'yarn' : r.entity) + '|' + r.src_id) || {};
  const m = el('span', {class: 'meta'}), out = el('div', {'data-req': isRejected ? 'rejected' : r.cls});   // data-req: what Fix picks its rows by (MB13A)
  const ours = fxOurs(r);
  const who = rw.updated_by || rw.created_by ? `changed by ${rw.updated_by || rw.created_by}${rw.updated_at ? ' at ' + fxWhen(rw.updated_at) : ''} (the fabric app's typed name)` : '';
  const head = el('div', {}, el('span', {class: 'pill ' + (r.cls === 'money' ? 'warn' : 'muted'), text: FX_KIND[r.kind] || r.kind}), ' ', el('b', {text: r.title}),
    el('div', {class: 'note', text: [`raised ${fxWhen(r.created_at)}`, r.changes > 1 ? `changed ${r.changes} times while waiting` : '', who].filter(Boolean).join(' · ')}));
  const facts = [];
  if (['sale', 'value', 'yarn_value', 'rate', 'rate_removed'].includes(r.kind)) {
    facts.push(['Fabric app says', fxShow(p.value)], ['You have', fxShow(ours)], ['Decided before', fxShow(r.base)]);
    if (p.sale_date) facts.push(['Fabric app sale date', dfmt(p.sale_date)]);
    if (r.kind === 'rate') facts.push(['Its effective date there', dfmt(p.date)]);
  } else if (r.kind === 'different') {
    for (const [k, v] of Object.entries(p.changes || {})) facts.push([k, `${fxShow((p.before || {})[k])} → ${fxShow(v)}`]);
  } else if (r.kind === 'new_fabric') {
    const f = p.fabric || {};
    facts.push(['Fabric', f.shown], ['Price', f.sale && f.sale.price != null ? '₹' + f.sale.price : 'blank'], ['PPI / reed space', `${f.fields && f.fields.ppi} / ${f.fields && f.fields.reed_space_in}`], ['Yarn lines', fxShow(f.lines)]);
    if ((p.yarns || []).length) facts.push(['New yarns in this package', p.yarns.map((y) => y.fields.name || y.src_id).join(', ')]);
    if ((p.similar || []).length) facts.push(['Same construction as', p.similar.map((x) => x.shown || fxName(x.uid)).join(', ') + ' (perhaps deleted and re-created: link it to keep its history)']);
  } else if (r.kind === 'removed') {
    const u = FX.fabOf[r.src_id], styles = Object.values(FX.M.links).map((L) => fcInForce(L, '9999-12-31')).filter((l) => l && (l.value.greige === u || l.value.rfd === u)).map((l) => l.style);
    const recent = FX.loomdays.filter((x) => x.date >= fcAddDays(fxToday(), -7) && x.styles.some((s) => styles.includes(s)));
    facts.push(['Fabric', fxName(u)]);
    if (recent.length) facts.push(['Warning', `still running on looms: ${[...new Set(recent.map((x) => x.loom))].join(', ')} in the last 7 days (case 14)`]);
  }
  if (p.shared) facts.push(['Shared fabric', p.shared + ': the change may have been made for that unit. Rejecting leaves your copy as it is.']);
  const ftab = el('div', {class: 'tablebox'}, el('table', {}, el('tbody', {}, facts.map(([a, b]) => el('tr', {}, el('td', {class: 'note', text: a}), el('td', {text: b == null ? '—' : String(b)}))))));
  // ---- controls
  const date = fxDateIn(fxDefaultDate(r), 'Effective from');
  const modeSel = el('select', {'aria-label': 'Kind of change'}, el('option', {value: 'new', text: 'New from this date (the world changed)'}), el('option', {value: 'correction', text: 'Correction (the old value was wrong for its whole period)'}));
  const choice = el('select', {'aria-label': 'Choice', hidden: !['new_fabric', 'different', 'removed'].includes(r.kind) ? true : null});
  if (r.kind === 'new_fabric') choice.append(el('option', {value: 'import', text: 'Import it'}), el('option', {value: 'link', text: 'Link it to a fabric I already have', selected: (p.similar || []).length ? true : null}));
  if (r.kind === 'different') choice.append(el('option', {value: 'update', text: 'Update the existing fabric'}), el('option', {value: 'add_new', text: 'Add as a new fabric, keep the old one'}));
  if (r.kind === 'removed') choice.append(el('option', {value: 'keep', text: 'Keep it active'}), el('option', {value: 'retire', text: 'Retire it from the date'}));
  const linkTo = el('select', {'aria-label': 'Fabric to link to', hidden: true}, Object.keys(FX.M.fab).map(Number).sort((a, b) => fxName(a).localeCompare(fxName(b))).map((u) => el('option', {value: u, text: fxName(u)})));
  choice.addEventListener('change', () => { linkTo.hidden = choice.value !== 'link'; seen = false; });
  for (const c of [date, modeSel, linkTo]) c.addEventListener('change', () => { seen = false; });   // a changed choice needs a fresh preview
  if ((p.similar || []).length) { linkTo.value = String(p.similar[0].uid); linkTo.hidden = false; }
  const prev = el('div');
  const showImpact = () => {
    const edit = r.kind === 'different' && choice.value === 'add_new' ? null : fxEditOf(r, date.value, modeSel.value);
    if (!edit || (!Array.isArray(edit) && edit.uid == null)) { prev.replaceChildren(el('p', {class: 'note', text: r.kind === 'new_fabric' ? 'A new fabric moves no figure until a style is linked to it.' : r.kind === 'rate_removed' ? 'Approving ends this rate: the entry before it applies again for its period.' : 'No preview for this kind of change.'})); return null; }
    if (!date.value) { prev.replaceChildren(el('p', {class: 'err', text: 'Pick the effective-from date first.'})); return null; }
    const imp = fcImpact(Object.assign(fxInput(), {to: fxToday()}), edit);
    const bits = [];
    for (const b of ['Greige', 'RFD']) {
      const B = imp.bases[b];
      bits.push([b, B.fabrics.length ? B.fabrics.map((x) => fxName(x.uid)).join(', ') : 'no linked production moves', String(B.loomdays), fxMoney(B.after.real - B.before.real), fxMoney(B.after.sale - B.before.sale)]);
    }
    const using = r.kind === 'rate' && edit.uid != null ? fcFabricsUsing(FX.M, edit.uid, edit.eff_from).map(fxName) : [];
    seen = true; okBtn.textContent = isRejected ? 'Approve after all' : r.kind === 'new_fabric' ? 'Go ahead' : 'Approve';
    const past = imp.from < fxToday().slice(0, 7) + '-01';
    prev.replaceChildren(el('p', {class: 'note', text: `Window: ${dfmt(imp.from)} to ${imp.open ? 'today and on' : dfmt(imp.to)}${edit.mode === 'correction' ? ' (the whole period of the value it corrects)' : ''}.${imp.from > fxToday() ? ' A future date is scheduled: it takes effect by itself on that day.' : ''}${past ? ' This restates a past month; the note records the old and new totals.' : ''}`}),
      using.length ? el('p', {class: 'note', text: 'Fabrics on this yarn: ' + using.join(', ')}) : null,
      table(['Basis', 'Fabrics that move', 'Loom-days', ['Realisation', 'change'], ['Sale value', 'change']], bits),
      imp.open && !Array.isArray(edit) ? null : el('p', {class: 'note', text: Array.isArray(edit) ? 'All the changed fields together, from the date chosen.' : ''}));
    return {from: imp.from, to: imp.to, old_real: imp.bases.Greige.before.real, new_real: imp.bases.Greige.after.real, old_real_rfd: imp.bases.RFD.before.real, new_real_rfd: imp.bases.RFD.after.real};
  };
  let seen = false;
  const approve = async (extra = {}) => {
    // a money change is approved only after its preview has been on screen (review 13): the first tap shows it
    if (r.cls === 'money' && !seen && !extra.jump && !extra.date) { const pv = showImpact(); if (pv || prev.textContent) { seen = true; okBtn.textContent = 'Approve, having checked the preview'; m.textContent = 'Check the preview above, then tap again.'; return; } }
    const impact = r.cls === 'money' ? showImpact() : null;
    const conf = Object.assign({impact, choice: choice.hidden ? undefined : choice.value, link_uid: choice.value === 'link' ? +linkTo.value : undefined}, extra);
    m.className = 'meta'; m.textContent = 'Approving…';
    try {
      await fxRpc('fm_approve', {p_req: r.id, p_token: r.event_id, p_eff: r.kind === 'removed' && choice.value === 'keep' ? null : date.value || null, p_mode: modeSel.value, p_confirm: conf});
      m.textContent = 'Approved.'; redraw();
    } catch (e) {
      const t = sbErr(e);
      const all = r.kind === 'different' ? '\n\nEvery change in this request:\n' + facts.map(([a, b]) => `${a}: ${b}`).join('\n') : '';
      if (/^JUMP/.test(t) && confirm(t.replace(/^JUMP: /, '').replace(/\.\s*Confirm.*$/, '') + '.' + all + '\n\nThat is more than 25%. Approve ' + (all ? 'all of them' : 'it') + ' anyway?')) return approve(Object.assign(extra, {jump: true}));
      if (/^DATE/.test(t) && confirm(t.replace(/^DATE: /, '').replace(/\.\s*Confirm.*$/, '') + '.\n\nUse this date anyway?')) return approve(Object.assign(extra, {date: true}));
      m.className = 'err'; m.textContent = /^STALE/.test(t) ? t.replace(/^STALE: /, '') + ' Reloading…' : saveFail(e, 'approve', '');
      if (/^STALE/.test(t)) setTimeout(redraw, 1500);
    }
  };
  const reject = async () => {
    m.className = 'meta'; m.textContent = 'Rejecting…';
    try { await fxRpc('fm_reject', {p_req: r.id, p_token: r.event_id, p_note: null}); m.textContent = 'Rejected.'; redraw(); }
    catch (e) { m.className = 'err'; m.textContent = /^STALE/.test(sbErr(e)) ? sbErr(e).replace(/^STALE: /, '') : saveFail(e, 'reject', ''); }
  };
  const dated = r.cls === 'money' && r.kind !== 'rate_removed';
  const okBtn = el('button', {type: 'button', class: 'primary', text: isRejected ? 'Approve after all' : r.kind === 'new_fabric' ? 'Go ahead' : 'Approve', onclick: () => approve()});
  out.append(el('div', {class: 'card', style: 'margin-top:10px'}, head, ftab,
    el('div', {class: 'toolbar', style: 'margin-top:10px;flex-wrap:wrap'}, choice, linkTo,
      dated ? el('label', {text: 'Effective from'}) : null, dated ? date : null, dated && !['new_fabric', 'removed'].includes(r.kind) ? modeSel : null,
      dated ? el('button', {type: 'button', class: 'ghost', text: 'Preview the impact', onclick: showImpact}) : null),
    prev,
    el('div', {class: 'toolbar'}, okBtn,
      isRejected ? null : el('button', {type: 'button', class: 'ghost', text: r.kind === 'new_fabric' ? 'Skip it' : 'Reject', onclick: reject}), m)));
  return out;
}

// ================================================================ #realisation: the analysis (hidden until switched on)
// R1 (11 Nov 2026): three bases (As sold is the default), a sticky basis/period bar, the trend with Sale value and approval
// markers, a coverage card, the per-pick waterfall, product ranking with the best product per loom type, lost realisation
// from stops and low speed, and a click-through from every row to the loom-days behind it. Arithmetic: fabric_calc.js.
// 12 Nov 2026: laid out like the loom tabs. The app's width switch and date chip apply here: every figure follows the
// width; the tiles are as on the day picked and the period ends on it. Masters, pending requests and approval days load
// once a minute at most, so switching width or day redraws straight away.
let FXR_AT = 0, FXR_PEND = [];
// What the tab reads before it is drawn: the masters, the changes waiting, the approvals of the past and the corrections. MB12: the Money page reads the same
const fxrOld = () => !FX || Date.now() - FXR_AT > 60e3;
async function fxrLoad() {
  await fxLoad(true);
  const [pend, hist] = await Promise.all([
    sbRows('fm_requests_now', (q) => q.select('src_id, entity, kind').eq('status', 'pending').eq('cls', 'money')),
    sbRows('fm_history', (q) => q.select('id, action, field, eff_from, detail').order('id', {ascending: false}).limit(500)),
    fxCorrLoad().catch((e) => { FXCOR = null; FXCOR_ERR = sbErr(e); })]);
  FXAPP = fcApprovalDays(hist); FXR_PEND = pend; FXR_AT = Date.now();
}
function pageRealisation() {
  const [s, box] = fxPage('realisation', '',   // Round A3 (ask 2): no lead text; each figure's = mark opens its Working
    D ? `Realisation, ${wLabel()} looms, ${dfmt(D.latest)}` : 'Realisation');
  if (!box) return s;
  if (!fxAnalysisOn()) { box.className = ''; box.replaceChildren(el('p', {class: 'note', text: 'The analysis is hidden. Divyam can switch it on, on Fabric masters, under Switches.'})); return s; }
  (async () => {
    try {
      await null;   // let render() attach the page first, so the cached path below sees a connected box
      if (fxrOld()) await fxrLoad();
      if (box.isConnected) { drawRealisation(box, FXR_PEND); fxCorrSeen(); }
    } catch (e) { fxErr(box, e); }
  })();
  return s;
}
// No page period (Divyam, 12 Nov 2026, second round): each card has its own period, ending on the day picked at the top of
// the app (else the latest day the analysis holds), kept with the email (w2-fx-periods, B chain D2). "Dates" uses the app's one
// shared range (rngOf / rngCtl). Defaults: month to date everywhere.
const FXSP = {};
vcReg('w2-fx-periods', (raw) => vcObj(FXSP, raw));
const FXSP_OK = ['day', '7', '14', '30', 'mtd', 'range'];
// WD3 (spec 6a): By loom, By loom over time and What each loom earns (MB4) have Since beam changeover while they are Loom-wise ('beam'; each loom from its own start); Head-group-wise goes back to the
// period used before it (FXSP['<card>:was']). Not on Realisation lost to beam stops: a loom's present beam has had no beam stop yet, so it would be ₹0 on every loom
const FXSP_BEAM = {by: () => bv('fx-by') === 'loom', ot: () => bv('fx-ot') === 'loom', earn: () => FXEARNV === 'loom'}, fxBeamOk = (id) => !!FXSP_BEAM[id] && FXSP_BEAM[id]();
const fxPer = (id) => { if (cMon()) return pmPer(id); const v = FXSP[id] === 'beam' ? (fxBeamOk(id) ? 'beam' : FXSP[id + ':was']) : FXSP[id]; return v === 'beam' || (FXSP_OK.includes(v) && !(id === 'trend' && v === 'day')) ? v : 'mtd'; };
const fxEnd = () => (D && D.latest) || (COST && COST.days || []).map((d) => d.date).concat(FX.loomdays.map((x) => x.date)).sort().pop() || fxToday();
const fxDays = () => [...new Set((D && D.complete_days || []).concat(D && D.latest ? [D.latest] : []))].filter((d) => d >= FX_START).sort();
function fxRange(id) {
  if (cMon()) return pmRange(id);   // MB12
  const t = fxEnd(), p = fxPer(id);
  if (p === 'beam') { const B = perBeams(); return {from: B.days[0] || t, to: t, label: 'each loom since its beam changeover', beam: B}; }
  if (p === 'range') { const r = rngOf(fxDays()); if (r.from && r.to) return {from: r.from, to: r.to, label: `${dfmt(r.from)} to ${dfmt(r.to)}`}; }
  if (p === 'day') return {from: t, to: t, label: dfmt(t)};
  if (p === 'mtd' || p === 'range') return {from: t.slice(0, 7) + '-01', to: t, label: 'month to date'};
  const n = +p || 7;
  return {from: fcAddDays(t, -(n - 1)), to: t, label: `${n} days to ${dfmt(t)}`};
}
const fxPeriod = () => fxRange('by');   // search: the By loom / head group card's period (By product went on 12 Nov 2026)
// One card's period switch: Last day (not on the trend), 7, 14, 30 days, month to date, Dates; the dates boxes when Dates is
// on; anything extra (the trend's Daily / Weekly); and the span it covers. Sticks while the card scrolls, like Costing's.
function fxPerBar(id, redraw, extra, wk, one) {   // one (WD3): the period of the one loom the card draws
  const cur = fxPer(id), R = Object.assign(fxRange(id), {one}), inP = fxDays().filter((d) => d >= R.from && d <= R.to), n = inP.length;
  // audit 20 Dec 2026: the span reads as on every other period bar ("24 Nov – 30 Nov · 7 days": the first and last day it
  // holds; it read "7 days to 30 Nov · 7 days"); a period with no day keeps its own words
  const span = n ? (inP[0] === inP[n - 1] ? dfmt(inP[0]) : `${dfmt(inP[0])} – ${dfmt(inP[n - 1])}`) : R.label;
  const opts = [['day', 'Last day', 'Day'], ['7', '7 days', '7d'], ['14', '14 days', '14d'], ['30', '30 days', '30d'], ['mtd', 'Month to date', 'MTD'], ['beam', 'Since beam changeover', 'Beam'], ['range', 'Dates', 'Dates']].filter(([v]) => (id !== 'trend' || v !== 'day') && (v !== 'beam' || fxBeamOk(id)));
  const sg = cMon() ? pmPerCtl(id) : el('div', {class: opts.length > 6 ? 'seg seg7' : 'seg', role: 'group', 'aria-label': 'Period'}, opts.map(([v, t, sh]) => el('button', {type: 'button', 'aria-pressed': cur === v ? 'true' : 'false', 'aria-label': t,
    onclick: (ev) => { if (v === 'beam' && FXSP[id] !== 'beam') FXSP[id + ':was'] = fxPer(id); FXSP[id] = v; lsSet('w2-fx-periods', FXSP); redrawCard(ev.currentTarget, redraw); }}, el('span', {class: 'lgl', text: t}), el('span', {class: 'sml', text: sh}))));
  return el('div', {class: 'toolbar perbar stickper', 'data-fxper': id}, sg, cur === 'range' && !cMon() ? rngCtl(fxDays(), redraw) : null, extra || null,
    el('span', {class: 'note', text: R.beam ? (R.one ? beamSince(R.one) : R.beam.span) : `${span} · ${n} day${n === 1 ? '' : 's'}`}), wk || null);
}
// This week vs last week on a Realisation period bar (Round D, Divyam 17 Nov 2026): the card's own headline figure (D2) from
// fcSum over each week's rows (so it is worked exactly as the card works its period), the 7 days to the day picked at the
// top against the 7 before (D1); a day counts when its own rows give the figure (D3). Owner only, like the tab; the basis is
// named because the figure follows the basis switch.
const fxWkRows = (end) => fxRows({from: fcAddDays(end, -(2 * WK_N - 1)), to: end});
const FX_WK = {
  cov: {what: 'Share of picks priced', fig: (t) => t.picks ? 100 * t.coverage : null, better: 'up', fmt: f1, unit: '%', dunit: 'points'},
  real: {what: 'Realisation per folded pick', fig: (t) => t.priced ? t.real_fp : null, better: 'up', fmt: fxPaise, unit: 'paise'},
  lc: {what: 'Profit per folded pick (loom cost basis)', fig: (t) => t.lc_ld ? t.profit_lc_pp : null, better: 'up', fmt: fxPaise, unit: 'paise'},
  earn: {what: 'Earns a loom a day', fig: (t) => t.earns_n ? t.earns_ld : null, better: 'up', fmt: fxMoney}};   // MB4
function fxWk(k, end) {
  const S = FX_WK[k];
  return wkPill(wkBy(fxWkRows(end), end, (r) => r.date, (L) => S.fig(fcSum(L)), S.better), {...S, basis: FXBASIS});
}
const FX_BASIS_NOTE = {Greige: 'Greige: every link\'s greige record, net of VATAV (a what-if view)', RFD: 'RFD: every link\'s RFD record, net of VATAV, brokering, processing and transport, with the RFD shortage (a what-if view)',
  [FC_ASSOLD]: 'As sold: each head group on its own default record, greige where a greige record is linked, else RFD, or the basis set on Head-group links'};
const fxPct = (v) => v == null ? '—' : (v * 100).toFixed(0) + '%';
const fxLakh = (p) => f2((p || 0) / 1e5);
// The analysis rows of the current period and basis, once per draw (every card reads the same rows).
// Round A3 (Divyam, 24 Nov 2026): one profit, the loom cost basis; the Profit basis switches are gone
let FXRC = null;   // the rows by period during one draw of the Realisation tab (cards that share a period share the work)
// Round A7: each card's rows at its own s (the date chip's, or the picks-weighted s of a period across months; chip = the
// tiles, which are the date chip's day and its month to date); out.S names it.
function fxRows(P, allW, chip) {
  const S = chip ? fxSDay() : fxSPer(P.from, P.to), k = P.from + '|' + P.to + '|' + FXBASIS + '|' + W + '|' + S.key;
  if (!allW && FXRC && FXRC.has(k)) return FXRC.get(k);
  const all = fcAnalyse(Object.assign(fxInput(), {basis: FXBASIS, from: P.from, to: P.to, s: S.s})), out = all.filter((r) => allW || inW(r.width));
  out.bday = all.bday; out.lday = all.lday; out.S = S;   // Round Y: the day tables (B grade, loom cost) survive the width filter
  if (!allW && FXRC) FXRC.set(k, out);
  return out;
}   // follows the app's width switch (12 Nov 2026)
// Lost picks per loom-day in the period, the Actions tab's way, from the loom records kept on the page: looms that ran
// at least min_run_min (60) minutes, against the current benchmark and target of their head group (past days follow current head groups).
function fxLostInput(P) {
  const out = [];
  for (const x of D.loomdays || []) {
    if (x.date < P.from || x.date > P.to || !(x.run >= MIN_RUN())) continue;
    const b = x.hg !== 'Unassigned' ? bench(x.width, x.hg) || {} : {}, t = x.hg !== 'Unassigned' ? tgt(x.width, x.hg) || {} : {};
    const lp = fcLostPicks(x, {effLine: EFF_BAD(), rpmBm: ok(b.rpm) ? b.rpm : null, rpmTg: ok(t.rpm) ? t.rpm : null, tolPct: S().tol_rpm_pct || 3});
    if (!(lp.picks > 0)) continue;
    const f = pf(x.width, x.hg) / FC_PICKS_PER_INCH;   // machine picks → fabric picks → the costing basis
    out.push({date: x.date, loom: x.loom, hg: x.hg, width: String(x.width), picks: lp.picks * f, effPicks: lp.effPicks * f, rpmPicks: lp.rpmPicks * f, eff: x.eff, rpm: x.rpm, rpmRef: lp.rpmRef});
  }
  return out;
}
// Sale value to profit of a set of loom-days, a folded pick, step by step (the panel of a row; a quality's own page: MB11)
function fxFallCard(title, rows, withU, by = '') {   // by: the basis, where the card stands by itself (a quality's page, MB11)
  const Wf = fcWaterfall(rows, 'lc', !!withU), cov = fcCoverage(rows), lcWhy = Object.keys(fcSum(rows).lc_gaps)[0];
  const steps = `sale at A grade's rate → yarn → realisation at A grade's rate → loom cost → B grade below A rate${withU ? ' → loom cost not recovered' : ''} → profit, paise per A-grade folded pick, loom cost basis${by}`;
  const words = Wf ? `Sale at A grade's rate ${fxMoney(Wf.sale)} − yarn ${fxMoney(Wf.yarn)} = realisation at A grade's rate ${fxMoney(Wf.real)}; − loom cost ${fxMoney(Wf.conv)} − B grade below A rate ${fxMoney(Wf.bgrade)}${withU ? ` − loom cost not recovered ${fxMoney(Wf.unrec)}` : ''} = profit ${fxMoney(Wf.profit)} (loom cost basis), all ÷ ${fxLakh(Wf.picks)} lakh A-grade folded picks.` : '';
  return Wf ? card('Per folded pick', `${steps}, over the ${Wf.loomdays} costed loom-days`, fxGuessLine(rows, 'The steps'), waterfall(Wf.steps, `Sale value to profit per folded pick, ${title}`, null, {flip: true, dec: 2}), el('p', {class: 'note', text: words}))
        : card('Per folded pick', null, el('p', {class: 'empty', text: !cov.priced ? `Nothing priced here: every loom-day is a gap. Next: see ${fxCovAt()}.` : cov.costed ? `No loom cost profit here: ${lcWhy || 'not worked out'}. Next: see Files per day on Data health.` : 'No costed loom-day here yet: the waterfall needs a costing day. Next: see Files per day on Data health.'}));
}
// The loom-days behind a row, in the panel (the same style as Benchmarks): their own per-pick waterfall and coverage, then
// one line per loom-day. Loom numbers and head groups open the app's own panels. Round Y: the waterfall is on the loom cost
// basis (the default; on the per pick basis when the loom cost cannot be worked out) and the table has both profits;
// withU: the rows are a whole day or a width, so the loom cost not recovered of their running loom-days not priced is taken off (D3).
// Where Coverage is, in words: on Money it is a row of the page (MB12)
const fxCovAt = () => cMon() ? 'Coverage, under All analysis on the page Money' : 'Coverage on the Realisation tab';
// Why a loom-day has no figure, or what its figure rests on
const fxGapCell0 = (r) => r.gap ? el('span', {class: 'pill warn', text: r.gap + (r.lcost_gap > 0 ? ` · loom cost ${fxMoney(r.lcost_gap)} not recovered` : '') + `. Next: see ${fxCovAt()}`, style: 'white-space:normal'})
  : !r.costed ? el('span', {class: 'note', text: 'no costing day. Next: see Files per day on Data health'}) : r.profit_lc == null ? el('span', {class: 'note', text: `loom cost: ${r.lc_gap || 'not worked out'}. Next: ${fxLcNext(r.lc_gap || 'not worked out')}`})
  : r.lc_norun ? el('span', {class: 'note', text: 'no run minutes: charged only its picks\' share of the day\'s cost. Next: see Files per day on Data health if the loom did run'}) : '';
// Round GL2: a loom-day priced on an open guessed link carries the tag
const fxGapCell1 = (r) => !r.gap && r.guess ? el('span', {}, fxGapCell0(r), fxGuessTag({guessed: 1, guess_ld: 1})) : fxGapCell0(r);
const fxGapCell = (r) => r.plant ? el('span', {}, pfTag(), ' ', fxGapCell1(r)) : fxGapCell1(r);   // MB2
function fxDaysPanel(title, sub, rows, withU) {
  pushView(() => {
    const cov = fcCoverage(rows);
    const sorted = rows.slice().sort((a, b) => b.date.localeCompare(a.date) || a.loom - b.loom);
    return {title, sub: sub || null, body: [
      el('p', {class: 'note', style: 'margin:0'}, fxGuessTag(fcSum(rows)), fcSum(rows).guessed > 0 ? ' ' : null, `${cov.loomdays} loom-days · ${fxLakh(cov.picks)} lakh picks · priced ${fxPct(cov.coverage)} · costed ${fxPct(cov.cost_coverage)}${cov.reasons.length ? ' · gaps: ' + cov.reasons.map((x) => `${x.reason} (${fxLakh(x.picks)} lakh)`).join(', ') : ''}${withU && cov.unrec_ld ? ` · loom cost not recovered ${fxMoney(cov.unrec_rs)} (${cov.unrec_ld} loom-day${cov.unrec_ld === 1 ? '' : 's'} not priced)` : ''}`),
      fxFallCard(title, rows, withU),
      card(`Loom-days · ${sorted.length}`, 'Newest first. A gap row carries its reason, never a zero.',
        table(['Date', 'Loom', 'Head group', ['Picks', 'lakh'], ['Metres', 'm'], ['Sale', '₹'], ['Realisation', '₹'], ['Loom cost', '₹'], ['Profit (loom cost)', '₹'], 'Gap'],
          sorted.map((r) => [dfmt(r.date), loomLink(r.loom, r.date, null, null, {beside: true}), hgLink(r.hg, r.width, r.date), fxLakh(r.picks), f0(r.metres), fxMoney(r.sale), fxMoney(r.real), fxMoney(r.lcost), fxMoney(r.profit_lc), fxGapCell(r)]), [3, 4, 5, 6, 7, 8]))]};
  });
}
// Coverage as one bar: costed, priced only, gap; each reason with its picks and a link to where it is put right.
const FX_GO = {links: ['Head-group links', '#links'], approvals: ['Approvals', '#approvals'], masters: ['Fabric masters', '#masters'], costing: ['Costing', '#costing'], actions: ['Needs a head group, on Actions', '#actions', 'Needs a head group']};
// "Fix on <tab> ›" (with the new menu "Put it right on Fix ›"), or for a sign-in that cannot open that tab (the Owner role, N4) the same step as words: Divyam does it there
// (MB13B: a card that is on another page than its old tab's, by its own address)
const fxGo = (k) => typeof tabAllowed !== 'function' || tabAllowed(FX_GO[k][1].slice(1)) ? el('a', {href: NP_MENU && FX_GO[k][2] ? '#' + npWent(k, FX_GO[k][2]) : FX_GO[k][1], text: `${NP_MENU ? 'Put it right' : 'Fix'} on ${FX_GO[k][0]} ›`})
  : el('span', {class: 'note', text: `Next: tell Divyam, who fixes it on ${FX_GO[k][0]}.`});
function fxCoverageCard(cov, per, R, Rr) {
  if (typeof wkPut === 'function') wkPut('K8', cov.picks ? {priced: cov.priced, picks: cov.picks} : null);   // Round J
  const seg = (v, cls, label) => cov.picks && v > 0 ? el('span', {class: 'covseg ' + cls, style: `width:${(100 * v / cov.picks).toFixed(2)}%`, title: `${label}: ${fxLakh(v)} lakh picks, ${fxPct(v / cov.picks)}`}) : null;
  const bar = el('div', {class: 'covbar', role: 'img', 'aria-label': `Coverage: costed ${fxPct(cov.cost_coverage)}, priced ${fxPct(cov.coverage)}`},
    seg(cov.costed, 'c', 'Priced and costed'), seg(cov.priced - cov.costed, 'p', 'Priced, no costing day yet'), seg(cov.gap, 'g', 'Gap'));
  // Round GL2 (guessed links design 3.4): the loom-days priced on an open guessed link, counted as priced (they are), named
  const gl = cov.guess_ld > 0 ? el('p', {class: 'note gline'}, fxGuessTag({guessed: cov.priced > 0 ? cov.guess_picks / cov.priced : 0, guess_ld: cov.guess_ld}),
    ` Priced on a guessed link: ${cov.guess_ld} loom-day${cov.guess_ld === 1 ? '' : 's'} (${fcGuessPct(cov.priced ? cov.guess_picks / cov.priced : 0)} of the picks priced). Priced above counts them (they are priced), marked guessed until ${fxIsAdmin() ? 'you approve or fix them' : 'Divyam approves or fixes them'}. `,
    fxIsAdmin() ? el('button', {type: 'button', class: 'link', text: 'Next: Guessed links on Actions ›', onclick: () => navGoCard('actions', 'Guessed links')}) : 'Next: nothing to do here; Divyam approves or fixes them on Actions.') : null;
  const key = el('div', {class: 'legend'}, el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--good)'}), `priced and costed ${fxPct(cov.picks ? cov.costed / cov.picks : null)}`),
    el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--info)'}), `priced, no costing yet ${fxPct(cov.picks ? (cov.priced - cov.costed) / cov.picks : null)}`),
    el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--muted-2)'}), `gap ${fxPct(cov.picks ? cov.gap / cov.picks : null)}`));
  const rows = cov.reasons.map((x) => [el('span', {}, el('span', {class: x.soft ? 'note' : null, text: x.reason}), x.go ? el('div', {}, fxGo(x.go)) : null), fxLakh(x.picks), fxPct(x.share)]);
  const low = cov.coverage == null || cov.coverage < FX_COVER_MIN;
  // Round Y (D2, D3): the loom cost of running loom-days that are not priced, by reason; it is taken off the floor's and each
  // width's Profit (loom cost basis), never shared into a priced loom or head group
  const urows = (cov.unrec || []).map((x) => [el('span', {}, el('span', {text: x.reason === 'no fabric record' ? 'ran in the loom data, no fabric record' : x.reason === 'no picks' || x.reason === 'no picks woven' ? 'ran, no picks woven' : x.reason}),
    x.go ? el('div', {}, fxGo(x.go)) : x.reason === 'no fabric record' ? el('div', {class: 'note', text: 'Next: see Fabric health'})
      : x.reason === 'no picks' || x.reason === 'no picks woven' ? el('div', {class: 'note', text: 'Next: check the loom on the floor (it ran but wove nothing)'}) : null), String(x.ld), fxMoney(x.rs)]);
  return card('Coverage', `${fxLakh(cov.picks)} lakh picks in ${cov.loomdays} loom-days · priced ${fxPct(cov.coverage)} · costed ${fxPct(cov.cost_coverage)}`,
    per || null, bar, key, gl, rows.length ? table(['Reason', ['Picks', 'lakh'], 'Share'], rows, [1, 2]) : el('p', {class: 'note', text: cMon() && !cov.loomdays ? 'No loom-day in this period is in the analysis. Next: pick another period above.' : 'Every pick in the period is priced and costed.'}),
    urows.length ? el('p', {class: 'note', text: `Loom cost not recovered (loom cost basis): ${fxMoney(cov.unrec_rs)} over ${cov.unrec_ld} running loom-day${cov.unrec_ld === 1 ? '' : 's'} that are not priced. Each day's cost ÷ looms running is charged to every loom that ran; these looms' share is taken off Profit (loom cost basis) for the floor and its width, never put on a priced loom.`}) : null,
    urows.length ? table(['Loom cost not recovered', 'Loom-days', ['Loom cost', '₹']], urows, [1, 2]) : null,
    cov.norun_ld ? el('p', {class: 'note', text: `${cov.norun_ld} loom-day${cov.norun_ld === 1 ? ' has' : 's have'} picks but no run minutes in the loom data: not counted in the looms running, so ${cov.norun_ld === 1 ? 'it is' : 'they are'} charged only ${cov.norun_ld === 1 ? 'its' : 'their'} picks' share of the day's cost (the rest of POWER and the cut piece loss). Next: see Files per day on Data health.`}) : null,
    fxFoldLine(fcSum(Rr || []), Rr && Rr.S),
    fxTieLine(R),
    low ? el('p', {class: 'note', text: `Below ${FX_COVER_MIN * 100}% priced, the figures above are dimmed until more is linked and priced; they are never filled in.`}) : null);
}
// Round A7: Coverage's line on A-grade folded picks: how many priced loom-days have them (a day with its costing and folding
// figures) and the shortage the period's realisation is after; the rest are named, their rupees still count.
function fxFoldLine(T, S) {
  if (!T || !T.priced_ld) return null;
  const n = T.fp_ld, m = T.priced_ld, miss = T.nofold_ld;
  return el('p', {class: 'note', text: `A-grade folded picks (the divisor of every per folded pick figure): ${n} of the ${m} priced loom-day${m === 1 ? '' : 's'} have them, ${fxLakh(T.afold)} lakh${miss ? `; ${miss} ha${miss === 1 ? 's' : 've'} none yet (no costing or folding figures for the day): their rupees count, their per folded pick figures are left out. Next: ${tcNext()}` : ''}. Realisation is ${fxSTxt(S)}.`});
}
// Round A3 (Divyam, 24 Nov 2026; Q2): the Cost charged card is gone; this line keeps its check that every rupee of each costed
// day's cost reaches the looms (both widths, whatever width is picked): Σ loom cost against the plant's OPEX + cut piece loss (Round E2)
// (the loom cost method's total, on the basis chosen at the top). A difference names its next step.
function fxTieLine(R) {
  if (!R || !R.lc_days) return R && R.lc_nodays ? el('p', {class: 'note', text: `Loom cost check: none of the ${R.lc_nodays} costed day${R.lc_nodays === 1 ? '' : 's'} in the period has loom data yet. Next: see Files per day on Data health.`}) : null;
  if (typeof wkPut === 'function') wkPut('K10L', {charged: R.charged_lc, plant: R.plant_lc, days: R.lc_days});
  const d = R.diff_lc, okd = Math.abs(d) < 1;
  return el('p', {class: okd ? 'note' : 'err', text: `Loom cost check, both widths, ${R.lc_days} costed day${R.lc_days === 1 ? '' : 's'}: charged to the looms ${fxMoney(R.charged_lc)} (loom cost) ${okd ? '=' : '≠'} the plant's operating expenses and cut piece loss ${fxMoney(R.plant_lc)}, a difference of ${fxMoney(Math.abs(d) < 0.5 ? 0 : d)}${okd ? '.' : `: a costed day's cost did not reach the looms in full. Next: see Files per day on Data health.`}${R.lc_nodays ? ` ${R.lc_nodays} costed day${R.lc_nodays === 1 ? ' has' : 's have'} no loom data yet and ${R.lc_nodays === 1 ? 'is' : 'are'} left out.` : ''}`});
}
// K chain R2 (K2 part 1): a Realisation card made by its build function (cardFn), so a control whose effect stays in the card
// (its period, Daily / Weekly, its chart boxes) redraws that card alone; the rows by period are worked once per build (FXRC).
function fxCardFn(build) {
  return cardFn(() => { const own = !FXRC; if (own) FXRC = new Map(); try { return build(); } finally { if (own) FXRC = null; } });
}
const fxToCov = () => cMon() ? npGo('money/r-cov') : navGoCard('realisation', 'Coverage');   // MB12: on Money, its own Coverage
function drawRealisation(box, pend) {
  // K1: a card control's redraw of the tab keeps the place too (placeTake / placePut, nav.js); a page still waiting to be
  // swapped in is placed by render()
  const place = box.isConnected && !box.closest('.pg-wait') ? placeTake() : null;
  FXRC = new Map();
  try { drawRealisation0(box, pend); } finally { FXRC = null; }
  if (place && box.isConnected) { collapseAll(); fillGaps(box); fitCharts(box); placePut(place); }
}
function drawRealisation0(box, pend) {
  const C = fxCards(pend, () => drawRealisation(box, pend));
  box.className = 'fxpage';   // 18 Nov 2026: cards keep the page's 16 px gap
  box.replaceChildren(...[C.masters(), C.corr(), C.tiles(), C.day(), C.bnote(), C.pace(), C.cov(), C.trend(), C.by(), C.ot(), C.earn(), C.wf(), C.beam(), C.width()].filter((x) => x != null));   // K3: bnote and corr can be null: dropped, never printed as "null". Round A3 (ask 8): no Cost charged card; its check is the line under Coverage
  collapseTables(box);
}
// MB12: the tab's cards, each a function that draws it when it is asked for: the tab draws them all, in its own order; the Money page draws the one opened under All analysis
function fxCards(pend, redraw) {
  const C = {};
  const end = fxEnd(), RG = {}, rowsOf = (id) => fxRows(RG[id] = fxRange(id));
  const pendingFab = new Set(pend.filter((x) => x.entity === 'fabric').map((x) => FX.fabOf[x.src_id]));
  const pendingYarn = new Set(pend.filter((x) => x.entity !== 'fabric').map((x) => FX.yarnOf[x.src_id]));
  const fabPending = (u) => pendingFab.has(u) || (FX.M.fab[u] && (fcVal(FX.M.fab[u], 'lines', end) || []).some((l) => pendingYarn.has(+l.yarn) || pendingYarn.has((fcYarnRate(FX.M, +l.yarn, end) || {}).base_uid)));
  // 12 Nov 2026: tiles as on the day picked at the top of the app (the end of the period), laid out like the Actions tiles:
  // the day's figure in ₹ lakh, the change against the average of the days before it, and the last 7 days as a line.
  const asOf = end, CD = (D.complete_days || []).filter((d) => d <= asOf), last7 = CD.slice(-7), prior = plantBefore(asOf);   // MB5: the 7 plant days before, as on every tile
  const spanFrom = [last7[0], prior[0], (last7[0] || asOf).slice(0, 7) + '-01', asOf, paceFrom(asOf)].filter(Boolean).sort()[0];   // MB4: and the days the month's pace needs
  const span = fxRows({from: spanFrom, to: asOf}, false, true), byDay = new Map();   // Round A7: the tiles at the date chip's s
  for (const r of span) { if (!byDay.has(r.date)) byDay.set(r.date, []); byDay.get(r.date).push(r); }
  const sumDays = (ds) => fcSum(ds.flatMap((d) => byDay.get(d) || []));
  const DT = sumDays([asOf]), MP = {from: asOf.slice(0, 7) + '-01', to: asOf};
  const mtdOf = (d) => fcSum(span.filter((r) => r.date >= d.slice(0, 7) + '-01' && r.date <= d)), MT = mtdOf(asOf);
  if (typeof wkPut === 'function') fxWkTiles(DT, MT, byDay.get(asOf) || [], (span.lday || {})[asOf]);   // Round J: the tiles and one loom-day's steps, for their Working
  // costed: false = priced loom-days, true = costed (a costing day), 'lc' = with a loom cost profit (Round Y)
  const hasOf = (t, costed) => costed === 'lc' ? t.lc_ld : costed ? t.costed_ld : t.priced_ld;
  const dayVal = (d, k, costed) => { const t = sumDays([d]); return hasOf(t, costed) ? t[k] : null; };
  const avgPrior = (k, costed) => priorMean(prior.map((d) => [dayVal(d, k, costed), 1]));
  // Round C1 (audit #7): under ₹1 lakh the tiles show rupees (−₹321), not "−₹0.00 lakh"; a figure that rounds to zero has no
  // minus sign. lkU gives the unit beside it ("lakh", or none for rupees).
  const lk = (x) => fxLk(x), lkU = (x) => fxLkU(x);
  const spk = (vals, label) => last7.length > 1 ? el('div', {}, spark(vals, {aria: `${label}, last ${last7.length} days`, title: `${label}: ` + last7.map((d, i) => `${dfmt(d)} ${ok(vals[i]) ? lk(vals[i]) + (lkU(vals[i]) ? ' ' + lkU(vals[i]) : '') : '—'}`).join(' · ')}),
    el('div', {class: 'spk'}, el('span', {text: dfmt(last7[0])}), el('span', {}, `${last7.length} days`, el('br'), '₹'), el('span', {text: dfmt(last7.at(-1))}))) : null;
  // K3: "nothing priced" only when loom-days are in; none at all means the day (or month) has not come into the analysis yet
  const noLd = (t, mtd) => t.loomdays ? null : mtd ? `no day from ${dfmt(MP.from)} to ${dfmt(asOf)} is in the realisation analysis yet. Next: press Check now on Fabric health`
    : `${dfmt(asOf)} is not in the realisation analysis yet. Next: it comes in with the next fabric read; press Check now on Fabric health`;
  const tile = (label, t, k, ppk, ldk, costed, d, sp, sub) => {
    const has = costed ? t.costed_ld : t.priced_ld;   // nothing priced: a gap, never ₹0
    // 18 Nov 2026: fxkpi = a column with the line pinned to the foot, so the four lines and their dates sit level
    return el('div', {class: 'card kpi fxkpi', style: t.coverage == null || t.coverage < FX_COVER_MIN ? 'opacity:.55' : null}, el('div', {class: 'label', text: label}),
      el('div', {class: 'val'}, has ? lk(t[k]) : '—', has && lkU(t[k]) ? el('small', {text: lkU(t[k])}) : null, has ? fxGuessTag(t) : null),
      el('div', {class: 'note', text: has ? `${ok(t[ppk]) ? fxPaise(t[ppk]) + ' paise per folded pick' : 'per folded pick: costing not in yet'} · ${fxMoney(t[ldk])} per loom per day${sub ? ' · ' + sub : ''}` : (costed && t.priced_ld ? `no costing for ${dfmt(asOf)} yet: profit shows once that day's costing file is read${sp ? '. The line shows the days that have it' : ''}` : noLd(t, t === MT) || 'nothing priced')}), d,
      sp ? el('div', {class: 'kfoot'}, sp) : null);
  };
  const dl = (k, costed) => { const c = dayVal(asOf, k, costed), {v: p, n} = avgPrior(k, costed), big = ok(p) && fcLkBig(c - p);   // Round C1: a change under ₹1 lakh in rupees
    return ok(c) ? delta(c, p, true, (x) => big ? '₹' + (x / 1e5).toFixed(2) : '₹' + Math.round(x).toLocaleString('en-IN'), big ? ' lakh' : '', n) : null; };
  const spv = (k, costed) => spk(last7.map((d) => dayVal(d, k, costed)), k === 'sale' ? 'Sale value' : k === 'real' ? 'Realisation' : 'Profit (loom cost basis)');
  // Round Y (design item 1): Profit on the loom cost basis as the headline (₹ lakh, paise/pick, ₹ per loom per day over the
  // loom-days running, and the loom cost not recovered it includes, which opens Coverage).
  // The change against the earlier days and the 7-day line follow the loom cost basis. On a phone the label is short.
  // Round A3 (risk D): the loom-days whose loom cost is not recovered, those that wove no picks named apart
  const uTxt = (T) => fcNpTxt(T, false);   // MB1: one wording with Over break-even
  const ptile = (T, label, sm, mtd) => {
    const has = T.lc_ld > 0, why = Object.keys(T.lc_gaps)[0], on = mtd ? `${dfmt(MP.from)} to ${dfmt(asOf)}` : dfmt(asOf);
    // Round A3 (risk C): nothing priced, but looms ran: the profit stays a gap and the loom cost not recovered is named
    const gap = !T.loomdays ? noLd(T, mtd) : !T.priced_ld ? `nothing priced${T.unrec_only ? `; ${fxMoney(T.unrec)} loom cost not recovered on ${on}` : ''}. Next: see Coverage on this tab`
      : T.unrec_only ? `nothing with a loom cost profit; ${fxMoney(T.unrec)} loom cost not recovered on ${on}. Next: see Coverage on this tab`
      : mtd ? `no day this month up to ${dfmt(asOf)} has a loom cost profit yet: a day needs its costing, its loom data and a priced head group. Next: see Files per day on Data health, then Coverage on this tab`
      : !T.costed_ld ? `no costing for ${dfmt(asOf)} yet: profit shows once that day's costing file is read${last7.length > 1 ? '. The line shows the days that have it' : ''}. Next: see Files per day on Data health`
      : why === 'no loom ran' ? `no loom ran on ${dfmt(asOf)} in the loom data, so there is no loom cost to share. Next: pick another day with the date chip`
      : `no loom data for ${dfmt(asOf)}: the loom cost basis needs the looms that ran that day. Next: see Files per day on Data health`;
    return el('div', {class: 'card kpi fxkpi fxprof' + (mtd ? ' fxpmtd' : ''), style: T.coverage == null || T.coverage < FX_COVER_MIN ? 'opacity:.55' : null},
      el('div', {class: 'label', 'data-sm': sm, text: label}),
      el('div', {class: 'val'}, has ? lk(T.profit_lc) : '—', has && lkU(T.profit_lc) ? el('small', {text: lkU(T.profit_lc)}) : null, has ? fxGuessTag(T) : null),
      el('div', {class: 'note'}, has ? [ok(T.profit_lc_pp) ? fxPaise(T.profit_lc_pp) + ' paise per folded pick' : fxGapTip('per folded pick: costing not in yet'), ` · ${fxMoney(T.profit_lc_ld)} per loom per day`] : gap),
      has && T.unrec > 0 ? el('button', {type: 'button', class: 'link fxunrec', title: mtd ? `Open Coverage on this tab: ${T.unrec_ld} loom-day${T.unrec_ld === 1 ? '' : 's'}${T.nopick_ld ? `, ${T.unrec_ld - T.nopick_ld} not priced, ${T.nopick_ld} with no picks woven` : ' not priced'}` : 'Open Coverage on this tab', onclick: fxToCov,
        text: `incl. ${fxMoney(T.unrec)} loom cost not recovered (${uTxt(T)}) ›`}) : null,   // Round A10 (advisory (d)): the month to date names its loom-days too
      mtd ? el('span', {class: 'delta flat', text: on}) : dl('profit_lc', 'lc'),
      last7.length > 1 ? el('div', {class: 'kfoot'}, mtd ? (() => { const v = last7.map((d) => { const t = mtdOf(d); return t.lc_ld ? t.profit_lc : null; }); return spk(v, 'Profit (loom cost basis), month to date'); })() : spv('profit_lc', 'lc')) : null);
  };
  // Round A3 (ask 3): the sale value tile gives the weighted average sale rate a metre (sale value ÷ priced metres)
  const stile = () => {
    const T = DT, has = T.priced_ld > 0 && T.fmetres > 0;   // Round A7: the average sale rate a metre is per folded metre (it does not change)
    return el('div', {class: 'card kpi fxkpi', style: T.coverage == null || T.coverage < FX_COVER_MIN ? 'opacity:.55' : null}, el('div', {class: 'label', text: 'Sale value at prevailing rate'}),
      el('div', {class: 'val'}, has ? lk(T.sale) : '—', has && lkU(T.sale) ? el('small', {text: lkU(T.sale)}) : null, has ? fxGuessTag(T) : null),
      el('div', {class: 'note', text: has ? `₹${f2(T.sale / T.fmetres)} a metre on average (${f0(T.fmetres)} folded m priced) · covers ${fxPct(DT.coverage)} of picks` : noLd(T) || 'nothing priced. Next: see Coverage on this tab'}),
      dl('sale'), last7.length > 1 ? el('div', {class: 'kfoot'}, spv('sale')) : null);
  };
  // Round A3: one profit, the loom cost basis, in the tables' three profit columns
  const PL = 'Profit (loom cost)';
  // Round A7: per-pick columns per A-grade folded pick, and the folded cost per pick of the same priced loom-days
  const colsOf = () => ['', 'Loom-days', ['Picks', 'lakh'], ['Sale value', '₹'], ['Realisation', '₹'], [PL, '₹'], ['Realisation', 'paise per folded pick'], ['Folded cost per pick', 'paise'], [PL, 'paise per folded pick'], [PL, '₹/loom/day'], 'Priced', 'Costed'];
  const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  // every row opens the loom-days behind it (R1); the name inside still opens the app's own loom or head-group panel
  const grow = (name, t, mark, title, lab, basis, withU) => {
    const cc = t.lc_coverage;
    const pr = (v) => t.priced_ld ? fxMoney(v) : '—', co = (v) => t.lc_ld ? fxMoney(v) : '—';   // nothing priced or costed: a dash, never ₹0
    const cells = [el('span', {}, name, mark ? el('span', {class: 'pill warn', text: 'pending change', style: 'margin-left:6px'}) : null, t.priced_ld ? fxGuessTag(t) : null, ((n) => n ? pfTag(n === t.loomdays ? 'plant figure' : `plant figure, ${n} of ${t.loomdays} loom-days`) : null)(new Set((t.rows || []).filter((r) => r.plant).map((r) => r.date + '|' + r.loom)).size)), String(t.loomdays), fxLakh(t.picks), pr(t.sale), pr(t.real),
    // numbers review (Round A7): realisation over the same loom-days as folded cost and profit, when it has any
      co(t.profit_lc), fxPaise(ok(t.real_fp_lc) ? t.real_fp_lc : t.real_fp), fxPaise(t.lc_ld ? t.cost_fp : null), fxPaise(t.lc_ld ? t.profit_lc_pp : null), co(t.profit_lc_ld),
      el('span', {class: t.coverage < FX_COVER_MIN ? 'pill warn' : 'note', text: fxPct(t.coverage)}),
      el('span', {class: cc < t.coverage - 1e-9 ? 'pill warn' : 'note', text: fxPct(cc), title: 'Share of picks with a loom cost profit: a day with no costing or no loom data yet has realisation but no profit'})];
    const open = () => fxDaysPanel(title, lab, t.rows, withU);
    return el('tr', {class: 'pick', tabindex: '0', title: 'Open the loom-days behind this row', onclick: open, onkeydown: (e) => { if (e.key === 'Enter') open(); }}, cells.map((c, i) => el('td', {class: nums.includes(i) ? 'num' : null}, c)));
  };
  const byWOf = (rows) => fcGroup(rows, (r) => r.width + ' cm', true);   // Round Y: a width carries the loom cost not recovered of its own looms not priced (D3)
  // Round A3 (ask 1): As sold is the only basis on this tab; no basis bar (Head-group links keep each link's own record)
  // ---- trend: realisation, profit and sale value per pick (weighted by picks week by week), approval markers, a click opens the day
  // K chain R2: built by a function (cardFn) so its period, Daily / Weekly and chart boxes redraw this card alone
  const trendCardB = () => {
  const rows = rowsOf('trend'), P = RG.trend, tcov = fcCoverage(rows);
  const daily = fcGroup(rows, (r) => r.date, true).sort((a, b) => a.key.localeCompare(b.key)).map((d) => Object.assign(d, {date: d.key}));
  const marks = FXAPP.filter((m) => m.date >= P.from && m.date <= P.to).map((m) => ({date: m.date, text: m.text}));
  const anyVal = daily.some((d) => ok(d.real_fp));
  if (typeof wkPut === 'function') { const d = daily.slice().reverse().find((x) => ok(x.real_fp)); wkPut('K13', d ? {date: dfmt(d.date), real: d.real, picks: d.afold} : null); }   // Round J; Round A7: ÷ A-grade folded picks
  // Round A3 (ask 5): no per pick profit line. Risk C: a week adds up its days' rupees, so a day with nothing priced takes its
  // loom cost not recovered off the week's profit (it is a gap in the daily line)
  // Round A7: a week's profit per folded pick is weighted by its days' A-grade folded picks
  const lcWeek = (L) => { const c = L.reduce((a, d) => a + (d.lc_ld && ok(d.profit_lc_pp) ? d.afold_lc : 0), 0); return c > 0 ? 100 * L.reduce((a, d) => a + (d.lc_ld ? d.profit_lc : d.unrec_only ? -d.unrec : 0), 0) / c : null; };
  // Round C2a (Divyam, 28 Nov 2026, audit #3): two panels on one date axis. Top: Realisation against Cost per folded pick
  // (loom cost) (= the loom cost and loom cost not recovered (Round E2: no own B grade) of the loom-days with a loom cost, ÷ their A-grade
  // folded picks; Costing's Realisation against cost per pick line), the gap shaded; Sale value a box, off at the start.
  // Bottom: Profit (loom cost) per folded pick as bars either side of 0. A week's cost adds its days' rupees like its profit
  // (lcWeek), so a day with nothing priced puts its loom cost not recovered in that week's cost too.
  // numbers review (Round C2a): on a day with a loom cost the realisation line is that of the loom-days with a loom cost (the
  // Realisation tab's tables do the same, Round A7), so the shading equals the profit bar; a day priced but not costed keeps
  // the realisation of every priced loom-day (no cost line, no shading); a week takes its loom-cost days when it has any
  const realLc = (d) => ok(d.real_fp_lc) && d.afold_lc > 0 ? d.real_fp_lc : d.real_fp, realW = (d) => ok(d.real_fp_lc) && d.afold_lc > 0 ? d.afold_lc : d.afold;
  const realWeek = (L) => { const lc = L.filter((d) => ok(d.real_fp_lc) && d.afold_lc > 0), U = lc.length ? lc : L.filter((d) => ok(d.real_fp) && d.afold > 0), W = U.reduce((a, d) => a + realW(d), 0); return W > 0 ? U.reduce((a, d) => a + realLc(d) * realW(d), 0) / W : null; };
  const lcCostWeek = (L) => { const c = L.reduce((a, d) => a + (d.lc_ld && ok(d.cost_fp_u) ? d.afold_lc : 0), 0); return c > 0 ? 100 * L.reduce((a, d) => a + (d.lc_ld && ok(d.cost_fp_u) ? d.cost_fp_u * d.afold_lc / 100 : d.unrec_only ? d.unrec : 0), 0) / c : null; };
  const trend = anyVal ? twinDay('fx', daily, [], {id: 'fx-trend', aria: 'Realisation against cost and sale value per folded pick', fmt: f2, marks, shade: ['real', 'cost'], onPick: (d) => fxDaysPanel(dfmt(d), `every loom on ${dfmt(d)} · As sold`, rows.filter((r) => r.date === d), true)}, [
      {key: 'real', name: 'Realisation', get: realLc, agg: 'w', w: realW, wk: realWeek, color: CSL.real, avg: false},
      {key: 'cost', name: 'Cost per folded pick (loom cost)', get: (d) => d.lc_ld ? d.cost_fp_u : null, agg: 'w', w: (d) => d.lc_ld && ok(d.cost_fp_u) ? d.afold_lc : null, wk: lcCostWeek, color: CSL.cost, avg: false},
      {key: 'sale', name: 'Sale value', get: (d) => d.sale_fp, agg: 'w', w: (d) => d.afold, color: CSL.sale, dash: true, avg: false}], ['real', 'cost'],
      {key: 'lc', name: 'Profit (loom cost)', head: `Profit (loom cost) per folded pick, paise${fxBTxt()}`, aria: 'Profit (loom cost basis) per folded pick by day', get: (d) => d.lc_ld ? d.profit_lc_pp : null, agg: 'w', w: (d) => d.lc_ld && ok(d.profit_lc_pp) ? d.afold_lc : null, wk: lcWeek, color: CSL.profit})
    : el('div', {class: 'empty'}, `Nothing priced in this period${tcov.reasons.length ? ': ' + tcov.reasons[0].reason + ` (${fxPct(tcov.reasons[0].share)} of picks)` : ''}. `, tcov.reasons.length && tcov.reasons[0].go ? fxGo(tcov.reasons[0].go) : cMon() ? `Next: see ${fxCovAt()}, or pick another period above.` : null);
  return card('Trend', `Paise per A-grade folded pick each day${cWeekly('fx', daily.length) ? ', week by week (weighted by A-grade folded picks)' : ''} · ${fxSTxt(rows.S, true)}${fxBTxt()}`, fxPerBar('trend', redraw, viewSeg('fx', daily.length), fxWk('real', end)), trend,
    anyVal ? fxGuessLine(rows, 'The days on this chart') : null,
    marks.length ? el('p', {class: 'note', text: `Short ticks at the top of the chart: days a money approval took effect (${marks.map((m) => dfmt(m.date)).join(', ')}). Point at a tick to read it; point at or tap that day on the chart and its dashed line shows.`}) : null,
    ...notePh('Two panels on one date axis. Top: Realisation (sale value less yarn) against Cost per folded pick (loom cost): each loom\'s loom cost and the loom cost not recovered, ÷ the A-grade folded picks of the loom-days with a loom cost. Green shading: realisation above cost; red: below. Sale value (dashed) is a box above the chart. Bottom: Profit (loom cost) per folded pick as bars, green above 0, red below. A day with nothing priced breaks the lines and has no bar ("—" in the details bar); week by week its loom cost not recovered is still taken off. On a day with a loom cost, realisation is that of the loom-days with a loom cost (as in the tables below), so the shading is the profit bar; a day priced but not costed yet shows realisation alone. Dotted lines: each line\'s period average. Point at or tap a day for its figures, then Open this day for its loom-days. Next: for a day with no bar, see Coverage on this tab.',
      'Top: realisation against cost per folded pick, the gap shaded (green above, red below). Bottom: profit bars. Dotted: period averages. A day with nothing priced has no bar. Tap a day, then Open this day. Next: for a day with no bar, see Coverage on this tab.'));
  };
  // 12 Nov 2026 (Divyam): the ranking card is gone; By loom / By head group (with its Profit / Realisation / per pick switch)
  // sits right after Trend.
  // ---- per-pick waterfall for the plant (each row's panel has its own)
  // K chain R2: built by a function (cardFn) so its period redraws this card alone
  const wfCardB = () => {
  const wfRows = rowsOf('wf'), wcov = fcCoverage(wfRows), Wf = fcWaterfall(wfRows, 'lc');   // Round A3: the loom cost basis only
  if (typeof wkPut === 'function') wkPut('K9', Wf ? {basis: 'lc', sale: Wf.sale, yarn: Wf.yarn, conv: Wf.conv, bgrade: Wf.bgrade, unrec: Wf.unrec, picks: Wf.picks} : null);   // Round J
  const wfWhy = Object.keys(fcSum(wfRows).lc_gaps)[0], WD = Wf ? fcWfDraw(Wf.steps, 2) : null;
  return card('Per folded pick: sale value to profit', Wf ? `paise per A-grade folded pick over the ${Wf.loomdays} costed loom-days · As sold · loom cost basis${fxBTxt()} · ${fxSTxt(wfRows.S, true)}` : 'paise per A-grade folded pick', fxPerBar('wf', redraw, null, fxWk('lc', end)),
    // Round C2a (Divyam, 28 Nov 2026, audit #17): steps that round to 0.00 left out and named; costs grey, the profit bar green
    // or red by its sign; then a second bridge from Realisation to Profit on its own axis, so the profit can be read
    WD ? fxGuessLine(wfRows, 'The steps') : null,
    WD ? waterfall(WD.steps, 'Sale value to profit per folded pick, whole plant', null, {grey: true, dec: 2}) : el('p', {class: 'empty', text: !wcov.priced ? 'Nothing priced in this period. Next: see Coverage on this tab.' : !wcov.costed ? 'Nothing costed yet in this period: the waterfall needs a costing day. Next: see Files per day on Data health.'
      : `No loom cost profit in this period: ${wfWhy || 'not worked out'}. Next: see Files per day on Data health.`}),
    WD ? el('div', {class: 'legend'}, el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--muted-2);opacity:.75'}), 'sale value and realisation'), el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--muted)'}), 'what each cost takes'),
      el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--good)'}), el('span', {class: 'sq', style: 'background:var(--bad)'}), 'profit, or a loss')) : null,
    WD && WD.zero.length ? el('p', {class: 'note', text: `Left out of the chart, 0.00 paise per folded pick in this period: ${WD.zero.join(', ')}. Next: nothing to do; their rupees are in the line under the chart.`}) : null,
    WD && WD.tail ? el('div', {}, el('h4', {class: 'trh', text: `Realisation to profit, zoomed${fxBTxt()}`}), waterfall(WD.tail, 'Realisation to profit per folded pick, whole plant', null, {grey: true, dec: 2})) : null,
    Wf ? el('p', {class: 'note', text: `Every step ÷ ${fxLakh(Wf.picks)} lakh A-grade folded picks${Wf.nofold_ld ? ` (${Wf.nofold_ld} loom-day${Wf.nofold_ld === 1 ? '' : 's'} with no A-grade folded picks yet left out: no costing or folding figures for the day. Next: ${tcNext()})` : ''}. Sale at A grade's rate ${fxMoney(Wf.sale)} − standard yarn ${fxMoney(Wf.yarn)} = realisation at A grade's rate ${fxMoney(Wf.real)}; − loom cost ${fxMoney(Wf.conv)} − B grade below A rate ${fxMoney(Wf.bgrade)} − the loom cost not recovered ${fxMoney(Wf.unrec)} (${Wf.unrec_ld} loom-day${Wf.unrec_ld === 1 ? '' : 's'} not priced) = profit ${fxMoney(Wf.profit)}, loom cost basis. Costed loom-days only, so the steps add up exactly. Tap any row below for the same chart for that loom or head group.`}) : null);
  };
  Object.assign(C, {
    masters: () => el('p', {class: 'note', text: `Masters as of ${FX.M.version ? fxWhen(FX.M.version.at) : '—'} · ${FX_BASIS_NOTE[FC_ASSOLD]}${fxBName() ? ` · profit and costs on ${fxBName()} (the switch at the top)` : ''}`}),
    corr: () => fxCorrectionsCard(FXCOR),
    tiles: () => el('div', {class: 'kpis fx6'},   // Round A3: six tiles, 3 × 2 from 720 px, 2 × 3 on a phone
      stile(),
      tile('Realisation', DT, 'real', 'real_fp', 'real_ld', false, dl('real'), spv('real')),
      fxBeTile(asOf, DT, W === 'all' ? DT : fcSum(fxRows({from: asOf, to: asOf}, true, true))),   // MB1: break-even is the whole plant's, so its gap is too
      ptile(DT, 'Profit (loom cost basis)', 'Profit · loom cost'),
      tile('Realisation, month to date', MT, 'real', 'real_fp', 'real_ld', false, el('span', {class: 'delta flat', text: `${dfmt(MP.from)} to ${dfmt(asOf)}`}),
        last7.length > 1 ? (() => { const v = last7.map((d) => { const t = mtdOf(d); return t.priced_ld ? t.real_ld : null; }); return el('div', {}, spark(v, {aria: 'Month-to-date realisation per loom per day, last days', title: 'Month to date, ₹ per loom per day: ' + last7.map((d, i) => `${dfmt(d)} ${fxMoney(v[i])}`).join(' · ')}),
          el('div', {class: 'spk'}, el('span', {text: dfmt(last7[0])}), el('span', {}, `${last7.length} days`, el('br'), '₹/loom/day'), el('span', {text: dfmt(last7.at(-1))}))); })() : null),
      ptile(MT, 'Profit, month to date (loom cost basis)', 'Profit · MTD', true)),
    // K3 (audit B3): a day with no loom-days in the analysis is a gap with its next step, never "0.00 lakh picks in 0 loom-days"
    day: () => !DT.loomdays ? el('p', {class: 'note', text: `${dfmt(asOf)} is not in the realisation analysis yet: it has no loom-days here, so its tiles show "—" (the loom tabs and the Daily Brief read the day's loom data directly). A day's loom-days come in with the next fabric read, which the first Daily run from 09:00 IST and the first from 15:00 IST start. Next: wait for that read, or press Check now on Fabric health; the tiles fill in once it has run.`})
    : el('p', {class: 'note', text: `${dfmt(asOf)}: ${fxLakh(DT.picks)} lakh picks in ${DT.loomdays} loom-days, ${DT.priced_ld} priced${((t) => t ? ` (${t})` : '')(pfNote([asOf]))}. Sale value and realisation are on folded metres, ${fxSTxt(span.S)}; per-pick figures are per A-grade folded pick (picks × (1 − its quality's folding %) − B grade picks − cut piece picks)${DT.nofold_ld ? `; ${DT.nofold_ld} priced loom-day${DT.nofold_ld === 1 ? ' has' : 's have'} no A-grade folded picks yet (no costing or folding figures for the day): left out of the per folded pick figures, their rupees count. Next: ${tcNext()}` : ''}. The tiles are the day picked at the top (and its month to date); each card below has its own period and names its shortage when it differs.`}),
    bnote: () => fxBNote(byDay.get(asOf) || [], asOf),
    pace: () => fxPaceCard(span, asOf),   // MB4
    cov: () => fxCardFn(() => { const cr = rowsOf('cov'); return fxCoverageCard(fcCoverage(cr), fxPerBar('cov', redraw, null, fxWk('cov', end)), fcReconcile(fxRows(RG.cov, true), fxInput().costing), cr); }),   // K chain R2: each card by its build function
    trend: () => fxCardFn(trendCardB),
    by: () => fxCardFn(() => fxByCard(fabPending, rowsOf('by'), RG.by, grow, colsOf, nums, redraw)),
    ot: () => fxCardFn(() => fxOverTimeCard(rowsOf('ot'), RG.ot, redraw)),   // Round V2, item 4a
    earn: () => fxCardFn(() => fxEarnCard(rowsOf('earn'), RG.earn, redraw)),   // MB4
    wf: () => fxCardFn(wfCardB),
    beam: () => fxCardFn(() => fxBeamLossCard(redraw)),   // BM chain BM4
    width: () => { const widthRows = rowsOf('width'), byW = byWOf(widthRows); return card('By width', 'Click a row for its loom-days. Profit on the loom cost basis' + fxBOn() + '; a width\'s profit includes the loom cost not recovered of its looms not priced, so its realisation − folded cost − that loom cost ÷ its A-grade folded picks = its profit per folded pick.', fxPerBar('width', redraw, null, fxWk('real', end)),
      ...fxWidthBars(byW, fcSum(widthRows, true)),
      table(['Width', ...colsOf().slice(1)], byW.map((g) => grow(g.key, g, false, g.key, RG.width.label, 'lc', true)), nums)); }});
  return C;
}

// Round C2a (Divyam, 28 Nov 2026, audit #44): By width as split bars above its table, the form of Realisation per pick by quality:
// each width's (and both widths') realisation per folded pick of the loom-days with a loom cost, against its cost per folded pick
// including the loom cost not recovered (cost_fp_u, the Total row's cost there): grey covered, green profit, red not covered; the
// difference is its profit per folded pick (profit_fp). A width with no loom cost profit is named, not drawn.
function fxWidthBars(byW, all) {
  const rows = [...byW.map((g) => ({lab: g.key, t: g})), {lab: 'Both widths', t: all}];
  const fig = (t) => ok(t.real_fp_lc) && ok(t.cost_fp_u) ? {real: t.real_fp_lc, cost: t.cost_fp_u, profit: t.profit_fp} : null;
  const R = rows.filter((r) => fig(r.t)), out = rows.filter((r) => !fig(r.t)).map((r) => r.lab);
  const sg2 = (v) => `${v >= 0 ? '+' : '−'}${fxPaise(Math.abs(v))}`;
  return [R.length ? signedBars(R.map((r) => { const f = fig(r.t), d = fcRealLessFold(f.real, f.cost);
    return {label: r.lab, v: f.real, split: {cost: f.cost, ...d}, text: `${fxPaise(f.real)} · ${sg2(f.profit)}`,
      title: `${r.lab}: realisation ${fxPaise(f.real)} against cost ${fxPaise(f.cost)} paise per folded pick (incl. the loom cost not recovered) = profit ${sg2(f.profit)}${fxBOn()}`}; }),
    {aria: 'Realisation against cost per folded pick by width', axis: 'paise per A-grade folded pick', fmt: fxPaise, labelW: 120, wideText: true, nosort: true}) : null,
    R.length ? el('div', {class: 'legend'}, el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--muted-2);opacity:.55'}), 'realisation covering the cost'), el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--good)'}), 'profit'), el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--bad)'}), 'cost not covered'), el('span', {class: 'lg', text: 'beside each bar: realisation · profit, paise per folded pick'})) : null,
    out.length ? el('p', {class: 'note', text: `Not drawn, no loom cost profit in this period: ${out.join(', ')}. Next: see Coverage on this tab.`}) : null];
}
// ---- MB4 (Divyam, 25 Dec 2026; app audit changes 25, 26 and 32; money, so Admin and Owner only, as this tab): what a quality and a loom earns (fcEarnOf), the price a quality needs
// (fcPriceNeed), and the month at this pace (monthPace, calc.js). By quality | By loom, and prices as billed | after vatav, are kept with the email.
let FXEARNV = 'q', FXEARNP = 'bill';
vcOne('w2-fx-earn-view', ['q', 'loom'], (v) => { FXEARNV = v; });
vcOne('w2-fx-earn-price', ['bill', 'net'], (v) => { FXEARNP = v; });
const FX_EARNQ = 'What each quality earns, and the price it needs', FX_EARNL = 'What each loom earns';
const fxMet = (x) => !ok(x) ? '—' : '₹' + f2(x);   // ₹ a metre
// The prices of one quality as shown, to the paisa, so that now − even = room on the screen too. net: after vatav (× (1 − vatav)), else as billed
function fxPriceAt(N, net) {
  const k = net ? 1 - ((N && N.vat) || 0) : 1, r2 = (v) => Math.round(v * 100) / 100, at = (v) => ok(v) ? r2(v * k) : null, now = at(N && N.now), even = at(N && N.even);
  return {now, even, never: at(N && N.never), room: ok(now) && ok(even) ? r2(now - even) : null};
}
const fxRoomTxt = (v) => v === 0 ? 'at its price' : `${fxMet(Math.abs(v))} ${v < 0 ? 'short' : 'spare'}`;
const fxRoom = (v) => !ok(v) ? el('span', {text: '—'}) : el('span', {class: 'pill ' + (v < 0 ? 'bad' : 'good'), 'data-sort': String(v), text: fxRoomTxt(v)});
const FX_NOLC_NEXT = 'pick a longer period, or see Files per day on Data health';
// The words on a quality's prices: where they rest on part of its loom-days, or on a price that changed. '' when there is nothing to say
const fxPriceWhy = (N, next) => [N.changed ? `its price changed in these days (each day is worked at its own; "now" is the one of ${dfmt(N.date)})` : '', N.other ? `${N.other} loom-day${N.other === 1 ? '' : 's'} on another fabric record left out of its prices` : '',
  N.why === 'no loom cost profit' ? 'no loom-day on its latest fabric record has its loom cost and cost lines yet, so its Never below and Price to break even are not known (' + (next || FX_NOLC_NEXT) + ')' : ''].filter(Boolean).join('; ');
// The same words for a list of qualities; on a phone, when the list is long, each reason once with how many it is true of, and what to do
function fxPriceNote(L) {
  const no = L.filter((g) => g.N.why === 'no loom cost profit').length, rest = L.filter((g) => g.N.changed || g.N.other).length;
  return !L.length ? [] : noteMax(`Prices: ${L.map((g) => `${g.name}: ${fxPriceWhy(g.N)}`).join('. ')}.`, ['Prices:',
    no ? `${no} ${no === 1 ? 'quality has' : 'qualities have'} no Never below and Price to break even yet, as no loom-day on ${no === 1 ? 'its' : 'their'} latest fabric record has its loom cost and cost lines. Next: ${FX_NOLC_NEXT}.` : '',
    rest ? `${rest} ${rest === 1 ? 'quality\'s prices rest' : 'qualities\' prices rest'} on part of ${rest === 1 ? 'its' : 'their'} loom-days, or on a price that changed in these days.` : '', 'Each is named on a laptop.'].filter(Boolean).join(' '));
}
const fxEarnNext = (w) => w === 'the day\'s cost lines are not in' || w === 'no costing for the day' ? tcNext() : fxLcNext(w);
// What these rows' loom-days left out of the card were, in one line ([]: none); of: what the rows are, for a phone's short words when the list is long
const fxEarnOut = (list, of = 'rows') => !list.length ? [] : noteMax(`Loom-days left out, never counted as ₹0: ${list.map((x) => `${x.name} (${x.E.out}: ${x.E.why})`).join('; ')}. Next: ${fxEarnNext(list[0].E.why)}.`,
  `Loom-days left out, never counted as ₹0: ${list.reduce((a, x) => a + x.E.out, 0)}, of ${list.length} ${of} (most: ${list[0].E.why}). Each is named on a laptop. Next: ${fxEarnNext(list[0].E.why)}.`);
// The rows of the card, worst first, and what is in none of them (MB12: the Money page's table is made of the same). from: a row's own first day, for its loom's name
function fxEarnRows(RF, q, from, to) {
  const G = fcGroup(RF, q ? (r) => r.hg + '|' + r.width : (r) => String(r.loom)).map((g) => ({...g, name: q ? g.key.replace('|', ' · ') : loomQ(g.key, from(g.key), to), E: fcEarnOf(g.rows), N: q ? fcPriceNeed(g.rows) : null}));
  const P = G.filter((g) => g.E.ld > 0).sort((a, b) => a.E.earns_ld - b.E.earns_ld), T = fcEarnOf(RF), gaps = G.filter((g) => !g.priced_ld), wait = G.filter((g) => g.priced_ld && !g.E.ld);
  if (typeof wkPut === 'function') {
    const g = P[0], n = q ? P.find((x) => ok(x.N.even)) : null;
    wkPut('K16', g ? {name: g.name, ld: g.E.ld, real: g.E.real, stop: g.E.stop, fix: g.E.fix} : null);
    wkPut('K17', n ? {name: n.name, now: n.N.now, avg: n.N.avg, units: n.N.units, prof: n.N.prof, earns: n.N.earns, vat: n.N.vat || 0, ld: n.N.ld} : null);
  }
  return {G, P, T, gaps, wait};
}
// How many are short of their price (By quality) or at a loss (By loom), and what a loom-day has to earn
function fxEarnLead({P, T}, q, net) {
  const short = q ? P.filter((g) => { const x = fxPriceAt(g.N, net); return ok(x.room) && x.room < 0; }) : P.filter((g) => g.E.profit_ld < 0), dead = P.filter((g) => g.E.earns_ld < 0), nk = q ? P.filter((g) => !ok(fxPriceAt(g.N, net).room)).length : 0;
  return el('p', {class: 'fxlead'}, el('b', {text: nk === P.length ? 'No price to break even is known yet' : short.length ? `${short.length} of ${P.length} ${q ? (P.length === 1 ? 'quality is' : 'qualities are') : (P.length === 1 ? 'loom is' : 'looms are')} ${q ? 'below the price to break even' : 'at a loss after the full loom cost'}` : `No ${q ? 'quality is below the price to break even' : 'loom is at a loss after the full loom cost'}`}), nk && nk < P.length ? ` (${nk} of ${P.length} not known yet)` : null,
    `. A loom that earns less than about ${fxMoney(T.fix_ld)} a day, its share of the costs that run either way, is at a loss; as long as it earns anything, it brings in more than a loom that stands.${dead.length ? ` ${dead.length === 1 ? `${dead[0].name} earns` : `${dead.length} earn`} less than nothing.` : ''}`);
}
// The words under it: how the figures are worked, a quality's prices, and every loom-day left out, with the next step. more: notes of the card itself, after the first
const fxEarnNotes = ({P, gaps, wait}, RF, q, more = []) => [
  ...notePh(`Earns = realisation less the costs that stop when the loom stops: its compressor share, the other power, cut pieces, warping, transport and packing. Profit (loom cost) also takes its share of what runs either way: instalment, staff, labour, maintenance and the rest.${q ? ' Price to break even: the price at which profit would have been ₹0. Never below: the price at which it earns nothing; under it every metre costs more than it brings in, and the loom is better standing.' : ''} Next: ${q ? 'where one is short, charge at least its price to break even, or give its looms to a quality that earns more' : 'on a loom that earns little, plan a quality that earns more at its next beam'}.`,
    `Earns = realisation less the costs that stop with the loom; profit also takes its share of the rest. ${q ? 'At its price to break even profit is ₹0; at Never below it earns nothing. Next: where one is short, raise its price, or give its looms to a quality that earns more.' : 'Next: on a loom that earns little, plan a quality that earns more at its next beam.'}`),
  ...more,
  ...fxPriceNote(P.filter((g) => q && fxPriceWhy(g.N))),
  ...fxEarnOut([...P, ...wait].filter((g) => g.E.out > 0).sort((a, b) => b.E.out - a.E.out), q ? 'qualities' : 'looms'),
  P.some((g) => g.loomdays > g.E.ld + g.E.out) ? el('p', {class: 'note', text: `"n of m loom-days": the others were not priced, or are left out as named here, so they are in no figure of the row. Next: see Coverage on this tab.`}) : null,
  ...(gaps.length ? noteMax(`Not priced, so no figure (never ₹0): ${gaps.map((g) => g.name).join('; ')}. Next: see Coverage on this tab.`, `Not priced, so no figure (never ₹0): ${gaps.length} ${q ? 'qualities' : 'looms'}. Next: see Coverage on this tab.`) : []),
  fxGuessLine(RF, 'These figures')];
// Worst first, on its main figure (the one that earns least); By loom also Since beam changeover, each loom over its own days (fxBeamRows, as By loom above it)
function fxEarnCard(rows, range, redraw) {
  const LB = range.beam || null; if (LB) rows = fxBeamRows(rows, LB);
  const q = FXEARNV === 'q', from = (l) => LB ? LB.by.get(+l).days[0] : range.from, net = FXEARNP === 'net', title = q ? FX_EARNQ : FX_EARNL, hf = q ? null : hgf(), RF = hf ? rows.filter((r) => hgfIn(r, hf)) : rows;
  const seg = (lab, opts, cur, set) => el('div', {class: 'seg', role: 'group', 'aria-label': lab}, opts.map(([v, x]) => el('button', {type: 'button', 'aria-pressed': cur === v ? 'true' : 'false', text: x, onclick: (e) => { set(v); redrawCard(e.currentTarget, redraw); }})));
  const X = fxEarnRows(RF, q, from, range.to), {P, T} = X;
  const bar = [fxPerBar('earn', redraw, null, fxWk('earn', fxEnd())), el('div', {class: 'toolbar'}, seg('What each earns, by', [['q', 'By quality'], ['loom', 'By loom']], FXEARNV, (v) => { FXEARNV = v; vcSet('w2-fx-earn-view', v); }),
    q ? seg('Prices', [['bill', 'Prices as billed'], ['net', 'After vatav']], FXEARNP, (v) => { FXEARNP = v; vcSet('w2-fx-earn-price', v); }) : null, hgfBar(rows, q ? {hgView: 'By quality'} : {}))];
  const sub = `${range.label} · ₹ a loom a day${q ? `, and ₹ a metre ${net ? 'after vatav' : 'as billed'}` : ''}${fxBTxt()}`;
  if (hf && !RF.length) return card(title, sub, ...bar, hgfEmpty((n) => `No loom ran ${n} in this period`, {period: true}));
  if (LB && !RF.length) return card(title, sub, ...bar, perEmpty(range), perBeamNote(LB));
  if (!P.length) return card(title, sub, ...bar, el('p', {class: 'empty', text: !T.out ? 'Nothing priced in this period. Next: see Coverage on this tab.' : `Nothing to show yet: ${T.why}. Next: ${fxEarnNext(T.why)}.`}));
  const m = (v) => el('span', {'data-sort': String(Math.round(v)), text: fxMoney(v)}), loss = (v) => el('span', {'data-sort': String(Math.round(v)), style: v < 0 ? 'color:var(--bad)' : null, text: fxMoney(v)});
  const days = (g, n, name) => el('button', {class: 'link', type: 'button', 'data-sort': String(n), title: 'Open the loom-days behind this row', text: `${g.loomdays > n ? `${n} of ${g.loomdays}` : n} loom-day${n === 1 && g.loomdays <= n ? '' : 's'}`, onclick: () => fxDaysPanel(name, `${range.label} · ${FXBASIS}`, g.rows, false)});
  const mt = (v) => el('span', {'data-sort': ok(v) ? String(v) : null, text: fxMet(v)});
  const line = (g) => { const x = q ? fxPriceAt(g.N, net) : null, [h, w] = q ? g.key.split('|') : [];
    return [[el('span', {}, q ? hgLink(h, w, range.to) : loomLinkQ(g.key, from(g.key), range.to), g.guess_ld ? ' ' : null, g.guess_ld ? fxGuessTag(g) : null, LB ? el('div', {class: 'note', text: beamSince(LB.by.get(+g.key))}) : null, el('div', {}, days(g, g.E.ld, g.name))), ...(LB ? [String(LB.by.get(+g.key).days.length)] : []),
      m(g.E.real_ld), el('b', {'data-sort': String(Math.round(g.E.earns_ld)), text: fxMoney(g.E.earns_ld)}), loss(g.E.profit_ld), ...(q ? [mt(x.now), mt(x.never), mt(x.even), fxRoom(x.room)] : [])],
      [g.name, ...(LB ? [LB.by.get(+g.key).days.length] : []), Math.round(g.E.real_ld), Math.round(g.E.earns_ld), Math.round(g.E.profit_ld), ...(q ? [x.now, x.never, x.even, x.room] : [])], q ? null : +g.key]; };
  const tot = [el('span', {}, el('b', {text: hf ? hgfTot('All priced') : `All priced ${q ? 'qualities' : 'looms'}`}), el('div', {class: 'note', text: `${T.ld} loom-day${T.ld === 1 ? '' : 's'}`})), ...(LB ? [''] : []), fxMoney(T.real_ld), el('b', {text: fxMoney(T.earns_ld)}), fxMoney(T.profit_ld), ...(q ? ['', '', '', ''] : [])];
  const unit = net ? '₹ a metre, after vatav' : '₹ a metre, billed', L = P.map((g) => line(g));
  return card(title, sub, ...bar, fxEarnLead(X, q, net),
    actTable('earn', [q ? 'Quality' : 'Loom', ...(LB ? [['Days', `since its ${LB.q ? 'quality' : 'beam'} changeover`]] : []), ['Realisation', '₹ a loom a day'], ['Earns', '₹ a loom a day'], ['Profit (loom cost)', '₹ a loom a day'], ...(q ? [['Price now', unit], ['Never below', unit], ['Price to break even', unit], ['Short or spare', '₹ a metre']] : [])], L, q ? [1, 2, 3, 4, 5, 6, 7] : LB ? [1, 2, 3, 4] : [1, 2, 3], tot, false, {b: LB ? 'c3' : 'c2', d: 'a'}),
    ...fxEarnNotes(X, RF, q, [hf ? el('p', {class: 'note', text: `Only the loom-days on ${hgfName(hf)}: a loom's days on another quality are left out.`}) : null, LB ? perBeamNote(LB) : null]));
}
// The month at this pace for sale value, realisation and profit, from the tiles' own rows (the month to date tiles are its "so far"). rows: the tiles' rows from paceFrom(asOf)
function fxPaces(rows, asOf) {
  const V = fcDayRs(rows), whole = new Set((D && D.complete_days) || []);
  return [['Sale value', 'sale'], ['Realisation', 'real'], ['Profit (loom cost)', 'profit']].map(([name, k]) => ({name, k, p: monthPace(Object.keys(V).map((d) => ({date: d, v: V[d][k], w: cqDayWt(D, d), part: !whole.has(d)})), asOf)}));
}
const fxPaceL = (L) => L.map(({name, p}) => ({name, p, so: rsLk(p.so), avg: rsLk(p.avg), pace: rsLk(p.pace)}));
// What it is of, and what is in it that is not the plant's own reading or price: {low (dimmed below FX_COVER_MIN), notes} (MB12: the Money page has them under its own table)
function fxPaceNotes(rows, asOf, L) {
  const from = [asOf.slice(0, 8) + '01', ...L.map((x) => x.p.a0).filter(Boolean)].sort()[0], M = rows.filter((r) => r.date >= from && r.date <= asOf);   // the month and the 7 days of the average
  const pf = pfNote(new Set(M.map((r) => r.date)));   // MB2: in the sale value and the realisation, never in the profit
  // What the pace is of: as the month to date tiles, which are dimmed below FX_COVER_MIN and name the loom cost not recovered in the profit
  const S = fcSum(rows.filter((r) => r.date.slice(0, 7) === asOf.slice(0, 7) && r.date <= asOf)), cov = S.coverage, part = cov != null && fxPct(cov) !== '100%', what = [part ? `Priced: ${fxPct(cov)} of the month's picks so far. Sale value and realisation are of that part alone, not of every loom.` : '',
    S.unrec > 0 ? `Profit (loom cost) also takes off ${fxMoney(S.unrec)} of loom cost not recovered so far (${fcNpTxt(S, false)}), with no realisation beside it, so it reads lower than the plant's real profit.` : ''].filter(Boolean);
  if (typeof wkPut === 'function') { const x = L.find((y) => y.k === 'real').p; wkPut('K18', x.pace != null ? {what: 'Realisation', so: x.so, n: x.n, avg: x.avg, left: x.left, days: PACE_N} : null); }
  return {low: cov != null && cov < FX_COVER_MIN ? ` Only ${fxPct(cov)} of the picks so far are priced: see the note under the table.` : '', notes: [what.length ? el('p', {class: 'note', text: `${what.join(' ')} Next: see Coverage on this tab.`}) : null,
    pf ? el('p', {class: 'note', text: `Sale value and realisation: ${pf}.`}) : null, fxGuessLine(M, 'These figures')]};
}
function fxPaceCard(rows, asOf) {
  const L = fxPaces(rows, asOf), N = fxPaceNotes(rows, asOf, L);
  return card(PACE_T, `${wLabel()}${fxBTxt()}`, ...paceBody(fxPaceL(L), ['Realisation', 'Profit (loom cost)'], `to change where it ends, look for the looms that earn little: "${FX_EARNL}" on this tab (By loom, on "${FX_EARNQ}")`, N.low, 'see Coverage on this tab (not priced), or Files per day on Data health (no file)'),
    ...N.notes);
}
// Round W (Divyam, 20 Nov 2026): the Break-even realisation tile, owner only (the Realisation tab is). The day on the date
// chip, as the tiles beside it: the same break-even as the Actions tile (fxBreakEven; Round A1), set against the Realisation
// tile's ₹ per loom per day. No costing day, or no loom running, is a gap with its next step, never ₹0.
// Round A3 (Q3): the break-even's cost is the loom cost method's own total; Round B2: on the costing basis chosen at the top
const fxBTxt = () => typeof bTxt === 'function' ? bTxt() : '', fxBName = () => typeof bName === 'function' ? bName() : '';
// mid-sentence: " (costs on Actual)"; '' for a role with no basis word
const fxBOn = () => fxBName() ? ` (costs on ${fxBName()})` : '';
// Round E2 push 2 (design call 4): the line under the Realisation tiles that says how the day's B grade was valued: the
// metres and what they give up against A grade (fcBSrc), last month's figure and the floor's month to date named, a gap
// with its reason, and the priced loom-days on a day with no costing yet (their B grade not valued). null: nothing priced.
function fxBNote(rows, d) {
  if (!rows.some((r) => !r.gap || r.gap === FC_BGAP)) return null;
  const t = fcBWords(fcBSrc(rows), dfmt(d), tcNext());
  return t ? el('p', {class: 'note', text: t}) : null;
}
const fxBeWords = (B) => `operating expenses and cut piece loss ${fxMoney(B.C.pool)} ÷ ${B.running} loom${B.running === 1 ? '' : 's'} running${((F) => F.length ? ` (${pfNote([B.cd.date], () => true)})` : '')(pfOn([B.cd.date], () => true))}${fxBTxt()}`;   // Round E2: no net B grade
const fxNw = (t) => el('span', {style: 'white-space:nowrap', text: t});   // a minus sign stays with its rupees on a narrow tile
function fxBeTile(date, OT, DT) {   // MB1: OT = the width shown, DT = both widths (the same object with both picked)
  const B = fxBreakEven(date);
  if (typeof wkPut === 'function') wkPut('K7:be', B.wk);
  // Round Y (design item 10): set against the Profit tile's ₹ per loom per day on the loom cost basis (= realisation a loom − break-even
  // when every loom is priced)
  // MB1 (change 2): the one break-even gap, over every loom that ran, with the looms not priced beside it (fcOverBe)
  const has = ok(B.be), p = fcOverBe(DT, B.running).over, own = OT !== DT ? fcOverBe(OT, 0).over : null;
  const cmp = has && ok(p) ? el('span', {class: 'delta ' + (p >= 0 ? 'up-good' : 'up-bad')}, 'Over break-even ', fxNw(fwR(p)), ` a loom a day: Profit (loom cost basis) ÷ ${fcOverTxt(DT, true)}${OT !== DT ? `. Both widths; the ${W} cm looms' own: ` : ''}`, OT !== DT ? ok(own) ? fxNw(fwR(own)) : 'no loom cost profit' : null)
    : has ? el('span', {class: 'delta flat', text: DT.priced_ld ? 'no loom cost profit to set against it on this day. Next: see the Profit tile' : !DT.loomdays ? `no profit to set against it: ${dfmt(date)} is not in the realisation analysis yet. Next: press Check now on Fabric health` : 'no profit to set against it: nothing priced on this day. Next: see Coverage on this tab'}) : null;
  const why = !B.cd ? `no costing for ${dfmt(date)} yet: it shows once that day's costing file is read. Next: see Files per day on Data health.`
    : !B.C ? `the costing for ${dfmt(date)} has no folded cost per pick or no A-grade folded picks. Next: see Files per day on Data health.`
    : `no loom ran on ${dfmt(date)}, so there is nothing to share the cost over. Next: pick another day with the date chip.`;
  return el('div', {class: 'card kpi fxkpi fxbe'}, el('div', {class: 'label', text: 'Break-even realisation'}),
    el('div', {class: 'val'}, has ? fxMoney(B.be) : '—', has ? el('small', {text: 'a loom a day'}) : null),
    el('div', {class: 'note', text: has ? fxBeWords(B) : why}), cmp);   // Round B2: its words name the basis
}
// Round J: the Realisation tiles' figures, and one loom-day's steps (the costed loom-day with the most picks) for K1 to K6
function fxWkTiles(DT, MT, dayRows, L) {
  // Round A7: ÷ A-grade folded picks, only when every priced loom-day has them (else the per folded pick part is left out of the line)
  const t = (what, T, k, costed) => (costed ? T.costed_ld : T.priced_ld) ? {what, v: T[k], ld: costed ? T.costed_ld : T.priced_ld, picks: !T.nofold_ld ? T.afold : 0, costed} : null;
  wkPut('K7:sale', DT.priced_ld && DT.fmetres > 0 ? {v: DT.sale, ld: DT.priced_ld, m: DT.fmetres} : null); wkPut('K7:real', t('Realisation', DT, 'real')); wkPut('K7:mtd', t('Realisation, month to date', MT, 'real'));
  // Round Y: the Profit tile's headline on the loom cost basis (K7L) and the loom cost not recovered (K7U); Round A3: the month to date twin
  const fp = (T) => T.fl_ld === T.lc_ld && Math.abs(T.unrec_fp - T.unrec) < 0.5 ? T.afold_lc : 0;   // Round A7
  wkPut('K7:profit', DT.lc_ld ? {v: DT.profit_lc, ld: DT.lc_run_ld, picks: fp(DT), unrec: DT.unrec, uld: DT.unrec_ld} : null);
  wkPut('K7:pmtd', MT.lc_ld ? {v: MT.profit_lc, ld: MT.lc_run_ld, picks: fp(MT), unrec: MT.unrec, uld: MT.unrec_ld} : null);
  const U = new Map();
  for (const r of dayRows) if (r.lcost_gap > 0) { const o = U.get(r.loom) || {loom: r.loom, q: loomQTxt(r.loom, r.date), rs: 0, why: r.gap || 'not priced'}; o.rs += r.lcost_gap; U.set(r.loom, o); }
  wkPut('K7:unrec', DT.lc_ld && DT.unrec > 0 && L && L.per != null ? {date: dfmt(dayRows[0].date), pool: L.pool, n: L.n, per: L.per, items: [...U.values()].sort((a, b) => b.rs - a.rs), unrec: DT.unrec, uld: DT.unrec_ld} : null);
  const r = dayRows.filter((x) => !x.gap && x.fabric != null).sort((a, b) => (b.costed === true) - (a.costed === true) || b.picks - a.picks)[0];
  const f = r ? fcFabricAt(FX.M, r.fabric, r.date) : null, pm = f ? fcPerMetre(FX.M, f, r.date) : null;
  for (const k of ['K1', 'K2', 'K3', 'K4', 'K5', 'K6L']) wkPut(k, null);
  if (!r || !f || !pm) return;
  const rfd = f.finish === 'RFD', n = (v) => fcNum(v) ?? 0;
  wkPut('K1', {loom: r.loom, q: loomQTxt(r.loom, r.date), date: dfmt(r.date), picks: r.picks, ppi: fcNum(f.ppi)});
  const B = {bm: r.bv && !r.bleg ? r.bmv : null, bg: r.bleg ? null : r.bgive, rpm: r.rpm, bfc: r.bfcpm, src: r.bsrc};   // Round E2 push 2: the loom-day's B grade step
  wkPut(rfd ? 'K3' : 'K2', {loom: r.loom, q: loomQTxt(r.loom, r.date), rfd, metres: r.metres, s: r.s, price: fcNum(f.price), vat: fcPct(f.vatav_pct), brok: fcPct(f.brokering_pct), proc: n(f.processing_charge), trans: n(f.transport_charge), g: pm.g, ...B});
  wkPut('K4', {hg: r.hg, yarns: (pm.yarns || []).map((y) => ({side: y.side, gpm: y.gpm, rate: y.rate}))});
  wkPut('K5', {loom: r.loom, q: loomQTxt(r.loom, r.date), sale: r.sale, yarn: pm.rm, metres: r.metres, s: r.s, afold: r.afold, picks: r.picks, bg: B.bg});
  const lp = dayRows.filter((x) => x.loom === r.loom).reduce((a, x) => a + (x.picks || 0), 0), share = lp > 0 ? r.picks / lp : 1;
  const run = (fxRunning()[r.date] || []).filter((x) => String(x.loom) === String(r.loom)), lair = run.reduce((a, x) => a + (x.air || 0), 0);
  // Round A3: the loom-day's loom cost in its parts, for its Working (the costed loom-day with the most picks)
  wkPut('K6L', r.profit_lc != null && !r.lc_norun && L && L.per != null && r.lc ? {loom: r.loom, q: loomQTxt(r.loom, r.date), real: r.real, lcost: r.lcost, bcharge: r.bcharge, other: L.other, n: L.n, per: L.per, share, picks: r.picks, lpicks: lp,
    nocomp: L.nocomp, comp: L.comp, air: L.air, lair, cpart: r.lc.comp, pick: L.pick, P: L.pp > 0 ? L.pick / L.pp : 0, pp: L.pp, ppart: r.lc.pick} : null);
}
// Realisation target per loom-day (12 Nov 2026): no typed target; the production at the target effective RPM (erpm_target_pct (93%) of the
// target RPM) × each loom-day's own realisation per pick (fcRealAtErpm), averaged over the priced loom-days of the rows.
// rows: analysis rows of one head group and width. null when no target RPM is set or nothing is priced.
let FXMIN = null;
function fxMinutes() {
  if (FXMIN && FXMIN.D === D) return FXMIN.m;
  const m = new Map();
  for (const x of D.loomdays || []) { const k = x.date + '|' + x.loom + '|' + x.hg; m.set(k, (m.get(k) || 0) + (x.run || 0) + (x.stop || 0)); }
  FXMIN = {D, m}; return m;
}
function fxTargetLd(rows, w, hg) { return fxRefLd(rows, w, hg, typeof tgtE === 'function' ? tgtE(w, hg) : null); }
// A head group's realisation per loom-day at an effective RPM (eR): each priced loom-day re-worked at eR (fcRealAtErpm), then
// averaged over those loom-days; tot = their sum. null when eR is missing or nothing is priced.
// MB2: a plant figure has no minutes, so it is in no reference
function fxRefLd(rows, w, hg, eR) {
  if (!ok(eR)) return null;
  const by = new Map();
  for (const r of rows) { if (r.gap || r.plant || !r.picks || r.hg !== hg || r.width !== String(w)) continue; const k = r.date + '|' + r.loom + '|' + r.hg, o = by.get(k) || {real: 0, picks: 0}; o.real += r.real; o.picks += r.picks; by.set(k, o); }
  const M = fxMinutes(); let tot = 0, n = 0;
  for (const [k, o] of by) { const v = fcRealAtErpm(eR, M.get(k), pf(w, hg), o.real / o.picks * 100); if (v != null) { tot += v; n++; } }
  return n ? {ld: tot / n, tot, n, erpm: eR} : null;
}
// Trend card (on Quality from 12 Nov 2026, on Actions since Round A2): loom realisation of a slot's loom-day records (one loom, or a head group's looms) on a
// day: {real, n} over the priced loom-days, or null (not priced: a gap, never ₹0).
// of (MB2): {w, hg}, a quality's day: with the plant's figures of its looms whose reading is missing, as every total of the day
function fxRecsReal(d, recs, of) {
  if (!fxOn() || !fxAll()) return null;
  let real = 0, half = 1; const ld = new Set();
  if (of && plantFigs(D).rows.length) for (const r of fxDayRows(d) || []) if (r.plant && !r.gap && r.hg === of.hg && r.width === String(of.w)) { real += r.real; ld.add(r.loom); }
  for (const x of recs || []) { const o = fxLd(d, x.loom, x.hg); if (o && o.priced) { real += o.real * (x.only ? x.share : 1); ld.add(x.loom); if (x.only) half = 0.5; } }   // WD3: a day cut to one shift: that shift's share of its picks, half a loom-day
  return ld.size ? {real, n: ld.size * half} : null;
}
// Its reference lines: the same loom-days re-worked at the benchmark, best and target effective RPM (per loom-day, or total).
function fxSlotRefs(d, s, w, hg, m) {
  const rows = (fxDayRows(d) || []).filter((r) => s.kind !== 'loom' || r.loom === s.loom), out = {bm: null, best: null, tg: null};
  for (const k of ['bm', 'best', 'tg']) { const R = fxRefLd(rows, w, hg, fxRefErpm(w, hg, k)); if (R) out[k] = m === 'real_ld' ? R.ld : R.tot; }
  return out;
}
// Quality tab heat grid (12 Nov 2026): loom realisation per loom per day and in total for the day, each against the same
// figure at the reference effective RPM (benchmark, best or target, as the grid's switch). Owner only; gaps never ₹0.
function fxHeatReal(P0, w, hg, mode) {
  if (!fxOn()) return null;
  const P = fxP(P0), date = P.to, one = fxOne(P), inD = one ? 'on this day' : 'in this period';   // Round A8: a day or the Quality bar's period
  if (!fxAll()) return [{none: '…', tip: 'Loading the realisation analysis'}, {none: '…', tip: 'Loading the realisation analysis'}];
  const h = hg === 'Unassigned' ? null : fxHgPer(P, w, hg);
  if (!h) { const t = `${hg}, ${w} cm · Loom realisation\nCurrent: not priced (no priced loom-day for this head group ${inD})\nNext: see Coverage on the Realisation tab`; return [{none: 'not priced', tip: t}, {none: 'not priced', tip: t}]; }
  const name = {bm: 'benchmark', best: 'best', tg: 'target'}[mode];
  const R = fxRefLd(fxPerRows(P), w, hg, fxRefErpm(w, hg, mode));
  const cov = h.coverage < 1 - 1e-9 ? ` · ${fxPct(h.coverage)} of picks priced` : '';
  // 13 Nov 2026 (Divyam): each cell shows the gap in rupees (− deficit in red, + surplus in green), not the figure itself.
  const Gp = fcRealGap(h.real_ld, R && R.ld, h.T.priced_ld);
  const cell = (now, ref, gap, what) => {
    // Round A2 (Divyam, 24 Nov 2026): the note on pointing gives the current figure and the reference's, one a line
    const Nm = name.charAt(0).toUpperCase() + name.slice(1), head = `${hg}, ${w} cm · Loom ${what}`;
    if (!R || gap == null) return {none: `no ${name}`, tip: `${head}\nCurrent: ${fxMoney(now)}\n${Nm}: none (no ${name} effective RPM to compare with)${cov}`};
    const G = gapPct(now, ref, true), p = G ? G.p : 0, z = Math.abs(gap) < 0.5;
    return {text: z ? '±₹0' : (gap > 0 ? '+' : '') + fxMoney(gap), v: gap, level: heatLevel(p), tone: z ? 'none' : gap < 0 ? 'bad' : 'good',   // v (Round C3, #21): the phone's bars
      tip: `${head}\nCurrent: ${fxMoney(now)}\n${Nm} (at its effective RPM ${f0(R.erpm)}): ${fxMoney(ref)} · ${z ? 'level' : gap < 0 ? 'a deficit of ' + fxMoney(-gap) : 'a surplus of ' + fxMoney(gap)} (${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(1)}%)${cov}\nClick to open the head group.`,
      onClick: () => openHg(hg, w, date)};
  };
  if (typeof wkPut === 'function' && !WKD.C4 && R && Gp && Gp.tot != null) wkPut('C4', {hg, now: h.T.real, at: R.ld * h.T.priced_ld, ref: name});   // Round J: the first head group with a reference
  // CQ4: the total's cell says where the gap lies
  const sp = fxGapSplit(P0, w, hg, mode), st = fxSplitTxt(sp), sx = (c) => st && c && !c.none ? Object.assign(c, {tip: c.tip.replace('\nClick to open', `\nOf it: ${st}\nClick to open`)}) : c;
  // Round GL2 (design 3.4): a cell whose figure rests partly on a guessed link carries the tag and its line on pointing
  const gt = fcGuessTip(h.T, fxGuessNext()), gx = (c) => gt && c ? Object.assign(c, {tip: `${c.tip}\nGuessed: ${gt}`, tag: fxGuessTag(h.T)}) : c;
  // MB15A: on a new page a total short of the reference has the savings rule's lines (paise across the unit and on its own picks; the rupees a loom are the column beside it)
  const rl = (c) => { if (c && !c.none && npIs() && Gp.tot < -0.5) { const L = npRulePer(-Gp.tot, one ? [date] : (D.complete_days || []).filter((d) => d >= P.from && d <= P.to), (x) => String(x.width) === String(w) && x.hg === hg, {one: true, all: true}); if (L.length) c.sub = L; } return c; };
  return [gx(cell(h.real_ld, R && R.ld, Gp && Gp.ld, 'realisation per loom-day')), rl(gx(sx(cell(h.T.real, R && R.ld * h.T.priced_ld, Gp && Gp.tot, one ? 'realisation in the day' : `realisation in the period (${h.T.priced_ld} priced loom-days, ${fxSTxt(h.T.S || (fxPerRows(P) || {}).S, true)})`))))];
}
// The analysis rows as they would be had every loom-day run at its head group's benchmark, best or target effective RPM
// (Divyam, 12 Nov 2026, second round): each loom-day's picks become that effective RPM × its own run + stop minutes × panna
// ÷ 39.37 (the costing basis), and its metres, sale value, realisation, cost, B grade and profit scale with them, so the
// paise per pick stay as they were (profit keeps the day's cost per pick). The same as fcRealAtErpm for a whole loom-day.
// Loom-days of a head group with no such reference are dropped and counted (miss), never valued at zero.
const FX_REF = {run: 'Running', bm: 'Benchmark', best: 'Best', tg: 'Target'};
function fxRefErpm(w, hg, mode) {
  if (!hg || hg === 'Unassigned') return null;
  if (mode === 'bm') { const b = bench(w, hg); return b && ok(b.erpm) ? b.erpm : null; }
  if (mode === 'best') { const v = typeof bestVal === 'function' ? bestVal(w, hg, 'erpm') : null; return ok(v) ? v : null; }
  if (mode === 'tg') { const v = tgtE(w, hg); return ok(v) ? v : null; }
  return null;
}
function fxRefRows(rows, mode) {
  const by = new Map();
  const PR = rows.filter((r) => r.plant); if (PR.length) rows = rows.filter((r) => !r.plant);   // MB2: a plant figure has no minutes, so no reference: left out and counted
  for (const r of rows) { const k = r.date + '|' + r.loom + '|' + r.hg; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  const M = fxMinutes(), out = []; let miss = new Set(PR.map((r) => r.date + '|' + r.loom + '|' + r.hg)).size;
  for (const [k, rs] of by) {
    const r0 = rs[0], e = fxRefErpm(r0.width, r0.hg, mode), min = r0.cmin || M.get(k), picks = rs.reduce((a, r) => a + (r.picks || 0), 0);
    if (!ok(e) || !(min > 0) || !(picks > 0)) { miss++; continue; }
    const f = e * min * pf(r0.width, r0.hg) / FC_PICKS_PER_INCH / picks;
    for (const r of rs) out.push(fcScaleRow(r, f));   // Round Y: on the loom cost basis the loom cost stays, B grade scales
  }
  return {rows: out, miss};
}
// ---- BM chain BM4 (Divyam, 22 Dec 2026; beam balance design 5.7): Realisation lost to beam stops, on the Realisation tab (the people who see money
// today). Each beam stop's standing minutes in the period (beamLossRows, calc.js, the Beams card's own stops) × the RPM of the loom's last running
// shift × panna ÷ 39.37 × that loom-day's realisation per woven pick at the period's own folding % (fcStandLoss). Not priced = a gap, named, never ₹0.
const fxPpAt = (from, to) => { const A = fxAllAt(from, to); if (!A) return null; if (A.ppk) return A.ppk;   // every loom-day's: the last running shift can lie before the period
  const t = new Map(); for (const r of A) { if (r.gap || !(r.picks > 0)) continue; const k = r.date + '|' + r.loom + '|' + r.hg, o = t.get(k) || {p: 0, r: 0}; o.p += r.picks; o.r += r.real; t.set(k, o); }
  return (A.ppk = new Map([...t].map(([k, o]) => [k, 100 * o.r / o.p]))); };
// → {days (the period's days with beam data), out (its days with none), rows (each with realPp), stops: [{…its first row, min, picks, rs, gap}], T}
function fxBeamLoss(R) {
  const H = beamHours(D), pp = fxPpAt(R.from, R.to), all = fxDays().filter((d) => d >= R.from && d <= R.to); if (!pp) return null;
  const have = new Set(H.days), days = all.filter((d) => have.has(d)), inD = new Set(days);
  const rows = beamLossRows(D).filter((r) => inD.has(r.day) && inW(r.width)).map((r) => { const v = r.why ? null : pp.get(r.ref + '|' + r.loom + '|' + r.hg); return {...r, realPp: v == null ? null : v, why: r.why || (v == null ? 'not priced' : null)}; });
  const by = new Map(); for (const r of rows) { if (!by.has(r.id)) by.set(r.id, []); by.get(r.id).push(r); }
  const stops = [...by.values()].map((L) => ({...L[0], ...fcStandLoss(L), L})).sort((a, b) => (b.rs ?? -1) - (a.rs ?? -1) || b.min - a.min || a.loom - b.loom);
  const used = new Set(rows.filter((r) => r.realPp != null).map((r) => r.ref + '|' + r.loom + '|' + r.hg));
  return {ok: H.ok, days, out: all.filter((d) => !have.has(d)), rows, stops, T: fcStandLoss(rows), src: fxAllAt(R.from, R.to).filter((r) => used.has(r.date + '|' + r.loom + '|' + r.hg))};
}
let FXBSALL = false;
function fxBeamLossCard(redraw) {
  const title = 'Realisation lost to beam stops', R = fxRange('bst'), bar = fxPerBar('bst', redraw), B = fxBeamLoss(R);
  if (!B) return card(title, 'owner only', bar, el('p', {class: 'note', text: 'Loading the fabric masters…'}));
  const sub = `what the looms standing for a beam would have realised · ${wLabel()} · As sold`, nd = B.days.length;
  if (!B.ok || !nd) return card(title, sub, bar, el('p', {class: 'empty', text: !B.ok ? 'No beam balance file read yet, so no beam stop is known. Next: ask the plant to save BEAM BALANCE in the day\'s folder; the next hourly run reads it.'
    : `No beam data on the days picked (it covers ${dfmt(beamHours(D).days[0])} to ${dfmt(beamHours(D).days.at(-1))}). Next: pick another period above.`}));
  const T = B.T, S = B.stops, dd = [], h = (m) => f1(m / 60), bad = S.filter((x) => x.gap > 0), one = R.from === R.to;
  const dv = B.days.map((d) => fcStandLoss(B.rows.filter((r) => r.day === d)).rs), nv = dv.filter(ok).length;
  // MB15A: on a new page the savings rule's lines, in all and under each stop (one loom's, so no rupees a loom): both over the days with a figure, so the stops add up to the headline, and the words say so
  dd.push(...B.days.filter((d, i) => ok(dv[i]))); const bl = (v, keep, o) => { if (v == null || !nv) return []; const L = npRuleL(v / nv, dd, keep, {...o, w: nv}); return L.length && nv > 1 && o.one ? [`${npRs(v / nv)} a day${nv < nd ? ` over the ${nv} days with a figure` : ''}`, ...L] : L; }, all = bl(T.rs, (x) => inW(x.width), {own: npOwn()});
  const line = !S.length ? el('p', {class: 'empty', text: `No loom stood for a beam ${one ? `on ${dfmt(R.to)}` : 'in the period'}: ₹0 lost. Next: nothing to do.`})
    : el('p', {class: 'fxlead'}, el('b', {text: T.rs == null ? 'Not priced' : fxMoney(T.rs)}), T.rs == null ? ': ' : ` lost${nv > 1 ? `, ${fxMoney(T.rs / nv)} a day` : ''}${all.length ? ` (${all.join(', ')})` : ''}: `,
      `${h(T.min)} loom-hours in ${S.length} beam stop${S.length === 1 ? '' : 's'}${T.picks == null ? '' : `, ${fxLakh(T.picks)} lakh picks not woven`}${nd > 1 ? `, over ${nd} days${nv < nd ? ` (${nv} with a figure)` : ''}` : ''}.`);
  const what = (x) => x.kind === 'fall' ? 'beam fall, still open' : x.kind === 'early' ? 'changed early' : 'beam changed';
  const when = (x) => `${dfmt(x.start)} ${x.sh0}${x.end ? (x.end === x.start && x.sh1 === x.sh0 ? '' : ` – ${x.end === x.start ? '' : dfmt(x.end) + ' '}${x.sh1}`) : ' – now'}`;
  const lim = FXBSALL ? S.length : 25, shown = S.slice(0, lim);
  return card(title, sub, bar, line,
    nd > 1 && S.length ? hlStack({dates: B.days, gaps: true, fmt: fxMoney, aria: 'Realisation lost to beam stops by day', onPick: (d) => openDayAny(d), layers: [{name: 'Realisation lost to beam stops', color: CC[0], vals: dv}]}, 'fxbst') : null,
    nd > 1 && dv.some((v) => v == null) ? el('p', {class: 'note', text: `"—" on the chart, its stops are not priced: ${B.days.filter((d, i) => dv[i] == null).map(dfmt).join(', ')}. Next: see Coverage on this tab.`}) : null,
    S.length ? actTable('beamloss', ['Loom', ['Stood', 'shift to shift'], ['Standing', one ? 'h in the day' : 'h in the period'], ['RPM', 'before it stopped'], ['Picks not woven', 'lakh'], ['Realisation lost', '₹'], 'What'],
      shown.map((x) => [[el('span', {}, loomLink(x.loom, x.ref || x.day, 'Loom ' + x.loom, null, {beside: true}), el('div', {class: 'note', text: `${x.hg && x.hg !== 'Unassigned' ? x.hg : 'quality not known'} · ${x.width} cm`})), when(x), h(x.min), ok(x.rpm) ? f0(x.rpm) : '—', x.picks == null ? '—' : fxLakh(x.picks),
        x.rs == null ? el('span', {class: 'pill muted', text: x.why || 'not priced'}) : el('span', {}, el('b', {text: fxMoney(x.rs)}), npRuleN(bl(x.rs, (y) => +y.loom === +x.loom && y.hg === x.hg, {one: true}))), what(x)], [x.loom, x.start + x.sh0, x.min, x.rpm, x.picks, x.rs, what(x)]]), [2, 3, 4, 5],
      shown.length === S.length ? [el('b', {text: 'Total'}), '', el('b', {text: h(T.min)}), '', T.picks == null ? '—' : el('b', {text: fxLakh(T.picks)}), el('b', {text: T.rs == null ? '—' : fxMoney(T.rs)}), ''] : null) : null,
    S.length > 25 ? el('button', {class: 'link', type: 'button', text: FXBSALL ? 'Show the 25 largest' : `Show all ${S.length} beam stops`, onclick: (ev) => { FXBSALL = !FXBSALL; redrawCard(ev.currentTarget, redraw); }}) : null,
    fxGuessLine(B.src, 'Some stops\' figures'),   // Round GL2: priced on a guessed link
    bad.length ? el('p', {class: 'note', text: `${h(T.gap)} of the ${h(T.min)} loom-hours have no rupees (left out, never ₹0): ${[...new Set(bad.map((x) => x.why || 'not priced'))].join('; ')}. Next: see Coverage on this tab.`}) : null,
    B.out.length ? el('p', {class: 'note', text: `No beam data, so not in these figures: ${B.out.length > 6 ? `${B.out.length} days, ${dfmt(B.out[0])} to ${dfmt(B.out.at(-1))}` : B.out.map(dfmt).join(', ')}. Next: ${B.out.every((d) => d < B.days[0]) ? 'nothing to do; the beam files start after them' : 'see Files per day on Data health'}.`}) : null,
    ...notePh(`Standing = the minutes of a beam fall, a beam change or an early change, as on Actions → Beams and Beam stops on Stops: from the stop until the new beam weaves, waiting and gating together. Realisation lost = those minutes × the RPM of the loom's last running shift × its panna factor ÷ 39.37 = the picks not woven, × the realisation per woven pick of the loom-day it last ran (As sold, ${fxSTxt(fxSPer(R.from, R.to), true)}). The warp minutes inside a stop are counted here and taken off Realisation lost on each beam and By warp type (Warp breaks), so the two can be added. Beam stops on the Stops tab are the same hours at the loom's own rate, so do not add that one. The yarn left on a finished beam is not in it (the warp shortage counts that).`,
      'Standing minutes of each beam stop × the loom\'s RPM before it stopped × its realisation per woven pick. Its warp minutes are taken off Realisation lost on each beam, so the two can be added; Beam stops on Stops counts the same hours, so do not add that. More in the Guide, under Realisation.'));
}
// Realisation tab (12 Nov 2026): By loom and By head group in one card, with a Loom-wise / Head-group-wise switch, its own
// period, a Profit / Realisation switch and a Running / Benchmark / Best / Target switch (second round). The bars and the
// table both follow the switch: as the looms ran, or as they would be at the reference effective RPM (fxRefRows), highest
// first; every row and bar opens its loom-days on the same footing; the running figure stays under each name for comparison.
// WD3: a loom's totals as a day of its own period, for the table (looms on different numbers of days do not compare on totals)
const fxADay = (g) => Object.assign({}, g, {picks: g.loomdays ? g.picks / g.loomdays : 0, sale: g.priced_ld ? g.sale / g.priced_ld : 0, real: g.real_ld, profit_lc: g.profit_lc_ld});
// WD3 (spec 6a): the rows of each loom's own period since its beam changeover; the change day's go by the counted shift's share of the loom-day's picks (fcShareRow)
function fxBeamRows(rows, B) {
  const cut = new Map();
  return rows.map((r) => {
    const p = B.by.get(+r.loom); if (!p || !p.days.length || (B.q && r.hg !== p.hg) || r.date < p.days[0] || r.date > p.days[p.days.length - 1]) return null;
    if (!p.cut || r.date !== p.cut.day) return r;
    if (r.plant) return null;   // MB2: the change day counts one shift's own rows
    const k = r.loom + '|' + r.hg; if (!cut.has(k)) { const x = lqOf(D, r.loom, r.date).find((y) => y.hg === r.hg); cut.set(k, x ? shiftRec(D, x, p.cut.sh) : null); }
    const c = cut.get(k); return c ? fcShareRow(r, c.share, c.run + c.stop) : null;
  }).filter(Boolean);
}
function fxByCard(fabPending, rows, range, grow, colsOf, nums, redraw) {
  const LB = range.beam || null; if (LB) rows = fxBeamRows(rows, LB);
  // 12 Nov 2026: a third figure, realisation per pick (paise), beside profit and realisation per loom per day. Round Y (Divyam,
  // 23 Nov 2026): profit on both bases, Profit (loom cost) the default on every load; the table's profit columns follow the
  // figure (per pick only when Profit (per pick) is picked). A loom or head group is never given the loom cost not recovered (D3).
  // Round A3 (ask 6): the per pick basis is gone; Profit (loom cost), Realisation or Realisation per pick
  const hg = bv('fx-by') === 'hg', ref = fxByRef(), ppk = FXBYK === 'pp', lc = !ppk && FXBYK !== 'real';
  const fl = lc ? 'profit (loom cost basis)' : ppk ? 'realisation per folded pick' : 'realisation', basis = 'lc', cols = colsOf(basis);
  const ff = ppk ? (v) => ok(v) ? fxPaise(v) + ' p' : '—' : fxMoney, unit = ppk ? 'paise per folded pick' : 'per loom per day';
  const keyOf = hg ? (r) => r.hg + '|' + r.width : (r) => r.loom;
  // Round L1 (rules 1 and 4, period form): with the head group filter (Loom-wise only), a loom that ran the picked quality in the
  // period, valued on those loom-days only; its days on another quality are left out of its figure (said under the card)
  const hf = hg ? null : hgf(), rowsF = hf ? rows.filter((r) => hgfIn(r, hf)) : rows;
  const RR = ref === 'run' ? null : fxRefRows(rowsF, ref), src = RR ? RR.rows : rowsF;
  const G = fcGroup(src, keyOf), G0 = new Map(fcGroup(rowsF, keyOf).map((g) => [g.key, g]));
  const fig = (g) => lc ? g.profit_lc_ld : ppk ? g.real_fp : g.real_ld;   // Round A7: per A-grade folded pick
  const nLd = (g) => lc ? g.lc_ld : g.priced_ld;
  G.sort((a, b) => (fig(b) ?? -1e18) - (fig(a) ?? -1e18));
  const nm = (k) => hg ? String(k).replace('|', ' · ') + ' cm' : 'Loom ' + k, name = (g) => nm(g.key);
  const B = G.filter((g) => ok(fig(g)));   // 18 Nov 2026: every bar ranked on the Sorting basis, the first 15 drawn
  const have = new Set(G.map((g) => String(g.key))), noRef = RR ? [...G0.values()].filter((g) => !have.has(String(g.key)) && ok(fig(g))) : [];
  const seg = (lab, opts, cur, set) => el('div', {class: 'seg', role: 'group', 'aria-label': lab}, opts.map(([v, x]) => el('button', {type: 'button', 'aria-pressed': cur === v ? 'true' : 'false', text: x, onclick: () => { set(v); redraw(); }})));
  const plant = fcSum(hf ? (ref === 'run' ? rows : fxRefRows(rows, ref).rows) : src), pv = fig(plant);   // the plant's line stays the whole plant's
  if (typeof wkPut === 'function') { const g = B[0];   // Round J: the first bar, on the figure the switches show
    wkPut('K11', g ? {name: hg ? name(g) : loomQ(g.key, range.from, range.to), what: fl + (ppk ? '' : ' in the period'), v: lc ? g.profit_lc : ppk ? 100 * g.rows.reduce((a, r) => a + (!r.gap && r.afold != null ? r.real : 0), 0) : g.real, n: lc ? g.lc_ld : ppk ? g.afold : g.priced_ld, pp: ppk} : null); }
  const rl = FX_REF[ref].toLowerCase(), at = RR ? ` at ${rl} effective RPM` : '', sub = `${range.label} · ${FXBASIS}${at}`;
  const now = (g) => { const g0 = G0.get(g.key); return g0 ? ff(fig(g0)) : '—'; };
  const sortName = lc ? 'Profit per loom per day (loom cost basis)' : ppk ? 'Realisation per folded pick' : 'Realisation per loom per day';
  // Round V2, item 4b: the cost beside the realisation, on the same loom-days (fcCostBeside): folded cost per pick (paise) beside
  // Realisation per folded pick, the loom cost (₹ per loom per day) beside Realisation; none beside Profit (loom cost)
  const CB = lc ? null : new Map(G.map((g) => [g.key, fcCostBeside(g.rows, ppk ? 'pp' : 'real')]));
  const cbTxt = (g) => { const c = CB && CB.get(g.key); if (!c) return ''; if (!ok(c.cost)) return ` · cost: none yet (no loom-day with a loom cost${fxBOn()}). Next: see Files per day on Data health`;
    return ` · on the ${c.n} loom-day${c.n === 1 ? '' : 's'} with a loom cost${c.n < c.of ? ` (of ${c.of} priced)` : c.part ? ` (part of their realisation, ${fxMoney(c.out)}, has no loom cost yet, left out)` : ''}: realisation ${ff(c.real)} − ${ppk ? 'folded cost per pick' : 'loom cost'} ${ff(c.cost)}${fxBOn()} = profit ${ff(c.profit)}${ppk ? '' : ' per loom per day'}`; };
  // Round V2, item 4a: a click on a bar or a row also picks that loom or head group in By loom over time (same view, figure, reference)
  const otPick = (g) => { FXOT[hg ? 'hg' : 'loom'] = String(g.key); BVIEW['fx-ot'] = hg ? 'hg' : 'loom'; FXOTK = FXBYK === 'real' || FXBYK === 'pp' ? FXBYK : 'lc'; FXOTR = ref; };
  const bars = B.length ? signedBars(B.map((g) => ({label: name(g), loom: hg ? null : +g.key, ...(LB ? bpRow(LB.by.get(+g.key)) : {}), v: fig(g), text: ff(fig(g)), mk: CB && CB.get(g.key) ? CB.get(g.key).cost : null, onClick: () => { otPick(g); redraw(); fxDaysPanel(hg ? name(g) : loomQ(g.key, range.from, range.to), sub, g.rows, false); },
    title: `${hg ? name(g) : loomQ(g.key, range.from, range.to)}${LB ? `, ${beamSince(LB.by.get(+g.key))}` : ''}: ${fl}${at} ${ff(fig(g))}${ppk ? '' : ' per loom per day'}${RR ? ` (as run ${now(g)})` : ''} over ${nLd(g)} loom-days · ${ppk ? `${fxMoney(g.real_ld)} per loom per day` : `${fxPaise(lc ? g.profit_lc_pp : g.real_fp)} paise per folded pick`}${cbTxt(g)}. Click for its loom-days (it is also picked in By loom over time).`})),
    {aria: `${lc ? 'Profit (loom cost basis)' : 'Realisation'} ${unit}${at} ${hg ? 'by head group' : 'by loom'}`, sortId: `fx-by-${hg ? 'hg' : 'loom'}-${lc ? 'lc' : FXBYK}`, limit: FXBY_ALL ? 0 : 15, sortDir: 'a', nameLabel: hg ? 'Head group' : 'Loom', sortLabel: sortName, fmt: ff, axis: ppk ? `paise realisation per folded pick${at}` : `₹ ${fl} per loom per day${at}`, labelW: hg ? 170 : 90, qFrom: range.from, qTo: range.to, ...(LB ? {sortBases: [LB.q ? {...bpSort, label: 'Days since quality changeover'} : bpSort]} : {}), ref: ok(pv) ? {v: pv, label: `Plant ${ff(pv)}`} : null})
    : el('div', {class: 'empty', text: RR && G0.size && !G.length ? `No ${hg ? 'head group' : 'loom'} in this period has a ${rl} effective RPM${ref === 'tg' ? ' (set target RPMs on Targets)' : ''}.` : lc && plant.costed_ld ? 'No loom cost profit in this period: its costed days have no loom data, or no loom ran. Next: see Files per day on Data health, or pick Realisation.' : lc ? 'Nothing costed in this period yet: switch to Realisation, or see Coverage on this tab.' : 'Nothing priced in this period: see Coverage on this tab.'});
  const cTd = (g) => { const c = fcCostBeside(g.rows, 'real'); return el('td', {class: 'num', 'data-sort': ok(c.cost) ? String(c.cost) : null, title: ok(c.cost) ? `the loom cost of the ${c.n} loom-day${c.n === 1 ? '' : 's'} with a loom cost ÷ those loom-days${fxBOn()}` : 'no loom-day with a loom cost'}, ok(c.cost) ? fxMoney(c.cost) : '—'); };
  const withC = (tr, g) => { tr.insertBefore(cTd(g), tr.children[10]); tr.addEventListener('click', () => { otPick(g); redraw(); }); return tr; };   // Round V2: the loom cost ₹/loom/day column; a row also picks it below
  const trs = G.map((g) => withC((() => {
    if (!hg) return grow(el('span', {}, loomLinkQ(g.key, LB ? LB.by.get(+g.key).days[0] : range.from, range.to), LB ? el('div', {class: 'note', text: beamSince(LB.by.get(+g.key))}) : null, RR ? el('div', {class: 'note', text: `as run ${now(g)}${ppk ? '' : '/loom/day'}`}) : null), LB ? fxADay(g) : g, false, 'Loom ' + g.key, sub, basis, false);
    const [h, w] = g.key.split('|'), tg = RR ? null : fxTargetLd(g.rows, w, h);
    const mark = g.rows.some((r) => r.fabric != null && fabPending(r.fabric));   // a change to its fabric or yarns waits in Approvals
    return grow(el('span', {}, hgLink(h, w, range.to), el('div', {class: 'note', text: `${w} cm${RR ? ` · as run ${now(g)}${ppk ? '' : '/loom/day'}` : tg ? ` · target ${fxMoney(tg.ld)}/loom/day at ${f0(tg.erpm)} effective RPM · now ${fxMoney(g.real_ld)}` : ''}`})), g, mark, name(g), sub, basis, false);
  })(), g));
  return card(hg ? 'By head group' : 'By loom', `${range.label} · ${fl}${ppk ? '' : ' per loom per day'}${at}${lc ? fxBTxt() : fxBName() ? ` · the profit and folded cost columns on ${fxBName()}` : ''} · in the Sorting basis order${RR ? ` · bars and table at each loom-day's ${rl} effective RPM × its own run + stop minutes, at its own realisation per woven pick${lc ? ' (the loom cost held at the day\'s, B grade scaled)' : ''}` : ''} · click a bar or row for its loom-days (it is then also picked in By loom over time, below)`,
    fxPerBar('by', redraw, null, (() => {   // Round D: the figure the card's switches show, valued as the card values it
      const figL = (L) => { const t = fcSum(RR ? fxRefRows(L, ref).rows : L); return lc ? (t.lc_ld ? t.profit_lc_ld : null) : ppk ? (t.priced ? t.real_fp : null) : (t.priced_ld ? t.real_ld : null); };
      return wkPill(wkBy(fxWkRows(fxEnd()), fxEnd(), (r) => r.date, figL, 'up'),   // the day at the top, as every other card, whatever period is picked
        {what: sortName, fmt: ppk ? fxPaise : fxMoney, unit: ppk ? 'paise' : '', basis: `${FXBASIS}${at}`});
    })()),
    el('div', {class: 'toolbar'}, bvSeg('fx-by', redraw), hgfBar(rows, {hgView: hg}), seg('By loom figure', [['lc', 'Profit (loom cost)'], ['real', 'Realisation'], ['pp', 'Realisation per folded pick']], lc ? 'lc' : FXBYK, (v) => { FXBYK = v; })),
    el('div', {class: 'toolbar'}, seg('Valued at', Object.entries(FX_REF), ref, (v) => prefSet('fx_by_ref', v))),
    hf && !rowsF.length ? hgfEmpty((n) => `No loom ran ${n} in this period`, {period: true}) : bars,
    hf && rowsF.length ? el('p', {class: 'note', text: `Only the loom-days on ${hgfName(hf)}: a loom's days on another quality are left out of its figure and its loom-days. The plant line stays the whole plant's.`}) : null,
    noRef.length ? el('p', {class: 'note', text: `No ${rl} effective RPM, so left out of the bars and the table: ${noRef.map((g) => nm(g.key)).join(', ')}.`}) : null,
    B.length > 15 ? el('button', {class: 'link', type: 'button', text: FXBY_ALL ? 'Show the first 15' : `Show all ${B.length} ${hg ? 'head groups' : 'looms'}`, onclick: () => { FXBY_ALL = !FXBY_ALL; redraw(); }}) : null,
    CB && B.length ? el('div', {class: 'legend'}, el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--ink);width:3px'}), ppk ? 'folded cost per pick (loom cost)' : 'loom cost per loom per day'), el('span', {class: 'lg'}, legendShape('dash'), 'the plant\'s figure')) : null,
    CB && B.length ? el('p', {class: 'note', text: `The upright mark on each bar is its ${ppk ? 'folded cost per pick' : 'loom cost per loom per day'}${fxBOn()}, on the loom-days with a loom cost. The bar is the realisation of every priced loom-day, as before; point at a bar for the realisation of the loom-days with a loom cost − that cost = the profit (loom cost) the Profit switch shows${ref === 'run' ? '' : ppk ? `; at ${rl} RPM the loom cost stays the day's, so the folded cost per pick falls with the extra picks (the realisation per folded pick stays)` : `; at ${rl} RPM only the realisation moves, the loom cost stays the day's`}. It follows the Plant file · Actual switch at the top. A bar with no mark has no loom-day with a loom cost yet. Next: see Files per day on Data health.`}) : null,
    LB ? perBeamNote(LB) : null,
    table([hg ? 'Head group' : 'Loom', ...(LB ? cols.map((c, i) => i === 2 ? ['Picks', 'lakh a day it ran'] : i >= 3 && i <= 5 ? [c[0], '₹ a day it ran'] : c) : cols).slice(1, 10), ['Loom cost', '₹/loom/day'], ...cols.slice(10)], trs, [...nums, 10]));
}

// Round V2, item 4a (Divyam, 30 Nov 2026): By loom over time, directly below By loom. The same controls (its own period,
// Loom-wise / Head-group-wise, the Head group filter in Loom-wise, Profit (loom cost) / Realisation / Realisation per folded
// pick, Running / Benchmark / Best / Target; Plant file · Actual at the top) plus a picker of ONE loom or ONE head group; a
// click in By loom picks it here. A line, x = day, for the picked one (fcOverTime: a day with no figure is a gap, never 0),
// a faint dashed plant line (the whole plant's figure that day), and (item 4b) on Realisation or Realisation per folded pick
// a dashed line in the same colour for the cost on the same loom-days, so realisation − cost = the profit. Owner only (the tab).
function fxOverTimeCard(rows, range, redraw) {
  if (typeof wkPut === 'function') wkPut('K15', null);   // nothing picked (or on Profit): no figures for its Working, never a stale day's
  const hg = bv('fx-ot') === 'hg', k = FXOTK, ref = FXOTR, lc = k === 'lc', ppk = k === 'pp';
  const fl = lc ? 'profit (loom cost basis) per loom per day' : ppk ? 'realisation per folded pick, paise' : 'realisation per loom per day';
  const ff = ppk ? (v) => ok(v) ? fxPaise(v) + ' paise' : '—' : fxMoney;   // paise named on every point and in the details bar
  const keyOf = hg ? (r) => r.hg + '|' + r.width : (r) => String(r.loom);
  const nm = (x) => hg ? String(x).replace('|', ' · ') + ' cm' : 'Loom ' + x;
  const hf = hg ? null : hgf(), pickF = hf ? (r) => hgfIn(r, hf) : null;
  const opts = [...new Set(rows.filter((r) => !pickF || pickF(r)).map((r) => String(keyOf(r))))].sort((a, b) => hg ? a.localeCompare(b) : (+a - +b) || a.localeCompare(b));
  const cur = FXOT[hg ? 'hg' : 'loom'], picked = cur != null && opts.includes(String(cur)) ? String(cur) : null;
  // WD3 (spec 6a): the one loom since its own beam changeover; the plant's line stays the whole plant's on those days
  const bp = range.beam && picked ? range.beam.by.get(+picked) : null, rowsP = rows;
  if (bp) { rows = rows.filter((r) => String(r.loom) !== picked).concat(fxBeamRows(rows.filter((r) => String(r.loom) === picked), range.beam)); range = {from: bp.days[0] || range.to, to: range.to, label: bp.days.length ? beamSince(bp) : `since its ${bp.q ? 'quality' : 'beam'} changeover`}; }
  const seg = (lab, o, v0, set) => el('div', {class: 'seg', role: 'group', 'aria-label': lab}, o.map(([v, x]) => el('button', {type: 'button', 'aria-pressed': v0 === v ? 'true' : 'false', text: x, onclick: () => { set(v); redraw(); }})));
  const picker = pickSelect({label: hg ? 'Head group' : 'Loom', aria: hg ? 'Pick one head group' : 'Pick one loom', placeholder: hg ? 'Search a head group' : 'Search a loom', value: picked || '',
    items: [{v: '', label: hg ? 'Pick a head group' : 'Pick a loom'}, ...opts.map((o) => ({v: o, label: hg ? nm(o) : loomQ(o, range.from, range.to)}))], onPick: (v) => { FXOT[hg ? 'hg' : 'loom'] = v || null; redraw(); }});
  const rl = FX_REF[ref].toLowerCase(), at = ref === 'run' ? '' : ` at ${rl} effective RPM`;
  const ctl = [fxPerBar('ot', redraw, null, null, bp), el('div', {class: 'toolbar'}, bvSeg('fx-ot', redraw), hg ? null : hgfBar(rows, {noGbq: true}), picker,
      seg('Over time figure', [['lc', 'Profit (loom cost)'], ['real', 'Realisation'], ['pp', 'Realisation per folded pick']], k, (v) => { FXOTK = v; })),
    el('div', {class: 'toolbar'}, seg('Over time valued at', Object.entries(FX_REF), ref, (v) => { FXOTR = v; }))];
  const title = 'By loom over time', sub = `${range.label} · ${fl}${at}${lc || ppk ? fxBTxt() : ''} · one ${hg ? 'head group' : 'loom'}, day by day, with the plant's figure faint`;
  const dates = fxDays().filter((d) => d >= range.from && d <= range.to);
  if (!picked) return card(title, sub, ...ctl, el('p', {class: 'empty', text: hf && !opts.length ? `No loom ran ${hgfName(hf)} in this period. Next: clear the head group filter, or pick another period.`
    : `Pick ${hg ? 'a head group' : 'a loom'} in the box above, or click one in By loom${hg ? ' (Head-group-wise)' : ''}, to see its ${fl} day by day. Next: pick one${opts.length ? ` (${opts.length} in this period)` : ''}.`}));
  if (bp && !bp.days.length) return card(title, sub, ...ctl, trBeamNote({kind: 'loom', loom: +picked}, Object.assign([], {beam: bp})));
  const RR = ref === 'run' ? null : fxRefRows(rows, ref), src = RR ? RR.rows : rows;
  const S = fcOverTime(src, dates, keyOf, picked, k, pickF); if (bp && bp.cut) S.plant = fcOverTime(ref === 'run' ? rowsP : fxRefRows(rowsP, ref).rows, dates, keyOf, picked, k, pickF).plant;
  const name = hg ? nm(picked) : loomQ(picked, range.from, range.to), nameQ = name;   // WD1: with its quality on the chart too
  // the latest day with a cost: realisation − cost = profit, said on the card and handed to its Working (K15)
  const iC = lc ? -1 : S.dates.map((d, j) => j).filter((j) => ok(S.v[j]) && ok(S.cost[j])).pop() ?? -1;
  const C1 = iC >= 0 ? fcCostBeside(src.filter((r) => r.date === S.dates[iC] && String(keyOf(r)) === picked && (!pickF || pickF(r))), k) : null;
  if (typeof wkPut === 'function') wkPut('K15', C1 && ok(C1.cost) ? {name: nameQ, date: dfmt(S.dates[iC]), pp: ppk, real: C1.real, cost: C1.cost, n: C1.n} : null);
  const fw = ppk ? fwP : fwR, idTxt = C1 && ok(C1.cost) ? ` On ${dfmt(S.dates[iC])}: realisation ${fw(C1.real)} − ${ppk ? 'folded cost' : 'loom cost'} ${fw(C1.cost)}${ppk ? ' paise per folded pick' : ' a loom per day'} = profit ${fw(C1.real - C1.cost)}.` : '';
  const series = [{key: 'v', name: `${name}, ${lc ? 'profit (loom cost)' : ppk ? 'realisation per folded pick' : 'realisation'}`, vals: S.v, color: 'var(--c1)'}];
  if (!lc) series.push({key: 'c', name: `${name}, ${ppk ? 'folded cost per pick (loom cost)' : 'loom cost per loom per day'}`, vals: S.cost, color: 'var(--c1)', dash: true});
  series.push({key: 'p', name: 'Plant', vals: S.plant, color: 'var(--muted)', dash: true, faint: true});
  const chart = S.n ? lineChart({id: `fx-ot-${k}`, dates: S.dates, series, fmt: ff, breaks: true, aria: `${name}: ${fl}${at} by day, with the plant's`,
      onPick: (d) => fxDaysPanel(`${name}, ${dfmt(d)}`, `${dfmt(d)} · ${FXBASIS}${at}`, src.filter((r) => r.date === d && String(keyOf(r)) === picked && (!pickF || pickF(r))), false)})
    : el('p', {class: 'empty', text: `${nameQ} has no ${fl} on any day of this period${lc ? ' (no day with a loom cost)' : ''}${RR ? ` at ${rl} effective RPM` : ''}. Next: see Coverage on this tab, or pick another period.`});
  const ran = S.ld.filter((n) => n > 0).length, gaps = S.dates.filter((d, i) => S.ld[i] > 0 && S.v[i] == null).map(dfmt), nocost = lc ? [] : S.dates.filter((d, i) => S.v[i] != null && S.cost[i] == null).map(dfmt);
  return card(title, sub, ...ctl, chart, bp ? trBeamNote({kind: 'loom', loom: +picked}, Object.assign(bp.days.slice(), {beam: bp})) : null,
    S.n ? fxGuessLine(src.filter((r) => String(keyOf(r)) === picked && (!pickF || pickF(r))), `${nameQ}'s figures`) : null,
    S.dates.length === 1 && S.n ? el('p', {class: 'note', text: 'One day: one point. Next: pick 7 days or more to see a trend.'}) : null,
    S.n ? el('p', {class: 'note', text: `${nameQ} ran on ${ran} of the ${S.dates.length} day${S.dates.length === 1 ? '' : 's'}; the line has a figure on ${S.n}. A day with no figure is a gap in the line, never 0${gaps.length ? ` (ran but no figure: ${gaps.join(', ')}; not priced${lc ? ' or no loom cost yet' : ''})` : ''}.${nocost.length ? ` No loom cost yet, so no cost point: ${nocost.join(', ')}.` : ''}${hf ? ` Only its loom-days on ${hgfName(hf)}; the plant line stays the whole plant's.` : ''}${gaps.length || nocost.length ? ' Next: see Coverage on this tab, and Files per day on Data health.' : ''}`}) : null,
    S.n && !lc ? el('p', {class: 'note', text: `Dashed, same colour: the ${ppk ? 'folded cost per pick' : 'loom cost per loom per day'}${fxBOn()} on the loom-days with a loom cost. On a day with a loom cost the line is the realisation of those same loom-days, so line − dashed cost = the profit (loom cost) on the Profit switch; a day priced but not costed yet shows the realisation of every priced loom-day and no cost point${S.part.some(Boolean) ? `. Part of the day's realisation has no loom cost yet, so it is left out of that day's point: ${S.dates.filter((d, i) => S.part[i]).map(dfmt).join(', ')}. Next: see Files per day on Data health` : ''}${ref === 'run' ? '' : ppk ? `; at ${rl} RPM the loom cost stays the day's, so the folded cost per pick falls with the extra picks (the realisation per folded pick stays)` : `; at ${rl} RPM only the realisation moves, the loom cost stays the day's`}. It follows the Plant file · Actual switch at the top.${idTxt}`}) : null);
}

// ================================================================ R2 (11 Nov 2026): realisation inside the other tabs
// Owner only, behind the analysis switch, always on the As sold basis. Every money figure sits beside the existing figure,
// never in its place; without the switch (the plant view, any other admin, or the switch off) nothing here runs and every
// tab renders exactly as before. The masters load once per sign-in; until they are in, the figures are absent and the tab
// redraws when they arrive. The analysis over every loom-day the database holds runs once per load and is cached (fxAll).
let FXALL = null;
const fxOn = () => typeof fxAnalysisOn === 'function' && fxAnalysisOn() && !!COST;
function fxLive() {
  const part = npPart() && fxAnalysisOn();   // MB14: the masters are asked for with the first draw, and used once the older days and the costing are in
  if (!fxOn() && !part) return null;
  if (FX) return part ? null : FX;
  if (!FXP) fxLoad().then(() => { FXALL = null; if (D && !busyEditing('.tg') && !busyEditing('.assign') && !busyEditing('#gsearch') && !busyEditing('.trsearch')) { render(); if (dlg && dlg.open) drawPanel(true); } }).catch(() => {});
  return null;
}
function fxAll() {
  const F = fxLive(); if (!F) return null;
  const S = fxSDay();   // Round A7: the date chip's folding shortage (cache keyed by it); Round A10: each quality's own
  if (FXALL && FXALL.F === F && FXALL.C === COST && FXALL.D === D && FXALL.sk === S.key && FXALL.b === fxB()) return FXALL;   // Round Y: the rows depend on the loom data too (looms running); Round B2: and the basis
  const rows = fcAnalyse(Object.assign(fxInput(), {basis: FC_ASSOLD, s: S.s}));
  const byKey = new Map();
  for (const r of rows) {
    if (r.plant) continue;   // MB2: a loom-day's own row on screen is its own reading's
    const k = r.date + '|' + r.loom + '|' + r.hg, o = byKey.get(k) || {picks: 0, priced: 0, costed: 0, sale: 0, real: 0, lc: 0, lc_picks: 0, lc_gap: null, gaps: [], af: 0, afr: 0, afn: 0, lcaf: 0, lcafn: 0};
    o.picks += r.picks;
    if (r.gap) o.gaps.push(r.gap);
    else { o.priced += r.picks; o.sale += r.sale; o.real += r.real; if (r.costed) o.costed += r.picks; if (ok(r.s)) o.s = r.s; if (r.guess) o.gp = (o.gp || 0) + r.picks;   // Round A10: its quality's folding %; Round GL2: picks priced on a guessed link
      if (r.afold != null) { o.af += r.afold; o.afr += r.real; o.afn++; }   // Round A7: its A-grade folded picks
      if (r.profit_lc != null) { o.lc_picks += r.picks; o.lc += r.profit_lc; if (r.afold != null) { o.lcaf += r.afold; o.lcafn++; } } else if (r.lc_gap) o.lc_gap = r.lc_gap; }   // Round A4: the loom cost profit of the loom-day
    byKey.set(k, o);
  }
  // Round A7: real_pp stays per woven pick (now after shrinkage) for the rupee valuations (lost picks × it); real_fp and
  // profit_lc_pp are per A-grade folded pick (a gap until the day's costing is in), for showing
  for (const o of byKey.values()) { o.real_pp = o.priced ? o.real / o.priced * 100 : null; o.profit_lc = o.lc_picks ? o.lc : null;
    o.real_fp = o.afn && o.af > 0 ? o.afr / o.af * 100 : null; o.profit_lc_pp = o.lc_picks && o.lcafn && o.lcaf > 0 ? o.lc / o.lcaf * 100 : null; o.gap = o.priced ? null : (o.gaps[0] || 'not priced'); }
  return (FXALL = {F, C: COST, D, b: fxB(), s: S.s, sk: S.key, S, rows, byKey, at: new Map()});
}
// Round A7: the analysis rows for a period at its own s (a period across months: the picks-weighted s of its months);
// within the date chip's month they are fxAll's rows. → rows (with .S), or null while the masters load.
function fxAllAt(from, to) {
  const A = fxAll(); if (!A) return null;
  const S = fxSPer(from, to);
  if (S.key === A.sk) { A.rows.S = A.S; return A.rows; }
  const k = S.key;
  if (!A.at.has(k)) { const R = fcSOk(S.s) && fcSOk(A.s) ? fcAtS(A.rows, S.s) : fcAnalyse(Object.assign(fxInput(), {basis: FC_ASSOLD, s: S.s})); R.S = S; A.at.set(k, R); }
  return A.at.get(k);
}
const fxDayRows = (date) => { const A = fxAll(); return A ? A.rows.filter((r) => r.date === date) : null; };
const fxLd = (date, loom, hg) => { const A = fxAll(); return A ? A.byKey.get(date + '|' + loom + '|' + hg) || null : null; };
// Rupees of realisation for a number of picks (costing basis) on one loom-day: null when that loom-day is not priced.
const fxPicksRs = (date, loom, hg, picks) => { const o = fxLd(date, loom, hg); return o && o.real_pp != null ? picks * o.real_pp / 100 : null; };
// The realisation per pick of a head group on a day (all its priced looms), or null.
function fxHgPp(date, w, hg) { const rows = fxDayRows(date); return rows ? fxHgOf(rows, w, hg) : null; }
// Round A8 (Divyam, 25 Nov 2026): the Quality period bar. A period's analysis rows (from..to) at the period's folded-basis s
// (fxAllAt: the date chip's s within its month, the picks-weighted s across months), cut to the period; Last day gives the
// same rows as fxDayRows. Cached with fxAll.
function fxPerRows(P) {
  const A = fxAll(); if (!A) return null;
  if (!A.per) A.per = new Map();
  const k = P.from + '|' + P.to;
  if (!A.per.has(k)) { const R0 = fxAllAt(P.from, P.to), R = R0.filter((r) => r.date >= P.from && r.date <= P.to); R.S = R0.S; R.lday = R0.lday || A.rows.lday; A.per.set(k, R); }
  return A.per.get(k);
}
// BM2: each priced loom-day's realisation per woven pick, in rupees, at the period's own folding % (its rows, one a style, pooled)
function fxPerPp(P) {
  const R = fxPerRows(P) || []; if (R.pp) return R.pp;
  const t = new Map(); for (const r of R) { if (r.gap || !(r.picks > 0)) continue; const k = r.date + '|' + r.loom + '|' + r.hg, o = t.get(k) || {p: 0, r: 0}; o.p += r.picks; o.r += r.real; t.set(k, o); }
  return (R.pp = new Map([...t].map(([k, o]) => [k, o.r / o.p])));
}
const fxHgPer = (P, w, hg) => { const rows = fxPerRows(P); return rows ? fxHgOf(rows, w, hg) : null; };
const fxP = (P) => typeof P === 'string' ? {from: P, to: P} : P;   // a day, or a period {from, to}
const fxOne = (P) => P.from === P.to;
// MB2: how a quality ran, against its references: a plant figure has no minutes, so it is not in here; By head group on Realisation has it
function fxHgOf(rows, w, hg) {
  const R = rows.filter((r) => !r.plant && r.hg === hg && r.width === String(w)), t = fcSum(R), tl = fcSum(R, false);
  // Round A4 (Divyam, 24 Nov 2026): profit on the loom cost basis (By head group's figure: priced rows only, never U), and the
  // margin over loom cost: realisation above the loom cost of the loom-days with a loom cost profit
  const C = R.filter((r) => r.profit_lc != null), conv = C.reduce((a, r) => a + r.lcost, 0), realC = C.reduce((a, r) => a + r.real, 0);
  return t.priced ? {real_pp: t.real_pp, real_fp: t.real_fp, coverage: t.coverage, real_ld: t.real_ld, profit_pp: tl.lc_ld ? tl.profit_lc_pp : null, profit_ld: tl.lc_ld ? tl.profit_lc_ld : null, profit: tl.lc_ld ? tl.profit_lc : null,
    lc_ld: tl.lc_ld, lc_gaps: tl.lc_gaps, margin: conv > 0 ? (realC - conv) / conv : null, realC, conv, T: t, R} : null;
}
// Quality tab (R2): the head group's realisation and profit beside its running figures, and the margin pill.
// Round A4 (Divyam, 24 Nov 2026): Profit is on the loom cost basis (paise a pick and ₹ a loom a day), the pill is the margin
// over loom cost, and pointing at the cell gives the profit at the table's reference (mode 'bm' | 'best' | 'tgt'): each
// loom-day re-worked at its head group's reference effective RPM, the loom cost held (Round Y decision 4), B grade scaled.
// Advisory round (24 Nov 2026): the next step for a loom cost profit gap. A missing costing day, loom data or CFM reading is put right in
// Files per day on Data health; a day on which no loom ran needs another day; the fabric records lag the loom data (Coverage).
const fxLcNext = (why) => why === 'no loom ran' ? 'pick another day with the date chip' : why === 'no fabric data for the day' ? 'see Coverage on the Realisation tab' : 'see Files per day on Data health';
function fxHgCells(P0, w, hg, mode) {
  if (!fxOn()) return null;
  if (!fxAll()) return [el('td', {class: 'num'}, el('span', {class: 'note', text: '…'})), el('td', {class: 'num'}), el('td', {class: 'num'})];
  const P = fxP(P0), inD = fxOne(P) ? 'on this day' : 'in this period';   // Round A8: a day or the Quality bar's period
  const h = hg === 'Unassigned' ? null : fxHgPer(P, w, hg);
  if (!h) return [el('td', {class: 'num'}, el('span', {class: 'pill muted', text: 'not priced', title: `No priced loom-day for this head group ${inD}: see Coverage on the Realisation tab`})), el('td', {class: 'num'}), el('td', {class: 'num'})];
  const marg = h.margin == null ? null : el('span', {class: 'pill ' + (h.margin >= 0 ? 'good' : 'bad'), title: 'Margin over loom cost: the realisation above the loom cost of the loom-days with a loom cost profit, as a % of that loom cost', text: `${h.margin >= 0 ? '+' : '−'}${Math.abs(h.margin * 100).toFixed(0)}% over loom cost`});
  const nm = {bm: 'benchmark', best: 'best', tgt: 'target'}[mode] || 'benchmark', RR = fxHgRef(h, mode), ref = RR ? RR.ref : null;
  const miss = RR && RR.miss ? ` · ${RR.miss} loom-day${RR.miss === 1 ? '' : 's'} with no ${nm} effective RPM or minutes left out` : '';
  const tip = h.profit_ld == null ? null : `${hg}, ${w} cm · Profit (loom cost)\nCurrent: ${fxPaise(h.profit_pp)} paise per folded pick · ${fxMoney(h.profit_ld)} a loom a day\n${nm.charAt(0).toUpperCase() + nm.slice(1)}: ${ref && ref.lc_ld ? `${fxPaise(ref.profit_lc_pp)} paise per folded pick · ${fxMoney(ref.profit_lc_ld)} a loom a day (each loom at its ${nm} effective RPM, the loom cost held${miss})` : `none (no ${nm} effective RPM to compare with). Next: ${mode === 'tgt' ? 'set its target RPM on Targets' : 'use another reference above the table'}.`}`;
  const why = Object.keys(h.lc_gaps || {})[0];
  return [el('td', {class: 'num'}, el('div', {class: 'mv'}, el('div', {class: 'v'}, fxPaise(h.real_fp), fxGuessTag(h.T)), el('div', {class: 'ref', text: `${fxMoney(h.real_ld)} /loom/day${h.coverage < 1 - 1e-9 ? ` · ${fxPct(h.coverage)} priced` : ''}`}))),
    el('td', {class: 'num', 'data-sort': h.profit_pp == null ? null : String(h.profit_pp)}, el('div', {class: 'mv', 'data-htip': tip}, el('div', {class: 'v', text: h.profit_pp == null ? '—' : fxPaise(h.profit_pp)}),
      el('div', {class: 'ref', text: h.profit_pp == null ? (why || 'no costing day') + '. Next: ' + fxLcNext(why || 'no costing day') : `${fxMoney(h.profit_ld)} /loom/day`}), marg ? el('div', {}, marg) : null)),
    fxEarnCell(h, w)];
}
// MB4: what it earns a loom a day (fcEarnOf), on the rows of the profit beside it, with how far its price now is from the price to break even (billed)
function fxEarnCell(h, w) {
  const E = fcEarnOf(h.R), x = fxPriceAt(fcPriceNeed(h.R), false), short = !ok(x.room) ? null : x.room === 0 ? 'at its price' : `${fxMet(Math.abs(x.room))} a metre ${x.room < 0 ? 'short' : 'spare'}`;
  const part = E.ld && E.out > 0 ? el('div', {class: 'ref', text: `on ${E.ld} of ${E.ld + E.out} loom-days`, title: `Left out, never counted as ₹0: ${E.out} (${E.why}). Next: ${fxEarnNext(E.why)}`}) : null;
  return el('td', {class: 'num', 'data-sort': E.ld ? String(Math.round(E.earns_ld)) : null}, el('div', {class: 'mv'}, el('div', {class: 'v'}, E.ld ? fxMoney(E.earns_ld) : '—', E.ld ? fxGuessTag(h.T) : null), part,
    el('div', {class: 'ref', text: E.ld ? short || 'price to break even not known yet. Next: pick a longer period' : `${E.why || 'no costing day'}. Next: ${fxEarnNext(E.why || 'no costing for the day')}`, title: ok(x.even) ? `Price now ${fxMet(x.now)}, to break even ${fxMet(x.even)}, never below ${fxMet(x.never)} a metre, as billed` : E.ld ? 'No loom-day on its latest fabric record has its loom cost yet' : null})));
}
// Quality, Current vs reference (13 Nov 2026): total loom realisation = looms ran × the head group's realisation per loom-day.
// Unpriced looms are not guessed: with fewer priced, the cell shows the priced looms' total and says how many.
// Round A8: over a period, looms = the period's loom-days that ran (min_run_min, 60 minutes, or more) and the total is loom-days × ₹ per loom-day.
// CQ4: under it, where the gap to the reference picked lies (no such reference: against the benchmark), its parts adding to the gap
function fxHgTotalCell(P0, w, hg, looms, mode) {
  if (!fxOn()) return null;
  if (!fxAll()) return el('td', {class: 'num'}, el('span', {class: 'note', text: '…'}));
  const P = fxP(P0), one = fxOne(P), u = one ? 'looms' : 'loom-days';
  const h = hg === 'Unassigned' ? null : fxHgPer(P, w, hg), T = h ? fcLoomTotal(looms, h.real_ld, h.T.priced_ld) : null;
  if (!T) return el('td', {class: 'num'}, el('span', {class: 'pill muted', text: 'not priced', title: `No priced loom-day for this head group ${one ? 'on this day' : 'in this period'}: see Coverage on the Realisation tab`}));
  if (typeof wkPut === 'function' && !WKD.C2) wkPut('C2', {hg, looms, ld: h.real_ld, priced: T.priced, full: T.full});   // Round J: the first priced head group
  if (typeof wkPut === 'function' && !WKD.C3 && h.margin != null) wkPut('C3', {hg, real: h.realC, conv: h.conv});
  const sp = fxGapSplit(P0, w, hg, mode || 'bm') || fxGapSplit(P0, w, hg, 'bm'), spT = sp && sp.ok ? `gap to the ${{bm: 'benchmark', best: 'best', tgt: 'target'}[sp.mode]} ${fxGapRs(sp.tot)}: ${fxSplitTxt(sp)}` : '';
  // MB15A: on a new page a gap short of the reference has the savings rule's lines, as Gap to the reference has
  const gl = !spT || !npIs() || !(sp.tot < -0.5) ? [] : npRulePer(-sp.tot, one ? [P.to] : (D.complete_days || []).filter((d) => d >= P.from && d <= P.to), (x) => String(x.width) === String(w) && x.hg === hg, {});
  return el('td', {class: 'num', 'data-sort': String(Math.round(T.rs))}, el('div', {class: 'mv'}, el('div', {class: 'v', text: fxMoney(T.rs)}),
    el('div', {class: 'ref', text: T.full ? `${looms} × ${fxMoney(h.real_ld)}` : `${T.priced} of ${looms} ${u} priced`, title: T.full ? null : `Only the priced ${u} are counted; the rest are a gap in the realisation analysis, not guessed`}), spT ? el('div', {class: 'ref gapsplit', text: spT.replace(/−₹/g, '−\u2060₹')}) : null, npRuleN(gl)));
}
// A money cell beside an existing figure: rupees, or a "not priced" pill (a gap, never ₹0); '…' while the masters load.
function fxRsCell(rs, o) {
  if (!fxOn()) return null;
  if (!fxAll()) return el('span', {class: 'note', text: '…'});
  if (rs == null) return el('span', {class: 'pill muted', text: o && o.why ? o.why : 'not priced', title: 'This loom-day is a gap in the realisation analysis: see Coverage on the Realisation tab'});
  return el('span', {class: o && o.cls ? o.cls : null, text: fxMoney(rs)});
}
const fxRsNote = (rs, what) => rs == null ? '' : ` (${fxMoney(rs)} of realisation ${what || 'lost'})`;
// Actions (12 Nov 2026, replaces the "In rupees" strip): two tiles beside the KPIs. Realisation per pick on the day shown,
// weighted by each quality's picks (= the day's realisation ÷ its priced picks; owner with the analysis on), with the two
// biggest qualities in the mix; and the day's cost per pick (the Costing tab's headline, incl. cut piece loss, whole plant).
// Each has the delta against the days before and the 7-day line, like the other tiles.
// Round C2b (audit #28): the Realisation per pick tile's note, short (on the tile, 3 lines at most) and in full (on pointing,
// and at the top of Realisation per pick by quality). T = fcSum of the day's rows on the width picked, mix = fcQualityMix of them.
function fxRealWords(A, T, mix) {
  const top = mix ? mix.mix.slice(0, 2).map((m) => `${m.key.split('|')[0]} ${fxPct(m.share)} at ${fxPaise(m.real_fp)}`).join(' · ') : '';
  const cov = T.coverage < 1 - 1e-9 ? ` · ${fxPct(T.coverage)} of picks priced` : '';
  const m1 = mix && mix.mix[0] ? `biggest ${mix.mix[0].key.split('|')[0]} ${fxPct(mix.mix[0].share)} at ${fxPaise(mix.mix[0].real_fp)}` : '';
  return {short: `per A-grade folded pick${m1 ? ' · ' + m1 : ''}${cov}`, full: `per A-grade folded pick, ${fxSTxt(A.S, true)} · ${top}${cov}`};
}
function fxActionTiles(kpi, last7, spk) {
  const out = [], pr = plantBefore(D.latest);   // MB5: the 7 plant days before
  if (fxOn()) {
    const A = fxAll();
    const T = (dates) => A ? fcSum(A.rows.filter((r) => dates.includes(r.date) && inW(r.width))) : null;
    const cur = T([D.latest]), prv = pr.length ? T(pr) : null;
    const mix = A ? fcQualityMix(A.rows.filter((r) => r.date === D.latest && inW(r.width))) : null;
    // Round A7 (design): realisation per A-grade folded pick for the day; a gap until the day's costing is in (its rupees still count)
    const has = cur && cur.priced > 0, hasF = has && ok(cur.real_fp), RW = hasF ? fxRealWords(A, cur, mix) : null;
    if (typeof wkPut === 'function') wkPut('B2:real', hasF ? {real: cur.real, picks: cur.afold} : null);   // Round J
    out.push(actTap(kpi('Realisation per pick', !A ? '…' : hasF ? fxPaise(cur.real_fp) : '—', hasF ? 'paise per folded pick' : '', hasF && prv && ok(prv.real_fp) ? delta(cur.real_fp, prv.real_fp, true, (x) => x.toFixed(2), ' paise', pr.filter((d) => { const t = T([d]); return ok(t.real_fp); }).length) : null,
      !A ? 'loading the fabric masters' : hasF ? RW.short : has ? `costing for ${dfmt(D.latest)} not in yet: realisation per folded pick needs the day's B grade and cut pieces. Next: ${tcNext()}` : 'nothing priced on this day',
      spk(last7.map((d) => { const t = T([d]); return t && t.priced ? t.real_fp : null; }), f2, 'Realisation per folded pick, paise')), 'real'));   // Round A1: opens Realisation per pick by quality
    if (hasF && typeof kpiCap === 'function') kpiCap(out[out.length - 1], RW.full);   // Round C2b (audit #28): 3 lines; in full at the top of its view
    // Round GL2 (design 3.4): the tile's figure rests partly on a guessed link
    const gtg = hasF ? fxGuessTag(cur) : null, gv = gtg ? out[out.length - 1].querySelector('.val') : null;
    if (gv) gv.append(gtg);
  }
  if (COST && typeof cDays === 'function') {
    const C = cDays(), byD = new Map(C.map((d) => [d.date, d])), cd = byD.get(D.latest), last = C.filter((d) => d.date <= D.latest).slice(-1)[0];
    // folded cost per pick on the picks made, after the normal folding shortage (CQF, 23 Dec 2026; fnMap, costing.js), as on Costing; the
    // prior days' figure is Σ their rupees ÷ Σ those picks
    const N = fnMap(), nv = (d) => { const x = N.get(d); return x ? x.v : null; }, cn = cd ? N.get(cd.date) : null;
    const prev = foldNormPer(N, pr), has = cn && ok(cn.v);
    if (typeof wkPut === 'function') wkPut('B2:fold', has ? fnWk(cd) : null);   // Round J
    const ft = kpi('Folded cost per pick', has ? pn(cn.v, 2) : '—', has ? 'paise' : '', has ? delta(cn.v, prev, false, (x) => x.toFixed(2), ' paise', pr.filter((d) => ok(nv(d))).length) : null,
      has ? `whole plant, ${fnTxt(cn)}${typeof bName === 'function' && bName() ? ', ' + bName() : ''} · cost per pick made ${pn(cd.cpp, 2)}` : cd ? `the costing for ${dfmt(D.latest)} has no folded cost or OPEX figure. Next: ${tcNext()}` : `no costing day for ${dfmt(D.latest)} yet${last && ok(nv(last.date)) ? ` · ${dfmt(last.date)}: ${pn(nv(last.date), 2)} paise` : ''}`,
      spk(last7.map(nv), f2, 'Folded cost per pick, paise'));
    out.push(fxOn() ? actTap(ft, 'fq') : ft);   // Round A3 (item 8): the owner's tile opens Folded cost per pick by quality
  }
  return out;
}
// Round F (Divyam, 18 Nov 2026): Target realisation per pick and Target profit per pick, owner only (fxOn), not clickable,
// on Actions beside Target cost per pick. Same day, As sold, all widths. Realisation: each loom-day's target picks (its picks
// + the extra picks at target effective RPM) × its own realisation per pick (fcTargetReal), a mix effect only. Profit: that
// − the target folded cost per pick (fcTargetFoldLc since Round A4: the day's loom cost with the same savings, extra picks
// and added costs, no B grade and no cut pieces, A-grade folded picks = target picks × (1 − folding shortage)).
function fxTargetTiles(kpi, tc, fs) {
  if (typeof wkPut === 'function') { wkPut('B5:real', null); wkPut('B5:profit', null); wkPut('B5:rs', null); }   // Round J: nothing from an earlier draw while loading
  if (!fxOn()) return [];
  const rows = fxDayRows(tc.date || D.latest);
  if (!rows) return [kpi('Target profit per pick', '…', '', null, 'loading the fabric masters; if this stays, press Refresh (the round arrow)')];
  const ex = new Map();
  for (const x of tc.looms || tcLooms(tc.date || D.latest)) { const k = x.loom + '|' + x.hg, v = ex.has(k) ? ex.get(k) : 0, e = tcExtraFab(x); ex.set(k, v == null || e == null ? null : v + e / FC_PICKS_PER_INCH); }
  const T = fcTargetReal(rows, (r) => ex.has(r.loom + '|' + r.hg) ? ex.get(r.loom + '|' + r.hg) : null), now = fcSum(rows);
  if (typeof wkPut === 'function') { wkPut('B5:real', ok(T.pp) ? {num: T.num, tp: T.tp, s: T.s, now: now.real_fp} : null); wkPut('B5:profit', null); }   // Round J; Round A7: ÷ target A-grade folded picks
  // Round A1 (Divyam, 24 Nov 2026): the Target realisation per pick tile is gone; its figure stays inside Target profit per pick
  const date = tc.date || D.latest, out = [];
  if (!tc.ok) { out.push(kpi('Target profit per pick', '—', '', null, `${tcUnavail(date)}. Next: see Files per day on Data health.`)); return out; }
  // Round A4 (Divyam, 24 Nov 2026): the target folded cost on the loom cost basis: the day's loom cost total (Round A3: corrected
  // POWER) less its cut piece loss, less the CFM and pressure savings, plus the growing costs, no B grade;
  // over the target A-grade folded picks (the folding shortage kept, answer 2 b)
  const fday = fxCost().find((d) => d.date === date), L = ((fxAll() || {}).rows || {}).lday ? fxAll().rows.lday[date] : null;
  // Round A10 (design section 3): the target picks' own folding %, s_T = Σ (target picks × its quality's figure) ÷ Σ target
  // picks over the loom-days that wove, applied to the costing's target production picks; no separate day's-own line
  const sT = ok(fs && fs.s) ? fcShortT(rows, (r) => ex.has(r.loom + '|' + r.hg) ? ex.get(r.loom + '|' + r.hg) : 0, fxSDay().s).s : null;
  const TF = fday ? fcTargetFoldLc(L, tc, fday.picks * 1e5, tc.E, sT) : null, tf = TF ? TF.pp : null, pr = fcTargetProfit(T.pp, tf);
  if (typeof wkPut === 'function' && ok(pr)) wkPut('B5:profit', {tr: T.pp, total: L.total, cut: L.cut || 0, Sc: tc.Sc || 0, Sp: tc.Sp || 0, Add: tc.Add, P: fday.picks * 1e5, E: tc.E, s: sT});   // Round J: the parts of fcTargetFoldLc
  const R$ = ok(pr) ? fcTargetProfitRs(pr, fday.picks * 1e5, tc.E, sT) : null;
  if (typeof wkPut === 'function') wkPut('B5:rs', R$ ? {pp: pr, P: fday.picks * 1e5, E: tc.E, s: sT} : null);
  // Round C2b (Divyam, 28 Nov 2026, audit #28): the tile's note kept within 3 lines (the basis, the two halves, the rupees in
  // the day); the full note on pointing at it, and in the Guide (this tile opens no view)
  const nleft = tcGapText(tc).length, cov = T.coverage < 1 - 1e-9;
  const full = ok(pr) ? `As sold${typeof bTxt === 'function' ? bTxt() : ''} · target realisation ${fxPaise(T.pp)} − target folded cost ${pn(tf, 2)} (loom cost basis: the day's loom cost less the CFM and pressure savings, no B grade or cut pieces, the target picks' folding %, ${fxPc2(sT)}) · ${fxPct(T.coverage)} of picks${nleft ? ` · ${nleft} part${nleft === 1 ? '' : 's'} left out, see Where the saving is` : ''}.${R$ ? ` Target: ${fwR(R$.rs)} in the day on ${fxLakh(R$.afold)} lakh A-grade folded picks (every target pick taken as A grade, less the target picks' folding %, ${fxPc2(sT)}; no B grade loss assumed)${cov ? `; the profit per pick is worked on the ${fxPct(T.coverage)} of picks priced and with a target` : ''}.` : ''}` : null;
  out.push(ok(pr)
    ? kpiCap(kpi('Target profit per pick', fxPaise(pr), 'paise', null, `${fxBName() ? fxBName() + ' · ' : ''}target realisation ${fxPaise(T.pp)} − target folded cost ${pn(tf, 2)}${R$ ? ` · ${fwR(R$.rs)} in the day` : ''}${cov ? ` · ${fxPct(T.coverage)} of picks` : ''}${nleft ? ` · ${nleft} left out. Next: see Where the saving is` : ''}`), full)
    : kpi('Target profit per pick', '—', '', null, !ok(fs && fs.s) ? 'needs the folding shortage: no costing day this month has all its figures yet. Next: see Files per day on Data health.' : !ok(tf) ? `no loom cost for ${dfmt(date)}: that day's costing has no folded cost per pick or folded picks. Next: see Files per day on Data health.` : `needs the target realisation per pick: no loom that ran is both priced and has a target RPM. Next: see Coverage on the Realisation tab, and set targets on Targets.`));
  return out;
}
// The break-even per loom per day on one date, shared by the Actions Break-even realisation tile (Round A1; the chart before it) and (Round W, 20 Nov 2026) the Realisation
// tab's Break-even realisation tile: (total expenses + cut piece loss, Costing) ÷ the looms running that day. No costing day
// = cost and be null (a gap, never 0); wk = the figures the Working (B7, K7:be) works its line from.
function fxBreakEven(date) {
  // Round Y, D1 a (Divyam, 23 Nov 2026): the loom cost basis's own pool, (OPEX + cut piece loss; Round E2: no net B grade), on the costing
  // basis chosen at the top (Round B2: bDays, as profit), so realisation a loom − break-even = Profit (loom cost basis) a
  // loom when every loom is priced, on either basis
  // Round D1: the arithmetic is brief_calc.js bcBeDay, so the Daily Brief's pack works the same figure
  const {cd, C, running, cost, be} = bcBeDay(fxCost().find((d) => d.date === date), ldAll(D), date);
  return {cd, C, running, cost, be, wk: cost != null ? {cost, pool: C.pool, bnet: C.bnet, looms: running} : null};
}
// ---------------------------------------------------------------- Round A1 (Divyam, 24 Nov 2026): Actions, owner only
// The Break-even realisation tile on Actions: the same figure as the Realisation tab's tile (fxBreakEven), on the date chip's
// day, with its 7-day line; it opens Break-even realisation by day (fxBeTrendCard).
function fxBeActTile(kpi, last7, spk) {
  if (!fxOn()) return null;
  const B = fxBreakEven(D.latest), has = ok(B.be);
  if (typeof wkPut === 'function') wkPut('B7', B.wk);
  const why = !B.cd ? `no costing for ${dfmt(D.latest)} yet: it shows once that day's costing file is read. Next: see Files per day on Data health.`
    : !B.C ? `the costing for ${dfmt(D.latest)} has no folded cost per pick or no A-grade folded picks. Next: see Files per day on Data health.`
    : `no loom ran on ${dfmt(D.latest)}, so there is nothing to share the cost over. Next: pick another day with the date chip.`;
  const t = kpi('Break-even realisation', has ? fxMoney(B.be) : '—', has ? 'a loom a day' : '', null,
    has ? fxBeWords(B) : why,
    spk(last7.map((d) => fxBreakEven(d).be), fxMoney, 'Break-even realisation, ₹ a loom a day'));
  t.classList.add('actbe');
  return actTap(t, 'be');
}
let FXBEPER = 'mtd';
vcOne('w2-act-be-period', ['7', '14', '30', 'mtd', 'range'], (v) => { FXBEPER = v; }, true);   // a choice only, kept with lsSet (no masters on the device)
// Break-even realisation by day: every costing day up to the date chip's day with its break-even (fxBreakEven, the chosen
// basis), its own period (month to date to begin with), the period's average (Σ cost ÷ Σ looms running) as a line, and a
// week line on the same average. A costing day with no loom running, or no folded cost, is left out and named.
function fxBeTrendCard() {
  if (!fxOn()) return null;
  const title = ACTV.be[0], sub = `Owner only · (operating expenses + cut piece loss) ÷ looms running, day by day${fxBTxt()}`;
  const all = fxCost().filter((d) => d.date <= D.latest).map((d) => ({d: d.date, B: fxBreakEven(d.date)}));
  if (!all.length) return card(title, sub, el('p', {class: 'empty', text: 'No costing day up to the day shown yet. Next: see Files per day on Data health.'}));
  const FP = cMon() ? pmPer('be') : FXBEPER, ds = all.map((r) => r.d), inR = FP === 'range' ? new Set(rngDays(ds)) : null, ym = D.latest.slice(0, 7);
  const per = cMon() ? pmIn('be', all, (r) => r.d) : FP === 'mtd' ? all.filter((r) => r.d.slice(0, 7) === ym) : inR ? all.filter((r) => inR.has(r.d)) : all.slice(-(+FP));
  const rows = per.filter((r) => ok(r.B.be)), out = per.filter((r) => !ok(r.B.be));
  const avg = (L) => { const c = L.reduce((a, r) => a + r.B.cost, 0), n = L.reduce((a, r) => a + r.B.running, 0); return n > 0 ? c / n : null; };
  const b = (v, t, sh) => el('button', {type: 'button', 'aria-pressed': FXBEPER === v ? 'true' : 'false', 'aria-label': t, onclick: (ev) => { FXBEPER = v; lsSet('w2-act-be-period', v); redrawCard(ev.currentTarget); }}, el('span', {class: 'lgl', text: t}), el('span', {class: 'sml', text: sh || t}));
  const ok7 = all.filter((r) => ok(r.B.be));
  const bar = el('div', {class: 'toolbar perbar stickper'}, cMon() ? pmPerCtl('be') : el('div', {class: 'seg', role: 'group', 'aria-label': 'Period'}, b('7', '7 days', '7d'), b('14', '14 days', '14d'), b('30', '30 days', '30d'), b('mtd', 'Month to date', 'MTD'), b('range', 'Dates')),
    FP === 'range' && !cMon() ? rngCtl(ds, render) : null, per.length ? el('span', {class: 'note', text: `${FP === 'mtd' ? 'Month to date: ' : ''}${dfmt(per[0].d)} – ${dfmt(per.at(-1).d)} · ${rows.length} of ${per.length} costing day${per.length === 1 ? '' : 's'}`}) : null,
    wkPill(wkBy(ok7, D.latest, (r) => r.d, avg, 'down'), {what: 'Break-even realisation (Σ cost ÷ Σ looms running)', fmt: fxMoney, unit: 'a loom a day'}));
  const A = avg(rows);
  // Round C2b (Divyam, 28 Nov 2026, audit #4): beside it, the day's realisation, ₹ a loom a day (As sold, both widths). MB1 (Divyam,
  // 25 Dec 2026, app audit change 2): shared over every loom that ran, as the break-even is, so the space between the two lines is the
  // one Over break-even (fcOverBe): Profit (loom cost) a loom a day, as on Realisation and in the brief. A day with
  // nothing priced is a gap in the line, never ₹0. Realisation does not move with the switch, so this line names no basis.
  // the rows at the period's own folding % (fxAllAt: a period across months weights each quality's months by its loom picks)
  const FA = fxAll(), AR = FA && rows.length ? fxAllAt(rows[0].d, rows.at(-1).d) : null, byD = new Map();
  if (AR) for (const x of AR) { if (!byD.has(x.date)) byD.set(x.date, []); byD.get(x.date).push(x); }
  const RL = new Map(rows.map((r) => { const t = AR && byD.has(r.d) ? fcSum(byD.get(r.d)) : null; return [r.d, t && t.priced_ld ? t : null]; }));
  const O = new Map(rows.map((r) => [r.d, fcOverBe(RL.get(r.d), r.B.running)]));
  const rl = (r) => O.get(r.d).real, rn = (r) => O.get(r.d).n;
  const rper = perAvg(rows, {get: rl, agg: 'w', w: rn});   // Σ realisation ÷ Σ the looms it is shared over, over the period's days with a figure
  const nreal = rows.filter((r) => ok(rl(r))).length, Ar = rper ? avg(rows.filter((r) => ok(rl(r)))) : null;   // break-even over the same days as the realisation
  // the period's own gap: Σ profit ÷ Σ loom-days that ran, over the days with one
  const od = new Set(rows.filter((r) => ok(O.get(r.d).over)).map((r) => r.d)), TP = od.size ? fcSum(AR.filter((x) => od.has(x.date))) : null, Op = TP ? fcOverBe(TP).over : null;
  const npT = TP ? fcNpTxt(TP, false) : '';
  const chart = rows.length ? lineChart({id: 'act-be', dates: rows.map((r) => r.d), aria: 'Break-even realisation and realisation, ₹ a loom a day, day by day', fmt: fxMoney,
    refs: ok(A) ? [{v: A, label: `Period average ${fxMoney(A)}`}] : [],
    series: [{key: 'be', name: 'Break-even realisation, ₹ a loom a day', vals: rows.map((r) => r.B.be), color: CSL.cost},
      {key: 'real', name: 'Realisation, ₹ a loom a day (As sold)', vals: rows.map(rl), color: CSL.real, per: rper, off: FA ? (nreal ? null : 'nothing priced on these days') : 'loading the fabric masters'}]})
    : el('p', {class: 'empty', text: 'No day in this period has a break-even: pick a longer period.'});
  const tb = rows.length ? actTable('be', ['Date', ['Looms', 'running'], ['Cost', '₹, the day'], ['Break-even', '₹ a loom a day'], ['Realisation', '₹ a loom a day'], ['Over break-even', '₹ a loom a day'], ['Looms', 'not priced']],
    rows.slice().reverse().map((r) => { const v = rl(r), {over: m, np, na} = O.get(r.d), has = !!RL.get(r.d);
      return [[dfmt(r.d), r.B.running, fxMoney(r.B.cost), fxMoney(r.B.be), ok(v) ? fxMoney(v) : '—', ok(m) ? fwR(m) : '—', has ? na ? `${np}; ${na} no CFM` : np : '—'], [r.d, r.B.running, r.B.cost, r.B.be, v, m, has ? np : null]]; }), [1, 2, 3, 4, 5, 6],
    [el('b', {text: 'Period'}), `${rows.reduce((a, r) => a + r.B.running, 0)} loom-days`, fxMoney(rows.reduce((a, r) => a + r.B.cost, 0)), el('b', {text: fxMoney(A)}), rper ? fxMoney(rper.v) : '—', ok(Op) ? fwR(Op) : '—', TP ? TP.unrec_ld : '—']) : null;
  const last = rows.at(-1);
  return card(title, sub, last ? el('p', {class: 'note', text: `${dfmt(last.d)}: ${fxMoney(last.B.be)} a loom a day (${fxMoney(last.B.cost)} ÷ ${last.B.running} looms running). Period average ${fxMoney(A)} a loom a day: the period's cost ÷ its loom-days running, so a day with more looms weighs more.`}) : null,
    bar, chart, AR ? fxGuessLine(AR.filter((x) => RL.has(x.date)), 'The realisation line') : null, tb,
    out.length ? el('p', {class: 'note', text: `Left out: ${out.map((r) => `${dfmt(r.d)} (${!r.B.C ? 'no folded cost per pick or no A-grade folded picks on its costing' : 'no loom running'})`).join(', ')}. Next: see Files per day on Data health.`}) : null,
    rows.length && FA ? el('p', {class: 'note', text: `Realisation, ₹ a loom a day: the day's realisation (As sold, both widths) ÷ every loom that ran, as the break-even is, at the period's own folding %; where it sits above break-even the gap is the day's profit a loom${rper ? `. Period: ${fxMoney(rper.v)} a loom a day (total realisation ÷ total loom-days running, ${rper.n} of ${rper.m} days), against a break-even of ${fxMoney(Ar)} on those days` : ''}.${npT ? ` ${npT} in the period: they cost money and bring no realisation here, so they pull the gap down. Next: see Coverage on the Realisation tab. The Realisation tile there is a priced loom's own, so it reads higher.` : ''}${nreal < rows.length ? ` ${rows.length - nreal} day${rows.length - nreal === 1 ? ' has' : 's have'} nothing priced: a gap in the line and "—" in the table, never ₹0. Next: see Coverage on the Realisation tab.` : ''} Over break-even = realisation − break-even = Profit (loom cost basis) ÷ the looms that ran, the same figure as on the Realisation tab and in the Daily Brief${rows.some((r) => O.get(r.d).na) ? '. A priced loom with no CFM reading that day has no loom cost, so it is left out of Realisation and of Over break-even ("1 no CFM" in the last column) but not of Break-even: on that day the columns differ by a little. Next: see Missed loom readings on Data health' : ''}.`}) : null,
    el('p', {class: 'note', text: 'Break-even realisation = what each running loom has to realise in a day to cover the day\'s cost: the same figure as the tile and as Break-even realisation on the Realisation tab. A day without its costing file is not a costing day and is not drawn.'}));
}
// Realisation per pick by quality: the day's priced picks, quality by quality (As sold), with the floor's figure as a line.
// A quality with nothing priced is named under the chart with its reason, never drawn as 0.
// Round A5 (Divyam, 25 Nov 2026, option B): the split bar. Round A7 (the folded basis, design 2026-11-25): each bar is the
// quality's realisation per A-grade folded pick, and inside it the folded cost per pick of the SAME priced loom-days with a
// loom cost profit (their loom cost ÷ their A-grade folded picks, Round E2; fcSum's real_fp_lc and cost_fp): grey = the
// cost the realisation covers, green = the realisation left above it, red = how far the cost runs past it (fcRealLessFold).
// The difference is the quality's profit per folded pick (the Realisation tab's By head group figure). Not Folded cost per pick
// by quality's figure (that one covers every loom-day of the quality, priced or not), named. Round A7, scope item 1 (Divyam,
// answer a): a hollow diamond at the quality's target folded cost (Round A6's Target folded cost, which covers every loom-day
// of the quality, named), and the column Profit per folded pick at target = its realisation per target A-grade folded pick
// (every target pick A grade: its realisation per woven pick ÷ (1 − s)) − that target folded cost. A quality whose folded cost
// is not known keeps its plain bar (faded) and its reason, never a cost of 0.
function fxRealTgt(date) {
  const {s} = fxFoldIn(date);
  if (!fcSOk(s)) return {why: 'no folding figures this month yet'};
  const R = fxTgtFoldQ(date, date, s), T = R.T;
  if (!T) return {why: 'no folding figures this month yet'};
  const out = R.out.find((o) => o.date === date);
  if (out) return {why: out.why};
  return {T, map: new Map(T.groups.map((g) => [g.key, g]))};
}
// Round A10: each row ÷ its own picks × (1 − its quality's folding %), so a width's mix keeps each quality's own figure
// BM chain BM4: over a period (P: perOf('act')) the same target over its days (fxFqPer), at the period's own folding %; out = the days it has no target for
function fxRealTgtPer(P) {
  const Q = fxFqPer(P.days[0], P.days[P.n - 1], false), T = Q.T && Q.T.T;
  if (!T || !T.tie.length) return {why: 'no target folded cost on any day of the period', out: []};
  return {T, map: new Map(T.groups.map((g) => [g.key, g])), out: Q.T.out, days: new Set(T.tie.map((t) => t.date))};
}
const fxTgtReal = (rows) => { let r = 0, p = 0; for (const x of rows) if (!x.gap && x.real != null && x.picks > 0 && ok(x.s) && x.s < 1) { r += x.real; p += x.picks * (1 - x.s); } return p > 0 ? 100 * r / p : null; };
// Round V2, item 1 (Divyam, 30 Nov 2026): each quality's Looms (the looms that ran it on the day; a loom split across two
// qualities counts in each) and its Realisation per loom (its realisation ₹ ÷ its priced looms; over several days ÷ its priced
// loom-days, "per loom per day"), fcPerLoom. g: the quality as run; g2: the same quality on the mode's footing (Current: g;
// Best or Target: its loom-days re-worked at that effective RPM, fxRefRows), so the figure follows Current / Best / Target
// and Looms stays the looms that ran. A loom not priced (or with no such effective RPM) is left out of the divisor and named.
function fxPerLoomOf(g, g2) {
  const a = fcPerLoom(g.rows), b = !g2 || g2 === g ? a : fcPerLoom(g2.rows);
  return {looms: a.looms, ld: a.ld, multi: a.multi, plooms: b.plooms, pld: b.pld, per: b.per, real: b.real, ref: !!g2 && g2 !== g};
}
const fxLoomsTxt = (pl) => !pl ? '—' : `${pl.looms} loom${pl.looms === 1 ? '' : 's'}${pl.plooms < pl.looms ? ` (${pl.plooms} in the figure; the rest ${pl.ref ? 'not priced or with no effective RPM to re-work them at' : 'not priced'})` : ''}`;
const fxPerLoomName = (pl) => pl && pl.multi ? 'Realisation per loom per day' : 'Realisation per loom';
const fxPerLoomTxt = (pl, sfx) => pl && ok(pl.per) ? `${fxMoney(pl.per)}${sfx || ''} (${fxMoney(pl.real)} ÷ ${pl.pld} ${pl.multi ? 'priced loom-days' : `priced loom${pl.pld === 1 ? '' : 's'}`})` : '— (no loom of it priced. Next: see Coverage on the Realisation tab)';
// Round B3 (Divyam, 27 Nov 2026): a Bars · Pie switch on Realisation per pick by quality, and on Pie one ring of each
// quality's share of the day's realisation ₹ with a Current · Best · Target switch (fcShare). Choices kept with the email (B chain D2).
let FXRQV = 'bars', FXPIEM = 'run', FXPIESEL = null, FXRQM = 'pp';
// Round C2b (audit #19): the bars at Per folded pick (the split bar) or ₹ in the day (profit ₹, so volume counts), with the email
vcOne('w2-act-real-mode', ['pp', 'rs'], (v) => { FXRQM = v; }, true);
vcOne('w2-act-real-view', ['bars', 'pie'], (v) => { FXRQV = v; }, true);   // a choice only (no masters on the device)
vcOne('w2-act-pie-mode', ['run', 'best', 'tg'], (v) => { FXPIEM = v; }, true);
// The pie for the day's priced qualities P (fcGroup by hg|width). Current: each quality's realisation ₹ and its per folded
// pick figures as the bars show them (F.now). Best and Target: every loom-day of the day re-worked at its quality's best or
// target effective RPM × its own run + stop minutes (fxRefRows, the By head group card's Best and Target: realisation and
// B grade scale with the picks, the loom cost held), so the ₹ and the shares move with the picks. Best's per pick figures
// are the re-worked rows' (fcSum); Target's are the table's at-target columns (F.tgt: the realisation per target A-grade
// folded pick, the target folded cost (the diamond) and the profit at target). A quality with no such effective RPM is named, never 0.
function fxRealPie(rows, P, F, one = true) {   // BM4: one = the date chip's day; else the period on the card's bar
  const m = FXPIEM, nm = (g) => `${g.hg} · ${g.width}`, RR = m === 'run' ? null : fxRefRows(rows, m);
  const G2 = RR ? new Map(fcGroup(RR.rows, (r) => r.hg + '|' + r.width).map((g) => [g.key, g])) : null;
  const lds = (g) => new Set(g.rows.filter((r) => !r.gap).map((r) => r.date + '|' + r.loom)).size;
  const items = [], noref = [], part = [];
  for (const g of P) {
    const g2 = G2 ? G2.get(g.key) : g;
    if (!g2 || !(g2.priced > 0)) { noref.push(nm(g)); continue; }
    if (G2 && lds(g2) < lds(g)) part.push(`${nm(g)} (${lds(g) - lds(g2)} of ${lds(g)} loom-days)`);
    const pp = m === 'tg' ? F.tgt(g) : F.now(g2);
    items.push({key: g.key, label: nm(g), real: g2.real, ...pp, pl: fxPerLoomOf(g, g2)});   // Round V2: its looms and realisation per loom, on the mode's footing
  }
  const Sh = fcShare(items), Nm = {run: 'Current', best: 'Best', tg: 'Target'};
  const seg = el('div', {class: 'seg', role: 'group', 'aria-label': 'Pie at'}, ['run', 'best', 'tg'].map((v) => el('button', {type: 'button', 'aria-pressed': m === v ? 'true' : 'false', text: Nm[v],
    onclick: (ev) => { FXPIEM = v; lsSet('w2-act-pie-mode', v); redrawCard(ev.currentTarget); }})));   // K chain R2: the Pie's mode and slice picks redraw its card alone
  const pick = (k) => { FXPIESEL = FXPIESEL === k ? null : k; redrawCard(ring && ring.isConnected ? ring : seg); };
  // Round C1 (audit #2): each quality's colour is its slot by the month's realisation (fcPieSlots), the same in every mode and
  // on every day of the month: slots 1–6 the chart palette, 7–12 the same colours hatched, past 12 cross-hatched
  const A0 = fxAll(), mo = D.latest.slice(0, 7);   // both widths, so a quality's colour holds when the width row changes too
  const SL = fcPieSlots(A0 ? fcGroup(A0.rows.filter((r) => r.date.slice(0, 7) === mo), (r) => r.hg + '|' + r.width).map((g) => ({key: g.key, real: g.priced > 0 ? g.real : null})) : []);
  const col = (i, s) => s.others ? {color: 'var(--muted-2)'} : (() => { const k = SL.has(s.key) ? SL.get(s.key) : SL.size + i; return {color: CC[k % CC.length], hatch: Math.min(2, Math.floor(k / CC.length))}; })();
  const sel = Sh.slices.find((s) => s.key === FXPIESEL);
  const pv = (v) => ok(v) ? `${fxPaise(v)} paise` : '—', sg = (v) => ok(v) ? `${v >= 0 ? '+' : '−'}${fxPaise(Math.abs(v))} paise` : '—';
  const bn = fxBName() ? ` · ${fxBName()}` : '', fcL = `${m === 'tg' ? 'Target folded cost' : 'Folded cost per pick'}${bn}`, wd = one ? 'the day' : 'the period', ifm = m === 'run' ? wd : `if every loom ran at ${Nm[m].toLowerCase()}`;
  const pct = (v) => ok(v) ? `${(v * 100).toFixed(1)}%` : '—';
  const oneQ = (x) => el('dl', {}, el('dt', {text: 'Realisation per pick'}), el('dd', {text: `${pv(x.rp)} per ${m === 'tg' ? 'target A-grade' : ''} folded pick${ok(x.rp) ? '' : x.rwhy ? ` (${x.rwhy})` : ''}`.replace('per  folded', 'per folded')}),
    el('dt', {text: fcL}), el('dd', {text: ok(x.fc) ? pv(x.fc) : `— (${x.fwhy || 'not known'})`}),
    el('dt', {text: `Profit per folded pick${bn}`}), el('dd', {text: sg(x.pf)}),
    el('dt', {text: 'Realisation'}), el('dd', {text: `${fxMoney(x.real)}, ${ifm}`}),
    el('dt', {text: 'Share of realisation'}), el('dd', {text: `${pct(x.pct)} of the pie's ${fxMoney(Sh.total)}`}),
    el('dt', {text: 'Looms'}), el('dd', {text: fxLoomsTxt(x.pl)}),
    el('dt', {text: fxPerLoomName(x.pl)}), el('dd', {text: fxPerLoomTxt(x.pl, m === 'run' ? '' : `, ${ifm}`)}));
  const brief = (x) => el('div', {class: 'pieo'}, el('b', {text: x.label}), ` ${pct(x.pct)} · ${fxMoney(x.real)} · ${pv(x.rp)} per folded pick · folded cost ${ok(x.fc) ? pv(x.fc) : '—'} · profit ${sg(x.pf)} · ${fxLoomsTxt(x.pl)} · ${ok(x.pl && x.pl.per) ? fxMoney(x.pl.per) : '—'} ${x.pl && x.pl.multi ? 'per loom per day' : 'per loom'}`);
  const det = !Sh.slices.length ? null : !sel ? el('p', {class: 'note', text: 'Tap a name in the list (or a slice) for its figures.'})
    : el('div', {class: 'piedet', 'aria-live': 'polite'}, el('b', {text: sel.others ? `Others (${sel.items.length} qualities, the smaller shares)` : sel.label}),
      sel.others ? el('div', {}, sel.items.map(brief)) : oneQ(sel));
  const ring = Sh.slices.length ? pieChart(Sh.slices.map((s, i) => ({key: s.key, label: s.others ? `Others (${s.items.length})` : s.label, pct: s.pct, ...col(i, s), sel: s.key === FXPIESEL})),
    {aria: `Share of ${wd}'s realisation by quality, ${Nm[m]}`, onPick: pick, mid: [fxMoney(Sh.total), m === 'run' ? `realisation, ${wd}` : `at ${Nm[m].toLowerCase()} RPM`]})
    : el('p', {class: 'empty', text: m === 'run' ? `No quality has a realisation above ₹0 ${one ? 'on this day. Next: pick another day with the date chip' : 'in this period. Next: pick another period above'}, or see Coverage on the Realisation tab.` : `No quality has a ${Nm[m].toLowerCase()} effective RPM with a realisation above ₹0 ${one ? 'on this day' : 'in this period'}. Next: ${m === 'tg' ? 'set target RPMs on Targets' : 'see the quality on Benchmarks'}, or pick Current.`});
  // the detail sits above the list, so a tap shows it at once on a phone
  return [el('div', {class: 'toolbar'}, seg), det, ring,
    Sh.gap.length ? el('p', {class: 'note', text: `No realisation figure (left out of the pie, never 0): ${Sh.gap.map((x) => x.label).join('; ')}. Next: see Coverage on the Realisation tab.`}) : null,
    Sh.neg.length ? el('p', {class: 'note', text: `Realisation at or below ₹0 (not a slice): ${Sh.neg.map((x) => `${x.label} ${fxMoney(x.real)}`).join('; ')}.`}) : null,
    noref.length ? el('p', {class: 'note', text: `No ${Nm[m].toLowerCase()} effective RPM (left out of the pie, never 0): ${noref.join('; ')}. Next: ${m === 'tg' ? 'set its target RPM on Targets' : 'see the quality on Benchmarks'}.`}) : null,
    part.length ? el('p', {class: 'note', text: `Loom-days with no ${Nm[m].toLowerCase()} effective RPM or no run minutes, left out: ${part.join('; ')}. Next: open the quality (its name in the table) for its looms.`}) : null,
    ...notePh(`Each slice is the quality's realisation ₹ ÷ the pie's total (the qualities with a realisation above ₹0), so the slices add to 100%; qualities under 3% share one Others slice. ${m === 'run' ? `Current: ${wd} as the looms ran.` : `${Nm[m]}: every loom-day at its quality's ${Nm[m].toLowerCase()} effective RPM × its own run + stop minutes, at its own realisation per woven pick, so the shares move towards the qualities with the most room to speed up (the loom cost held at ${one ? 'the day' : 'each day'}'s, B grade scaled with the picks; a loom already above it is worked at it, so slower).`}${m === 'tg' ? ' The per pick figures at Target are the table\'s: realisation per target A-grade folded pick, the target folded cost (the diamond) and the profit at target.' : ''} Realisation does not move with the Plant file · Actual switch; the folded cost and profit do.`,
      `Slice = the quality's realisation ₹ ÷ the pie's total; under 3% go into Others. ${m === 'run' ? 'Current: as the looms ran.' : `${Nm[m]}: each loom-day at its quality's ${Nm[m].toLowerCase()} effective RPM, so shares shift to the qualities with the most room to speed up.`} More in the Guide, under Actions.`)];
}
function fxRealQCard() {
  if (!fxOn()) return null;
  // BM chain BM4 (plan section 6): the card follows the quality views' shared period (perOf('act')). Last day = as before, word for word; a period adds the
  // days' rupees and folded picks (Σ ÷ Σ) at its own folding % (fxPerRows), a day with no costing, loom data, folding figure or price left out whole
  const PP = perOf('act'), one = PP.one, wd = one ? 'the day' : 'the period', onD = one ? `on ${dfmt(D.latest)}` : 'in the period', bar = actPerBar(PP);
  const title = ACTV.real[0], A = fxAll(), sub = one ? `${dfmt(D.latest)} · ${wLabel()} · As sold` : `${PP.span} · ${PP.n} day${PP.n === 1 ? '' : 's'} · ${wLabel()} · As sold`;
  if (!PP.n) return card(title, sub, bar, perEmpty(PP));
  if (!A) return card(title, sub, bar, el('p', {class: 'note', text: 'Loading the fabric masters… If this stays, press Refresh (the round arrow).'}));
  const PR = one ? A.rows : fxPerRows({from: PP.days[0], to: PP.days[PP.n - 1]});
  const DU = one ? null : fcPerDays([...PP.days, ...Object.keys(A.rows.lday || {}).filter((d) => d >= PP.days[0] && d <= PP.days[PP.n - 1])], PR.filter((r) => inW(r.width)), A.rows.lday, fxFoldBase().fold), uD = one ? new Set([D.latest]) : new Set(DU.days);
  const outN = DU && DU.out.length ? el('p', {class: 'note', text: `Left out of every figure here, never counted as 0: ${DU.out.map((o) => `${dfmt(o.date)} (${o.why})`).join(', ')}. Next: ${DU.out.every((o) => o.why === 'nothing priced') ? 'see Coverage on the Realisation tab' : tcNext()}.`}) : null;
  const rows = PR.filter((r) => uD.has(r.date) && inW(r.width)), T = fcSum(rows);
  const G = fcGroup(rows, (r) => r.hg + '|' + r.width).map((g) => { const [hg, width] = g.key.split('|'); return {...g, hg, width}; });
  const P = G.filter((g) => g.priced > 0).sort((a, b) => b.priced - a.priced), gaps = G.filter((g) => !(g.priced > 0));
  const cov = el('button', {class: 'link', type: 'button', text: 'Coverage on the Realisation tab ›', onclick: fxToCov});
  if (!P.length) return card(title, sub, bar, el('p', {class: 'empty', text: one ? `Nothing priced on this day.${cMon() ? ` Next: pick another period above, or see ${fxCovAt()}.` : ''}` : `No day picked (${PP.span}) has a price and its costing. Next: pick another period above, or see Coverage on the Realisation tab.`}), outN, cov);
  const why = (g) => { const r = g.rows.find((x) => x.gap); return r ? r.gap : 'not priced'; };
  const rv = (g) => ok(g.real_fp_lc) ? g.real_fp_lc : g.real_fp;   // the bar: realisation per folded pick of the loom-days with a loom cost profit (else of every priced one)
  const fpp = (g) => ok(g.cost_fp) ? g.cost_fp : null;
  const noair = (g) => new Set(g.rows.filter((r) => r.lc_gap === 'no CFM reading for the loom').map((r) => r.date + '|' + r.loom)).size;
  const fwhy = (g) => !ok(g.real_fp) && g.nofold_ld ? (one ? `costing for ${dfmt(D.latest)} not in yet (no A-grade folded picks)` : 'no A-grade folded picks') : noair(g) && !g.fl_ld ? 'no CFM reading' : Object.keys(g.lc_gaps)[0] || (one ? 'no loom cost for it that day' : 'no loom cost for it');
  const fnote = (g) => { const n = noair(g); return n ? ` (${n} loom-day${n === 1 ? '' : 's'} with no CFM reading left out of its realisation and folded cost)` : ''; };
  const sp = (g) => { const c = fpp(g), d = fcRealLessFold(rv(g), c); return d ? {cost: c, ...d} : {cost: null}; };
  const sg = (v) => ok(v) ? `${v >= 0 ? '+' : '−'}${fxPaise(Math.abs(v))}` : '—';
  const lf = (g) => ok(fpp(g)) && ok(g.real_fp_lc) ? g.profit_fp : null;
  const Q = one ? fxRealTgt(D.latest) : fxRealTgtPer(PP), tR = (L) => Q.days ? L.filter((r) => Q.days.has(r.date)) : L;   // BM4: the realisation at target over the days that have a target
  const tg = (g) => Q.map ? Q.map.get(g.hg + '|' + g.width) : null, tpp = (g) => { const t = tg(g); return t && ok(t.pp) ? t.pp : null; };
  const tprof = (g) => { const r = fxTgtReal(tR(g.rows)), c = tpp(g); return ok(r) && ok(c) ? r - c : null; };
  const twhy = (g) => Q.why || (!tg(g) ? `no target folded cost for it ${one ? 'that day' : 'in the period'}` : fxTwhy(tg(g)) || 'no target left after the loom-days left out');
  const bars = P.filter((g) => ok(rv(g))), nofp = P.filter((g) => !ok(rv(g))), unk = bars.filter((g) => !ok(lf(g))), notg = bars.filter((g) => !ok(tpp(g)));
  // the Total row: the width's (or the floor's) realisation per folded pick against its cost per folded pick incl. the loom cost not recovered
  const tlf = ok(T.cost_fp_u) && ok(T.real_fp_lc) ? T.profit_fp : null;
  const TT = Q.T ? (W === 'all' ? Q.T.all : Q.T.widths.find((x) => x.width === W)) : null, ttp = TT && ok(TT.pp) ? TT.pp : null, ttr = fxTgtReal(tR(rows)), ttprof = ok(ttr) && ok(ttp) ? ttr - ttp : null;
  const top = bars.find((g) => ok(lf(g)));
  if (one && typeof wkPut === 'function') wkPut('B2:rlf', top ? {hg: `${top.hg} · ${top.width}`, real: top.real_fp_lc, fold: fpp(top), A: top.afold_lc, tgt: tpp(top), treal: fxTgtReal(top.rows)} : null);
  const vb = (v, t) => el('button', {type: 'button', 'aria-pressed': FXRQV === v ? 'true' : 'false', text: t, onclick: () => { FXRQV = v; lsSet('w2-act-real-view', v); render(); }});
  const mb = (v, t) => el('button', {type: 'button', 'aria-pressed': FXRQM === v ? 'true' : 'false', text: t, onclick: () => { FXRQM = v; lsSet('w2-act-real-mode', v); render(); }});
  const vseg = el('div', {class: 'toolbar'}, el('div', {class: 'seg', role: 'group', 'aria-label': 'Show as'}, vb('bars', 'Bars'), vb('pie', 'Pie')),
    FXRQV === 'bars' ? el('div', {class: 'seg', role: 'group', 'aria-label': 'Bars of'}, mb('pp', 'Per folded pick'), mb('rs', `₹ in ${wd}`)) : null);
  // Round C2b (audit #19): each quality's profit (loom cost) in rupees for the day = its profit per folded pick × its A-grade
  // folded picks (fcProfitRs); the Total row's includes the loom cost not recovered, as its profit per folded pick does
  const prs = (g) => ok(lf(g)) ? fcProfitRs(g) : null, tprs = ok(tlf) ? fcProfitRs(T) : null;
  // Round C2b (audit #28): the Realisation per pick tile's note in full, at the top of the view it opens
  const RW = one && ok(T.real_fp) ? fxRealWords(A, T, fcQualityMix(rows)) : null;
  const tfull = RW ? el('p', {class: 'note rtfull', text: `The Realisation per pick tile in full: ${fxPaise(T.real_fp)} paise ${RW.full}.`}) : null;
  const rsRows = bars.filter((g) => ok(prs(g))), rsOut = P.filter((g) => !ok(prs(g)));
  // Round V2, item 1: Looms and Realisation per loom follow Current / Best / Target (the Pie's switch; the Bars are Current)
  const plm = FXRQV === 'pie' ? FXPIEM : 'run', PLR = plm === 'run' ? null : new Map(fcGroup(fxRefRows(rows, plm).rows, (r) => r.hg + '|' + r.width).map((x) => [x.key, x]));
  const pl = (g) => fxPerLoomOf(g, PLR ? PLR.get(g.key) || {rows: []} : g), plT = fxPerLoomOf({rows}, PLR ? {rows: [...PLR.values()].flatMap((x) => x.rows)} : null);
  const plAt = plm === 'run' ? (one ? 'the day' : 'as the looms ran') : `at ${FX_REF[plm].toLowerCase()} RPM`;
  const plTip = (g) => { const x = pl(g); return `; ${fxLoomsTxt(x)} ran it, ${fxPerLoomName(x).toLowerCase()} ${fxPerLoomTxt(x)}`; };
  if (one && typeof wkPut === 'function') { const g = P.find((x) => ok(pl(x).per)), x = g ? pl(g) : null; wkPut('B2:rpl', x ? {hg: `${g.hg} · ${g.width}`, real: x.real, n: x.pld, looms: x.looms, multi: x.multi} : null); }
  const rsBars = () => [rsRows.length ? signedBars(rsRows.map((g) => { const v = prs(g);
      return {label: `${g.hg} · ${g.width}`, v, color: v < 0 ? 'var(--bad)' : 'var(--good)', text: fwR(v), lf: lf(g), real: g.real, A: g.afold_lc, onClick: () => openHg(g.hg, g.width, D.latest),
        title: `${g.hg}, ${g.width} cm: profit (loom cost) ${fwR(v)} in ${wd} = ${sg(lf(g))} paise per folded pick × ${fxLakh(g.afold_lc)} lakh A-grade folded picks${fxBOn()}; realisation ${fxMoney(g.real)}${plTip(g)}`}; }),
      {aria: `Profit (loom cost) in rupees for ${wd} by quality${fxBTxt()}`, fmt: fwR, axis: `Profit (loom cost), ₹ in ${wd}${fxBTxt()}`, labelW: 150, limit: 15, more: 'qualities', nameLabel: 'Head group', sortLabel: `Profit ₹ in ${wd}`, sortId: 'act-real-rs',
        sortBases: [{v: 'lf', label: 'Profit per folded pick', get: (r) => ok(r.lf) ? r.lf : null}, {v: 'real', label: `Realisation ₹ in ${wd}`, get: (r) => ok(r.real) ? r.real : null}, {v: 'A', label: 'A-grade folded picks', get: (r) => ok(r.A) ? r.A : null}]})
      : el('p', {class: 'empty', text: `No quality has a profit per folded pick ${onD}. Next: ${tcNext()}.`}),
    el('div', {class: 'legend'}, el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--good)'}), `profit in ${wd}`), el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--bad)'}), `loss in ${wd}`)),
    el('p', {class: 'note', text: `Each bar: the quality's profit (loom cost) per folded pick × its A-grade folded picks, in rupees for ${wd}${fxBOn()}, so a big quality with a thin margin can outweigh a small one with a wide margin.${ok(tprs) ? ` The floor's (the Total row): ${fwR(tprs)}, the loom cost not recovered included.` : ''}${rsOut.length ? ` No profit figure (left out, never ₹0): ${rsOut.map((g) => `${g.hg} · ${g.width}`).join('; ')}; the notes under the table say why. Next: ${tcNext()}.` : ''}`})];
  const pie = FXRQV === 'pie' ? fxRealPie(rows, P, {
    now: (g) => ({rp: rv(g), fc: fpp(g), pf: lf(g), rwhy: ok(rv(g)) ? null : fwhy(g), fwhy: ok(fpp(g)) ? null : fwhy(g)}),
    tgt: (g) => { const r = fxTgtReal(tR(g.rows)); return {rp: r, fc: tpp(g), pf: tprof(g), rwhy: ok(r) ? null : 'no folding figure for it', fwhy: ok(tpp(g)) ? null : twhy(g)}; }}, one) : null;
  return card(title, `${sub} · each quality's realisation per A-grade folded pick against the folded cost per pick of the same loom-days · ${fxSTxt(one ? A.S : PR.S, true)}${fxBTxt()}`,
    bar, tfull, outN, vseg, ...(pie || (FXRQM === 'rs' ? rsBars() : null) || [
    bars.length ? signedBars(bars.map((g) => { const s = sp(g), c = s.cost, d = lf(g), t = tpp(g);
      return {label: `${g.hg} · ${g.width}`, v: rv(g), split: s, lf: d, fc: c, dia: t, tp: tprof(g), prs: prs(g),
        text: ok(d) ? `${fxPaise(rv(g))} · ${sg(d)}` : `${fxPaise(rv(g))} · cost —`, onClick: () => openHg(g.hg, g.width, D.latest),
        title: `${g.hg}, ${g.width} cm: realisation ${fxPaise(rv(g))} paise per folded pick (${fxMoney(g.real)} over ${fxLakh(g.priced)} lakh priced picks, ${fxPct(T.priced ? g.priced / T.priced : null)} of ${wd}'s priced picks); folded cost ${ok(c) ? `${fxPaise(c)} paise a pick${fnote(g)}; profit ${sg(d)} paise per folded pick` : `not known (${fwhy(g)})`}; target folded cost ${ok(t) ? `${fxPaise(t)} paise (the diamond); profit at target ${sg(tprof(g))} paise per folded pick` : `none (${twhy(g)})`}${plTip(g)}`}; }),
      {aria: 'Realisation per folded pick by quality, against its folded cost per pick and its target folded cost', fmt: fxPaise, wideText: true, axis: 'Paise per A-grade folded pick', labelW: 150, limit: 15, more: 'qualities', nameLabel: 'Head group', sortLabel: 'Realisation per folded pick',
        sortBases: [{v: 'lf', label: 'Profit per folded pick', get: (r) => ok(r.lf) ? r.lf : null}, {v: 'fc', label: 'Folded cost per pick', get: (r) => ok(r.fc) ? r.fc : null}, {v: 'tp', label: 'Profit per folded pick at target', get: (r) => ok(r.tp) ? r.tp : null}, {v: 'rs', label: `Profit ₹ in ${wd}`, get: (r) => ok(r.prs) ? r.prs : null}],
        ref: ok(T.real_fp_lc) ? {v: T.real_fp_lc, label: `Floor ${fxPaise(T.real_fp_lc)}`} : null}) : el('p', {class: 'empty', text: one ? `No priced quality has A-grade folded picks on ${dfmt(D.latest)} yet: the day's costing is not in. Next: ${tcNext()}.` : `No priced quality has A-grade folded picks in the period. Next: ${tcNext()}.`}),
    el('div', {class: 'legend'}, el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--muted-2);opacity:.55'}), 'folded cost the realisation covers'),
      el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--good)'}), 'profit: realisation left after the folded cost'), el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--bad)'}), 'loss: folded cost the realisation does not cover'),
      el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--bar);opacity:.45'}), 'folded cost not known'), el('span', {class: 'lg'}, legendShape('diamond'), 'target folded cost'), el('span', {class: 'lg'}, legendShape('dash'), 'the floor\'s realisation'))]),
    // Round C2b (audit #27): the name and its ↗ stay on one line (.hgnw), so a row is one line tall; (#19) Profit, ₹ the day
    actTable('real', ['Head group', ['Priced picks', 'lakh'], ['Share', 'of priced picks'], ['Realisation per pick', 'paise per folded pick'], ['Realisation', `₹, ${wd}`], ['Looms', 'that ran it'], [fxPerLoomName(plT), `₹, ${plAt}`], ['Folded cost per pick', 'paise'], ['Profit per folded pick', 'paise'], ['Profit (loom cost)', `₹, ${wd}`], ['Target folded cost', 'paise'], ['Profit per folded pick at target', 'paise']],
      P.map((g) => { const x = pl(g); return [[el('span', {class: 'hgnw'}, actHgCell(g)), fxLakh(g.priced), fxPct(T.priced ? g.priced / T.priced : null), ok(rv(g)) ? fxPaise(rv(g)) : '—', fxMoney(g.real), el('span', {title: fxLoomsTxt(x), 'data-sort': String(x.looms), text: x.plooms < x.looms ? `${x.looms} (${x.plooms} in)` : String(x.looms)}), el('span', {title: fxPerLoomTxt(x), 'data-sort': ok(x.per) ? String(x.per) : null, text: ok(x.per) ? fxMoney(x.per) : '—'}), ok(fpp(g)) ? fxPaise(fpp(g)) : '—', sg(lf(g)), ok(prs(g)) ? fwR(prs(g)) : '—', ok(tpp(g)) ? fxPaise(tpp(g)) : '—', sg(tprof(g))],
        [g.hg, g.priced, g.priced, rv(g), g.real, x.looms, x.per, fpp(g), lf(g), prs(g), tpp(g), tprof(g)]]; }), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      [el('b', {text: 'Total'}), fxLakh(T.priced), '100%', el('b', {text: ok(T.real_fp_lc) ? fxPaise(T.real_fp_lc) : '—'}), fxMoney(T.real), plT.plooms < plT.looms ? `${plT.looms} (${plT.plooms} in)` : String(plT.looms), ok(plT.per) ? fxMoney(plT.per) : '—', ok(T.cost_fp_u) ? fxPaise(T.cost_fp_u) : '—', sg(tlf), ok(tprs) ? fwR(tprs) : '—', ok(ttp) ? fxPaise(ttp) : '—', sg(ttprof)]),
    el('p', {class: 'note', text: `Looms: the looms that ran the quality ${onD} (a loom split across two qualities counts in each; the Total counts each loom once). ${fxPerLoomName(plT)}: its realisation ${plm === 'run' ? '' : `at ${FX_REF[plm].toLowerCase()} effective RPM (the Pie's switch) `}÷ its priced ${one ? 'looms' : 'loom-days, so ₹ a loom a day'}; "(n in)": only n of them are priced${plm === 'run' ? '' : ' or have that effective RPM'}, so the rest are left out, never counted as ₹0. Next: for a loom not priced, see Coverage on the Realisation tab.`}),
    gaps.length ? el('p', {class: 'note', text: `Not priced (left out, never 0): ${gaps.map((g) => `${g.hg} · ${g.width} (${why(g)})`).join('; ')}.`}) : null,
    nofp.length ? el('p', {class: 'note', text: `No realisation per folded pick yet (left out of the bars; their rupees count in the table): ${nofp.map((g) => `${g.hg} · ${g.width} (${fwhy(g)})`).join('; ')}. Next: ${tcNext()}.`}) : null,
    one ? null : el('p', {class: 'note', text: `Over the ${DU.days.length} day${DU.days.length === 1 ? '' : 's'} counted: rupees added ÷ folded picks added, never an average of daily figures; realisation ${fxMoney(T.real / DU.days.length)} a day on average. The tiles above stay on ${dfmt(D.latest)}.${Q.out && Q.out.length ? ` No target on ${Q.out.map((o) => `${dfmt(o.date)} (${o.why})`).join(', ')}: those days are out of the target columns.` : ''}`}),
    unk.length ? el('p', {class: 'note', text: `Folded cost not known (its bar is faded, never a cost of 0): ${unk.map((g) => `${g.hg} · ${g.width} (${fwhy(g)})`).join('; ')}. Next: ${tcNext()}.`}) : null,
    notg.length ? el('p', {class: 'note', text: `No target folded cost (no diamond): ${Q.why ? `${Q.why} (every quality)` : notg.map((g) => `${g.hg} · ${g.width} (${twhy(g)})`).join('; ')}. Next: ${Q.why ? tcNext() : notg.map(tg).filter(Boolean).length ? fxTnext(notg.map(tg).find(Boolean)) : tcNext()}.`}) : null,
    ...notePh(`Realisation = sale value at the prevailing rate less the standard yarn cost, on folded metres (woven metres × (1 − its quality's own folding %); As sold: each head group on its default record, greige where linked, else RFD), ÷ A-grade folded picks (picks × (1 − that figure) − B grade picks − cut piece picks). The Total row: the ${W === 'all' ? 'floor\'s' : 'width\'s'} realisation per folded pick against its cost per folded pick including the loom cost not recovered (the loom cost of looms that ran but are not priced), so its profit is the Realisation tab's profit per folded pick.`,
      `Realisation per A-grade folded pick, each quality at its own folding % (see By quality under Folding shortage). The Total row sets the ${W === 'all' ? 'floor\'s' : 'width\'s'} realisation against its cost including the loom cost not recovered. More in the Guide, under Actions.`),
    ...notePh('Folded cost per pick here is the loom cost of the same priced loom-days ÷ their A-grade folded picks, so realisation − folded cost = profit per folded pick. Folded cost per pick by quality (the Folded cost per pick tile) covers every loom-day of the quality, priced or not, so the two can differ when a quality has loom-days not priced. The diamond is that view\'s Target folded cost for ' + wd + ', which also covers every loom-day of the quality. Profit per folded pick at target = its realisation per target A-grade folded pick (every target pick A grade) − the target folded cost. A bar ends at the higher of realisation and folded cost.',
      'Folded cost here = the loom cost of the same priced loom-days ÷ their A-grade folded picks, so realisation − folded cost = profit per folded pick. The diamond is the target folded cost. More in the Guide, under Actions.'), cov);
}
// Round A3, item 8 (Divyam, 24 Nov 2026): Folded cost per pick by quality, opened from the Folded cost per pick tile (owner).
// Each quality (head group × width, both widths: the cost is the whole plant's) on the loom cost method (fcFoldByQuality):
// its loom cost (Round E2: no own B grade) ÷ its A-grade folded picks (its picks × (1 − its quality's own folding % (Round A10; was one figure, the same for
// every quality) − its B grade picks − its share of the cut piece picks), for the day on the date chip and month to date;
// 190 cm, 280 cm and both widths together (Σ cost ÷ Σ A-grade folded picks). No line against the floor's tile (Divyam).
// The inputs of fcFoldByQuality for the day on the date chip (Round A3; shared with the Quality grid, Round A4): the B grade
// register, each quality's own folding % (Round A10), each day's cut piece picks and floor PICK, and the analysis rows from a date.
function fxFoldIn(date) {
  const A = fxAll(), bq = COST.bq || {}, reg = bq.reg || [], regDays = (bq.days || []).filter((d) => d.reg).map((d) => d.date), days = foldSrc();
  // Round A10: each quality's own folding % as at the day (fxSQDay), while the month has a figure of its own (foldShort). MB3 holds the %, but with no costing day of the month whole there is no cut piece figure to take off either, so no A-grade folded picks: the cards say "no folding figures" (MB4)
  const fs = foldShort(days, reg, regDays, date), q = fs && ok(fs.s) ? fxSQDay(date) : null, s = q && fcSOk(q) ? q : null, fold = {};
  for (const x of foldDays(days, reg, regDays, date)) { const cd = days.find((d) => d.date === x.date); if (!x.why && cd && cd.metres > 0) fold[x.date] = {C: x.C, w: cd.picks * 1e5 / cd.metres}; }
  const pick = (from) => { const R = A.rows.filter((r) => r.date >= from && r.date <= date); R.lday = A.rows.lday; return R; };
  return {reg, fs, s, q, fold, pick};
}
// Round A4 (Divyam, 24 Nov 2026): the Quality grid's Folded cost per pick cell. The head group's folded cost per pick on the
// day (fcFoldByQuality, the loom cost method) against the same loom-days at its reference effective RPM: each loom-day's
// picks × (reference effective RPM × its run + stop minutes × panna ÷ 39.37 ÷ its picks), the loom cost held, B grade and
// cut piece picks scaled. The cell is the % gap (lower is better); pointing shows both figures. mode 'bm' | 'best' | 'tg'.
let FXFQ = null;
// One day of the grid's Folded cost column (cached per fxAll): fcFoldByQuality now and at the reference, at the day's own
// quality figures (Round A10; Round A8 answer 3 b: over a period each day keeps its own). → {s, now, ref} or {s: null}.
function fxFqDay(date, mode) {
  const A = fxAll(), key = date + '|' + mode;
  if (!FXFQ || FXFQ.A !== A) FXFQ = {A, m: new Map()};
  if (!FXFQ.m.has(key)) {
    const {reg, s, fold, pick} = fxFoldIn(date), M = fxMinutes(), P = (r) => r.synth ? (r.lpicks || 0) : (r.picks || 0);
    const lp = new Map();   // the loom-day's picks for its head group (a changeover loom-day scales each head group on its own minutes)
    for (const r of pick(date)) { if (r.plant) continue; const k = r.date + '|' + r.loom + '|' + r.hg; lp.set(k, (lp.get(k) || 0) + P(r)); }
    const scale = (r) => { if (r.plant) return 1; const k = r.date + '|' + r.loom + '|' + r.hg, e = fxRefErpm(r.width, r.hg, mode), min = M.get(k), p = lp.get(k);
      return !ok(e) ? null : min > 0 && p > 0 ? e * min * pf(r.width, r.hg) / FC_PICKS_PER_INCH / p : 1; };   // no picks or no minutes: nothing to re-work, it stays as it is
    FXFQ.m.set(key, fcSOk(s) ? {s, now: fcFoldByQuality(pick(date), reg, fold, s, date, date), ref: fcFoldByQuality(pick(date), reg, fold, s, date, date, scale)} : {s: null});
  }
  return FXFQ.m.get(key);
}
// CQ4 (plan section 5): Profit (loom cost), ₹ a loom a day: the head group's own, with the same loom-days at the reference effective RPM under it (the loom cost
// held). It is the figure of Current vs reference, not a gap: red below 0
function fxHgRef(h, mode) { const RR = h && h.profit_ld != null ? fxRefRows(h.R, mode === 'tgt' ? 'tg' : mode || 'bm') : null; return RR ? {miss: RR.miss, ref: fcSum(RR.rows, false)} : null; }
function fxHeatProfit(P0, w, hg, mode) {
  if (!fxOn()) return null;
  const P = fxP(P0), head = `${hg}, ${w} cm · Profit (loom cost), a loom a day`; if (!fxAll()) return {none: '…', tip: 'Loading the realisation analysis'};
  const h = hg === 'Unassigned' ? null : fxHgPer(P, w, hg), nm = {bm: 'benchmark', best: 'best', tg: 'target'}[mode];
  if (!h) return {none: 'not priced', tip: `${head}\nCurrent: not priced (no priced loom-day for this head group ${fxOne(P) ? 'on this day' : 'in this period'})\nNext: see Coverage on the Realisation tab`};
  if (h.profit_ld == null) { const why = Object.keys(h.lc_gaps || {})[0] || 'no costing day'; return {none: 'no figure', tip: `${head}\nNo figure: ${why}.\nNext: ${fxLcNext(why)}`}; }
  const r = fxHgRef(h, mode), v = r && r.ref && r.ref.lc_ld ? r.ref.profit_lc_ld : null, gt = fcGuessTip(h.T, fxGuessNext()), z = Math.abs(h.profit_ld) < 0.5;
  if (typeof wkPut === 'function' && !WKD.C9 && v != null) wkPut('C9', {hg: `${hg}, ${w} cm`, name: nm, now: h.profit_ld, ref: v, ld: h.lc_ld, tot: h.profit});
  return {text: fxMoney(h.profit_ld), sub: v == null ? `no ${nm}` : `${fxMoney(v)} at ${nm}`, v: h.profit_ld, level: heatLevel(h.margin == null ? 0 : h.margin * 100), tone: z ? 'none' : h.profit_ld < 0 ? 'bad' : 'good', tag: gt ? fxGuessTag(h.T) : null,
    tip: `${head}\nCurrent: ${fxMoney(h.profit_ld)} (${fxPaise(h.profit_pp)} paise per folded pick)\n${nm.charAt(0).toUpperCase() + nm.slice(1)}: ${v == null ? `none (no ${nm} effective RPM to compare with)` : `${fxMoney(v)}, each loom at its ${nm} effective RPM, the loom cost held${r.miss ? ` · ${r.miss} loom-day${r.miss === 1 ? '' : 's'} left out` : ''}`}${gt ? `\nGuessed: ${gt}` : ''}\nClick to open the head group.`,
    onClick: () => openHg(hg, w, P.to)};
}
// CQ4 (plan section 2): the head group's realisation gap to the reference (₹ total, as the grid) split into its running, its beam stops and its changeover shifts;
// the three add to the gap. null with no reference or nothing priced; told false with no shift rows (nothing can be split)
function fxGapSplit(P0, w, hg, mode) {
  if (!fxOn() || !fxAll() || hg === 'Unassigned') return null;
  const P = fxP(P0), h = fxHgPer(P, w, hg), E = fxRefErpm(w, hg, mode === 'tgt' ? 'tg' : mode), R = h ? fxRefLd(fxPerRows(P), w, hg, E) : null, G = h && R ? fcRealGap(h.real_ld, R.ld, h.T.priced_ld) : null; if (!G || G.tot == null) return null;
  const real = new Map(); for (const r of h.R) if (!r.gap && !r.plant && r.picks > 0) { const k = r.date + '|' + r.loom; real.set(k, (real.get(k) || 0) + r.real); }
  let beam = 0, chg = 0, told = 0, of = 0;
  for (const x of D.loomdays || []) { if (x.hg !== hg || String(x.width) !== String(w)) continue; const v = real.get(x.date + '|' + x.loom); if (v == null) continue;
    of++; const g = gapParts(D, x, E); if (!g || g.chg == null) continue; told++; beam += v * g.beam; chg += v * g.chg; }
  return {tot: G.tot, beam, chg, run: G.tot - beam - chg, told, of, mode, ok: told > 0};
}
const fxSplitTxt = (S) => !S || !S.ok ? '' : `running ${fxGapRs(S.run)}, beam stops ${fxGapRs(S.beam)}, changeover shifts ${fxGapRs(S.chg)}${S.told < S.of ? ` (${S.of - S.told} loom-day${S.of - S.told === 1 ? '' : 's'} not split: no shift rows, counted as running)` : ''}`;
const fxGapRs = (v) => Math.abs(v) < 0.5 ? '₹0' : (v > 0 ? '+' : '') + fxMoney(v);
function fxHeatFold(P0, w, hg, mode) {
  if (!fxOn()) return null;
  const A = fxAll(), head = `${hg}, ${w} cm · Folded cost per pick (loom cost method)`, P = fxP(P0), date = P.to;
  if (!A) return {none: '…', tip: 'Loading the realisation analysis'};
  if (hg === 'Unassigned') return {none: 'no head group', tip: `${head}\nNext: assign a head group (Needs a head group on Actions).`};
  if (!fxOne(P)) return fxHeatFoldPer(P, w, hg, mode, head);
  const F = fxFqDay(date, mode), name = {bm: 'benchmark', best: 'best', tg: 'target'}[mode], Nm = name.charAt(0).toUpperCase() + name.slice(1);
  if (!fcSOk(F.s)) return {none: 'no shortage', tip: `${head}\nNo costing day of this month has all its figures yet, so no A-grade folded picks to divide by.\nNext: ${tcNext()}.`};
  const out = F.now.out.find((o) => o.date === date);
  if (out) return {none: 'no figure', tip: `${head}\n${dfmt(date)} has no figure: ${out.why}.\nNext: ${tcNext()}.`};
  const g = F.now.groups.find((x) => x.hg === hg && x.width === String(w)), r = F.ref.groups.find((x) => x.hg === hg && x.width === String(w));
  if (!g) return {none: 'no loom cost', tip: `${head}\nNo loom of this head group has a loom cost on ${dfmt(date)}.\nNext: see Coverage on the Realisation tab.`};
  const lo = g.noair ? `\n${g.noair} loom-day${g.noair === 1 ? '' : 's'} left out: no CFM reading (its compressor part is not known). Next: ${tcNext()}.` : '';
  if (!ok(g.pp)) return {none: g.noair && !(g.ld > 0) ? 'no CFM reading' : 'no A-grade picks', tip: `${head}\nCurrent: none (${g.noair && !(g.ld > 0) ? 'every loom-day ran with no CFM reading' : 'B grade and cut pieces took more than its folded share'})${lo || `\nNext: check the day's B grade and cut piece figures; ${tcNext()}.`}`};
  const cur = `Current: ${pn(g.pp, 2)} paise`;
  const refNext = mode === 'tg' ? 'Next: set its target RPM on Targets.' : `Next: the ${name} comes with more loom-days of this head group; meanwhile use another reference above the grid.`;
  if (!r || !ok(r.pp) || r.noref) return {none: `no ${name}`, tip: `${head}\n${cur}\n${Nm}: none (no ${name} effective RPM to compare with)\n${refNext}${lo}`};
  const G = gapPct(g.pp, r.pp, false);
  if (!G) return {none: 'no figure', tip: `${head}\n${cur}\n${Nm}: ${pn(r.pp, 2)} paise\nNext: see Coverage on the Realisation tab.${lo}`};
  const txt = `${gapNone(G.p) ? '±' : G.p > 0 ? '+' : '−'}${Math.abs(G.p).toFixed(1)}%`;
  if (typeof wkPut === 'function' && !WKD.C5) wkPut('C5', {hg: `${hg}, ${w} cm`, now: g.pp, ref: r.pp, name, cost: g.cost, A: g.A, rcost: r.cost, rA: r.A});   // Round A4: the first head group with both
  return {text: txt, v: G.p, level: heatLevel(G.p), tone: gapNone(G.p) ? 'none' : G.worse ? 'bad' : 'good',
    tip: `${head}\n${cur}\n${Nm} (each loom at its ${name} effective RPM, the loom cost held): ${pn(r.pp, 2)} paise (${txt})${lo}\nClick to open the head group.`,
    onClick: () => openHg(hg, w, date)};
}
// Round A8 (Divyam, 25 Nov 2026, answers 2 a and 3 b): the grid's Folded cost cell over a period: Σ the days' cost ÷ Σ their
// A-grade folded picks, each day at that day's own quality figures (Round A10), against the same loom-days re-worked at the
// reference effective RPM day by day (fcFoldPool). A day with no figure is left out and named; the rest stands.
function fxHeatFoldPer(P, w, hg, mode, head) {
  const name = {bm: 'benchmark', best: 'best', tg: 'target'}[mode], Nm = name.charAt(0).toUpperCase() + name.slice(1);
  const days = fxDays().filter((d) => d >= P.from && d <= P.to).map((d) => { const F = fxFqDay(d, mode);
    if (!fcSOk(F.s)) return {date: d, why: 'no folding figures'};
    const o = F.now.out.find((x) => x.date === d); return o ? {date: d, why: o.why} : {date: d, F: F.now, R: F.ref}; });
  const g = fcFoldPool(days, hg + '|' + String(w)), outT = (L) => L.length ? `\n${L.length} day${L.length === 1 ? '' : 's'} left out (no figure): ${L.map((o) => `${dfmt(o.date)} (${o.why})`).join(', ')}. Next: ${tcNext()}.` : '';
  // Round A10 (Round A8 (b)): the days left out are named in the tip whatever the cell shows (from the days, not only the pool)
  const out0 = days.filter((d) => d.why);
  if (!g || !ok(g.pp)) return {none: g && g.noair && !g.days.length ? 'no CFM reading' : 'no figure', tip: `${head}\n${g && g.days.length ? 'B grade and cut pieces took more than its folded share over the period' : 'No day of the period has a folded cost for this head group'}${outT(out0)}${g && g.noair ? `\n${g.noair} loom-day${g.noair === 1 ? '' : 's'} left out: no CFM reading.` : ''}\nNext: ${g && g.days.length ? `check those days' B grade and cut piece figures; ${tcNext()}` : 'see Coverage on the Realisation tab'}.`};
  const lo = (g.noair ? `\n${g.noair} loom-day${g.noair === 1 ? '' : 's'} left out: no CFM reading (its compressor part is not known). Next: ${tcNext()}.` : '') + outT(g.out);
  const cur = `Current: ${pn(g.pp, 2)} paise over ${g.days.length} day${g.days.length === 1 ? '' : 's'} (each day at that day's own quality folding %)`;
  if (!g.ref || !ok(g.ref.pp)) return {none: `no ${name}`, tip: `${head}\n${cur}\n${Nm}: none (no ${name} effective RPM to compare with)\n${mode === 'tg' ? 'Next: set its target RPM on Targets.' : `Next: the ${name} comes with more loom-days of this head group; meanwhile use another reference above the grid.`}${lo}`};
  const G = gapPct(g.pp, g.ref.pp, false), txt = `${gapNone(G.p) ? '±' : G.p > 0 ? '+' : '−'}${Math.abs(G.p).toFixed(1)}%`;
  if (typeof wkPut === 'function' && !WKD.C5) wkPut('C5', {hg: `${hg}, ${w} cm`, now: g.pp, ref: g.ref.pp, name, cost: g.cost, A: g.A, rcost: g.ref.cost, rA: g.ref.A});
  return {text: txt, v: G.p, level: heatLevel(G.p), tone: gapNone(G.p) ? 'none' : G.worse ? 'bad' : 'good',
    tip: `${head}\n${cur}\n${Nm} (each loom at its ${name} effective RPM, the loom cost held, day by day): ${pn(g.ref.pp, 2)} paise (${txt})${lo}\nClick to open the head group.`,
    onClick: () => openHg(hg, w, P.to)};
}
// Round A8 (scope items 2 and 3): Folded cost per pick by quality's figures for one day and its month to date, in one place
// for the Actions view, the head group panel and Costing's Production by quality head group. all: All widths (fcFqAll).
// Cached per analysis load, targets and pressure rule (the month-to-date target runs Target cost per pick once a costing day).
// → {A, fs, s, reg, fold, pick, m0, Fd, Fm, Td, Tm}; {A: null} while the masters load; Fd… missing when s is not known.
let FXFQD = null;
function fxFqData(date, all) {
  const A = fxAll(); if (!A) return {A: null};
  const sig = JSON.stringify([typeof TG !== 'undefined' ? TG : null, typeof POWER_PCT !== 'undefined' ? POWER_PCT : null]);
  if (!FXFQD || FXFQD.A !== A || FXFQD.sig !== sig) FXFQD = {A, sig, m: new Map()};
  const k = date + '|' + (all ? 'all' : 'w');
  if (FXFQD.m.has(k)) return FXFQD.m.get(k);
  const key = all ? fcFqAll : undefined, {reg, fs, s, fold, pick} = fxFoldIn(date), Q = {A, fs, s, reg, fold, pick};
  if (fcSOk(s)) { const m0 = date.slice(0, 7) + '-01';
    Object.assign(Q, {m0, Fd: fcFoldByQuality(pick(date), reg, fold, s, date, date, null, key), Fm: fcFoldByQuality(pick(m0), reg, fold, s, m0, date, null, key),
      Td: fxTgtFoldQ(date, date, s, key), Tm: fxTgtFoldQ(m0, date, s, key)}); }
  FXFQD.m.set(k, Q); return Q;
}
// BM chain BM4 (Divyam, 22 Dec 2026, period options): the same figures over a period from..to: Σ the days' cost ÷ Σ their A-grade folded picks, and the
// target the same way. Each quality's folding % by the settled rule for a period (fcShortQPeriod): within the month of the card's own day (chip),
// that day's figures, as the month to date; across months, its months weighted by its picks. → {A, s, F, T}; F and T missing with no figure at all.
function fxFqPer(from, to, all, chip = D.latest) {
  const A = fxAll(); if (!A) return {A: null};
  fxFqData(chip, all);   // sets (or clears) the cache for these targets, this pressure rule and this load
  const k = ['p', from, to, chip, all ? 'all' : 'w'].join('|'); if (FXFQD.m.has(k)) return FXFQD.m.get(k);
  const I = fxFoldIn(chip), mo = (d) => String(d).slice(0, 7), same = mo(from) === mo(chip) && mo(to) === mo(chip), key = all ? fcFqAll : undefined;
  const q = same ? I.s : fcShortQPeriod(fxFoldBase().fd, (D && D.loomdays) || [], from, to, chip, fxFoldBase().picks), s = q && fcSOk(q) ? q : null, Q = {A, fs: I.fs, s};
  if (s) Object.assign(Q, {F: fcFoldByQuality(I.pick(from), I.reg, I.fold, s, from, to, null, key), T: fxTgtFoldQ(from, to, s, key)});
  FXFQD.m.set(k, Q); return Q;
}
// WD chain LD (Divyam, 24 Dec 2026; spec 8a): each loom's own folded cost per pick over from..to (fcLoomFold), on the figures of Folded cost per pick by quality for the same days
// (fxFqPer: its folding %, register and cut pieces), so a quality's looms add up to it, and beside it the same loom-days at the benchmark effective RPM (as fxFqDay). null while the masters load
// or with no folding figure at all.
function fxLoomFold(from, to) {
  const A = fxAll(); if (!A) return null;
  if (!A.lf) A.lf = new Map(); const k = from + '|' + to; if (A.lf.has(k)) return A.lf.get(k);
  const s = fxFqPer(from, to).s, I = fxFoldIn(D.latest), rows = I.pick(from), M = fxMinutes(), P = (r) => r.synth ? (r.lpicks || 0) : (r.picks || 0), lp = new Map();
  for (const r of rows) { if (r.plant) continue; const q = r.date + '|' + r.loom + '|' + r.hg; lp.set(q, (lp.get(q) || 0) + P(r)); }
  const at = (r) => { if (r.plant) return 1; const q = r.date + '|' + r.loom + '|' + r.hg, e = fxRefErpm(r.width, r.hg, 'bm'), min = M.get(q), p = lp.get(q); return !ok(e) ? null : min > 0 && p > 0 ? e * min * pf(r.width, r.hg) / FC_PICKS_PER_INCH / p : 1; };
  const F = s ? fcLoomFold(rows, I.reg, I.fold, s, from, to, at) : {by: new Map(), days: [], out: fxDays().filter((d) => d >= from && d <= to).map((date) => ({date, why: 'no folding figures'}))};
  A.lf.set(k, F); return F;
}
// Round A6 (Divyam, 25 Nov 2026, answer 1 b): the view by width (each quality on its width, as before) or all widths
// together (a quality across both widths by its head group's Style-map root, fcFqAll). A choice only, kept with lsSet.
let FXFQW = 'w';
vcOne('w2-act-fq-width', ['w', 'all'], (v) => { FXFQW = v; }, true);
// Round A6 (answers 2 a and 3 a): the target folded cost per pick by quality over the costing days from..to
// (fcTargetFoldByQuality): each day's Target cost per pick records (tcRun) on the loom cost method's rows of that day, the
// same s as the folded cost. A day with no loom cost, or no Target cost per pick, is left out and named.
function fxTgtFoldQ(from, to, s, key) {
  const A = fxAll(), lday = A.rows.lday || {}, days = [], out = [];
  for (const d of [...new Set(foldSrc().map((x) => x.date))].filter((d) => d >= from && d <= to).sort()) {
    const L = lday[d];
    if (!L || L.per == null) { out.push({date: d, why: L ? L.why || 'no loom cost' : 'no loom cost for the day'}); continue; }
    const tc = tcRun(d);
    if (!tc.ok) { out.push({date: d, why: 'no Target cost per pick made for the day'}); continue; }
    days.push({date: d, rows: A.rows, L, parts: tc.parts, Sc: tc.Sc, Sp: tc.Sp, Add: tc.Add, tc, gaps: tcGapText(tc)});
  }
  const T = fcTargetFoldByQuality(days, s, key);
  return {T, out: [...out, ...(T ? T.out : [])].sort((a, b) => a.date < b.date ? -1 : 1), days};
}
// A quality's name in the view: "Moss · 190" by width; all widths: its head groups' names, then its widths
const fxFqName = (g) => g.width !== 'all' ? `${g.hg} · ${g.width}` : `${(g.names || [g.hg]).join(' / ')} · ${(g.ws || []).length > 1 ? 'both widths' : (g.ws || [''])[0]}`;
// why a target is left out, in plain words, with its next step
const FX_TWHY = {'no CFM reading': 'no CFM reading', 'no target CFM': 'no target CFM', 'no target RPM': 'no target RPM', 'no picks per metre for its quality in the day\'s costing': 'no picks per metre in the costing', 'no picks recorded for this loom that day': 'no picks recorded', 'not on Target cost per pick made that day': 'not on Target cost per pick made'};
const fxTwhy = (g) => Object.keys(g.why || {}).map((w) => FX_TWHY[w] || w).join(', ');
const fxTnext = (g) => { const w = Object.keys(g.why || {}), t = w.some((x) => x === 'no target CFM' || x === 'no target RPM'), o = w.some((x) => x !== 'no target CFM' && x !== 'no target RPM');
  return t && o ? `set its targets on Targets; for the rest, ${tcNext()}` : t ? 'set its targets on Targets' : tcNext(); };
function fxFoldQCard() {
  if (!fxOn() || !COST) return null;
  const all = FXFQW === 'all';
  // BM chain BM4: the day's columns follow the quality views' shared period (perOf('act')); the month to date columns stay, except on Month to date itself
  const PP = perOf('act'), one = PP.one, wd = one ? 'the day' : 'the period', mtd = !one && lPer('act') === 'mtd', pbar = actPerBar(PP);
  const title = ACTV.fq[0], A = fxAll(), sub = `${one ? `${dfmt(D.latest)} and month to date` : `${PP.span} · ${PP.n} day${PP.n === 1 ? '' : 's'}${mtd ? '' : ', and month to date'}`} · ${all ? 'all widths together' : 'by width'} · loom cost method${fxBTxt()}`;
  if (!PP.n) return card(title, sub, pbar, perEmpty(PP));
  if (!A) return card(title, sub, pbar, el('p', {class: 'note', text: 'Loading the fabric masters… If this stays, press Refresh (the round arrow).'}));
  const Q0 = fxFqData(D.latest, all), Qp = one ? null : fxFqPer(PP.days[0], PP.days[PP.n - 1], all), {fs, s} = one ? Q0 : Qp;   // Round A8: one source with the head group panel and Costing
  const b = (v, t) => el('button', {type: 'button', 'aria-pressed': FXFQW === v ? 'true' : 'false', text: t, onclick: () => { FXFQW = v; lsSet('w2-act-fq-width', v); render(); }});
  const bar = el('div', {class: 'toolbar'}, el('div', {class: 'seg', role: 'group', 'aria-label': 'Loom width'}, b('w', 'By width'), b('all', 'All widths')),
    el('span', {class: 'note', text: all ? 'each quality across both widths (its head group\'s Style-map name), whatever its fabric name on each width' : 'each quality on its own width, with a row for each width'}));
  if (!fcSOk(s)) return card(title, sub, pbar, bar, el('p', {class: 'empty', text: `No costing day of ${one ? 'this month' : 'the period'} has all its figures yet, so there is no A-grade folded picks figure to divide by. Next: ${tcNext()}.`}));
  // Fd, Td: the day's figures, or the period's; Fm, Tm: the month to date's (none when the month has no folding figure yet)
  const Fd = one ? Q0.Fd : Qp.F, Td = one ? Q0.Td : Qp.T, Fm = Q0.Fm || {groups: [], widths: [], all: null, out: []}, Tm = Q0.Tm || {T: null, out: [], days: []};
  const mOf = new Map([...Fm.groups, ...Fm.widths, Fm.all].filter(Boolean).map((g) => [g.key, g]));
  // Round A6: the targets, the day and month to date, on the same grouping
  const tOf = (T) => new Map(T.T ? [...T.T.groups, ...T.T.widths, T.T.all].map((g) => [g.key, g]) : []), tdOf = tOf(Td), tmOf = tOf(Tm);
  // Round A4 (Divyam, 24 Nov 2026, answer 1 a): a loom-day with no CFM reading is left out of its quality and named; the rest stands
  const lo = (g) => g.noair ? ` · ${g.noair} loom-day${g.noair === 1 ? '' : 's'} left out` : '';
  const pp = (g) => !g ? '—' : ok(g.pp) ? (g.noair ? el('span', {}, pn(g.pp, 2), el('div', {class: 'note', text: lo(g).slice(3)})) : pn(g.pp, 2))
    : el('span', {class: 'note', text: g.noair && !(g.ld > 0) ? `— no CFM reading. Next: ${tcNext()}` : `— no A-grade picks left. Next: check the day's B grade and cut piece figures; ${tcNext()}`});
  // the target cell: its figure (with the loom-days left out of it), or "— no target" with the reasons and the next step
  const tp = (g, T) => !g ? el('span', {class: 'note', text: T && T.out.length && !T.days.length ? `— ${T.out[0].why}. Next: ${tcNext()}` : `— no target: its days are left out of the target (named under the table). Next: ${tcNext()}`})
    : ok(g.pp) ? (g.lo ? el('span', {}, pn(g.pp, 2), el('div', {class: 'note', text: `${g.lo} loom-day${g.lo === 1 ? '' : 's'} left out (${fxTwhy(g)})`})) : pn(g.pp, 2))
    : el('span', {class: 'note', text: g.lo && !(g.ld > 0) ? `— no target (${fxTwhy(g)}). Next: ${fxTnext(g)}` : `— no target A-grade picks. Next: ${tcNext()}`});
  const noair = [...Fd.groups, ...Fm.groups].some((g) => g.noair), tlo = [...((Td.T || {}).groups || []), ...((Tm.T || {}).groups || [])].some((g) => g.lo);
  const name = (g) => !g.hg ? el('b', {text: all && g.key === 'Both widths' ? 'All widths' : g.key}) : g.width !== 'all' ? hgLink(g.hg, g.width, D.latest, fxFqName(g))
    : g.ws.length === 1 && g.names.length === 1 ? hgLink(g.names[0], g.ws[0], D.latest, fxFqName(g)) : el('span', {text: fxFqName(g)});
  const row = (g, tot) => { const B = (x) => tot ? el('b', {}, x) : x, tdg = tdOf.get(g.key), tmg = tmOf.get(g.key);
    return [[name(g), fxLakh(g.picks), fxMoney(g.cost), fxLakh(g.A), B(pp(g)), B(tp(tdg, Td)), pp(mOf.get(g.key)), tp(tmg, Tm)], [fxFqName(g), g.picks, g.cost, g.A, g.pp, (tdg || {}).pp, (mOf.get(g.key) || {}).pp, (tmg || {}).pp]].map((r) => mtd ? r.slice(0, 6) : r); };
  const dayOut = one ? Fd.out.find((o) => o.date === D.latest) : null;
  const top = Fd.groups.find((g) => ok(g.pp)), ttop = [...Fd.groups.map((g) => tdOf.get(g.key)), ...((Td.T || {}).groups || [])].find((g) => g && ok(g.pp)) || null;   // the first quality in the table with a target
  if (one && typeof wkPut === 'function') {
    wkPut('B2:fq', top ? {hg: fxFqName(top), cost: top.cost, picks: top.picks, s: top.sq, B: top.B, C: top.C} : null);   // Round A10: s = its own quality's folding %
    wkPut('B2:fqt', ttop ? {hg: fxFqName(ttop), lc: ttop.lc, cut: ttop.cut, cfm: ttop.cfm, press: ttop.press, add: ttop.add, picks: ttop.picks, E: ttop.E, s: ttop.sq} : null);   // Round A6
  }
  const heads = ['Head group', ['Picks', 'lakh'], ['Loom cost', `₹, ${wd}`], ['A-grade folded', 'lakh picks'], ['Folded cost per pick', `paise, ${wd}`], ['Target folded cost', `paise, ${wd}`], ...(mtd ? [] : [['Month to date', 'paise'], ['Target, month to date', 'paise']])];
  const num = mtd ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6, 7];
  // the day's check: the qualities' target costs + the loom-days left out = the day's target cost on Target profit per pick
  const tie = Td.T && (one ? Td.T.tie.find((t) => t.date === D.latest) : Td.T.tie.length ? fcTieSum(Td.T.tie) : null), tcD = one && Td.days.length ? Td.days[0].tc : null, tg = tcD ? tcGapText(tcD) : [];
  // Round C2b (Divyam, 28 Nov 2026, audit #32): the day's qualities as bars above the table, bar = now (Folded cost per pick, the
  // day), diamond = target (Target folded cost, the day), the table's own figures; a quality with no figure is named, not drawn
  const qb = Fd.groups.filter((g) => ok(g.pp)), qo = Fd.groups.filter((g) => !ok(g.pp)), tpv = (g) => { const t = tdOf.get(g.key); return t && ok(t.pp) ? t.pp : null; };
  const qchart = qb.length ? [signedBars(qb.map((g) => { const t = tpv(g);
      return {label: fxFqName(g), v: g.pp, dia: t, tg: t, gap: ok(t) ? g.pp - t : null, text: pn(g.pp, 2), onClick: g.width !== 'all' ? () => openHg(g.hg, g.width, D.latest) : null,
        title: `${fxFqName(g)}: folded cost per pick ${pn(g.pp, 2)} paise for ${wd}${ok(t) ? `; target folded cost ${pn(t, 2)} paise (the diamond), ${pn(Math.abs(g.pp - t), 2)} paise ${g.pp >= t ? 'above' : 'below'} it` : '; no target folded cost (no diamond)'}${fxBOn()}`}; }),
      {aria: `Folded cost per pick by quality for ${wd}, against its target folded cost${fxBTxt()}`, fmt: (v) => pn(v, 2), axis: `Paise per A-grade folded pick${one ? `, ${dfmt(D.latest)}` : ''}${fxBTxt()}`, labelW: 150, limit: 15, more: 'qualities', nameLabel: 'Head group', sortLabel: 'Folded cost per pick', sortId: 'act-fq-bars',
        sortBases: [{v: 'tg', label: 'Target folded cost', get: (r) => ok(r.tg) ? r.tg : null}, {v: 'gap', label: 'Gap to the target (now − target)', get: (r) => ok(r.gap) ? r.gap : null}]}),
    el('div', {class: 'legend'}, el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--bar)'}), `folded cost per pick, ${wd}`), el('span', {class: 'lg'}, legendShape('diamond'), `target folded cost, ${wd}`)),
    qo.length ? el('p', {class: 'note', text: `No folded cost per pick for ${wd} (not drawn, never 0): ${qo.map(fxFqName).join('; ')}; the table says why. Next: ${tcNext()}.`}) : null] : [];
  return card(title, sub, pbar, bar,
    el('p', {class: 'note', style: 'background:var(--accent-soft);color:var(--accent-ink);padding:8px 10px;border-radius:8px', text: `Each quality at its own folding % (the plant's ${s.held && !s.weighted ? `over ${s.held.n} costing days: ` : ''}${(100 * s.ps).toFixed(1)}%, ${s.weighted ? 'its months weighted by their picks' : s.held ? `${s.closed ? 'settled on' : foldNow(s.held) ? 'up to' : 'folding % held at'} ${dfmt(s.at)}` : one || s.date === D.latest ? `month to date, ${fs.days} of ${fs.of} days` : `up to ${dfmt(s.at)}`}), taken off its picks before its own B grade and cut piece picks; the targets use the same figures. See By quality under Folding shortage.`}),
    dayOut ? el('p', {class: 'note', text: `${dfmt(D.latest)} has no figure of its own: ${dayOut.why}. Next: ${tcNext()}. The month to date columns still show the days that have one.`}) : null,
    !one && Fd.out.length ? el('p', {class: 'note', text: `Left out of the period (never counted as 0): ${Fd.out.map((o) => `${dfmt(o.date)} (${o.why})`).join(', ')}. Next: ${tcNext()}.`}) : null,
    !one && Td.out.length ? el('p', {class: 'note', text: `Left out of the period's target: ${Td.out.map((o) => `${dfmt(o.date)} (${o.why})`).join(', ')}. Next: ${tcNext()}.`}) : null,
    ...qchart,
    Fd.groups.length ? actTable('fq', heads, [...Fd.groups.map((g) => row(g)), ...Fd.widths.map((g) => row(g, true))], num, row(Fd.all, true)[0])
      : one && Fm.groups.length ? actTable('fq', heads, [...Fm.groups.map((g) => { const tmg = tmOf.get(g.key); return [[name(g), '—', '—', '—', '—', '—', pp(g), tp(tmg, Tm)], [fxFqName(g), null, null, null, null, null, g.pp, (tmg || {}).pp]]; })], num,
        [el('b', {text: all ? 'All widths' : 'Both widths'}), '—', '—', '—', '—', '—', el('b', {}, pp(Fm.all)), el('b', {}, tp(tmOf.get('Both widths'), Tm))])
      : el('p', {class: 'empty', text: `No day ${one ? 'this month' : 'of the period'} has a loom cost yet. Next: ${one ? '' : 'pick another period above, or '}${tcNext()}.`}),
    el('p', {class: 'note', text: 'Target folded cost: the folded cost per pick of each quality if its looms ran at target CFM, best main pressure and target effective RPM, with no B grade and no cut pieces: Target profit per pick\'s target folded cost, quality by quality. ' + (one ? 'Month to date' : 'A period') + ' adds up the days\' target costs and their target A-grade folded picks.' + (one ? ' Tap = beside the title for the working.' : ' Next: pick Last day for the working (= beside the title).')}),
    tie ? el('p', {class: 'note', text: `Check, ${one ? dfmt(D.latest) : `${PP.span}, ${tie.n} day${tie.n === 1 ? '' : 's'}`}: the qualities' target costs ${fxMoney(tie.cost)}${Math.abs(tie.lo) >= 0.5 ? ` + ${fxMoney(tie.lo)} left out of every quality` : ''} = ${fxMoney(tie.sum)}; ${one ? 'the day\'s target cost' : 'the days\' target costs added'} on Target profit per pick ${one ? 'is' : 'are'} ${fxMoney(tie.want)}: a difference of ${fxMoney(Math.abs(tie.diff) < 0.5 ? 0 : tie.diff)}. ${one ? `The tile divides by the costing file's picks and these rows by each loom's own picks, so ${all ? 'All widths' : 'Both widths'} can differ from the tile by a few hundredths of a paise.` : `The tile above stays on ${dfmt(D.latest)}.`}`}) : null,
    tg.length ? el('p', {class: 'note', text: `Not in ${dfmt(D.latest)}'s target savings, for every quality (no saving is counted for it, as on Target profit per pick): ${tg.join('; ')}.`}) : null,
    (() => { const E = (one ? Tm : Td).days.filter((x) => (!one || x.date !== D.latest) && x.gaps.length); return E.length ? el('p', {class: 'note', text: `${one ? 'Earlier days' : 'Days'} with a target saving not counted (no saving is counted for it): ${E.map((x) => dfmt(x.date)).join(', ')}. Next: ${tcNext()}.`}) : null; })(),
    tlo ? el('p', {class: 'note', text: `Target "left out": a loom-day with no CFM reading, no target CFM, no target RPM or no picks per metre for its quality has no target of its own, so it is left out of its quality's target (never counted as 0) and the rest of the quality stands. "— no target": every loom-day of the quality was left out. Next: set the missing targets on Targets; for a missing CFM reading or picks per metre, ${tcNext()}.`}) : null,
    noair ? el('p', {class: 'note', text: `"left out" in Folded cost per pick: a loom of that quality ran with no CFM reading that day, so its compressor part is not known; that loom-day is left out of the quality${all ? '' : ', its width'} and Both widths (its cost and its picks), and the rest of the quality stands. "— no CFM reading": every loom-day of the quality was left out. Next: ${tcNext()}.`}) : null,
    !mtd && Fm.out.length ? el('p', {class: 'note', text: `Left out of the month to date (never counted as 0): ${Fm.out.map((o) => `${dfmt(o.date)} (${o.why})`).join(', ')}. Next: ${tcNext()}.`}) : null,
    !mtd && Tm.out.length ? el('p', {class: 'note', text: `Left out of the month to date target: ${Tm.out.map((o) => `${dfmt(o.date)} (${o.why})`).join(', ')}. Next: ${tcNext()}.`}) : null,
    el('p', {class: 'note', text: `Loom cost: the compressor by each loom's air, the rest of POWER + the cut piece loss by picks, and every other head ÷ the looms running that day (B grade is not a cost: it is valued in sale value). A-grade folded picks = picks × (1 − the folding shortage) − its B grade picks (register metres × its picks per metre) − its share of the cut piece picks. ${all ? 'All widths: a quality\'s 190 cm and 280 cm looms together, by its head group\'s Style-map name; Both widths adds up every quality.' : 'The width rows and Both widths add up their qualities\' cost and divide by their A-grade folded picks added up.'} ${one ? 'Tap = beside the title for the working with a worked example.' : 'Over a period the days\' loom costs are added and divided by their A-grade folded picks added, never an average of daily figures.'}`}));
}
// Quality tab (12 Nov 2026): each loom's own realisation in its head group's drill-down, beside its running figures.
function fxLoomRealCell(x) {
  if (!fxAll()) return fxRsCell(null);
  const o = fxLd(x.date, x.loom, x.hg);
  if (!o || o.real_pp == null) return fxRsCell(null);   // Round A7: per A-grade folded pick, a gap until the day's costing is in
  return el('div', {class: 'mv'}, el('div', {class: 'v'}, fxMoney(o.real), o.gp > 0 ? fxGuessTag({guessed: o.priced > 0 ? o.gp / o.priced : 1, guess_ld: 1}) : null), el('div', {class: 'ref'}, ok(o.real_fp) ? fxPaise(o.real_fp) + ' p/folded pick' : fxGapTip('per folded pick: costing not in yet'), o.priced < o.picks - 1e-9 ? ` · ${fxPct(o.priced / o.picks)} priced` : ''));
}
// Round A8: a loom's own realisation over the Quality bar's period (its drill-down), at the period's s; a gap never ₹0.
function fxLoomRealPer(P, x) {
  const rows = fxPerRows(P); if (!rows) return fxRsCell(null);
  const t = fcSum(rows.filter((r) => r.loom === x.loom && r.hg === x.hg && r.width === String(x.width)));
  if (!t.priced) return fxRsCell(null);
  return el('div', {class: 'mv'}, el('div', {class: 'v', text: fxMoney(t.real)}), el('div', {class: 'ref'}, ok(t.real_fp) ? fxPaise(t.real_fp) + ' p/folded pick' : fxGapTip('per folded pick: costing not in yet'), t.coverage < 1 - 1e-9 ? ` · ${fxPct(t.coverage)} priced` : ''));
}
// Round A8 (scope item 2): the head group panel's owner block. Folded cost per pick and its target for the panel's day and
// month to date, on its width (fxFqData, the Actions view's figures), the loom-days left out of either, and the All widths
// figure when the quality runs on both widths (by its head group's Style-map name). Owner only; a gap is "—" with its reason.
const fxFqDash = (t) => el('span', {class: 'note', text: '— ' + t});
// Round A10 (Round A7 (d)): a short gap note ("costing not in yet") with its next step on pointing, and under it on a phone
const fxGapTip = (t) => { const nx = `Next: ${tcNext()}`; return el('span', {title: `${t}. ${nx}`}, t, el('span', {class: 'note onph', text: nx})); };
function fxFqCost(g, Q, date) {
  const o = Q.Fd && date && Q.Fd.out.find((x) => x.date === date);
  if (o) return fxFqDash(`${o.why}. Next: ${tcNext()}`);
  if (!g) return fxFqDash('did not run with a loom cost. Next: see Coverage on the Realisation tab');
  return ok(g.pp) ? el('span', {}, pn(g.pp, 2), g.noair ? el('div', {class: 'note', text: `${g.noair} loom-day${g.noair === 1 ? '' : 's'} left out: no CFM reading`}) : null)
    : fxFqDash(g.noair && !(g.ld > 0) ? `no CFM reading. Next: ${tcNext()}` : `no A-grade picks left. Next: check the day's B grade and cut piece figures; ${tcNext()}`);
}
function fxFqTgt(g, T) {
  if (!g) return fxFqDash(T && T.out.length && !T.days.length ? `${T.out[0].why}. Next: ${tcNext()}` : `no target. Next: ${tcNext()}`);
  return ok(g.pp) ? el('span', {}, pn(g.pp, 2), g.lo ? el('div', {class: 'note', text: `${g.lo} loom-day${g.lo === 1 ? '' : 's'} left out (${fxTwhy(g)})`}) : null)
    : fxFqDash(g.lo && !(g.ld > 0) ? `no target (${fxTwhy(g)}). Next: ${fxTnext(g)}` : `no target A-grade picks. Next: ${tcNext()}`);
}
const fxFqFind = (F, k) => F ? (F.groups || []).find((g) => g.key === k) || null : null;
const fxFqTFind = (T, k) => T && T.T ? (T.T.groups || []).find((g) => g.key === k) || null : null;
function fxHgFoldBlock(hg, w, date) {
  if (!fxOn() || !COST || !hg || hg === 'Unassigned') return null;
  const title = 'Folded cost per pick', sub = `${dfmt(date)} and month to date · ${w} cm · loom cost method${fxBTxt()}`;
  const Q = fxFqData(date, false);
  if (!Q.A) return card(title, sub, el('p', {class: 'note', text: 'Loading the fabric masters… If this stays, press Refresh (the round arrow).'}));
  const open = el('button', {class: 'link', type: 'button', text: 'Open Folded cost per pick by quality ›', onclick: () => { closePanel(); FXFQW = 'w'; ACTOPEN = 'fq'; if (NP_MENU) npGo('money/r-perq'); else setTab('actions'); }});
  const chip = date !== D.latest ? el('p', {class: 'note', text: `The view opens on the date chip's day, ${dfmt(D.latest)}; pick ${dfmt(date)} with the date chip at the top of the page to see this day there.`}) : null;
  if (!fcSOk(Q.s)) return card(title, sub, el('p', {class: 'empty', text: `No costing day of this month has all its figures yet, so there is no A-grade folded picks figure to divide by. Next: ${tcNext()}.`}), open);
  const k = hg + '|' + w, gd = fxFqFind(Q.Fd, k), gm = fxFqFind(Q.Fm, k), td = fxFqTFind(Q.Td, k), tm = fxFqTFind(Q.Tm, k);
  const Qa = fxFqData(date, true), inA = (F) => F ? F.groups.find((g) => (g.names || []).includes(hg) && (g.ws || []).includes(w) && g.ws.length > 1) || null : null;
  const ga = inA(Qa.Fd) || inA(Qa.Fm), K = ga && ga.key, ad = fxFqFind(Qa.Fd, K), am = fxFqFind(Qa.Fm, K), at = fxFqTFind(Qa.Td, K), atm = fxFqTFind(Qa.Tm, K);
  const v = (g) => g && ok(g.pp) ? pn(g.pp, 2) : 'no figure';
  if (typeof wkPut === 'function') {   // Round A10 (catalogue A8 finding 4): the block's "=" opens B2:fq and B2:fqt on this quality
    wkPut('B2:fq', gd && ok(gd.pp) ? {hg: fxFqName(gd), cost: gd.cost, picks: gd.picks, s: gd.sq, B: gd.B, C: gd.C} : null);
    wkPut('B2:fqt', td && ok(td.pp) ? {hg: fxFqName(td), lc: td.lc, cut: td.cut, cfm: td.cfm, press: td.press, add: td.add, picks: td.picks, E: td.E, s: td.sq} : null); }
  return card(title, sub,
    table(['', ['The day', 'paise'], ['Month to date', 'paise']], [['Folded cost per pick', fxFqCost(gd, Q, date), fxFqCost(gm, Q, null)], ['Target folded cost', fxFqTgt(td, Q.Td), fxFqTgt(tm, Q.Tm)]], [1, 2]),
    ga ? el('p', {class: 'note', text: `All widths (${(ga.names || []).join(' / ')}, ${ga.ws.join(' and ')} cm together by its Style-map name): ${v(ad)} paise the day, ${v(am)} month to date; target ${v(at)} the day, ${v(atm)} month to date.`}) : null,
    el('p', {class: 'note', text: `Loom cost ÷ its A-grade folded picks, at its quality's own folding % (${fxSQName(Q.s, hg, w)}). Target: at target CFM, best main pressure and target effective RPM, with no B grade and no cut pieces. A loom-day left out is named, never counted as 0.`}),
    Q.Fm.out.length ? el('p', {class: 'note', text: `Left out of the month to date (never counted as 0): ${Q.Fm.out.map((o) => `${dfmt(o.date)} (${o.why})`).join(', ')}. Next: ${tcNext()}.`}) : null,
    open, chip);
}
// MB4: in a head group's panel, what it earns and the price it needs, for the day and month to date, billed and after vatav (Admin and Owner only). The rows of What each quality earns on
// Realisation (a plant figure's loom-days too), so its month to date is that card's
function fxHgEarnBlock(hg, w, date) {
  if (!fxOn() || !COST || !hg || hg === 'Unassigned') return null;
  const title = 'What it earns, and the price it needs', sub = `${dfmt(date)} and month to date · ${w} cm${fxBTxt()}`;
  if (!fxAll()) return card(title, sub, el('p', {class: 'note', text: 'Loading the fabric masters… If this stays, press Refresh (the round arrow).'}));
  const at = (from) => { const R = (fxPerRows({from, to: date}) || []).filter((r) => r.hg === hg && r.width === String(w)); return {R, E: fcEarnOf(R), N: fcPriceNeed(R)}; }, X = [at(date), at(date.slice(0, 8) + '01')];
  if (!X[1].E.ld && X[1].N.now == null) return card(title, sub, el('p', {class: 'empty', text: X[1].R.length ? 'Not priced this month, so no figure (never ₹0). Next: see Coverage on the Realisation tab.' : `It did not run this month up to ${dfmt(date)}, so no figure. Next: pick a day it ran with the date chip.`}));
  const m = (k) => X.map(({E}) => E.ld ? fxMoney(E[k]) : '—'), pr = (k) => X.map(({N}) => { const b = fxPriceAt(N, false), n = fxPriceAt(N, true); return ok(b[k]) ? el('span', {}, fxMet(b[k]), el('div', {class: 'note', text: `${fxMet(n[k])} after vatav`})) : '—'; });
  const why = fxPriceWhy(X[1].N, 'see Files per day on Data health'), out = X[0].E.ld ? null : X[0].E.why || (X[0].R.length ? 'it was not priced on this day' : 'it did not run on this day');
  return card(title, sub, actTable('earn-hg', ['', 'The day', 'Month to date'], [['Loom-days', ...X.map(({E}) => String(E.ld))], ['Realisation, ₹ a loom a day', ...m('real_ld')], [el('b', {text: 'Earns, ₹ a loom a day'}), ...m('earns_ld')], ['Profit (loom cost), ₹ a loom a day', ...m('profit_ld')],
      ['Price now, ₹ a metre billed', ...pr('now')], ['Never below, ₹ a metre billed', ...pr('never')], ['Price to break even, ₹ a metre billed', ...pr('even')], ['Short or spare, ₹ a metre billed', ...X.map(({N}) => fxRoom(fxPriceAt(N, false).room))]].map((r) => [r]), [1, 2], null, true),
    ...notePh('Earns = realisation less the costs that stop when the loom stops (compressor share, other power, cut pieces, warping, transport, packing). Never below: under that price every metre costs more than it brings in. Next: every quality side by side is in "What each quality earns, and the price it needs", on Realisation.', 'Earns = realisation less the costs that stop with the loom. Never below: it earns nothing there.'),
    fxGuessLine(X[1].R, 'These figures'),   // Round GL1: the day is in the month
    out ? el('p', {class: 'note', text: `No figure for ${dfmt(date)}: ${out}. Next: ${X[0].E.why ? fxEarnNext(out) : X[0].R.length ? 'see Coverage on the Realisation tab' : 'pick a day it ran with the date chip'}.`}) : null,
    ...fxEarnOut([{name: dfmt(date), E: X[0].E}, {name: 'month to date', E: X[1].E}].filter((x) => x.E.ld && x.E.out > 0)), why ? el('p', {class: 'note', text: `Month to date: ${why}.`}) : null,
    el('button', {class: 'link', type: 'button', text: `Open ${FX_EARNQ} ›`, onclick: () => { closePanel(); const was = FXEARNV; FXEARNV = 'q'; if (was !== 'q' && TAB === 'realisation') render(); navGoCard('realisation', FX_EARNQ); }}));
}
// Round A8 (scope item 3): Costing's Production by quality head group, the owner's columns. Each costing head group is
// matched to the loom data's quality across both widths by its Style-map name (hg0, fcFqAll), case and spaces aside; a name
// with no match shows "—" and is named under the table. mtd: the month to date figures, else the day's. Owner only.
const fxNm = (t) => String(t || '').trim().replace(/\s+/g, ' ').toUpperCase();
function fxCostFq(date, mtd, P) {   // BM4: P {from, to}: the figures over a period (fxFqPer), the Costing Day (date) its chip
  if (!fxOn() || !COST) return null;
  const Q = P ? fxFqPer(P.from, P.to, true, date) : fxFqData(date, true), wm = P ? 'in the period' : 'this month';
  if (!Q.A) return {cells: () => ['…', '…'], miss: []};
  if (!fcSOk(Q.s)) return {cells: () => [fxFqDash(`no folding shortage ${wm} yet. Next: ${tcNext()}`), fxFqDash(`no folding shortage ${wm} yet`)], miss: []};
  const F = P ? Q.F : mtd ? Q.Fm : Q.Fd, T = P ? Q.T : mtd ? Q.Tm : Q.Td, by = new Map(), miss = [];
  const G = P ? [...F.groups, ...((T.T || {}).groups || [])] : [...Q.Fm.groups, ...((Q.Tm.T || {}).groups || [])];
  for (const g of G) if (!by.has(fxNm(g.hg))) by.set(fxNm(g.hg), g.key);   // the Style-map name (hg0) first
  for (const g of G) for (const n of g.names || []) if (!by.has(fxNm(n))) by.set(fxNm(n), g.key);   // then its head groups' shown names
  // Round A8 (e), Round A10: a head group the loom data knows this month but with no loom cost yet gets its own words, not "no match"
  const known = new Set(), m0 = date.slice(0, 7);
  for (const x of (D && D.loomdays) || []) if (P ? x.date >= P.from && x.date <= P.to : String(x.date).slice(0, 7) === m0 && x.date <= date) { if (x.hg0) known.add(fxNm(x.hg0)); if (x.hg) known.add(fxNm(x.hg)); }
  let put = false;
  return {miss, cells: (name) => {
    if (name === 'Unassigned') return [fxFqDash('no head group. Next: give its looms one under Needs a head group on Actions'), fxFqDash('no head group')];
    const k = by.get(fxNm(name));
    if (!k && known.has(fxNm(name))) return [fxFqDash(`no loom cost for it yet ${wm}. Next: ${tcNext()}`), fxFqDash(`no loom cost yet ${wm}`)];
    if (!k) { if (!miss.includes(name)) miss.push(name); return [fxFqDash('no match'), fxFqDash('no match')]; }
    const g = fxFqFind(F, k), t = fxFqTFind(T, k);
    if (!P && !put && typeof wkPut === 'function' && g && ok(g.pp)) { put = true;   // Round A10: the columns' "=" opens B2:fq and B2:fqt on the first quality with a figure
      wkPut('B2:fq', {hg: fxFqName(g), cost: g.cost, picks: g.picks, s: g.sq, B: g.B, C: g.C});
      wkPut('B2:fqt', t && ok(t.pp) ? {hg: fxFqName(t), lc: t.lc, cut: t.cut, cfm: t.cfm, press: t.press, add: t.add, picks: t.picks, E: t.E, s: t.sq} : null); }
    return [fxFqCost(g, Q, mtd || P ? null : date), fxFqTgt(t, T)];
  }};
}
// Costing tab (R2): the profit layer. Realisation per pick against cost per pick by day, with the B grade loss per good
// pick and profit per pick, on the Cost per pick chart's own period (dayChart 'cpp'); and the closing stock valued at the
// month's average sale value per metre.
function fxCostChart(P, pre, bar) {   // bar (MB12): its own period, on Money
  if (!fxOn()) return null;
  // Round A7 (design, Costing chart answer 1 and question 3 a): three folded-basis lines, all ÷ the A-grade folded picks of
  // the loom-days with a loom cost profit, so realisation − cost = profit on the chart: realisation per folded pick, cost per
  // folded pick (their loom cost + the loom cost not recovered; Round E2: no own B grade) and profit per folded pick; plus B grade
  // below A rate per folded pick (Round E2 push 2: the waterfall's step over the same loom-days; was the plant's B grade loss). The period's own folding shortage (a period across months: the picks-weighted s).
  const A = fxAll(), AR = A && P.length ? fxAllAt(P[0].date, P.at(-1).date) : null;
  const by = new Map();
  if (AR) for (const r of AR) { if (!by.has(r.date)) by.set(r.date, []); by.get(r.date).push(r); }
  const day = (d) => { const R = by.get(d.date); return R ? fcSum(R) : null; };
  const fl = (k) => (d) => { const t = day(d); return t && t.lc_ld ? t[k] : null; }, fw = (d) => { const t = day(d); return t && t.lc_ld && ok(t.profit_fp) ? t.afold_lc : null; };
  const wkOf = (k) => (L) => { const t = fcSum(L.flatMap((d) => by.get(d.date) || [])); return t.lc_ld ? t[k] : null; };
  const body = !A ? el('p', {class: 'note', text: 'Loading the fabric masters…'}) : !P.some((d) => { const t = day(d); return t && t.priced; }) ? el('div', {class: 'empty', text: 'No priced loom-day in this period: see Coverage on the Realisation tab.'})
    // Round C2a (Divyam, 28 Nov 2026, audit #3): two panels on one date axis (twinDay): realisation against cost per folded pick
    // with the gap shaded (B grade a box, off at the start), then profit per folded pick as bars either side of 0
    : twinDay(bar ? 'rvc' : 'cpp', P, pre, {id: 'fx-cost', aria: 'Realisation against cost per folded pick by day', fmt: (v) => pn(v, 2), onPick: pickDay, shade: ['real', 'cpp']}, [
      {key: 'real', name: 'Realisation per folded pick', get: fl('real_fp_lc'), agg: 'w', w: fw, wk: wkOf('real_fp_lc'), color: CSL.real, avg: false},
      {key: 'cpp', name: 'Cost per folded pick (loom cost)', get: fl('cost_fp_u'), agg: 'w', w: fw, wk: wkOf('cost_fp_u'), color: CSL.cost, avg: false},
      {key: 'bg', name: 'B grade below A rate', get: fl('bgive_fp'), agg: 'w', w: fw, wk: wkOf('bgive_fp'), color: CSL.bgrade, dash: true, avg: false}], ['real', 'cpp'],   // Round E2 push 2: the waterfall's step, in place of the plant's B grade loss
      {key: 'profit', name: 'Profit per folded pick', head: `Profit per folded pick, paise${fxBTxt()}`, aria: 'Profit per folded pick by day', get: fl('profit_fp'), agg: 'w', w: fw,
        wk: wkOf('profit_fp'), color: CSL.profit});   // a week or rolling 7 days: the days' rows added up, so a day with nothing priced still takes off its loom cost (risk C)
  const last = A ? [...P].reverse().map(day).find((t) => t && t.priced) : null;
  if (typeof wkPut === 'function') { const d0 = A ? [...P].reverse().find((d) => { const t = day(d); return t && t.priced; }) : null;   // Round J
    const t0 = d0 ? day(d0) : null; wkPut('J22', t0 && t0.lc_ld && ok(t0.profit_fp) ? {date: dfmt(d0.date), real: t0.real_fp_lc * t0.afold_lc / 100, cost: t0.cost_fp_u * t0.afold_lc / 100, picks: t0.afold_lc} : null); }   // Round A7
  return card('Realisation against cost per pick folded', `paise per A-grade folded pick by day · ${bar ? '' : 'the period of the Cost per pick made chart above · '}realisation As sold, from the Realisation tab${AR ? ' · ' + fxSTxt(AR.S, true) : ''}${fxBTxt()}`, bar || null, body,
    AR ? fxGuessLine(P.flatMap((d) => by.get(d.date) || []), 'The days on this chart') : null,
    ...notePh(`Every line but B grade is ÷ the A-grade folded picks (picks × (1 − its quality's own folding %) − B grade picks − cut piece picks) of the priced loom-days with a loom cost profit. Realisation = sale value at prevailing rate less standard yarn cost, on folded metres. Cost per folded pick (loom cost) = their loom cost plus the loom cost not recovered (looms that ran but are not priced), so realisation − cost = profit per folded pick, the Realisation tab's Profit (loom cost basis) per folded pick. The day's headline cost per pick made is on the Cost per pick made chart above (it is ÷ every production pick). The B grade below A rate line (a box above the chart, off at the start) is what the B grade metres give up against A grade, ÷ the same A-grade folded picks: it is already taken off realisation (B grade is valued in sale value, not costed), so it is not added to cost. Two panels on one date axis: the top's green shading is realisation above cost, red below; the bars under it are profit per folded pick, green above 0, red below; a day with nothing priced breaks the lines and has no bar ("—" in the details bar). Dotted lines: each line's period average.${last ? ` Latest priced day covers ${fxPct(last.coverage)} of its picks.` : ''}`, `Top: realisation against cost per folded pick, the gap shaded (green above, red below). Bottom: profit per folded pick as bars. Dotted: period averages. Realisation − cost = profit. More in the Guide, under Costing.`));
}
function fxStockRows(st, cur, MD) {
  if (!fxOn()) return [];
  const A = fxAll();
  if (!A) return [['Closing stock at prevailing rate', el('span', {class: 'note', text: '…'}), '']];
  const ym = cur.date.slice(0, 7), R = A.rows.filter((r) => r.date.slice(0, 7) === ym && r.date <= cur.date && !r.gap);
  // Round A7: sale value and realisation are on folded metres, so their rate a metre is per folded metre (closing stock is folded fabric)
  const metres = R.reduce((a, r) => a + (r.fmetres ?? r.metres), 0), sale = R.reduce((a, r) => a + r.sale, 0), real = R.reduce((a, r) => a + r.real, 0);
  if (!metres) return [['Closing stock at prevailing rate', el('span', {class: 'pill muted', text: 'not priced', title: 'No priced loom-day this month yet'}), '']];
  const perM = sale / metres, realM = real / metres;
  if (typeof wkPut === 'function') wkPut('J16', ok(st.closing) ? {sale, metres, closing: st.closing} : null);   // Round J
  return [[el('span', {}, 'Closing stock at prevailing rate', el('div', {class: 'note', text: `× ₹${pn(perM, 2)} a metre, the month's average sale value per metre woven (As sold); realisation ₹${pn(realM, 2)} a metre`})),
    ok(st.closing) ? el('span', {}, rs(st.closing * perM), el('div', {class: 'note', text: `realisation ${rs(st.closing * realM)}`})) : NA, '']];
}
// Effective RPM tab (R2): the picks short of the reference valued at that loom-day's realisation per pick, and the best
// product per loom type with the product mix the looms run now.
function fxErpmCell(x, fabricPicks) {
  if (!fxOn()) return null;
  if (!(fabricPicks > 0.5)) return fxAll() ? '0' : fxRsCell(null);
  return fxRsCell(fxPicksRs(x.date, x.loom, x.hg, fabricPicks / FC_PICKS_PER_INCH));
}
// The same as a number: {rs, n (priced), m (with picks short)}; null while the fabric masters load
function fxErpmRs(R, P) {
  if (!fxOn() || !fxAll()) return null;
  const by = P ? fxPerPp(P) : null, o = {rs: 0, n: 0, m: 0};
  for (const r of R) { if (!(r.gain > 0.5)) continue; o.m++; const k = r.gain / FC_PICKS_PER_INCH, id = r.x.date + '|' + r.x.loom + '|' + r.x.hg, v = !by ? fxPicksRs(r.x.date, r.x.loom, r.x.hg, k) : by.has(id) ? k * by.get(id) : null; if (v != null) { o.rs += v; o.n++; } }
  return o;
}
function fxErpmHgCell(R, P, bp, rule) {   // rule (MB15A): on a new page the savings rule's lines for its rupees (pages-looms.js ruleE).
  // bp (WD3): a loom's own period since its beam changeover: the rupees are a day it ran the quality in it (days not priced left out)
  // R: [{x, gain}] of one head group on the day; BM2: P {from, to}, the loom-days of a period, at the period's own folding %
  if (!fxOn()) return null;
  const o = fxErpmRs(R, P); if (!o) return fxRsCell(null);
  let {rs, n, m} = o;
  if (!m) return '0';
  if (!n) return fxRsCell(null);
  if (bp) { const by = fxPerPp(P); rs /= bpDays(bp, R.map((r) => r.x), (y) => by.has(y.date + '|' + y.loom + '|' + y.hg)); }
  const L = rule ? rule(rs) : [], cell = el('span', {}, fxMoney(rs), npRuleN(L), n < m ? el('div', {class: 'note', text: `${n} of ${m} ${P ? 'loom-days' : 'looms'} priced`}) : null);
  return L.length ? sortAs(cell, rs) : cell;
}
// Effective RPM tab (12 Nov 2026): realisation against production. Each loom's realisation at an effective RPM = that
// effective RPM × the loom's run + stop minutes × its panna factor ÷ 39.37 × that loom-day's realisation per pick
// (fcRealAtErpm), so now, benchmark, best and target are worked the same way. There is no typed realisation target: the
// target is the production at the target effective RPM (erpm_target_pct (93%) of the target RPM) × the per-pick realisation (Divyam).
function fxErpmReal(recs) {
  const A = fxAll(); if (!A) return null;
  const out = [];
  for (const r of recs) {
    const x = r.x; if (x.hg === 'Unassigned') continue;
    const o = fxLd(x.date, x.loom, x.hg); if (!o || o.real_pp == null) { out.push({r, gap: true}); continue; }
    const min = (x.run || 0) + (x.stop || 0), f = pf(x.width, x.hg), at = (e) => ok(e) ? fcRealAtErpm(e, min, f, o.real_pp) : null;
    const now = at(x.erpm), after = at(r.after);
    out.push({r, pp: o.real_pp, now, after, bm: at(r.bm), best: at(r.best), tg: at(r.tg), picks: ok(x.erpm) ? x.erpm * min * f / FC_PICKS_PER_INCH : 0, apicks: ok(r.after) ? r.after * min * f / FC_PICKS_PER_INCH : 0});
  }
  return out;
}
function fxErpmRealTiles(recs, kp) {
  const L = fxErpmReal(recs);
  if (!L) return [kp('Realisation after the work', ['…'], '', 'loading the fabric masters')];
  const P = L.filter((y) => !y.gap && ok(y.now)), n = P.reduce((a, y) => a + y.now, 0), a = P.reduce((s, y) => s + (ok(y.after) ? y.after : y.now), 0);
  const np = P.reduce((s, y) => s + y.picks, 0), ap = P.reduce((s, y) => s + (y.apicks || y.picks), 0), gaps = L.length - P.length;
  if (!P.length) return [kp('Realisation after the work', ['—'], '', 'no loom priced on this day')];
  // Round A7: per A-grade folded pick with every pick taken as A grade, as Target realisation per pick: ÷ (picks × (1 − s));
  // Round A10: each loom at its own quality's folding % (its loom-day's s)
  const kOf = (y) => { const o = fxLd(y.r.x.date, y.r.x.loom, y.r.x.hg); return o && ok(o.s) && o.s < 1 ? 1 - o.s : null; }, kok = P.every((y) => kOf(y) != null);
  const nk = kok ? P.reduce((s, y) => s + y.picks * kOf(y), 0) : 0, ak = kok ? P.reduce((s, y) => s + (y.apicks || y.picks) * kOf(y), 0) : 0;
  const ppN = nk > 0 ? n / nk * 100 : null, ppA = ak > 0 ? a / ak * 100 : null;
  if (typeof wkPut === 'function') { wkPut('F3:rs', {rows: P.map((y) => ({after: ok(y.after) ? y.after : y.now})), now: n}); wkPut('F3:pp', ak > 0 ? {after: a, picks: ak} : null); }   // Round J
  return [kp('Realisation after the work', [fxMoney(a)], '', `+${fxMoney(a - n)}${((L) => L.length ? ` a day (${L.join(' · ')})` : '')(npRuleL(a - n, [P[0].r.x.date], (x) => inW(x.width), {own: npOwn()}))} on ${fxMoney(n)} now · ${P.length} priced loom${P.length === 1 ? '' : 's'}${gaps ? `, ${gaps} not priced` : ''}${((F) => F.length ? `, ${new Set(F.map((x) => x.loom)).size} with no reading, left out` : '')(recs && recs[0] ? pfOn([recs[0].x.date]).filter((x) => !recs.some((r) => +r.x.loom === +x.loom)) : [])}`),
    kp('Realisation per pick after the work', [fxPaise(ppA)], 'paise per folded pick', `now ${fxPaise(ppN)}: each loom keeps its own quality's rate, so this moves only as the mix of picks shifts; every pick taken as A grade, after each quality's own folding %`)];
}
// BM chain BM4 (plan section 6): the same over a period: one row a loom × quality (perLoomRows), each figure the rupees of its priced loom-days added,
// each loom-day at its own run + stop minutes and its own realisation per woven pick at the period's folding % (fxPerPp), against today's
// benchmark, best and target for every day. A loom-day not priced is in none of the four and counted (gaps).
function fxErpmRealPer(P, w) {   // w: the loom widths it is of (MB11: one quality's own page has none picked)
  if (!fxAll()) return null;
  const by = fxPerPp({from: P.days[0], to: P.days[P.n - 1]});
  return perRows(P, w).filter((x) => x.hg !== 'Unassigned').map((x) => {
    const o = fcRefSums(x.recs.map((y) => { const pp = by.get(y.date + '|' + y.loom + '|' + y.hg); if (pp == null) return {gap: true};
      const e = erpmRefs(y), min = (y.run || 0) + (y.stop || 0), f = pf(y.width, y.hg), at = (v) => ok(v) ? fcRealAtErpm(v, min, f, pp * 100) : null; return {now: at(y.erpm), bm: at(e.bm), best: at(e.best), tg: at(e.tg)}; }));
    if (x.bp && o.n > 0) { const w = bpDays(x.bp, x.recs, (y) => by.has(y.date + '|' + y.loom + '|' + y.hg)); for (const k of ['now', 'bm', 'best', 'tg']) if (ok(o[k])) o[k] /= w; }   // WD3: rupees a day it ran the quality in the loom's own period
    return {r: {x}, ...o, gap: !(o.n > 0)};
  });
}
let FXER_ALL = false;
// only (MB11): {w, hg}, one quality's looms, on its own page
function fxErpmRealCard(recs, only) {
  const hg = bv('erpm-real') === 'hg', PE = only ? perOf('erpmcmp', !hg, (w) => String(w) === only.w, (l, p) => p.days.length ? beamRecs(D, p).some((x) => x.hg === only.hg) : loomChange(D, l, D.latest).hg === only.hg) : perOf('erpmcmp', !hg), one = PE.one, bp = !!PE.beam, eBar = () => lPerBar('erpmcmp', PE.all, {P: PE, lw: !hg, beamAlso: only ? '' : 'the other comparison cards too, on their Loom-wise view', label: only ? 'Period' : 'Period for the comparison cards', also: only ? '' : 'the three comparison cards on this tab'});
  const L0 = one ? fxErpmReal(recs) : fxErpmRealPer(PE, only ? () => true : undefined), L = L0 && only ? L0.filter((y) => y.r.x.hg === only.hg && String(y.r.x.width) === only.w) : L0, looms = one ? 'loom' : 'loom row', ink = (x) => only || hgfKeep(x).length;
  const title = 'Realisation now vs benchmark, best and target';
  if (!L) return card(title, 'owner only', eBar(), el('p', {class: 'note', text: 'Loading the fabric masters…'}));
  const refOfY = (y) => ok(y.tg) ? y.tg : y.bm;   // sorted on the target, the benchmark where no target RPM is set
  let rows;
  if (!one && !hg) rows = L.filter((y) => !y.gap && ink([y.r.x])).map((y) => ({x: y.r.x, v: y.now, bm: y.bm, best: y.best, tg: y.tg, ref: refOfY(y), ex: ok(refOfY(y)) ? Math.max(0, refOfY(y) - y.now) : 0, sk: ok(refOfY(y)) ? refOfY(y) - y.now : -1e18,
    tip: `Loom ${y.r.x.loom} · ${y.r.x.hg} · ${y.r.x.width} cm · ${bp ? bpRan(y.r.x) : perDaysTxt(y.r.x.n, PE.n)}${y.gaps ? `, ${y.n} of them priced` : ''}: ${bp ? `${fxMoney(y.now)} a day now` : `${fxMoney(y.now)} now (${fxMoney(y.now / y.n)} a day)`} · benchmark ${fxMoney(y.bm)} · best ${fxMoney(y.best)} · target ${fxMoney(y.tg)}`}));
  else if (!hg) rows = L.filter((y) => !y.gap && ok(y.now) && ink([y.r.x])).map((y) => ({x: y.r.x, v: y.now, bm: y.bm, best: y.best, tg: y.tg, ref: refOfY(y), ex: ok(refOfY(y)) ? Math.max(0, refOfY(y) - y.now) : 0, sk: ok(refOfY(y)) ? refOfY(y) - y.now : -1e18,
    tip: `Loom ${y.r.x.loom} · ${y.r.x.hg} · ${y.r.x.width} cm: ${fxMoney(y.now)} now · benchmark ${fxMoney(y.bm)} · best ${fxMoney(y.best)} · target ${fxMoney(y.tg)} · ${fxPaise(y.pp)} paise of realisation per woven pick (after the folding shortage)`}));
  else {
    const by = new Map();
    for (const y of L) { if (y.gap || !ok(y.now)) continue; const k = key(y.r.x.width, y.r.x.hg); if (!by.has(k)) by.set(k, []); by.get(k).push(y); }
    const mean = (Y, f) => { if (!one) { const V = Y.filter((y) => ok(f(y))), n = V.reduce((a, y) => a + y.n, 0); return n ? V.reduce((a, y) => a + f(y), 0) / n : null; }   // BM4: rupees added ÷ loom-days added
      const v = Y.map(f).filter(ok); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const nOf = (Y) => one ? Y.length : Y.reduce((a, y) => a + y.n, 0);
    rows = [...by.values()].map((Y) => {
      const x0 = Y[0].r.x, v = mean(Y, (y) => y.now), bm = mean(Y, (y) => y.bm), best = mean(Y, (y) => y.best), tg = mean(Y, (y) => y.tg), ref = ok(tg) ? tg : bm;
      return {label: `${x0.hg} · ${x0.width}`, v, bm, best, tg, ref, ex: ok(ref) ? Math.max(0, ref - v) : 0, sk: ok(ref) ? ref - v : -1e18, open: () => openHg(x0.hg, x0.width, D.latest),
        tip: `${x0.hg}, ${x0.width} cm, per loom-day over ${nOf(Y)} priced loom${one ? '' : '-day'}${nOf(Y) === 1 ? '' : 's'}: ${fxMoney(v)} now · benchmark ${fxMoney(bm)} · best ${fxMoney(best)} · target ${fxMoney(tg)}`};
    });
  }
  rows.sort((a, b) => b.sk - a.sk || (a.x ? a.x.loom - b.x.loom : a.label.localeCompare(b.label)));
  const top = Math.max(1, ...rows.map((r) => Math.max(r.v || 0, r.bm || 0, r.best || 0, r.tg || 0))), [, , ticks] = niceRange(0, top), every = ticks.length > 1 ? ticks[1] - ticks[0] : top;
  // MB15A: on a new page what the looms are short of it in all, by the savings rule (worked loom by loom, in either view)
  const sh = !npIs() ? [] : L.filter((y) => !y.gap && ok(y.now) && ok(refOfY(y)) && refOfY(y) - y.now > 0.5 && (hg || ink([y.r.x]))), shV = sh.reduce((a, y) => a + refOfY(y) - y.now, 0), shF = !only && !hg && hgf(), shK = (x) => only ? x.hg === only.hg && String(x.width) === only.w : inW(x.width) && (!shF || hgfIn(x, hgf()));
  const shO = {own: only ? 'its own picks' : shF ? 'their own picks' : npOwn()}, shL = !sh.length ? [] : bp ? npRuleL(shV, PE.days, shK, {...shO, P: {k: 'beam', T: D.latest, days: PE.days, w: null, each: true, by: new Map([...PE.beam.by].filter(([, p]) => p.days.length).map(([l, p]) => [l, {loom: l, days: p.days, w: p.w, bp: p}]))}}) : npRulePer(shV, PE.days, shK, shO);
  const shT = shL.length ? el('p', {class: 'note svall'}, 'Short of the target (the benchmark where no target is set) in all: ', el('b', {text: fxMoney(shV)}), ` ${bp ? 'a day it ran' : one ? 'in the day' : 'in the period'} · ${shL.join(' · ')}`) : null;
  const noTg = rows.filter((r) => !ok(r.tg)).length, gaps = L.filter((y) => y.gap).length, gLd = one ? 0 : L.reduce((a, y) => a + y.gaps, 0);
  return card(`${title}, ${hg ? 'by head group' : 'by loom'}`, `${one ? dfmt(D.latest) : bp ? PE.span : `${PE.span} · ${PE.n} day${PE.n === 1 ? '' : 's'}`} · ₹ of realisation ${bp ? 'a day it ran' : one ? 'in the day' : hg ? 'in an average loom-day of the period' : 'in the period'} at each effective RPM · in the Sorting basis order`,
    eBar(), el('div', {class: 'toolbar'}, bvSeg('erpm-real'), only ? null : hgfBar(L.map((y) => y.r.x), {hgView: hg})),
    // Round L1: the head group filter (loom-wise only)
    // audit 20 Dec 2026: with the head group filter on, looms that ran it but are not priced are named as that (it said "No loom ran …")
    !hg && !rows.length && hgf() && !only ? hgfEmpty(hgfKeep(L, (y) => y.r.x).length ? (n) => `No loom on ${n} is priced ${one ? `on ${dfmt(D.latest)}` : `between ${PE.span}`} (see Coverage on the Realisation tab)` : one ? null : (n) => `No loom ran ${n} between ${PE.span}`) : rows.length ? refBars(rows, {limit: hg || FXER_ALL ? 0 : 25, step: every / 2, labelEvery: every, axis: `₹ realisation ${hg ? 'per loom-day' : bp ? 'a day it ran' : one ? 'in the day' : 'in the period'} (sale value less yarn)`, axisShort: '₹ realisation', aria: `Realisation ${hg ? 'by head group' : 'per loom'}: now against benchmark, best and target`, dec: 0, exSign: '−', fmt: (v) => Math.round(v).toLocaleString('en-IN'), tick: (v) => v >= 1000 ? (v / 1000).toLocaleString('en-IN') + 'k' : String(v),
      gapId: hg ? 'real-hg' : 'real-loom', refDefault: 'tg', refName: 'target', unit: 'rupees', legend: chartLegend('realisation', '−n after the value = rupees short of the target (the benchmark where no target is set)')})
      : only && !L.length ? el('div', {class: 'empty', text: `No loom ran it at least ${MIN_RUN()} minutes ${one ? `on ${dfmt(D.latest)}` : bp ? 'since its own beam changeover' : 'on the days picked'}. Next: pick another period above.`})
      : el('div', {class: 'empty', text: one ? 'No loom with a head group is priced on this day. Next: see Coverage on the Realisation tab.' : `No loom with a head group is priced on the days picked (${PE.span}). Next: pick another period above, or see Coverage on the Realisation tab.`}),
    shT, !hg && rows.length > 25 ? el('button', {class: 'link', type: 'button', text: FXER_ALL ? 'Show the first 25' : `Show all ${rows.length} ${one ? 'looms' : 'loom rows'}`, onclick: () => { FXER_ALL = !FXER_ALL; render(); }}) : null,
    el('p', {class: 'note', text: `Each figure is production × realisation per pick: the effective RPM (now, benchmark, best, or target = ${f0(erpmTgt() * 100)}% of the target RPM) × the loom's run + stop minutes on ${one ? 'the day' : 'each day'} × its panna factor, on the costing basis, × that loom-day's realisation per pick (As sold, the Realisation tab)${one ? '' : bp ? ', for a day it ran the quality since its own beam changeover (days not priced left out)' : hg ? '' : ', added over the days; one row a loom and quality, "3/7" = the days it ran that quality, so a loom with fewer days has a shorter bar (point at it for its figure a day)'}. ${one ? '' : `Every day is set against today's benchmark, best and target, at each quality's own folding % for the period; loom-days under ${MIN_RUN()} minutes are left out. `}There is no separate realisation target. ${hg ? 'Head-group-wise is the average per priced loom-day. ' : ''}${noTg ? `${noTg} ${hg ? 'head group' : looms}${noTg === 1 ? ' has' : 's have'} no target RPM, so ${noTg === 1 ? 'it is' : 'they are'} sorted on the benchmark. ` : ''}${one ? (gaps ? `${gaps} loom${gaps === 1 ? ' is' : 's are'} not priced and left out.` : '') : gLd ? `${gLd} loom-day${gLd === 1 ? ' is' : 's are'} not priced and left out of all four figures. Next: see Coverage on the Realisation tab.` : ''}`}),
    bp ? perBeamNote(PE.beam) : null, one || bp || only ? null : fxMixNote({from: PE.days[0], to: PE.days[PE.n - 1], span: PE.span}));
}
function fxMixNote(date) {   // BM4: a day (under the tab's first card), or a period {from, to, span} (under Realisation now vs benchmark, best and target)
  if (!fxOn()) return null;
  const per = typeof date === 'object' ? date : null, rows = per ? fxPerRows(per) : fxDayRows(date);
  if (!rows) return el('p', {class: 'note', text: 'Loading the fabric masters…'});
  const best = fcBestByWidth(rows.filter((r) => inW(r.width)), (r) => r.fabric);
  const parts = Object.entries(best).map(([w, b]) => `${w} cm: ${fxName(b.key)} at ${fxMoney(b.value)} a loom a day ${b.by === 'profit' ? 'profit (loom cost)' : 'realisation (no loom cost profit on this width)'}`);   // Round A4
  if (per) return el('div', {}, el('p', {class: 'note'}, el('b', {text: 'Best product per loom type, '}), `${per.span}: `, parts.length ? parts.join(' · ') : 'nothing priced in the period (see Coverage on the Realisation tab, or pick another period above)', `. The highest profit a loom a day on the loom cost basis${fxBOn()} over the priced loom-days of the period on that width; where none has a loom cost profit, the highest realisation a loom a day.${npIs() ? '' : ` The note under the tab's first card stays on ${dfmt(D.latest)}.`}`), fxBestBars(rows));
  const mix = {};
  for (const x of latestRecs()) { if (x.hg === 'Unassigned') continue; const k = x.width + ' cm'; mix[k] = mix[k] || {}; mix[k][x.hg] = (mix[k][x.hg] || 0) + 1; }
  const mixTxt = Object.entries(mix).map(([w, m]) => `${w}: ` + Object.entries(m).sort((a, b) => b[1] - a[1]).map(([hg, n]) => `${n} on ${hg}`).join(', ')).join(' · ');
  const note = el('p', {class: 'note'}, el('b', {text: 'Best product per loom type: '}), parts.length ? parts.join(' · ') : 'nothing priced on this day (see Coverage on the Realisation tab, or pick another day on the date chip)', '. ', el('b', {text: 'Mix now: '}), mixTxt || '—', `. The best product is the one with the highest profit a loom a day on the loom cost basis${fxBOn()} among the loom-days priced on that width (As sold, By loom / By head group on the Realisation tab); where none has a loom cost profit, the highest realisation a loom a day.`);
  return el('div', {}, note, fxBestBars(rows));
}
// Round C3 (audit #46): under the note, for each width, every priced product's profit a loom a day (loom cost basis, on the
// chosen basis) as ranked bars either side of 0, the best product first and named; a width with no loom cost profit draws
// realisation a loom a day (no basis word); a product with no loom cost profit there is named, not drawn. Owner only (fxOn).
function fxBestBars(rows) {
  const R = fcWidthRank(rows.filter((r) => inW(r.width)), (r) => r.fabric), ws = Object.keys(R).sort();
  if (!ws.length) return null;
  return el('div', {class: 'stack bestbars'}, ws.map((w) => {
    const o = R[w], pr = o.by === 'profit';
    return el('div', {}, el('div', {class: 'note', text: `${w} cm · ${pr ? `profit (loom cost) a loom a day${fxBOn()}` : 'realisation a loom a day (no product on this width has a loom cost profit)'}`}),
      o.rows.length ? signedBars(o.rows.map((g) => ({label: `${fxName(g.key)}${g.key === o.best ? ' (best)' : ''}`, v: g.v, ld: g.loomdays, text: fxMoney(g.v), color: pr ? (g.v < 0 ? 'var(--bad)' : 'var(--good)') : 'var(--muted-2)',
        title: `${fxName(g.key)}, ${w} cm: ${fxMoney(g.v)} a loom a day ${pr ? 'profit (loom cost)' : 'realisation'} over ${g.loomdays} loom-day${g.loomdays === 1 ? '' : 's'}`})),
        {aria: `Products on ${w} cm looms, ${pr ? 'profit' : 'realisation'} a loom a day`, fmt: fxMoney, axis: `₹ a loom a day, ${pr ? 'profit (loom cost)' : 'realisation'}`, labelW: 170, sortId: 'best-prod:' + w, nameLabel: 'Product', sortLabel: pr ? 'Profit a loom a day' : 'Realisation a loom a day', sortDir: 'd',
          sortBases: [{v: 'ld', label: 'Loom-days', get: (r) => r.ld}]}) : null,
      o.none.length ? el('p', {class: 'note', text: `No loom cost profit, not drawn: ${o.none.map(fxName).join(', ')}. Next: see Coverage on the Realisation tab.`}) : null,
      fxGuessLine(rows.filter((r) => String(r.width) === String(w)), 'Some products\' figures'));   // Round GL2
  }));
}
// Stops tab (CQ chain CQ3; it was Utilisation's idle hours, R2): what a woven pick of a loom makes on a quality on a day, paise (As sold, after the folding
// shortage): the loom-day's own, else the loom's latest priced day on that quality before it. (loom, quality, day) → paise, or null (not priced: a gap, never ₹0);
// null altogether with the analysis off or while the masters load. The rupees of a stop = its minutes × the loom's picks a minute × this.
function fxPace() {
  if (!fxOn()) return null;
  const A = fxAll(); if (!A) return null;
  if (!A.pace) { A.pace = new Map(); for (const [k, o] of A.byKey) { if (o.real_pp == null) continue; const [d, l, ...h] = k.split('|'), q = l + '|' + h.join('|'); if (!A.pace.has(q)) A.pace.set(q, []); A.pace.get(q).push([d, o.real_pp]); } for (const v of A.pace.values()) v.sort((a, b) => b[0].localeCompare(a[0])); }
  return (loom, hg, date) => { const x = (A.pace.get(loom + '|' + hg) || []).find((r) => r[0] <= date); return x ? x[1] : null; };
}
// Warp breaks tab (R2; Round W, 17 Nov 2026): a bad beam has a price. Since Round W it is the warp-stop minutes of each
// beam's loom-days (the report's "Warp (min)"), not every stop: × the loom's RPM = picks lost to warp stops, valued at that
// loom-day's realisation per pick (fcBeamWarpLoss). A loom-day with no warp minutes is a gap, shown in "Days counted". BM chain BM4 (beam balance
// design 5.7): the warp minutes inside a beam stop are out of it (beamWarpNet): Realisation lost to beam stops counts them.
const fxWarpLd = (x) => { const o = fxLd(x.date, x.loom, x.hg); return {warp_min: beamWarpNet(D, x).min, rpm: x.rpm, pf: pf(x.width, x.hg), realPp: o && o.real_pp != null ? o.real_pp : null}; };
// B chain WT (design 1.4): Round W's realisation lost on warp stops, summed over any loom-days (By warp type's rows by type
// and by yarn); the formula unchanged (fcBeamWarpLoss). Owner, analysis on; null otherwise or while the masters load.
function fxWarpLoss(recs) {
  if (!fxOn() || !fxAll()) return null;
  const X = (recs || []).map(fxWarpLd), L = fcBeamWarpLoss(X); return {...L, cov: L.picks > 0 ? fcBeamWarpLoss(X.filter((x) => x.realPp != null)).picks / L.picks : 1};   // cov: the part of the picks lost that has a price
}
function fxBeamTable(beams, recs) {
  if (!fxOn()) return null;
  if (!fxAll()) return el('p', {class: 'note', text: 'Realisation lost on each beam: loading the fabric masters…'});
  const rows = beams.map((b) => {
    const L = b.recs;   // BM3: the beam's own loom-days (beamOfRec), not its number's
    const r = fcBeamWarpLoss(L.map(fxWarpLd));
    const t = Array.isArray(D.warp_links) && L.length ? wtOf(L.slice().sort((a, c) => a.date.localeCompare(c.date)).pop()) : null;   // B chain WT: the beam's warp type now
    return {b, ...r, wt: t};
  }).sort((a, c) => (c.rs ?? -1) - (a.rs ?? -1) || (c.min ?? -1) - (a.min ?? -1));
  const wtOn = Array.isArray(D.warp_links), wtT = (r) => !r.wt ? '—' : wtName(r.wt.type);
  if (typeof wkPut === 'function') { const r = rows.find((y) => y.rs != null);   // Round J: the beam that lost the most
    wkPut('I3', r ? {beam: r.b.beam, days: r.b.recs.map(fxWarpLd)} : null); }
  // MB15A: on a new page the savings rule's lines, over the beam's own priced days (one loom's, so no rupees a loom)
  const rl = (r) => { if (!(r.rs > 0)) return []; const L = r.b.recs.filter((x) => { const y = fxWarpLd(x); return y.warp_min != null && y.warp_min >= 0 && y.realPp != null; }), w = savBaseLoom(D, {each: true, days: []}, L).w, N = w > 0 ? npRuleOwn(r.rs / w, L) : []; return N.length ? [`${npRs(r.rs / w)} a day over ${L.length} day${L.length === 1 ? '' : 's'}`, ...N] : []; };
  const rsC = (r) => r.rs != null ? ((N) => N.length ? sortAs(el('span', {}, el('b', {text: fxMoney(r.rs)}), npRuleN(N)), r.rs) : el('b', {text: fxMoney(r.rs)}))(rl(r)) : el('span', {class: 'pill muted', text: r.timed ? 'not priced' : 'no warp minutes yet'});
  const dc = (r) => el('span', {class: r.timed < r.days || r.priced < r.timed ? 'pill warn' : 'note', style: 'white-space:normal', text: `${r.timed} of ${r.days} days with warp minutes · ${r.priced} priced`});
  const hrs = (r) => r.min == null ? '—' : f1(r.min / 60), lk = (r) => r.picks == null ? '—' : fxLakh(r.picks);
  // On a phone (below 560 px) one block per beam carrying the column names, so nothing scrolls sideways (Round W).
  // 18 Nov 2026: the phone blocks carry the same Sorting basis as the table's columns (Realisation lost, highest first, by default)
  const body = window.matchMedia('(max-width: 560px)').matches
    ? sortableChart('beam-loss-phone', rows, [{v: 'beam', label: 'Beam', get: (r) => r.b.beam, d: 'a'}, {v: 'loom', label: 'Loom', get: (r) => r.b.loom, d: 'a'},
      {v: 'min', label: 'Warp stops', get: (r) => r.min}, {v: 'picks', label: 'Picks lost on warp stops', get: (r) => r.picks}, {v: 'rs', label: 'Realisation lost', get: (r) => r.rs},
      {v: 'days', label: 'Days counted', get: (r) => r.timed}], (RR) => el('div', {class: 'beamlist'}, RR.map((r) => el('div', {style: 'padding:10px 0;border-top:1px solid var(--line, #ddd)'},
        el('div', {}, el('strong', {text: 'Beam ' + r.b.beam}), ' · ', loomLink(r.b.loom, r.b.last, 'Loom ' + r.b.loom)),
        el('div', {class: 'note', text: `${r.b.hg} · ${r.b.width} cm · ${brkSay(r.b.rate, r.b.warp, r.b.k, 'breaks a day')}${wtOn ? ' · ' + wtT(r) : ''}`}),
        el('div', {}, 'Realisation lost: ', rsC(r)),
        el('div', {text: `Warp stops: ${hrs(r)} h · Picks lost on warp stops: ${lk(r)} lakh`}),
        el('div', {}, 'Days counted: ', dc(r))))), {b: 'rs', d: 'd'})
    : wtOn ? table(['Beam', 'Loom', 'Warp type', ['Warp stops', 'h on this beam'], ['Picks lost on warp stops', 'lakh'], ['Realisation lost', '₹'], 'Days counted'],
      rows.map((r) => [r.b.beam, el('span', {}, loomLink(r.b.loom, r.b.last, 'Loom ' + r.b.loom, null, {beside: true}), el('div', {class: 'note', text: `${r.b.hg} · ${r.b.width} cm · ${brkF(r.b.rate, r.b.k)} breaks a day · ${brkSm(r.b.rate, r.b.warp)}`})),
        el('span', {title: r.wt && r.wt.type !== 'unknown' ? r.wt.yarn_name : r.wt ? wtWhy(r.wt.why) : ''}, wtT(r)), hrs(r), lk(r), rsC(r), dc(r)]), [3, 4, 5])
    : table(['Beam', 'Loom', ['Warp stops', 'h on this beam'], ['Picks lost on warp stops', 'lakh'], ['Realisation lost', '₹'], 'Days counted'],
      rows.map((r) => [r.b.beam, el('span', {}, loomLink(r.b.loom, r.b.last, 'Loom ' + r.b.loom, null, {beside: true}), el('div', {class: 'note', text: `${r.b.hg} · ${r.b.width} cm · ${brkF(r.b.rate, r.b.k)} breaks a day · ${brkSm(r.b.rate, r.b.warp)}`})),
        hrs(r), lk(r), rsC(r), dc(r)]), [2, 3, 4]);
  return el('div', {}, el('h3', {text: 'Realisation lost on each beam'}), body,
    el('p', {class: 'note', text: 'Warp stops are the report\'s "Warp (min)": the minutes each loom stood on warp breaks on this beam\'s loom-days. Picks lost on warp stops = those minutes × the loom\'s RPM, and Realisation lost values them at that loom-day\'s realisation per pick (As sold, from the Realisation tab). Weft and other stops are not charged to the beam. A day without warp minutes is left out and shown in Days counted, never counted as 0; "—" means no day of the beam has warp minutes yet.'}),
    el('p', {class: 'note', text: '"no warp minutes yet": days stored before 17 Nov are read again from the plant files over the next daily runs (every hour, 10:40 to 16:40 IST); if it stays a day later, that shift\'s file has no warp minutes, so ask the plant for the full Toyota report. "not priced": the beam\'s days have no realisation price; see Coverage on the Realisation tab for what to link or approve. Read the table with the break rate: a beam high on both is the one to send back to warping first.'}),
    beamHours(D).ok ? el('p', {class: 'note', text: 'Warp minutes inside a beam stop (a beam fall or a change, from the day the beam files start) are not counted here: Realisation lost to beam stops on the Realisation tab counts them, so no minute is in both.'}) : null);
}
// Benchmarks (R2): what each benchmark gap is worth for that quality on that day, in rupees: a picks gap (RPM, effective
// RPM, efficiency) × the realisation per pick of the subject on the day (the head group's priced looms, or the one loom);
// an air gap (CFM, air per 1,000 picks) × the compressor's rupees per ft³ that day. Rows that have no gap say so.
function fxGapWorth(w, hg, A, date, loom) {
  if (!fxOn() || !A) return null;
  if (!fxAll()) return {loading: true};
  const b = bench(w, hg) || {}, c = typeof compDay === 'function' ? compDay(date) : null;
  const pp = loom != null ? (fxLd(date, loom, hg) || {}).real_pp : (fxHgPp(date, w, hg) || {}).real_pp;
  const f = pf(w, hg) / FC_PICKS_PER_INCH, rsPicks = (p) => pp == null ? null : p * f * pp / 100;
  const cell = (gap, rs, unit) => gap == null ? '—' : gap <= 1e-9 ? el('span', {class: 'note', text: 'no gap'}) : rs == null ? el('span', {class: 'pill muted', text: unit === 'air' ? 'no compressor reading' : 'not priced'}) : ((L) => L.length ? npRuleCell(rs, fxMoney(rs), L) : fxMoney(rs))(npRuleL(rs, [date], (x) => String(x.width) === String(w) && x.hg === hg && (loom == null || +x.loom === +loom), {one: loom != null}));   // MB15A: the savings rule's lines on a new page
  const out = {};
  out.rpm = ok(b.rpm) && ok(A.rpm) ? cell(b.rpm - A.rpm, rsPicks(Math.max(0, b.rpm - A.rpm) * A.run)) : '—';
  out.erpm = ok(b.erpm) && ok(A.erpm) ? cell(b.erpm - A.erpm, rsPicks(Math.max(0, b.erpm - A.erpm) * (A.run + A.stop))) : '—';
  const effMin = Math.max(0, EFF_BAD() / 100 * (A.run + A.stop) - A.run);
  out.eff = ok(A.eff) ? cell(A.eff < EFF_BAD() ? effMin : 0, rsPicks(effMin * A.rpm)) : '—';
  const cfmB = cfmOf(b.apk, w, hg, A.rpm);
  out.cfm = ok(cfmB) && ok(A.cfm) ? cell(A.cfm - cfmB, c ? Math.max(0, A.cfm - cfmB) * A.run * c.sRsFt3 : null, 'air') : '—';
  out.apk = ok(b.apk) && ok(A.apk) ? cell(A.apk - b.apk, c ? Math.max(0, A.apk - b.apk) * A.fpicks / 1000 * c.sRsFt3 : null, 'air') : '—';
  out.note = `Gap worth: a picks gap × ${pp == null ? 'the realisation per woven pick (not priced here)' : fxPaise(pp) + ' paise of realisation per woven pick, after the folding shortage'} on ${dfmt(date)} (As sold); an air gap × ${c ? '₹' + pn(c.sRsFt3 * 1000, 2) + ' per 1,000 ft³ of air saved (the energy rate on the CFM tab, at the compressor\'s ₹ a unit) on ' + dfmt(c.date) : 'the compressor\'s rupees per ft³ (no reading yet)'}. For the day's run time; pressure is floor-wide and has no figure of its own.`;
  return out;
}
// Targets tab (R2; 12 Nov 2026: the realisation target is worked out from the target RPM, not typed): realisation now against
// that target per head group and width, and a target product mix (looms per head group) per width. Owner only; saved to fm_settings 'realisation_targets' through fm_set_realisation_targets
// (migration 0011), never to the targets table the plant view reads. "Now" is the month to date, As sold.
// The target mix is saved under the primary's Style-map name and shown under the head group's name (12 Nov 2026, hgCollapse).
const fxRT = () => {
  const R = (fxSet.realisation_targets && typeof fxSet.realisation_targets === 'object') ? fxSet.realisation_targets : {ld: {}, mix: {}};
  const mix = {};
  for (const [w, m] of Object.entries(R.mix || {})) mix[w] = hgCollapse(w, m)[0];
  return Object.assign({}, R, {mix, ld: R.ld || {}});
};
const fxRTSaved = (mix) => {   // shown names back to the primaries' Style-map names
  const out = {};
  for (const [w, m] of Object.entries(mix || {})) { out[w] = {}; for (const [h, n] of Object.entries(m)) out[w][hgRootOf(w, h)] = n; }
  return out;
};
function fxTargetsCard() {
  if (!fxOn() || !fxIsAdmin()) return null;   // N4: on Targets, the Admin's alone
  const A = fxAll();
  if (!A) return card('Realisation targets', 'owner only', el('p', {class: 'note', text: 'Loading the fabric masters…'}));
  const RT = fxRT(), ld = RT.ld || {}, mix = RT.mix || {};
  if (typeof wkPut === 'function') wkPut('K14', null);
  const latest = D.latest, ym = latest.slice(0, 7);
  const M = A.rows.filter((r) => r.date.slice(0, 7) === ym && r.date <= latest), mDays = (D.complete_days || []).filter((d) => d.slice(0, 7) === ym && d <= latest);
  const ks = new Map();
  for (const b of D.benchmarks || []) if (inW(b.width)) ks.set(key(b.width, b.hg), {w: String(b.width), hg: b.hg});
  for (const x of D.loomdays || []) if (inW(x.width) && x.hg !== 'Unassigned') ks.set(key(x.width, x.hg), {w: String(x.width), hg: x.hg});
  for (const k of Object.keys(ld)) { const [w, ...h] = k.split('|'); if (inW(w)) ks.set(key(w, h.join('|')), {w, hg: h.join('|')}); }
  const list = [...ks.values()].sort((a, b) => a.w.localeCompare(b.w) || a.hg.localeCompare(b.hg));
  const now = new Map();
  for (const x of latestRecs()) { const k = key(x.width, x.hg); now.set(k, (now.get(k) || 0) + 1); }
  const inputs = {};
  const rows = list.map(({w, hg}) => {
    const k = key(w, hg), T = fcSum(M.filter((r) => r.width === w && r.hg === hg));
    const Rk = M.filter((r) => r.width === w && r.hg === hg), tg = fxTargetLd(Rk, w, hg), curMix = (mix[w] || {})[hg];   // 12 Nov 2026: the target is worked out, not typed
    const inMix = el('input', {type: 'number', step: '1', min: '0', inputmode: 'numeric', 'aria-label': `Target looms for ${hg} ${w} cm`, value: ok(curMix) ? String(curMix) : null, style: 'width:80px'});
    inputs[k] = {w, hg, inMix};
    const gap = tg && T.priced_ld ? T.real_ld - tg.ld : null;
    // A quality short of its target has the savings rule's lines (Divyam, 28 Dec 2026: "Yes"): the gap of its priced loom-days is what all its looms earn less a day; the rupees a loom are the figure itself
    const gd = gap < -0.5 ? -gap * T.priced_ld / npDaysP(mDays).w : null, gl = gd ? npRuleL(gd, mDays, (x) => String(x.width) === w && x.hg === hg, {one: true, tab: true}) : [];   // Round RT: the card is on its own tab again, and keeps the lines
    if (typeof wkPut === 'function' && gap != null && !WKD.K14) wkPut('K14', {hg, real: T.real, ld: T.priced_ld, now: T.real_ld, tgt: tg.ld});   // Round J: the first head group with both
    return [el('span', {}, hgLink(hg, w, latest), el('div', {class: 'note', text: w + ' cm'})),
      T.priced_ld ? sortAs(el('span', {}, fxMoney(T.real_ld), el('div', {class: 'note', text: `${T.priced_ld} priced loom-days · profit (loom cost) ${(() => { const t = fcSum(Rk, false); return t.lc_ld ? fxMoney(t.profit_lc_ld) + ' a loom a day' : 'none yet (no costing day or CFM reading; see Coverage on the Realisation tab)'; })()}`})), T.real_ld) : el('span', {class: 'pill muted', text: 'not priced'}),
      tg ? sortAs(el('span', {}, fxMoney(tg.ld), el('div', {class: 'note', text: `at ${f0(tg.erpm)} effective RPM`})), tg.ld) : sortAs(el('span', {class: 'note', text: T.priced_ld ? 'no target RPM' : '—'}), null), gap == null ? '—' : npRuleCell(gap, el('span', {class: gap >= 0 ? 'up-good' : 'up-bad', text: `${gap >= 0 ? '+' : '−'}${fxMoney(Math.abs(gap))}`}), gl.length ? [`${npRs(gd)} a day for all its looms`, ...gl] : []),
      String(now.get(k) || 0), inMix];
  });
  const msg = el('span', {class: 'meta'});
  const save = el('button', {type: 'button', class: 'primary', text: 'Save target mix', onclick: async () => {
    const out = {ld: Object.assign({}, ld), mix: JSON.parse(JSON.stringify(mix))};
    for (const [k, o] of Object.entries(inputs)) {
      const b = o.inMix.value.trim();
      out.mix[o.w] = out.mix[o.w] || {};
      if (b === '') delete out.mix[o.w][o.hg]; else { const n = Math.round(Number(b)); if (!(n >= 0)) { msg.className = 'err'; msg.textContent = `${o.hg}: looms must be a whole number, zero or more.`; return; } out.mix[o.w][o.hg] = n; }
      if (!Object.keys(out.mix[o.w]).length) delete out.mix[o.w];
    }
    save.disabled = true; msg.className = 'meta'; msg.textContent = 'Saving…';
    out.mix = fxRTSaved(out.mix);
    try { await fxRpc('fm_set_realisation_targets', {p_value: out}); await fxSettings(); msg.className = 'saved'; msg.textContent = 'Saved. Applies straight away.'; setTimeout(render, 600); }
    catch (e) { msg.className = 'err'; msg.textContent = saveFail(e, 'save', 'Save'); }
    save.disabled = false;
  }});
  const mixTot = (w) => Object.values(mix[w] || {}).reduce((a, n) => a + n, 0), loomsW = (w) => Object.keys(D.machine || {}).filter((l) => String(D.machine[l].width) === w).length;
  const mixNote = ['190', '280'].filter((w) => inW(w)).map((w) => `${w} cm: ${mixTot(w)} loom${mixTot(w) === 1 ? '' : 's'} in the target mix of ${loomsW(w)}`).join(' · ');
  return card('Realisation targets', `owner only · ₹ per loom per day, As sold · "now" is ${monthName(latest)} to date · the target is worked out from the target RPM`,
    table(['Head group', ['Now', '₹ realisation per loom per day'], ['Target', '₹ per loom per day at target'], ['Now vs target', '₹'], ['Looms now', dfmt(latest)], ['Target looms', 'product mix']], rows, [1, 2, 3, 4]),
    el('div', {class: 'toolbar', style: 'margin-top:10px'}, save, msg, el('span', {class: 'note', text: mixNote})),
    el('p', {class: 'note', text: 'Realisation per loom per day = the month\'s realisation (sale value at prevailing rate less standard yarn cost) ÷ the priced loom-days it came from. There is no typed realisation target: the target is the production at the target effective RPM (' + f0(erpmTgt() * 100) + '% of the target RPM set above) over each loom-day\'s run + stop minutes × that loom-day\'s realisation per pick, averaged over the month\'s priced loom-days; set a target RPM to get one. The target product mix is how many looms of each width you want on each head group; "Looms now" is the latest day. Saved to the fabric masters\' settings (only you can read them), not to the Config Sheet.'}));
}
// Loom dashboard (R2, "Each day's realisation"): one realisation line per loom-day in the day detail (the day shown and the two before it).
function fxLoomLines(loom, days, recs) {
  if (!fxOn()) return null;
  const A = fxAll();
  if (!A) return el('p', {class: 'note', text: 'Realisation: loading the fabric masters…'});
  const rows = [];
  for (const d of days) {
    const R = recs.filter((x) => x.date === d), hgs = [...new Set(R.map((x) => x.hg))];
    if (!hgs.length) continue;
    for (const hg of hgs) {
      const o = A.byKey.get(d + '|' + loom + '|' + hg);
      rows.push([dfmt(d), hgLink(hg, (R[0] || {}).width, d), o ? fxLakh(o.picks) : '—',
        o && o.priced ? fxMoney(o.sale) : '—', o && o.priced ? el('span', {}, fxMoney(o.real), o.gp > 0 ? fxGuessTag({guessed: o.gp / o.priced, guess_ld: 1}) : null, el('div', {class: 'note', text: ok(o.real_fp) ? `${fxPaise(o.real_fp)} paise per folded pick` : 'per folded pick: costing not in yet'})) : '—',
        o && o.profit_lc != null ? el('span', {}, fxMoney(o.profit_lc), el('div', {class: 'note', text: ok(o.profit_lc_pp) ? `${fxPaise(o.profit_lc_pp)} paise per folded pick` : 'per folded pick: costing not in yet'})) : (o && o.priced ? el('span', {class: 'note', text: `${o.lc_gap || 'no costing day'}. Next: ${fxLcNext(o.lc_gap || 'no costing day')}`}) : '—'),   // Round A4: loom cost basis
        !o ? el('span', {class: 'pill muted', text: 'not in the analysis'}) : o.priced ? (o.gaps.length ? el('span', {class: 'pill warn', text: 'partly: ' + o.gaps[0]}) : '') : el('span', {class: 'pill warn', text: o.gaps[0] || 'not priced', style: 'white-space:normal'})]);
    }
  }
  return el('div', {}, el('h3', {text: 'Realisation'}), fxLoomSpark(loom, days.slice().sort().pop()), el('p', {class: 'note', text: `Sale value at prevailing rate, realisation and profit (loom cost basis${fxBName() ? `, costs on ${fxBName()}` : ''}) per loom-day, As sold, from the Realisation tab.`}),
    rows.length ? table(['Date', 'Head group', ['Picks', 'lakh'], ['Sale', '₹'], ['Realisation', '₹'], ['Profit (loom cost)', '₹'], 'Gap'], rows, [2, 3, 4, 5]) : el('p', {class: 'empty', text: 'No loom-day in the analysis for these days.'}));
}
// Round C (Divyam, 17 Nov 2026): 7-day realisation lines. Realisation per pick (paise, As sold) for the last 7 days that have
// loom data, up to the day shown; a day with nothing priced is a gap in the line, never 0. The sidebar's is the whole floor
// (both widths), beside Realisation; the loom dashboard's is that loom. Owner with the analysis on only.
const fxLast7 = (end) => fxDays().filter((d) => d <= end).slice(-7);
function fxSparkTitle(label, S) {
  return `${label}, paise per folded pick (As sold): ` + S.map((p) => `${dfmt(p.date)} ${p.real_fp == null ? (p.nofold ? '— costing not in yet' : '— not priced') : fxPaise(p.real_fp) + (p.coverage < 1 - 1e-9 ? ` (${fxPct(p.coverage)} of picks priced)` : '')}`).join(' · ');
}
function fxNavSpark() {
  for (const a of document.querySelectorAll('#sbnav .sb-item[data-tab="realisation"],#sbnav .sb-item[data-tab="money"]')) {   // MB13B: beside Money in the new menu
    let box = a.querySelector('.sb-spark'), sub = a.querySelector('.sb-sub');
    if (!box) { box = el('span', {class: 'sb-spark'}); const bd = a.querySelector('.badge'); a.insertBefore(box, bd || null); }
    if (!sub) { const lab = a.querySelector('span:not(.badge):not(.sb-spark)'); sub = el('small', {class: 'sb-sub'}); if (lab) { lab.classList.add('sb-lab'); lab.append(sub); } }
    const A = fxOn() && D ? fxAll() : null;
    const L7 = A ? fxLast7(D.latest) : [], AR = L7.length ? fxAllAt(L7[0], L7.at(-1)) : null;   // Round A7: the 7 days at their own s
    const S = AR ? fcRealSeries(AR, L7) : [], last = [...S].reverse().find((p) => p.real_fp != null);
    const show = S.filter((p) => p.real_fp != null).length >= 2;
    box.hidden = sub.hidden = !show; a.classList.toggle('sb-two', show);
    box.replaceChildren(...(show ? [spark(S.map((p) => p.real_fp), {aria: `Realisation per folded pick, whole floor, last ${S.length} days`, title: fxSparkTitle('Realisation per folded pick, whole floor, both widths', S)})] : []));
    sub.textContent = show ? `${fxPaise(last.real_fp)} p/folded pick` : '';
  }
}
// Round A4 (Divyam, 24 Nov 2026): beside it, the loom's profit per pick on the loom cost basis over the same days (its own
// loom-days not priced a gap in the line, never taken off: one loom, withU false).
function fxLoomSpark(loom, date) {
  if (!fxOn()) return null;
  const A = fxAll(); if (!A) return null;
  const L7 = fxLast7(date); if (!L7.length) return null;
  const S = fcRealSeries(fxAllAt(L7[0], L7.at(-1)), L7, (r) => +r.loom === +loom, false), n = S.filter((p) => p.real_fp != null).length, np = S.filter((p) => p.profit_pp != null).length;
  const last = [...S].reverse().find((p) => p.real_fp != null), lastP = [...S].reverse().find((p) => p.profit_pp != null);
  return el('div', {class: 'fx-lspark'},
    el('div', {class: 'note', text: n ? `Realisation per folded pick, last ${S.length} days: ${fxPaise(last.real_fp)} paise on ${dfmt(last.date)}${n < S.length ? ` · ${S.length - n} day${S.length - n === 1 ? '' : 's'} not priced or costing not in yet (gap in the line)` : ''}` : `Realisation per folded pick, last ${S.length} days: no day priced with its costing in (see Coverage on the Realisation tab)`}),
    n >= 2 ? spark(S.map((p) => p.real_fp), {aria: `Realisation per folded pick, ${loomQ(loom, date)}, last ${S.length} days`, title: fxSparkTitle(loomQ(loom, date), S)}) : null,
    el('div', {class: 'note', text: np ? `Profit per folded pick (loom cost), last ${S.length} days: ${fxPaise(lastP.profit_pp)} paise on ${dfmt(lastP.date)}${np < S.length ? ` · ${S.length - np} day${S.length - np === 1 ? '' : 's'} with no loom cost profit (gap in the line)` : ''}` : `Profit per folded pick (loom cost), last ${S.length} days: no day with a loom cost profit (a costing day, loom data and a CFM reading are needed: see Files per day on Data health)`}),
    np >= 2 ? spark(S.map((p) => p.profit_pp), {aria: `Profit per folded pick on the loom cost basis, ${loomQ(loom, date)}, last ${S.length} days`, title: `${loomQ(loom, date)}, profit per folded pick (loom cost): ` + S.map((p) => `${dfmt(p.date)} ${p.profit_pp == null ? '—' : fxPaise(p.profit_pp)}`).join(' · ')}) : null);
}
// Benchmarks quality list (Round C, backlog 5): the head group's realisation per pick on the latest day, under its RPM and
// air. "—" = not priced that day (a gap, never 0); owner with the analysis on only.
function fxBenchListLine(w, hg) {
  if (!fxOn()) return null;
  if (!fxAll()) return [el('br'), 'p/folded pick …'];
  const h = hg === 'Unassigned' ? null : fxHgPp(D.latest, w, hg);
  return [el('br'), el('span', {class: h ? 'qreal' : null, title: h ? `Realisation per folded pick on ${dfmt(D.latest)}, As sold${h.coverage < 1 - 1e-9 ? ` · ${fxPct(h.coverage)} of picks priced` : ''}${ok(h.real_fp) ? '' : ': the day\'s costing is not in yet'}` : `Not priced on ${dfmt(D.latest)}: see Coverage on the Realisation tab`, text: h ? (ok(h.real_fp) ? `${fxPaise(h.real_fp)} p/folded pick` : 'costing not in') : 'not priced'})];
}
const fxBenchListNote = () => fxOn() ? el('p', {class: 'note', text: `p/folded pick = realisation per A-grade folded pick on ${dfmt(D.latest)}, As sold (from the Realisation tab); "costing not in": that day's costing file is not read yet (Next: ${tcNext()}). "not priced": nothing of that quality was priced that day; see Coverage on the Realisation tab.`}) : null;
// Search (R2): fabric names, for the owner with the analysis on. A hit opens the product's loom-days (its own waterfall
// and coverage) for the Realisation tab's period, or Fabric masters while the masters are still loading.
function fxSearchHits(q) {
  if (!fxOn() || !FX) return [];
  const out = [];
  for (const uid of Object.keys(FX.M.fab).map(Number)) {
    const name = fxName(uid); if (!name.toLowerCase().includes(q)) continue;
    const f = fcFabricAt(FX.M, uid, fxToday()); if (!f || f.status === 'retired') continue;
    const hgs = Object.values(FX.M.links).map((L) => fcInForce(L, '9999-12-31')).filter((l) => l && (l.value.greige === uid || l.value.rfd === uid)).map((l) => `${fcLinkLabel(l.style)} ${l.width}`);
    out.push({k: 'Fabric', label: name, sub: `${f.finish || 'greige'} · ${ok(f.price) ? '₹' + f.price : 'no price'}${hgs.length ? ' · ' + [...new Set(hgs)].join(', ') : ' · not linked'}`,
      go: () => { if (!fxAll()) { npTab(fxIsAdmin() ? 'masters' : 'realisation'); return; } const P = fxPeriod(); const rows = fxRows(P, true).filter((r) => r.fabric === uid); /* a search covers both widths */ if (rows.length) fxDaysPanel(name, `${P.label} · ${FXBASIS}`, rows); else npTab(fxIsAdmin() ? 'masters' : 'realisation'); }});
    if (out.length >= 6) break;
  }
  return out;
}
