// W2 Looms · app/model.js — Double panna, effective RPM and best loom-day: the rules that derive figures from the pipeline data.
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step).
'use strict';
// ---------------------------------------------------------------- Double panna
// 280 cm looms weave two panels side by side, so each machine pick makes two fabric picks. Default: double panna for every
// 280 cm head group; a head group can be switched to single panna (saved in the Config Sheet's App targets tab as a panna__ row).
// Fabric picks drive "Picks" and air per 1,000 picks. RPM, CFM and warp-break rate stay on the machine's own picks.
let SINGLE = new Set(), pannaLoaded = false;
const pf = (w, hg) => String(w) === '280' && !SINGLE.has(hg) ? 2 : 1;
const pannaId = (w, hg) => 'panna__' + tgtId(w, hg);
// Re-derive fabric picks and air per 1,000 picks for the current switches. Idempotent: loom-day records keep machine picks and air;
// benchmark air figures are rescaled from the panna the pipeline applied when it computed them (old data: none applied).
function applyPanna(data) {
  if (!data) return;
  // MB3: the loom-days change in place, so what is worked from their picks and kept (fabric.js fxSQDay) reads this to know they moved
  data.panna_n = (data.panna_n || 0) + 1;
  const fix = (x, w, hg) => { if (!x) return; const f = pf(w, hg); x.fpicks = (x.picks || 0) * f; x.apk = x.fpicks && ok(x.air) ? 1000 * x.air / x.fpicks : null; };
  for (const x of data.loomdays || []) fix(x, x.width, x.hg);
  for (const b of data.benchmarks || []) {
    if (!b._o) b._o = {pf: ok(b.panna) ? b.panna : 1, apk: b.apk, best_apk: b.best_apk, cur_apk: b.cur_apk, rv: b.runs && b.runs.apk ? b.runs.apk.value : null};
    const s = b._o.pf / pf(b.width, b.hg);
    b.apk = ok(b._o.apk) ? b._o.apk * s : b._o.apk; b.best_apk = ok(b._o.best_apk) ? b._o.best_apk * s : b._o.best_apk;
    b.cur_apk = ok(b._o.cur_apk) ? b._o.cur_apk * s : b._o.cur_apk;
    for (const R of Object.values(b.runs || {})) for (const r of [R.lo, R.hi, R.best, ...(R.top || [])]) fix(r, b.width, b.hg);
    if (b.runs && b.runs.apk && ok(b._o.rv)) b.runs.apk.value = b._o.rv * s;
  }
}
// Benchmark CFM for a loom-day = benchmark air per 1,000 fabric picks × panna × the loom's RPM ÷ 1,000 (CFM itself is never doubled).
const cfmOf = (apk, w, hg, rpm) => ok(apk) && ok(rpm) && rpm > 0 ? apk * pf(w, hg) * rpm / 1000 : null;

// ---------------------------------------------------------------- Effective RPM
// Effective RPM = RPM × efficiency ÷ 100 = machine picks per minute of run + stop time. Benchmark: 90th percentile of the
// head group's loom-days (like RPM); best: the highest loom-day; target: erpm_target_pct (93%) of the target RPM (no separate entry).
const erpmTgt = () => LIM('erpm_target_pct') / 100;   // Round E1 (audit H1): Settings erpm_target_pct
const erpmOf = (x) => x && ok(x.rpm) && ok(x.eff) ? x.rpm * x.eff / 100 : null;
const tgtE = (w, hg) => { const t = tgt(w, hg); return t && ok(t.rpm) ? t.rpm * erpmTgt() : null; };
// Data from before the pipeline computed it: derive it on each loom-day, and the benchmark from the loom-days kept on the page.
function addErpm(data) {
  if (!data || data._erpm) return; data._erpm = true;
  const fix = (x) => { if (x && !ok(x.erpm)) x.erpm = erpmOf(x); };
  for (const x of data.loomdays || []) fix(x);
  const pHigh = (data.settings && data.settings.benchmark_pct_high) || 90;
  for (const b of data.benchmarks || []) {
    for (const R of Object.values(b.runs || {})) for (const r of [R.lo, R.hi, R.best, ...(R.top || [])]) fix(r);
    if (b.runs && b.runs.erpm) { if (!ok(b.erpm)) b.erpm = b.runs.erpm.value; continue; }
    const s = (data.loomdays || []).filter((x) => String(x.width) === String(b.width) && x.hg === b.hg && x.eligible && ok(x.erpm) && (!data.latest || x.date <= data.latest))
      .sort((a, c) => a.erpm - c.erpm || a.date.localeCompare(c.date) || a.loom - c.loom);
    if (!s.length) continue;
    const k = (s.length - 1) * pHigh / 100, f = Math.floor(k), c = Math.ceil(k), fr = k - f;
    const val = f === c ? s[f].erpm : s[f].erpm + (s[c].erpm - s[f].erpm) * fr;
    const better = s.filter((x) => x.erpm >= val - 1e-9).sort((a, c2) => c2.erpm - a.erpm || a.date.localeCompare(c2.date) || a.loom - c2.loom);
    const R = {pct: pHigh, value: val, pos: k, of: s.length, lo: s[f], lo_w: f !== c ? 1 - fr : 1, dropped: [], best: s[s.length - 1], n_better: better.length, top: better.slice(0, 40), local: true};
    if (f !== c) Object.assign(R, {hi: s[c], hi_w: fr});
    b.runs = b.runs || {}; b.runs.erpm = R; b.erpm = val; b.best_erpm = s[s.length - 1].erpm;
  }
  // CQ chain CQ2: the benchmarks, bests, medians and drift alerts on Running only (calc.js cqApply), wherever the data is made ready
  if (typeof cqApply === 'function') cqApply(data);
  if (typeof plantReady === 'function') plantReady(data);   // MB2: the plant's figures, for the quality of a loom whose reading is missing
}

function agg(L) {
  let picks = 0, fpicks = 0, run = 0, stop = 0, air = 0, warp = 0, mw = 0, mmax = 0, weft = 0, wfp = 0, wfm = 0; const looms = new Set();
  for (const x of L) {
    picks += x.picks || 0; fpicks += ok(x.fpicks) ? x.fpicks : (x.picks || 0); run += x.run || 0; stop += x.stop || 0; air += x.air || 0; warp += x.warp || 0;
    if (ok(x.weft)) { weft += x.weft; wfp += x.picks || 0; wfm += (x.run || 0) + (x.stop || 0); }   // CQ3: weft breaks, over the loom-days that carry them (none: a gap)
    mw += (x.main || 0) * (x.run || 0); mmax = Math.max(mmax, x.main_max || 0); looms.add(x.loom);
  }
  if (!run || !picks) return null;
  return {looms: looms.size, picks, fpicks, run, stop, air, warp, rpm: picks / run, eff: 100 * run / (run + stop), erpm: picks / (run + stop),
    apk: 1000 * air / fpicks, cfm: air / run, main: mw / run, main_max: mmax, warpRate: warp / picks * 1e5, warpK: brkK(picks, run + stop), weftK: brkK(wfp, wfm), weft: wfp > 0 ? weft : null, weftRate: wfp > 0 ? weft / wfp * 1e5 : null};
}

// Divyam, 30 Dec 2026: wherever warp or weft breaks are told per 100k machine picks, the number of breaks behind the rate stands beside it: the breaks of the same loom-days the rate is worked on, added up.
// A rate with no breaks of its own (a benchmark, a median, the beam line) has none, and none is made up. brkCt: the number in words; brkAnd: a figure in a sentence with its number behind it.
const brkCt = (n) => !ok(n) ? '' : `${f0(n)} break${Math.round(n) === 1 ? '' : 's'}`, brkAnd = (t, n) => ok(n) ? `${t} (${brkCt(n)})` : t;
// Divyam, 30 Dec 2026 (evening): the breaks a loom a day come first, then their number, then the rate, small. k: the machine picks of a loom-day, in 100k (calc.js brkK). brkSm: the small words;
// brkDayC: a cell (x: more small words; the column sorts on the breaks a loom a day); brkSay: a figure in a sentence; brkRef: a benchmark or a line, which has no number of breaks of its own
const brkF = (v, k) => ok(brkPd(v, k)) ? f1(brkPd(v, k)) : '—', brkSm = (v, n) => [ok(n) ? brkCt(n) : null, ok(v) ? `${f2(v)} per 100k` : null].filter(Boolean).join(' · ');
const brkDayC = (v, n, k, ...x) => !ok(v) || !ok(k) ? '—' : sortAs(el('span', {}, brkF(v, k), el('small', {class: 'bn'}, ok(n) ? [el('span', {text: brkCt(n)}), el('i', {text: ' · '})] : null, el('span', {text: `${f2(v)} per 100k`})), ...x), brkPd(v, k));
const BRK_U = 'a loom a day', brkSay = (v, n, k, u = 'breaks a loom a day') => !ok(v) || !ok(k) ? '—' : `${brkF(v, k)} ${u} (${[ok(n) ? `${f0(n)} in all` : null, `${f2(v)} per 100k machine picks`].filter(Boolean).join(', ')})`;
const brkRef = (b, k, u = 'a loom a day') => !ok(b) ? '—' : ok(k) ? `${brkF(b, k)} ${u} (${f2(b)} per 100k machine picks)` : `${f2(b)} per 100k machine picks`;

// MB9: the loom-days a quality's average of air is worked on. All of them, as in the brief; on the new pages a quality with no loom read at all is left out, so a gap is never drawn as 0
const airAny = (L) => { if (typeof npIs !== 'function' || !npIs()) return L; const on = new Set(L.filter((x) => x.air > 0).map((x) => key(x.width, x.hg))); return L.filter((x) => on.has(key(x.width, x.hg))); };
// The loom-days with no CFM reading, in words, under a card of the new pages: the loom, its quality and the days. out: the card has no average they count in
function airOffNote(L, out) {
  const N = typeof npIs === 'function' && npIs() ? (L || []).filter((x) => x.run > 0 && !(x.air > 0)).sort((a, b) => a.loom - b.loom || a.date.localeCompare(b.date)) : [], by = new Map(); if (!N.length) return null;
  for (const x of N) { const k = `loom ${x.loom} (${!x.hg || x.hg === 'Unassigned' ? 'no head group' : x.hg})`; if (!by.has(k)) by.set(k, []); by.get(k).push(x.date); }
  const one = new Set(N.map((x) => x.date)).size === 1, days = (A) => `${A.slice(0, 3).map(dfmt).join(', ')}${A.length > 3 ? ` and ${A.length - 3} more days` : ''}`, who = [...by].map(([k, A]) => one ? k : `${k} on ${days(A)}`);
  return el('p', {class: 'note', text: `No CFM reading on ${N.length === 1 ? '1 loom-day' : `${N.length} loom-days`}${one ? `, ${dfmt(N[0].date)}` : ''}: ${who.slice(0, 6).join(one ? ', ' : '; ')}${who.length > 6 ? ` and ${who.length - 6} more` : ''}. ${out ? 'Left out here, never 0' : 'Such a loom is a gap, never 0; in an average with other looms or days it counts as 0, as on Today'}. Next: check those looms' readings in the days' loom files.`});
}

// ---------------------------------------------------------------- Best loom-day
// The single best loom-day behind each benchmark: fastest RPM, lowest air per 1,000 picks, lowest pressure.
// New data carries it with the benchmark (all history); older data falls back to the loom-days kept on this page.
const BEST_OK = {rpm: 1, erpm: 1, apk: 1, main_max: 1, main: 1};
const HIGH = {rpm: 1, erpm: 1};   // metrics where higher is better
function bestRec(w, hg, m) {
  const b = bench(w, hg); if (!b || !BEST_OK[m]) return null;
  const R = b.runs && b.runs[m];
  if (R && R.best) return R.best;
  const hi = !!HIGH[m];
  const L = (D.loomdays || []).filter((x) => String(x.width) === String(w) && x.hg === hg && x.eligible && ok(x[m]) && (m !== 'main_max' || x[m] > 0));
  if (!L.length) return null;
  return L.reduce((a, x) => (hi ? x[m] > a[m] : x[m] < a[m]) ? x : a);
}
const pkey = (b) => b && ok(b.main_max) ? 'main_max' : 'main';
const bestVal = (w, hg, m) => { const r = bestRec(w, hg, m); return r ? r[m] : null; };
// Round NR: the lowest CFM one loom of the quality ran at in one day, over the loom-days its benchmark counts (calc.js cqApply); the best CFM shown on the tabs is another figure (the lowest air per
// 1,000 picks, at the RPM of the day). A quality whose benchmark stayed As run has it from the loom-days on the page; a CFM of 0 is no reading
function cfmLow(w, hg) {
  const b = bench(w, hg); if (b && ok(b.best_cfm)) return b.best_cfm;
  const v = (D.loomdays || []).filter((x) => String(x.width) === String(w) && x.hg === hg && x.eligible && x.cfm > 0 && (!D.latest || x.date <= D.latest)).map((x) => x.cfm);
  return v.length ? Math.min(...v) : null;
}
// Loom-days at or better than the benchmark, best first.
function betterRecs(w, hg, m) {
  const b = bench(w, hg); const R = b && b.runs && b.runs[m]; if (!R) return {list: [], n: 0, full: true};
  if (R.top) return {list: R.top, n: R.n_better != null ? R.n_better : R.top.length, full: (R.n_better || R.top.length) <= R.top.length, local: !!R.local};
  const hi = !!HIGH[m];
  const L = (D.loomdays || []).filter((x) => String(x.width) === String(w) && x.hg === hg && x.eligible && ok(x[m]) && (m !== 'main_max' || x[m] > 0)
    && (hi ? x[m] >= R.value - 1e-9 : x[m] <= R.value + 1e-9)).sort((a, c) => hi ? c[m] - a[m] : a[m] - c[m]);
  return {list: L, n: L.length, full: false, local: true};
}
// ---- MB2 (Divyam, 25 Dec 2026): a loom whose reading is missing while the costing file gives it metres (calc.js plantFigs). Its picks, metres and realisation are in the totals, each marked
// "plant figure"; pfOn: those of some days on the width shown; pfNote: the words beside a total ('' with none); pfSay: one loom on one day.
const pfOn = (days, w = inW) => { const S = days instanceof Set ? days : new Set(days); return pfOf(D, (d) => S.has(d), w); };
const pfNote = (days, w) => { const F = pfOn(days, w); return F.length ? `incl. the plant figure for ${pfWords(F)}` : ''; };
const PF_TIP = 'Plant figure: this loom\'s reading is missing from the Toyota file, so the metres and picks are the costing file\'s own. Counted in totals only; never in efficiency, RPM, CFM, breaks, grades or benchmarks.';
const pfTag = (t) => el('span', {class: 'pill warn pftag', title: PF_TIP, text: t || 'plant figure'});
const pfLoom = (loom, d) => plantFigs(D).rows.filter((x) => +x.loom === +loom && x.date === d);
// Its metres are known and its picks are not (no picks per inch on the sheet for the name): in no total, and said
const pfNoPicks = (loom, d) => ((D && D.missed) || []).filter((m) => m.np && +m.loom === +loom && m.date === d);
function pfSay(loom, d) {
  const F = pfLoom(loom, d), N = pfNoPicks(loom, d);
  if (!F.length) return N.length ? `Its reading is missing; the costing file gives it ${f0(N.reduce((a, m) => a + m.plant, 0))} m and no picks per inch, so it is in no total. Next: ${isPlant() ? 'tell the owner' : 'ask the plant to fill PICK on the READING sheet'}.` : '';
  const sh = [...new Set(F.flatMap((x) => [...x.sh]))].sort(), q = [...new Set(F.map((x) => x.hg === 'Unassigned' ? `${x.name}, no head group yet` : x.hg))].join(' and ');
  return `${sh.length === 2 ? 'Its reading is missing in both shifts' : `Its shift ${sh[0]} reading is missing`}; the costing file gives it ${f0(F.reduce((a, x) => a + (x.metres || 0), 0))} m of ${q}, counted in the totals as a plant figure.`;
}
const latestRecs = (minRun = MIN_RUN(), keep = inW) => (D.loomdays || []).filter((x) => x.date === D.latest && x.run >= minRun && keep(x.width));   // keep: by loom width, the one picked unless a list is for every loom (MB8)
// MB5 (app audit change 34): the 7 plant days before a day (calc.js priorPlant): what every tile's arrow is set against; priorDates: those with loom data
// From the newest loom data, not the date chip's day: Costing has a Day list of its own, which can stand on a later day than the chip
const newestL = () => (typeof LATEST !== 'undefined' && LATEST) || D;
const plantBefore = (day) => priorPlant(newestL() ? newestL().complete_days : [], typeof COST !== 'undefined' && COST && typeof cDays === 'function' ? cDays() : [], day);
const plantDays = () => plantDaysOf(D ? D.complete_days : [], typeof COST !== 'undefined' && COST && typeof cDays === 'function' ? cDays() : []).filter((d) => d <= D.latest);
const priorDates = () => { const c = new Set(D.complete_days || []); return plantBefore(D.latest).filter((d) => c.has(d)); };

function card(title, note, ...body) {
  return el('div', {class: 'card'}, el('div', {class: 'cardhead'}, el('h3', {text: title}), note ? el('span', {class: 'note', text: note}) : null), ...body);
}
// ---- K chain R2 (K2 part 1, audit 4 Dec 2026): redraw only the card that changed. cardFn(build) makes a card with its build
// function and keeps the function on it; redrawCard(control, fall) rebuilds that one card in place (the card nearest the
// control that carries a build function), runs the per-redraw passes on it (row trend buttons, plurals, the Filter tables
// box, folds and "first 25" table cuts, the Working marks, gap filling, chart widths) and keeps the place (R1's anchor). No
// such card (a tab not converted yet, a panel, a page waiting to be swapped in): fall() (default render()). Only controls
// whose effect stays inside their own card use it; anything another card reads stays on render() (README, Round R2).
function cardFn(build) {
  const c = typeof npSay === 'function' ? npSay(build()) : build();   // MB9: on a new page, the places it names in that page's words (frame.js)
  if (c && c.nodeType === 1) { c.__build = build; c.dataset.cardfn = '1'; }
  return c;
}
function redrawCard(ctrl, fall) {
  const back = fall || render;
  // K chain R3: a box made by cardFn that is not a .card (Benchmarks' detail column) counts too
  let c = ctrl && ctrl.closest ? ctrl.closest('.card, [data-cardfn]') : null;
  while (c && !c.__build) c = c.parentElement ? c.parentElement.closest('.card, [data-cardfn]') : null;
  const main = $('#main');
  if (!c || !c.isConnected || !main || !main.contains(c) || c.closest('dialog') || c.closest('.pg-wait')) return back();
  const place = placeTake(), row = c.closest('.anb.own'), n = row && row.__wk ? wkGot(() => c.__build(), row.__wk) : c.__build();   // MB13B: on a new page its figures go to its row's Workings
  if (!n || n.nodeType !== 1) return back();
  if (typeof npSay === 'function') npSay(n);   // MB10: a card tapped on a new page keeps that page's words, as when it was first drawn (cardFn)
  if (typeof pmOn === 'function' && pmOn()) pmWords(n);   // MB12: on Money the card keeps the page's words
  n.__build = c.__build; n.dataset.cardfn = '1';
  if (c.id && !n.id) n.id = c.id;
  c.replaceWith(n);
  if (TRTABS[TAB]) addRowTrendButtons(n);
  fixPlurals(n);
  applyFilter(); collapseAll(); fillGaps(n.parentElement || main); fitCharts(n);
  placePut(place);
  return n;
}
// ---- K chain R2 (section 6.1, Divyam 4 Dec 2026): "Loom 8 (Rangila Twill 54)". The quality in brackets after a loom number,
// display only (loomQuals in calc.js picks the qualities): the head group name as the app shows it; two that day, both, the
// one with more run minutes first; a period, the qualities it ran, three or more as the first two "+n"; no run that day, its
// last quality in the 7 days before with the day; none, "quality not known" (WD1: no brackets before); Unassigned, "no head group". Every role (no money).
function loomQTxt(loom, from, to) {
  if (!D || loom == null || loom === '' || loom === '—') return '';
  const q = loomQStr(loomQuals(D.loomdays || [], loom, from || D.latest, to));   // K chain R3: the words from calc.js, as the brief's pack
  return q ? ` (${q})` : (D.machine || {})[loom] ? ' (quality not known)' : '';
}
const loomQ = (loom, from, to) => `Loom ${loom}${loomQTxt(loom, from, to)}`;
// A loom link, then its quality in brackets (small print beside the link, so the link and its label stay "Loom 8")
function loomLinkQ(loom, from, to, label, ctx) {
  return loomLink(loom, to || from || D.latest, label != null ? label : 'Loom ' + loom, ctx, {from: from || D.latest, to: to || from || D.latest});   // WD1: one drawer (app/panel.js)
}
// A tooltip or a line of text: the brackets after its first "Loom n" that has none and no " · quality" already beside it
function loomTipQ(text, loom, from, to) {
  if (text == null || loom == null) return text;
  const re = new RegExp(`\\b([Ll]oom ${+loom})\\b(?! \\(| ·|\\d)`);
  if (!re.test(String(text))) return text;
  const q = loomQTxt(loom, from, to);
  return q ? String(text).replace(re, `$1${q}`) : text;
}
// K chain R3 (7.1): a line of plain text: the brackets after every "Loom n" / "loom n" of a loom in the machine master, and after
// each number of a list ("looms 3, 5 and 7"), unless the quality already sits beside it (" (" or " ·" straight after the number).
// from / to as loomQTxt (a day, or a period). Text that is not a string comes back as it is.
function loomsQText(text, from, to) {
  if (typeof text !== 'string' || !D || !/[Ll]oom/.test(text)) return text;
  const M = D.machine || {};
  return text.replace(/\b([Ll]ooms?) (\d{1,2}(?:(?:, | and | or )\d{1,2})*)\b(?! \(| ·|\d|,\d|\.\d|–|-)/g, (m, w, list) =>
    `${w} ${list.split(/(, | and | or )/).map((p, i) => i % 2 || !M[p] ? p : p + loomQTxt(+p, from, to)).join('')}`);
}
function th(label, unit, num, sm) { return el('th', {class: num ? 'num' : null, scope: 'col', 'data-sm': sm || null}, label, unit ? el('span', {class: 'unit', text: unit}) : null); }
function table(headers, rows, numCols = []) {
  const t = el('table');
  t.append(el('thead', {}, el('tr', {}, headers.map((h, i) => Array.isArray(h) ? th(h[0], h[1], numCols.includes(i)) : th(h, null, numCols.includes(i))))));
  const tb = el('tbody');
  // a cell element carrying data-sort hands it to its td, so the table sorts on that figure (18 Nov 2026)
  for (const r of rows) tb.append(r.nodeType ? r : el('tr', {}, r.map((c, i) => el('td', {class: numCols.includes(i) ? 'num' : null, 'data-sort': c && c.dataset && c.dataset.sort != null ? c.dataset.sort : null}, c))));
  t.append(tb);
  return el('div', {class: 'tablebox'}, t);
}
function moreButton(id, total, shown) {
  if (total <= shown && !SHOWALL[id]) return null;
  return el('button', {class: 'link', type: 'button', text: SHOWALL[id] ? 'Show fewer' : `Show all ${total}`, onclick: () => { SHOWALL[id] = !SHOWALL[id]; render(); }});
}
// Every table longer than 8 rows shows its first 8, with "Show all N rows" under it ("Show fewer" once open). A closing
// Total row stays in view, and an open drill-down row goes with its row. Open tables stay open while the page is open
// (keyed by the card title and the column headings). While the Filter tables box (above the tables) filters a page, every matching row shows.
const TMAX = 8, TOPEN = new Set();
function tableKey(t) {
  const c = t.closest('.card,dialog'), h = c && c.querySelector('h3,h2');
  return nameBase((h ? h.textContent : '') + '|' + [...t.querySelectorAll(':scope>thead th')].map((x) => x.textContent).join('/')).replace(/\d+/g, '#');
}
// ---------------------------------------------------------------- sorting (Divyam, 12 Nov 2026)
// Every table with 3+ rows and every ranked bar chart gets a "Sorting basis" picker (searchable) and an Ascending /
// Descending switch. Tables are sorted in the page itself (sortTables, run with collapseTables on every redraw): the
// basis is any column heading, numbers by value, dates by date, words by name, gaps ("—", "not priced") always last, a
// closing Total row stays last and an open drill-down row stays under its row. "As shown" keeps the screen's own order.
// Bar charts take named bases (sortableChart). The choice is kept per table or chart against the email (the 'sort'
// preference) with a device copy.
function sortAll() {
  let p = null; try { p = typeof prefGet === 'function' ? prefGet('sort') : null; } catch (e) {}
  if (!p) { try { p = JSON.parse(localStorage.getItem('w2-sort') || 'null'); } catch (e) {} }
  return p && typeof p === 'object' ? p : {};
}
const sortGet = (k) => brSortOver(k) || sortAll()[k] || null;
// Round D1: a link from the Daily Brief sorts its card's tables for the visit only (VISIT.sort: a column heading), never saved
function brSortOver(k) {
  if (typeof VISIT === 'undefined' || !VISIT || !VISIT.sort || !k.startsWith('t:')) return null;
  if (VISIT.picks && VISIT.picks[k]) return VISIT.picks[k];   // TH: sorted by hand during the visit: kept for the visit, not saved
  const [card, hs] = k.slice(2).split('|'), nm = (t) => nameBase(t || '').trim().toLowerCase();
  if (!VISIT.cards.some((n) => nm(card).startsWith(nm(n).replace(/\d+/g, '#')))) return null;
  const i = (hs || '').split('/').findIndex((h) => nm(h).startsWith(nm(VISIT.sort.basis).replace(/\d+/g, '#')));
  return i < 0 ? null : {b: String(i), d: VISIT.sort.d};
}
function sortPut(k, v) {
  const all = {...sortAll()}; if (v && v.b) all[k] = v; else delete all[k];   // {b: 'none'} = "As shown" picked over a default
  const keys = Object.keys(all); if (keys.length > 120) delete all[keys[0]];
  try { localStorage.setItem('w2-sort', JSON.stringify(all)); } catch (e) {}
  if (typeof prefSet === 'function') try { prefSet('sort', all); } catch (e) {}
}
// A searchable drop-down: items [{v, label, sub}], value, onPick(v). Typing filters; arrows and Enter pick.
function pickSelect(o) {
  const cur = o.items.find((i) => i.v === o.value) || o.items[0] || {label: ''};
  const inp = el('input', {type: 'search', class: 'trq', value: cur.label, placeholder: o.placeholder || 'Search', autocomplete: 'off', spellcheck: 'false', 'aria-label': o.aria || o.label, role: 'combobox', 'aria-autocomplete': 'list'});
  const list = el('div', {class: 'trsugg', role: 'listbox', hidden: true});
  let items = [], idx = -1;
  const draw = () => {
    list.replaceChildren(...(items.length ? items.slice(0, 80).map((it, i) => el('button', {type: 'button', role: 'option', class: i === idx ? 'on' : null, 'aria-selected': it.v === o.value ? 'true' : 'false',
      onmousedown: (e) => e.preventDefault(), onclick: () => go(i)}, el('span', {text: it.label}), it.sub ? el('span', {class: 's', text: it.sub}) : null))
      : [el('div', {class: 'none', text: 'Nothing matches.'})]));
    list.hidden = false;
  };
  const go = (i) => { const it = items[i]; if (!it) return; list.hidden = true; inp.value = it.label; inp.blur(); o.onPick(it.v); };
  const update = () => { const q = inp.value === cur.label ? '' : inp.value.trim().toLowerCase(); items = q ? o.items.filter((it) => (it.label + ' ' + (it.sub || '')).toLowerCase().includes(q)) : o.items.slice(); idx = items.length ? Math.max(0, items.findIndex((it) => it.v === o.value)) : -1; draw(); };
  inp.addEventListener('focus', () => { inp.select(); update(); });
  inp.addEventListener('input', update);
  inp.addEventListener('blur', () => setTimeout(() => { list.hidden = true; inp.value = cur.label; }, 150));
  inp.addEventListener('keydown', (e) => {
    const n = Math.min(items.length, 80);
    if (e.key === 'ArrowDown' && n) { e.preventDefault(); idx = (idx + 1) % n; draw(); }
    else if (e.key === 'ArrowUp' && n) { e.preventDefault(); idx = (idx - 1 + n) % n; draw(); }
    else if (e.key === 'Enter') { e.preventDefault(); go(idx < 0 ? 0 : idx); }
    else if (e.key === 'Escape') { inp.value = cur.label; list.hidden = true; inp.blur(); }
    e.stopPropagation();
  });
  return el('div', {class: 'trsearch pick', title: o.label}, o.label ? el('span', {class: 'pl', text: o.label}) : null, inp, list);
}
// ---- Round L1 push 2 (design section 4): the head group filter. One filter per tab (Call 4), picked in any loom-wise
// card's toolbar and followed by every loom-wise card on the tab; kept for this visit only (Call 5): never saved, cleared on
// leaving the tab (setTab), on reload, or with ✕. HGF = {tab, hg, w}; hgf() = the filter on the tab shown, else null.
let HGF = null;
const hgf = () => HGF && HGF.tab === TAB ? HGF : null;
const hgfSet = (hg, w) => { HGF = hg ? {tab: TAB, hg, w: String(w)} : null; render(); };
// rows kept by the filter (a day card's rows; get(row) = its loom-day record, {hg, width})
const hgfKeep = (rows, get = (r) => r) => { const f = hgf(); return f ? rows.filter((r) => hgfIn(get(r), f)) : rows; };
// a filtered table's Total row label (rule 2): the shown rows' own
const hgfTot = (t = 'Total') => { const f = hgf(); return f ? `Total, ${hgfName(f)} only` : t; };
// a filtered card with no loom left (rule 3): what is empty and the next step
// lead(name) = the card's own words for what is missing (default "No loom ran <name> on <day>"); o.period: the card has its
// own period. The next step names the control the tab has: the date chip; on Costing the Day list; on Data health none (a
// fixed window); the loom-width row only where it shows (not on Pressure, Costing or Data health).
function hgfEmpty(lead, o = {}) {
  const f = hgf(), wn = f && !inW(f.w) && !['pressure', 'costing', 'data'].includes(TAB) ? `, switch the width to ${f.w} cm` : '';
  const alt = TAB === 'data' ? '' : o.period ? ' or pick another period' : TAB === 'costing' ? ' or pick another day in the list labelled Day at the top of the Costing tab' : ' or pick another day with the date chip';
  return el('div', {class: 'empty hgfnone', text: `${lead ? lead(hgfName(f)) : `No loom ran ${hgfName(f)} on ${dfmt(D.latest)}`}. Next: clear the filter (✕)${wn}${alt}.`});
}
// The card's control: Head group ▾ (searchable; All head groups, then the head groups in this card's rows) and, while a
// filter is on, the chip "Only <name> · <width> ✕". o.hgView: the card shows Head-group-wise (rule 8; a string names the
// view, e.g. 'Quality-wise'): the picker is greyed and says why; the chip stays. o.noAll: no All item (Warp's Loom-wise card: o.value is its quality). o.items: the card's own
// items first (Costing's Loom-wise B grade: a head group on both widths), each {v, label, pick()}, picked without a filter.
function hgfBar(recs, o = {}) {
  const f = hgf(), opts = hgfOpts(recs);
  if (f && !opts.some((x) => x.hg === f.hg && x.w === f.w)) opts.unshift({hg: f.hg, w: f.w});
  const own = o.items || [];
  const items = [...(o.noAll ? [] : [{v: '', label: o.all || 'All head groups'}]), ...own, ...opts.map((x) => ({v: key(x.w, x.hg), label: hgfName(x)}))];
  const val = f ? key(f.w, f.hg) : o.value || '';
  const p = pickSelect({label: 'Head group', aria: 'Head group filter', placeholder: 'Search a head group', value: val, items,
    onPick: (v) => { const it = own.find((x) => x.v === v); if (it) { it.pick(); hgfSet(null); return; }
      if (!v) { hgfSet(null); return; } const i = v.indexOf('|'); if (o.onPick) o.onPick(v); hgfSet(v.slice(i + 1), v.slice(0, i)); }});
  const vw = `${typeof o.hgView === 'string' ? o.hgView : 'Head-group-wise'} shows every head group`;
  if (o.hgView) { const i = p.querySelector('input'); if (i) { i.disabled = true; i.title = vw; } }
  const chip = f ? el('button', {type: 'button', class: 'hgfchip', 'aria-label': `Clear the head group filter, ${hgfName(f)}: show every head group`, title: 'Clear the filter on every card of this tab', onclick: () => hgfSet(null)},
    el('span', {class: 'offph', text: `Only ${hgfName(f)}`}), el('span', {class: 'onph', text: `Only ${hgfShort(f)}`}), el('span', {'aria-hidden': 'true', text: ' ✕'})) : null;
  // Round V1: Group by quality, beside the head group box; not shown in a Head-group-wise view
  const gq = o.hgView || o.noGbq ? null :   // Round V2: o.noGbq, a card of one loom at a time (By loom over time) or of beams, each beside its own quality (Beam history, Beams in a row that break)
    el('div', {class: 'seg gbqsw', role: 'group', 'aria-label': 'Group by quality'}, el('button', {type: 'button', 'aria-pressed': gbq() ? 'true' : 'false', text: 'Group by quality',
    title: 'Put the looms under a header row for each quality; the Sorting basis then orders the looms inside each quality and the qualities by their own figure', onclick: () => { GBQ[TAB] = !GBQ[TAB]; render(); }}));
  return el('div', {class: 'hgf' + (o.hgView ? ' off' : ''), 'data-on': f ? '1' : null}, p, chip, gq, o.hgView ? el('span', {class: 'note', text: vw}) : null);
}
// The sort bar: basis picker + Ascending / Descending. st: {b, d: 'a' | 'd'}; bases [{v, label}] with '' = as shown.
// st.b 'none' (or '') = as shown. A picked basis starts on its own natural order (o.d of the basis, else Descending).
function sortBar(bases, st, set) {
  const b = st && st.b && st.b !== 'none' ? st.b : '', d = st && st.d === 'a' ? 'a' : 'd';
  const dir = (v, t) => el('button', {type: 'button', 'aria-pressed': d === v && b ? 'true' : 'false', disabled: b ? null : true, text: t, onclick: () => set({b, d: v})});
  return el('div', {class: 'toolbar sortbar', 'data-nofold': '1'},
    pickSelect({label: 'Sorting basis', aria: 'Sorting basis', placeholder: 'Search a column', value: b, items: [{v: '', label: 'As shown'}, ...bases.map(({v, label, sub}) => ({v, label, sub}))],
      onPick: (v) => { const B = bases.find((x) => x.v === v); set({b: v || 'none', d: v === b ? d : (B && B.d) || 'd'}); }}),
    el('div', {class: 'seg', role: 'group', 'aria-label': 'Sort order'}, dir('a', '↑ Ascending'), dir('d', '↓ Descending')));
}
const MON = {jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12};
// A cell's sort value: {n} for a number or date, {t} for words, null for a gap.
// The text a cell sorts on: its data-sort (on the td, or on its one element child), else its own text without the small
// print under it (.note, .hint), so "₹130" over "0.006 paise/pick" sorts as 130, not 1300.006 (18 Nov 2026).
function sortText(n) {
  let t = '';
  for (const c of n.childNodes) t += c.nodeType === 3 ? c.textContent + ' ' : c.nodeType === 1 && !(c.classList.contains('note') || c.classList.contains('hint')) ? sortText(c) + ' ' : ' ';
  return t;
}
function sortAs(c, v) { const n = c && c.nodeType ? c : el('span', {text: c == null ? '' : String(c)}); n.dataset.sort = v == null || (typeof v === 'number' && !isFinite(v)) ? '' : String(v); return n; }
// A day as sortVal gives it, year month day hour minute (202611100000): larger than any figure of the app (MB5)
const sortDay = (v) => !!v && v.n >= 2e11 && v.n < 3e11;
function sortVal(td) {
  if (!td) return null;
  const kid = td.dataset && td.dataset.sort == null && td.childElementCount === 1 && td.firstElementChild.dataset.sort != null ? td.firstElementChild.dataset.sort : null;
  const own = td.dataset && td.dataset.sort != null ? td.dataset.sort : kid != null ? kid : td.childNodes ? sortText(td) : td.textContent;
  const t = (own.trim() || td.dataset && td.dataset.sort != null || kid != null ? own : td.textContent).replace(/\s+/g, ' ').trim();   // a cell that is all small print sorts on it
  if (!t || /^(—|–|-|not priced|n\/a|no reference|no figure)$/i.test(t)) return null;
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);   // 2026-11-10, 2026-11-18 13:07 (18 Nov 2026)
  if (iso) return {n: (+iso[1] * 10000 + +iso[2] * 100 + +iso[3]) * 10000 + (iso[4] ? +iso[4] * 100 + +iso[5] : 0)};
  const dm = t.match(/^(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\b(?: (\d{4}))?(?:,? (\d{1,2}):(\d{2})\s*(am|pm)?)?/i);
  if (dm) { const hh = dm[4] ? (+dm[4] % 12) + (/pm/i.test(dm[6] || '') ? 12 : 0) : 0;
    return {n: ((+(dm[3] || 2026)) * 10000 + MON[dm[2].toLowerCase()] * 100 + +dm[1]) * 10000 + (dm[4] ? (dm[6] ? hh : +dm[4]) * 100 + +dm[5] : 0)}; }
  const nm = t.match(/^[+]?(?:₹\s?)?([−-])?\s?(?:₹\s?)?(\d[\d,]*(?:\.\d+)?)/);
  if (nm) return {n: (nm[1] ? -1 : 1) * parseFloat(nm[2].replace(/,/g, ''))};
  return {t: t.toLowerCase()};
}
// Gaps last; in a column of figures, a worded cell ("no rate in force", "pick or reed space") goes after the figures in
// both directions, like a gap (18 Nov 2026: it used to jump to the top on Descending).
function sortCmp(a, b, desc) {
  if (!a && !b) return 0; if (!a) return 1; if (!b) return -1;
  if ((a.n != null) !== (b.n != null)) return a.n != null ? -1 : 1;
  const c = a.n != null ? a.n - b.n : a.t.localeCompare(b.t, undefined, {numeric: true});
  return desc ? -c : c;
}
// A table's default sort (18 Nov 2026, Divyam: worst first): sortDefault(tablebox, 'Heading:d', 'Other heading:a', ...),
// the first heading present wins (owner-only columns). Used until the person picks a basis (or "As shown").
function sortDefault(box, ...specs) { const t = box && (box.tagName === 'TABLE' ? box : box.querySelector('table')); if (t) t.dataset.sortdef = specs.join('|'); return box; }
// 'Label:d' or 'Label#unit:a' (unit for headings that repeat, e.g. Realisation ₹ and Realisation paise/pick). A heading
// whose rows are all gaps is passed over for the next one.
function sortDefCol(t, heads, rows) {
  for (const sp of sortSpecs(t)) {
    const m = sp.match(/^(.*?)(?:#(.*))?:([ad])$/); if (!m) continue;
    const i = heads.findIndex((h) => headLabel(h).toLowerCase() === m[1].toLowerCase() && (!m[2] || ((h.querySelector('.unit') || {}).textContent || '').toLowerCase() === m[2].toLowerCase()));
    if (i < 0 || (rows && !rows.some((r) => sortVal(r.children[i])))) continue;
    return {b: String(i), d: m[3]};
  }
  return null;
}
function sortSpecs(t) {
  if (t.dataset.sortdef) return t.dataset.sortdef.split('|');
  const c = t.closest('.card,details'), h = c && c.querySelector('h3,h2'), title = h ? h.textContent.trim() : '';
  const hit = SORT_DEFS.find(([re]) => re.test(title));
  return hit ? hit.slice(1) : [];
}
// Default sorting basis per table, by card title (18 Nov 2026, Divyam: worst first; dates newest first). The first
// heading present (and not all gaps) wins, so owner-only columns fall back for other roles. Not listed = as shown.
const SORT_DEFS = [
  [/^RPM · /, 'Lost:d'], [/^Efficiency · /, 'Picks short:d'], [/^CFM · /, 'Excess:d'], [/^Pressure · /, 'Excess:d'],
  [/^Gap to the reference, by head group/, 'Loom realisation gap#₹ total in the day:a', 'Eff. RPM:a'],
  [/^Current vs reference$/, 'Profit (loom cost):a', 'Looms:d', 'Realisation:a', 'Loom:a'],
  [/^Reference vs running CFM/, 'Worth:d', 'Excess:d', 'Excess air:d'],
  [/^Reference vs running effective RPM/, 'Lost realisation:d', 'Shortfall:d', 'Gained if fixed:d'],
  [/^Reference vs running pressure/, 'Excess:d', 'Energy saved:d'],
  [/^(Excess CFM by day|Picks by day|Floor by day|Days|File health|Corrections)$/, 'Date:d', 'Day:d'],
  [/^Head groups holding the floor up/, 'Days at top:d'],
  [/^Powered down on /, 'Powered down:d'], [/^Consistently low efficiency/, 'Below line:d'],
  [/^By quality$/, 'Picks lost:d', 'Rate:d'], [/^Loom-wise: /, 'Picks lost:d', 'Rate:d'],   // MB5 (app audit change 29)
  [/^Flagged looms/, 'Rate:d'], [/^Qualities breaking/, 'Median rate:d'],
  [/^Breaks by beam|^Realisation lost on each beam/, 'Realisation lost:d', 'Warp stops:d'],
  [/^Why cost per pick made moved/, 'Effect:d'], [/^Fixed against variable cost/, 'Amount:d'],
  [/^Production by quality head group/, 'Total:d'], [/^B grade by head group$/, 'B grade:d'], [/^B grade share by head group/, 'Period:d'],
  [/^Loom-wise B grade/, 'B-grade metres produced:d'], [/^B-grade reasons/, 'B grade where named:d', 'B grade:d'],
  [/^Month to date$/, 'Month total:d'], [/^By loom$|^By head group$/, 'Profit (loom cost)#₹/loom/day:a', 'Realisation#paise/pick:a'],   // Round Y: the loom cost basis first; Round A3: the only profit
  [/^Realisation targets/, 'Now vs target:a'], [/^Coverage$/, 'Picks:d'], [/^Files$/, 'Checked:d'],
  [/^What each (quality|loom) earns/, 'Earns:a'],   // MB4
  [/^Did the fix work\?$/, 'Ticked on:d'],   // MB5 (app audit change 33): the newest tick first
  [/^Where the saving is$/, 'Effect on cost per pick made:a'],   // Round F: the biggest saving (most negative effect) first
];
const headLabel = (h) => (h.firstChild && (h.firstChild.nodeType === 3 || h.firstChild.className === 'thsort') ? h.firstChild.textContent : h.textContent).trim();
// Round TH (Divyam, 30 Dec 2026): a table is sorted by a tap on a column's heading too, beside its Sorting basis: the same
// choice, kept the same way. A tap on the column it is sorted by turns the order round; another column starts on its default
// order, else words A to Z and figures largest first. The heading's words become a button (its unit stays outside), the whole
// heading takes the tap, and an arrow (style.css, from aria-sort) says the order, so no heading's text changes.
const sortWords = (rows, i) => { const V = rows.map((r) => sortVal(r.children[i])).filter(Boolean); return V.filter((v) => v.t != null).length * 2 > V.length; };
function sortHeads(heads, rows, st, def, set) {
  heads.forEach((h, i) => {
    const on = !!st && st.b === String(i), lab = headLabel(h);
    if (on) h.setAttribute('aria-sort', st.d === 'a' ? 'ascending' : 'descending'); else h.removeAttribute('aria-sort');
    if (!lab) return;
    h._sort = () => set({b: String(i), d: on ? (st.d === 'a' ? 'd' : 'a') : def && def.b === String(i) ? def.d : sortWords(rows, i) ? 'a' : 'd'});
    if (h.classList.contains('thtap') || h.querySelector('button,a,input,select')) return;
    const b = el('button', {type: 'button', class: 'thsort', title: `Sort by ${lab}`}), f = h.firstChild;
    f.before(b); if (f.nodeType === 3) b.append(f); else b.append(...[...h.childNodes].filter((x) => x !== b && !(x.classList && x.classList.contains('unit'))));
    h.classList.add('thtap'); h.addEventListener('click', () => h._sort());
  });
}
function sortTables(root) {
  if (!root) return;
  for (const t of root.querySelectorAll('.tablebox>table,.heatbox>table')) {
    const box = t.parentElement;
    if (t.classList.contains('nosort') || box.closest('.nosort,.guide')) continue;
    const tb = t.querySelector(':scope>tbody'); if (!tb) continue;
    for (const g of tb.querySelectorAll(':scope>tr.gbqhead')) g.remove();   // Round V1: a earlier grouping's header rows
    const all = [...tb.children];
    let main = all.filter((r) => !r.classList.contains('drillrow'));
    const last = main[main.length - 1], lead = last ? [...last.children].slice(0, 2).map((c) => c.textContent.trim()).join(' ') : '';
    const total = last && /^(#?\s*)?(total|together|plant|all)\b/i.test(lead) ? last : null;
    if (total) main = main.slice(0, -1);
    const heads = [...t.querySelectorAll(':scope>thead>tr:last-child>th')];
    if (main.length < 3 || heads.length < 2 || !heads[0].textContent.trim() && !t.classList.contains('sortrows')) continue;   // a blank first heading = rows of figures, not records (sortrows: a list with a tick box first)
    // Round U-V: a table with a fixed order (the Utilisation calendar: most hours first) has no sort bar; Group by quality
    // orders its qualities by each row's data-fv summed (its data-fcap names it), most first
    if (t.classList.contains('fixsort')) {
      main.forEach((r, i) => { if (r.dataset.o == null) r.dataset.o = i; });
      const order = main.slice().sort((a, b) => a.dataset.o - b.dataset.o);
      if (!order.every((r, i) => r === main[i])) { const frag = document.createDocumentFragment(); for (const r of order) frag.append(r); if (total) frag.append(total); tb.prepend(frag); }
      gbqTable(t, tb, order, total, heads, -1, null, {val: (r) => r.dataset.fv === '' || r.dataset.fv == null ? null : +r.dataset.fv, cap: t.dataset.fcap || ''});
      continue;
    }
    const k = 't:' + tableKey(t);
    main.forEach((r, i) => { if (r.dataset.o == null) r.dataset.o = i; });
    let bar = box.previousElementSibling && box.previousElementSibling.classList.contains('sortbar') ? box.previousElementSibling : null;
    const def = sortDefCol(t, heads, main);
    const set = (v) => {
      if (brSortOver(k)) VISIT.picks = {...VISIT.picks, [k]: v}; else sortPut(k, v.b ? v : null);
      if (bar) { bar.remove(); bar = null; } sortTables(box.parentElement); collapseTables(box.parentElement, false);
    };
    if (!bar) {
      const bases = heads.map((h, i) => ({v: String(i), label: headLabel(h), sub: (h.querySelector('.unit') || {}).textContent || '', d: def && def.b === String(i) ? def.d : 'd'})).filter((x) => x.label);
      bar = sortBar(bases, sortGet(k) || def, set);
      box.before(bar);
    }
    const st = sortGet(k) || def, col = st && st.b && st.b !== 'none' ? +st.b : -1;
    sortHeads(heads, main, col < 0 ? null : st, def, set);
    const order = main.slice().sort(col < 0 || col >= heads.length ? (a, b) => a.dataset.o - b.dataset.o
      : (a, b) => sortCmp(sortVal(a.children[col]), sortVal(b.children[col]), st.d !== 'a') || a.dataset.o - b.dataset.o);
    if (!order.every((r, i) => r === main[i])) {
      const frag = document.createDocumentFragment();
      for (const r of order) { frag.append(r); const nx = all[all.indexOf(r) + 1]; if (nx && nx.classList.contains('drillrow')) frag.append(nx); }
      if (total) frag.append(total);
      for (const r of all) if (r.parentElement === tb && !order.includes(r) && r !== total && !r.classList.contains('drillrow')) frag.append(r);
      tb.prepend(frag);
    }
    gbqTable(t, tb, order, total, heads, col, st);
  }
}
// Round V1 (Divyam, 30 Nov 2026): Group by quality on a loom table of the tab shown (rows with a loom link, in a card that has
// the switch): a header row per quality (name · width, its loom count, its figure on the sorting column's own rule: the
// total where the column's Total row is the sum of its rows, else the average), the looms in the table's own order inside
// each group, the groups ordered by their figure in the same direction. A loom is under the quality of its main record on the
// day shown. Rows with no loom link and the Total row stay where they are.
function gbqTable(t, tb, order, total, heads, col, st, fix) {
  if (!gbq() || !t.closest('#main') || !t.closest('.card,section') || !t.closest('.card,section').querySelector('.gbqsw')) return;
  const loomOf = (r) => { const a = r.querySelector(':scope > td button.lk[data-loom]'); return a ? a.dataset.loom : null; };
  const rows = order.filter((r) => loomOf(r) != null);
  if (rows.length < 2 || rows.length < order.length * 0.6) return;
  const cell = fix ? fix.val : (r) => { const v = col >= 0 && r.children[col] ? sortVal(r.children[col]) : null; return v && typeof v.n === 'number' ? v.n : null; };
  const tot = total && col >= 0 && total.children[col] ? sortVal(total.children[col]) : null;
  const rule = fix ? 'sum' : col >= 0 ? gbqRule(rows.map(cell), tot && typeof tot.n === 'number' ? tot.n : null) : 'avg';
  const dir = fix ? 'd' : col >= 0 && st && st.b && st.b !== 'none' ? (st.d === 'a' ? 'a' : 'd') : null;
  // BM2: a period card's row (a loom × quality) names its own quality (data-gq)
  const G = gbqGroups(rows, (r) => { const q = r.querySelector(':scope > td [data-gq]'); return q ? q.dataset.gq : gbqQualOf(D.loomdays, loomOf(r), D.latest); }, cell, rule, dir);
  const cap = fix ? fix.cap : col >= 0 && !rows.some((r) => sortDay(sortVal(r.children[col]))) ? headLabel(heads[col]) : '';   // MB5: a column of days orders the qualities and has no average to show
  const frag = document.createDocumentFragment();
  for (const g of G) {
    frag.append(el('tr', {class: 'gbqhead'}, el('td', {colspan: heads.length, text: `${g.name} · ${g.n} ${t.dataset.gbof || 'loom'}${g.n === 1 ? '' : 's'}${g.fig == null || !cap ? '' : ` · ${cap}, ${rule === 'sum' ? 'total' : 'average'} ${gbqFig(g.fig, fix ? [] : g.rows.map((r) => r.children[col] ? r.children[col].textContent : ''))}`}`})));
    for (const r of g.rows) { frag.append(r); const nx = r.nextElementSibling; if (nx && nx.classList.contains('drillrow')) frag.append(nx); }
  }
  for (const r of order) if (!rows.includes(r)) frag.append(r);   // rows with no loom of their own
  if (total) frag.append(total);
  tb.prepend(frag);
}
// A ranked bar chart with its own sort bar. id: kept per chart; rows: the chart's rows; bases: [{v, label, get(row)}]
// (numbers; null = gap, always last; a 'name' base may return a string); draw(rows) → the chart.
// def {b, d}: the chart's default basis (18 Nov 2026, worst first), used until the person picks one or "As shown".
function sortableChart(id, rows, bases, draw, def) {
  const k = 'c:' + id, box = el('div', {class: 'sortchart'});
  const cur = () => sortGet(k) || (def && bases.some((b) => b.v === def.b) ? def : null);
  const sorted = () => {
    const st = cur(), B = st && bases.find((b) => b.v === st.b);
    if (!B) return rows;
    const val = (r) => { const v = B.get(r); return v == null || (typeof v === 'number' && !isFinite(v)) ? null : typeof v === 'number' ? {n: v} : {t: String(v).toLowerCase()}; };
    return rows.map((r, i) => [r, i, val(r)]).sort((a, b) => sortCmp(a[2], b[2], st.d !== 'a') || a[1] - b[1]).map((x) => x[0]);
  };
  const paint = () => {
    const bar = sortBar(bases.map((b) => ({v: b.v, label: b.label, sub: b.sub, d: b.d || (def && def.b === b.v ? def.d : 'd')})), cur(), (v) => { sortPut(k, v.b ? v : null); paint(); });
    box.replaceChildren(bar, draw(sorted()));
  };
  paint();
  return box;
}
// The row a link of the brief marks (.brhl) is never folded away
function collapseTables(root, off) {
  if (!root) return;
  sortTables(root);
  for (const t of root.querySelectorAll('.tablebox>table')) {
    const box = t.parentElement, main = [...t.querySelectorAll(':scope>tbody>tr')].filter((r) => !r.classList.contains('drillrow'));
    const last = main[main.length - 1], lead = last ? [...last.children].slice(0, 2).map((c) => c.textContent.trim()).join(' ') : '';
    const body = last && /^(#?\s*)?(total|together)\b/i.test(lead.replace(/^\s+/, '')) ? main.slice(0, -1) : main;
    let btn = box.nextElementSibling && box.nextElementSibling.classList.contains('tmore') ? box.nextElementSibling : null;
    const k = tableKey(t), long = body.length > TMAX, open = off || !long || TOPEN.has(k);
    body.forEach((r, i) => {
      const cut = !open && i >= TMAX && !r.classList.contains('brhl'); r.classList.toggle('cut', cut);
      const nx = r.nextElementSibling; if (nx && nx.classList.contains('drillrow')) nx.classList.toggle('cut', cut);
    });
    if (off || !long) { if (btn) btn.remove(); continue; }
    if (!btn) {
      btn = el('button', {class: 'link tmore', type: 'button'});
      btn.addEventListener('click', () => {
        const y0 = btn.getBoundingClientRect().top;
        if (TOPEN.has(k)) TOPEN.delete(k); else TOPEN.add(k);
        collapseTables(box.parentElement, false);
        const d = btn.getBoundingClientRect().top - y0, sc = btn.closest('dialog');
        if (d < 0) { if (sc) sc.scrollTop += d; else window.scrollBy(0, d); }  // closing: keep the button where it was on screen
      });
      box.after(btn);
    }
    const txt = open ? 'Show fewer' : `Show all ${body.length} rows`;
    if (btn.textContent !== txt) btn.textContent = txt;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  npPhRows(root);   // MB14: a phone's two-line rows
}
// Collapsible sections (Divyam, 12 Nov 2026): every card with a heading folds and unfolds when its heading row is tapped
// (buttons and links in that row keep their own job). What is folded is kept against the signed-in email (the 'fold'
// preference, prefGet / prefSet in db.js), keyed by tab (or the panel) and heading, counts ignored, so it follows the person
// to any device; in passcode mode it stays on the device. A device's older w2-fold copy seeds the first save. Coverage
// starts folded; every other card starts open. While the Filter tables box filters a page, every card shows. Wired on each redraw
// by the same observer as collapseTables (gapSoon in nav.js).
const FOLD_DEF = {'Coverage': true, 'Also noted': true, 'Not covered in this brief': true,   // Round D1: the brief's two lists start folded
  // Round D3 push 2: the Data issues view's sections V3–V8 start folded; MB1 (app audit change 23): and V2, so only the new ones stand open
  'Standing, and it affects this day': true, 'Standing, elsewhere': true, 'Solution given, waiting for the fix': true, 'Already corrected by the app': true, 'Known': true, 'Resolved': true, 'Could not check': true};
function foldMap() {
  const v = typeof prefGet === 'function' ? prefGet('fold') : null;
  if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  try { const o = JSON.parse(localStorage.getItem('w2-fold') || '{}'); if (o && typeof o === 'object' && !Array.isArray(o)) return o; } catch (e) {}
  return {};
}
const foldName = (h) => h.textContent.trim();
// K3 (K chain R1, audit F2): the key also drops month names and a ", by loom" / ", by head group" ending, so a fold survives
// the month and the by loom / by head group switch ("Powered down on 3 Dec" and "… on 2 Jan" are one card)
const FOLD_MON = /\b(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec)\b/g;
// MB1 (Divyam, 25 Dec 2026; app audit change 35): "made" or "folded" now follows every "cost per pick" and the loom's own count is "machine picks". A place, a fold or a sort kept under the name without the
// word stays the same place: every saved key is made from the name with these words left out
const nameBase = (t) => String(t).replace(/(\bper pick) (?:made|folded)\b/gi, '$1').replace(/\b([Mm])achine picks\b/g, (m, c) => c === 'M' ? 'Picks' : 'picks');
const foldStem = (t) => nameBase(t).replace(/,\s*by (?:loom|head group)$/, '').replace(/\d[\d,.]*/g, '#').replace(FOLD_MON, '').replace(/\s+/g, ' ').trim();
const foldKey = (c, h) => (c.closest('dialog') ? 'panel' : TAB) + '|' + foldStem(foldName(h));
const foldShut = (c, h) => { if (typeof VISIT !== 'undefined' && VISIT && TAB === VISIT.tab && brIsVisited(h)) return false;   // Round D1: the visited card opens, never saved
  const k = foldKey(c, h), F = foldMap(); return k in F ? !!F[k] : !!FOLD_DEF[foldName(h)]; };
function foldSet(c, shut) {
  const h = c.querySelector(':scope>.cardhead>h3'); if (!h) return;
  const k = foldKey(c, h), F = Object.assign({}, foldMap());
  if (shut === !!FOLD_DEF[foldName(h)]) delete F[k]; else F[k] = shut;   // only what differs from the default is kept
  if (typeof prefSet === 'function') prefSet('fold', F);
  c.classList.toggle('shut', shut); h.setAttribute('aria-expanded', shut ? 'false' : 'true');
  if (!shut && typeof gapSoon === 'function') gapSoon();   // charts drawn while folded get their width now
}
function foldCards(root, off) {
  if (!root) return;
  for (const hd of root.querySelectorAll('.card>.cardhead')) {
    const c = hd.parentElement, h = hd.querySelector(':scope>h3');
    if (!h || !foldName(h) || c.closest('tr.drillrow') || c.closest('.anb')) continue;   // MB8: a card under All analysis folds with its row
    if (!hd.dataset.fold) {
      hd.dataset.fold = '1'; hd.classList.add('fold'); h.setAttribute('role', 'button'); h.tabIndex = 0;
      hd.addEventListener('click', (e) => { if (e.target.closest('a,button,input,select,textarea,label,[role="link"]') && !e.target.closest('h3')) return; foldSet(c, !c.classList.contains('shut')); });
      h.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); foldSet(c, !c.classList.contains('shut')); } });
    }
    const shut = !off && foldShut(c, h);
    if (c.classList.contains('shut') !== shut) c.classList.toggle('shut', shut);
    if (h.getAttribute('aria-expanded') !== String(!shut)) h.setAttribute('aria-expanded', shut ? 'false' : 'true');
  }
}
const collapseAll = () => { const q = !!(typeof QF === 'string' && QF.trim()); collapseTables($('#main'), q); foldCards($('#main'), q); if (dlg && dlg.open) { collapseTables(dlg, false); foldCards(dlg, false); } if (typeof wkDecorate === 'function') wkDecorate(); };
// MB1 (Divyam, 25 Dec 2026; app audit change 9): a change that rounds to zero at the decimals shown is no change: grey, no arrow and no sign, on every tile. shown = the change as it would be written
const chgNone = (shown) => !/[1-9]/.test(String(shown)), noChg = (vs) => el('span', {class: 'delta flat', text: 'no change' + (vs ? ' ' + vs : '')});
// n (MB5): how many of the 7 plant days before are in prev; half: prev is half their average (calc.js priorVs)
function delta(cur, prev, goodUp, fmt = (x) => x.toFixed(1), unit = '', n = PRIOR_N, half = false) {
  if (!ok(cur) || !ok(prev)) return el('span', {class: 'delta flat', text: 'no prior days'});
  const d = cur - prev;
  const good = goodUp ? d > 0 : d < 0;
  if (chgNone(fmt(Math.abs(d)))) return noChg(priorVs(n, half));
  return el('span', {class: 'delta ' + (good ? 'up-good' : 'up-bad'), text: (d > 0 ? '▲ +' : '▼ −') + fmt(Math.abs(d)) + unit + ' ' + priorVs(n, half)});
}
function benchTag(b) {
  if (!b) return el('span', {class: 'pill muted', text: 'no benchmark'});
  const m = {published: ['good', 'benchmark'], 'single-loom': ['info', 'single loom'], provisional: ['warn', 'provisional']};
  const [c, t] = m[b.status] || ['muted', b.status || 'none'];
  return el('span', {}, el('span', {class: 'pill ' + c, text: t}), el('div', {class: 'note', text: `${b.n} loom-days · ${b.dates} dates · ${b.looms} looms`}));
}
// A metric cell: current value, then "bm x · tgt y". Missed references are underlined in red and the value gets ▼/▲.
// 12 Nov 2026 (Divyam): "Current vs reference". While MREF is set ('bm' | 'best' | 'tgt'), mcell shows only that reference,
// with the gap to it, and judges the cell against it alone.
let MREF = null;
function mcellOne(now, bm, tg, fmt, higherBetter, tolBm, tolTg, ref, mode) {
  let rv = mode === 'bm' ? bm : mode === 'tgt' ? tg : null;
  if (mode === 'best' && ref && BEST_OK[ref.m]) { rv = bestVal(ref.w, ref.hg, ref.m); if (ref.view === 'cfm') rv = cfmOf(rv, ref.w, ref.hg, ref.rpm); }
  if (!ok(rv) && mode !== 'bm' && ok(bm)) { rv = bm; mode = 'bm'; }   // no target / no best: the benchmark stands in, labelled bm
  const tol = mode === 'tgt' ? (tolTg || (() => 0)) : tolBm, lab = {bm: 'bm', best: 'best', tgt: 'tgt'}[mode];
  const miss = ok(now) && ok(rv) && (higherBetter ? now < rv - tol(rv) : now > rv + tol(rv));
  const mk = miss ? el('span', {class: 'mk', 'aria-label': higherBetter ? 'below reference' : 'above reference', text: higherBetter ? '▼' : '▲'}) : null;
  const txt = lab + ' ' + fmt(rv);
  const r = ref && ok(rv) && mode !== 'tgt' ? bmBtn(txt, ref.w, ref.hg, ref.m, {miss, kind: mode === 'best' ? 'best' : undefined, view: ref.view, rpm: ref.rpm}) : el('span', {class: miss ? 'miss' : null, text: txt});
  const g = ok(now) && ok(rv) ? now - rv : null;
  // Round C3 (audit #43): a small bar of the gap as a % of the reference (full at 25%, the heat grid's top band): red when the
  // cell misses it, green on the better side, grey within the tolerance
  const gp = ok(g) && rv ? 100 * g / Math.abs(rv) : null, better = ok(g) && (higherBetter ? g > tol(rv) : g < -tol(rv));
  const gb = typeof gapBar === 'function' && ok(gp) ? gapBar(gp, heatBands()[heatBands().length - 1], {w: 48, tone: miss ? 'bad' : better ? 'good' : null}) : null;
  if (gb) gb.append(Object.assign(svgEl('title'), {textContent: `${gp >= 0 ? '+' : '−'}${Math.abs(gp).toFixed(1)}% of the ${({bm: 'benchmark', best: 'best', tgt: 'target'})[mode]}`}));
  return el('div', {class: 'mv'}, el('div', {class: 'v'}, fmt(now), mk), el('div', {class: 'ref'}, r, ok(g) ? ` · ${g >= 0 ? '+' : '−'}${fmt(Math.abs(g))}` : ''), gb);
}
function mcell(now, bm, tg, fmt, higherBetter, tolBm, tolTg, ref) {
  if (MREF) return mcellOne(now, bm, tg, fmt, higherBetter, tolBm, tolTg, ref, MREF);
  const missB = ok(now) && ok(bm) && (higherBetter ? now < bm - tolBm(bm) : now > bm + tolBm(bm));
  const missT = ok(now) && ok(tg) && (higherBetter ? now < tg - (tolTg ? tolTg(tg) : 0) : now > tg + (tolTg ? tolTg(tg) : 0));
  const mk = (missB || missT) ? el('span', {class: 'mk', 'aria-label': higherBetter ? 'below reference' : 'above reference', text: higherBetter ? '▼' : '▲'}) : null;
  const refs = [];
  refs.push(ref && ok(bm) ? bmBtn('bm ' + fmt(bm), ref.w, ref.hg, ref.m, {miss: missB, view: ref.view, rpm: ref.rpm}) : el('span', {class: missB ? 'miss' : null, text: 'bm ' + fmt(bm)}));
  if (ref && BEST_OK[ref.m]) {
    let bv = bestVal(ref.w, ref.hg, ref.m);
    if (ref.view === 'cfm') bv = cfmOf(bv, ref.w, ref.hg, ref.rpm);
    if (ok(bv)) refs.push(' · ', bmBtn('best ' + fmt(bv), ref.w, ref.hg, ref.m, {kind: 'best', view: ref.view, rpm: ref.rpm}));
  }
  if (ok(tg)) refs.push(' · ', el('span', {class: missT ? 'miss' : null, text: 'tgt ' + fmt(tg)}));
  return el('div', {class: 'mv'}, el('div', {class: 'v'}, fmt(now), mk), el('div', {class: 'ref'}, refs));
}
const tolRpm = (r) => r * (S().tol_rpm_pct || 3) / 100;
const EFF_BAD = () => ok(S().eff_bad_below) ? S().eff_bad_below : 90;
// Efficiency has no benchmark: any loom below the fixed line (Config Sheet, eff_bad_below) is bad.
function effCell(now) {
  const bad = ok(now) && now < EFF_BAD();
  return el('div', {class: 'mv'}, el('div', {class: 'v'}, f1(now), bad ? el('span', {class: 'mk', 'aria-label': 'below the line', text: '▼'}) : null),
    el('div', {class: 'ref'}, el('span', {class: bad ? 'miss' : null, text: `line ${f0(EFF_BAD())}`})));
}
const tolAir = (r) => r * (S().tol_air_pct || 5) / 100;
const tolP = () => LIM('pressure_tol_kgf');
// ---- This week vs last week on a period bar (Round D, Divyam 17 Nov 2026). c: a wkMean / wkBy result (calc.js);
// o: {what (the figure's name), fmt (number only), unit, dunit (the change's unit, if not unit), basis (named when the figure sits on a basis switch)}.
// "This week" = the 7 days to the day shown, "last week" = the 7 before (D1); a week with missing days shows "5 of 7 days"
// and compares the average of the days it has (D3); a week with no day is "—", never 0. Each week carries its dates on
// both widths, so a phone reader sees they are rolling 7 days, not calendar weeks.
function wkPill(c, o) {
  if (!c) return null;
  const cnt = (x) => o.n && ok(x.v) ? `, ${brkCt(o.n(x))}` : '';   // o.n (30 Dec 2026): a side's number of breaks, beside its rate
  const sp = (x) => shortRange(x.from, x.to), cov = (x) => x.days < c.of ? ` (${x.days} of ${c.of} days)` : '';
  const tip = `This week = ${sp(c.cur)}, the 7 days to the day shown. Last week = ${sp(c.prev)}, the 7 days before. A week with missing days compares the average of the days it has.`;
  const u = (x) => !x ? '' : x[0] === '%' ? x : ' ' + x, unit = u(o.unit), dunit = u(o.dunit != null ? o.dunit : o.unit), basis = o.basis ? ` · ${o.basis}` : '';
  const dd = (x) => el('span', {class: 'wkd', text: ` (${sp(x)})`});   // the week's dates, on both widths
  if (!c.dir) {
    const miss = !ok(c.cur.v) && !ok(c.prev.v) ? ['neither this week', dd(c.cur), ' nor last week', dd(c.prev), ' has a day with figures yet']
      : !ok(c.prev.v) ? ['last week', dd(c.prev), ' has no day with figures yet'] : ['this week', dd(c.cur), ' has no day with figures yet'];
    return el('div', {class: 'wkcmp', 'data-wk': 'gap', title: tip}, el('b', {text: o.what}), ', this week vs last week: — ', ...miss,
      `. The comparison shows once both weeks have a day: pick a later day${typeof wkNext === 'function' ? ' with ' + wkNext('{day}') : ''}, or check again after the daily run (it updates the app every hour, 10:40 to 16:40 IST). ` +
      (typeof fxIsOwner === 'function' && fxIsOwner() ? 'If a week stays empty, see Files per day on Data health for the missing days.' : 'If a week stays empty, tell the owner.'));
  }
  const ad = Math.abs(c.d), zero = chgNone(o.fmt(ad));
  const cls = zero || c.good == null ? 'flat' : c.good ? 'up-good' : 'up-bad';
  const chg = zero ? 'no change' : (c.d > 0 ? '▲ +' : '▼ −') + o.fmt(ad) + dunit;
  return el('div', {class: 'wkcmp', 'data-wk': c.dir, title: tip},
    el('b', {text: o.what}), ', this week', dd(c.cur), ` ${o.fmt(c.cur.v)}${unit}${cnt(c.cur)}${cov(c.cur)} vs last week`, dd(c.prev), ` ${o.fmt(c.prev.v)}${unit}${cnt(c.prev)}${cov(c.prev)} `,
    el('span', {class: 'delta ' + cls, text: chg}), basis,
    typeof wkMark === 'function' ? wkMark(['A7', ...((o.wk && o.wk.ids) || [])], `This week vs last week: ${o.what}`, Object.assign({A7: {cur: c.cur.v, prev: c.prev.v, cn: c.cur.days, pn: c.prev.days, of: c.of, fmt: o.fmt, unit, dunit}}, (o.wk && o.wk.data) || {})) : null);   // Round J; Round A10: o.wk adds a line's own entries (the Quality bar's C7)
}

// ---------------------------------------------------------------- Search, favourites and recent places (Round E, 17 Nov 2026)
// Pure parts, tested in tests/test_nav.py; the screens are in nav.js. Visits are kept per place as [IST day number, count]
// pairs for the last NAV_DAYS days; favourites are the NAV_FAV places with the most visits in that window (ties: the most
// recent visit first, then the place id). Recent holds the last NAV_RECENT places or searches, newest first, no repeats.
const NAV_DAYS = 30, NAV_FAV = 5, NAV_RECENT = 10, NAV_MAX_PLACES = 40;
const navDay = (t) => Math.floor((t + 5.5 * 3600e3) / 86400e3);   // the IST calendar day
function navVisit(store, id, t) {
  const d = navDay(t), s = {};
  for (const [k, a] of Object.entries(store && typeof store === 'object' ? store : {})) {
    const kept = (Array.isArray(a) ? a : []).filter((x) => Array.isArray(x) && x[0] > d - NAV_DAYS && x[1] > 0);
    if (kept.length) s[k] = kept;
  }
  const a = s[id] || (s[id] = []), last = a[a.length - 1];
  if (last && last[0] === d) a[a.length - 1] = [d, last[1] + 1]; else a.push([d, 1]);
  const ids = Object.keys(s);
  if (ids.length > NAV_MAX_PLACES) {   // keep the places with the most visits (the one just visited always stays)
    const tot = (k) => s[k].reduce((n, x) => n + x[1], 0);
    for (const k of ids.filter((k) => k !== id).sort((x, y) => tot(x) - tot(y) || s[x].at(-1)[0] - s[y].at(-1)[0]).slice(0, ids.length - NAV_MAX_PLACES)) delete s[k];
  }
  return s;
}
function navFavs(store, t, okId = () => true) {
  const d = navDay(t);
  return Object.entries(store && typeof store === 'object' ? store : {}).map(([id, a]) => {
    const w = (Array.isArray(a) ? a : []).filter((x) => Array.isArray(x) && x[0] > d - NAV_DAYS && x[0] <= d);
    return {id, n: w.reduce((n, x) => n + (x[1] > 0 ? x[1] : 0), 0), last: w.reduce((m, x) => Math.max(m, x[0]), -1)};
  }).filter((x) => x.n > 0 && okId(x.id)).sort((a, b) => b.n - a.n || b.last - a.last || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).slice(0, NAV_FAV);
}
function navRecentAdd(list, item) {
  return [item, ...(Array.isArray(list) ? list : []).filter((x) => x && x.id !== item.id)].slice(0, NAV_RECENT);
}
// A card's place id ignores the figures in its heading ("RPM · 18 looms" and "RPM · 20 looms" are one place).
const navCardName = (t) => String(t).trim().replace(/\s·\s[^·]*\d[^·]*$/, '');
const navNorm = (t) => nameBase(navCardName(t)).toLowerCase().replace(/\d[\d,.]*/g, '#');
// Matches every word of Q against an item's label (and its tab or group, `sub`), best first: the whole label, the label's
// start, a word's start, inside the label, then only through `sub`. Ties keep the items' own order (tab order).
function navMatch(items, q) {
  const words = String(q || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const qq = words.join(' ');
  const out = [];
  items.forEach((it, i) => {
    const lab = String(it.label || '').toLowerCase(), all = lab + ' ' + String(it.sub || '').toLowerCase();
    if (!words.every((w) => all.includes(w))) return;
    const inLab = words.every((w) => lab.includes(w));
    const s = lab === qq ? 5 : lab.startsWith(qq) ? 4 : inLab && words.every((w) => (' ' + lab).includes(' ' + w)) ? 3 : inLab ? 2 : 1;
    out.push({it, s, i});
  });
  return out.sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.it);
}
