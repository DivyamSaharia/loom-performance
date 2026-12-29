// W2 Looms · app/costing.js — The Costing page, B grade and cut pieces, compressor money on the CFM and Pressure tabs.
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step).
'use strict';
// ---------------------------------------------------------------- Costing page
// ---------------------------------------------------------------- The costing basis (Round B1, Divyam 27 Nov 2026)
// One app-wide switch, "Plant file · Actual", beside the date chip (on Costing, beside the Day list). Actual (the default) =
// COST.days, the POWER line less COST.pfix's paise a pick; Plant file = COST.days_entered, the costing as the plant entered it.
// Kept per email (user_prefs 'basis', like q_period); a new email, or one that never switched, opens on Actual. The plant role
// has no switch and no basis word: its COST.days is its own costing_plant copy (the plant's figures, no days_entered).
// Round B1 moved the cost side (Costing, the Actions cost tiles and Where the saving is); Round B2 the money side (profit, loom
// cost, break-even, folded cost by quality, through fxInput's costing). Corrections and the hourly notification stay on Actual (Q4).
let BASIS = 'actual';
const cHasFix = () => !!(COST && COST.schema >= 2 && Array.isArray(COST.days_entered));
const bSync = () => { BASIS = typeof isPlant === 'function' && !isPlant() && !(typeof VISIT !== 'undefined' && VISIT) && typeof prefGet === 'function' && prefGet('basis') === 'plant' ? 'plant' : 'actual'; return BASIS; };   // Round D1: a visit from the brief is on Actual
// The cost side reads the plant's figures: Plant file chosen, or no Actual yet (an old costing file, schema < 2)
const bPlant = () => !isPlant() && (!cHasFix() || BASIS === 'plant');
// Every read of the costing days for a cost figure: the chosen basis (the plant role: its own copy)
const bDays = () => !COST ? [] : (!isPlant() && cHasFix() && BASIS === 'plant' ? COST.days_entered : COST.days) || [];
// The folding readers (folding shortage, each quality's folding %, A-grade folded picks): one set on both bases, so no
// folding figure can move with the switch (design R6; picks, afold, metres, cut and bgrade are the same in both sets)
const foldSrc = () => !COST ? [] : (cHasFix() ? COST.days_entered : COST.days) || [];
const bName = () => isPlant() ? '' : bPlant() ? 'Plant file' : 'Actual';
const bTxt = () => isPlant() ? '' : ' · ' + bName();
const cDays = () => bDays();
// CQF (Divyam, 23 Dec 2026, spec 13.1): Folded cost per pick on the picks made, after the normal folding shortage (foldNorm, calc.js), for
// every costing day of the chosen basis; one map per costing load and basis, so every screen reads the same figure.
// MB3 (rebuild spec 3.F, point 6): the normal shortage is the one of the day's held day (foldHeld), so late folding does not move it.
let FNC = null;
function fnMap() { const L = bDays(), F = foldFd(); if (!FNC || FNC.L !== L || FNC.F !== F) FNC = {L, F, m: foldNorm(L, F)}; return FNC.m; }
const fnDay = (d) => d ? fnMap().get(d.date) || null : null;
const fnV = (d) => { const x = fnDay(d); return x ? x.v : null; };
const fnWk = (d) => { const x = fnDay(d), bg = (d && d.bgrade) || {}; return x && x.v != null ? {rs: x.rs, picks: x.picks, s: x.s, n: x.n, cut: d.cut, bl: bg.loss, brev: bg.rev} : null; };   // the Working's line (J2)
// MB1 (app audit change 35): the plant's measured folding shortage, month to date as at a costing day (the Folding shortage tile's own figure, foldDays), said beside the normal one wherever that is used
// MB3: foldFd is the one list of folding days the Costing side reads (foldDays over every costing day held; the days before COST_FROM only for how far folding is behind)
let FMC = null;
function foldFd() {
  const L = foldSrc(); if (!FMC || FMC.L !== L) { const bq = (COST && COST.bq) || {}, fd = foldDays(L, bq.reg || [], (bq.days || []).filter((d) => d.reg).map((d) => d.date), null, COST && COST.fold_early); FMC = {L, fd, m: new Map(fd.map((r) => [r.date, r]))}; }
  return FMC.fd;
}
function fnMeas(date) { foldFd(); const r = FMC.m.get(date); return r && r.mtdDays ? r.mtd : null; }
// The normal folding shortage of a costing day (fnDay) in words: its %, over how many costing days, and the day it is held at
const fnNorm = (x) => `${pn(x.s * 100, 1)}%, ${x.thin ? `from only ${x.n} costing day${x.n === 1 ? '' : 's'}` : x.held && !x.now ? `over ${x.n} costing days` : `the last ${x.n} costing days'`}${!x.held || (x.now && x.held === x.date) ? '' : `, ${x.now ? 'up to' : 'held at'} ${dfmt(x.held)}`}`;
const fnMeasT = (d) => { const m = fnMeas(d); return `measured this month to date: ${ok(m) ? pn(m * 100, 1) + '%' : 'not known yet'}`; };
const fnTxt = (x) => `on picks made, after the normal folding shortage (${fnNorm(x)}; ${fnMeasT(x.date)})`;
// CQF (Divyam, 23 Dec 2026, spec 13.2): the costing file's names the app could not match to a head group for sure (pipeline/cost_names.py), for
// Needs a head group on Actions, the one list. old: costNameOld (calc.js).
const MATCH_BY = {code: 'by its code', name: 'by its name', production: 'by its looms, RPM and metres'};
const matchedIn = (names) => { const S = new Set([...(names || [])].map((n) => String(n).trim().replace(/\s+/g, ' ').toUpperCase())); return ((COST && COST.matched) || []).filter((m) => S.has(String(m.style).trim().replace(/\s+/g, ' ').toUpperCase())); };
function costNames() {
  if (!COST || isPlant()) return [];
  const at = COST.as_of || (bDays().at(-1) || {}).date;
  return (COST.unassigned || []).filter((u) => !((D && D.unassigned) || []).some((x) => x.style === u.style))
    .map((u) => ({...u, looms: [], run_h: null, costing: true, old: costNameOld(u, at)}));
}
// What the two choices mean, from COST.pfix (the Config sheet Settings rows); nothing here holds the rate or the dates
function bTip() {
  if (!cHasFix()) return 'Actual: not available yet. It arrives with the next costing run; the figures are as the plant entered them.';
  const f = COST.pfix || {};
  return `Actual: POWER less ${ok(f.paise) ? pn(f.paise, 0) : 'the correction\'s'} paise a pick${f.from ? ` from ${dfmt(f.from)}${f.to ? ` to ${dfmt(f.to)}` : ''}` : ' every day'} (Config sheet Settings). Plant file: the costing as the plant entered it.`;
}
let BASINFO = false;   // Round C1: the ⓘ note under the switch on a phone, open or shut while the page is open
function basisSeg() {
  if (isPlant() || !COST) return null;   // plant view: its own figures only, no switch (R3)
  const has = cHasFix(), cur = has ? BASIS : 'plant', tip = bTip();
  const b = (v, t) => el('button', {type: 'button', 'aria-pressed': cur === v ? 'true' : 'false', text: t, disabled: v === 'actual' && !has ? true : null,
    onclick: () => { if (cur === v) return; prefSet('basis', v); bSync(); render(); }});
  // Round C1 (Divyam, 28 Nov 2026, audit #20): on a phone the date chip and the switch share one row; the switch's meaning
  // sits behind an ⓘ button (shown on a phone only) and opens under the row on a tap. On a laptop it shows on pointing.
  const note = el('span', {class: 'note onph basnote', id: 'basnote', text: tip, hidden: BASINFO ? null : true});
  const info = el('button', {type: 'button', class: 'basi onph', text: 'ⓘ', 'aria-expanded': BASINFO ? 'true' : 'false', 'aria-controls': 'basnote',
    'aria-label': 'What Plant file and Actual mean', title: 'What Plant file and Actual mean',
    onclick: (e) => { BASINFO = !BASINFO; note.hidden = !BASINFO; e.currentTarget.setAttribute('aria-expanded', BASINFO ? 'true' : 'false'); }});
  return el('div', {class: 'basis', title: tip}, el('div', {class: 'seg', role: 'group', 'aria-label': 'Costing basis: Plant file or Actual'}, b('plant', 'Plant file'), b('actual', 'Actual')), info, note);
}
// MB12: the Money page draws this tab's cards too (page_money.js). There a card's period is the page's, or its own, ending on the date chip's day; the day of its figures is the one tapped on the page
const cMon = () => typeof pmOn === 'function' && pmOn();
const cDay = () => { if (cMon()) return pmDay(); const D0 = cDays(); return D0.find((d) => d.date === CDATE) || D0[D0.length - 1]; }, cEnd = () => cMon() ? pmEnd() : cDay();
// Period per chart group on the Costing tab ('cpp', 'trends', 'line', 'hg', 'stock', 'power', 'labour'), kept with the email (D2).
// A group never switched uses its default: month to date for cost per pick, 7 days for the rest.
const CPG = {};
vcReg('w2-cost-periods', (raw) => vcObj(CPG, raw));
const CPER_OK = [7, 14, 30, 'mtd', 'range'];
// BM chain BM4 (Divyam, 22 Dec 2026, period options): the two tables that were the Day's alone: 'prodhg' = Production by quality head group (it had Today
// and Month to date; that choice, CHGV, is still read and kept in step), 'fixvar' = Fixed against variable cost. Both open on the Day ('day', the bar's Last day).
const C_DAY = {prodhg: true, fixvar: true};
const cPer = (g) => cMon() ? pmPer(g) : C_DAY[g] ? (CPG[g] === 'day' || CPER_OK.includes(CPG[g]) ? CPG[g] : g === 'prodhg' && CHGV === 'mtd' ? 'mtd' : 'day') : CPER_OK.includes(CPG[g]) ? CPG[g] : (g === 'cpp' || g === 'types' ? 'mtd' : CPER);
function cPeriod(g, cur = cEnd()) {
  const D0 = cDays(); if (!cur) return [];
  const per = g ? cPer(g) : CPER;
  const upto = D0.filter((d) => d.date <= cur.date);
  if (cMon()) return C_DAY[g] && per === 'day' ? [cDay()] : pmIn(g, D0);   // a card on one day: the day picked on the page
  if (per === 'day') return [cur];
  if (per === 'mtd') return upto.filter((d) => d.date.slice(0, 7) === cur.date.slice(0, 7));
  if (per === 'range') { const ds = new Set(rngDays(D0.map((d) => d.date))); return D0.filter((d) => ds.has(d.date)); }
  return upto.slice(-per);
}
function pickDay(d) { if (cMon()) { pmPick(d, true); return; } CDATE = d; render(); window.scrollTo(0, 0); }
function kpiC(label, big, unit, note) { return el('div', {}, el('div', {class: 'kpi'}, el('div', {class: 'label', text: label}), el('div', {class: 'big'}, big, unit ? el('small', {text: unit}) : null), note ? (note.nodeType ? note : el('div', {class: 'note', text: note})) : null)); }
// K chain R2 (K2 part 1): the period groups whose period only their own card reads redraw that card alone (cardFn /
// redrawCard); 'cpp' stays on render() (Realisation against cost per pick reads its period), 'trends' too (its bar sits
// above a grid of cards, outside any one card).
const C_CARD_PER = new Set(['types', 'line', 'power', 'labour', 'hg', 'stock', 'fx', 'prodhg', 'fixvar']);
const cRedraw = (g, e) => C_CARD_PER.has(g) ? redrawCard(e && e.currentTarget) : render();
function perSegC(g) {
  if (cMon()) return pmPerCtl(g);
  const cur = cPer(g);
  const b = (v, t, sh) => el('button', {type: 'button', 'aria-pressed': cur === v ? 'true' : 'false', 'aria-label': t, onclick: (ev) => { CPG[g] = v; lsSet('w2-cost-periods', CPG); if (g === 'prodhg') { CHGV = v === 'mtd' ? 'mtd' : 'today'; vcSet('w2-cost-hgview', CHGV); } cRedraw(g, ev); }},
    el('span', {class: 'lgl', text: t}), el('span', {class: 'sml', text: sh || t}));   // short labels on a phone, so every option fits (12 Nov 2026)
  return el('div', {class: 'seg', role: 'group', 'aria-label': 'Period'}, C_DAY[g] ? b('day', 'Last day', 'Day') : null, b(7, '7 days', '7d'), b(14, '14 days', '14d'), b(30, '30 days', '30d'), b('mtd', 'Month to date', 'MTD'), b('range', 'Dates'));
}
const periodNote = (g, cur) => { const P = cPeriod(g, cur); return !P.length ? '' : P.length === 1 && C_DAY[g] ? `${dfmt(P[0].date)} · 1 day` : `${dfmt(P[0].date)} – ${dfmt(P[P.length - 1].date)} · ${P.length} day${P.length === 1 ? '' : 's'}`; };
// The period switch for one chart or one group of charts: buttons, the date boxes when "Dates" is on, the span shown, and
// (past LONGP days) a Daily / Weekly switch for that group.
const perBar = (g, cur, wk) => el('div', {class: 'toolbar perbar stickper'}, perSegC(g), cPer(g) === 'range' && !cMon() ? rngCtl(cDays().map((d) => d.date), render) : null, viewSeg(g, cPeriod(g, cur).length), el('span', {class: 'note', text: periodNote(g, cur)}), cWk(g, cur, wk));   // wk: the figure its week compares, when it is not the group's own (a quality's metres on its page: MB11).   // cur: the day it all ends on, the day picked on Costing unless given (Floor's Power card: MB9)
// This week vs last week on each Costing period bar (Round D, Divyam 17 Nov 2026): the group's own headline figure (D2), the
// 7 days to the day picked against the 7 before (D1). Per-pick figures are weighted by picks (the week's rupees ÷ its picks);
// picks, metres and stock are an average a day (D3). An excluded day is not a costing day, so it counts as a missing day.
// The plant view sees the same comparison in its own figures (D4).
const cLinePP = (d) => { const l = d.lines.find((x) => x.n === CLINE); return l ? l.pp : null; };
const cPowPP = (d) => d.power && ok(d.power.amount) && d.picks ? d.power.amount / (d.picks * 1e5) * 100 : null;
const cHgM = (d) => { const h = d.hg.find((x) => x.hg === CHSEL); return h ? h.tm : null; };
const C_WK = {
  cpp: {what: 'Cost per pick made', get: (d) => d.cpp, w: (d) => d.picks, unit: 'paise', fmt: (v) => pn(v, 2), better: 'down'},
  types: {what: 'Cost per pick made', get: (d) => d.cpp, w: (d) => d.picks, unit: 'paise', fmt: (v) => pn(v, 2), better: 'down'},
  trends: {what: 'Picks a day', get: (d) => d.picks, unit: 'lakh picks', fmt: (v) => pn(v, 1), better: 'up'},
  line: {what: () => `${CLINE}, paise per pick`, get: cLinePP, w: (d) => d.picks, unit: 'paise', fmt: (v) => pn(v, 2), better: 'down'},
  power: {what: 'Power cost per pick made', get: cPowPP, w: (d) => d.picks, unit: 'paise', fmt: (v) => pn(v, 2), better: 'down'},
  labour: {what: 'Labour cost per pick made', get: (d) => d.labour ? d.labour.per_pick : null, w: (d) => d.picks, unit: 'paise', fmt: (v) => pn(v, 2), better: 'down'},
  hg: {what: () => `${CHSEL}, metres a day`, get: cHgM, unit: 'm', fmt: f0, better: 'up'},
  stock: {what: 'Closing stock, average a day', get: (d) => d.stock ? d.stock.closing : null, unit: 'm', fmt: f0, better: null}};
function cWk(g, cur = cEnd(), s = C_WK[g]) {
  if (!s || !cur) return null;
  return wkPill(wkMean(cDays(), cur.date, s.get, s.w, s.better), {...s, what: typeof s.what === 'function' ? s.what() : s.what});
}

// ---- long periods on Costing charts. Up to LONGP days a chart draws every day as before. Past that:
//  · Daily (default): PAN days at a time, scrolling sideways with a fixed Y axis, plus a "7-day average" toggle box.
//  · Weekly (on request, per chart group, kept with the email): one point per Monday–Sunday week. Per-pick figures are
//    weighted by picks (the week's cost ÷ the week's picks); stock levels and month-to-date figures take the week's last day;
//    the rest are the week's average a day. Partial weeks at the ends say how many days they hold.
const LONGP = 12, PAN = 14;
const NO_DAYS = 'No day in this period yet. Next: pick another period above.';   // MB12: on Money a period is of plant days, so on the first days of a month it can hold no costing day
const CVW = {};
vcReg('w2-cost-view', (raw) => vcObj(CVW, raw));
const cWeekly = (g, n) => CVW[g] === 'w' && n > LONGP;
function viewSeg(g, n) {
  if (n <= LONGP || C_DAY[g]) return null;   // BM4: a table over the period, no chart by day
  const b = (v, t) => el('button', {type: 'button', 'aria-pressed': (CVW[g] === 'w') === (v === 'w') ? 'true' : 'false', text: t,
    onclick: (ev) => { CVW[g] = v; lsSet('w2-cost-view', CVW); cRedraw(g, ev); }});
  return el('div', {class: 'seg', role: 'group', 'aria-label': 'Daily or weekly'}, b('d', 'Daily'), b('w', 'Weekly'));
}
const monday = (d) => { const t = new Date(d + 'T00:00:00Z'), k = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - k); return t.toISOString().slice(0, 10); };
function weekBuckets(P) {
  const m = new Map();
  for (const d of P) { const k = monday(d.date); if (!m.has(k)) m.set(k, []); m.get(k).push(d); }
  return [...m.values()];
}
const shortRange = (a, b) => { const A = dfmt(a), Bf = dfmt(b); if (a === b) return A; const [da, ma] = A.split(' '), [db, mb] = Bf.split(' '); return ma === mb ? `${da}–${db} ${mb}` : `${A} – ${Bf}`; };
// One figure for a list of days. s.agg: 'w' (weighted by s.w(d), e.g. picks), 'last', 'sum' or 'mean' (default); s.wk(L) overrides.
function aggDays(L, s, rolling) {
  if (s.wk) return s.wk(L);
  const v = L.map((d) => [s.get(d), s.w ? s.w(d) : 1]).filter((x) => ok(x[0]));
  if (!v.length) return null;
  const agg = rolling && s.agg === 'last' ? 'mean' : s.agg;
  if (agg === 'last') return v[v.length - 1][0];
  if (agg === 'sum') return v.reduce((a, x) => a + x[0], 0);
  if (agg === 'w') { const W = v.reduce((a, x) => a + (ok(x[1]) ? x[1] : 0), 0); return W ? v.reduce((a, x) => a + x[0] * (ok(x[1]) ? x[1] : 0), 0) / W : null; }
  return v.reduce((a, x) => a + x[0], 0) / v.length;
}
// A Costing line chart built from day records. g: the chart group (period and Daily/Weekly); P: the days in the period;
// pre: earlier days, so a 7-day average is a full 7 days from the first point. specs: {key, name, get(d), agg, w, wk, color,
// dash, off, avg (offer a 7-day average; default on for a one-line chart)}. defaults: boxes on when the page opens.
// Round C2a (audit #29): each spec's period average over every day of P (calc.js perAvg; s.per: false for a running line), the
// same on Daily and Weekly. o.extra: specs worked the same way, read in the details bar only (a panel drawn under this one).
function dayChart(g, P, pre, o, specs, defaults) {
  if (!P.length && cMon()) return el('p', {class: 'empty', text: NO_DAYS});
  const wk = cWeekly(g, P.length), long = P.length > LONGP;
  specs = specs.map((s, i) => ({...s, key: s.key || 's' + i, color: s.color || ccAt(i), per: perAvg(P, s)}));
  const exOf = (vals) => (o.extra || []).map((x) => ({...x, vals: vals(x)}));
  // o.spikes (18 Dec 2026): a one-off day does not stretch the axis: each line's window (calc.js spikeWin), a day outside it an
  // arrow at the edge with its value, the line broken there (o.breaks); 7-day averages keep every day
  if (o.spikes) o = {...o, breaks: true};
  const spk = (ser) => o.spikes ? ser.map((s) => s.avgOf ? s : {...s, win: spikeWin(s.vals)}) : ser;
  // o.panels (audit D3, 21 Dec 2026): [{keys, head, axisUnit}], one row of boxes over a panel per unit on one date axis (charts.js panelsChart)
  const draw = (lo) => o.panels ? panelsChart(lo, o.panels) : lineChart(lo);
  if (wk) {
    const Bk = weekBuckets(P);
    o = {...o, extra: exOf((x) => Bk.map((L) => aggDays(L, x)))};
    const tips = Bk.map((L) => `${shortRange(L[0].date, L[L.length - 1].date)}${L.length < 7 ? ` (${L.length} day${L.length === 1 ? '' : 's'})` : ''}`);
    return draw({...o, id: o.id ? o.id + ':w' : undefined, dates: Bk.map((L) => L[0].date), xlabels: Bk.map((L) => shortRange(L[0].date, L[L.length - 1].date)), tips,
      pickDates: Bk.map((L) => L[L.length - 1].date), defaults, pan: PAN, px: true, series: spk(specs.map((s) => ({...s, vals: Bk.map((L) => aggDays(L, s))})))});
  }
  o = {...o, extra: exOf((x) => P.map((d) => x.get(d)))};
  const series = specs.map((s) => ({...s, vals: P.map((d) => s.get(d))}));
  if (long) {
    const all = [...(pre || []), ...P], off = (pre || []).length;
    for (const s of specs) if (s.avg || (s.avg !== false && specs.length === 1)) {
      series.push({key: s.key + '-7', avgOf: s.key, per: null, name: specs.length === 1 ? '7-day average' : `${s.name}, 7-day average`, color: s.color,
        vals: P.map((d, i) => aggDays(all.slice(Math.max(0, off + i - 6), off + i + 1), s, true))});
    }
  }
  return draw({...o, dates: P.map((d) => d.date), defaults, pan: PAN, series: spk(series)});
}
// Round C2a (Divyam, 28 Nov 2026, audit #3): two panels on one date axis. Top: specs as lines, the axis fitted to the lines
// shown (o.fit), a day with no figure a break in each line, the gap between the two lines o.shade names shaded green where the
// first is above, red where below. Bottom: one spec (bot) as bars either side of 0, green at or above, red below, on its own
// axis from 0 and its own period average. The two scroll together; the top's details bar reads the bottom's figure too ("—" on
// a day with none). Both on the same period and Daily / Weekly choice (g).
function twinDay(g, P, pre, o, specs, defaults, bot) {
  const sync = 'tw:' + o.id, top = dayChart(g, P, pre, {...o, fit: true, breaks: true, sync, padL: 26, padX: 16, extra: [bot]}, specs, defaults);
  const tid = cWeekly(g, P.length) ? o.id + ':w' : o.id, pavg = !TOGS[tid] || TOGS[tid].has(PAVG);
  const low = dayChart(g, P, pre, {...o, id: o.id + '-b', aria: bot.aria || bot.name, plain: true, zero: true, fit: false, breaks: false, shade: null, marks: null,
    sync, padL: 26, padX: 16, barPad: true, nobar: true, noread: true, pavg, h: 160}, [{...bot, bars: true, avg: false}]);
  return el('div', {class: 'twin'}, top, el('h4', {class: 'trh twinh', text: bot.head || bot.name}), low);
}
// The days just before a period (for 7-day averages), from the same day list.
const preOf = (L, P) => { if (!P.length) return []; const i = L.findIndex((d) => d.date === P[0].date); return i > 0 ? L.slice(Math.max(0, i - 6), i) : []; };

// Why cost per pick moved, against a basis picked on the card (16 Nov 2026, Divyam): V yesterday, V yesterday avg (the month's
// average day up to the day before, the default), V running avg (the month's average day, every costing day so far) or a
// selected date. calc.js bridgeBasis picks the reference and cppBridge works the bridge (costing.py bridge(), so against
// yesterday it is the pipeline's own daily bridge). Averages are picks-weighted. "All other" is the change less the bars
// shown, so the chart closes on the day's figure exactly. Same card in plant view, on its own as-entered figures.
let BMODE = 'mtd', BPICK = '';
// Divyam's names on a laptop; plain words on a phone, where a "V" shorthand is easy to misread (fresh-eyes review, 16 Nov).
const BMODES = [['prev', 'V yesterday', 'Yesterday'], ['mtd', 'V yesterday avg', 'Avg till yesterday'], ['month', 'V running avg', 'Month avg'], ['date', 'Select date', 'Date']];
function moveCard(cur) {
  const D = cDays(), ttl = 'Why cost per pick made moved';
  if (BMODE === 'date' && (!BPICK || BPICK === cur.date || !D.some((d) => d.date === BPICK))) {
    const i = D.findIndex((d) => d.date === cur.date); BPICK = (D[i - 1] || D[i + 1] || {}).date || '';
  }
  const seg = el('div', {class: 'seg bseg', role: 'group', 'aria-label': 'Compare with'}, BMODES.map(([v, t, sh]) => el('button', {type: 'button', 'aria-pressed': BMODE === v ? 'true' : 'false', 'aria-label': t, title: t, onclick: () => { BMODE = v; render(); }},
    el('span', {class: 'lgl', text: t}), el('span', {class: 'sml', text: sh}))));
  let pickSel = null;
  const others = D.filter((d) => d.date !== cur.date);
  if (BMODE === 'date' && others.length) {
    pickSel = el('select', {id: 'bpick', 'aria-label': 'Compare with the costing day'}, D.filter((d) => d.date !== cur.date).slice().reverse().map((d) => el('option', {value: d.date, text: dfmt(d.date), selected: d.date === BPICK ? true : null})));
    pickSel.addEventListener('change', () => { BPICK = pickSel.value; render(); });
  }
  const bar = el('div', {class: 'toolbar'}, el('span', {class: 'note', text: 'Compare with'}), seg, pickSel);
  const B = bridgeBasis(D, cur.date, BMODE, BPICK), mon = monthName(cur.date);
  if (!B.ref) {
    // Every empty state says what to do next (16 Nov, fresh-eyes review). The buttons are named as they read on this screen:
    // the laptop label, or the phone label below 560 px (.nm in style.css).
    const nm = (v) => { const b = BMODES.find((x) => x[0] === v); return el('span', {class: 'nm'}, el('b', {class: 'lgl', text: b[1]}), el('b', {class: 'sml', text: b[2]})); };
    const hasPrev = D.some((d) => d.date < cur.date), opts = [];
    if (hasPrev && BMODE !== 'prev') opts.push(nm('prev'));
    if (others.length && BMODE !== 'date') opts.push(nm('date'));
    const next = opts.length ? ['Pick ', ...opts.flatMap((o, i) => (i ? [' or ', o] : [o])), ' to compare with another costing day, or wait for the next costing day.'] : ['Wait for the next costing day to be uploaded.'];
    const why = {first: 'This is the first costing day on record, so there is no previous day to compare with.',
      'month-first': `${dfmt(cur.date)} is ${mon}'s first costing day, so there is no earlier day this month to average.`,
      'month-only': `${dfmt(cur.date)} is ${mon}'s only costing day so far, so the running average is this day itself.`,
      pick: others.length ? 'Pick a costing day to compare with.' : 'There is no other costing day to compare with yet.', same: 'Pick a different day to compare with.'}[B.why] || NA + '.';
    const more = B.why === 'pick' && others.length || B.why === 'same' ? [] : [' ', ...next];
    return card(ttl, `paise per pick${bTxt()}`, bar, el('p', {class: 'scopenote'}, why, ...more));
  }
  const m = cppBridge(B.ref, cur);
  const avg = BMODE === 'mtd' || BMODE === 'month';
  const span = avg ? `${shortRange(B.from, B.to)}, ${B.n} costing day${B.n === 1 ? '' : 's'}` : '';
  const refName = avg ? (BMODE === 'mtd' ? `the average day of ${span}` : `${mon}'s running average (${span})`) : dfmt(B.label);
  const refShort = avg ? `Avg ${shortRange(B.from, B.to)}` : dfmt(B.label);
  const top = m.lines.filter((l) => Math.abs(l.e) >= 0.005).slice(0, 5), rest = m.lines.filter((l) => !top.includes(l));
  const restE0 = (m.now_cpp - m.prev_cpp) - m.volume - top.reduce((a, l) => a + l.e, 0), restD = rest.reduce((a, l) => a + l.d, 0);
  // shown to 2 decimals and balanced, so the figures on screen add up to the change shown
  const Rb = balanced([m.volume, ...top.map((l) => l.e), restE0]), volE = Rb[0], topE = Rb.slice(1, -1), restE = Rb.at(-1);
  if (typeof wkPut === 'function') wkPut('J7', {ref: refName, prev: m.prev_cpp, date: dfmt(cur.date), parts: [{n: 'Volume', e: volE}, ...top.map((l, i) => ({n: l.n, e: topE[i]})), {n: 'All other', e: restE}]});   // Round J
  const steps = [{label: refShort, v: m.prev_cpp, total: true}, {label: 'Volume', v: volE}, ...top.map((l, i) => ({label: l.n, v: topE[i]})), {label: 'All other', v: restE}, {label: dfmt(cur.date), v: m.now_cpp, total: true}];
  const typeOf = (n) => { if (n === 'CUT PIECE LOSS') return 'Quality loss'; const l = cur.lines.find((x) => x.n === n); return l ? COST.types[l.t] : '—'; };
  const rows = [[el('b', {text: 'Volume'}), `Picks ${pn(m.picks0, 2)} → ${pn(m.picks1, 2)} lakh (${sg((m.picks1 / m.picks0 - 1) * 100, 1)}%)`, sg(volE), 'Fixed cost spread over more or fewer picks'],
    ...top.map((l, i) => [l.n, (l.d >= 0 ? '+' : '−') + rs(Math.abs(l.d)).replace('−', ''), sg(topE[i]), typeOf(l.n)]),
    ['All other lines', `${rest.length} lines, ${restD >= 0 ? '+' : '−'}${rs(Math.abs(restD)).replace('−', '')}`, sg(restE), ''],
    [el('b', {text: 'Total'}), '', el('b', {text: sg(Rb.reduce((a, v) => a + v, 0))}), `${pn(m.prev_cpp, 2)} → ${pn(m.now_cpp, 2)} paise`]];
  const vs = m.vol_split, who = avg ? 'the average day' : dfmt(B.label);
  const sw = (c, t, o) => el('span', {class: 'lg'}, el('i', {style: `display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;background:${c}${o ? ';opacity:.75' : ''}`}), t);
  return card(ttl, `${refName} → ${dfmt(cur.date)} · paise per pick${bTxt()}`, bar,
    waterfall(steps, `Bridge of cost per pick made from ${refName} to ${dfmt(cur.date)}`),
    el('div', {class: 'legend'}, sw('var(--bad)', 'pushed cost per pick made up'), sw('var(--good)', 'pulled it down'), sw('var(--muted-2)', avg ? 'average and day totals' : 'day totals', true)),
    (() => { const t = table(['Driver', ['Change', `₹ vs ${avg ? 'the average day' : dfmt(B.label)}`], ['Effect', 'paise per pick'], 'Type'], rows, [2]); t.classList.add('bridge'); return t; })(),
    el('p', {class: 'note', text: `The effects add up exactly to the change (each shown to 2 decimals, rounded so the figures shown add up too). Volume is what ${who}'s total cost would have been per pick at ${dfmt(cur.date)}'s picks; each line is its change in rupees divided by ${dfmt(cur.date)}'s picks.${avg ? ` The average day is each line's rupees, the cut piece loss and the picks averaged over ${span}, so its cost per pick made is the picks-weighted average: total cost ÷ total picks over those days.${BMODE === 'month' ? ` It includes ${dfmt(cur.date)} and every costing day of ${mon} uploaded so far.` : ''}` : ''} The arrows on the tiles above compare with the 7 plant days before instead, so they can show a different move.`}),
    vs ? el('p', {class: 'scopenote', text: `Volume, in two parts: looms running ${pn(vs.looms0, 2)} → ${pn(vs.looms1, 2)} accounts for ${sg(vs.picks_looms, 2)} lakh picks, and picks per running loom ${f0(vs.ppl0)} → ${f0(vs.ppl1)} for ${sg(vs.picks_perloom, 2)} lakh. Together ${sg(vs.picks_change, 2)} lakh${Math.abs(vs.picks_change) > 0.005 ? `, so ${Math.round(Math.abs(vs.picks_looms / vs.picks_change) * 100)}% of the change in picks came from the number of looms running` : ''}.`}) : null);
}
// Cost per pick split by cost type, day by day (weekly on request): fixed per day, follows attendance, follows output, lumpy,
// and the cut-piece loss, as stacked bars that add up to the headline cost per pick (the dashed mark). Legend highlights a type.
// Round C1 (audit #1): the chart palette's slots (style.css --c1…--c6); cut-piece loss is the cut pieces' slot on every chart
const CT_COLS = {fixed: 'var(--c1)', attendance: 'var(--c2)', output: 'var(--c3)', lumpy: 'var(--c4)', cut: CSL.cut};   // cut pieces: magenta, never a green-looking slot (a loss)
function costTypeCard() {
  const P = cPeriod('types'), wk = cWeekly('types', P.length);
  const Bk = wk ? weekBuckets(P) : P.map((d) => [d]);
  const T = Bk.map((L) => costTypesOf(L));
  const names = {...COST.types, cut: 'Cut-piece loss'};
  const layers = [...COST_TYPES, 'cut'].map((k) => ({name: names[k] || k, color: CT_COLS[k], vals: T.map((t) => t ? t[k] : null)}));
  const line = {name: 'Cost per pick made', color: 'var(--ink)', vals: Bk.map((L) => aggDays(L, {get: (d) => d.cpp, agg: 'w', w: (d) => d.picks}))};
  const last = T.at(-1);
  return card('Cost per pick made by cost type', `paise per pick${bTxt()}${wk ? ' · week by week' : ''}`, perBar('types'),
    P.length ? hlStack({dates: Bk.map((L) => L[0].date), xlabels: wk ? Bk.map((L) => shortRange(L[0].date, L.at(-1).date)) : null, tips: wk ? Bk.map((L) => shortRange(L[0].date, L.at(-1).date)) : null,
      pickDates: Bk.map((L) => L.at(-1).date), layers, line, h: 280, fmt: (v) => pn(v, 2), aria: 'Cost per pick made by cost type', onPick: pickDay}, 'cost-types',
      [el('span', {class: 'lg'}, el('i', {style: 'display:inline-block;width:14px;border-top:2px dashed var(--ink)'}), 'cost per pick made (the figure on top of each bar)')]) : el('div', {class: 'empty', text: cMon() ? NO_DAYS : NA + ' for this period.'}),
    last ? el('p', {class: 'note', text: `${wk ? 'Last week' : dfmt(P.at(-1).date)}: ${[...COST_TYPES, 'cut'].map((k) => `${(names[k] || k).toLowerCase()} ${pn(last[k], 2)}`).join(', ')} = ${pn(last.sum, 2)} paise. Each line is tagged once, as in "Fixed against variable cost"; a type's layer is its lines' rupees ÷ picks. Fixed lines move cost per pick made only through volume, so a taller purple block on a low-picks day is volume, not spending. Hover any block for its figure; click a cost type in the legend to highlight it; click a bar to open the day.`}) : null);
}

// ---------------------------------------------------------------- B grade and cut pieces (from November)
// Plant level from the costing (the same on both bases: B GRADE and CUT PIECE REV LOSS lines, folding metres, A-grade folded picks);
// loom, quality and reason from the B-grade register in the plant's own costing.xlsx. Cut pieces are a daily figure in metres (CUT PIC., K35 in the plant's file).
let BGPER = 'mtd', BGHG = '', BGLOOM = '';
// B chain D2: the B grade period, kept with the email (kept nowhere before)
vcReg('w2-bgrade-period', (raw) => { const v = vcJ(raw); if ([7, 14, 30, 'mtd', 'all', 'range'].includes(v)) BGPER = v; });
// A head group in the B-grade cards opens the loom-wise table on it (10 Nov 2026).
const bgPer = () => cMon() ? pmPer('bgrade') : BGPER;
function goBgLoom(hg) {
  BGHG = hg; BGLOOM = ''; if (typeof hgf === 'function' && hgf() && hgf().hg !== hg) HGF = null;   // Round L1: another head group picked here moves off the filter
  render();
  requestAnimationFrame(() => { const t = document.getElementById('bg-loomwise'); if (t) t.scrollIntoView({behavior: 'smooth', block: 'start'}); });
}
const bgHgBtn = (hg) => el('button', {type: 'button', class: 'lk', title: `Open ${hg} in the loom-wise B grade`, text: hg, onclick: () => goBgLoom(hg)});
function bgradeSection(cur) {
  const bq = COST.bq;
  if (!bq || !(bq.days || []).length) return card('B grade and cut pieces', 'quality loss', el('p', {class: 'empty', text: `${NA} yet. This section arrives with the next costing run, which also reads the B-grade register from the plant's costing.xlsx.`}));
  const E1 = cMon() ? cEnd().date : cur.date, all = bq.days.filter((d) => d.date <= E1);   // MB12: on Money the period ends on the page's last costing day, whatever day is tapped
  if (!all.length) return card('B grade and cut pieces', 'quality loss', el('p', {class: 'empty', text: `${NA} for ${dfmt(cur.date)}: B-grade data starts on ${dfmt(bq.days[0].date)}.${cMon() ? ` Next: ${tcNext()}.` : ''}`}));
  const BP = bgPer(), PB = cMon() ? pmIn('bgrade', all) : BP === 'mtd' ? all.filter((d) => d.date.slice(0, 7) === cur.date.slice(0, 7)) : BP === 'all' ? all : BP === 'range' ? (() => { const ds = new Set(rngDays(bq.days.map((d) => d.date))); return bq.days.filter((d) => ds.has(d.date)); })() : all.slice(-BP);
  const dset = new Set(PB.map((d) => d.date)), day = all.find((d) => d.date === cur.date);
  const regDays = PB.filter((d) => d.reg), noReg = PB.filter((d) => !d.reg).map((d) => dfmt(d.date));
  const E = (bq.reg || []).filter((e) => dset.has(e.date));
  const sum = (L, k) => { const v = L.map((d) => d[k]).filter(ok); return v.length ? v.reduce((a, x) => a + x, 0) : null; };
  const per = (L) => {
    const bm = sum(L, 'bgrade_m'), fm = sum(L, 'folded_m'), bl = sum(L, 'bgrade_loss'), cl = sum(L, 'cut_loss'), af = sum(L, 'afold'), cp = sum(L, 'cut_pcs');
    const cm = ok(cp) ? cp : null; // cut pieces are already in metres
    return {bm, fm, cp, bl, cl, tl: ok(bl) || ok(cl) ? (bl || 0) + (cl || 0) : null, cpf: ok(cm) && fm ? 100 * cm / fm : null, tpf: ok(cm) && ok(bm) && fm ? 100 * (bm + cm) / fm : null, pctF: ok(bm) && fm ? 100 * bm / fm : null, bp: ok(bl) && af ? 100 * bl / af : null, cpp: ok(cl) && af ? 100 * cl / af : null, tp: (ok(bl) || ok(cl)) && af ? 100 * ((bl || 0) + (cl || 0)) / af : null};
  };
  const A = day ? per([day]) : null, B = per(PB);
  if (typeof wkPut === 'function') wkPut('J17', A && day ? {date: dfmt(day.date), af: day.afold, bl: A.bl, cl: A.cl, bm: A.bm, fm: A.fm} : null);   // Round J
  const na = (v, f) => ok(v) ? f(v) : NA;
  const pLabel = BP === 'mtd' ? 'Month to date' : BP === 'all' ? 'All days' : BP === 'range' ? 'Selected dates' : `${BP} days`;
  const seg = cMon() ? pmPerCtl('bgrade') : el('div', {class: 'seg', role: 'group', 'aria-label': 'B grade period'}, [[7, '7 days', '7d'], [14, '14 days', '14d'], [30, '30 days', '30d'], ['mtd', 'Month to date', 'MTD'], ['all', 'All days', 'All days'], ['range', 'Dates', 'Dates']].map(([v, t, sh]) =>   // audit 20 Dec 2026: 30 days, as every other period bar; short labels on a phone
    el('button', {type: 'button', 'aria-pressed': BGPER === v ? 'true' : 'false', 'aria-label': t, onclick: () => { BGPER = v; lsSet('w2-bgrade-period', v); render(); }}, el('span', {class: 'lgl', text: t}), el('span', {class: 'sml', text: sh}))));
  const span = PB.length ? `${dfmt(PB[0].date)} – ${dfmt(PB[PB.length - 1].date)} · ${PB.length} day${PB.length === 1 ? '' : 's'}` : NA;
  const out = el('div', {class: 'stack'});
  out.append(el('h3', {class: 'sechead', text: 'B grade and cut pieces'}), el('div', {class: 'toolbar perbar stickper'}, seg, BP === 'range' && !cMon() ? rngCtl(bq.days.map((d) => d.date), render) : null, viewSeg('bq', PB.length), el('span', {class: 'note', text: span}),
    wkPill(wkMean(bq.days, E1, (d) => ok(d.bgrade_m) && d.folded_m > 0 ? 100 * d.bgrade_m / d.folded_m : null, (d) => d.folded_m, 'down'),
      {what: 'B grade, share of folded metres', fmt: (v) => v.toFixed(2), unit: '%', dunit: 'points'})));   // Round D: Σ B grade m ÷ Σ folded m, each week

  // cut loss should equal cut metres x the flat rate; say so when the file disagrees (guards the reading of CUT PIC. as metres)
  const rate = ok(bq.cut_rate) ? bq.cut_rate : LIM('cut_piece_rs'), odd = PB.filter((d) => ok(d.cut_pcs) && ok(d.cut_loss) && Math.abs(d.cut_loss - d.cut_pcs * rate) > Math.max(1, 0.01 * d.cut_loss));
  const cutRateNote = odd.length ? el('p', {class: 'note', text: `Cut-piece loss is not cut metres × ₹${rate} on ${odd.map((d) => dfmt(d.date)).join(', ')}; check CUT PIC. in the plant's file.`}) : null;

  // 1. volume, loss and what each adds to cost per good pick
  const row = (label, f, k) => [label, A ? na(A[k], f) : NA, na(B[k], f)];
  out.append(card('Quality loss', `${dfmt(cur.date)} and ${pLabel.toLowerCase()} · plant level`,
    table(['', dfmt(cur.date), pLabel], [
      row('B grade, metres', (v) => f0(v) + ' m', 'bm'), row('B grade, share of folded metres', (v) => v.toFixed(2) + '%', 'pctF'), row('Cut pieces, metres', (v) => f0(v) + ' m', 'cp'), row('Cut pieces, share of folded metres', (v) => v.toFixed(2) + '%', 'cpf'), row('B grade + cut pieces, share of folded metres', (v) => v.toFixed(2) + '%', 'tpf'),
      row('B grade revenue loss', rs, 'bl'), row('Cut-piece revenue loss', rs, 'cl'),
      row('B grade adds to cost per good pick', (v) => v.toFixed(2) + ' paise', 'bp'), row('Cut pieces add to cost per good pick', (v) => v.toFixed(2) + ' paise', 'cpp'),
      [el('b', {text: 'Together'}), A ? na(A.tp, (v) => v.toFixed(2) + ' paise') : NA, el('b', {text: na(B.tp, (v) => v.toFixed(2) + ' paise')})]], [1, 2]),
    el('p', {class: 'note', text: `Good pick = A-grade folded pick. Each loss is divided by the A-grade folded picks of the same day or period. B grade is costed at 50% of the quality's rate (the plant's B.LOSS table); cut pieces at a flat ₹${rate} a metre (the plant's rate).`}), cutRateNote));
  if (cMon() && !PB.length) { out.append(el('p', {class: 'empty', text: NO_DAYS})); return out; }   // MB12: the first days of a month, before the register has any

  // 2. daily trends with toggle boxes (weekly on request: each week's figures come from that week's totals)
  const bqPre = preOf(bq.days, PB), bs = (k, sc = 1) => {
    // ratios come from the week's (or 7 days') totals; rupee figures are an average a day
    const sumK = ['bl', 'cl', 'tl'].includes(k), one = (d) => { const v = per([d])[k]; return ok(v) ? v / sc : null; };
    return {get: one, wk: (L) => { const v = per(L)[k]; if (!ok(v)) return null; const n = sumK ? L.filter((d) => ok(one(d))).length : 1; return n ? v / sc / n : null; }};
  };
  const bWk = cWeekly('bq', PB.length);
  out.append(el('div', {class: 'trgrid'},
    card('Quality loss per good pick', bWk ? 'paise, week by week' : 'paise, day by day', dayChart('bq', PB, bqPre, {id: 'bq-p', aria: 'Quality loss per good pick', fmt: (v) => pn(v, 2), onPick: pickDay, spikes: true}, [
      {key: 'b', name: 'B grade', ...bs('bp'), color: CSL.bgrade, avg: true}, {key: 'c', name: 'Cut pieces', ...bs('cpp'), color: CSL.cut, avg: true}, {key: 't', name: 'Together', ...bs('tp'), color: 'var(--muted)', dash: true, avg: true}], ['b', 'c'])),
    card('Quality loss and volume', bWk ? 'week by week · ₹ figures are an average a day' : 'day by day', dayChart('bq', PB, bqPre, {id: 'bq-v', aria: 'Quality loss and volume', fmt: (v) => pn(v, 2), onPick: pickDay,
      // audit D3 (Divyam 21 Dec 2026): the % of folded lines on one panel, the rupee lines on the other, one date axis; one row of boxes
      panels: [{keys: ['pf', 'cpf', 'tpf'], head: '% of folded metres', axisUnit: '%'}, {keys: ['bl', 'cl', 'tl'], head: bWk ? '₹ thousand, average a day' : '₹ thousand'}]}, [
      {key: 'pf', name: 'B grade, % of folded', ...bs('pctF'), color: CSL.bgrade, dash: true},
      {key: 'cpf', name: 'Cut pieces, % of folded', ...bs('cpf'), color: CSL.cut, dash: true},
      {key: 'tpf', name: 'B grade + cut pieces, % of folded', ...bs('tpf'), color: 'var(--muted)', dash: true},
      {key: 'bl', name: 'B grade loss (₹ thousand)', ...bs('bl', 1000), color: CSL.bgrade, avg: true},
      {key: 'cl', name: 'Cut-piece loss (₹ thousand)', ...bs('cl', 1000), color: CSL.cut, avg: true},
      {key: 'tl', name: 'B grade + cut-piece loss (₹ thousand)', ...bs('tl', 1000), color: 'var(--muted)'}], ['bl', 'cl']))));

  // 3. B grade by head group, ranked (denominator: that head group's produced metres on register days)
  const regNote = noReg.length ? `B-grade register ${NA.toLowerCase()} for ${noReg.join(', ')}; those days are left out below.` : null;
  // 12 Nov 2026 (Divyam): rupee impact from the plant's B.LOSS table: each register entry carries its metres × its quality's
  // rupees per metre in that day's B.LOSS (50% of the quality's rate), worked out in the pipeline; without one it is a gap
  // ("—"), never ₹0.
  const eRsA = bgEntryRs(E), eRsV = new Map(E.map((e, i) => [e, eRsA[i]])), eRs = (e) => eRsV.get(e);   // calc.js, tested
  // On a new page the loss has the savings rule's lines (Divyam, 28 Dec 2026: "Yes"), over the register days the loom data holds; a day it does not hold has no picks to divide by, so its loss is left out of the lines and they say over how many days they are
  const bgD = regDays.map((d) => d.date).filter((d) => (D.complete_days || []).includes(d)), bgS = new Set(bgD);
  const bgRule = (L, keep, o = {}) => {
    const V = L.filter((e) => bgS.has(e.date)).map(eRs).filter(ok); if (!V.length) return [];
    const a = V.reduce((x, y) => x + y, 0) / npDaysP(bgD).w, R = npRuleL(a, bgD, keep, o), of = o.one ? ' of the period' : '';
    return !R.length ? [] : bgD.length < regDays.length ? [`${npRs(a)} a day over the ${bgD.length} day${bgD.length === 1 ? '' : 's'} with loom data`, ...R] : bgD.length > 1 ? [`${npRs(a)} a day${of}`, ...R] : R;
  };
  const rsOf = (v, miss, L = []) => !ok(v) ? '—' : miss || L.length ? el('span', {}, rs(v), miss ? el('div', {class: 'note', text: `${miss} entr${miss === 1 ? 'y' : 'ies'} unvalued`}) : null, npRuleN(L)) : rs(v);
  const byHg = {};
  for (const d of regDays) for (const [hg, tm] of Object.entries(bq.hg_m[d.date] || {})) { const g = byHg[hg] = byHg[hg] || {hg, m: 0, prod: 0, n: 0, looms: new Set()}; g.prod += tm || 0; }
  for (const e of E) { const g = byHg[e.hg] = byHg[e.hg] || {hg: e.hg, m: 0, prod: 0, n: 0, looms: new Set()}; g.m += e.m; g.n += 1; if (e.loom != null) g.looms.add(e.loom); const v = eRs(e); if (ok(v)) g.rs = (g.rs || 0) + v; else g.miss = (g.miss || 0) + 1; }
  const hgR = Object.values(byHg).filter((g) => g.m > 0).map((g) => ({...g, pct: g.prod ? 100 * g.m / g.prod : null})).sort((a, c) => (c.pct ?? -1) - (a.pct ?? -1) || c.m - a.m);
  const totB = E.reduce((a, e) => a + e.m, 0);
  if (typeof wkPut === 'function') wkPut('J18', hgR[0] && hgR[0].prod ? {hg: hgR[0].hg, m: hgR[0].m, prod: hgR[0].prod} : null);   // Round J
  // Round C2a (Divyam, 28 Nov 2026, audit #40): ranked bars of the B grade share above the table, the rupee impact beside each
  // (calc.js bgHgBars); a head group with no produced metres on register days has no share: named, not drawn
  const BGB = bgHgBars(hgR);
  out.append(card('B grade by head group', `${span} · ranked by B grade as a share of the head group's produced metres`,
    BGB.bars.length ? hbars(BGB.bars.map((g) => ({label: g.hg, v: g.pct, rs: g.rs, color: CSL.bgrade, onClick: () => goBgLoom(g.hg),
      text: `${g.pct.toFixed(2)}% · ${ok(g.rs) ? rs(g.rs) : '₹ —'}`, title: `${g.hg}: ${g.pct.toFixed(2)}% of its produced metres · ${f0(g.m)} m B grade · rupee impact ${ok(g.rs) ? rs(g.rs) : '— (no B grade rate for it in the plant\'s B.LOSS table)'}${g.miss ? ` (${g.miss} entr${g.miss === 1 ? 'y' : 'ies'} unvalued)` : ''}. Tap for its looms.`})),
      {aria: 'B grade share by head group', axis: 'B grade, % of produced metres', fmt: (v) => v.toFixed(2) + '%', labelW: 150, wideText: true, nameLabel: 'Head group', sortLabel: 'B grade share', sortId: 'cost-bghg',
        sortBases: [{v: 'rs', label: 'Rupee impact', get: (r) => ok(r.rs) ? r.rs : null}]}) : null,
    BGB.out.length ? el('p', {class: 'note', text: `Not drawn, no produced metres on the register days: ${BGB.out.join(', ')}. Next: check the head group in Production by quality head group.`}) : null,
    // Round E1 (audit Q9, Divyam 29 Nov 2026): an entry's quality is its loom's (the loom data), then its name, then its code;
    // an entry whose 4-digit code names another quality is booked by the loom and named here
    (() => { const X = E.filter((e) => e.code_hg); return X.length ? el('p', {class: 'note', text: `Booked by the loom number: ${X.length} entr${X.length === 1 ? 'y' : 'ies'} whose quality code names another quality (${X.slice(0, 4).map((e) => `loom ${e.loom} on ${dfmt(e.date)}, ${e.item}, ${f0(e.m)} m: in ${e.hg}, the code says ${e.code_hg}`).join('; ')}${X.length > 4 ? '; …' : ''}). Next: ask the plant to correct the code in the B-GRADE register.`}) : null; })(),
    hgR.length ? table(['#', 'Head group', ['B grade', 'm'], ['Rupee impact', '₹ B grade loss'], ['Produced', 'm'], ['B grade share', '% of produced'], ['Share of all B grade', '%'], ['Entries', 'looms']],
      hgR.map((g, i) => [String(i + 1), bgHgBtn(g.hg), f0(g.m), rsOf(g.rs, g.miss, bgRule(E.filter((e) => e.hg === g.hg), (x) => x.hg === g.hg)), g.prod ? f0(g.prod) : NA, ok(g.pct) ? g.pct.toFixed(2) + '%' : NA, totB ? (100 * g.m / totB).toFixed(1) + '%' : NA, `${g.n} · ${g.looms.size}`]), [2, 3, 4, 5, 6, 7])
      : el('p', {class: 'empty', text: regDays.length ? 'No B grade in this period.' : `${NA}: no B-grade register for this period.`}),
    el('p', {class: 'note', text: 'Produced metres, not folded: folding is not split by quality. Rupee impact = B grade metres × the quality\'s rupees per metre in that day\'s B.LOSS table (50% of the quality\'s rate); a quality or day missing from B.LOSS shows —. Click a head group for its looms.'}), regNote ? el('p', {class: 'scopenote', text: regNote}) : null));

  // 3b. head group × period: B-grade share of the head group's produced metres, the latest register day on its own at the
  // right and the days before it in 7-day blocks counted back from it (10 Nov 2026), then the whole period.
  { const BK = latestBuckets(PB), G = hgBucketShare(BK, bq.reg || [], bq.hg_m || {});
    const mx = Math.max(0, ...G.rows.flatMap((r) => r.cells.map((c) => c.pct)).filter(ok));
    const lab = (L, i) => i === BK.length - 1 ? `Latest · ${dfmt(L[0])}` : L.length === 1 ? dfmt(L[0]) : shortRange(L[0], L.at(-1));
    const cell = (c, hg, l) => c.prod > 0 ? {text: c.pct.toFixed(2) + '%', level: mx ? c.pct / mx : 0, tone: c.m > 0 ? 'bad' : 'none', title: `${hg}, ${l}: ${f0(c.m)} m B grade of ${f0(c.prod)} m produced = ${c.pct.toFixed(2)}%. Click for its looms.`, onClick: () => goBgLoom(hg)}
      : c.m > 0 ? {none: 'no production', title: `${hg}, ${l}: ${f0(c.m)} m B grade but no production recorded`} : {none: 'not run', title: `${hg} did not run in ${l}`};
    const rows = G.rows.filter((r) => r.m > 0 || r.prod > 0).map((r) => ({hg: r.hg, label: bgHgBtn(r.hg),
      cells: [...r.cells.map((c, i) => cell(c, r.hg, BK[i] ? lab(BK[i], i).replace('Latest · ', '') : '')), cell({m: r.m, prod: r.prod, pct: r.pct}, r.hg, 'the period')]}));
    out.append(card('B grade share by head group: latest day and the rest of the period', `${span} · % of the head group's produced metres · latest register day on its own`,
      rows.length ? heatTable([...BK.map((L, i) => ({label: lab(L, i), unit: i === BK.length - 1 ? 'latest day' : `${L.length} day${L.length === 1 ? '' : 's'}`})), {label: 'Period', unit: 'all days'}], rows, {first: 'Head group'})
        : el('p', {class: 'empty', text: regDays.length ? 'No production by head group in this period.' : `${NA}: no B-grade register for this period.`}),
      rows.length ? heatKey(`strongest red = the highest cell, ${pn(mx, 2)}%`, true, 'grey: not run, or no B grade') : null,
      el('p', {class: 'note', text: 'The latest register day has its own column at the right; the days before it are in 7-day blocks counted back from it (the oldest block can be shorter). Each cell is the head group\'s B-grade metres ÷ the metres it produced on those register days. A head group red block after block has a standing quality problem; red on the latest day only is new. Click a head group or a cell for its looms.'}))); }

  // 4. loom-wise B grade for one head group over the period
  const hgOpts = hgR.map((g) => g.hg);
  // Round L1 (design 4.3): the head group filter is this card's head group, on one width (a loom's width from the loom data);
  // without a filter the card's own pick, on both widths, as before. One control: "<name> · both widths" or "<name> · <width>".
  const bf = hgf(), lw = (l) => l == null || l === '—' ? null : ((D.machine || {})[l] || {}).width;
  if (bf && hgOpts.includes(bf.hg)) BGHG = bf.hg;
  if (!hgOpts.includes(BGHG)) BGHG = hgOpts[0] || '';
  const bfOut = !!bf && !hgOpts.includes(bf.hg);
  const hs = hgfBar(E.map((e) => ({hg: e.hg, width: lw(e.loom)})).filter((x) => x.width != null), {noAll: true, value: 'all|' + BGHG,
    items: hgOpts.map((n) => ({v: 'all|' + n, label: `${n} · both widths`, pick: () => { BGHG = n; }}))});
  const lm = {}, lrs = {}, lmiss = {};
  const lmE = E.filter((x) => x.hg === BGHG && !bfOut && (!bf || String(lw(x.loom)) === bf.w));   // the entries of the table
  for (const e of lmE) { const k = e.loom == null ? '—' : e.loom; lm[k] = (lm[k] || 0) + e.m; const v = eRs(e); if (ok(v)) lrs[k] = (lrs[k] || 0) + v; else lmiss[k] = (lmiss[k] || 0) + 1; }
  const rsTot = Object.values(lrs).reduce((a, x) => a + x, 0), missTot = Object.values(lmiss).reduce((a, x) => a + x, 0);
  const hgTot = Object.values(lm).reduce((a, x) => a + x, 0);
  // the share keeps its divisor (rule 2): the head group's B grade metres on both widths, filtered or not
  const hgAll = bf && !bfOut ? E.filter((x) => x.hg === BGHG).reduce((a, x) => a + x.m, 0) : hgTot;
  const lr = Object.entries(lm).sort((a, c) => c[1] - a[1] || String(a[0]).localeCompare(String(c[0]), undefined, {numeric: true}));
  const lwCard = card('Loom-wise B grade', `${bf ? hgfName(bf) : BGHG ? BGHG + ' · both widths' : NA} · ${span}`,
    hgOpts.length ? el('div', {class: 'toolbar'}, hs) : null,
    bf && !lr.length && hgOpts.length ? hgfEmpty((n) => `No loom on ${n} recorded B grade in this period`, {period: true}) : lr.length ? table(['#', 'Loom', ['B-grade metres produced', 'm'], ['Rupee impact', '₹ B grade loss'], ['Share of B-grade metres produced', `% of ${BGHG}${bf ? ', both widths' : ''}`]],
      [...lr.flatMap(([l, m], i) => {
        const k = String(l), isOpen = BGLOOM === BGHG + '|' + k, name = l === '—' ? 'Loom not recorded' : 'Loom ' + l;
        const btn = el('button', {type: 'button', class: 'lk', 'aria-expanded': isOpen ? 'true' : 'false', title: isOpen ? 'Hide the entries' : 'Show every entry for this loom in the period',
          onclick: () => { BGLOOM = isOpen ? '' : BGHG + '|' + k; render(); }, text: (isOpen ? '▾ ' : '▸ ') + name});
        const row = el('tr', {}, el('td', {text: String(i + 1)}), el('td', {}, btn, l === '—' ? null : el('span', {class: 'note', text: ` (${BGHG === 'Unassigned' ? 'no head group' : BGHG})`})), el('td', {class: 'num', text: f0(m)}), el('td', {class: 'num'}, rsOf(lrs[k], lmiss[k], bgRule(lmE.filter((x) => String(x.loom == null ? '—' : x.loom) === k), (x) => x.hg === BGHG && String(x.loom) === k, {one: true}))), el('td', {class: 'num', text: (100 * m / hgAll).toFixed(1) + '%'}));
        if (!isOpen) return [row];
        const LE = E.filter((x) => x.hg === BGHG && String(x.loom == null ? '—' : x.loom) === k).sort((a, c) => a.date.localeCompare(c.date) || c.m - a.m);
        return [row, el('tr', {class: 'drillrow'}, el('td', {colspan: 5}, el('div', {class: 'note', style: 'margin-bottom:6px', text: `${name}, ${BGHG}: ${LE.length} entries in ${span}`}),
          table(['Date', 'Quality as written', ['B grade', 'm'], ['Rupee impact', '₹'], 'Remark', 'Reason'], LE.map((x) => [dfmt(x.date), x.item || '—', f0(x.m), ok(eRs(x)) ? rs(eRs(x)) : '—', x.remark || '—', (x.cats || ['Other']).join(', ')]), [2, 3])))];
      }),
        el('tr', {}, el('td', {}), el('td', {}, el('b', {text: hgfTot()})), el('td', {class: 'num'}, el('b', {text: f0(hgTot)})), el('td', {class: 'num'}, el('b', {}, rsOf(rsTot, missTot)), npRuleN(bgRule(lmE, (x) => x.hg === BGHG && (!bf || String(x.width) === bf.w)))), el('td', {class: 'num', text: hgAll > 0 && Math.abs(hgTot - hgAll) > 1e-9 ? (100 * hgTot / hgAll).toFixed(1) + '%' : '100%'}))], [2, 3, 4])
      : el('p', {class: 'empty', text: `${NA}: no loom recorded B grade in this period.`}),
    el('p', {class: 'note', text: 'Only looms with B grade in the period are listed. Click a loom to see every register entry for it in the period. From the plant\'s B-grade register.'}));
  lwCard.id = 'bg-loomwise'; out.append(lwCard);

  // 5. reasons, grouped into categories
  const cats = {};
  for (const e of E) for (const c of e.cats || ['Other']) { const o = cats[c] = cats[c] || {c, n: 0, m: 0}; o.n += 1; o.m += e.m; }
  const remarks = {};
  for (const e of E) { const k = e.remark || '(no remark)'; const o = remarks[k] = remarks[k] || {k, n: 0, m: 0}; o.n += 1; o.m += e.m; }
  const cr = (bq.cats || Object.keys(cats)).map((c) => cats[c]).filter(Boolean).sort((a, c) => c.m - a.m);
  out.append(card('B-grade reasons', `${span} · grouped from the register's remarks`,
    cr.length ? hbars(cr.map((o) => ({label: o.c, v: o.m, color: 'var(--bar)', text: `${f0(o.m)} m · ${totB ? (100 * o.m / totB).toFixed(0) + '%' : NA}`,
      title: `${o.c}: named on ${o.n} entr${o.n === 1 ? 'y' : 'ies'} covering ${f0(o.m)} m, ${totB ? (100 * o.m / totB).toFixed(1) + '%' : NA} of the ${f0(totB)} m of B grade`})),
      {aria: 'B-grade reasons, metres', axis: 'B-grade metres where the reason is named', fmt: f0, labelW: 140, nameLabel: 'Reason', sortLabel: 'B-grade metres where named'}) : null,
    cr.length ? table(['Reason', ['Entries', 'count'], ['B grade where named', 'm'], ['Share of B grade', '%']], cr.map((o) => [o.c, String(o.n), f0(o.m), totB ? (100 * o.m / totB).toFixed(1) + '%' : NA]), [1, 2, 3])
      : el('p', {class: 'empty', text: `${NA}: no B-grade register entries in this period.`}),
    cr.length ? table(['Remark as written', ['Entries', 'count'], ['B grade', 'm']], Object.values(remarks).sort((a, c) => c.m - a.m).map((o) => [o.k, String(o.n), f0(o.m)]), [1, 2]) : null,
    el('p', {class: 'note', text: 'Each bar is the B-grade metres whose remark names that reason, and its share of all B grade in the period. A remark naming two problems (for example "lacing & dhagali") counts under both, so the shares add up to more than 100%; that is why there is no running total.'})));

  out.append(el('p', {class: 'scopenote', text: `Cut pieces by head group, by loom and by length: ${NA.toLowerCase()}. The plant records cut pieces only as a daily total in metres, so they stay at plant level.`}));
  const mism = PB.filter((d) => d.reg && ok(d.reg_m) && ok(d.bgrade_m) && Math.abs(d.reg_m - d.bgrade_m) > 0.5);
  if (mism.length) out.append(el('p', {class: 'scopenote', text: 'Register and cost statement differ: ' + mism.map((d) => `${dfmt(d.date)} register ${f0(d.reg_m)} m, cost statement ${f0(d.bgrade_m)} m`).join('; ') + '.'}));
  return out;
}

// MB1 (app audit change 24): the days of a list still new enough for a note at the top of a page (under NOTE_DAYS days old), and Data health's own line for every such day
const NOTE_DAYS = 7, notesNew = (days) => (days || []).filter((d) => ageDays(d) < NOTE_DAYS);
const powerNotes = () => { const L = !isPlant() && COST && COST.pfix && COST.pfix.below || []; return L.length ? el('p', {class: 'note pownote', text: `POWER units, as Actual counts them, below the compressor's own units on ${L.map(dfmt).join(', ')}. Next: check the POWER and Power (Compressor) entries of ${L.length === 1 ? 'that day' : 'those days'} with the plant. (Costing shows this at its top for ${NOTE_DAYS} days after the day.)`}) : null; };
// BM4: the days inside a period with no costing (or no picks): not in its figures, named
const noCost = (L) => L.length ? el('p', {class: 'note', text: `No costing, so not in these figures (never counted as 0): ${L.length > 8 ? `${L.length} days` : L.map(dfmt).join(', ')}. Next: ${tcOwner() ? 'see Files per day on Data health' : 'tell the owner'}.`}) : null;
// The two notes at the top of Costing, also on Money (MB12): the day shown had a shift shut; POWER units below the compressor's own on a day of the last week. null: nothing to say
function cShutNote(cur, own) {   // own: the page Money, whose top compares no picks
  const NL = newestL(), shutC = NL ? cqShutOn(NL, cur.date) : []; return !shutC.length ? null : `Plant shut on ${dfmt(cur.date)}, shift ${shutC.join(' and ')}: a half day's production carries the whole day's fixed cost, so cost per pick made is high for that reason.${own ? '' : ' Picks are compared with half the average of the 7 plant days before.'} The day is kept in costing.`; }
function cPowerNote() { const pfb = !isPlant() && !bPlant() && COST.pfix ? notesNew(COST.pfix.below) : []; return !pfb.length ? null : `On ${pfb.map(dfmt).join(', ')} the Actual POWER units fall below the compressor's own units. Next: check the plant's entry with the plant.`; }
// The Power card, on Costing and, since MB9, under Air and compressor on Floor for those who see money there (checklist row 80)
// day: the heading of its column, 'Today' on Costing (the day picked there), the day itself on Money and on Floor; end: the day its period ends on, the page's own but on Floor, which follows the date chip and picks none here
function powerCard(cur, onPick, day = 'Today', end = cEnd()) {
  if (typeof wkPut === 'function') wkPut('J12', cur.power ? {units: cur.power.units, amount: cur.power.amount, picks: cur.picks} : null);   // its Working, on the day it stands on
  const pfx = !isPlant() && cHasFix() ? ((COST.days || []).find((x) => x.date === cur.date) || {}).pfix || null : null;
  const powPP = (d) => d.power && ok(d.power.amount) && d.picks ? d.power.amount / (d.picks * 1e5) * 100 : null;
  return cardFn(() => { const PP = cPeriod('power', end), pPre = preOf(cDays(), PP), wPk = (d) => d.picks; return card('Power', `POWER line of the costing: units, rate and cost per lakh picks${bTxt()}`, table(['', day], [['Units', f0(cur.power.units)], ['Units per lakh picks', pn(cur.power.per_lakh, 0)], ['Rate per unit', '₹ ' + pn(cur.power.rate, 2)], ['Amount', rs(cur.power.amount)], ['Power cost per pick made', ok(powPP(cur)) ? pn(powPP(cur), 2) + ' paise' : NA], ['₹ per lakh picks', rs(cur.power.rs_lakh)]], [1]),
      perBar('power', end),
      el('h4', {class: 'trh', text: 'Power cost per pick made, paise'}),
      dayChart('power', PP, pPre, {aria: 'Power cost per pick made', fmt: (v) => pn(v, 2), onPick, spikes: true}, [{name: 'Power cost per pick made (paise)', get: powPP, agg: 'w', w: wPk}]),
      el('h4', {class: 'trh', text: 'Units per lakh picks'}),
      dayChart('power', PP, pPre, {aria: 'Power units per lakh picks', fmt: f0, onPick}, [{name: 'Units per lakh picks', get: (d) => d.power.per_lakh, agg: 'w', w: wPk}]),
      pfx ? el('p', {class: 'scopenote', text: !bPlant() ? `Actual: ${f0(pfx.units_entered)} units entered, less ${f0(pfx.units)} (${pn(COST.pfix && COST.pfix.paise, 0)} paise × ${pn(cur.picks, 2)} lakh picks ÷ ₹${pn(cur.power.rate, 2)}) = ${f0(cur.power.units)} units.` : `Plant file: as entered. On Actual the units would be ${f0(pfx.units_entered - pfx.units)}, ${f0(pfx.units)} fewer.`}) : null,
      pfx && pfx.below ? el('p', {class: 'err', text: `On Actual the units (${f0(pfx.units_entered - pfx.units)}) are below the compressor's own units for the day: the POWER or Power (Compressor) entry in the plant's file needs a look.`}) : null,
      !isPlant() && cHasFix() && !pfx ? el('p', {class: 'note', text: 'No POWER correction on this day: both bases agree.'}) : null,
      el('p', {class: 'note', text: `The power line here is the plant's whole electricity bill. The compressor share of it is ${npIs() ? 'under Air and compressor on Floor, Air a loom' : 'analysed on the CFM and Pressure tabs'}.`})); });
}
function pageCosting() {
  const s = el('section', {class: 'page', id: 'costing'});
  if (!COST) {
    if (!COST_LOADING && !COST_ERR) loadCosting();
    s.append(el('div', {}, el('h2', {text: 'Costing'})), COST_ERR ? el('p', {class: 'err', text: COST_ERR}) : el('div', {class: 'loading', text: 'Loading costing data…'}));
    return s;
  }
  const cur = cDay();
  if (!cur) { s.append(el('div', {}, el('h2', {text: 'Costing'}), el('p', {class: 'lead', text: 'No costing day has been published yet.'}))); return s; }
  const D0 = cDays(), last = D0[D0.length - 1];
  const cAge = ageDays(last.date);
  if (cAge > 3) s.append(el('p', {class: 'err', text: `Latest costing day is ${dfmt(last.date)}, ${cAge} days ago: the costing file may be missing or the costing run may have stopped.`}));
  // ---- header and the Day list
  const sel = el('select', {id: 'cday', 'aria-label': 'Costing day'}, D0.slice().reverse().map((d) => el('option', {value: d.date, text: (d.date === last.date ? 'Latest · ' : '') + dfmt(d.date), selected: d.date === cur.date ? true : null})));
  sel.addEventListener('change', () => { CDATE = sel.value === last.date ? '' : sel.value; render(); });
  s.append(el('div', {}, el('h2', {text: `Costing, ${dfmt(cur.date)}${bTxt()}`}),   // Round B1: the heading names the basis for the tiles under it
    el('p', {class: 'lead', text: isPlant() ? 'Why cost per pick made moved, what the plant produced by quality head group, and the lines that drive cost, from the plant\'s costing file. Click any point on a chart to open that day.' : `Why cost per pick made moved, what the plant produced by quality head group, and the lines that drive cost. Built from Unit 2\'s costing on the basis chosen at the top (Actual or Plant file). It runs on its own and is not reconciled with the loom tabs: metres, picks and looms running can differ, because this tab uses the plant\'s production block and the loom tabs use the Toyota reports. Click any point on a chart to open that day.`})));
  s.append(el('div', {class: 'toolbar cdayrow'}, el('label', {for: 'cday', text: 'Day'}), sel,   // Round C1 (#20): on a phone the Day list and the switch share the first row
    el('span', {class: 'pill lime', text: `Costing: up to ${dfmt(last.date)}`}), D && !isPlant() ? el('span', {class: 'pill muted', text: `Looms: up to ${dfmt(D.latest)}`}) : null,
    cur.date !== last.date ? el('button', {class: 'ghost', type: 'button', text: 'Back to latest', onclick: () => { CDATE = ''; render(); }}) : null, basisSeg()));
  // CQ2: a day the plant was shut for a shift is costed whole (its fixed cost was real) and says so
  const shut = cShutNote(cur); if (shut) s.append(el('p', {class: 'note shutnote', text: shut}));
  // Round B1: no Power units switch here any more; the app-wide basis switch sits in the Day row above
  // MB1 (Divyam, 25 Dec 2026; app audit change 24): a note about a day leaves the top of the page NOTE_DAYS after that day; Data health keeps it (powerNotes)
  const pfb = cPowerNote(); if (pfb) s.append(el('p', {class: 'note', text: pfb}));

  const C = costCards(cur);
  s.append(C.tiles());
  // ---- Sheet checks (owner only, 14 Nov 2026): the CPP task's checks of the plant's file, plant file vs recomputed, month to date
  if (!isPlant() && typeof fxIsOwner === 'function' && fxIsOwner()) s.append(...sheetCheckCards(cur));
  s.append(...[moveCard(cur), C.fixvar(), C.cpp(), C.rvc(), C.type(), C.trends(), C.line(), C.twin(), C.prodhg(), C.metq(), C.stock(), bgradeSection(cur), C.month(), costPaceCard(cur)].filter(Boolean));   // costPaceCard: MB4
  if (!isPlant()) { s.append(C.fh()); return s; }   // the plant view ends with who is signed in, not with the file's health
  s.append(el('p', {}, el('span', {class: 'note', text: `Data generated ${COST.generated_at} IST · signed in as ${ME.email} (Plant). `}), el('button', {class: 'ghost', type: 'button', text: 'Sign out', onclick: signOut})));
  return s;
}
// MB12: the tab's cards for one day, each a function that draws it when it is asked for: the tab draws them all, in its own order; the Money page draws the one opened under All analysis
function costCards(cur) {
  const C = {}, dayW = cMon() ? dfmt(cur.date) : 'Today', onDay = cMon() ? `on ${dfmt(cur.date)}` : 'today', D0 = cDays(), idx = D0.indexOf(cur), prev = idx > 0 ? D0[idx - 1] : null, NL = newestL();
  // ---- headline numbers
  // MB5 (app audit change 34): every arrow against the 7 plant days before, as on Actions; a day with one shift shut weighs a half in the picks
  const wt = (d) => NL ? cqDayWt(NL, d) : 1, half = wt(cur.date) < 1, B7 = plantBefore(cur.date), A7 = costPrior(D0.filter((d) => B7.includes(d.date)), wt), p7 = ok(A7.picks) ? A7.picks * wt(cur.date) : null, pk = p7 > 0 ? cur.picks / p7 - 1 : null;
  const nf = B7.filter((d) => ok((fnMap().get(d) || {}).v)).length;
  if (typeof wkPut === 'function') {   // Round J: the figures the tiles and cards below are drawn with, for their Working
    wkPut('J1', {total: cur.total, cut: cur.cut, picks: cur.picks}); wkPut('J2', fnWk(cur));
    wkPut('J3:picks', {picks: cur.picks, prev: p7, n: A7.n, half}); wkPut('J3:total', {total: cur.total, cut: cur.cut, bl: ((cur.lines || []).find((l) => l.n === 'B GRADE') || {}).a, picks: cur.picks, cpp: cur.cpp}); wkPut('J3:m', {metres: cur.metres, picks: cur.picks, looms: cur.looms});
    wkPut('J4', {fixed: cur.fixed_amt, total: cur.total}); wkPut('J5', {amount: cur.mtd.amount, cut: cur.mtd.cut || 0, picks: cur.mtd.picks, days: cur.mtd.days});
    wkPut('J6', cur.ly ? {ly: cur.ly.cpp, lyDate: dfmt(cur.ly.date), cpp: cur.cpp} : null);
    const T = {}; for (const l of cur.lines) T[l.t] = (T[l.t] || 0) + l.a;
    wkPut('J9', {types: ['fixed', 'attendance', 'output', 'lumpy'].filter((t) => t in T).map((t) => ({name: COST.types[t] || t, a: T[t]})), cut: cur.cut, picks: cur.picks});
    wkPut('J10', {date: dfmt(cur.date), fixed: cur.fixed_amt, picks: cur.picks});
    wkPut('J13', cur.labour ? {cost: cur.labour.cost, picks: cur.picks, looms: cur.looms} : null);
    wkPut('J15', cur.stock ? {closing: cur.stock.closing, produced: cur.stock.produced, dispatch: cur.stock.dispatch} : null);
  }
  C.tiles = () => el('div', {class: 'kpis'},
    kpiC('Cost per pick made (incl. cut piece loss)', pn(cur.cpp, 2), 'paise', delta(cur.cpp, A7.cpp, false, (x) => x.toFixed(2), ' paise', A7.n)),
    kpiC('Folded cost per pick', ok(fnV(cur)) ? pn(fnV(cur), 2) : NA, ok(fnV(cur)) ? 'paise' : '', ok(fnV(cur)) ? el('div', {}, delta(fnV(cur), foldNormPer(fnMap(), B7), false, (x) => x.toFixed(2), ' paise', nf), el('div', {class: 'note', text: fnTxt(fnDay(cur))}))
      : `the day's file has no folded cost or OPEX figure. Next: ${tcNext()}`),
    kpiC('Picks', pn(cur.picks, 2), 'lakh', ok(pk) ? chgNone(Math.abs(pk * 100).toFixed(1)) ? noChg(priorVs(A7.n, half)) : el('span', {class: 'delta ' + (pk >= 0 ? 'up-good' : 'up-bad'), text: `${pk >= 0 ? '▲ +' : '▼ −'}${Math.abs(pk * 100).toFixed(1)}% ${priorVs(A7.n, half)}`}) : null),
    // MB1 (app audit change 4): the total the cost per pick is made of, so the one ÷ the Picks tile is the other; the file's smaller total and the difference are in its Working
    kpiC('Total cost (incl. cut piece loss)', rs(costTot(cur)), '', delta(costTot(cur), A7.total, false, rs, '', A7.n)),
    kpiC('Metres produced', f0(cur.metres), 'm', `${pn(cur.looms, 1)} looms running · ${f0(cur.ppl)} picks per loom`),
    kpiC('Fixed per day', pc(cur.fixed_share), '', `${rs(cur.fixed_amt)} of the day's cost does not change with output`),
    kpiC('Month to date', pn(cur.mtd.cpp, 2), 'paise', `as folded ${pn(cur.mtd.fcpp, 2)}: ÷ the picks folded this month`),
    cMon() ? null : kpiC('Same day last month', cur.ly ? pn(cur.ly.cpp, 2) : NA, cur.ly ? 'paise' : '', cur.ly ? `${dfmt(cur.ly.date)} · ${sg(cur.cpp - cur.ly.cpp)} paise now` : (cur.date.slice(0, 7) === COST_FROM.slice(0, 7) ? 'no data until 1 Dec: this tab starts on 1 Nov' : 'no costing day for that date')));   // MB12 (app audit change 21): no tile of it on Money; it is in the Working of the cost per pick made, and line by line in its own card

  // ---- 2. fixed against variable
  // Round C2a (Divyam, 28 Nov 2026, audit #30): one segmented bar of the cost types above the table (calc.js costTypeSplit, the
  // table's own figures): each part its paise per pick and share of the day's cost
  // BM chain BM4: its own period; over a period each type's rupees added ÷ the days' picks added (costTypePer, calc.js), never an average of daily paise
  C.fixvar = () => cardFn(() => {
  const FP = cPeriod('fixvar');
  if (cPer('fixvar') !== 'day') {
    if (!FP.length) return card('Fixed against variable cost', `each line is tagged once${bTxt()}`, perBar('fixvar'), el('p', {class: 'empty', text: 'No costing day on the days picked. Next: pick another period above.'}));
    const X = costTypePer(FP), sum = X.split.reduce((a, o) => a + (ok(o.pp) ? o.pp : 0), 0), a0 = FP[0].date, a1 = FP[FP.length - 1].date, no = [...daysMissing(a0, a1, FP.map((d) => d.date)), ...X.out].sort();
    const one = FP.flatMap((d) => d.lines.filter((l) => l.spike && l.a > (l.avg || 0)).map((l) => `${dfmt(d.date)} ${l.n} ${rs(l.a)}`)), nw = [...new Set(FP.flatMap((d) => d.lines.filter((l) => l.new).map((l) => l.n)))];
    return card('Fixed against variable cost', `${a0 === a1 ? dfmt(a0) : `${dfmt(a0)} – ${dfmt(a1)}`} · ${X.n} costing day${X.n === 1 ? '' : 's'} · each line is tagged once${bTxt()}`, perBar('fixvar'),
      segBar(X.split.map((o) => ({label: COST.types[o.t] || o.t, v: o.pp, color: CT_COLS[o.t] || 'var(--muted)', text: `${pn(o.pp, 2)} paise · ${pc(o.share)}`})),
        {aria: 'The period\'s cost per pick made split by cost type', total: `${pn(sum, 2)} paise a pick before the cut piece loss`, empty: 'No expense line in this period. Next: see Files per day on Data health.'}),
      table(['Type', ['Amount', '₹ in the period'], ['Share', '% of cost'], ['Per pick', 'paise'], 'Largest lines'],
        X.split.map((o) => [COST.types[o.t], rs(o.a), pc(o.share), pn(o.pp, 2), o.lines.slice(0, 3).map((l) => `${l.n} ${rs(l.a)}`).join(' · ')]), [1, 2, 3]),
      el('p', {class: 'note', text: `Per pick = the type's rupees over the period ÷ the period's ${pn(X.picks, 2)} lakh picks, not an average of daily figures. Fixed lines move cost per pick made only through volume, so this separates "we spent more" from "we made less". Lumpy lines are a bill on some days and nothing on others, so a longer period evens them out.`}),
      one.length ? el('p', {class: 'scopenote', text: `One-off lines in the period: ${one.slice(0, 6).join('; ')}${one.length > 6 ? `; and ${one.length - 6} more` : ''}. Read them as timing, not a trend.`}) : null,
      nw.length ? el('p', {class: 'scopenote', text: `New expense line${nw.length === 1 ? '' : 's'} in the period: ${nw.join(', ')}. Shown as lumpy until ${nw.length === 1 ? 'it is' : 'they are'} tagged.`}) : null,
      noCost(no));
  }
  const CTS = costTypeSplit(cur.lines, cur.total, cur.picks), ctSum = CTS.reduce((a, o) => a + (ok(o.pp) ? o.pp : 0), 0);
  const spikes = cur.lines.filter((l) => l.spike), newL = cur.lines.filter((l) => l.new);
  return card('Fixed against variable cost', `${dfmt(cur.date)} · each line is tagged once${bTxt()}`, perBar('fixvar'),
    segBar(CTS.map((o) => ({label: COST.types[o.t] || o.t, v: o.pp, color: CT_COLS[o.t] || 'var(--muted)', text: `${pn(o.pp, 2)} paise · ${pc(o.share)}`})),
      {aria: 'The day\'s cost per pick made split by cost type', total: `${pn(ctSum, 2)} paise a pick before the cut piece loss`, empty: 'No expense line on this day. Next: see Files per day on Data health.'}),
    table(['Type', ['Amount', '₹'], ['Share', '% of cost'], ['Per pick', 'paise'], 'Largest lines'],
      CTS.map((o) => [COST.types[o.t], rs(o.a), pc(o.share), pn(o.pp, 2), o.lines.slice(0, 3).map((l) => `${l.n} ${rs(l.a)}`).join(' · ')]), [1, 2, 3]),
    el('p', {class: 'note', text: 'Fixed lines move cost per pick made only through volume, so this separates "we spent more" from "we made less". Lumpy lines are a bill on some days and nothing on others.'}),
    spikes.length ? el('p', {class: 'scopenote', text: `One-off day: ${spikes.map((l) => `${l.n} ${rs(l.a)} against a ${rs(l.avg)} daily average`).join('; ')}. Read a jump in these lines as timing, not a trend. With lumpy lines spread over the month, cost per pick made is ${pn(cur.cpp_smooth, 2)} paise against ${pn(cur.cpp, 2)}.`}) : el('p', {class: 'note', text: `With lumpy lines spread over the month, cost per pick made is ${pn(cur.cpp_smooth, 2)} paise against ${pn(cur.cpp, 2)} as booked.`}),
    newL.length ? el('p', {class: 'scopenote', text: `New expense line${newL.length === 1 ? '' : 's'} ${onDay}: ${newL.map((l) => l.n).join(', ')}. Shown as lumpy until it is tagged.`}) : null);
  });

  // ---- 3. trends. Every chart or group of charts has its own period switch (perBar), kept with the email.
  const onPick = pickDay;
  const per = (g) => { const P = cPeriod(g); return {P, dates: P.map((d) => d.date), pre: preOf(cDays(), P)}; };
  const wPk = (d) => d.picks, wFpk = (d) => (fnDay(d) || {}).nf;   // CQF: the picks a day's folded cost is over
  // cost per pick: month to date by default (starts again on the 1st), any period on request; series switched with toggle boxes
  const {P: M, pre: mPre} = per('cpp'), ym0 = cur.date.slice(0, 7);
  const first = cDays()[0] ? cDays()[0].date : ym0 + '-01', fy = +first.slice(0, 4), fm = +first.slice(5, 7);
  const lyFrom = dfmt(`${fm === 12 ? fy + 1 : fy}-${String(fm === 12 ? 1 : fm + 1).padStart(2, '0')}-01`);
  const lyOff = M.some((d) => d.ly && ok(d.ly.cpp)) ? null : (M.every((d) => d.date.slice(0, 7) === first.slice(0, 7)) ? `no data until ${lyFrom}, because this tab holds data from ${monthName(first)} onward.` : 'not available for this period.');
  C.cpp = () => cardFn(() => card('Cost per pick made', `paise, incl. cut piece loss${bTxt()}`, perBar('cpp'),
    dayChart('cpp', M, mPre, {id: 'cpp', w: Math.round(Math.max(340, Math.min(1000, (document.documentElement.clientWidth || 1000) - (document.documentElement.clientWidth >= 1024 ? 300 : 64)))), h: (document.documentElement.clientWidth || 1000) < 700 ? 260 : 280, aria: 'Cost per pick made', fmt: (v) => pn(v, 1), onPick, fine: (document.documentElement.clientWidth || 1000) < 700 ? 5 : 8, spikes: true}, [
      {key: 'cpp', name: 'Cost per pick made', get: (d) => d.cpp, agg: 'w', w: wPk, color: CSL.cpp, avg: true},
      {key: 'fcpp', name: 'Folded', get: fnV, agg: 'w', w: wFpk, color: CSL.fcpp, dash: true, avg: true},
      {key: 'mtd', name: 'Month-to-date cost per pick made', get: (d) => d.mtd.cpp, agg: 'last', color: 'var(--muted)', dash: true, avg: false, per: false},
      {key: 'mtdf', name: 'Month-to-date folded, as folded', get: (d) => d.mtd.fcpp, agg: 'last', color: CSL.mtdf, dash: true, avg: false, per: false},
      {key: 'ly', name: 'Same day last month', get: (d) => d.ly ? d.ly.cpp : null, agg: 'w', w: (d) => d.ly ? d.ly.picks : null, color: CSL.ly, off: lyOff, avg: false}], ['cpp', 'fcpp'])));   // K chain R2: its chart boxes redraw this card alone (cardFn); its period stays on render()
  C.rvc = () => { if (typeof fxCostChart !== 'function') return null; const X = cMon() ? per('rvc') : {P: M, pre: mPre}; return cardFn(() => fxCostChart(X.P, X.pre, cMon() ? perBar('rvc') : null)); };   // R2: realisation against cost per pick (owner, analysis on)
  C.type = () => cardFn(costTypeCard);   // K chain R2: its period and boxes redraw this card alone
  { const {P, pre} = per('trends'), wkNote = cWeekly('trends', P.length) ? ', weekly: average a day' : '';
    C.picks = () => card('Picks per day', 'lakh picks, whole plant' + wkNote, dayChart('trends', P, pre, {aria: 'Picks per day', fmt: (v) => pn(v, 1), onPick}, [{name: 'Picks', get: wPk}]));
    C.trends = () => el('div', {class: 'stack'}, perBar('trends'), el('div', {class: 'trgrid'}, C.picks(),
      card('Fixed-cost absorption', 'fixed cost per pick made against picks: each extra lakh picks spreads the fixed cost thinner', dayChart('trends', P, pre, {aria: 'Fixed cost per pick made', fmt: (v) => pn(v, 1), onPick, spikes: true}, [{name: 'Fixed cost per pick made (paise)', get: (d) => d.picks ? d.fixed_amt / (d.picks * 1e5) * 100 : null, agg: 'w', w: wPk}])))); }

  // single expense line
  const names = [...new Set(cDays().slice(-30).flatMap((d) => d.lines.map((l) => l.n)))].sort();
  if (!names.includes(CLINE)) CLINE = names.includes('POWER') ? 'POWER' : names[0];
  if (CLINE === 'PACKING' && !CLINE_SET && names.includes('POWER')) CLINE = 'POWER';
  const lsel = el('select', {id: 'cline', 'aria-label': 'Expense line'}, names.map((n) => el('option', {value: n, text: n, selected: n === CLINE ? true : null})));
  lsel.addEventListener('change', () => { CLINE = lsel.value; CLINE_SET = true; render(); });
  // search beside the dropdown: typing narrows the dropdown; Enter (or a single match) opens that line
  const lmsg = el('span', {class: 'note'});
  const lfind = el('input', {type: 'search', id: 'clfind', class: 'csearch', placeholder: 'Search lines', 'aria-label': 'Search expense lines', value: CLQ, autocomplete: 'off'});
  const narrow = () => {
    const q = lfind.value.trim().toUpperCase(), hits = names.filter((n) => !q || n.toUpperCase().includes(q));
    lsel.replaceChildren(...(hits.length ? hits : names).map((n) => el('option', {value: n, text: n, selected: n === CLINE ? true : null})));
    lmsg.textContent = !q ? '' : hits.length ? `${hits.length} line${hits.length === 1 ? '' : 's'} match` : 'No line matches; showing all.';
    return hits;
  };
  const openLine = (n) => { if (!n || n === CLINE) return; CLINE = n; CLINE_SET = true; render(); const f = document.getElementById('clfind'); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } };
  lfind.addEventListener('input', () => { CLQ = lfind.value; const h = narrow(); if (h.length === 1) openLine(h[0]); });
  lfind.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const h = narrow(); if (h.length) openLine(h.includes(CLINE) ? CLINE : h[0]); } });
  if (CLQ) narrow();
  const lv = (d, k) => { const l = d.lines.find((x) => x.n === CLINE); return l ? l[k] : null; };
  if (typeof wkPut === 'function') wkPut('J11', {date: dfmt(cur.date), n: CLINE, a: lv(cur, 'a'), picks: cur.picks});   // Round J
  C.line = () => cardFn(() => { const {P: PLn, pre: lnPre} = per('line'); return card('Any single expense line', `Day amount and paise per pick${CLINE === 'POWER' ? bTxt() : ''}`, el('div', {class: 'toolbar'}, el('label', {for: 'clfind', text: 'Line'}), lfind, lsel, lmsg), perBar('line'),
    el('div', {class: 'trgrid'}, el('div', {}, el('h4', {class: 'trh', text: cWeekly('line', PLn.length) ? '₹ a day, average of the week' : '₹ a day'}), dayChart('line', PLn, lnPre, {aria: CLINE + ' amount', fmt: (v) => rs(v), onPick}, [{name: CLINE + (cWeekly('line', PLn.length) ? ' (₹, average a day)' : ' (₹)'), get: (d) => lv(d, 'a')}])),
      el('div', {}, el('h4', {class: 'trh', text: 'Paise per pick'}), dayChart('line', PLn, lnPre, {aria: CLINE + ' per pick', fmt: (v) => pn(v, 2), onPick, spikes: true}, [{name: CLINE + ' (paise per pick)', get: (d) => lv(d, 'pp'), agg: 'w', w: wPk}]))),
    CLINE === 'POWER' && cHasFix() && !isPlant() ? el('p', {class: 'note', text: bPlant() ? 'POWER is shown as the plant entered it (Plant file). Pick Actual at the top for it less the POWER correction.' : 'POWER is shown on Actual: the plant\'s units less the POWER correction. Pick Plant file at the top to see it as entered.'}) : null); });

  // ---- 4. power (cost line) and labour, above production
  // K chain R2: Power and Labour each work out their own period inside their card (cardFn), so a period click redraws that card alone
  // Round B1: the day's POWER correction, from the Actual set (a Plant file day carries none of its own)
  C.power = () => powerCard(cur, onPick, dayW);
  C.labour = () => cardFn(() => { const {P: PL, pre: lPre} = per('labour'); return card('Labour', 'attendance and cost from the costing\'s labour lines', table(['', dayW], [['Headcount on salary lines', f0(cur.labour.head)], ['Labour cost', rs(cur.labour.cost)], ['Labour cost per pick made', pn(cur.labour.per_pick, 2) + ' paise'], ['Labour cost per running loom', rs(cur.labour.per_loom)]], [1]),
      perBar('labour'),
      el('h4', {class: 'trh', text: 'Labour cost per pick made, paise'}),
      dayChart('labour', PL, lPre, {aria: 'Labour cost per pick made', fmt: (v) => pn(v, 2), onPick, spikes: true}, [{name: 'Labour cost per pick made (paise)', get: (d) => d.labour.per_pick, agg: 'w', w: wPk}]),
      PL.some((d) => ok(d.labour && d.labour.head)) ? el('div', {}, el('h4', {class: 'trh', text: 'Headcount on salary lines'}), dayChart('labour', PL, lPre, {aria: 'Headcount', fmt: f0, onPick}, [{name: cWeekly('labour', PL.length) ? 'Headcount (average a day)' : 'Headcount', get: (d) => d.labour.head}])) : null); });
  C.twin = () => el('div', {class: 'trgrid'}, C.power(), C.labour());

  // ---- 5. production by head group
  const hgRows = cur.hg, pv = prev ? Object.fromEntries(prev.hg.map((h) => [h.hg, h])) : {};
  const ym = cur.date.slice(0, 7);
  // BM chain BM4 (Divyam, 22 Dec 2026): its own period (Today or Month to date before it): the Day, or the metres, picks and loom-days of the period's costing days added
  C.prodhg = () => cardFn(() => {
  const HP = cPeriod('prodhg'), hper = cPer('prodhg'), hday = hper === 'day', hE = cEnd().date, ag = hday ? [] : prodPer(HP), totM = ag.reduce((a, g) => a + g.tm, 0), totP = ag.reduce((a, g) => a + g.pp, 0), h0 = HP.length ? HP[0].date : cur.date, h1 = HP.length ? HP[HP.length - 1].date : cur.date;
  if (typeof wkPut === 'function') { const h = !hday ? null : hgRows.find((x) => ok(x.conv) && x.hg !== 'Unassigned'); wkPut('J14', h ? {hg: h.hg, tm: h.tm, ppi: h.ppi, cpp: cur.cpp} : null); }   // Round J
  // Round A8 (scope item 3; Divyam, 25 Nov 2026): the owner's Folded cost per pick and Target folded cost columns (paise),
  // all widths together by the quality's Style-map name; the day, Month to date, or (BM4) the period; a name with no match "—", named
  const wd = hday ? 'the day' : hper === 'mtd' ? 'month to date' : 'the period', FQ = typeof fxCostFq === 'function' ? fxCostFq(hday ? cur.date : hE, hper === 'mtd', hday || hper === 'mtd' ? null : {from: h0, to: h1}) : null, fqH = FQ ? [['Folded cost per pick', `paise, ${wd}`], ['Target folded cost', `paise, ${wd}`]] : [];
  const fqN = (cols) => FQ ? [...cols, cols.length + 1, cols.length + 2] : cols;
  const fqNote = () => FQ ? el('p', {class: 'note', text: `Folded cost per pick and Target folded cost (owner only): the Actions view Folded cost per pick by quality's All widths figures${hday ? ' for the day' : hper === 'mtd' ? ', month to date' : ' for the same days'}, each quality across both widths by its head group's Style-map name, in paise per A-grade folded pick (not per metre).${FQ.miss.length ? ` No match in the loom data, so "—": ${FQ.miss.join(', ')}. Next: check the name against the Style map on Head-group links.` : ''}`}) : null;
  // Round C2a (Divyam, 28 Nov 2026, audit #31): ranked bars of metres above the table, day and night in two shades, each with
  // its share of all metres (calc.js prodBars, the table's figures). No money: the owner columns stay in the table.
  // WD1 (Divyam, 24 Dec 2026, spec section 3): the loom width beside every head group: where it ran in the loom data (the costing file has none)
  const roots = Object.fromEntries([...HP, cur].flatMap((d) => d.hg || []).map((h) => [h.hg, h.root])), gw = (h) => h.hg === 'Unassigned' ? h.hg : withW(h.hg, hgWidths(roots[h.hg] || h.hg));
  const prodChart = (R) => {
    const B = prodBars(R); if (!B.length) return null;
    const dn = (r) => ok(r.dm) && ok(r.nm) && Math.abs(r.dm + r.nm - r.tm) < 1;
    return el('div', {}, hbars(B.map((r) => ({label: gw(r), v: r.tm, dm: r.dm, nm: r.nm, segs: dn(r) ? [{name: 'Day', v: r.dm, color: 'var(--bar)'}, {name: 'Night', v: r.nm, color: 'var(--bar)', op: 0.5}] : null,
      text: `${f0(r.tm)} m · ${pc(r.share)}`, title: `${r.hg}: ${f0(r.tm)} m${dn(r) ? ` (day ${f0(r.dm)}, night ${f0(r.nm)})` : ''} · ${pc(r.share)} of all metres`})),
      {aria: 'Metres by quality head group, day and night', axis: 'metres', fmt: f0, labelW: 200, wideText: true, nameLabel: 'Head group', sortLabel: 'Metres', sortId: 'cost-prodhg',
        sortBases: [{v: 'day', label: 'Day metres', get: (r) => r.dm}, {v: 'night', label: 'Night metres', get: (r) => r.nm}]}),
      B.some((r) => !dn(r)) ? el('p', {class: 'note', text: `One colour, no day and night split in the file: ${B.filter((r) => !dn(r)).map((r) => r.hg).join(', ')}. Next: the metres are in the table.`}) : null,
      el('div', {class: 'legend'}, el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--bar)'}), 'Day'), el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--bar);opacity:.5'}), 'Night'), el('span', {class: 'lg', text: 'beside each bar: metres · share of all metres'})));
  };
  // CQF (spec 13.2): the names the app matched itself, and how much of the period has no head group yet
  const autoTag = (names) => { const A = matchedIn(names); return A.length ? el('span', {class: 'pill muted autohg', text: 'matched by the app', title: `Matched to this head group by the app: ${A.map((m) => `${m.style} (${MATCH_BY[m.by] || m.by}, from ${dfmt(m.first)})`).join('; ')}. A head group given on Actions always wins.`}) : null; };
  const unmNote = (g, tot) => !g || !(g.tm > 0) ? null : el('p', {class: 'note', text: `Not matched to a head group yet: ${f0(g.tm)} m${tot > 0 ? ` (${pc(g.tm / tot)} of all metres)` : ''}, ${[...g.names].join(', ')}. Next: ${isPlant() || !canEdit() ? 'tell the owner' : 'approve or pick one under Needs a head group on Actions'}.`});
  if (!hday && !ag.length) return card('Production by quality head group', 'whole plant, both widths together', perBar('prodhg'), el('p', {class: 'empty', text: 'No costing day on the days picked. Next: pick another period above.'}));
  if (!hday) return card('Production by quality head group', `${hper === 'mtd' ? `${dfmt(hE.slice(0, 7) + '-01')} – ${dfmt(hE)} · month to date` : h0 === h1 ? dfmt(h0) : `${dfmt(h0)} – ${dfmt(h1)}`} · whole plant, both widths together · sorted by metres`, perBar('prodhg'), prodChart(ag),
    table(['Head group', ['Metres', 'day / night'], ['Total', 'm'], ['Share', '% of metres'], ['Picks', 'lakh'], ['Share', '% of picks'], ['Average looms', 'a day'], ['Metres per loom-day', 'm'], ...fqH],
      ag.map((g) => [el('span', {}, el('b', {text: gw(g)}), autoTag(g.names), el('div', {class: 'note', text: [...g.names].join(', ')})), `${f0(g.dm)} / ${f0(g.nm)}`, f0(g.tm), pc(g.tm / totM), pn(g.pp, 2), pc(totP ? g.pp / totP : null), pn(mtdDaily(g.loomdays, HP.length), 1), f0(g.tm / (g.loomdays || 1)), ...(FQ ? FQ.cells(g.hg) : [])]), fqN([1, 2, 3, 4, 5, 6, 7])), unmNote(ag.find((g) => g.hg === 'Unassigned'), totM), fqNote(),
    el('p', {class: 'note', text: `${HP.length} costing day${HP.length === 1 ? '' : 's'}${hper === 'mtd' ? ` of ${monthName(hE)}` : ''}. Average looms = loom-days ÷ ${hper === 'mtd' ? 'the month\'s costing days so far' : 'the period\'s costing days'}. Converting cost per metre is a day figure: ${cMon() ? `pick "${pmDayNm('prodhg')}" above` : 'switch to Last day'} to see it.`}),
    noCost(daysMissing(hper === 'mtd' ? hE.slice(0, 7) + '-01' : h0, h1, HP.map((d) => d.date))));
  return card('Production by quality head group', `${dfmt(cur.date)} · whole plant, both widths together · sorted by metres${bTxt()}`, perBar('prodhg'), prodChart(hgRows),
    table(['Head group', ['Metres', 'day / night'], ['Total', 'm'], ['vs previous day', 'm'], ['Picks', 'lakh'], ['Share', '% of picks'], ['Looms', 'running'], ['Metres per loom', 'm'], ['Converting cost', '₹ per metre'], ...fqH],
      hgRows.map((h) => [el('span', {}, el('b', {text: gw(h)}), autoTag(h.names), el('div', {class: 'note', text: h.names.join(', ')})), `${f0(h.dm)} / ${f0(h.nm)}`, f0(h.tm), pv[h.hg] ? ((h.tm - pv[h.hg].tm) >= 0 ? '+' : '−') + f0(Math.abs(h.tm - pv[h.hg].tm)) : 'new', pn(h.pp, 2), pc(h.share), pn(h.looms, 2), f0(h.mpl), ok(h.conv) ? pn(h.conv, 2) : '—', ...(FQ ? FQ.cells(h.hg) : [])]), fqN([1, 2, 3, 4, 5, 6, 7, 8])), unmNote(hgRows.find((h) => h.hg === 'Unassigned'), hgRows.reduce((a, h) => a + (h.tm || 0), 0)), fqNote(),
    el('p', {class: 'note', text: `Converting cost per metre = the day's cost per pick made (${pn(cur.cpp, 2)} paise) × the quality's picks per inch, so it differs between groups only through picks per inch. The width beside a name is where it ran in the loom data; a quality on both widths (190 + 280) counts once. Click a point on a chart below to open another day.`}),
    (() => { const R = hgRows.filter((h) => ok(h.conv) && h.hg !== 'Unassigned').sort((a, c) => c.conv - a.conv || a.hg.localeCompare(c.hg));
      return R.length ? el('div', {}, el('h4', {class: 'trh', text: 'Converting cost per metre'}),
        hbars(R.map((h) => ({label: gw(h), v: h.conv, color: 'var(--bar)', text: '₹' + pn(h.conv, 2), title: `${h.hg}: ₹${pn(h.conv, 2)} a metre = ${pn(cur.cpp, 2)} paise × ${pn(h.ppi, 1)} picks per inch · ${f0(h.tm)} m ${onDay}`})),
          {aria: 'Converting cost per metre by head group', axis: '₹ per metre', fmt: (v) => pn(v, 2), labelW: 200, nameLabel: 'Head group', sortLabel: 'Converting cost per metre'})) : null; })());
  });
  const hgNames = [...new Set(cDays().slice(-30).flatMap((d) => d.hg.map((h) => h.hg)))].sort();
  if (!hgNames.includes(CHSEL)) CHSEL = (cur.hg[0] || {}).hg || hgNames[0];
  const hsel = el('select', {id: 'chg', 'aria-label': 'Head group'}, hgNames.map((n) => el('option', {value: n, text: n, selected: n === CHSEL ? true : null})));
  hsel.addEventListener('change', () => { CHSEL = hsel.value; render(); });
  const hv = (d, k) => { const h = d.hg.find((x) => x.hg === CHSEL); return h ? h[k] : null; };
  C.metq = () => cardFn(() => { const {P, pre} = per('hg');   // K chain R2: its period redraws this card alone
  return card('Metres per day, one head group', 'metres a day for the head group chosen' + (cWeekly('hg', P.length) ? ' · weekly: average a day' : ''), el('div', {class: 'toolbar'}, el('label', {for: 'chg', text: 'Head group'}), hsel), perBar('hg'), dayChart('hg', P, pre, {aria: 'Metres for ' + CHSEL, fmt: f0, onPick}, [{name: CHSEL, get: (d) => hv(d, 'tm')}])); });
  // ---- 4b. stock and dispatch (full width). Stock days = closing stock ÷ metres produced a day; dispatch % = dispatched ÷ produced, month to date.
  const sumK = (L, k) => { const v = L.map((d) => d.stock[k]).filter(ok); return v.length ? v.reduce((a, x) => a + x, 0) : null; };
  const mtdOf = (d) => D0.filter((x) => x.date.slice(0, 7) === d.date.slice(0, 7) && x.date <= d.date);
  const {P, pre} = per('stock'), sWk = cWeekly('stock', P.length);
  const st = cur.stock, MD = mtdOf(cur), mProd = sumK(MD, 'produced'), mFold = sumK(MD, 'folding'), mDisp = sumK(MD, 'dispatch');
  const sDays = (d) => ok(d.stock.closing) && d.stock.produced ? d.stock.closing / d.stock.produced : null;
  const dPct = (d) => { const L = mtdOf(d), pr = sumK(L, 'produced'), dp = sumK(L, 'dispatch'); return ok(dp) && pr ? 100 * dp / pr : null; };
  const avgProd = ok(mProd) && MD.length ? mProd / MD.length : null;
  const dd = (v) => ok(v) ? v.toFixed(1) + ' days' : NA, pp1 = (v) => ok(v) ? v.toFixed(1) + '%' : NA;
  C.stock = () => cardFn(() => { const {P, pre} = per('stock'), sWk = cWeekly('stock', P.length);   // K chain R2: its period redraws this card alone
  return card('Stock and dispatch', `metres · ${dfmt(cur.date)} and ${monthName(cur.date)} to date`,
    table(['', dayW, 'Month to date'], [
      ['Produced', f0(st.produced), f0(mProd)], ['Folded', f0(st.folding), f0(mFold)], ['Dispatched', f0(st.dispatch), f0(mDisp)],
      ['Closing stock', f0(st.closing), ''], ['RFD stock', f0(st.rfd), ''], ['Produced but not folded', '', f0(st.backlog)],
      ...(typeof fxStockRows === 'function' ? fxStockRows(st, cur, MD) : []),   // R2: the stock valued at prevailing rate (owner, analysis on)
      [el('b', {text: 'Stock days'}), el('b', {text: dd(sDays(cur))}), dd(ok(st.closing) && avgProd ? st.closing / avgProd : null)],
      [el('b', {text: 'Dispatch %'}), ok(st.dispatch) && st.produced ? pp1(100 * st.dispatch / st.produced) : NA, el('b', {text: pp1(ok(mDisp) && mProd ? 100 * mDisp / mProd : null)})]], [1, 2]),
    el('p', {class: 'note', text: `Stock days = closing stock ÷ metres produced: ${cMon() ? 'the day' : 'today'}'s production in the ${dayW} column, the month's average a day in the Month to date column. Dispatch % = metres dispatched ÷ metres produced, month to date (${dayW} column: the day alone).`}),
    perBar('stock'),
    el('div', {class: 'sdgrid'},
      el('div', {}, el('h4', {class: 'trh', text: sWk ? 'Closing stock, m, end of week' : 'Closing stock, m'}), dayChart('stock', P, pre, {w: 520, h: 300, aria: 'Closing stock', fmt: f0, onPick}, [{name: 'Closing stock (m)', get: (d) => d.stock.closing, agg: 'last'}])),
      el('div', {}, el('h4', {class: 'trh', text: sWk ? 'RFD stock, m, end of week' : 'RFD stock, m'}), dayChart('stock', P, pre, {w: 520, h: 300, aria: 'RFD stock', fmt: f0, onPick}, [{name: 'RFD stock (m)', get: (d) => d.stock.rfd, agg: 'last', color: CC[1]}])),
      el('div', {}, el('h4', {class: 'trh', text: sWk ? 'Produced and dispatched, m, average a day' : 'Produced and dispatched, m'}), dayChart('stock', P, pre, {id: 'stock-pd', w: 520, h: 300, aria: 'Produced and dispatched', fmt: f0, onPick}, [{key: 'p', name: 'Produced (m)', get: (d) => d.stock.produced, color: 'var(--muted)'}, {key: 'd', name: 'Dispatched (m)', get: (d) => d.stock.dispatch, color: CC[2]}])),
      el('div', {}, el('h4', {class: 'trh', text: 'Stock days'}), dayChart('stock', P, pre, {w: 520, h: 300, aria: 'Stock days', fmt: (v) => pn(v, 1), onPick}, [{name: 'Stock days', get: sDays,
        wk: (L) => { const c = L.map((d) => d.stock.closing).filter(ok), pr = L.map((d) => d.stock.produced).filter((v) => ok(v) && v > 0); return c.length && pr.length ? c[c.length - 1] / (pr.reduce((a, x) => a + x, 0) / pr.length) : null; }}])),
      el('div', {}, el('h4', {class: 'trh', text: 'Dispatch %, month to date'}), dayChart('stock', P, pre, {w: 520, h: 300, fit: true, axisUnit: '%', aria: 'Dispatch percent month to date', fmt: (v) => pn(v, 1) + '%', onPick}, [{name: 'Dispatch % (month to date)', get: dPct, agg: 'last', avg: false, per: false}])))); });

  // ---- 6. month to date table
  const lines = cur.lines.slice().sort((a, c) => c.mt - a.mt);
  // Round C2a (Divyam, 28 Nov 2026, audit #42): ranked bars of each line's month-to-date paise per pick above the table, with its
  // share of the month's cost (calc.js mtdLineBars: the table's rows, the tail in "Other lines", then the cut piece loss)
  const MLB = mtdLineBars(cur.lines, cur.mtd.picks, cur.mtd.cut || 0, 14).filter((r) => ok(r.pp) && r.mt > 0);
  // Round E1 (audit W1/Q8): every "Average a day" = the month's figure ÷ its costing days so far (calc.js mtdDays, mtdDaily)
  const MTDD = mtdDays(D0.map((x) => x.date), cur.date), avgD = (v) => rs(mtdDaily(v, MTDD.n));
  const restMt = lines.slice(14).reduce((a, l) => a + l.mt, 0), mCut = cur.mtd.cut || 0;
  C.month = () => card('Month to date', `${MTDD.n} costing day${MTDD.n === 1 ? '' : 's'} of ${dfmt(ym + '-01').split(' ')[1]}${bTxt()}`,
    MLB.length ? hbars(MLB.map((r) => ({label: r.label, v: r.pp, color: r.cut ? CSL.cut : r.other ? 'var(--muted-2)' : CSL.cost, text: `${pn(r.pp, 2)} · ${pc(r.share)}`,
      title: `${r.label}: ${pn(r.pp, 2)} paise per pick this month · ${rs(r.mt)} · ${pc(r.share)} of the month's cost incl. cut piece loss`})),
      {aria: 'Month-to-date paise per pick by expense line', axis: 'paise per pick, month to date', fmt: (v) => pn(v, 2), labelW: 150, wideText: true, nameLabel: 'Line', sortLabel: 'Paise per pick, month', sortId: 'cost-mtdl'}) : null,
    table(['Line', [dayW, '₹'], ['Average a day', '₹'], ['Month total', '₹'], ['Per pick, month', 'paise']],
      [...lines.slice(0, 14).map((l) => [l.n, rs(l.a), avgD(l.mt), rs(l.mt), pn(l.mt / (cur.mtd.picks * 1e5) * 100, 2)]),
        lines.length > 14 ? ['Other lines (' + (lines.length - 14) + ')', rs(lines.slice(14).reduce((a, l) => a + l.a, 0)), avgD(restMt), rs(restMt), pn(lines.slice(14).reduce((a, l) => a + l.mt, 0) / (cur.mtd.picks * 1e5) * 100, 2)] : null,
        ['Cut piece loss', rs(cur.cut || 0), avgD(mCut), rs(mCut), pn((cur.mtd.cut || 0) / (cur.mtd.picks * 1e5) * 100, 2)],
        el('tr', {}, el('td', {}, el('b', {text: 'Total incl. cut piece loss'})), el('td', {class: 'num', text: rs(cur.total + (cur.cut || 0))}), el('td', {class: 'num', text: avgD(ok(cur.mtd.amount) ? cur.mtd.amount + mCut : null)}), el('td', {class: 'num', text: rs(cur.mtd.amount + (cur.mtd.cut || 0))}), el('td', {class: 'num', text: pn(cur.mtd.cpp, 2)}))].filter(Boolean), [1, 2, 3, 4]),
    el('p', {class: 'note', text: `Average a day = the month total ÷ the ${MTDD.n} costing day${MTDD.n === 1 ? '' : 's'} so far${isPlant() ? '' : ', the same on both bases'}.${MTDD.out.length ? ` Not costing days: ${MTDD.out.map((x) => dfmt(x)).join(', ')} (left out of costing by a day rule, or no costing file). Next: ${isPlant() ? 'tell the owner if one of them should have been costed' : 'a missing file shows in Files per day on Data health'}.` : ''}`}));

  // ---- 7. file health (not in the plant view)
  const H = D0.slice(-14).reverse();
  C.fh = () => card('File health', 'One line per day. It reports and never corrects; full validation stays with the costing analysis task.',
    table(['Day', 'Layout', 'Own checks', ['Checks not agreeing', 'count'], 'Error cells', 'New lines', ['Corrected vs plant file', '₹, month total']],
      H.map((d) => { const ck = d.health.checks || {}; const bad = Object.keys(ck).filter((k) => !ck[k].ok); const names = {lines: 'lines ≠ total', cpp: 'total ÷ picks ≠ cost per pick made', prog: 'progressive ≠ previous total'};
        return [el('span', {style: 'white-space:nowrap', text: dfmt(d.date)}), el('span', {class: 'pill good', text: 'recognised'}),
          !Object.keys(ck).length ? '—' : bad.length ? el('span', {class: 'pill warn', title: bad.map((k) => ck[k].note).join(' | '), text: bad.map((k) => names[k] || k).join(', ')}) : el('span', {class: 'pill good', title: Object.values(ck).map((c) => c.note).join(' | '), text: `${Object.keys(ck).length} agree`}),
          d.health.mismatch == null ? '—' : String(d.health.mismatch), d.health.errors && d.health.errors.length ? el('span', {class: 'pill warn', title: d.health.errors.join(' | '), text: d.health.errors.length + ' flagged'}) : el('span', {class: 'pill good', text: 'none'}),
          d.health.new_lines && d.health.new_lines.length ? d.health.new_lines.join(', ') : '—', ok(d.health.corrected_gap) ? sg(d.health.corrected_gap, 0) : '—']; }), [3, 6]),
    el('p', {class: 'note', text: 'Own checks, run by the app on every day: the expense lines add to TOTAL AMOUNT (within ₹1); TOTAL AMOUNT ÷ PICK equals the sheet\'s COST PER PICK; PROGRESSIVE equals the previous day\'s TOTAL column. Hover a pill for the figures.'}),
    (COST.skipped || []).length ? el('p', {class: 'scopenote', text: 'Not logged: ' + COST.skipped.map((d) => `${dfmt(d)} (${(COST.skipped_why[d] || []).join(', ')} not found)`).join('; ') + '. The tab keeps the last logged day until it is fixed.'}) : null,
    (COST.excluded || []).length ? el('p', {class: 'scopenote', text: 'Left out of costing (day rules in the Config sheet\'s Settings tab): ' + COST.excluded.map(dfmt).join(', ') + '. These days are in no figure on this tab, month to date included.'}) : null,
    el('p', {class: 'note', text: `Data generated ${COST.generated_at} IST. The B-grade register comes from the plant's own costing.xlsx; labour detail by person, beam changes and the planning sheet are not on this tab yet.`}));
  return C;
}

// ---------------------------------------------------------------- Sheet checks (Divyam, 14 Nov 2026; owner only)
// Three cards for the costing day picked. The database returns app_data 'cost_checks' to the owner only (0015); the plant view
// and every other role never get here. Arithmetic: calc.js sheetChecks / sheetPlantVs / sheetMtd. Gaps show "—", never 0.
// Names on screen: "Plant file" (costing.xlsx as uploaded) and "Recomputed" (the app's re-working of it, COST.days_entered, the
// Plant file basis of the app-wide switch). Actual is Recomputed + the power fix (COST.days), named in a footnote.
const scRecomputed = () => (cHasFix() ? COST.days_entered : COST.days) || [];
const rs2 = (x) => !ok(x) ? '—' : (x < 0 ? '−₹' : '₹') + Math.abs(x).toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const scFmt = (v, unit) => !ok(v) ? '—' : unit === 'rs' ? rs2(v) : unit === 'picks' ? f0(v) : v.toFixed(3);
const scSigned = (v, unit) => (v > 0 ? '+' : '−') + scFmt(Math.abs(v), unit).replace('−', '');
const scDiffCell = (r, unit) => r.state === 'gap' ? el('span', {class: 'pill muted', text: '—'})
  : r.state === 'agree' ? el('span', {class: 'pill good', text: 'agrees'})
  : el('b', {class: 'diffcell', 'data-sort': String(r.d), text: scSigned(r.d, unit)});
// Day rules (Diwali break, 14 Nov 2026): the expected part of a difference, and what is left of it.
const scExpCell = (r, unit) => r.exp === null ? el('span', {class: 'pill muted', title: 'a plant file the day rules need has not been read', text: '—'})
  : !ok(r.exp) || Math.abs(r.exp) < SC_TOL[unit] ? '' : el('span', {'data-sort': String(r.exp), text: scSigned(r.exp, unit)});
const scLeftCell = (r, unit) => r.state === 'expected' ? el('span', {class: 'pill info', text: 'as expected'})
  : r.state !== 'differ' ? '' : !ok(r.left) ? el('span', {class: 'pill muted', text: '—'})
  : el('b', {class: 'diffcell', 'data-sort': String(r.left), text: scSigned(r.left, unit)});
const SC_UNIT = {rs: '₹', picks: 'picks', paise: 'paise'};
// The Sheet checks card's New / Standing / All switch (Divyam, 16 Nov 2026): opens on New on every load, not saved per email.
let SCMODE = 'new';
const SCMODES = [['new', 'New'], ['standing', 'Standing'], ['all', 'All']];
function sheetCheckCards(cur) {
  const d = cur.date;
  if (!CCHK) return [card('Sheet checks', `${dfmt(d)} · owner only`, el('p', {class: 'empty', text: `${NA} yet: the sheet checks arrive with the next costing run.`}))];
  const day = (CCHK.days || {})[d] || null;
  const R = CCHK.rules || null, adj = sheetAdjust(CCHK.days || {}, R, d), dp = sheetDoublePay(CCHK.days || {}, R, d);
  const fileNote = !day || !day.plant_read ? `the plant's costing.xlsx for ${dfmt(d)} has not been read yet` : !day.plant ? `no cost statement could be read from the plant's costing.xlsx for ${dfmt(d)}` : '';
  const out = [];
  // (a) the CPP task's checks of the file: only findings that can change a figure the app shows (16 Nov 2026), New first
  const C = sheetChecks(day && day.checks, SCMODE);
  if (!C) out.push(card('Sheet checks', `${dfmt(d)} · the costing run's checks of the plant's costing.xlsx · owner only`,
    el('p', {class: 'empty', text: `— Not checked: the costing run has not validated the plant's file for ${dfmt(d)} yet.${cMon() ? ' Next: pick another day above.' : ''}`})));
  else {
    const k = C.counts, sev = {ERROR: ['bad', 'Error'], WARN: ['warn', 'Warning']}, T = C.tabs;
    const seg = el('div', {class: 'seg', role: 'group', 'aria-label': 'Findings shown'}, SCMODES.map(([v, t]) =>
      el('button', {type: 'button', 'aria-pressed': C.mode === v ? 'true' : 'false', text: `${t} (${T[v]})`, onclick: () => { SCMODE = v; render(); }})));
    const none = C.mode === 'new' ? (T.standing ? `Nothing new that can change a figure. ${T.standing} standing: pick Standing to see ${T.standing === 1 ? 'it' : 'them'}.` : 'Nothing new or standing that can change a figure: nothing to act on for this day.')
      : C.mode === 'standing' ? (T.new ? `Nothing standing that can change a figure. ${T.new} new: pick New to see ${T.new === 1 ? 'it' : 'them'}.` : 'Nothing standing or new that can change a figure: nothing to act on for this day.')
      : 'No errors or warnings that can change a figure in the plant\'s file for this day: nothing to act on.';
    out.push(card('Sheet checks', `${dfmt(d)} · the costing run's checks of the plant's costing.xlsx · owner only`,
      k ? el('div', {class: 'kpis sc'}, kpiC('New errors', String(k.errors_new), '', `${k.errors - k.errors_new} standing`), kpiC('New warnings', String(k.warnings_new), '', `${k.warnings - k.warnings_new} standing`))
        : el('p', {class: 'err', text: 'The counts could not be read from the checks\' summary; the list below is what the log holds.'}),
      el('div', {class: 'toolbar'}, seg),
      C.rows.length ? table(['Line', 'Where', 'What the file shows'], C.rows.map((f) => [
        el('div', {}, el('b', {text: f.label || '—'}), el('div', {style: 'margin-top:4px;display:flex;gap:4px;flex-wrap:wrap'},
          el('span', {class: 'pill ' + sev[f.sev][0], text: sev[f.sev][1]}), scNotChecked(f) ? el('span', {class: 'pill muted', title: 'this check could not run on the file; it counts as a warning', text: 'Not checked'}) : null,
          f.status === 'new' ? el('span', {class: 'pill info', text: 'New'}) : el('span', {class: 'pill muted', text: 'Standing'}))),
        [f.sheet, f.cell].filter(Boolean).join(' ') || '—',
        el('div', {}, el('div', {text: f.msg}), scFigText(f.fig) ? el('div', {class: 'note', style: 'margin:4px 0 0', text: `Can change: ${scFigText(f.fig)}.`}) : null)]))
        : el('p', {class: 'empty', text: none}),
      C.unlisted ? el('p', {class: 'note', text: `${C.unlisted} more are not listed here; they are in the Validation tab of the month's cost-per-pick log.`}) : null,
      C.hidden ? el('p', {class: 'note', text: `${C.hidden} more finding${C.hidden === 1 ? '' : 's'} cannot change the app's figures; ${C.hidden === 1 ? 'it is' : 'they are'} in the Validation tab of the month's cost-per-pick log.`}) : null,
      !C.classified ? el('p', {class: 'note', text: 'Checked before 16 Nov 2026: every finding is listed, also those that cannot change a figure, and the counts cover them all. The list is narrowed once this day is checked again (Daily run with validate_days, RUNBOOK 3b3); nothing to do here.'}) : null,
      el('p', {class: 'note', text: 'New = first seen in this day\'s file; Standing = the previous day\'s file had the same finding on the same line, with the same figures. The counts above are the findings that can change a figure and do not follow the New / Standing / All switch. The checks report and never change the plant\'s file.'})));
  }
  // (a2) day rules: the expected adjustment in the plant's month totals, and the previous day's double pay line by line
  if (adj || dp) out.push(dayRulesCard(d, adj, dp, R));
  // (b) plant file vs recomputed, line by line
  const rec = scRecomputed().find((x) => x.date === d) || null;
  const V = day && day.plant ? sheetPlantVs(day.plant, rec, adj) : null;
  if (typeof wkPut === 'function') { const r = V && (V.rows.find((x) => x.state === 'differ') || V.rows.find((x) => x.state !== 'gap'));   // Round J
    wkPut('J19', r ? {what: `${r.line}, ${r.fig}`, file: r.plant, calc: r.corr, exp: r.exp, unit: r.unit, agree: r.state === 'agree'} : null); }
  const xc = !!V && V.rows.some((r) => r.exp === null || (ok(r.exp) && Math.abs(r.exp) >= SC_TOL[r.unit]));
  const fix = COST.pfix && ok(COST.pfix.paise) ? `${pn(COST.pfix.paise, 0)} paise a pick off the POWER line` : 'the POWER correction';
  out.push(card('Plant file vs recomputed', `${dfmt(d)} · Plant file = costing.xlsx as uploaded · Recomputed = the app's re-working of it, before the POWER correction (the Plant file basis)`,
    !V ? el('p', {class: 'empty', text: `— ${fileNote || `no recomputed costing for ${dfmt(d)}`}.${cMon() ? ` Next: ${tcNext()}.` : ''}`})
      : el('div', {}, el('div', {class: 'toolbar'}, el('span', {class: 'pill ' + (V.differ ? 'warn' : 'good'), text: V.differ ? `${V.differ} figure${V.differ === 1 ? '' : 's'} differ${xc ? ' beyond the expected part' : ''}` : xc ? 'No difference beyond the expected part' : 'Every figure agrees'}),
          V.expected ? el('span', {class: 'pill info', text: `${V.expected} differ as expected`}) : null,
          V.gap ? el('span', {class: 'pill muted', text: `${V.gap} not in one of the two`}) : null, el('span', {class: 'note', text: `${V.agree} agree`})),
        table(['Line', 'Figure', 'Plant file', 'Recomputed', 'Difference', ...(xc ? ['Expected', 'Unexplained'] : [])], V.rows.map((r) => [r.line === 'COST PER PICK' ? 'COST PER PICK (sheet row, excl. cut piece loss)' : r.line, `${r.fig}${r.unit === 'rs' ? '' : ', ' + SC_UNIT[r.unit]}`, scFmt(r.plant, r.unit), scFmt(r.corr, r.unit), scDiffCell(r, r.unit),
          ...(xc ? [scExpCell(r, r.unit), scLeftCell(r, r.unit)] : [])]), xc ? [2, 3, 4, 5, 6] : [2, 3, 4])),
    el('p', {class: 'note', text: `Difference = plant file − recomputed. Day = AMOUNT, Progressive = PROGRESSIVE, Month = TOTAL column. Lines with the same name are added together. COST PER PICK here is the sheet's own row (TOTAL AMOUNT ÷ PICK), without the cut piece loss that the tab's headline cost per pick made adds. Realisation and profit use Recomputed with ${fix}, which this card does not compare.${xc ? ' Expected = the day rules\' adjustment (days left out of costing, the correct double pay; see Day rules above) and, on TOTAL AMOUNT, the plant\'s POWER (COMPRESSOR) counted again (it is inside POWER). Unexplained = difference − expected.' : ''}`})));
  // (c) month to date, file vs correct
  const M = day && day.plant ? sheetMtd(day.plant, scRecomputed(), d, adj, R) : null;
  const ttl = 'Month to date: file vs correct', sub = `1–${dfmt(d)} · the plant file's TOTAL column against the sum of the recomputed day amounts`;
  if (!M && typeof wkPut === 'function') wkPut('J20', null);   // MB13B: no file, no figures: never those of the day looked at before
  if (!M) out.push(card(ttl, sub, el('p', {class: 'empty', text: `— ${fileNote || 'no plant file for this day'}.${cMon() ? ` Next: ${tcNext()}.` : ''}`})));
  else {
    const T = M.total, xm = !!adj || Math.abs(M.comp || 0) >= SC_TOL.rs;
    if (typeof wkPut === 'function') wkPut('J20', T.state === 'gap' ? null : {file: T.file, correct: T.correct});   // Round J
    const ex = (r) => xm ? [scExpCell(r, 'rs'), scLeftCell(r, 'rs')] : [];
    const rows = [...M.lines.map((r) => [r.line, rs2(r.file), rs2(r.correct), scDiffCell(r, 'rs'), ...ex(r)]),
      ...M.expected.map((r) => [r.line, rs2(r.file), rs2(r.correct), scDiffCell(r, 'rs'), ...ex(r)]),
      ...M.gaps.map((r) => [r.line, rs2(r.file), rs2(r.correct), scDiffCell(r, 'rs'), ...(xm ? ['', ''] : [])]),
      Math.abs(M.comp || 0) >= SC_TOL.rs ? [el('i', {text: 'POWER (COMPRESSOR) counted again in TOTAL AMOUNT'}), '', '', scDiffCell({state: 'differ', d: M.comp}, 'rs'), ...ex({state: 'expected', d: M.comp, exp: M.comp})] : null,
      ok(M.rest) && M.rest !== 0 ? [el('i', {text: 'TOTAL AMOUNT itself (not from a line)'}), '', '', scDiffCell({state: 'differ', d: M.rest}, 'rs'), ...(xm ? ['', scLeftCell({state: 'differ', d: M.rest, left: M.rest}, 'rs')] : [])] : null,
      el('tr', {}, el('td', {}, el('b', {text: 'Total (TOTAL AMOUNT)'})), el('td', {class: 'num', text: rs2(T.file)}), el('td', {class: 'num', text: rs2(T.correct)}), el('td', {class: 'num'}, scDiffCell(T, 'rs')),
        ...(xm ? [el('td', {class: 'num'}, scExpCell(T, 'rs')), el('td', {class: 'num'}, scLeftCell(T, 'rs'))] : []))].filter(Boolean);
    const sgn = (v) => (v > 0 ? '+' : '−') + rs(Math.abs(v)).replace('−', '');
    out.push(card(ttl, sub + (M.adj && M.adj.excluded.length ? ` (${M.adj.excluded.map(dfmt).join(', ')} left out)` : ''),
      el('div', {class: 'kpis sc sc4'}, kpiC('File, month total', rs(T.file), '', 'TOTAL AMOUNT, TOTAL column'), kpiC('Correct', rs(T.correct), '', M.missing.length ? 'days missing' : `${M.days} day${M.days === 1 ? '' : 's'} added`),
        kpiC('File minus correct', T.state === 'gap' ? '—' : T.state === 'agree' ? 'agrees' : sgn(T.d), '', T.state === 'differ' ? (T.d > 0 ? 'the file shows more' : 'the file shows less') : T.state === 'expected' ? 'all of it expected' : ''),
        xm ? kpiC('Beyond the expected part', !ok(T.left) || T.state === 'gap' ? '—' : Math.abs(T.left) < SC_TOL.rs ? 'none' : sgn(T.left), '', ok(T.exp) ? `expected ${sgn(T.exp)}` : 'expected part —')
          : kpiC('Cost per pick made, month', pn(M.cpp.file, 2), 'paise', ok(M.cpp.correct) ? `correct ${pn(M.cpp.correct, 2)} · excl. cut piece loss` : 'correct —')),
      M.missing.length ? el('p', {class: 'err', text: `— Correct month to date not worked out: no recomputed costing for ${M.missing.map(dfmt).join(', ')}. A missing day is never counted as zero.`}) : null,
      M.missing.length ? null : (M.lines.length || M.expected.length || M.gaps.length || (ok(M.rest) && M.rest !== 0) || Math.abs(M.comp || 0) >= SC_TOL.rs || T.state === 'differ')
        ? table(['Line', ['File', '₹'], ['Correct', '₹'], 'Difference', ...(xm ? ['Expected', 'Unexplained'] : [])], rows, xm ? [1, 2, 3, 4, 5] : [1, 2, 3])
        : el('p', {class: 'empty', text: 'Every line\'s month total in the file matches the sum of its day amounts.'}),
      el('p', {class: 'note', text: 'Lines responsible: lines whose month total in the file differs from the sum of their day amounts, biggest first. "TOTAL AMOUNT itself" is the part of the difference no line explains: the file\'s TOTAL column does not add up its own lines. A line missing from a day\'s statement counts nothing for that day.' +
        (xm ? ' Expected = the day rules\' adjustment (see Day rules) and the plant\'s POWER (COMPRESSOR) counted again in TOTAL AMOUNT (it is inside POWER, never a cost). Unexplained = difference − expected.' : '') +
        (xm ? ` Month cost per pick made: file ${pn(M.cpp.file, 2)} paise, correct ${ok(M.cpp.correct) ? pn(M.cpp.correct, 2) : '—'} (excl. cut piece loss).` : '')})));
  }
  return out;
}

// Day rules card (owner only): what the plant's month totals carry that costing leaves out, and the previous day's double pay
// in this day's PROGRESSIVE, line by line (calc.js sheetAdjust / sheetDoublePay).
function dayRulesCard(d, adj, dp, R) {
  const why = R && R.reason ? ` (${R.reason})` : '';
  const sgn = (v) => !ok(v) ? '—' : (v > 0 ? '+' : '−') + rs2(Math.abs(v)).replace('−', '');
  const body = [];
  if (adj) {
    const rows = [];
    if (adj.excluded.length) rows.push([`Days left out of costing: ${adj.excluded.map(dfmt).join(', ')}${why}`, 'the plant\'s day amounts on those days', rs2(adj.excl)]);
    if (adj.doubled.length) rows.push([`Double pay for ${adj.doubled.map(dfmt).join(', ')}`, 'the correct double: each day\'s single amount on the double-pay lines', rs2(adj.dbl)]);
    rows.push([el('b', {text: 'Expected in the plant\'s month totals'}), `by ${dfmt(d)}; costing counts none of it`, el('b', {text: rs2(adj.total)})]);
    body.push(el('h4', {class: 'trh', text: 'Expected adjustment'}),
      adj.missing.length ? el('p', {class: 'err', text: `— Not worked out: the plant's costing.xlsx for ${adj.missing.map(dfmt).join(', ')} has not been read. Nothing is guessed.`}) : null,
      el('div', {class: 'nosort'}, table(['What', 'Basis', ['Amount', '₹']], rows, [2])));   // rows are figures, not a list to sort
  }
  if (typeof wkPut === 'function') { const r = dp && dp.rows && dp.rows.find((x) => x.state !== 'gap');   // Round J
    wkPut('J21', r ? {line: r.line, expected: r.expected, added: r.added, prevDate: dfmt(dp.from)} : null); }
  if (dp) {
    const head = `The double pay for ${dfmt(dp.from)} in ${dfmt(d)}'s PROGRESSIVE`;
    if (!dp.rows) body.push(el('h4', {class: 'trh', text: head}), el('p', {class: 'empty', text: `— Not checked: ${dp.why}.`}));
    else body.push(el('h4', {class: 'trh', text: head}),
      el('div', {class: 'kpis sc'}, kpiC('Lines that miss it', String(dp.misses), '', dp.misses ? 'reconciliation issues' : 'every line as it should be'),
        kpiC('Short', dp.short ? sgn(dp.short) : 'none', '', 'lines booked too little'), kpiC('Over', dp.over ? sgn(dp.over) : 'none', '', 'lines booked too much'),
        kpiC('Net gap', dp.misses ? sgn(dp.net) : 'none', '', `correct double ${rs2(dp.expected)} · plant added ${rs2(dp.added)}`)),
      table(['Line', ['Correct double', '₹'], ['Plant added', '₹'], 'Gap'], dp.rows.map((r) => [r.nth > 1 ? `${r.line} (2nd line)` : r.line, rs2(r.expected), rs2(r.added),
        r.state === 'gap' ? el('span', {class: 'pill muted', text: '—'}) : r.state === 'agree' ? el('span', {class: 'pill good', text: 'as it should be'}) : el('b', {class: 'diffcell', 'data-sort': String(r.gap), text: sgn(r.gap)})]), [1, 2, 3]),
      el('p', {class: 'note', text: `Correct double = ${dfmt(dp.from)}'s single amount, on every line above the salary TOTAL except ${(R.double_except || []).join(', ') || 'none'}${(R.double_extra || []).length ? `, plus ${R.double_extra.join(', ')}` : ''}. Plant added = ${dfmt(d)}'s PROGRESSIVE − ${dfmt(dp.from)}'s TOTAL column. Gap = plant added − correct double. The plant will not re-send sheets; costing counts these days at single cost either way.`}));
  }
  return card('Day rules', `${dfmt(d)} · days left out and double pay (Config sheet Settings tab) · owner only`, ...body);
}

// ---------------------------------------------------------------- Compressor power: money on the CFM and Pressure tabs
// Power (Compressor) kWh and rupees (D.power, from 5 Nov 2026: the power register's on 5-19 Nov (Round U), else the costing sheet's). One compressor serves both widths,
// so the day's kWh is spread over the whole floor's air (all looms, both widths).
let POWER_PCT = 7;   // compressor energy saved per 1 kgf/cm² of pressure; set on the Targets tab
// CQ chain CQ4 (Divyam, 23 Dec 2026): the compressor's set point left the app: nobody can say what it is, at any time. The saved
// history (table compsp_history, the targets row compsp__kgf) stays in the database, unused. What the looms see of the pressure: calc.js linePress.
// The energy rate for the CFM saving, per day (calc.js cpFit): the slope of the compressor's kWh against the floor's air on every day with
// both (D.power.days and the loom-days that ran), steps in the base load allowed; worked once per data load.
let ER_MEMO = {key: null, ser: null, all: null};
function erSer() {
  if (ER_MEMO.key !== D) ER_MEMO = {key: D, ser: cpSeries(D), all: new Map()};
  return ER_MEMO.ser;
}
const erDay = (date) => !D || !date ? null : cpFit(erSer(), date);
// Every day against what was expected of it, up to the day shown (calc.js cpDays), for the owner's fitted line
function erAll() { const S = erSer(); if (!ER_MEMO.all.has(D.latest)) ER_MEMO.all.set(D.latest, cpDays(S, D.latest)); return ER_MEMO.all.get(D.latest); }
// The rate a CFM saving uses on a day: kWh per ft³, and per 1,000 ft³
const erK = (date) => { const f = erDay(date); return f ? f.k : null; };
const erRateOf = (date) => { const f = erDay(date); return f ? f.rate : null; };
const erWord = (f) => f && f.used === 'slope' ? 'the fitted slope' : 'an estimated slope';
// The Energy rate tile's note: over how many days, and the R². Round W (20 Nov 2026): plain words for plant staff; R² glossed where it shows
const erHeld = (f) => f.why === 'few' ? `a line needs ${LIM('er_min_days')} days` : f.why === 'flat' ? 'the air hardly moves on these days' : f.why === 'low' ? `the line's own slope is under ${f2(CP.lo)}` : 'the line\'s own slope is over the average';
const erShort = (f) => !f || f.used === 'none' ? 'an estimate: no day with both a compressor reading and loom data yet'
  : f.used === 'slope' ? `slope of a line through ${f.n} days: the extra kWh per extra 1,000 ft³ · R² ${f2(f.r2)} (1.00 = every day on the line)`
  : `an estimate from ${f.n} day${f.n === 1 ? '' : 's'}: ${erHeld(f)}`;
// Round X: the same note in a few words for a phone (below 560 px, .nm in style.css); the Working (E9) keeps the full story.
const erPhone = (f) => !f || f.used === 'none' ? 'an estimate: no reading yet' : f.used === 'slope' ? `line through ${f.n} days · fit ${f2(f.r2)} (1.00 = every day on it)` : `an estimate: ${f.why === 'few' ? 'too few days for a line' : f.why === 'flat' ? 'the air hardly moves' : 'slope out of range'}`;
const erNote = (f) => el('div', {class: 'note nm'}, el('span', {class: 'lgl', text: erShort(f)}), el('span', {class: 'sml', text: erPhone(f) + ' · details in the Working (the = mark)'}));
// The figures the Working (E9) shows for the rate on a day
const erWk = (f, date) => !f ? null : {date: dfmt(date), used: f.used, why: f.why, n: f.n, from: f.from ? dfmt(f.from) : '', to: f.to ? dfmt(f.to) : '', level: f.level, rate: f.rate, raw: f.raw, avg: f.avg, r2: f.r2, steps: Math.max(0, f.seg.length - 1), min: LIM('er_min_days')};
// In words, for notes and the Working: which rate it is and what it rests on.
function erHow(f) {
  if (!f || f.used === 'none') return `an estimated slope of ${f2(CP.lo)}: no day from 5 Nov 2026 with a compressor reading and loom data yet`;
  const span = `${f.n} day${f.n === 1 ? '' : 's'}, ${dfmt(f.from)} – ${dfmt(f.to)}`;
  return f.used === 'slope' ? `the fitted slope over ${span} (kWh = ${f0(f.level)} + ${f2(f.b)} × air in 1,000 ft³; R² ${f2(f.r2)})` : `an estimated slope over ${span}, because ${erHeld(f)}`;
}
// Cost per pick saved, in paise per pick on the costing basis: rupees saved ÷ picks of the same scope and day, where picks are
// fabric picks ÷ 39.37 (= metres × picks per inch, the costing sheet's PROD PICK), so it compares with the Costing tab's cost per pick.
const cPicks = (L) => L.reduce((a, x) => a + (ok(x.fpicks) ? x.fpicks : (x.picks || 0)), 0) / 39.37;
const floorPicks = (date) => cPicks(ldAll(D).filter((x) => x.date === date && (x.run > 0 || x.plant)));   // MB2: every pick the plant made, a loom whose reading is missing by the plant's own figure
const ppS = (rupees, picks) => ok(rupees) && picks > 0 ? 100 * rupees / picks : null;
const pzD = (...v) => v.some((x) => ok(x) && x !== 0 && Math.abs(x) < 0.1) ? 3 : 2;
const pz = (x, d) => !ok(x) ? '—' : x.toFixed(d || pzD(x));
const pzR = (a, b) => Math.abs(b - a) < 0.0005 ? pz(a) : `${pz(a, pzD(a, b))}–${pz(b, pzD(a, b))}`;
const ppTxt = (rupees, picks) => { const v = ppS(rupees, picks); return ok(v) ? pz(v) + ' paise/pick' : ''; };
const withPP = (money, rupees, picks) => { const t = ppTxt(rupees, picks); return t ? el('span', {}, money, el('div', {class: 'note', text: t})) : money; };
const compDay = (date) => compDayOf(date, erDay);   // the compressor's day a saving is valued on (jobs.js)
// Round U: where a day's compressor kWh comes from (src 'register': the 5-19 Nov 2026 backfill, costing.py comp_backfill)
function compSrc(d) { const p = ((D.power && D.power.days) || {})[d]; return p && p.src === 'register' ? 'the weaving compressor\'s meter reading' : 'the costing sheet\'s Power (Compressor) line'; }
function compNote(c, date) {
  if (!c && npNoRs()) return `The compressor's kWh start on 5 Nov 2026. What a saving is in kWh shows once a day has both a compressor reading and its loom files. Next: ${tcNext()}.`;
  if (!c) return `Compressor power (kWh and rupees) starts on 5 Nov 2026: the weaving compressor's meter readings for 5–19 Nov, then the costing sheet's Power (Compressor) line. The money figures appear once a day with a compressor reading has loom data. Next: ${tcNext()}.`;
  return `Uses the compressor's ${f0(c.kwh)} kWh (${compSrc(c.date)}) at ₹${f2(c.rate)} a unit on ${dfmt(c.date)}${c.exact ? '' : ` (the latest day with a compressor reading; ${dfmt(date)} is not in the costing sheet yet)`}, spread over the ${f0(c.ft3 / 1000)} thousand ft³ the floor drew. Money figures are for one day and ×${LIM('month_days')} for a month at that day's level.`;
}
// Round A2 (Divyam, 24 Nov 2026): the money tiles of "If every loom ran at its reference CFM" (and, from the Pressure push,
// its pressure twin). The Energy saved and Money saved tiles are gone: Cost per pick saved's note carries the rupees and kWh
// a day. Compressor, that day keeps its rupees; its note gives the kWh and the compressor's cost per pick on the whole floor's
// picks that day (both widths, one compressor) in place of the ₹ a unit, and names the day when it is not the day shown.
// kwh: the energy saved a day; picks: the picks the saving is spread over (paise per pick); rate: the Energy rate tile too.
// The new pages (change 21, MB15A): one tile, Saved a day, by the savings rule: rupees a day for all the looms, then paise across the unit (every pick it made that day), paise on the picks of the width shown, rupees a
// loom (frame.js npRuleL). Cost per pick saved and In a month are in its Working. The plant's has the same saving in units of power. on: the day the saving is of; keep: the looms it is of.
function worthTiles(c, kwh, picks, scope, date, rate, extra, on, keep) {   // extra: more words in the brackets (Pressure: the share of the compressor's energy)
  const r = kwh * c.rate, p = ppS(r, picks), cp = ppS(c.rupees, floorPicks(c.date));
  if (npNoRs()) return [   // MB9: the plant's view of the new pages: the same saving in units of power, no rupees
    kpiC('Energy saved', f0(kwh), 'kWh a day', `${[extra, scope].filter(Boolean).join(' · ')} · ${f0(kwh * LIM('month_days'))} kWh over ${LIM('month_days')} days at that day's level`),
    kpiC('Compressor, that day', f0(c.kwh), 'kWh', c.exact ? 'both widths' : `from ${dfmt(c.date)}, the latest day with a reading (${dfmt(date)} has none yet)`), rate ? kpiC('Energy rate', f2(c.sFt3 * 1000), 'kWh per 1,000 ft³', erNote(c.fit)) : null].filter(Boolean);
  const saved = `${rs(r)} a day saved (${f0(kwh)} kWh${extra ? ', ' + extra : ''})`;
  return [...(npIs() ? [kpiC('Saved a day', npRs(r), '', [`${f0(kwh)} kWh a day${extra ? ', ' + extra : ''}`, ...npRuleL(r, [on], keep, {own: npOwn()}), scope].join(' · '))] : [
    kpiC('Cost per pick saved', ok(p) ? pz(p) : NA, ok(p) ? 'paise per pick' : '', ok(p) ? `${saved} · over ${pn(picks / 1e5, 2)} lakh picks, ${scope}` : `${saved} · no picks for that day: pick another day with the date chip at the top of the page`),
    kpiC('In a month', rs(r * LIM('month_days')), `× ${LIM('month_days')} days`, null)]),
    kpiC('Compressor, that day', rs(c.rupees), '', `${f0(c.kwh)} kWh · ${ok(cp) ? `${pz(cp)} paise per pick, both widths` : `no picks on ${dfmt(c.date)}: pick another day with the date chip at the top of the page`}${c.exact ? '' : ` · from ${dfmt(c.date)}, the latest day with a reading (${dfmt(date)} has none yet)`}`),
    rate ? kpiC('Energy rate', f2(c.sFt3 * 1000), 'kWh per 1,000 ft³', erNote(c.fit)) : null].filter(Boolean);   // Round V: the rate the CFM saving uses
}
// The Base load tile's Working (E10): the readings its middle one is taken from
function baseWk(f) {
  if (!f || !ok(f.level)) return null;
  const g = f.seg[f.seg.length - 1], U = f.units.slice(Math.max(g.i, g.e - CP.win), g.e);
  return {level: f.level, b: f.b, n: U.length, from: dfmt(U[0].ds[0]), to: dfmt(U[U.length - 1].ds.slice(-1)[0]), list: U.map((u) => cpRes(u, f.b)).sort((a, b) => a - b)};
}
// The CFM saving in rupees for the combined card on the CFM tab (Round A2): its tiles, or the note saying why there are none.
function cfmWorth(day, date) {
  const c = compDay(date);
  if (!c) return {tiles: [], gap: el('p', {class: 'note', text: compNote(c, date)})};
  if (!day) return {tiles: [], gap: el('p', {class: 'note', text: `No ${npIs() ? 'CFM reading' : 'loom data'} for ${dfmt(date)}, so there is nothing to value: pick another day with the date chip at the top of the page.`})};
  const saved = (day.now - day.after) * 1440;
  if (typeof wkPut === 'function') { const kwh = saved * c.sFt3, r = kwh * c.rate;   // Round J: the tiles' Working
    wkPut('E2:kwh', {ft3: saved, kwhFt3: c.sFt3, how: erHow(c.fit)}); wkPut('E2:rs', {kwh, rate: c.rate}); wkPut('E2', {kwh, rate: c.rate}); wkPut('A8:cfm', {rs: r, picks: npIs() ? floorPicks(date) : day.cpk, own: npIs() && day.cpk > 0 && day.cpk < floorPicks(date) * (1 - 1e-9) ? {n: day.cpk, of: npOwn()} : null}); wkPut('E2:month', {rs: r});
    wkPut('E3:day', {date: dfmt(c.date), kwh: c.kwh, rate: c.rate, rupees: c.rupees, src: compSrc(c.date)}); wkPut('E9', erWk(c.fit, c.date)); }
  return {tiles: worthTiles(c, saved * c.sFt3, day.cpk, `${wLabel()} looms on ${dfmt(date)}`, date, true, null, date, (x) => inW(x.width)), gap: null};
}
// Period for the air and compressor card's line: 7, 14 or 30 days, all days (default) or the shared "Dates" range.
let CPWPER = 'all';
vcOne('w2-comp-period', ['7', '14', '30', 'mtd', 'all', 'range'], (v) => { CPWPER = v; });
// Round T (Divyam, 20 Nov 2026): the CFM tab's top card. Three views (CFM, Air per 1,000 picks, Compressor power); it opens
// on Air per 1,000 picks on every load (not kept). Each view has four tiles; tapping a tile charts its own figure day by day
// (the first tile to begin with), and the period bar's week line follows the figure charted. Whole floor, both widths: one
// compressor serves them. Figures: calc.js airDay. A day with no compressor reading of its own is a gap in the compressor
// figures (the tiles use the latest day with one and name it).
// Round U (Divyam, 20 Nov 2026): a Benchmark / Best / Target switch (opens on Target every load, not kept) draws the
// charted figure with every loom above that reference brought down to it as a dashed line (calc.js airRef); the second
// tile of the CFM and Air views is now the gap to that line ("CFM over target", "Air over target"), replacing the two
// at-target tiles. Cost per CFM, Energy per air and Cost per air have no line: they would not move.
const AP_CARD = 'Air and compressor';
let APVIEW = 'air', APREF = 'tg';
const AP_REFS = [['bm', 'Benchmark', 'benchmark', 'var(--muted)'], ['best', 'Best', 'best', 'var(--good)'], ['tg', 'Target', 'target', 'var(--ink)']];
const apRefW = () => AP_REFS.find((r) => r[0] === APREF)[2];
const APPICK = {cfm: 'cfm', air: 'apk', pow: 'kwhAir'};
const AP_VIEWS = [['cfm', 'CFM', 'CFM'], ['air', 'Air per 1,000 picks', 'Air'], ['pow', 'Compressor power', 'Compressor']];   // short labels on a phone
// B chain D2 (Divyam, 21 Dec 2026, "every view choice"): the view and the reference line are now kept with the email; they open
// on Air per 1,000 picks and Target only until he picks another (Rounds T and U had them open there on every load)
vcOne('w2-air-view', AP_VIEWS.map((x) => x[0]), (v) => { APVIEW = v; });
vcOne('w2-air-ref', AP_REFS.map((x) => x[0]), (v) => { APREF = v; });
const rsP2 = (x) => !ok(x) ? '—' : '₹' + x.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2});
function airRows() {
  const P = (D.power && D.power.days) || {};
  const ds = (D.complete_days || []).filter((d) => d <= D.latest).slice().sort();
  const own = apOwner();
  return ds.map((d) => {
    const L = (D.loomdays || []).filter((x) => x.date === d && x.run > 0).map((x) => { const t = x.hg !== 'Unassigned' ? tgt(x.width, x.hg) : null;
      const r = x.hg !== 'Unassigned' && typeof cfmRefs === 'function' ? cfmRefs(x) : {};   // Round U: benchmark and best CFM, as the CFM tab works them
      return {cfm: x.cfm, run: x.run, fpicks: ok(x.fpicks) ? x.fpicks : x.picks, tcfm: t && ok(t.cfm) ? t.cfm : null, bm: ok(r.bm) ? r.bm : null, best: ok(r.best) ? r.best : null}; });
    const a = airDay(L, P[d] ? {...P[d], k: erK(d)} : null);   // Round V: k, the energy rate for the reference line
    if (a && own && P[d]) { a.f = erDay(d); a.base = a.f.level; }   // CQ4: the base load as it stood on the day (owner only)
    if (a && P[d]) a.k = erRateOf(d);
    return {d, a: npIs() && a && !(a.air > 0) ? null : a};   // MB9: a day with no loom read is a gap on Floor
  }).filter((r) => r.a);
}
// CQ4 (Divyam, 23 Dec 2026, plan section 13.4): the three per-air figures (Energy per air, Cost per air, Cost per CFM) are one fit shown in three units. The
// base load, the expected line, the bars and the fitted line are the owner's. Day by day · Fitted line is kept with the email.
const apOwner = () => typeof fxIsOwner === 'function' && fxIsOwner();
const AP_FIT = ['kwhAir', 'rsAir', 'rsCfm'];
let APFIT = 'day';
vcOne('w2-air-fit', ['day', 'fit'], (v) => { APFIT = v; });
function apFigs() {
  const they = (n) => n === 1 ? 'it' : 'they', s = (n) => n === 1 ? '' : 's';
  const w = apRefW(), R = (a) => a.ref[APREF];
  const noRef = () => APREF === 'tg' ? `no loom has a target CFM yet: ${typeof canEdit === 'function' && canEdit() ? 'set them on Targets' : 'tell the owner'}`
    : `no loom has a ${w} CFM on this day: pick another day with the date chip at the top of the page`;
  const noneNote = (a) => R(a).none ? ` · ${R(a).none} loom${s(R(a).none)} with no ${w} CFM as ${they(R(a).none)} ran` : '';
  // CQ4: what a CFM taken off is worth (the slope) beside what a CFM costs (the average, base load in it)
  const rsCfmNote = (a) => `compressor ₹ for the day ÷ floor CFM${apOwner() && ok(a.k) && ok(a.rate) ? ` · a CFM saved is worth about ${rsP2(a.k * 1.44 * a.rate)} a day` : ''}`;
  return {
    cfm: [
      {k: 'cfm', id: 'E7:cfm', label: 'Floor CFM', unit: 'CFM', fmt: f0, get: (a) => a.cfm, line: (a) => R(a).cfm, w: () => 1, wu: 'CFM', note: (a) => `24-h average draw · ${f0(a.air)} ft³ in the day`, put: (a) => ({air: a.air})},
      {k: 'over', id: 'E7:tcfm', label: `CFM over ${w}`, unit: 'CFM', fmt: f0, get: (a) => R(a).over, gap: 'cfm', w: () => 1, wu: 'CFM',
        note: (a) => !ok(R(a).over) ? noRef() : `${a.cfm > 0 ? f1(100 * R(a).over / a.cfm) : '—'}% of Floor CFM${noneNote(a)}`, put: (a) => ({air: a.air, rair: R(a).air, none: R(a).none, w})},
      {k: 'lcfm', id: 'E7:lcfm', label: 'Average CFM per loom', unit: 'CFM', fmt: f1, get: (a) => a.lcfm, line: (a) => R(a).lcfm, w: (a) => a.run, wu: 'CFM', note: (a) => `while running · ${a.looms} looms`, put: (a) => ({air: a.air, run: a.run})},
      {k: 'rsCfm', id: 'E7:rscfm', label: 'Cost per CFM', unit: 'a day per CFM', fmt: rsP2, get: (a) => a.rsCfm, w: (a) => a.cfm, wu: 'a day per CFM', comp: true, note: rsCfmNote, put: (a) => ({rupees: a.rupees, air: a.air})}],
    air: [
      {k: 'apk', id: 'E8:apk', label: 'Air per 1,000 picks', unit: 'ft³', fmt: f1, get: (a) => a.apk, line: (a) => R(a).apk, w: (a) => a.fpicks, wu: 'ft³', note: (a) => `floor air ÷ fabric picks × 1,000 · ${a.looms} looms`, put: (a) => ({air: a.air, fpicks: a.fpicks})},
      {k: 'overApk', id: 'E8:tapk', label: `Air over ${w}`, unit: 'ft³ per 1,000 picks', fmt: f1, get: (a) => R(a).overApk, gap: 'apk', w: (a) => a.fpicks, wu: 'ft³ per 1,000 picks',
        note: (a) => !ok(R(a).overApk) ? noRef() : `${f1(R(a).apk)} ft³ at ${w}, same picks${noneNote(a)}`, put: (a) => ({air: a.air, rair: R(a).air, none: R(a).none, fpicks: a.fpicks, w})},
      {k: 'kwhLakh', id: 'E8:kwh', label: 'Energy per lakh picks', unit: 'kWh', fmt: f0, get: (a) => a.kwhLakh, line: (a) => R(a).kwhLakh, w: (a) => a.picks, wu: 'kWh', comp: true, note: () => 'compressor kWh · picks = fabric picks ÷ 39.37, as on Costing', put: (a) => ({kwh: a.kwh, fpicks: a.picks * 39.37})},
      {k: 'ppPick', id: 'E8:pp', label: 'Compressor cost per pick made', unit: 'paise', fmt: f2, get: (a) => a.ppPick, line: (a) => R(a).ppPick, w: (a) => a.picks, wu: 'paise', comp: true, note: () => 'picks = fabric picks ÷ 39.37, as on Costing', put: (a) => ({rupees: a.rupees, fpicks: a.picks * 39.37})}],
    pow: [
      {k: 'kwh', id: 'E3:kwh', label: 'Compressor energy', unit: 'kWh', fmt: f0, get: (a) => a.kwh, line: (a) => R(a).kwh, w: () => 1, wu: 'kWh', comp: true, note: (a, d) => compSrc(d).replace(/^the /, ''), put: (a, d) => ({date: d, kwh: a.kwh, src: compSrc(d)})},
      {k: 'rupees', id: 'E3:cost', label: 'Cost', unit: '', fmt: rs, get: (a) => a.rupees, line: (a) => R(a).rupees, w: () => 1, wu: '', comp: true, note: (a, d) => `₹${f2(a.rate)} a unit × ${f0(a.kwh)} kWh, ${compSrc(d).replace(/^the /, '')}`, put: (a, d) => ({date: d, kwh: a.kwh, rate: a.rate, rupees: a.rupees, src: compSrc(d)})},
      ...(apOwner() ? [{k: 'base', id: 'E10', label: 'Base load', unit: 'kWh a day', fmt: f0, get: (a) => a.base, w: () => 1, wu: 'kWh a day', comp: true,
        note: (a) => !ok(a.base) ? `${CP.base} days with a compressor reading are needed: check again after the next daily runs` : `${a.kwh > 0 ? f0(100 * a.base / a.kwh) : '—'}% of the day's kWh, whatever air the looms draw (leaks, dryer, unloaded running)`, put: (a) => baseWk(a.f)}] : []),
      {k: 'kwhAir', id: 'E3:air', label: 'Energy per air', unit: 'kWh per 1,000 ft³', fmt: f2, get: (a) => a.kwhAir, w: (a) => a.air, wu: 'kWh per 1,000 ft³', comp: true, note: () => 'compressor kWh ÷ floor air', put: (a) => ({kwh: a.kwh, ft3: a.air})},
      {k: 'rsAir', id: 'E3:rsair', label: 'Cost per air', unit: 'per 1,000 ft³', fmt: rsP2, get: (a) => a.rsAir, w: (a) => a.air, wu: 'per 1,000 ft³', comp: true, note: () => 'compressor ₹ ÷ floor air', put: (a) => ({rupees: a.rupees, ft3: a.air})},
      {k: 'rsCfm', id: 'E7:rscfm', label: 'Cost per CFM', unit: 'a day per CFM', fmt: rsP2, get: (a) => a.rsCfm, w: (a) => a.cfm, wu: 'a day per CFM', comp: true, note: rsCfmNote, put: (a) => ({rupees: a.rupees, air: a.air})}]};
}
// MB9: the figures that are rupees or paise, left out of the plant's view of the new pages
const AP_RS = ['rsCfm', 'ppPick', 'rupees', 'rsAir'];
function airCard() {
  const nr = npNoRs(), all = airRows(), F0 = apFigs(), F = !nr ? F0 : Object.fromEntries(Object.entries(F0).map(([v, L]) => [v, L.filter((f) => !AP_RS.includes(f.k))])), figs = F[APVIEW], last = all.at(-1), lastC = all.filter((r) => ok(r.a.kwh)).at(-1);
  if (typeof wkPut === 'function') for (const v of Object.values(F)) for (const f of v) { const r = f.comp ? lastC : last; wkPut(f.id, r ? f.put(r.a, dfmt(r.d)) : null); }   // Round J
  const pick = figs.find((f) => f.k === APPICK[APVIEW]) || figs[0];
  const tile = (f) => {
    const r = f.comp ? lastC : last, v = r ? f.get(r.a) : null;
    const note = !r ? (f.comp ? `no Power (Compressor) line on the costing sheet yet: ${tcNext()}` : 'no loom data yet: press Refresh (the round arrow)')
      : `${f.note(r.a, r.d)}${f.comp && last && r.d !== last.d ? ` · ${dfmt(r.d)}, the latest day with a compressor reading` : ''}`;
    const t = kpiC(f.label, ok(v) ? f.fmt(v) : '—', ok(v) ? f.unit : '', note), k = t.querySelector('.kpi'), on = f.k === pick.k;
    k.classList.add('tap', 'ap'); if (on) k.classList.add('sel');
    k.setAttribute('role', 'button'); k.setAttribute('tabindex', '0'); k.setAttribute('aria-pressed', on ? 'true' : 'false'); k.setAttribute('aria-label', `${f.label}: chart it day by day`);
    tapTip(k, on ? `Charted below: ${f.label}, day by day` : `Tap to chart ${f.label} day by day`, false);   // Round A1: the hover note
    const go = () => { APPICK[APVIEW] = f.k; render(); };
    k.addEventListener('click', go); k.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    return t;
  };
  const vb = (v, t, sh) => el('button', {type: 'button', 'aria-pressed': APVIEW === v ? 'true' : 'false', 'aria-label': t, onclick: () => { APVIEW = v; vcSet('w2-air-view', v); render(); }}, el('span', {class: 'lgl', text: t}), el('span', {class: 'sml', text: sh}));
  const views = el('div', {class: 'toolbar'}, el('div', {class: 'seg', role: 'group', 'aria-label': 'View'}, ...AP_VIEWS.map(([v, t, sh]) => vb(v, t, sh))));
  const allF = all.filter((r) => ok(pick.get(r.a)));   // the days with the charted figure (compressor figures: from 7 Nov 2026)
  const inR = CPWPER === 'range' ? new Set(rngDays(allF.map((r) => r.d))) : null;
  const rows = CPWPER === 'all' ? allF : CPWPER === 'mtd' ? allF.filter((r) => r.d.slice(0, 7) === D.latest.slice(0, 7)) : inR ? allF.filter((r) => inR.has(r.d)) : allF.slice(-(+CPWPER));   // audit D1 (21 Dec 2026): Month to date joins the set; All days stays this card's own, and its default
  const b = (v, t, sh) => el('button', {type: 'button', 'aria-pressed': CPWPER === v ? 'true' : 'false', 'aria-label': t, onclick: () => { CPWPER = v; vcSet('w2-comp-period', v); render(); }}, el('span', {class: 'lgl', text: t}), el('span', {class: 'sml', text: sh || t}));
  const name = pick.label + (pick.unit ? `, ${pick.unit.startsWith('a day') ? '₹ ' + pick.unit : pick.unit}` : '');   // Round X: "Cost per CFM, ₹ a day per CFM"
  const bar = allF.length > 1 ? el('div', {class: 'toolbar perbar stickper'}, el('div', {class: 'seg', role: 'group', 'aria-label': 'Period'}, b('7', '7 days', '7d'), b('14', '14 days', '14d'), b('30', '30 days', '30d'), b('mtd', 'Month to date', 'MTD'), b('all', 'All days', 'All days'), b('range', 'Dates')),
    CPWPER === 'range' ? rngCtl(allF.map((r) => r.d), render) : null, rows.length ? el('span', {class: 'note', text: `${CPWPER === 'mtd' ? 'Month to date: ' : ''}${rows.length === 1 ? dfmt(rows[0].d) : `${dfmt(rows[0].d)} – ${dfmt(rows.at(-1).d)}`} · ${rows.length} day${rows.length === 1 ? '' : 's'}`}) : null,
    // Round D: the charted figure, this week vs last week (each day weighted as the figure is: by picks, air or minutes run)
    wkPill(wkMean(all.map((r) => ({date: r.d, a: r.a})), D.latest, (r) => pick.get(r.a), (r) => pick.w(r.a), 'down'), {what: pick.label, fmt: pick.fmt, unit: pick.wu})) : null;
  // Round U: the reference line (dashed) for a figure that has one; it follows the Benchmark / Best / Target switch
  const [, refT, refW, refC] = AP_REFS.find((r) => r[0] === APREF);
  const lineVals = pick.line ? rows.map((r) => pick.line(r.a)) : [];
  // Round C2a (audit #29): the period average weighted as the week line weights the figure (by picks, air or minutes run)
  const series = [{name, vals: rows.map((r) => pick.get(r.a)), per: perAvg(rows, {get: (r) => pick.get(r.a), agg: 'w', w: (r) => pick.w(r.a)})}].concat(lineVals.some(ok) ? [{key: 'ref', name: `At ${refW}`, vals: lineVals, dash: true, color: refC}] : []);
  const own = apOwner(), fitOn = own && AP_FIT.includes(pick.k), FX = fitOn && rows.length ? apFit(pick, rows, series[0], bar) : null;
  if (typeof wkPut === 'function') { const x = own ? erAll().rows.filter((r) => ok(r.exp)).at(-1) : null;
    wkPut('G6', x && !x.join ? {date: dfmt(x.d), kwh: x.kwh, exp: x.exp, level: x.level, b: x.b, air: x.air, z: x.z, out: x.out} : null);
    wkPut('E11', own && lastC ? {k: lastC.a.k, rate: lastC.a.rate} : null); }
  const chart = rows.length > 1 ? lineChart({dates: rows.map((r) => r.d), aria: `${name}, day by day`, fmt: pick.fmt, series})
    : el('p', {class: 'note', text: allF.length > 1 ? 'Pick a longer period: the line needs two days with this figure.' : pick.comp ? `The line starts once a second day with a compressor reading is in (${tcNext()} if it does not come).` : 'The line starts once a second complete day is in: check again after the daily run.'});
  // the costing sheet's compressor kWh has so far been a near-fixed figure, not a daily meter reading (energy-rate analysis,
  // 19 Nov 2026): say so only while the days charted show it (less than 2% between the highest and lowest)
  const kw = rows.map((r) => r.a.kwh).filter(ok), flat = kw.length > 1 && Math.max(...kw) - Math.min(...kw) < 0.02 * Math.max(...kw);
  const sub = nr ? {cfm: 'Whole floor, both widths · the 24-h average draw', air: 'Whole floor, both widths · air and compressor energy for the picks woven', pow: 'Whole floor, both widths · the compressor\'s kWh against the floor\'s air'}[APVIEW] : {cfm: 'Whole floor, both widths · the 24-h average draw and what the compressor costs per CFM', air: 'Whole floor, both widths · air and compressor cost for the picks woven', pow: 'Whole floor, both widths · the compressor\'s kWh and rupees, against the floor\'s air'}[APVIEW];
  const rb = (v, t) => el('button', {type: 'button', 'aria-pressed': APREF === v ? 'true' : 'false', 'aria-label': `Reference line: ${t}`, text: t, onclick: () => { APREF = v; vcSet('w2-air-ref', v); render(); }});
  const refs = el('div', {class: 'toolbar'}, el('span', {class: 'note', text: 'Reference line'}), el('div', {class: 'seg', role: 'group', 'aria-label': 'Reference line'}, ...AP_REFS.map(([v, t]) => rb(v, t))));
  const lastR = rows.length ? rows.at(-1).a.ref[APREF] : null, gapOf = pick.gap ? figs.find((f) => f.k === pick.gap) : null;
  const refNote = pick.line ? (lineVals.some(ok) ? `Dashed line, At ${refW}: ${pick.label} with every loom above its ${refW} CFM brought down to it, the rest as they ran${lastR && lastR.none ? ` (${dfmt(rows.at(-1).d)}: ${lastR.none} loom${lastR.none === 1 ? '' : 's'} with no ${refW} CFM)` : ''}.${pick.comp ? ` The compressor's kWh fall by the air taken off × the energy rate for the CFM saving (${f2(erRateOf(rows.at(-1).d))} kWh per 1,000 ft³ on ${dfmt(rows.at(-1).d)}: ${erWord(erDay(rows.at(-1).d))})${nr ? '' : ', and the rupees at the day\'s ₹ a unit, as in step 1 of Target cost per pick made'}.` : ''}`
      : `No At ${refW} line: ${APREF === 'tg' ? `no loom has a target CFM yet (${typeof canEdit === 'function' && canEdit() ? 'set them on Targets' : 'tell the owner'})` : `no loom has a ${refW} CFM on these days: pick a longer period, or another day with the date chip at the top of the page`}.`)
    : gapOf ? `${pick.label} is ${gapOf.label} less its At ${refW} line; tap ${gapOf.label} to see both lines.`
    : AP_FIT.includes(pick.k) ? `${pick.label} rises on a day with less air, with nothing wrong: part of the compressor's power (its base load) stays the same whatever air the looms draw.${own && APVIEW !== 'pow' ? ' Compressor power above shows it against what was expected.' : ''}`
    : '';
  const hasRef = pick.line || gapOf;   // CQ4: the reference switch does nothing on a figure with no reference line, so it is not drawn there
  return card(AP_CARD, sub, views, hasRef ? refs : null, own && APVIEW === 'pow' ? riseNote() : null, el('div', {class: 'kpis sc ' + (figs.length > 4 ? 'sc3' : 'sc4')}, ...figs.map(tile)),   // 2 across on a phone
    el('p', {class: 'note'}, el('b', {text: `Tap a tile to chart it day by day; now charting ${pick.label}.`}), `${APVIEW === 'pow' && flat ? ` Over these days the compressor's kWh changes by under 2%, so Energy per air ${nr ? 'moves' : 'and Cost per air move'} mostly with the floor's air${nr ? '' : ' (Cost per air also with the ₹ a unit)'}.` : ''}`),
    ...(FX || [bar, chart, rows.length > 1 && refNote ? el('p', {class: 'note', text: refNote}) : null]), airOffNote((D.loomdays || []).filter((x) => last && (x.date === last.d || rows.some((r) => r.d === x.date)))));
}
// ---- CQ4: the fitted line behind the three per-air figures (owner only): Day by day (the figure, what was expected at that day's air, a band of the
// typical miss, and the % over or under as bars), Fitted line (air across, kWh up), and the fit in words under both.
const cpPairTxt = (j) => `${j.ds.map(dfmt).join(' and ')} (${j.kind === 'same' ? 'the same kWh twice' : 'a high day, then as low a one: a late reading'})`;
// The rise that is on, or the last one of the 30 days to the day shown; null with none
function cpRise(F) { const R = (F && F.rises) || [], r = R[R.length - 1]; return r && (r.open || r.to >= addDays(D.latest, -29)) ? r : null; }
const cpRiseTxt = (r) => r.open ? `The compressor has used ${f1(r.pct)}% more for the same air since ${dfmt(r.from)}: ${f0(r.extra)} kWh so far${ok(r.rs) ? `, ${rs(r.rs)}` : ''}, about ${f0(r.extra / r.days)} kWh${ok(r.rs) ? ` or ${rs(r.rs / r.days)}` : ''} a day.`
  : `The compressor used ${f1(r.pct)}% more for the same air from ${dfmt(r.from)} to ${dfmt(r.to)}: ${f0(r.extra)} kWh${ok(r.rs) ? `, ${rs(r.rs)}` : ''} in all. It has since come back.`;
function riseNote() {
  const r = cpRise(erDay(D.latest)); if (!r) return null;
  return el('p', {class: 'fxlead'}, el('span', {class: 'pill ' + (r.open ? 'bad' : 'warn'), text: r.open ? 'base load up' : 'base load was up'}), ' ', cpRiseTxt(r) + (r.open ? ' Next: ask the plant to look for leaks and for a compressor running unloaded.' : ''));
}
const kwS = (v) => (Math.round(v) > 0 ? '+' : Math.round(v) < 0 ? '−' : '') + f0(Math.abs(v));   // signed kWh
function apFit(pick, rows, ser, bar) {
  const A = erAll(), F = A.F, M = A.miss, X = new Map(A.rows.map((r) => [r.d, r])), R = rows.map((r) => X.get(r.d) || null), k = pick.k;
  const seg = (v, t) => el('button', {type: 'button', 'aria-pressed': APFIT === v ? 'true' : 'false', text: t, onclick: () => { APFIT = v; vcSet('w2-air-fit', v); render(); }});
  const sw = el('div', {class: 'toolbar'}, el('div', {class: 'seg', role: 'group', 'aria-label': 'Day by day or fitted line'}, seg('day', 'Day by day'), seg('fit', 'Fitted line')));
  const P = new Map(linePress(D).shifts.filter((s) => !s.none).map((s) => [s.day, s])), off = new Map();
  for (const u of (D && D.util) || []) if (u.off > 0) off.set(u.date, (off.get(u.date) || 0) + u.off / 60);
  const say = (x) => { const p = P.get(x.d), e = cpUnit(k, x.exp, x.air, x.rate), o = off.get(x.d);
    return `${f0(x.kwh)} kWh against ${ok(x.exp) ? `${f0(x.exp)} expected` : 'no figure expected yet (too few days before it)'}${ok(e) ? ` (${pick.fmt(cpUnit(k, x.kwh, x.air, x.rate))} against ${pick.fmt(e)})` : ''}${ok(x.pct) ? `: ${wkS(x.pct, 1)}%${x.join ? `, read as one reading over ${x.join.map(dfmt).join(' and ')}` : `, ${kwS(x.dev)} kWh`}` : ''}`
      + `${p ? ` · looms' top pressure ${f2(p.top)} kgf/cm²` : ''}${ok(o) ? ` · powered down ${f0(o)} loom-hours` : ''}`; };
  const detail = (i) => { const x = R[i]; return x ? el('span', {class: 'note'}, say(x), x.out ? el('span', {class: 'pill bad', text: 'outlier'}) : null, x.join ? el('span', {class: 'pill warn', text: 'doubtful reading'}) : null) : null; };
  const lvAt = (d) => { const j = F.seg.findIndex((g) => g.from === d), g = F.seg[j]; return j > 0 ? g.level - g.before : null; };
  const marks = R.flatMap((x) => !x ? [] : x.step ? [{date: x.d, text: `the base load moved by ${kwS(lvAt(x.d))} kWh a day from here`, short: 'base load ' + (lvAt(x.d) > 0 ? 'up' : 'down')}] : x.out ? [{date: x.d, text: `an outlier, ${kwS(x.dev)} kWh (${wkS(x.pct, 1)}%)`, short: 'outlier'}] : x.join && x.join[0] === x.d ? [{date: x.d, text: `doubtful reading: ${cpPairTxt({ds: x.join, kind: x.kind})}`, short: 'doubtful'}] : []);
  const dates = rows.map((r) => r.d), exp = R.map((x) => x ? cpUnit(k, x.exp, x.air, x.rate) : null), few = el('p', {class: 'note', text: 'Pick a longer period: the line needs two days with this figure.'});
  const wid = R.map((x) => x && ok(x.exp) && ok(M.kwh) ? cpUnit(k, M.kwh, x.air, x.rate) : null);
  let body;
  if (APFIT === 'day') body = rows.length < 2 ? [few] : [
    lineChart({id: 'cp-day', dates, aria: `${pick.label} and what was expected at each day's air`, fmt: pick.fmt, noOpen: true, markGap: 84, detail, marks, breaks: true, band: {lo: exp.map((v, i) => ok(v) && ok(wid[i]) ? v - wid[i] : null), hi: exp.map((v, i) => ok(v) && ok(wid[i]) ? v + wid[i] : null), of: 'exp'},
      series: [ser, {key: 'exp', name: 'Expected at that day\'s air', vals: exp, dash: true, color: 'var(--ink)'}]}),
    R.some((x) => x && ok(x.pct)) ? el('h4', {class: 'trh', text: 'Over (red) or under (green) what was expected, %'}) : null,
    R.some((x) => x && ok(x.pct)) ? lineChart({id: 'cp-off', dates, aria: 'kWh over or under expected, % of expected, day by day', fmt: (v) => wkS(v, 1) + '%', axisUnit: '%', noOpen: true, markGap: 84, detail, barPad: true, refs: [{v: 0, label: 'As expected'}], marks,
      series: [{name: 'Over or under expected, %', vals: R.map((x) => x ? x.pct : null), bars: true, upBad: true}]}) : null,
    el('p', {class: 'note', text: `Expected = the base load and the slope as the days before that day had them, at that day's own air; the shaded band is the typical miss either side. The % off is the same in all three figures. Point at or tap a day for its kWh, the looms' top pressure and the hours powered down.`})];
  else {
    const T7 = new Set(F.units.slice(-7).flatMap((u) => u.ds)), seen = new Set(), pts = [];
    for (const x of R) { if (!x) continue; const id = x.join ? x.join.join() : x.d; if (seen.has(id)) continue; seen.add(id);
      const u = F.units.find((y) => y.ds.includes(x.d)); if (!u) continue;
      pts.push({x: u.x, y: u.kwh, out: x.out, dim: !T7.has(x.d), label: `outlier ${dfmt(x.d)}`, title: `${u.ds.map(dfmt).join(' and ')}: ${f0(u.x)} thousand ft³ of floor air, ${u.ds.length > 1 ? 'a mean of ' : ''}${f0(u.kwh)} kWh${ok(x.pct) ? `, ${wkS(x.pct, 1)}% against expected` : ''}${x.out ? ', an outlier' : ''}${u.kind ? ', a doubtful reading' : ''}`}); }
    const g = F.seg[F.seg.length - 1], xs = pts.map((q) => q.x), old = F.seg.length > 1 ? cpLine(g.before, F.b, xs) : null;
    body = [scatterChart(pts, {aria: 'Compressor kWh against the floor\'s air, one point a day, with the fitted line', xAxis: 'Floor air, thousand ft³ a day', yAxis: 'Compressor kWh', line: cpLine(F.level, F.b, xs), lineName: `The line at the base load now, ${f0(F.level)} kWh a day`,
      line2: old, line2Name: old ? `The line at the base load before ${dfmt(g.from)}, ${f0(g.before)} kWh a day` : null, empty: 'Fewer than two days in this period: pick a longer period.'}),
      el('p', {class: 'note', text: `Each point is one day: the floor's air across, the compressor's kWh up, the same for all three figures; the last 7 readings are darker${pts.some((q) => q.out) ? ', a ringed point is an outlier' : ''}. The dashed line is the fit at the base load now${old ? `; the grey one is at the base load before ${dfmt(g.from)}` : ''}.`})];
  }
  const good = F.used === 'slope' ? (ok(F.r2) && F.r2 >= LIM('er_r2_min') ? ['good', 'the line explains most of the days, so the worth of a CFM saved can be used'] : ['loose', 'the days sit loosely on the line, so read the worth of a CFM saved as rough']) : ['estimated', `${erHeld(F)}, so the worth of a CFM saved is an estimate`];
  const kwT = (v) => `${f0(v)} kWh`, inF = new Set(F.days.map((x) => x.d)), miss = (D.complete_days || []).filter((d) => d >= ER_START && d <= D.latest && !inF.has(d)), O = cpOver(A.rows, dates[0], dates[dates.length - 1]), r = cpRise(F);
  const rowsT = [
    ['The line', ok(F.level) ? `kWh a day = ${f0(F.level)} (base load) + ${f2(F.b)} × the floor's air in thousand ft³` : `slope ${f2(F.b)}; the base load needs ${CP.base} days`],
    ['Verdict', el('span', {}, el('span', {class: 'pill ' + (good[0] === 'good' ? 'good' : 'warn'), text: good[0]}), ` ${good[1]}`)],
    ['R²', ok(F.r2) ? `${f2(F.r2)} on the day's kWh (1.00 = every day on the line), base load steps allowed` : '—, too few days'],
    ['Typical miss, a day ahead', ok(M.kwh) ? `${kwT(M.kwh)}, ${f1(M.pct)}% (half the days are closer than this)` : '—, too few days'],
    ['Days', `${F.n} used, ${dfmt(F.from)} – ${dfmt(F.to)}${miss.length ? `; ${miss.length} left out with no compressor reading (${miss.slice(0, 6).map(dfmt).join(', ')}${miss.length > 6 ? ', …' : ''})` : ''}${F.joins.length ? `; read as one reading over 2 days: ${F.joins.map(cpPairTxt).join('; ')}` : ''}`],
    ['Base load', ok(F.level) ? `${kwT(F.level)} a day, ${F.seg.length > 1 ? `since ${dfmt(F.since)} (${f0(F.seg[F.seg.length - 1].before)} before)` : `no step since ${dfmt(F.from)}`}` : '—'],
    ['Over or under so far', `${O.n ? `${kwS(O.kwh)} kWh${ok(O.rs) ? ` (${O.rs < 0 ? '−' : '+'}${rs(Math.abs(O.rs))})` : ''} against expected on the ${O.n} day${O.n === 1 ? '' : 's'} charted` : 'no day charted has an expected figure'}${r ? `. ${cpRiseTxt(r)}` : ''}`]];
  return [sw, bar, ...body, el('h4', {class: 'trh', text: 'The fit'}), el('div', {class: 'nosort cpfit'}, table(['', ''], rowsT))];
}
// Round A2 (Divyam, 24 Nov 2026): the pressure saving's money tiles go into "If every loom ran at its reference pressure" (no
// separate card): Cost per pick saved (its note: the rupees and kWh a day and the share of the compressor's energy, the old
// Compressor energy saved, Energy saved and Money saved tiles), In a month and Compressor, that day. No notes under them,
// except the one that says why there are none (no compressor reading, no pressure reading, or nothing to save).
// CQ4: frac = the looms' part only (saving, pages-looms.js), if the compressor is turned down by as much as the highest pressure drops.
function pressWorth(frac) {
  const c = compDay(D.latest);
  if (c && ok(frac) && frac > 0) {
    if (typeof wkPut === 'function') { const kwh = frac * c.kwh, r = kwh * c.rate;   // Round J
      wkPut('G3:kwh', {frac, kwh: c.kwh}); wkPut('G3:rs', {kwh, rate: c.rate}); wkPut('A8:press', {rs: r, picks: floorPicks(c.date)}); wkPut('G3:month', {rs: r});
      wkPut('G3:day', {date: dfmt(c.date), kwh: c.kwh, rate: c.rate, rupees: c.rupees, src: compSrc(c.date)}); }
    return {tiles: worthTiles(c, frac * c.kwh, floorPicks(c.date), `all looms, both widths, on ${dfmt(c.date)}, if the compressor is turned down by the same amount`, D.latest, false, `${f1(frac * 100)}% of the compressor's energy`, c.date), gap: null};
  }
  const t = !c ? compNote(c, D.latest)
    : ok(frac) ? 'With every loom at its reference the highest main pressure would be the same, so there is nothing to save. The Floor ladder says which loom holds it.'
    : `The saving cannot be worked out for this day: no loom has a main pressure reading. Next: ${tcNext()}.`;
  return {tiles: [], gap: el('p', {class: 'note', text: t})};
}
// CQ4: the Compressor kWh against the fit card moved to CFM, Air and compressor (its three per-air figures): this line on Pressure links to it
function pressFitLink() {
  if (!apOwner()) return null;
  const r = cpRise(erDay(D.latest));
  return el('p', {class: 'note'}, r ? cpRiseTxt(r) + ' ' : 'The compressor\'s kWh against what the day\'s air explains is ' + (npIs() ? 'under Air and compressor. ' : 'on CFM. '), el('button', {class: 'link', type: 'button', text: 'Open Air and compressor, Compressor power', onclick: () => { APVIEW = 'pow'; if (!AP_FIT.includes(APPICK.pow)) APPICK.pow = 'kwhAir'; if (npIs()) npGo('floor-air/comp'); else navGoCard('cfm', AP_CARD); }}));
}
// A share of the compressor's energy, in rupees a day on the day shown, with its paise per pick under it (Round F: one
// figure, the rule only).
function moneyOne(frac) {
  const c = compDay(D.latest); if (!c || !ok(frac)) return '—';
  const r = frac * c.kwh * c.rate, pa = ppS(r, floorPicks(c.date)); if (npIs()) return npRuleCell(r, rs(Math.round(r)), npRuleL(r, [c.date]));   // MB15A: a compressor saving is the whole unit's
  return ok(pa) ? el('span', {}, rs(Math.round(r)), el('div', {class: 'note', text: pz(pa) + ' paise/pick'})) : rs(Math.round(r));
}
function setPct(x) { const a = saving(x.floor, x.without); return ok(a) ? f1(a * 100) : '—'; }
function setRs(x) { const a = saving(x.floor, x.without); return ok(a) ? moneyOne(a) : '—'; }
// All-trends panel: what the subject's air costs, from the floor's compressor energy per ft³ (days with a compressor reading only)
function compTrendBlock(s, dates) {
  const P = (D.power && D.power.days) || {};
  const ds = dates.filter((d) => P[d]).map((d) => ({d, c: compDay(d)})).filter((r) => r.c && r.c.exact);
  if (!ds.length) return card(npNoRs() ? 'Compressor energy of this air' : 'Compressor cost of this air', 'compressor readings from 5 Nov 2026', el('p', {class: 'note', text: `No day in this period has a compressor reading yet. Next: ${tcNext()}.`}));
  const cutR = dates.beam ? beamRecs(D, dates.beam) : null;   // WD3: since its beam went on: the change day has the shift after it alone
  const mine = (d) => (cutR || D.loomdays || []).filter((x) => x.date === d && x.run > 0 && (s.kind === 'loom' ? x.loom === s.loom : String(x.width) === String(s.w) && x.hg === s.hg));
  const air = ds.map((r) => { const R = mine(r.d); return npIs() && R.length && !R.some((x) => x.cfm > 0) ? null : R.reduce((a, x) => a + x.cfm * x.run, 0); }), by = (i, v) => ok(air[i]) ? air[i] * v : null, nr = npNoRs();   // by: a day it ran with no CFM reading is a gap on the new pages
  if (typeof wkPut === 'function') { const i = ds.length - 1; wkPut('E6', {date: dfmt(ds[i].d), ft3: air[i], rsFt3: ds[i].c.rsFt3, what: s.kind === 'loom' ? 'loom' : 'head group'}); }   // Round J
  return card(nr ? 'Compressor energy of this air' : 'Compressor cost of this air', 'Whole-floor compressor energy per ft³ × this ' + (s.kind === 'loom' ? 'loom' : 'head group') + '\'s air, per day',
    nr ? lineChart({dates: ds.map((r) => r.d), aria: 'Compressor energy of this air per day', fmt: f0, series: [{name: 'Energy of the air (kWh a day)', vals: ds.map((r, i) => by(i, r.c.kwhFt3)), per: perAvg(ds.map((r, i) => ({v: by(i, r.c.kwhFt3)})), {get: (x) => x.v})}]}) :
    lineChart({dates: ds.map((r) => r.d), aria: 'Compressor cost of this air per day', fmt: rs, series: [{name: 'Cost of the air (₹ a day)', vals: ds.map((r, i) => by(i, r.c.rsFt3)), per: perAvg(ds.map((r, i) => ({v: by(i, r.c.rsFt3)})), {get: (x) => x.v})}]}),   // Round C2a (#29): ₹ a day, the mean of the days
    lineChart({dates: ds.map((r) => r.d), aria: 'Compressor energy per 1,000 ft³ of air', fmt: f2, series: [{name: 'Floor compressor kWh per 1,000 ft³', vals: ds.map((r) => r.c.kwhFt3 * 1000), per: perAvg(ds, {get: (r) => r.c.kwhFt3 * 1000, agg: 'w', w: (r) => r.c.ft3})}]}),   // Round C2a (#29): Σ kWh ÷ Σ ft³   // Round T: ft³ only
    airOffNote(ds.flatMap((r) => mine(r.d)), true), el('p', {class: 'note', text: 'The compressor is shared, so this is an allocation by air drawn, not a meter on this loom or quality.'}));
}
function powerRuleCard() {
  const inp = el('input', {type: 'number', step: '0.5', min: '1', max: '30', value: String(POWER_PCT), 'aria-label': 'Percent of compressor energy saved per 1 kgf/cm²', style: 'width:90px'});
  const msg = el('span', {class: 'meta'});
  const btn = el('button', {class: 'primary', type: 'button', text: 'Save', onclick: async () => {
    const v = parseFloat(inp.value); if (!(v >= 1 && v <= 30)) { msg.className = 'err'; msg.textContent = 'Enter a number from 1 to 30.'; return; }
    btn.disabled = true; msg.className = 'meta'; msg.textContent = 'Saving…';
    try { if (!db) throw new Error('no write access'); await db.collection('targets').doc('power__pct').set({width: 'all', hg: 'all', main: v}); POWER_PCT = PCT_SET = v; msg.className = 'saved'; msg.textContent = 'Saved. Applies straight away.'; if (D) setTimeout(render, 600); }
    catch (e) { msg.className = 'err'; msg.textContent = saveFail(e, 'save', 'Save'); }
    btn.disabled = false;
  }});
  return card('Compressor power rule', 'Used on the Pressure tab and the Target cost per pick made tile on Actions',
    db ? el('div', {class: 'toolbar'}, el('label', {text: 'Energy saved per 1 kgf/cm² of lower pressure'}), inp, el('span', {text: '%'}), btn, msg)
      : el('p', {}, 'Energy saved per 1 kgf/cm² of lower pressure: ', el('b', {text: `${POWER_PCT}%`})),   // MB14: read, where it cannot be set
    el('p', {class: 'note', text: `Rule of thumb: about 7% of compressor power per 1 kgf/cm² (about 1 bar) of pressure. ${db ? 'Set the figure for your compressor' : 'The Admin sets the figure'}; the Pressure tab and the Target cost per pick made tile on Actions use it for every pressure saving.`}));
}
// ================================================================ Round F (Divyam, 18 Nov 2026): Target cost per pick
// The Actions tiles (Target cost per pick, Folding shortage) and the "Where the saving is" card. Same day as Actions
// (D.latest); headline cost per pick on the chosen basis (Round B1: Actual or Plant file, bDays); whole plant, both
// widths. Never falls back to another day. Arithmetic: targetCost, foldShort, packRate in calc.js.
const tcOwner = () => typeof fxIsOwner === 'function' && fxIsOwner();
const tcNext = () => tcOwner() ? 'see Files per day on Data health' : 'tell the owner';
// ---- MB4 (Divyam, 25 Dec 2026; app audit change 32): Where the month will end, one body for Realisation (sale value, realisation, profit) and Costing (total cost, picks, cost per pick made).
// L: [{name, p (monthPace, calc.js), so, avg, pace: the three figures in words}]; say: what the pace is of, for the line on top (names of L); next: what to do with it; warn: a word more on that line; gone: where to look for a day with no figure
function paceBody(L, say, next, warn = '', gone = tcNext()) {
  const A = L.filter((x) => x.p.pace != null), S = A.filter((x) => say.includes(x.name)), f = [...(S.length ? S : A)].sort((a, b) => b.p.to.localeCompare(a.p.to))[0], days = (n) => `${n} day${n === 1 ? '' : 's'}`, same = (get) => new Set(A.map((x) => JSON.stringify(get(x.p)))).size < 2;
  const word = (x) => x.p.why === 'few' ? `under ${PACE_N} plant days with a figure so far` : 'no figure this month yet', next0 = (x) => x.p.why === 'few' ? `it shows from the ${PACE_N}th plant day with a figure` : gone;
  if (!f) return [el('p', {class: 'empty', text: `No pace yet: ${word(L[0])}. Next: ${next0(L[0])}.`})];
  const late = S.filter((x) => x.p.to !== f.p.to), gap = same((p) => p.gaps) ? [f] : A, part = [...new Set(A.flatMap((x) => x.p.parts))].sort(), half = [...new Set(A.flatMap((x) => x.p.halves))].sort();
  return [
    el('p', {class: 'fxlead'}, el('b', {text: f.p.left ? `${days(f.p.left)} left after ${dfmt(f.p.to)}. ` : `${dfmt(f.p.to)} is the month's last day: this is the month itself. `}), `${f.p.left ? 'At the pace of the last ' + PACE_N + ' plant days the month would end at ' : ''}${S.map((x) => `${x.pace} ${x.name.toLowerCase()}`).join(' and ')}.${late.map((x) => ` ${x.name} is in only to ${dfmt(x.p.to)}, so it has ${days(x.p.left)} left at its own pace.`).join('')}${warn}`),
    actTable('pace', ['', ['So far', 'this month'], ['A day', `last ${PACE_N} plant days`], ['Days left', 'in the month'], ['The month', 'at this pace']],
      L.map((x) => [[x.name, el('span', {}, x.so, x.p.n ? el('div', {class: 'note', text: `${days(x.p.n)}, to ${dfmt(x.p.to)}`}) : null), x.avg, x.p.left == null ? '—' : String(x.p.left), x.p.pace != null ? el('b', {text: x.pace}) : el('span', {class: 'note', text: `— ${word(x)}. Next: ${next0(x)}`})],
        [x.name, x.p.so, x.p.avg, x.p.left, x.p.pace]]), [1, 2, 3, 4], null, true),
    ...notePh(`A pace, never a forecast: the month so far + the average of the last ${PACE_N} plant days${f.p.a0 ? ` (${dfmt(f.p.a0)} to ${dfmt(f.p.a1)})` : ''} × the days left, each day left taken as a plant day like those. A holiday or a long stop changes it. Next: ${next}.`,
      `A pace, never a forecast: the month so far + the last ${PACE_N} plant days' average${f.p.a0 ? ` (${dfmt(f.p.a0)} to ${dfmt(f.p.a1)})` : ''} × the days left. Next: ${next}.`),
    ...gap.filter((x) => x.p.gaps.length).map((x) => el('p', {class: 'note', text: `${gap.length > 1 ? x.name + ': d' : 'D'}ays of the month with no figure, left out of the month so far and never filled in: ${x.p.gaps.map((d) => dfmt(d)).join(', ')}. Next: ${gone}.`})),
    half.length ? el('p', {class: 'note', text: `${half.map((d) => dfmt(d)).join(', ')}: the plant was shut in one shift, so it counts as half a day in the average; its amounts are in the month so far as they are.`}) : null,
    part.length ? el('p', {class: 'note', text: `${part.map((d) => dfmt(d)).join(', ')}: not whole in the loom data yet, so in the month so far and not in the average. Next: nothing to do; it is worked again when the rest of its shifts are in.`}) : null].filter(Boolean);
}
const PACE_T = 'Where the month will end: a pace, not a forecast', rsLk = (v) => !ok(v) ? '—' : fcLk(v) + (fcLkU(v) ? ' lakh' : '');
// Costing's: total cost, picks and cost per pick made, on the basis chosen at the top (every role: the plant's own cost, as the tiles above)
function costPaceL(cur) {
  const at = (get) => monthPace(cDays().map((d) => ({date: d.date, v: get(d), w: cqDayWt(D, d.date)})), cur.date), C = at(costTot), K = at((d) => costTot(d) != null && d.picks > 0 ? d.picks * 1e5 : null), r = (a, b) => ok(a) && b > 0 ? 100 * a / b : null;
  const M = Object.assign({}, C, {so: r(C.so, K.so), avg: r(C.avg, K.avg), pace: r(C.pace, K.pace)}), lk = (v) => ok(v) ? `${pn(v / 1e5, 2)} lakh` : '—', pa = (v) => ok(v) ? `${pn(v, 2)} paise` : '—';
  if (typeof wkPut === 'function') wkPut('J23', C.pace != null && ok(M.pace) ? {so: C.so, n: C.n, avg: C.avg, left: C.left, days: PACE_N, pso: K.so, pavg: K.avg} : null);
  return [{name: 'Total cost (incl. cut piece loss)', p: C, so: rsLk(C.so), avg: rsLk(C.avg), pace: rsLk(C.pace)}, {name: 'Picks', p: K, so: lk(K.so), avg: lk(K.avg), pace: lk(K.pace)}, {name: 'Cost per pick made', p: M, so: pa(M.so), avg: pa(M.avg), pace: pa(M.pace)}];
}
function costPaceCard(cur) {
  return card(PACE_T, `whole plant, both widths together${bTxt()}`, ...paceBody(costPaceL(cur), ['Total cost (incl. cut piece loss)', 'Cost per pick made'], 'see Why cost per pick made moved, on this tab, for what moves it'));
}
const TC_CARD = 'Where the saving is';
// Round A6 (25 Nov 2026): the looms at the floor pressure on an earlier day (Folded cost per pick by quality's month to date
// target): each loom's highest main pressure over its shifts of min_run_min (60) minutes or more (the loom data's main_max, as the
// pipeline's day floor), with its head group's best; the day on the date chip keeps pressLooms (the Pressure tab's own list).
function tcPressAt(date) {
  const by = new Map();
  for (const x of D.loomdays || []) if (x.date === date && x.main_max > 0 && (!by.has(x.loom) || x.main_max > by.get(x.loom).main)) by.set(x.loom, {loom: x.loom, hg: x.hg || 'Unassigned', width: String(x.width), main: x.main_max});
  return [...by.values()].map((l) => ({...l, best: pBest(l.width, l.hg)}));
}
function tcRun(date) {
  const days = bDays(), day = days.find((d) => d.date === date) || null;   // Round B1: the chosen basis
  const PL = date === D.latest ? pressLooms() : tcPressAt(date);
  // Round A2 (Divyam, 24 Nov 2026): every loom at its best main pressure (the pressure target is the best), else where it ran
  const floorT = PL.length ? Math.max(...PL.map((l) => ok(l.best) ? Math.min(l.main, l.best) : l.main)) : null;
  // CQ4: the saving is the highest main pressure now less the highest with every loom at its best; no set point, no margin
  const floorN = PL.length ? Math.max(...PL.map((l) => l.main)) : null, frac = pressFrac(floorN, floorT, POWER_PCT);
  const c = compDay(date), comp = c && c.exact ? {kwh: c.kwh, rate: c.rate, k: c.sFt3} : null;   // Round V: k, the energy rate for the CFM saving
  const looms = tcLooms(date);
  const tc = targetCost({day, comp, pack: packRate(days, date), frac, looms});
  return Object.assign(tc, {date, looms, floorN, floorT, frac, noTgtP: PL.filter((l) => !ok(l.best)).length, nPress: PL.length, comp: !!comp});
}
// CQ chain CQ3: the plant's cost per pick on the latest costing day with every graded loom at its weft benchmark (calc.js wfCost; the grades are the 14 days to the day
// shown). days: the costing days on the basis asked (Stops: the basis picked; the ask bot: Actual). null with no costing day the loom data holds.
function stopsCost(days) {
  const day = (days || []).filter((d) => d.date <= D.latest && d.picks > 0 && (D.loomdays || []).some((x) => x.date === d.date && x.run > 0)).sort((a, b) => b.date.localeCompare(a.date))[0]; if (!day) return null;
  const k = new Map(wfGrades(D, D.latest).rows.filter((r) => r.W).map((r) => [`${r.l}|${r.w}|${r.hg}`, r.W.k])), c = compDay(day.date), comp = c && c.exact ? {kwh: c.kwh, rate: c.rate, k: c.sFt3} : null;
  return wfCost({day, comp, pack: packRate(days, day.date), looms: tcLooms(day.date)}, (x) => k.get(`${x.loom}|${x.width}|${x.hg}`) || 1);
}
// The loom-days that ran on a day, with their targets (target CFM; target effective RPM = the Settings tab's erpm_target_pct of target RPM)
function tcLooms(date) {
  return (D.loomdays || []).filter((x) => x.date === date && x.run > 0).map((x) => {
    const t = x.hg !== 'Unassigned' ? tgt(x.width, x.hg) : null;
    return {loom: x.loom, width: String(x.width), hg: x.hg, hg0: x.hg0, run: x.run, stop: x.stop, cfm: x.cfm, erpm: ok(x.erpm) ? x.erpm : erpmOf(x),
      fpicks: ok(x.fpicks) ? x.fpicks : x.picks, pf: pf(x.width, x.hg), tcfm: t && ok(t.cfm) ? t.cfm : null, terpm: x.hg !== 'Unassigned' ? tgtE(x.width, x.hg) : null};
  });
}
function tcShort(date) {
  const bq = (COST && COST.bq) || {};
  return foldShort(foldSrc(), bq.reg || [], (bq.days || []).filter((d) => d.reg).map((d) => d.date), date);
}
const tcUnavail = (date) => `Unavailable: costing for ${dfmt(date)} not uploaded yet`;
const tcPp = (x) => !ok(x) ? '—' : (x < 0 ? '−' : x > 0 ? '+' : '') + Math.abs(x).toFixed(Math.abs(x) < 0.1 && x !== 0 ? 3 : 2);
// What a gap on the tile leaves out, in plain words
function tcGapText(tc) {
  const g = tc.gaps || [], out = [];
  if (g.includes('compressor')) out.push(`CFM, pressure and the extra picks' compressor power left out: no compressor reading for ${dfmt(tc.date)} (${tcNext()})`);
  if (g.includes('pressure')) out.push(`pressure left out: no main pressure readings for ${dfmt(tc.date)}`);
  const r = g.filter((x) => x.startsWith('rate:') && x !== 'rate:PACKING').map((x) => x.slice(5));
  if (r.length) out.push(`${r.map((x) => x.charAt(0) + x.slice(1).toLowerCase()).join(', ')} left out: no rate on the day's costing file (${tcNext()})`);
  if (g.includes('rate:PACKING')) out.push(`Packing left out: no packing amount on this month's costing days up to ${dfmt(tc.date)} yet, so there is no month-to-date rupees per metre (${tcNext()})`);
  return out;
}
// MB3 (rebuild spec 3.F, point 7): the held day beside the measured month to date. Realisation and profit use each quality's own folding % at it; the % said is the plant's at that
// day, over the same costing days. Plant sees neither money figure, so it reads what the % is instead.
function foldUsedTxt(date) {
  const Q = typeof fxSQDay === 'function' ? fxSQDay(date) : null;
  if (!Q || !Q.held || !ok(Q.ps)) return '';
  const v = `${f1(Q.ps * 100)}%`, now = foldNow(Q.held), at = Q.at === date ? 'this day' : dfmt(Q.at), over = `over the ${Q.mdays} costing days to ${at}`;
  if (isPlant()) return ` · folding shortage ${over}${now ? '' : Q.held.forced ? ', the day folding was nearest to normal' : ', the last day folding was caught up'}: ${v}`;
  return ` · realisation and profit use each quality's own folding %${now ? ` ${over} (the plant's: ${v})` : `, held at ${dfmt(Q.at)} (the plant's over ${Q.mdays} costing days: ${v})`}`;
}
function tcActionTiles(kpi, M = true) {   // M false (MB8): Folding shortage alone, a % (the plant on Today)
  if (!COST) { const why = `costing not loaded yet: press Refresh (the round arrow); if it stays, ${tcNext()}`;
    return [M ? kpi('Target cost per pick made', '—', '', null, why) : null, kpi('Folding shortage', '—', '', null, why)].filter(Boolean); }
  const date = D.latest, tc = tcRun(date), out = [];
  if (typeof wkPut === 'function') {   // Round J: the five steps, for the Working of the tile and the card
    const NM = {cfm: 'every loom at its target CFM', press: 'every loom at its best pressure', picks: 'every loom at its target effective RPM', added: 'costs that grow with the extra picks', quality: 'no B grade and no cut pieces'};
    wkPut('B3', tc.ok ? {c0: tc.c0, steps: tc.steps.map((x) => ({pp: x.pp, name: NM[x.id] || x.id})), left: tc.steps.filter((x) => !ok(x.pp)).map((x) => NM[x.id] || x.id).join(', ')} : null);
  }
  const t = tc.ok
    ? kpi('Target cost per pick made', pn(tc.cpp, 2), 'paise', el('span', {class: 'delta ' + (tc.cpp < tc.c0 ? 'up' : 'flat'), text: `now ${pn(tc.c0, 2)} · ${tcPp(tc.cpp - tc.c0)} paise`}),
      `${bName() ? bName() + ' · ' : ''}${tc.cover.full} of ${tc.cover.looms} looms with every target${tcGapText(tc).length ? ' · ' + tcGapText(tc).length + ' part' + (tcGapText(tc).length === 1 ? '' : 's') + ' left out' : ''}`)
    : kpi('Target cost per pick made', '—', '', null, `${tcUnavail(date)}. Next: ${tcNext()}.`);
  // Round C2b (audit #28): the note stays within 3 lines on a laptop; the lag note and the parts left out are at the top of
  // Where the saving is (tcFull), and on pointing at the note
  if (tc.ok) kpiCap(t, tcFull(tc));
  t.classList.add('tap'); t.setAttribute('role', 'button'); t.setAttribute('tabindex', '0'); t.setAttribute('aria-label', 'Target cost per pick made: open Where the saving is');
  tapTip(t, 'Tap to see Where the saving is: the five steps and every loom\'s part');   // Round A1: the hover note
  const go = () => navGoCard('actions', TC_CARD);
  t.addEventListener('click', go); t.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  if (M) out.push(t);
  const fs = tcShort(date);
  if (typeof wkPut === 'function') wkPut('B4', ok(fs.s) ? {A: fs.A, B: fs.B, C: fs.C, P: fs.P, days: fs.days, of: fs.of} : null);   // Round J
  out.push(ok(fs.s)
    ? actTap(kpi('Folding shortage', f1(fs.s * 100), '%', null, `month to date, ${fs.days} of ${fs.of} days (${dfmt(fs.from)}–${dfmt(fs.to)})${phoneW() ? '' : ' · picks woven but not folded as A grade, B grade or cut pieces'}${foldUsedTxt(date)}`), 'fold')   // Round A1: opens Folding shortage by day; MB4: on a phone what it is stays in the Guide and the Working
    : kpi('Folding shortage', '—', '', null, fs.of ? `no day this month has all its figures yet (${fs.out.map((o) => `${dfmt(o.date)}: ${o.why}`).slice(0, 2).join('; ')})${foldUsedTxt(date)}. Next: ${tcNext()}.` : `no costing day this month up to ${dfmt(date)} yet${foldUsedTxt(date)}. Next: ${tcNext()}.`));
  if (typeof fxTargetTiles === 'function') out.push(...fxTargetTiles(kpi, tc, fs));
  return out;
}
// Round C2b (audit #28): the Target cost per pick tile's note in full, at the top of Where the saving is
const tcFull = (tc) => `The Target cost per pick made tile in full: ${bName() ? bName() + ', ' : ''}${tc.cover.full} of ${tc.cover.looms} looms with every target${tcGapText(tc).length ? `; left out: ${tcGapText(tc).join('; ')}` : ''}. Folding, beams and dispatch lag the looms: this assumes they catch up within the month.`;
// Round C2b (audit #8): the five steps as a bridge, the short names under the bars (the table names them in full)
const TC_BR = {cfm: '1. Target CFM', press: '2. Pressure', picks: '3. Effective RPM', added: '4. Growing costs', quality: '5. No B grade or cut'};
function tcBridgeChart(tc) {
  const W = tcBridge(tc, TC_BR, 'Cost per pick made now', 'Target cost per pick made');
  if (!W) return null;
  return [waterfall(W.map((it) => it.gap ? {...it, tip: `${it.label}: left out, no figure (the table says why)`} : it), `Cost per pick made now to the target cost per pick made, step by step, ${dfmt(tc.date)}`, null, {dec: 2}),
    el('p', {class: 'note', text: `Each bar is a step of the table below, in paise per pick: green lowers the cost per pick made, red raises it; a step left out reads "—" (the table says why and what to do). The last bar is the Target cost per pick made tile, ${pn(tc.cpp, 2)} paise.`})];
}
function tcCard() {
  if (!COST) return null;
  const date = D.latest, tc = tcRun(date);
  if (!tc.ok) return card(TC_CARD, `${dfmt(date)} · target cost per pick made, step by step`,
    el('p', {class: 'empty', text: `${tcUnavail(date)}. Next: ${tcNext()}. This card never uses another day's costing.`}));
  const hgTab = (name) => () => navGoCard('quality', name);
  const go = (t, name) => el('button', {class: 'link', type: 'button', text: name ? npNowTxt(t, name) : NP_MENU ? npWhere(npOld(t)) : TITLES[t], onclick: () => name ? navGoCard(t, name) : npTab(t)});
  const toCosting = (name) => el('button', {class: 'link', type: 'button', text: npNowTxt('costing', name), onclick: () => { CDATE = date; navGoCard('costing', name); }});
  const st = Object.fromEntries(tc.steps.map((x) => [x.id, x]));
  const rsC = (x) => !ok(x) ? '—' : rs(x);
  const left = tcGapText(tc);
  // a step left out says why, with the same next step as tcGapText
  const noComp = `left out: no compressor reading for ${dfmt(date)}. Next: ${tcNext()}`;
  const why = (id) => id === 'cfm' && !tc.comp ? noComp : id === 'press' && st.press.pp == null ? (tc.comp ? `left out: no main pressure readings for ${dfmt(date)}. Next: ${tcNext()}` : noComp) : null;
  const lk = (p) => pn(p / 1e5, 2);
  const A = tc.add;
  const at = (v, r, dec, miss) => ok(r) ? `${rsC(v)} at ₹${pn(r, dec)}/m${dec === 3 ? ' (month to date)' : ''}` : `left out (${miss})`;
  const SAME_RS = '₹0 · same rupees, more picks';
  const stepRow = (label, sub, x, link, rsText) => [el('div', {}, el('div', {text: label}), sub ? el('div', {class: 'note', text: sub}) : null, link ? el('div', {}, link) : null),
    x && x.pp != null ? tcPp(x.pp) : el('span', {class: 'pill muted', text: 'left out'}), x && x.rs != null ? (rsText ? el('span', {class: 'tcsame', text: rsText}) : rsC(x.rs)) : '—'];
  const steps = el('div', {class: 'nosort tcsteps'}, table(['Step', ['Per pick', 'paise'], ['The day', '₹']], [
    [el('b', {text: 'Cost per pick made now'}), pn(tc.c0, 2), rsC(tc.c0 / 100 * tc.P)],
    stepRow('1. Every loom at its target CFM', why('cfm') || `${ok(tc.Sc) ? f0(tc.Sc / tc.rate) : '—'} kWh less at ₹${f2(tc.rate)} a unit (Power (Compressor) for the day)`, st.cfm, go('cfm', 'Current vs benchmark, best and target, by loom')),
    stepRow('2. Every loom at its best main pressure, the compressor turned down by the same amount', why('press') || (tc.floorN > tc.floorT + 1e-9 ? `the highest main pressure ${f2(tc.floorN)} → ${f2(tc.floorT)} kgf/cm² (for pressure the target is the best, whatever the Pressure tab's Reference switch shows), on the air left after step 1` : `the highest main pressure stays at ${f2(tc.floorT)} kgf/cm² with every loom at its best: nothing to save`) + (tc.noTgtP ? ` · ${tc.noTgtP} of ${tc.nPress} looms have no best pressure yet and stay where they run` : ''), st.press, go('pressure')),
    stepRow('3. Every loom at its target effective RPM', `+${lk(tc.E)} lakh picks, looms that ran only; a loom already above its target adds nothing; the same fixed costs are shared over ${lk(tc.P + tc.E)} lakh picks`, st.picks, go('erpm'), SAME_RS),
    stepRow('4. Costs that grow with the extra picks', `+${f0(tc.dM)} m: compressor power ${rsC(A.power)} · warping ${at(A.warping, tc.rates.warping, 2, 'no rate on the day\'s file')} · transport ${at(A.transport, tc.rates.transport, 2, 'no rate on the day\'s file')} · packing ${at(A.packing, tc.rates.packing, 3, 'no packing amount this month yet')}. Every other expense line stays the same.`, st.added, toCosting('Power')),
    stepRow('5. No B grade and no cut pieces', `the B grade expense line ${rs(st.quality.bgrade)} and the cut piece loss ${rs(st.quality.cut)} both taken as 0`, st.quality, toCosting('B grade and cut pieces')),
    [el('b', {text: 'Target cost per pick made'}), el('b', {text: pn(tc.cpp, 2)}), rsC(tc.cpp / 100 * (tc.P + tc.E))]], [1, 2]));
  // the loom-wise / head-group-wise table, gaps last with the next step
  const hg = bv('tc') === 'hg';
  // Round L1: the head group filter, Loom-wise only (rule 8): a loom is in when one of its qualities that day is the one picked
  // a changeover loom keeps its parts on the picked quality only (tcGroup of the filtered parts, as tc.rows is of every part)
  const hf = hg ? null : hgf(), R = hg ? tcGroup(tc.parts, (q) => q.hg + '|' + q.width) : hf ? tcGroup(tc.parts.filter((q) => hgfIn(q, hf)), (q) => q.loom) : tc.rows;
  const hx = tc.rows.flatMap((o) => (o.hgs || []).map((h) => ({hg: h, width: o.width})));
  // the next step for a row's gap: a missing target → Targets; no picks per metre → Costing; a missing reading → Data health (owner) or tell the owner
  const gapCell = (o) => { const g = o.gap, tg = /no target/.test(g), pm = g.includes('picks per metre');
    const rd = /no CFM reading|no picks recorded/.test(g), next = [];   // one next step per kind of gap the row has
    if (tg) next.push((typeof tabAllowed !== 'function' || tabAllowed('targets')) && !(typeof isOwnerRole === 'function' && isOwnerRole()) ? el('button', {class: 'link', type: 'button', text: 'Set a target on Targets', onclick: () => npTab('targets')})
      : el('span', {class: 'note', text: 'Next: tell Divyam, who sets the targets on Targets.'}));   // N4: the Owner role reads Targets but sets none
    if (pm) next.push(el('button', {class: 'link', type: 'button', text: 'Check the day on Costing', onclick: () => toCosting('Production by quality head group').click()}));
    if (rd || !next.length) next.push(tcOwner() ? el('button', {class: 'link', type: 'button', text: 'See Files per day on Data health', onclick: () => npTab('data')}) : el('span', {class: 'note', text: 'Next: tell the owner'}));
    return el('div', {}, el('span', {class: 'pill muted', style: 'white-space:normal', text: g}), ...next.map((n) => el('div', {}, n))); };
  const name = (o) => hg ? el('div', {}, el('button', {class: 'link', type: 'button', text: `${o.hgs[0]} · ${o.width}`, onclick: hgTab('Current vs reference')}))
    : el('div', {}, loomLink(o.loom, date, 'Loom ' + o.loom, null, {beside: true}), el('div', {class: 'note', text: `${o.hgs.join(', ')} · ${o.width} cm`}));
  const cell = (v, fmt) => ok(v) ? fmt(v) : '—';
  // MB15A: on a new page the CFM saving of a row by the savings rule
  const svL = (v, o) => npRuleL(v, [date], o ? (hg ? (x) => x.hg === o.hgs[0] && String(x.width) === String(o.width) : (x) => +x.loom === +o.loom && (!hf || hgfIn(x, hf))) : hf ? (x) => hgfIn(x, hf) : undefined, o ? {one: !hg} : {own: 'their own picks'}), svC = (v, o) => { const L = ok(v) ? svL(v, o) : []; return L.length ? npRuleCell(v, rs(v), L) : cell(v, rs); };
  const phone = window.matchMedia('(max-width: 560px)').matches;
  const tot = R.reduce((a, o) => ({cfm: a.cfm + (o.cfmRs || 0), E: a.E + (o.E || 0), dM: a.dM + (o.dM || 0), ef: a.ef + o.effect}), {cfm: 0, E: 0, dM: 0, ef: 0});
  const top = [el('p', {class: 'note tcfull', text: tcFull(tc)}), ...(tcBridgeChart(tc) || [])];
  if (!(hg ? R : tc.rows).length) return card(TC_CARD, `${dfmt(date)} · target cost per pick made, step by step`, ...top, steps, el('p', {class: 'empty', text: `No loom ran on ${dfmt(date)}, so there is no loom to bring to its targets. Pick another day with the date chip at the top of the page.`}));
  const heads = [hg ? 'Head group' : 'Loom', hg ? ['Looms', 'ran'] : null, ['CFM saving', '₹'], ['Extra picks', 'lakh'], ['Extra metres', 'm'], ['Effect on cost per pick made', 'paise']].filter(Boolean);
  const body = phone
    ? sortableChart('tc-' + (hg ? 'hg' : 'loom'), R, [{v: 'name', label: hg ? 'Head group' : 'Loom', get: (o) => hg ? o.hgs[0] : o.loom, d: 'a'}, ...(hg ? [{v: 'looms', label: 'Looms', get: (o) => o.looms.length}] : []),
      {v: 'cfm', label: 'CFM saving', get: (o) => o.cfmRs}, {v: 'E', label: 'Extra picks', get: (o) => o.E}, {v: 'dM', label: 'Extra metres', get: (o) => o.dM}, {v: 'ef', label: 'Effect on cost per pick made', get: (o) => o.effect, d: 'a'}],
      (RR) => el('div', {}, RR.map((o) => el('div', {style: 'padding:10px 0;border-top:1px solid var(--line, #ddd)'}, name(o),
        hg ? el('div', {text: `Looms: ${o.looms.length}`}) : null,
        el('div', {text: `CFM saving: ${[cell(o.cfmRs, rs), ...(ok(o.cfmRs) ? svL(o.cfmRs, o) : [])].join(' · ')} · Extra picks: ${cell(o.E, (v) => pn(v / 1e5, 3))} lakh · Extra metres: ${cell(o.dM, f0)} m`}),
        el('div', {text: `Effect on cost per pick made: ${tcPp(o.effect)} paise`}), o.gap ? gapCell(o) : null))), {b: 'ef', d: 'a'})
    : table(heads, [...R.map((o) => [el('div', {}, name(o), o.gap ? gapCell(o) : null), ...(hg ? [o.looms.length] : []), svC(o.cfmRs, o), cell(o.E, (v) => pn(v / 1e5, 3)), cell(o.dM, f0), sortAs(el('span', {text: tcPp(o.effect)}), o.none ? null : o.effect)]),
      [el('b', {text: hf ? hgfTot() : 'Total'}), ...(hg ? [R.reduce((a, o) => a + o.looms.length, 0)] : []), svC(tot.cfm), pn(tot.E / 1e5, 3), f0(tot.dM), tcPp(tot.ef)]], hg ? [1, 2, 3, 4, 5] : [1, 2, 3, 4]);
  return card(TC_CARD, `${dfmt(date)} · headline cost per pick made${bName() ? ', ' + bName() : ''} · whole plant, both widths`,
    ...top, steps,
    el('p', {class: 'note', text: `Coverage: ${tc.cover.full} of ${tc.cover.looms} looms that ran have a target CFM, a target RPM and a picks-per-metre figure for their quality on the day's costing; the rest count only the parts they have and are listed below as gaps, never as 0.${left.length ? ' ' + left.join('. ') + '.' : ''}`}),
    el('div', {class: 'toolbar'}, bvSeg('tc'), hgfBar(hx, {hgView: hg})), hf && !R.length ? hgfEmpty() : body,
    el('p', {class: 'note', text: `Effect on cost per pick made = (− the CFM saving + the added costs − today's cost per pick made × the extra picks) ÷ the target day's ${lk(tc.P + tc.E)} lakh picks. The pressure step (${tcPp(tc.floorPp.press)} paise on that footing) and step 5 (${tcPp(tc.floorPp.quality)} paise) are whole-floor and not split by ${hg ? 'head group' : 'loom'}; with them ${hf ? 'every loom\'s rows (clear the filter to see them all)' : 'the rows'} add up to the change on the tile.`}),
    el('p', {class: 'note', text: 'Folding, beams and dispatch lag the looms. Valuing warping, transport and packing on metres woven assumes they catch up within the month. Extra metres are worked out loom by loom: extra picks ÷ the picks per metre of its quality on the day\'s costing.'}));
}
// Round A1 (Divyam, 24 Nov 2026): Folding shortage by day, opened from the Folding shortage tile (owner for now). Each
// costing day's own shortage and the month to date up to it (foldDays, the tile's own count), its own period (month to
// date to begin with) and a week line on the shortage of each week's days together. A day missing a figure is left out
// and named, never drawn as 0.
let TCFPER = 'mtd';
const FOLD_WIN = 5;   // Round C2b (audit #9): points either side of the month to date line that the day's own dots may stretch the axis to
vcOne('w2-act-fold-period', ['7', '14', '30', 'mtd', 'range'], (v) => { TCFPER = v; });
function tcFoldCard() {
  if (!COST) return null;
  const title = ACTV.fold[0], sub = 'whole plant, both widths · 1 − (A-grade folded + B grade + cut piece picks) ÷ production picks';
  const all = foldFd().filter((r) => r.date <= D.latest);
  if (!all.length) return card(title, sub, el('p', {class: 'empty', text: `No costing day up to ${dfmt(D.latest)} yet. Next: ${tcNext()}.`}));
  const FP = cMon() ? pmPer('fold') : TCFPER, ds = all.map((r) => r.date), inR = FP === 'range' ? new Set(rngDays(ds)) : null, ym = D.latest.slice(0, 7);
  const per = cMon() ? pmIn('fold', all) : FP === 'mtd' ? all.filter((r) => r.date.slice(0, 7) === ym) : inR ? all.filter((r) => inR.has(r.date)) : all.slice(-(+FP));
  const good = all.filter((r) => !r.why), sh = (L) => { const P = L.reduce((a, r) => a + r.P, 0); return P > 0 ? 1 - L.reduce((a, r) => a + r.A + r.B + r.C, 0) / P : null; };
  const b = (v, t, sh2) => el('button', {type: 'button', 'aria-pressed': TCFPER === v ? 'true' : 'false', 'aria-label': t, onclick: (ev) => { TCFPER = v; vcSet('w2-act-fold-period', v); redrawCard(ev.currentTarget); }}, el('span', {class: 'lgl', text: t}), el('span', {class: 'sml', text: sh2 || t}));
  const bar = el('div', {class: 'toolbar perbar stickper'}, cMon() ? pmPerCtl('fold') : el('div', {class: 'seg', role: 'group', 'aria-label': 'Period'}, b('7', '7 days', '7d'), b('14', '14 days', '14d'), b('30', '30 days', '30d'), b('mtd', 'Month to date', 'MTD'), b('range', 'Dates')),
    FP === 'range' && !cMon() ? rngCtl(ds, render) : null, per.length ? el('span', {class: 'note', text: `${FP === 'mtd' ? 'Month to date: ' : ''}${dfmt(per[0].date)} – ${dfmt(per.at(-1).date)} · ${per.filter((r) => !r.why).length} of ${per.length} costing day${per.length === 1 ? '' : 's'} with every figure`}) : null,
    wkPill(wkBy(good, D.latest, (r) => r.date, sh, 'down'), {what: 'Folding shortage', fmt: (v) => (100 * v).toFixed(1), unit: '%', dunit: ' points'}));
  const pc = (v) => pcz(v, 1), lk = (p) => pn(p / 1e5, 2);   // Round C2b (audit #9): "0.0%", never "−0.0%"
  // Round C2b (audit #9): the month to date line (the tile) leads; the day's own figure is faint dots; the axis fits the month to
  // date line ± FOLD_WIN points and the dots inside that, and a dot outside it sits at the edge as an arrow with its value
  const mv = per.map((r) => ok(r.mtd) && r.mtdDays ? 100 * r.mtd : null);
  const chart = per.some((r) => ok(r.s)) ? lineChart({id: 'act-fold', dates: per.map((r) => r.date), aria: 'Folding shortage by day, %', fmt: (v) => pn(v, 1).replace(/^-(?=0\.0$)/, '').replace('-', '−') + '%',
    series: [{key: 'mtd', name: 'Month to date, %', vals: mv}, {key: 'day', name: 'The day\'s own, %', vals: per.map((r) => ok(r.s) ? 100 * r.s : null), dots: true, win: dotWin(mv, FOLD_WIN),
      per: perAvg(per, {get: (r) => ok(r.s) ? 100 * r.s : null, agg: 'w', w: (r) => r.P})}]})   // Round C2a (#29): 1 − Σ (folded + B grade + cut) ÷ Σ production picks, the days with every figure
    : el('p', {class: 'empty', text: 'No day in this period has every figure: pick a longer period.'});
  const last = per.at(-1);
  const tb = actTable('fold', ['Date', ['Production picks', 'lakh'], ['A-grade folded', 'lakh picks'], ['B grade', 'lakh picks'], ['Cut pieces', 'lakh picks'], ['The day\'s own', '%'], ['Month to date', '%']],
    per.slice().reverse().map((r) => r.why ? [[dfmt(r.date), el('span', {class: 'pill muted', text: `left out: ${r.why}`}), '—', '—', '—', '—', pc(r.mtdDays ? r.mtd : null)], [r.date, null, null, null, null, null, r.mtdDays ? r.mtd : null]]
      : [[dfmt(r.date), lk(r.P), lk(r.A), lk(r.B), lk(r.C), pc(r.s), pc(r.mtd)], [r.date, r.P, r.A, r.B, r.C, r.s, r.mtd]]), [1, 2, 3, 4, 5, 6]);
  const miss = per.filter((r) => r.why);
  // CQF (spec 13.1): how far folding is behind (foldBehind, calc.js): metres and days of production, never a loss
  // MB3: under half a day but past the limit (fold_held_tol) it is not called up to date, since the folding % is then held; past the 10 costing days the next line says what to ask
  const la = all.at(-1), fb = {days: la.fbd, m: la.fbm, n: la.fbn, why: `under ${FN_MIN} costing days with a folding figure`}, H = foldHeld(all, D.latest), tol = LIM('fold_held_tol'), asks = !!H && H.forced;
  const up = (x) => pn(Math.abs(x), Math.abs(x) < 0.5 ? 2 : 1).replace(/\.?0+$/, '') || '0', dw = (x) => `${up(x)} day${up(x) === '1' ? '' : 's'}`;
  const behind = el('p', {class: 'note foldbehind', text: !ok(fb.days) ? `Folding behind: not worked out yet (${fb.why}). Next: nothing to do, it comes as costing days are added.`
    : Math.abs(fb.days) < tol ? `Folding is up to date: ${f0(Math.abs(fb.m))} m (${dw(fb.days)} of production) ${fb.m >= 0 ? 'behind' : 'ahead'} over the last ${fb.n} costing days, less the normal shortage. Next: nothing to do.`
    : fb.days > 0 ? `Folding is about ${dw(fb.days)} behind: ${f0(fb.m)} m made in the last ${fb.n} costing days, less the normal shortage, are not folded yet. This is timing, not a loss. Next: ${asks ? 'see the next line' : 'folding catches it up'}.`
    : `Folding is about ${dw(fb.days)} ahead: ${f0(-fb.m)} m more than were made in the last ${fb.n} costing days, less the normal shortage, are folded. This is timing, not a gain. Next: ${asks ? 'see the next line' : 'nothing to do'}.`});
  // MB3 (rebuild spec 3.F): the day the money figures take their folding % at. Each quality has its own (By quality below); the % said is the plant's over the same days
  const hq = H && typeof fxSQDay === 'function' ? fxSQDay(D.latest) : null, now = foldNow(H), pl = hq && ok(hq.ps) ? ` (the plant's over ${hq.mdays} costing days: ${pc(hq.ps)})` : '';
  const used = !H ? null : el('p', {class: 'note foldheld', text: `Realisation, profit and folded cost by quality use each quality's own folding % ${now ? 'up to' : 'held at'} ${dfmt(H.day)}${pl}${
    H.forced ? `, the day nearest to normal: folding ${H.behind < 0 ? 'ahead of normal' : 'behind'} for ${H.since == null ? 'every costing day' : `${H.since} costing days`}. Next: ask the plant to ${H.behind < 0 ? '' : 'fold the waiting cloth or '}recheck the folded metres.`
    : now ? `: folding is caught up, within ${tol} day of normal, so nothing is held. Next: nothing to do.`
    : `, the last day folding was within ${tol} day of normal: late folding does not move them. Next: nothing to do until folding catches up.`}`});
  return card(title, sub, behind, used,
    ...(last ? notePh(`${dfmt(last.date)}: month to date ${pc(last.mtdDays ? last.mtd : null)} over ${last.mtdDays} day${last.mtdDays === 1 ? '' : 's'}${ok(last.s) ? `, the day's own ${pc(last.s)}` : ` (the day itself is left out: ${last.why})`}. The month to date line (solid) is the tile; it starts again on the 1st. The day's own figure is the faint dots; the axis fits the month to date line and the dots within ${FOLD_WIN} points of its range, and a dot off the axis sits at its edge as an arrow with its value.`,
      `${dfmt(last.date)}: month to date ${pc(last.mtdDays ? last.mtd : null)}${ok(last.s) ? `, the day's own ${pc(last.s)}` : ''}. Solid line: month to date (the tile). Dots: each day's own; an arrow at the edge is a day off the axis. More in the Guide, under Actions.`) : []),
    bar, chart, tb,
    miss.length ? el('p', {class: 'note', text: `${miss.length} day${miss.length === 1 ? '' : 's'} left out (a figure missing; never counted as 0). Next: ${tcNext()}.`}) : null,
    ...tcFoldByQ(),
    el('p', {class: 'note', text: 'B grade picks = each register entry\'s metres × its quality\'s picks per metre; cut piece picks = cut metres × the floor\'s average picks per metre that day. The day\'s own figure jumps more than the month to date, because folding lags the looms: a taka woven one day can be folded the next.'}));
}
// Round A10 (Divyam, 26 Nov 2026, D0–D3; design 2026-11-27_folding-shortage-design.md section 3): By quality, under Folding
// shortage by day, for the date chip's day (month to date as at it). One row per quality across both widths (its head group's
// Style-map name, D2), with the widths it ran on: its days with a figure (n of m), its own %, the % used and where it comes
// from (its own once it ran 7 of those days, else its own last month's, else the plant's: D1), its loom picks. Most picks
// first. Then the check line: the figures used, re-added by their loom picks, against the plant's (D3: named, never forced).
// No money (loom picks and %), so it shows wherever this view shows.
function tcFoldByQ() {
  const Q = typeof fxSQDay === 'function' ? fxSQDay(D.latest) : null, h = el('h3', {style: 'margin-top:14px', text: 'By quality'});
  // Round B2 (A10 backlog): while the costing or the loom data loads, say so rather than leave the table out with no word
  if (!Q) return [h, el('p', {class: 'note', text: 'Loading the costing and the loom data… If this stays, press Refresh (the round arrow).'})];
  const R = Object.entries(Q.by).filter(([, e]) => e.picks > 0 || e.late).map(([q, e]) => ({q, e})).sort((a, b) => b.e.picks - a.e.picks), over = Q.held ? `over ${Q.mdays} costing days` : 'month to date';
  const intro = el('p', {class: 'note', text: Q.held ? `${dfmt(D.latest)}: each quality's own folding % = each day's own figure weighted by the quality's loom picks that day, over the last ${Q.mdays} costing days with a figure up to ${dfmt(Q.at)}${foldNow(Q.held) ? '' : `, where the folding % is held`}. It is used once the quality has run on ${Q.min} of those days (a day on either width counts once); before that, the plant's over the same days.`
    : `${dfmt(D.latest)}, month to date: each quality's own folding % = each day's own figure weighted by the quality's loom picks that day. It is used once the quality has run on ${Q.min} costing days with a figure (a day on either width counts once); before that, its own figure from last month, then the plant's.`});
  if (!R.length) return [h, intro, el('p', {class: 'empty', text: `No quality wove on a costing day${Q.held ? '' : ' of this month'} with a figure up to ${dfmt(D.latest)} yet. Next: ${tcNext()}.`})];
  const pc2 = (v) => ok(v) ? (100 * v).toFixed(2) + '%' : '—', lk = (p) => p > 0 ? pn(p / 1e5, 2) : '—';
  const mo = (m) => new Date(m + '-01T00:00:00Z').toLocaleString('en-IN', {month: 'short', timeZone: 'UTC'});
  const src = (e) => e.src === 'own' ? 'its own figure' : e.src === 'own-last' ? `its own ${mo(e.from)} figure` : e.src === 'plant' ? (e.late ? `the plant's (did not run in the ${Q.mdays} costing days to ${dfmt(Q.at)})` : `the plant's (ran under ${Q.min} days)`)
    : e.src === 'plant-earlier' ? `the plant's of ${dfmt(e.at)} (ran under ${Q.min} days)` : `none yet. Next: ${tcNext()}`;
  const name = (q, e) => `${(e.names.length ? e.names : [q]).join(' / ')} · ${e.ws.join(' and ')} cm`;
  const tb = actTable('foldq', ['Quality', ['Days with a figure', `of ${Q.mdays}`], ['Its own', Q.held ? '%' : '% month to date'], ['Figure used', '%'], ['From', 'which'], ['Loom picks', 'lakh']],
    R.map(({q, e}) => [[name(q, e), `${e.n} of ${Q.mdays}`, pc2(e.own), el('b', {text: pc2(e.s)}), src(e), lk(e.picks)], [name(q, e), e.n, e.own, e.s, src(e), e.picks]]), [1, 2, 3, 5]);
  if (typeof wkPut === 'function') {   // the Working: the first quality on its own figure, else the first row; and the check line
    const t = R.find((x) => x.e.src === 'own') || R[0];
    wkPut('B4:q', {name: name(t.q, t.e), num: t.e.num, pf: t.e.pf, n: t.e.n, m: Q.mdays, s: t.e.s, own: t.e.own, src: t.e.src, min: Q.min, held: Q.held ? dfmt(Q.at) : null});
    wkPut('B4:qt', ok(Q.readd) ? {readd: Q.readd, ps: Q.ps, lp: Q.lp} : null);
  }
  const pl = Q.back.filter((x) => x.src !== 'own-last'), la = Q.back.filter((x) => x.src === 'own-last'), sgn = (v) => (Math.round(v * 100) < 0 ? '−' : '+') + Math.abs(v).toFixed(2);   // the sign of the figure as shown, as the Working's line
  const why = [pl.length ? `${pl.length} quality${pl.length === 1 ? '' : ' qualities'} on the plant's figure (${lk(pl.reduce((a, x) => a + x.pf, 0))} lakh picks)` : null,
    la.length ? `${la.length} on its own last month's figure` : null,
    Q.lp > 0 && Math.abs(Q.cp / Q.lp - 1) >= 0.00005 ? `costing picks are ${Math.abs(100 * (Q.cp / Q.lp - 1)).toFixed(2)}% ${Q.cp >= Q.lp ? 'above' : 'below'} loom picks` : null,
    Q.unas > 0 ? `${lk(Q.unas)} lakh picks with no head group at the plant's figure` : null].filter(Boolean);
  const chk = ok(Q.readd) ? `Check: the figures used, re-added by their loom picks, give ${pc2(Q.readd)} against the plant's ${pc2(Q.ps)} (${sgn(100 * Q.diff)} points)${why.length ? ': ' + why.join(', ') : ''}. A check, not a gap: nothing is forced to tie.`
    : `Check: not worked out yet (no quality wove on a costing day with a figure). Next: ${tcNext()}.`;
  // Round C2b (Divyam, 28 Nov 2026, audit #33): the figures used as ranked bars above the table, the plant's month to date as a
  // dashed line; a quality on its own figure in lime (now), one on a fallback (last month's, the plant's) grey. No money.
  const fb = R.filter(({e}) => ok(e.s)), fo = R.filter(({e}) => !ok(e.s));
  const qchart = fb.length ? [signedBars(fb.map(({q, e}) => ({label: name(q, e), v: 100 * e.s, own: ok(e.own) ? 100 * e.own : null, lp: e.picks, color: e.src === 'own' ? 'var(--bar)' : 'var(--muted-2)', text: pc2(e.s),
      title: `${name(q, e)}: figure used ${pc2(e.s)} (${src(e)}); its own ${pc2(e.own)}${Q.held ? '' : ' month to date'} over ${e.n} of ${Q.mdays} days; ${lk(e.picks)} lakh loom picks`})),
    {aria: `Folding % used for each quality, ${over}, as at ${dfmt(Q.held ? Q.at : D.latest)}`, fmt: (v) => pn(v, 2) + '%', axis: `Folding % used, ${over}`, labelW: 150, limit: 15, more: 'qualities', nameLabel: 'Quality', sortLabel: 'Figure used', sortId: 'act-foldq-bars',
      sortBases: [{v: 'own', label: Q.held ? 'Its own %' : 'Its own % month to date', get: (r) => ok(r.own) ? r.own : null}, {v: 'lp', label: 'Loom picks', get: (r) => ok(r.lp) ? r.lp : null}],
      ref: ok(Q.ps) ? {v: 100 * Q.ps, label: `Plant ${pc2(Q.ps)}`} : null}),
    el('div', {class: 'legend'}, el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--bar)'}), 'its own figure'), el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--muted-2)'}), Q.held ? 'the plant\'s: it ran on too few of the days' : 'a fallback: its own last month\'s, or the plant\'s'),
      el('span', {class: 'lg'}, legendShape('dash'), Q.held ? 'the plant\'s over the same days' : 'the plant\'s month to date')),
    fo.length ? el('p', {class: 'note', text: `No folding figure yet (not drawn, never 0): ${fo.map(({q, e}) => name(q, e)).join('; ')}. Next: ${tcNext()}.`}) : null] : [];
  return [h, intro, ...qchart, tb, el('p', {class: 'note', text: chk})];
}
// ================================================================ END COSTING TAB
// COSTING-TAB>>
