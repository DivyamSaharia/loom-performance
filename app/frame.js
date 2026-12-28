// W2 Looms · app/frame.js — The page frame of the new pages: Today, Floor, Qualities, a quality's own page, Money and Fix (MB chain, round MB6, 26 Dec 2026).
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step).
'use strict';
// Rebuild spec sections 1.2 to 1.6 and 5, MB6 (docs branch). Nothing here is public: only the Admin sees "New pages" (npOpen), and the old tabs stay as they are until every card has moved. Later rounds put
// their cards on these pages; until then a row of "All analysis" says where its card is now and opens it there. The periods and the savings rule are calc.js (pagePer, savTable).

// ================================================================ 1. The pages and their addresses
const NP_MS = {eff: 'Efficiency', rpm: 'RPM', erpm: 'Effective RPM', weft: 'Weft breaks', warp: 'Warp breaks', air: 'Air a loom', beam: 'Beam changes'};
const NP_FLOOR = Object.keys(NP_MS).map((m) => 'floor-' + m), NP_TABS = ['today', 'daily', ...NP_FLOOR, 'qualities', 'q', 'money', 'fix'], NP_SET = new Set(NP_TABS);
let NP_ALL = false;   // the checks set it: every role draws its new pages, so each later round is covered from its first push (tests, tools/figures/draw.js)
let NPQ = null;       // the quality of its own page: {w, hg}
const npIs = (t = TAB) => NP_SET.has(t), npPage = (t = TAB) => String(t).split('-')[0], npMeas = (t = TAB) => npPage(t) === 'floor' ? String(t).slice(6) : null;
// Who sees them: the Admin alone until the switch (round MB13). Fix is never the plant's.
const npOpen = (t) => (NP_ALL || fxIsAdmin()) && !(t === 'fix' && isPlant()) && (t !== 'daily' || fxIsOwner());   // MB7: the brief's page is for the people who may read it (0020)
const NP_TITLES = {today: 'Today', daily: 'Daily Brief', qualities: 'Qualities', q: 'One quality', money: 'Money', fix: 'Fix', ...Object.fromEntries(NP_FLOOR.map((t) => [t, 'Floor']))};
// Every old address and the new page that takes its place, a card of the drawer after the stroke. It is not switched on: an old address still opens its old tab (round MB13 turns NP_OLD_ON on).
const NP_OLD = {actions: 'today', quality: 'qualities', benchmarks: 'qualities/q-bm', cfm: 'floor-air', erpm: 'floor-erpm', pressure: 'floor-air/vs-mx', utilisation: 'floor-weft', warp: 'floor-warp', costing: 'money', realisation: 'money/r-kpi',
  targets: 'fix/f-tgt', links: 'fix/f-links', masters: 'fix/f-fab', approvals: 'fix/f-rate', data: 'fix/f-days', fabric: 'fix/f-read', access: 'fix/f-people', brief: 'daily', bot: 'bot'}, NP_OLD_ON = false;
const npOld = (h, on = NP_OLD_ON) => on && NP_OLD[h] ? NP_OLD[h] : h;
// The qualities by address: q-<name>-<width>; two names that read the same in an address get -2, -3
const NP_QS = new WeakMap(), npSlug = (hg) => String(hg === 'Unassigned' ? 'no head group' : hg).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'x';
function npQuals() {
  if (!D || !D.loomdays) return {by: new Map(), of: new Map(), top: null};
  let m = NP_QS.get(D.loomdays); if (m) return m;
  const pk = new Map(); for (const x of D.loomdays) if (x.run > 0) { const k = key(x.width, x.hg); pk.set(k, (pk.get(k) || 0) + (x.picks || 0)); }
  m = {by: new Map(), of: new Map(), top: null};
  for (const k of [...pk.keys()].sort()) { const i = k.indexOf('|'), q = {w: k.slice(0, i), hg: k.slice(i + 1)}, a = `${npSlug(q.hg)}-${q.w}`; let s = a, n = 1; while (m.by.has(s)) s = `${a}-${++n}`; m.by.set(s, q); m.of.set(k, s); }
  m.top = [...pk].filter(([k]) => !k.endsWith('|Unassigned')).sort((a, b) => b[1] - a[1]).map(([k]) => m.by.get(m.of.get(k)))[0] || null;
  NP_QS.set(D.loomdays, m); return m;
}
const npQAddr = (w, hg) => { const s = npQuals().of.get(key(w, hg)); return s ? 'q-' + s : 'qualities'; };
// An address → {t (the page), q (its quality), card (a card of the drawer to open)}, or null when it is no new page's
function npRoute(h) {
  const [a, card] = String(h || '').split('/'); let r = null;
  if (a === 'floor') r = {t: 'floor-weft', q: null};
  else if (a === 'q' || a.startsWith('q-')) { const M = npQuals(), s = a.slice(2); r = {t: 'q', q: s ? M.by.get(s) || (['190', '280'].map((w) => M.by.get(`${s}-${w}`)).find(Boolean)) || null : NPQ || M.top}; if (s && !r.q && D) r = {t: 'qualities', q: null}; }
  else if (NP_SET.has(a)) r = {t: a, q: null};
  return r ? {...r, card: card && (NP_BY.has(card) || NP_AT[card]) ? card : null} : null;
}
const npAddr = (t = TAB) => t === 'q' ? (NPQ ? npQAddr(NPQ.w, NPQ.hg) : 'q') : t;
const npMoney = () => isPlant() ? 'Costing' : 'Money', npQN = (hg) => !hg || hg === 'Unassigned' ? 'No head group' : hg;
// The name of a page, for Back and the browser's tab
function npName(h) { const r = npRoute(h); if (!r) return TITLES[String(h || '').split('/')[0]] || 'the app'; return r.t === 'q' && r.q ? npQN(r.q.hg) : r.t === 'money' ? npMoney() : NP_TITLES[r.t]; }

// ---------------------------------------------------------------- Going to a page, and Back
// Every page gone to is one entry of the browser's history that carries its number (history.state.np), so the phone's own Back, the Back button and Forward agree. NPH: number → {a (address), y (where it was scrolled to)}
let NPH = [], NPI = -1, NP_CARD = null, NP_WANT = null;   // NP_WANT: a shared link or a reload (read at the end of this file), opened once the data and the role are in (npBoot)
const npState = () => (history.state && typeof history.state.np === 'number' ? history.state.np : null);
// After any change of page (setTab): the entry shown gets its number; a new entry (a link, a typed address) the next one, and what was ahead of it is gone
function npSeen() {
  if (LD || !D) return; const n = npState(), a = npAddr();
  if (n == null) { NPI += 1; NPH.length = NPI; NPH[NPI] = {a, y: 0}; try { history.replaceState({...(history.state || {}), np: NPI}, ''); } catch (e) {} }
  else { NPI = n; if (!NPH[n] || NPH[n].a !== a) NPH[n] = {a, y: 0}; }
}
// setTab's first question: the address of a new page gives the tab, its quality and its card
function npTake(h) { h = npOld(h); const r = npRoute(h); if (!r) return h; if (tabAllowed(r.t)) { if (r.q) NPQ = r.q; NP_CARD = r.card; } return r.t; }
function npBoot() { const w = NP_WANT; NP_WANT = null; if (w && D && tabAllowed(npRoute(w).t) && !LD_WANT) setTab(w); else npSeen(); }
const npTitle = () => npIs() ? npName(npAddr()) : TITLES[TAB] || 'Loom Performance';
// The address of the page shown, on the entry of the history it already has
const npHash = (a) => history.replaceState(history.state && !history.state.ld ? history.state : null, '', '#' + (a || npAddr()));
const npKeep = () => { if (NPH[NPI] && !LD) NPH[NPI].y = window.scrollY; };
document.addEventListener('click', npKeep, true);
function npGo(a) {
  const r = npRoute(a); npKeep();
  if (r && r.t === TAB && npAddr() === String(a).split('/')[0]) { if (r.card) { NP_CARD = r.card; render(); npLand(); } else window.scrollTo(0, 0); return; }
  history.pushState(null, '', '#' + a); setTab(a);
}
// After the browser's Back or Forward (nav.js, hashchange): the page is scrolled to where it was left
function npReturn() { const y = !LD && npIs() && NPH[NPI] ? NPH[NPI].y : 0; if (y) { window.scrollTo(0, y); requestAnimationFrame(() => window.scrollTo(0, y)); } }
// The page before this one: the nearest with another name; with none behind (a link, a reload), the page it belongs to
function npBefore() { const me = npName(npAddr()); let i = NPI - 1; while (i >= 0 && (!NPH[i] || npName(NPH[i].a) === me)) i -= 1; return i; }
const npHome = () => { const p = npPage(); return p === 'today' ? null : p === 'q' ? 'qualities' : 'today'; };
function npBack() { const i = npBefore(); if (i >= 0) history.go(i - NPI); else if (npHome()) npGo(npHome()); }
function npBackBtn() {
  const i = npBefore(), h = i >= 0 ? NPH[i].a : npHome(); if (!h) return null; const n = npName(h);
  return el('button', {type: 'button', class: 'ldback pgb', 'aria-label': `Back to ${n}`, onclick: npBack}, ldChev(-1), `Back to ${n}`);
}
// A card of the drawer asked for by its address is opened and shown; one that became a section of its page (NP_AT, MB12) is scrolled to
const NP_AT = {'r-earn': 'price', 'm-paise': 'goes', 'm-abs': 'why', 'm-any': 'any', 'm-pace': 'pace'};
function npLand() { const k = NP_CARD; NP_CARD = null; if (!k) return; requestAnimationFrame(() => { const e = document.getElementById(NP_AT[k] ? 's-' + NP_AT[k] : 'a-' + k); if (!e) return; e.scrollIntoView({block: 'start'}); const b = e.querySelector('.anh'); if (b) b.focus({preventScroll: true}); }); }

// ================================================================ 2. Periods: a page's, and a card's own
const NP_PN = {1: 'Last day', 7: '7 days', 14: '14 days', 30: '30 days', mtd: 'Month to date', beam: 'Since beam changeover', quality: 'Since quality changeover', dates: 'Dates'};
const NP_DAYP = PAGE_PER.filter((k) => k !== 'beam' && k !== 'quality');   // Today and Money: no changeover periods on the page itself (spec 1.3)
const NP_PP = {today: {of: NP_DAYP, def: '1'}, floor: {of: PAGE_PER, def: '14'}, qualities: {of: PAGE_PER, def: '14'}, q: {of: PAGE_PER, def: '14'}, money: {of: NP_DAYP, def: 'mtd'}};
const NPS = {per: {}, card: {}, open: {}, pick: {}, sort: {}};   // the choices, kept with the email: each page's period, each card's own, the rows of All analysis left open, the figure picked on a quality's page, each table's sort
vcReg('w2-np', (raw) => { const v = vcJ(raw) || {}; for (const k of Object.keys(NPS)) { NPS[k] = v[k] && typeof v[k] === 'object' && !Array.isArray(v[k]) ? v[k] : {}; } });
const npSave = () => lsSet('w2-np', NPS);
const npPer = (p = npPage()) => { const c = NP_PP[p]; return !c ? null : c.of.includes(NPS.per[p]) ? NPS.per[p] : c.def; };
// A card's own period: the page's unless it is set to another. of: the periods the card can show
const npCardPer = (id, of = PAGE_PER, p = npPage()) => { const o = NPS.card[id], pg = npPer(p); return of.includes(o) ? o : of.includes(pg) ? pg : of.includes('14') ? '14' : of[0]; };
const npP = (k) => pagePer(D, D.latest, k, rngOf(days0()));
const npSpan = (P) => P.each ? (P.k === 'beam' ? 'since each loom\'s own beam changeover' : 'since each loom\'s own quality changeover') : !P.days.length ? 'no day' : P.days.length === 1 ? dfmt(P.days[0]) : `${dfmt(P.days[0])} to ${dfmt(P.days[P.days.length - 1])}`;
// A redraw that keeps the focus on the control used
function npRe(sel) { render(); const b = sel && document.querySelector('#main ' + sel); if (b) b.focus({preventScroll: true}); }
// The period bar: buttons on a laptop, one list on a phone and a narrow screen
function npPerBar(p = npPage()) {
  const c = NP_PP[p]; if (!c) return null; const cur = npPer(p), nm = (k) => NP_PN[k];
  const set = (k, sel) => { NPS.per[p] = k; npSave(); npRe(sel); };
  const s = el('select', {class: 'chip', 'aria-label': 'Period', onchange: (e) => set(e.target.value, '.phsel select')}, c.of.map((k) => el('option', {value: k, text: nm(k), selected: k === cur ? true : null})));
  return el('div', {class: 'perc'}, el('div', {class: 'ldper lapp', role: 'group', 'aria-label': 'Period'}, c.of.map((k) => el('button', {type: 'button', 'data-per': k, 'aria-pressed': k === cur ? 'true' : 'false', text: nm(k), onclick: () => set(k, `[data-per="${k}"]`)}))),
    el('label', {class: 'phsel'}, s), cur === 'dates' ? rngCtl(days0(), render) : null);
}
function npCardPerCtl(id, of = PAGE_PER, own = {}) {   // own: a period with a name of its own on this card (Money: the day picked)
  const nm = (k) => own[k] || NP_PN[k], p = npPage(), pg = npPer(p), can = of.includes(pg), cur = NPS.card[id], def = can ? pg : npCardPer('', of, p);
  return el('label', {class: 'pick'}, el('span', {class: 'ldn', text: 'Period'}), el('select', {class: 'chip', 'data-cp': id, 'aria-label': 'This card\'s period', onchange: (e) => { if (e.target.value) NPS.card[id] = e.target.value; else delete NPS.card[id]; npSave(); npRe(`[data-cp="${id}"]`); }},
    el('option', {value: '', text: can && !own[pg] ? `As the page: ${NP_PN[pg]}` : nm(def)}), of.filter((k) => k !== def).map((k) => el('option', {value: k, text: nm(k), selected: of.includes(cur) && cur === k ? true : null}))), NPS.card[id] === 'dates' ? rngCtl(days0(), render) : null);
}

// ================================================================ 3. The figures, from the app's own functions
// The loom width of the page: Floor and Qualities follow the 190 · 280 · Both buttons, a quality's page its own width, Today and Money the whole unit
const npKeepF = (p = npPage()) => p === 'q' && NPQ ? (x) => String(x.width) === NPQ.w && x.hg === NPQ.hg : p === 'floor' || p === 'qualities' ? (x) => inW(x.width) : () => true;
const npWd = (p = npPage()) => p === 'q' && NPQ ? `${NPQ.w} cm` : (p === 'floor' || p === 'qualities') && W !== 'all' ? `${W} cm` : 'both widths';
const npLms = (p = npPage()) => p === 'q' ? 'its looms' : (p === 'floor' || p === 'qualities') && W !== 'all' ? `all ${W} cm looms` : 'all looms';   // whose hours stand under the days
const npOwn = (p = npPage()) => p === 'q' ? 'its own picks' : `${npWd(p)} picks`;   // what a header's own paise are on, when one width or one quality is picked
const NP_F = {eff: 'eff', rpm: 'rpm', erpm: 'erpm', air: 'cfm', weft: 'weftRate', warp: 'warpRate'};
const npNoRs = () => npIs() && isPlant() && npPage() !== 'money';   // the plant's view of a new page: no rupees and no paise on any card drawn there but its Costing (spec 1.8), where the old tabs showed it the compressor's cost (MB9)
const npBr = (m) => m === 'weft' || m === 'warp', npLd = (m) => m === 'air' ? 'cfm' : m;
const npSv = (m) => m !== 'beam', npRsOk = (m) => m === 'air' ? !isPlant() : stMoney();   // a figure whose rows have picks lost (air: the air over it) on the savings rule · who sees its rupees (air: the compressor's, not realisation: MB9)
const npFmt = (m, v) => !ok(v) ? '—' : m === 'beam' ? f1(v) : LDM[npLd(m)].f(v), npUnit = (m) => m === 'beam' ? 'loom-h a day stood for a beam' : m === 'air' ? 'CFM while running' : m === 'eff' ? 'share of the hours not powered down' : LDM[npLd(m)].u;
const npFmtU = (m, v) => npFmt(m, v) + (npBr(m) ? ' per 100k machine picks' : m === 'air' ? ' CFM' : '');   // with its unit, in a sentence
const NP_US = {rpm: ' RPM', erpm: ' RPM', weft: ' per 100k', warp: ' per 100k', air: ' CFM'};   // its unit in short, beside a small figure (efficiency has its %)
const npUp = (m) => m === 'eff' || m === 'rpm' || m === 'erpm' || m === 'picks';
// The benchmark of a measure for a quality: {v, est}; efficiency is held to the app's line, breaks to the weft and warp benchmarks, air at the RPM it ran
function npRef(m, w, hg, rpm) { if (m === 'beam' || !hg || hg === 'Unassigned') return {v: null}; if (npBr(m)) { const b = (m === 'weft' ? wfBench(D, D.latest) : wpBench(D, D.latest)).of(String(w), hg); return {v: b && ok(b.v) ? b.v : null, est: !!(b && b.est)}; } return {v: ldBm(npLd(m), String(w), hg, rpm)}; }
// "Worse" on this app is past the allowance of Settings (3% on RPM and effective RPM, 5% on air; ldBad): every count and line that says so names it, as a gap inside it still shows in the table. None on efficiency and breaks
const npAlw = (m) => m === 'rpm' || m === 'erpm' ? tolRpm(100) : m === 'air' ? tolAir(100) : 0, npBy = (m) => npAlw(m) ? ` by more than ${+npAlw(m).toFixed(1)}%` : '';
const npAlwAll = () => `RPM and effective RPM by more than ${+npAlw('rpm').toFixed(1)}%, air by more than ${+npAlw('air').toFixed(1)}%`;
const npBasis = () => cqBasis() === 'run' ? 'running only' : 'as run';   // the header's counts and the one line are on the basis picked; the tiles, the picks made and the 24 hours are always as run
// A gap in words: times the benchmark for breaks (over 10 times said so, as everywhere: MB5), else better (−/+) or worse than it (gapWorse, calc.js)
const npGapT = (m, v, b) => { const x = gapWorse(m, v, b); if (x == null) return '—'; if (npBr(m)) return bkTimes(v / b, f1(v / b) === '1.0' ? 2 : 1); const g = npUp(m) ? -x : x, t = f1(Math.abs(g)); return chgNone(t) ? 'the same' : `${g < 0 ? '−' : '+'}${t}${m === 'eff' ? ' pts' : '%'}`; };
// A figure the loom files do not carry on any of the loom-days is a gap; agg (model.js) would add it up as 0. Air: a CFM of 0 on a loom that ran is no reading either
const npHas = (m, R) => (m !== 'air' && m !== 'warp') || R.some((x) => ok(x[m]) && (m !== 'air' || x.air > 0));
// The whole page's figures over days (tiles and header): the Actions tiles' own arithmetic (bcKpi), so the last day reads as there
function npKpi(P, keep) {
  const b = savBase(D, P, keep), X = pageRecs(D, P, keep), A = agg(X) || {};
  const Q = npHas('warp', X) ? agg(X.filter((x) => x.run >= MIN_RUN())) : null;   // the warp rate counts looms that ran min_run_min or more, as the Warp breaks tab's tile
  return {picks: b.own, looms: b.looms, eff: A.eff, rpm: A.rpm, erpm: A.erpm, air: npHas('air', X) ? A.cfm : null, weft: A.weftRate, warp: Q && Q.warpRate, beam: pageBeam(D, P, keep).v, base: b, nr: X.filter((x) => x.run > 0 && !(x.air > 0)).length};   // nr: loom-days that ran with no CFM reading: 0 in the average, as in the brief, and said in the tile
}
// The plant's figures inside a total, named wherever their picks and looms count (MB2)
const npPf = (P, keep) => { const F = pagePlant(D, P, keep); return F.length ? `with the plant figure for ${pfWords(F)}` : ''; };
const npStopIn = (r, keep) => keep({loom: r.l, width: r.w, hg: stopQ(D, r)});
// The days to compare with: the 7 days before the last day (as Actions), or as many days before a 7, 14 or 30 day period; none for the rest
function npPrior(P, keep = () => true) {
  if (P.each) return null; const all = (D.complete_days || []).filter((d) => d < P.days[0]).sort(), n = P.k === '1' ? 7 : ['7', '14', '30'].includes(P.k) ? P.days.length : 0, ran = P.k === '1' ? new Set(D.loomdays.filter((x) => x.run > 0 && keep(x)).map((x) => x.date)) : null, days = n ? (ran ? priorDates().filter((d) => ran.has(d)) : all.slice(-n)) : [];   // one day: a day before on which none of these looms ran is left out, and the words count the rest (MB5)
  if (!days.length || (P.k !== '1' && days.length < n)) return null;
  return {k: 'before', T: days[days.length - 1], days, w: days.length === 1 ? 1 : days.reduce((a, d) => a + cqDayWt(D, d), 0), each: false, txt: P.k === '1' && days.length < PRIOR_N ? `${days.length} of the ${PRIOR_N} days before` : `the ${days.length} days before`};
}
// Nothing to compare with: why, and the next step
const npNoPrior = (P) => ['1', '7', '14', '30'].includes(P.k) ? `No change shown: too few days on record before ${P.days.length === 1 ? 'this day' : 'these'}. Next: ${P.k === '1' ? 'pick another day with the date chip' : 'pick a shorter period above'}.` : 'No change shown on this period. Next: for one, pick Last day, 7, 14 or 30 days above.';
// Day by day, for a tile's small line: the 14 days up to it for one day, else the period's own
const npLast14 = (P) => days0().filter((d) => P.each || !P.days.length || d <= P.days[0]).slice(-14);
function npDaily(P, keep, m) { const ds = P.each || P.days.length < 2 ? npLast14(P) : P.days; return ds.map((d) => { const q = {k: '1', T: d, days: [d], w: 1, each: false}, K = npMemo(`d|${d}|${npKey(keep)}`, () => npKpi(q, keep)); return K ? K[m] : null; }); }
// Kept while the data, the money data and the choices are the same
let NPM = {sig: [], m: new Map()};
const npKey = (keep) => keep.k || (keep.k = `${npPage()}|${W}|${NPQ ? NPQ.w + NPQ.hg : ''}`);
function npMemo(k, f) { const s = [D, COST, typeof FXALL !== 'undefined' ? FXALL : null, CQB, RNG.from, RNG.to, typeof FX !== 'undefined' ? FX : null, D && D.panna_n, typeof BASIS !== 'undefined' ? BASIS : null]; if (!NPM.sig.length || s.some((v, i) => v !== NPM.sig[i])) NPM = {sig: s, m: new Map()}; if (!NPM.m.has(k)) NPM.m.set(k, f()); return NPM.m.get(k); }
// Each loom's realisation per woven pick on a quality over the period's days (paise): null for a role that sees no money, 'loading' while the masters load
function npPp(P) {
  if (!stMoney() || !P.days.length) return null; const A = fxAllAt(P.days[0], P.days[P.days.length - 1]); if (!A) return 'loading';
  const S = new Set(P.days), R = A.filter((r) => S.has(r.date)); if (!P.each) return wfPp(R);
  if (P.k === 'beam') return wfPp(fxBeamRows(R, {by: new Map([...P.by].map(([l, o]) => [l, o.bp]))}));   // the change day at its counted shift's share, as on the old cards
  return wfPp(R.filter((r) => P.by.has(+r.loom) && P.by.get(+r.loom).days.includes(r.date)));
}
// The rows of a measure over a period: {looms: one a loom and quality, quals: one a quality, T: the savings table (none for beams), money, beam (pageBeam), short (picks a day in no row: loom-days under
// min_run_min on a quality the loom ran no other time)}. Rates on the basis picked (Running only · As run), of looms that ran at least min_run_min minutes, as on Quality; the picks are all it made, with
// the plant's figure of a missing reading (pf), so they add up to the header; the picks lost are worked on each loom against its quality's benchmark, then added: breaks over the period (bkLost), the other
// figures day by day (offRow: MB9), air in ft³ and at each day's own compressor rate.
const npRows = (m, P, keep) => npMemo(`r|${m}|${P.k}|${npKey(keep)}|${CQB}`, () => npRows0(m, P, keep));
function npRows0(m, P, keep) {
  const by = new Map(), at = (x) => `${x.loom}|${x.width}|${x.hg}`, put = (x, f) => { const k = at(x); if (!by.has(k)) by.set(k, {l: +x.loom, w: String(x.width), hg: x.hg, recs: [], pf: []}); by.get(k)[f].push(x); };
  const beam = m === 'beam' ? pageBeam(D, P, keep) : null, every = beam ? [] : pageRecs(D, P, keep), plant = beam ? [] : pagePlant(D, P, keep), MADE = beam ? null : pagePicks(D, P, keep, MIN_RUN());
  if (beam) for (const o of beam.rows) { const k = `${o.l}|${o.w}|${o.hg}`; by.set(k, {...o, recs: (lqIndex(D.loomdays || []).get(o.l) || []).filter((x) => x.hg === o.hg && x.date <= D.latest).slice(-1), pf: []}); }
  for (const x of every) if (x.run >= MIN_RUN()) put(x, 'recs'); for (const x of plant) put(x, 'pf');
  const looms = [...by.values()], basis = cqBasis(), gr = m === 'weft' ? new Map(wfGrades(D, D.latest).rows.map((r) => [`${r.l}|${r.w}|${r.hg}`, r])) : null;
  const fill = (o, recs) => { const G = cqAgg(D, recs, basis), A = G.A && m === 'air' && o.l != null ? agg(airRecs(G.recs)) : G.A; o.A = A; o.h = G.h; o.low = G.low; o.out = G.out; o.v = A && npHas(m, recs) && npHas(m, G.recs) ? A[NP_F[m]] : null; if (m === 'air') { o.nr = G.low ? 0 : G.recs.filter((x) => x.run > 0 && !(x.air > 0)).length; o.np = G.low ? 0 : G.recs.filter(airPart).length; }   // a loom's own air is over the days it was read (as the by-loom cards); a quality's is the app's one average. nr: loom-days with no CFM reading; np: those read in part
    const r = npRef(m, o.w, o.hg, A && A.rpm); o.b = r.v; o.est = r.est; o.worse = gapWorse(m, o.v, o.b); o.bad = ldBad(npLd(m), o.v, o.b); return o; };
  let T = null, pp = null;
  if (!beam) for (const o of looms) { fill(o, o.recs); o.picks = MADE.loom.get(`${o.l}|${o.w}|${o.hg}`) ?? null; o.gone = !o.recs.length; }
  if (npBr(m)) {
    pp = npPp(P); const all = looms.flatMap((o) => o.recs), L = new Map(bkLost(D, D.latest, basis === 'run' ? cqRecs(D, all) : all, m, P.days).rows.map((r) => [`${r.l}|${r.w}|${r.hg}`, r]));
    for (const o of looms) { const r = L.get(`${o.l}|${o.w}|${o.hg}`), q = pp && pp !== 'loading' ? pp.get(`${o.l}|${o.w}|${o.hg}`) : null; o.pk = r && r.W ? r.W.fp / SAV_IN : null; o.why = r && !r.W ? r.why : o.gone ? 'its reading is missing' : null; o.pr = q || null; o.rs = pickRs(o.pk, q && q.pp); }
  } else if (npSv(m)) {
    const air = m === 'air', rate = air && npRsOk(m) ? (x) => { const c = npMemo(`c|${x.date}`, () => compDay(x.date)); return c ? c.sRsFt3 : null; } : null; pp = air ? null : npPp(P);
    for (const o of looms) {
      const r = o.gone || o.low || !ok(o.v) ? null : offRow(m, basis === 'run' ? cqRecs(D, o.recs) : o.recs, (x) => npRef(m, o.w, o.hg, x.rpm).v, rate), q = pp && pp !== 'loading' ? pp.get(`${o.l}|${o.w}|${o.hg}`) : null;
      o.pk = r ? r.pk : null; if (air) { o.rs = r ? r.rs : null; o.pkp = r ? r.pkp : null; } else { o.pr = q || null; o.rs = pickRs(o.pk, q && q.pp); }
    }
  }
  if (npSv(m)) { T = savTable(D, P, looms.filter((o) => ok(o.pk)), keep); for (const s of T.looms) s.row.sav = s; }
  const qs = new Map(); for (const o of looms) { const k = key(o.w, o.hg); if (!qs.has(k)) qs.set(k, []); qs.get(k).push(o); }
  const quals = [...qs.values()].map((X) => { const o = {w: X[0].w, hg: X[0].hg, n: new Set(X.map((x) => x.l)).size, looms: X}; o.pf = X.flatMap((x) => x.pf); o.gone = !beam && X.every((x) => x.gone);
    if (beam) { o.v = X.reduce((a, x) => a + x.v, 0); o.of = X.reduce((a, x) => a + x.of, 0); } else { fill(o, X.flatMap((x) => x.recs)); o.picks = MADE.qual.get(`${o.w}|${o.hg}`) ?? null; }
    if (T) o.sav = T.quals.find((s) => s.w === o.w && s.hg === o.hg) || null; return o; });
  if (P.each) for (const o of looms) {   // WD3: every row says since when, and how many of those days it ran this quality
    const p = P.by.get(o.l), n = new Set(o.recs.concat(o.pf).map((x) => x.date)).size, d = p.days.length; o.sd = d;
    o.since = `${p.bp ? beamSince(p.bp) : `${p.found ? 'since' : 'on it since before'} ${dfmt(p.days[0])}, ${npUnitN(d, 'days')}`}${!beam && n < d ? `, ran it on ${n}` : ''}`;
  }
  const facet = (o, x) => { const wl = x && Array.isArray(D.warp_links), t = wl ? wtOf(x, x.date) : null, y = wl ? wfYarn(D.warp_links, x) : null; o.wt = t ? wtName(t.type) : 'Not known'; o.y = y && y.k ? y.name : 'Not known'; };
  for (const o of looms) { facet(o, o.recs[o.recs.length - 1] || o.pf[o.pf.length - 1]); if (gr) { const x = gr.get(`${o.l}|${o.w}|${o.hg}`); o.g = (x && x.g) || null; o.gy = x && x.why; } } for (const q of quals) { q.wt = q.looms[q.looms.length - 1].wt; q.y = q.looms[q.looms.length - 1].y; }
  return {m, P, looms, quals, T, money: npSv(m) && npRsOk(m), wait: pp === 'loading', beam, short: MADE ? MADE.short : 0};
}

// ---------------------------------------------------------------- The savings rule on the screen: rupees a day for all the looms large, then paise across the unit, paise on its own picks, then rupees a loom
const npPpT = (v) => !ok(v) ? '—' : v && Math.abs(v) < 0.0005 ? 'under 0.001 paise' : `${v.toFixed(Math.abs(v) < 0.1 ? 3 : 2)} paise`, npRs = (v) => !ok(v) ? '—' : Math.abs(v) < 0.5 ? 'none' : rs(v);
const npSavL = (s, own) => [`${npPpT(s.unit)} across the unit`, s.own == null ? null : `${npPpT(s.own)} on ${own}`].filter(Boolean);
const NP_COV = 'Next: see Coverage, under All analysis on Money.', NP_NOPR = ['No price for this quality in the period, so no rupees.', NP_COV.replace('Next: ', '')];
// The picks lost need the minutes the breaks stopped the loom; a loom file without them: the rate stands, the picks lost are not known (never "none"). [what is missing, the next step]
const npNoMin = (m) => [npBr(m) ? `No ${m} minutes outside a changeover in the loom files, so the picks lost are not known.` : m === 'air' ? 'No CFM reading outside a changeover in the loom files, so the air over the benchmark is not known.' : 'No picks or minutes outside a changeover in the loom files, so the picks lost are not known.', isPlant() ? 'tell the owner.' : 'see Files per day on Data health.'];
// The air over the benchmark is shown as every other figure of air: CFM, here the average of 24 hours, so the looms add up; the rest are picks
const npSvT = (m, v) => m !== 'air' ? lostPk(v) : !ok(v) ? '—' : !(v > 0) ? 'none' : v / 1440 < 0.05 ? 'under 0.1' : f1(v / 1440), npNoPr = (m) => m === 'air' ? ['No compressor reading on or before these days, so no rupees.', `${tcNext()}.`] : NP_NOPR;
// What the picks lost of a figure are, for the note under its tables; each loom, each day, against its quality's benchmark, then added (offLost, calc.js)
const NP_LOST = {eff: () => `Picks lost = what each loom would have woven, at its own RPM, in the running time it was short of the ${f0(EFF_BAD())}% line`, rpm: () => 'Picks lost = what each loom would have woven more at its benchmark RPM in the time it ran', erpm: () => 'Picks lost = what each loom would have woven more at its benchmark effective RPM, over its running and stopped time', air: () => 'Air over the benchmark = the air each loom drew above its benchmark at the RPM it ran, as an average of 24 hours'};
const npMinLs = (R) => npSv(R.m) ? R.looms.filter((r) => ok(r.v) && ok(r.b) && !r.sav) : [];   // its looms
// Why a row has no figure, no gap or no picks lost, in its own words, with the next step: [why, next]; null when it has them all. "No price" is said only of picks that were lost
const NP_FG = {eff: 'efficiency', rpm: 'RPM', erpm: 'effective RPM', weft: 'weft break', warp: 'warp break', air: 'air'};
function npRowWhy(m, r) {
  if (m === 'beam') return null;
  if (r.gone) return ['Its reading is missing, so only the plant\'s own picks are known.', 'see the note under the table.'];
  if (r.low) return [`${cqLowTxt(r.h)}: no figure.`, 'pick a longer period, or As run.'];
  if (!ok(r.v)) return [`No ${NP_FG[m]} figure in its loom files for the period.`, 'pick a longer period.'];
  if (r.hg === 'Unassigned') return ['No head group yet, so no benchmark to hold it to.', `${npAssign()}.`];
  if (!ok(r.b)) return ['No benchmark yet: it has not run enough.', 'look again in a few days.'];
  return npSv(m) && !r.sav ? npNoMin(m) : null;
}
const npDash = (n, wait) => el('span', {class: 'ldn', title: wait ? 'Loading the fabric masters' : n ? `${n[0]} Next: ${n[1]}` : null, text: wait ? '…' : '—'});
// How much of the picks lost the rupees cover, whenever it is not all of them; and the tag of a price that rests on a guessed link (Round GL2)
const npCov = (s, m) => s && s.cov != null && s.cov < 1 - 1e-9 ? `priced for ${fcGuessPct(s.cov)} of ${m === 'air' ? 'that air' : 'the picks lost'}` : null, npGTag = (s) => s && s.guess ? fxGuessTag(s.guess) : null;
function npSavCell(s, own, o = {}) {
  if (!s || !ok(s.pk)) return npDash(o.why || ['Not worked out yet.', 'see the lines under the table.']);
  if (s.pk === 0) return 'none';   // nothing lost, so nothing it is worth, whatever the price
  if (!ok(s.rs)) return npDash(o.wait ? null : npNoPr(o.m), o.wait);
  const cov = o.one && o.m !== 'air' ? null : npCov(s, o.m), nil = Math.abs(s.rs) < 0.5; if (nil && !cov) return 'none';
  return el('span', {}, npRs(s.rs), npGTag(s), cov ? el('small', {class: 'pn', text: cov}) : null, nil ? null : npSavL(s, own).map((t) => el('small', {class: 'pn', text: t})), nil || s.loom == null || o.one ? null : el('small', {class: 'sl', text: `${npRs(s.loom)} a loom`}));
}
// What a loom lost, under the picks of all the looms, where its own column is folded away (a phone)
const npPkL = (m, v) => el('small', {class: 'sl', text: `${npSvT(m, v)} a loom`});
// The columns of picks lost and their worth. one: the rows are single looms (over the days each ran; no per-loom figure)
function npSavCols(R, one, own) {
  const m = R.m, air = m === 'air', a = one ? 'a day it ran' : 'a day, all looms', pk = (f) => (r) => r.sav ? npSvT(m, f(r.sav)) : npDash(npRowWhy(m, r));
  const C = [{k: 'pk', h: air ? 'Air over the benchmark' : 'Picks lost', s: air ? `CFM over 24 hours${one ? '' : ', all looms'}` : a, hide: R.money, v: (r) => r.sav ? r.sav.pk : null, t: (r) => { const x = pk((s) => s.pk)(r); return R.money || one || !r.sav || !(r.sav.pkLoom > 0) ? x : [x, npPkL(m, r.sav.pkLoom)]; }}];
  if (!R.money) return one ? C : [...C, {k: 'pl', h: 'Per loom', s: air ? 'CFM over 24 hours' : 'picks a day', hide: true, v: (r) => r.sav ? r.sav.pkLoom : null, t: pk((s) => s.pkLoom)}];
  C.push({k: 'rs', h: air ? 'Excess air cost' : 'Worth', s: `₹ ${a}`, v: (r) => r.sav ? r.sav.pk === 0 ? 0 : r.sav.rs : null, t: (r) => npSavCell(r.sav, own, {one, m, wait: R.wait, why: npRowWhy(m, r)})});
  if (!one) C.push({k: 'rl', h: 'Per loom', s: '₹ a day', hide: true, v: (r) => r.sav ? r.sav.pk === 0 ? 0 : r.sav.loom : null, t: (r) => r.sav && r.sav.pk === 0 ? 'none' : r.sav && ok(r.sav.loom) ? [npRs(r.sav.loom), npGTag(r.sav)] : npDash(R.wait ? null : r.sav ? npNoPr(m) : npRowWhy(m, r), R.wait)});
  return C;
}

// ================================================================ 4. The parts of a page
// A note; one longer than 280 characters has a short twin on a phone, as everywhere in the app
const npPara = (long, short) => !short || long.length <= 280 ? el('p', {class: 'ldn', text: long}) : [el('p', {class: 'ldn offph', text: long}), el('p', {class: 'ldn onph', text: short})];
const npGap = (n) => `${n[0]} Next: ${n[1]}`;   // [what is missing, the next step] (npWhyNone) in one line
const npLink = (t, a, cls = 'link') => el('button', {type: 'button', class: cls, text: t, onclick: () => npGo(a)});
const npSec = (cls, id, title, note, ...kids) => el('section', {class: 'ldc ' + cls, id: 's-' + id, 'aria-label': title}, el('div', {class: 'ldch'}, el('h2', {text: title}), note ? el('span', {class: 'ldn'}, note) : null), ...kids);
const npFact = (k, v, n, go) => el('div', {class: 'ldhf'}, el('dt', {text: k}), el('dd', {class: 'v'}, go ? el('button', {type: 'button', class: 'fl', onclick: typeof go === 'string' ? () => npGo(go) : go}, v) : v), n ? el('dd', {}, n) : null);
const npQW = (q) => `${npQN(q.hg)}${npWd() === 'both widths' ? ` ${q.w} cm` : ''}`;   // a quality named on its own, where both widths are in view: the same name can be on each
const npSentence = (t) => t.charAt(0).toUpperCase() + t.slice(1), npLoomQ = (o) => `Loom ${o.l} (${o.hg === 'Unassigned' ? 'no head group' : o.hg})`;
// The date chip of the header is the app's own (#day): picking a day here shows the whole app as it stood then
function npDay() {
  const d = $('#day'); if (!d || d.options.length < 2) return el('span', {class: 'chip day', text: `Latest · ${dfmt(D.latest)}`});
  return el('select', {class: 'chip day', 'aria-label': 'View date', title: 'Show the app as it stood on an earlier day', onchange: (e) => { d.value = e.target.value; d.dispatchEvent(new Event('change')); }}, [...d.options].map((o) => el('option', {value: o.value, text: o.textContent, selected: o.value === VIEW ? true : null})));
}
// What the line under every tab's title says: the day, the history, a plant shut, data that is old
function npAsof() {
  const age = D.latest && !VIEW ? ageDays(D.latest) : 0, shut = cqShutOn(D, D.latest);
  return el('div', {class: 'ldhn npasof'}, VIEW ? [el('span', {text: `Viewing ${dfmt(D.latest)} as it stood that day. `}), el('button', {type: 'button', class: 'fl', text: 'Back to latest', onclick: () => setView('')})] : `Latest complete day ${dfmt(D.latest)}`,
    shut.length ? ` · plant shut in shift ${shut.join(' and ')}, a half day` : null, age > 2 ? el('b', {class: 'warn', text: ` · Latest loom day is ${age} days old: the plant's files may be missing or the daily run may have stopped.`}) : null);
}
// The five pages, one tap from each other: until the menu has them (round MB13) this row is the way to Money and Fix
const NP_NAV = [['daily', 'Daily Brief'], ['today', 'Today'], ['floor-weft', 'Floor'], ['qualities', 'Qualities'], ['money', 'Money'], ['fix', 'Fix']];
const npNavBar = () => { const p = npPage(), on = p === 'q' ? 'qualities' : p; return el('nav', {class: 'npnav', 'aria-label': 'New pages'}, NP_NAV.filter(([t]) => tabAllowed(t)).map(([t, n]) => el('button', {type: 'button', 'data-np': t, 'aria-current': npPage(t) === on ? 'page' : null, text: t === 'money' ? npMoney() : n, onclick: () => npGo(t)}))); };
// The header band, the loom dashboard's own. o: {h, sub, small, hint, facts, time, crumb}
function npHead(o) {
  const ib = (ic, name, fn) => el('button', {type: 'button', class: 'icon-btn', 'aria-label': name, title: name, onclick: fn}, icon(ic, 22));
  return el('header', {class: 'ldhd'}, el('div', {class: 'ldhin'},
    el('div', {class: 'ldtop'}, el('div', {class: 'ldtopl'}, npBackBtn(), npDay()), el('div', {class: 'ldtopr'}, npPerBar(), el('span', {class: 'hdic'}, ib('sun', 'Light or dark', () => setTheme(isDark() ? 'light' : 'dark', true)), ib('help', 'Guide', () => openGuide())))), npNavBar(),
    el('div', {class: 'ldid'}, el('div', {class: 'hd ldt'}, el('h1', {text: o.h}), o.sub ? el('div', {class: 'ldq'}, o.sub, o.small ? el('small', {text: ' ' + o.small}) : null) : null, o.hint ? el('div', {class: 'ldhn', text: o.hint}) : null, npAsof()),
      o.facts && o.facts.some(Boolean) ? el('dl', {class: 'ldfacts'}, o.facts) : null), o.time || null));
}
const npNoBeam = (ds, all) => `No beam balance file for ${ds.length > 4 ? (all ? `any of these ${ds.length} days` : `${ds.length} of these days`) : ds.map(dfmt).join(', ')}`;
// Where the 24 hours went over the period; the small figure: the last day alone, or for one day the 7 days before
function npTime(P, keep) {
  const of = (R) => { const S = stopSum(R), t = STOP_PARTS.reduce((a, k) => a + S[k], 0); return t > 0 ? {S, t} : null; }, X = of(pageStops(D, P).filter((r) => npStopIn(r, keep))), title = `Where the 24 hours went, ${npWhen(P)}`;
  if (!X) return el('section', {class: 'ldtime', id: 's-t24', 'aria-label': 'Where the 24 hours went'}, el('div', {class: 'ldth'}, el('h2', {text: title})), el('div', {class: 'ldhn', text: 'No loom record for these days, so nothing to split. Next: pick another period above.'}));
  const one = P.days.length === 1, pr = one ? npPrior(P, keep) : null, alt = pr ? of(stopDays(D, pr.days).filter((r) => npStopIn(r, keep))) : one ? null : of(stopDays(D, [D.latest]).filter((r) => npStopIn(r, keep))), lab = one ? (pr ? (/^\d/.test(pr.txt) ? 'over ' : '') + pr.txt : '') : `on ${dfmt(D.latest)}`, B = beamHours(D), nb = P.days.filter((d) => !B.ok || !B.days.includes(d)), noB = nb.length === P.days.length;
  const used = STOP_PARTS.filter((k) => (k !== 'ns' && k !== 'miss' && !(k === 'beam' && noB)) || X.S[k] > 0.5), pc = (Y, k) => 100 * Y.S[k] / Y.t, to = {run: 'eff', weft: 'weft', warp: 'warp', beam: 'beam', other: 'eff', off: 'eff', ns: 'eff', miss: 'eff'};
  return el('section', {class: 'ldtime', id: 's-t24', 'aria-label': 'Where the 24 hours went'}, el('div', {class: 'ldth'}, el('h2', {text: title}), alt ? el('span', {class: 'ldhn', text: `Small figure: ${one ? lab : dfmt(D.latest) + ' alone'}`}) : null),
    el('div', {class: 'ldbar', role: 'img', 'aria-label': used.map((k) => `${LD_NAME[k]} ${f1(pc(X, k))}%`).join(', ')}, used.map((k) => el('span', {style: `flex:${Math.max(0.01, pc(X, k))} 1 0;background:${LD_COL[k]}`}))),
    el('div', {class: 'ldparts'}, used.map((k) => el('div', {class: 'ldp', 'data-k': k}, el('button', {type: 'button', class: 'n', onclick: () => npGo('floor-' + to[k])}, el('i', {style: `background:${LD_COL[k]}`}), LD_NAME[k]), el('span', {class: 'v'}, f1(pc(X, k)), el('small', {text: '%'})), alt ? el('span', {class: 'a', text: `${f1(pc(alt, k))}% ${lab}`}) : null))),
    el('div', {class: 'ldhn', text: 'Running is of all 24 hours. Efficiency leaves out the hours powered down, so it is higher.'}),
    nb.length ? el('div', {class: 'ldhn', text: `${npNoBeam(nb, noB)}, so a beam stop on ${nb.length === 1 ? 'that day' : 'those days'} sits inside warp stops, other stops and powered down. Next: ${beamSave()}.`}) : null);
}
// The two bars that stay in sight: the loom width, and the page's sections with "All analysis" first
function npBars(secs, width, extra) {
  const wb = width ? el('div', {class: 'segmented', role: 'group', 'aria-label': 'Loom width'}, [['190', '190 cm'], ['280', '280 cm'], ['all', 'Both widths']].map(([w, t]) => el('button', {type: 'button', 'data-w': w, 'aria-pressed': W === w ? 'true' : 'false', text: t, onclick: () => { W = w; vcSet('w2-width', w); npRe(`.mkbar [data-w="${w}"]`); }}))) : null;
  const go = (id) => { const e = document.getElementById('s-' + id); if (e) e.scrollIntoView({behavior: navReduced() ? 'auto' : 'smooth', block: 'start'}); };
  return el('div', {class: 'wbar mkbar'}, wb, extra ? el('div', {class: 'mkx'}, extra) : null, el('div', {class: 'jump'}, el('div', {class: 'jgroups'}, [['deep', npDeepT()], ...secs].map(([id, t]) => el('button', {type: 'button', 'data-jump': id, class: id === 'deep' ? 'dj' : null, text: t, onclick: () => go(id)})))));
}
// One line and the next step: next is words, or [words, address]; by: what the line rests on, small (the costing basis)
const npVerdict = (t, next, by, tag) => el('section', {class: 'ldc ldv', id: 's-line', 'aria-label': 'In one line'}, el('p', {class: 't'}, t, tag || null, by ? el('small', {class: 'ldn', text: by}) : null), el('p', {class: 'x'}, el('b', {text: 'Next: '}), ...[].concat(next)));

// ---------------------------------------------------------------- Tiles
const NP_TILE = {picks: {n: 'Picks', f: (v) => pn(v / 1e5, 2), u: 'lakh a day', go: 'qualities'}, beam: {n: 'Beam changes', f: f1, u: npUnit('beam'), go: 'floor-beam'}};
// on: the measure picked; go: what a tap does ({m → address or function}). X (MB8): the tiles that are not the floor's own: {of: {m → {n, f, u, up, v (its figure), b (before), w (the days of its small line), big (its figure, drawn), d (its change in words), why (no figure: why, and the next step), say (more words)}},
// follow: what follows the figure picked}
function npTiles(ms, P, keep, on, go, X = {of: {}}) {
  const K = npMemo(`k|${P.k}|${npKey(keep)}`, () => npKpi(P, keep)), pr = npPrior(P, keep), B = pr ? npMemo(`k|before ${P.k}|${npKey(keep)}`, () => npKpi(pr, keep)) : null;
  if (!K) return null;
  const p0 = npPage(), half = !!B && P.k === '1' && cqDayWt(D, P.T) === 0.5;   // one shift shut: an amount of the day is held to half the average day before it, as on Actions (MB5)
  const tile = (m) => {
    const Z = X.of[m], M = Z || NP_TILE[m] || {n: NP_MS[m], f: (v) => npFmt(m, v), u: npUnit(m)}, v = Z ? Z.v : K[m], hv = half && !!NP_TILE[m], b = Z ? Z.b : !B ? null : hv && ok(B[m]) ? B[m] / 2 : B[m], d = ok(v) && ok(b) ? v - b : null, dt = d == null ? null : Z && Z.d ? Z.d(Math.abs(d)) : m === 'eff' ? `${f1(Math.abs(d))} pts` : M.f(Math.abs(d)), same = d != null && chgNone(dt), good = d == null || same ? null : m === 'beam' ? null : (d > 0) === (Z ? Z.up : npUp(m));
    const pfT = Z ? Z.say || '' : m === 'picks' ? npPf(P, keep) : '', W0 = Z ? Z.w : npDaily(P, keep, m), last = pr && P.k !== '1' ? W0.slice(-1)[0] : null, a = go(m);
    return el('button', {type: 'button', class: 'ldtile', 'data-m': m, title: typeof a === 'string' && !on ? `Open ${a === 'qualities' ? 'Qualities' : `Floor on ${low(M.n)}`}` : `Show the ${X.follow ? 'days' : p0 === 'q' ? 'looms' : 'qualities and looms'} on ${low(M.n)}`, 'aria-pressed': on === m ? 'true' : 'false', onclick: typeof a === 'string' ? () => npGo(a) : a},
      el('span', {class: 'n'}, M.n, Z && Z.tag || null), el('span', {class: 'r'}, el('span', {class: 'v'}, ok(v) ? Z && Z.big ? Z.big(v) : M.f(v) : '—'), d == null ? null : el('span', {class: 'dl' + (same || good == null ? ' same' : good ? '' : ' bad'), text: same ? 'no change' : `${d > 0 ? '+' : '−'}${dt}`})),
      npSpark(W0, good), el('span', {class: 'ldn', text: `${M.u}${ok(b) ? ` · ${hv ? 'half the average ' : ''}before ${M.f(b)}${Z && Z.bs || ''}` : ''}${ok(last) ? ` · on ${dfmt(D.latest)} ${M.f(last)}` : ''}${pfT ? ' · ' + pfT : ''}${m === 'air' && !Z && ok(v) && K.nr ? ` · ${npUnitN(K.nr, 'loom-days')} with no CFM reading ${K.nr === 1 ? 'counts' : 'count'} as 0 in it` : ''}${ok(v) ? '' : Z ? ` · ${Z.why}` : m === 'beam' ? ` · no beam balance file. Next: ${on === m ? 'see the line above' : 'tap for what to do'}` : ' · no figure. Next: pick another period above'}`}));
  };
  return el('div', {class: 'ldtw', id: 's-tiles'}, el('section', {class: 'ldtiles n' + ms.length, 'aria-label': 'Figures'}, ms.map(tile)),
    el('div', {class: 'ldlinks'}, el('span', {class: 'ldn', text: `${npSentence(npSpan(P))}${pr ? `, against ${pr.txt}` : ''}, ${npWd()}, as run.${pr ? '' : ` ${Object.values(X.of).some((z) => ok(z.b)) ? npNoPrior(P).replace('No change shown', 'Where no change is shown') : npNoPrior(P)}`}${on ? ` ${X.follow || 'The tables follow'} the figure you pick.` : ''}`})));
}
// The days of one figure (MB8; the loom dashboard's own chart, for the whole unit or a quality): a point a day, red when it is worse than the dashed line, and under it the hours stopped. A tap picks the day.
// o: {name, days, v, f (a figure in words), ax (on the axis), ref, bad ((v, day) → worse), half (day → one shift was shut), sel, pick (d → …), stops: [stopSum of the day, or null], none (no figure at all: why, and the next step)}
let NPCX = null;   // where a phone's chart was scrolled to, kept over a redraw; it starts at the latest day
function npChart(o) {
  const n = o.days.length, k = o.v.filter(ok), all = ok(o.ref) ? k.concat(o.ref) : k; if (!k.length) return el('p', {class: 'empty', text: o.none});
  const a = Math.min(...all), b = Math.max(...all), pad = (b - a) * 0.1 || Math.abs(b) * 0.05 || 1, lo = a >= 0 ? Math.max(0, a - pad) : a - pad, hi = b + pad, Y = (x) => 100 * (x - lo) / (hi - lo), ax = o.ax || o.f;
  const PT = STOP_PARTS.filter((c) => c !== 'run' && c !== 'miss'), hrs = (S) => S ? PT.reduce((t, c) => t + S[c], 0) / 60 : null, top = Math.max(10, ...o.stops.map(hrs).filter(ok)), st = [10, 20, 50, 100, 200, 500].find((x) => top / x <= 6) || 1000, sm = Math.ceil(top / st) * st, every = n > 31 ? Math.ceil(n / 20) : 1, used = PT.filter((c) => o.stops.some((S) => S && S[c] > 0.5));
  const cols = o.days.map((d, i) => { const S = o.stops[i], h = hrs(S), v = o.v[i], on = d === o.sel, t = `${dfmt(d)}: ${low(o.name)} ${ok(v) ? o.f(v) : 'not known'}${o.half && o.half(d) ? ', a half day: one shift shut' : ''}${h == null ? '' : `, ${f0(h)} hours stopped, ${npLms()} together`}`;
    return el('button', {type: 'button', class: 'ldd' + (on ? ' on' : ''), 'data-d': d, 'aria-pressed': on ? 'true' : 'false', 'aria-label': t, title: t, onclick: () => o.pick(d)},
      el('span', {class: 'pt'}, ok(v) ? el('i', {class: o.bad(v, d) ? 'bad' : '', style: `bottom:${Y(v).toFixed(1)}%`}) : null),
      el('span', {class: 'st'}, S ? PT.slice().reverse().map((c) => S[c] > 0.5 ? el('i', {style: `height:${(100 * S[c] / 60 / sm).toFixed(1)}%;background:${LD_COL[c]}`}) : null) : null),
      el('span', {class: 'dt', text: i % every === 0 || on ? String(+d.slice(8)) : ''})); });
  const line = svgEl('svg', {viewBox: `0 0 ${n} 100`, preserveAspectRatio: 'none', 'aria-hidden': 'true', class: 'ldsv'}), yy = (x) => (100 - Y(x)).toFixed(2), path = (d, w) => line.append(svgEl('path', {d, fill: 'none', 'vector-effect': 'non-scaling-stroke', style: w}));
  if (ok(o.ref)) path(`M0 ${yy(o.ref)}L${n} ${yy(o.ref)}`, 'stroke:var(--muted);stroke-width:1.4;stroke-dasharray:6 4'); path(ldPath(o.v, (i) => i + 0.5, yy), 'stroke:var(--accent);stroke-width:2.8;stroke-linejoin:round');
  const box = el('div', {class: 'ldscroll', tabindex: n > 7 && narrowW() ? 0 : null, onscroll: (e) => { if (e.target.isConnected) NPCX = e.target.scrollLeft; }}, el('div', {class: 'ldcols' + (n > 7 ? ' many' : ''), style: `--n:${n}`}, cols, line, el('span', {class: 'ldbase', 'aria-hidden': 'true'})));
  requestAnimationFrame(() => { box.scrollLeft = NPCX == null ? box.scrollWidth : NPCX; });
  return el('div', {class: 'npch'}, el('div', {class: 'ldplot'}, el('div', {class: 'ldax', 'aria-hidden': 'true'}, el('span', {style: 'top:24px', text: ax(hi)}), el('span', {style: 'top:176px', text: ax(lo)}), el('span', {style: 'top:222px', text: `${f0(sm)} h`}), el('span', {style: 'top:330px', text: '0'})), box),
    used.length ? el('div', {class: 'ldkey'}, el('b', {text: `Hours stopped, ${npLms()}:`}), used.map((c) => el('span', {}, el('i', {style: `background:${LD_COL[c]}`}), LD_NAME[c]))) : null);
}
// Bars of rupees or picks under each other, the last one their total: what a figure is made of. rows: [{n, s (small, under the name), v, t (in words), col, go, tot}]
function npParts(rows) {
  const mx = Math.max(...rows.map((r) => Math.abs(r.v)), 1);
  return el('div', {class: 'npwf'}, rows.flatMap((r) => [el('span', {class: r.tot ? 'tot' : ''}, r.go ? el('button', {type: 'button', class: 'lk', text: r.n, onclick: r.go}) : r.n, r.s ? el('small', {}, r.s) : null), el('span', {class: 'b' + (r.tot ? ' tot' : ''), 'aria-hidden': 'true'}, el('i', {style: `width:${(100 * Math.abs(r.v) / mx).toFixed(1)}%;background:${r.col}`})), el('span', {class: 'v' + (r.tot ? ' tot' : '')}, r.t)]));
}
// Bars beside a name, the longest first or in the order given: the loom dashboard's list. rows: [{n (words or a node), s, v, t, ref, bad, me, x (a last column)}]
function npRank(rows, heads, o = {}) {
  const mx = Math.max(...rows.flatMap((r) => [r.v, r.ref]).filter(ok), 1e-9) * 1.02, pc = (v) => (100 * Math.max(0, v) / mx).toFixed(1) + '%';
  return el('div', {class: 'npr'}, el('div', {class: 'ldr hd', 'aria-hidden': 'true'}, el('span', {text: heads[0]}), el('span'), el('span', {text: heads[1]})),
    el('ul', {class: 'ldrl'}, rows.map((r) => el('li', {class: 'ldr' + (r.me ? ' me' : '')}, el('span', {class: 'q'}, r.n, r.s ? el('small', {}, r.s) : null), el('span', {class: 'b', title: r.tip || null}, el('i', {class: r.bad ? 'bad' : null, style: `width:${pc(r.v)}`}), ok(r.ref) ? el('u', {style: `left:${pc(r.ref)}`}) : null), el('b', {class: 'v' + (r.bad ? ' bad' : ''), text: r.t})))));
}
function npSpark(v, good) {
  const s = svgEl('svg', {viewBox: '0 0 100 34', preserveAspectRatio: 'none', class: 'ldl', 'aria-hidden': 'true'}), k = v.filter(ok); if (k.length < 2) return s;
  const a = Math.min(...k), b = Math.max(...k), g = (b - a) * 0.1 || 1, Y = (x) => (34 * (1 - (x - a + g) / (b - a + 2 * g))).toFixed(2), X = (i) => (100 * i / Math.max(1, v.length - 1)).toFixed(2);
  s.append(svgEl('path', {d: ldPath(v, X, Y), fill: 'none', 'vector-effect': 'non-scaling-stroke', style: `stroke:var(--${good == null ? 'muted' : good ? 'good' : 'bad'});stroke-width:2.2;stroke-linejoin:round;stroke-linecap:round`}));
  return s;
}

// ---------------------------------------------------------------- The days of a figure and the day picked, beside each other (Today: MB8; Floor: MB9)
// One day as a period; the days a page's chart draws (the period's own; the 14 up to it for one day, the last 14 since each loom's own changeover); the day whose card is open: the one tapped, for as long as the page, its
// period and the date chip stay, else the last day
let NP_DAY = null;
const npOne = (d) => ({k: '1', T: d, days: [d], w: 1, each: false}), npChDays = (P) => P.each || P.days.length < 2 ? npLast14(P) : P.days, npDayKey = (P) => `${npPage()}|${D.latest}|${P.k}|${P.days.length}|${P.days[0]}`;
const npDaySel = (ds, P) => { const l = P.days[P.days.length - 1]; return NP_DAY && NP_DAY.k === npDayKey(P) && ds.includes(NP_DAY.d) ? NP_DAY.d : ds.includes(l) ? l : ds[ds.length - 1]; };
const npPickDay = (d, P) => { NP_DAY = {k: npDayKey(P), d}; npRe(`.ldd[data-d="${d}"]`); }, npStopsOf = (ds, keep) => { const U = stopDays(D, ds).filter((r) => npStopIn(r, keep)); return ds.map((d) => { const R = U.filter((r) => r.d === d); return R.length ? stopSum(R) : null; }); };
// The card of the day picked, under its name
function npDayCard(d, body) {
  const wk = new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', {weekday: 'short', timeZone: 'UTC'}), sh = cqShutOn(D, d);
  return npSec('ldday', 'day', `${wk} ${dfmt(d)}`, null, sh.length ? el('span', {class: 'ldn', text: `The plant was shut in shift ${sh.join(' and ')}, so this is a half day.`}) : null, ...body);
}
const npDayRows = (m, d, keep) => npMemo(`day|${m}|${d}|${npKey(keep)}|${CQB}`, () => npRows0(m, npOne(d), keep));
// The looms of a day that the figure could not be held to its benchmark on (r.sav null): counted with why, and never read as fine
const npNoJudge = (m, r) => r.gone ? 'with no reading' : r.low ? `that ran under ${CQ_MIN_H} hours` : !ok(r.v) ? `with no ${NP_FG[m]} figure in the loom files` : r.hg === 'Unassigned' ? 'with no head group' : !ok(r.b) ? 'with no benchmark yet' : npBr(m) ? `with no ${m} minutes outside a changeover in the loom files` : m === 'air' ? 'with no CFM reading outside a changeover' : 'with no picks or minutes outside a changeover in the loom files';
function npDayLeft(m, X) {
  const by = new Map(); for (const r of X) { const k = npNoJudge(m, r); if (!by.has(k)) by.set(k, new Set()); by.get(k).add(r.l); }
  return `Not judged: ${[...by].map(([k, S]) => `${npUnitN(S.size, 'looms')} ${k}`).join(', ')}.`;
}
// What a figure cost on that day over all the looms, by the savings rule, and the looms that lost most to it; the plant: picks (air: CFM), no rupees. Beams: the looms that stood longest for one
function npDayLooms(m, d, keep) {
  const R = npDayRows(m, d, keep), S = R.T && R.T.all, M = R.money, air = m === 'air', what = low(NP_MS[m]), ref = m === 'eff' ? 'line' : 'benchmark', gap = (t) => [el('p', {class: 'empty', text: t})];
  if (!R.looms.length || npNoData(R)) return gap(npNoData(R) ? `${npNoBeam([d])}, so the hours stood for a beam are not known. Next: ${beamSave()}.` : `No loom ran on ${dfmt(d)}, ${npWd()}. Next: tap another day.`);
  const link = npPage() === 'floor' ? null : npLink(`Open Floor on ${what} ›`, 'floor-' + m), row = (r, L, s, v, t) => ({n: loomLink(r.l, d, `Loom ${r.l}`, {looms: L.map((x) => x.l)}, {beside: true}), s: [`${npQN(r.hg)} · ${s}`, M && !air && r.sav && ok(r.sav.rs) ? npGTag(r.sav) : null], v, t});
  if (m === 'beam') {
    const L = R.looms.filter((r) => r.v > 0).sort((a, b) => b.v - a.v), X = L.slice(0, 8); if (!L.length) return gap('No loom stood for a beam that day. Next: tap another day or another figure.');
    return [el('p', {class: 'svl'}, el('b', {text: `${f1(R.beam.v)} loom-h`}), ` stood for a beam, over ${npUnitN(new Set(L.map((r) => r.l)).size, 'looms')}`), npRank(X.map((r) => row(r, L, `${r.w} cm`, r.v, npHrT(r.v))), ['Loom', 'Hours']), L.length > 8 ? el('span', {class: 'ldn', text: `${L.length - 8} more: ${f1(L.slice(8).reduce((a, r) => a + r.v, 0))} loom-h.`}) : null, link];
  }
  const L = R.looms.filter((r) => r.sav && r.sav.pk > 0).sort((a, b) => (M ? (b.sav.rs || 0) - (a.sav.rs || 0) : 0) || b.sav.pk - a.sav.pk), X = L.slice(0, 5);
  const no = R.looms.filter((r) => !r.sav), J = R.looms.length - no.length, np = M && S && ok(S.rs) ? new Set(L.filter((r) => !ok(r.sav.rs)).map((r) => r.l)).size : 0;
  const left = [no.length && J ? `${npDayLeft(m, no)} Next: ${npPage() === 'floor' ? 'see By loom, further down' : 'open Floor for each'}.` : null, np ? `${npUnitN(np, 'looms')} lost picks with no price, in no rupee here. ${NP_COV}` : null].filter(Boolean).map((t) => el('span', {class: 'ldn', text: t}));
  if (!L.length) return [...gap(!J ? npSv(m) && no.every((r) => ok(r.v) && !r.low && !r.gone && ok(r.b)) ? npGap(npNoMin(m)) : `${npDayLeft(m, no)} Next: ${no.every((r) => ok(r.v) && !r.low && r.hg !== 'Unassigned' && !ok(r.b)) ? 'look again in a few days, or pick another figure' : 'tap another day or another figure'}.` : `No loom${no.length ? ' that could be judged' : ''} was ${npUp(m) ? 'under' : 'over'} its ${ref} that day, by any amount. Next: tap another day or another figure.`), ...left];
  const lm = npUnitN(Math.round(S.base.looms), 'running looms'), small = (T) => el('small', {text: T.filter(Boolean).join(' · ')});
  return [el('p', {class: 'svl'}, M ? [el('b', {text: ok(S.rs) ? npRs(S.rs) : R.wait ? '…' : '—'}), ...(ok(S.rs) ? [` that day over ${lm} `, npGTag(S), small([...npSavL(S, npOwn()), `${npRs(S.loom)} a loom`, npCov(S, m)])] : [R.wait ? ' the fabric masters are loading. Next: if this stays, press Refresh (the round arrow).' : air ? ` ${npNoPr(m)[0].replace(/^No/, 'no')} Next: ${npNoPr(m)[1]}` : ` no price for the looms that lost. ${NP_COV}`])]
    : [el('b', {text: air ? `${npSvT(m, S.pk)} CFM` : `${lostPk(S.pk)} picks`}), ` ${air ? 'over the benchmark, an average of 24 hours,' : 'lost'} over ${lm} `, small([`${npSvT(m, S.pkLoom)}${air ? ' CFM' : ''} a loom`])]),
    el('span', {class: 'ldn sub', text: `The looms that ${air ? 'drew most air over their benchmark' : `lost most to ${what}, against the ${ref}`}, ${npBasis()}`}),
    npRank(X.map((r) => row(r, L, `${npFmt(m, r.v)}${NP_US[m] || ''}${ok(r.b) ? ` against ${npFmt(m, r.b)}` : ''}`, M ? r.sav.rs || 0 : r.sav.pk, M ? (ok(r.sav.rs) ? r.sav.rs < 0.5 ? 'under 1' : f0(r.sav.rs) : R.wait ? '…' : air ? 'no rate' : 'no price') : npSvT(m, r.sav.pk))), ['Loom', M ? '₹ that day' : air ? 'Over benchmark, CFM' : 'Picks lost']), ...left, link];
}

// ---------------------------------------------------------------- A table with the one filter bar: find, quality, width, warp type, weft yarn, grade, only what is losing, group by quality, sort
const NPF = new Map(), NPT = new Map();   // key → the filters picked (for the visit) · key → the table as last drawn
const npF = (k) => { if (!NPF.has(k)) NPF.set(k, {find: '', q: [], w: [], wt: [], y: [], g: [], lose: false, grp: false, all: false, full: false}); return NPF.get(k); };
// The sort of a table is kept with the email, as every Sorting basis (its filters are for the visit); one kept on a column this table does not have falls back to its own
const npSrt = (o) => { const s = NPS.sort[o.key]; return Array.isArray(s) && o.cols.some((c) => c.v && c.k === s[0]) ? s : o.sort || []; }, npSrtSet = (o, c, d, sel) => { NPS.sort[o.key] = [c, d]; npSave(); npSet(o.key, () => {}, sel); };
const NP_FACET = [['q', 'Quality', (r) => npQN(r.hg)], ['w', 'Width', (r) => r.w], ['wt', 'Warp type', (r) => r.wt || null], ['y', 'Weft yarn', (r) => r.y || null], ['g', 'Grade', (r) => r.g || null]];
const npFacetT = (k, v) => k === 'w' ? `${v} cm` : k === 'g' ? `Grade ${v}` : v;
const npFacets = (o) => NP_FACET.filter(([k]) => !o.facets || o.facets.includes(k)).map(([k, n, f]) => ({k, n, f, v: [...new Set(o.rows.map(f).filter((x) => x != null))].sort((a, b) => a === 'Not known' ? 1 : b === 'Not known' ? -1 : String(a).localeCompare(String(b)))})).filter((x) => x.v.length > 1);
// The rows left by the filters, in the order picked; a row with no figure to sort by stays last either way, the most picks lost first among those (a quality with no price)
function npTRows(o) {
  const f = npF(o.key), fa = npFacets(o), s = f.find.trim().toLowerCase(), st = npSrt(o), c = o.cols.find((x) => x.k === st[0] && x.v);
  const R = o.rows.filter((r) => fa.every((x) => !f[x.k].length || f[x.k].includes(x.f(r))) && (!f.lose || !o.lose || o.lose(r)) && (!s || (/^\d+$/.test(s) && r.l != null ? r.l === +s || npQN(r.hg).toLowerCase().includes(s) : `${r.l != null ? `loom ${r.l} ` : ''}${npQN(r.hg)}`.toLowerCase().includes(s))));
  const p = o.cols.find((x) => x.k === 'pk' && x.v), pk = (r) => p && p.v(r) != null ? p.v(r) : -1;
  return c ? R.sort((a, b) => { const x = c.v(a), y = c.v(b); if (x == null || y == null) return x == null && y == null ? pk(b) - pk(a) : x == null ? 1 : -1; return (x < y ? -1 : x > y ? 1 : 0) * (st[1] === 'asc' ? 1 : -1); }) : R;
}
const npNAct = (o) => { const f = npF(o.key); return ['q', 'w', 'wt', 'y', 'g'].reduce((a, k) => a + f[k].length, 0) + (f.lose ? 1 : 0) + (f.find ? 1 : 0) + (f.grp ? 1 : 0); };
// What the rows of a table are, counted: a loom that ran two qualities in the period has a row for each, so the rows are said beside the looms
const npRowsN = (R, u) => u === 'looms' && new Set(R.map((r) => r.l)).size < R.length ? `${f0(R.length)} rows (${npUnitN(new Set(R.map((r) => r.l)).size, 'looms')})` : npUnitN(R.length, u);
const npUnitN = (n, u) => `${f0(n)} ${n === 1 ? u.replace(/ies$/, 'y').replace(/s$/, '') : u}`;
// Change the filters of one table and draw that table alone; the focus stays on the control used
function npSet(k, fn, sel) {
  fn(npF(k)); const o = NPT.get(k); if (!o) return; const sh = document.querySelector('dialog.npsheet[open]');
  for (const box of document.querySelectorAll(`#main [data-dt="${k}"]`)) box.replaceWith(npTable(o));
  if (sh) npSheetDraw(o); const root = sh || document.querySelector(`#main [data-dt="${k}"]`), e = root && ((sel && root.querySelector(sel)) || (sel ? root.querySelector('.fcnt button, .fbar select') : null)); if (e) e.focus({preventScroll: true});
}
// The controls themselves: in a row on a laptop, one under another in the phone's sheet
function npCtl(o, sheet) {
  const f = npF(o.key), k = o.key, id = (x) => `[data-f="${x}"]`, find = el('label', {class: 'search ffind'}, icon('search', 16), el('input', {type: 'search', 'data-f': 'find', placeholder: o.find || 'Find a loom or quality', 'aria-label': o.find || 'Find a loom or quality', autocomplete: 'off', value: f.find || null}));
  const inp = find.querySelector('input'); inp.addEventListener('input', () => { const at = inp.selectionStart; npSet(k, (x) => { x.find = inp.value; }, id('find')); const n = document.activeElement; if (n && n.dataset && n.dataset.f === 'find') { try { n.setSelectionRange(at, at); } catch (e) {} } });
  const srt = npSrt(o), sorts = o.cols.filter((c) => c.v);
  return [find, ...npFacets(o).map((x) => el('select', {class: 'chip' + (f[x.k].length ? ' set' : ''), 'data-f': x.k, 'aria-label': x.n, onchange: (e) => { const v = x.v[+e.target.value]; if (e.target.value !== '') npSet(k, (z) => { z[x.k] = [...z[x.k], v]; }, id(x.k)); }}, el('option', {value: '', text: x.n}), x.v.map((v, i) => f[x.k].includes(v) ? null : el('option', {value: String(i), text: npFacetT(x.k, v)})))),
    o.lose ? el('button', {type: 'button', class: 'chip', 'data-f': 'lose', 'aria-pressed': f.lose ? 'true' : 'false', text: o.loseT || 'Only what is losing', onclick: () => npSet(k, (x) => { x.lose = !x.lose; }, id('lose'))}) : null,
    o.group ? el('button', {type: 'button', class: 'chip', 'data-f': 'grp', 'aria-pressed': f.grp ? 'true' : 'false', text: 'Group by quality', onclick: () => npSet(k, (x) => { x.grp = !x.grp; }, id('grp'))}) : null,
    sheet ? el('label', {class: 'pick'}, el('span', {class: 'ldn', text: 'Sort by'}), el('select', {class: 'chip', 'data-f': 'sort', 'aria-label': 'Sort by', onchange: (e) => npSrtSet(o, e.target.value, srt[1] || 'desc', id('sort'))}, sorts.map((c) => el('option', {value: c.k, text: c.s ? `${c.h}, ${c.s}` : c.h, selected: c.k === srt[0] ? true : null})))) : null,
    sheet ? el('button', {type: 'button', class: 'chip', 'data-f': 'dir', text: srt[1] === 'asc' ? 'Lowest first' : 'Highest first', onclick: () => npSrtSet(o, srt[0], srt[1] === 'asc' ? 'desc' : 'asc', id('dir'))}) : null].filter(Boolean);
}
// o: {key, rows, cols: [{k, h (heading), s (its unit), v (what it sorts by), t (what it shows), left, hide (not on a phone)}], sort: [column, asc | desc], unit ('looms', 'qualities'), first (rows shown), lose (row → is it losing), group, tot (cells under the rows), row (row → a tap)}
function npTable(o) {
  NPT.set(o.key, o); const f = npF(o.key), k = o.key, R = npTRows(o), n0 = o.first || 8, G = f.grp && o.group ? [...R.reduce((m, r) => { const g = key(r.w, r.hg); if (!m.has(g)) m.set(g, []); m.get(g).push(r); return m; }, new Map()).values()] : null;
  let cut = R; if (!f.all && R.length > n0 + 2) { if (!G) cut = R.slice(0, n0); else { cut = []; for (const L of G) { if (cut.length >= n0) break; cut.push(...L); } } }
  const st = npSrt(o), act = npNAct(o), full = f.full, hide = (c) => c.hide && !full, S = new Set(cut);
  const chip = (t, fn) => el('button', {type: 'button', class: 'fchip', 'aria-label': `Remove ${t}`, onclick: () => npSet(k, fn, '.fbtn')}, t, el('span', {'aria-hidden': 'true', text: ' ×'}));
  const chips = [...npFacets(o).flatMap((x) => f[x.k].map((v) => chip(npFacetT(x.k, v), (z) => { z[x.k] = z[x.k].filter((y) => y !== v); }))), f.lose ? chip(o.loseT || 'Only what is losing', (z) => { z.lose = false; }) : null, f.find ? chip(`“${f.find}”`, (z) => { z.find = ''; }) : null].filter(Boolean);
  const reset = () => npSet(k, (z) => { Object.assign(z, {find: '', q: [], w: [], wt: [], y: [], g: [], lose: false, grp: false}); }, '.fbtn');
  const cell = (r, c, i) => { const x = c.t ? c.t(r) : c.v(r), y = x == null ? el('span', {class: 'ldn', text: '—'}) : x, cls = [c.c ? c.c(r) : '', hide(c) ? 'hideph' : '', c.left ? 'lf' : ''].filter(Boolean).join(' '); return i ? el('td', {class: cls || null}, y) : el('th', {scope: 'row', class: cls || null}, y); };
  const tr = (r) => el('tr', {class: o.row ? 'go' : null, onclick: o.row ? (e) => { if (!e.target.closest('button,a,select') && !String(window.getSelection ? window.getSelection() : '')) o.row(r); } : null}, o.cols.map((c, i) => cell(r, c, i)));
  const body = !R.length ? null : G ? G.flatMap((L) => { const X = L.filter((r) => S.has(r)); return X.length ? [el('tr', {class: 'band'}, el('th', {colspan: String(o.cols.length), scope: 'colgroup'}, npQN(L[0].hg), el('small', {text: ` · ${L[0].w} cm · ${npUnitN(L.length, o.unit)}`}))), ...X.map(tr)] : []; }) : cut.map(tr);
  const head = o.cols.map((c) => el('th', {scope: 'col', class: [hide(c) ? 'hideph' : '', c.left ? 'lf' : ''].filter(Boolean).join(' ') || null, 'aria-sort': st[0] === c.k ? (st[1] === 'asc' ? 'ascending' : 'descending') : null},
    c.v ? el('button', {type: 'button', class: 'srt', 'data-f': 's-' + c.k, onclick: () => npSrtSet(o, c.k, st[0] === c.k ? (st[1] === 'desc' ? 'asc' : 'desc') : c.left ? 'asc' : 'desc', `[data-f="s-${c.k}"]`)}, c.h, st[0] === c.k ? (st[1] === 'asc' ? ' ▴' : ' ▾') : '') : c.h, c.s ? el('small', {text: c.s}) : null));
  return el('div', {class: 'dt', 'data-dt': k}, el('div', {class: 'fbar'}, npCtl(o)),
    el('div', {class: 'fcnt'}, el('button', {type: 'button', class: 'chip fbtn', text: `Filter and sort${act ? ` (${act})` : ''}`, onclick: () => npSheet(k)}), el('span', {class: 'ldn', 'aria-live': 'polite', text: R.length === o.rows.length ? npRowsN(R, o.unit) : `${f0(R.length)} of ${npRowsN(o.rows, o.unit)}`}), ...chips, chips.length ? el('button', {type: 'button', class: 'link', text: 'Clear all', onclick: reset}) : null),
    !R.length ? el('div', {class: 'fempty'}, 'Nothing left with these filters. ', el('button', {type: 'button', class: 'link', text: 'Next: clear them', onclick: reset}))
      : el('div', {class: 'tw'}, el('table', {class: 'ldtb ql' + (full ? ' full' : '')}, el('thead', {}, el('tr', {}, head)), el('tbody', {}, body, o.tot && R.length === o.rows.length ? el('tr', {class: 'tot'}, o.cols.map((c, i) => { const x = o.tot[c.k], cls = [hide(c) ? 'hideph' : '', c.left ? 'lf' : ''].filter(Boolean).join(' ') || null; return i ? el('td', {class: cls}, x == null ? '' : x) : el('th', {scope: 'row', class: cls}, x == null ? '' : x); })) : null))),
    R.length > cut.length || f.all && R.length > n0 + 2 ? el('button', {type: 'button', class: 'link', 'data-f': 'all', text: f.all ? 'Show fewer' : `Show all ${npRowsN(R, o.unit)}`, onclick: () => npSet(k, (z) => { z.all = !z.all; }, '[data-f="all"]')}) : null,
    o.cols.some((c) => c.hide) ? el('button', {type: 'button', class: 'link phonly', 'data-f': 'full', text: full ? 'Fewer columns' : 'Every column', onclick: () => npSet(k, (z) => { z.full = !z.full; }, '[data-f="full"]')}) : null);
}
// The phone's one "Filter and sort" button: the same controls in a sheet
let NPSH = null;
function npSheet(k) {
  const o = NPT.get(k); if (!o) return;
  if (!NPSH) { NPSH = el('dialog', {class: 'mdlg npsheet', 'aria-label': 'Filter and sort'}); NPSH.addEventListener('click', (e) => { if (e.target === NPSH) NPSH.close(); }); document.body.append(NPSH); }
  npSheetDraw(o); if (!NPSH.open) { NPSH.showModal(); NPSH.querySelector('h2').focus({preventScroll: true}); }   // the title, not the box: a phone would open its keyboard over the sheet
}
function npSheetDraw(o) {
  const R = npTRows(o);
  NPSH.replaceChildren(el('h2', {tabindex: '-1', text: 'Filter and sort'}), el('div', {class: 'fsh'}, npCtl(o, true)), el('p', {class: 'ldn', 'aria-live': 'polite', text: R.length === o.rows.length ? npRowsN(R, o.unit) : `${f0(R.length)} of ${npRowsN(o.rows, o.unit)}`}),
    el('div', {class: 'fcnt'}, el('button', {type: 'button', class: 'dx', text: 'Show them', onclick: () => NPSH.close()}), npNAct(o) ? el('button', {type: 'button', class: 'link', text: 'Clear all', onclick: () => npSet(o.key, (z) => { Object.assign(z, {find: '', q: [], w: [], wt: [], y: [], g: [], lose: false, grp: false}); })}) : null));
}

// ================================================================ 5. The tables every page starts with: by quality and by loom, one measure
const npPfTag = (r) => !r.pf || !r.pf.length ? null : pfTag(r.looms ? `plant figure, ${npUnitN(new Set(r.pf.map((x) => +x.loom)).size, 'looms')}` : null);   // MB2: its picks are in the row
// Running only: the hours taken out of a row (its beam stops and changeover shifts), and what could not be cleaned, beside its name (CQ2)
const npOut = (r) => { const o = r.out, h = o ? o.beam_h + o.chg_h : 0; return `${h >= 0.05 ? ` · ${f1(h)} h taken out` : ''}${cqNcTxt(o) ? ' · not cleaned' : ''}`; }, npOutTip = (r) => [cqOutTxt(r.out) ? `Taken out: ${cqOutTxt(r.out)}` : '', cqNcTxt(r.out)].filter(Boolean).join('; ') || null;
const npQCell = (r) => [el('button', {type: 'button', class: 'lk', text: npQN(r.hg), 'aria-label': `${npQN(r.hg)}, ${r.w} cm: open its page`, onclick: () => npGo(npQAddr(r.w, r.hg))}), el('small', {title: npOutTip(r), text: `${r.w} cm${r.n ? ` · ${npUnitN(r.n, 'looms')}` : ''}${npOut(r)}`}), npPfTag(r)].filter(Boolean);
// A loom opened from a table whose rows are all one quality on one width (a quality's own page; Floor's By loom filtered to one) steps through that table's looms, in the order
// they stand, as from every list of one head group (Round L1); null for any other table: then by loom number within the loom's own quality
function npListOf(k) {
  const o = NPT.get(k), R = o ? npTRows(o) : [], a = R[0]; if (!a || a.l == null || !R.every((r) => r.w === a.w && r.hg === a.hg)) return null;
  return {hg: a.hg, w: String(a.w), looms: [...new Set(R.map((r) => r.l))]};
}
const npLCell = (r) => [loomLink(r.l, D.latest, `Loom ${r.l}`, (b) => { const t = b.closest('[data-dt]'); return t ? npListOf(t.dataset.dt) : null; }, {beside: true}), el('small', {title: npOutTip(r), text: `${r.hg === 'Unassigned' ? 'no head group' : r.hg} · ${r.w} cm${npOut(r)}`}), r.since ? el('small', {text: r.since}) : null, npPfTag(r)].filter(Boolean);
const npValT = (m, r) => r.gone || (m !== 'beam' && !r.low && !ok(r.v)) ? npDash(npRowWhy(m, r)) : r.low ? el('span', {class: 'pill muted', title: `${cqLowTxt(r.h)}: no figure. Next: pick a longer period, or As run.`, text: `under ${CQ_MIN_H} h`}) : npFmt(m, r.v);
const npHrT = (v) => !(v > 0) ? 'none' : v < 0.05 ? 'under 0.1' : f1(v);
// One loom's days since its changeover: a column of the changeover periods alone, so the table can be sorted by it (WD3)
const npDaysCol = (R, one) => one && R.P.each ? [{k: 'sd', h: 'Days', s: 'since its changeover', hide: true, v: (r) => r.sd, t: (r) => f0(r.sd)}] : [];
function npCols(R, one, own) {
  const m = R.m, first = one ? {k: 'loom', h: 'Loom', left: true, v: (r) => r.l, t: npLCell} : {k: 'qual', h: 'Quality', left: true, v: (r) => npQN(r.hg).toLowerCase(), t: npQCell};
  if (m === 'beam') return [first, {k: 'v', h: 'Stood for a beam', s: one ? 'h a day' : 'loom-h a day', v: (r) => r.v, t: (r) => npHrT(r.v)}, {k: 'sh', h: 'Share', s: '% of its hours', v: (r) => pagePct(r.v, r.of), t: (r) => r.of > 0 ? npHrT(pagePct(r.v, r.of)) : '—'}, ...npDaysCol(R, one)];
  const C = [first, {k: 'v', h: NP_MS[m], s: npUnit(m), v: (r) => r.v, t: (r) => npValT(m, r), c: (r) => r.bad ? 'bad' : ''}, {k: 'b', h: m === 'eff' ? 'Line' : 'Benchmark', hide: true, v: (r) => r.b, t: (r) => ok(r.b) ? el('span', {title: r.est ? 'Estimated: this quality has not run enough for a benchmark of its own' : null, text: npFmt(m, r.b) + (r.est ? ' est.' : '')}) : npDash(npRowWhy(m, r))},
    {k: 'x', hide: R.money, h: npBr(m) ? 'Times' : 'Gap', s: npBr(m) ? 'the benchmark' : m === 'eff' ? 'points' : '% off it', v: (r) => r.worse, t: (r) => r.worse == null ? npDash(npRowWhy(m, r)) : npGapT(m, r.v, r.b), c: (r) => r.bad ? 'bad' : ''}];
  C.push(...npSavCols(R, one, own)); if (!npBr(m)) C.push({k: 'mk', h: 'Picks made', s: 'lakh a day', hide: true, v: (r) => r.picks, t: (r) => ok(r.picks) ? pn(r.picks / 1e5, one ? 3 : 2) : '—'});
  if (one && m === 'weft') C.push({k: 'g', h: 'Grade', s: '14 days', hide: true, v: (r) => r.g ? 'ABCDE'.indexOf(r.g) : null, t: (r) => r.g ? wfBadge(r.g) : el('span', {class: 'ldn', title: `No grade: ${r.gy || 'it has not run enough in the 14 days'}. Next: look again in a few days.`, text: '—'})});
  C.push(...npDaysCol(R, one)); return C;
}
const npSort = (R) => [R.m === 'beam' ? 'v' : R.money && !R.wait ? 'rs' : 'pk', 'desc'];
// What the filter "only what is losing" leaves: breaks and beams, whatever lost or stood; the rest, what is worse than its benchmark past the allowance of Settings (red), as a day or a loom a hair under it is no news
const npLoseT = (m) => m === 'beam' ? 'Only what stood' : m === 'eff' ? 'Only those under the line' : npAlw(m) ? `Only those more than ${+npAlw(m).toFixed(1)}% ${m === 'air' ? 'over' : 'short'}` : null;
const npLose = (m) => m === 'beam' ? (r) => r.v > 0 : npBr(m) ? (r) => !!(r.sav && r.sav.pk > 0) : (r) => !!r.bad;
// What a table leaves out or takes from elsewhere, each with its next step: rows with no benchmark, no price or too few hours, a missing reading, days with no beam file, picks in no row
const npAssign = () => isPlant() ? 'tell the owner to assign the names' : 'assign the names on Actions';
function npLeft(R, one, nl) {   // nl: a table with no picks lost in it (Qualities), so nothing is said of them
  const nL = (X) => new Set(X.map((r) => r.l)).size, X = one ? R.looms : R.quals, u = one ? 'looms' : 'qualities', cnt = (f) => { const Y = X.filter(f); return one ? nL(Y) : Y.length; }, out = [], say = (n, t) => { if (n) out.push(t(n)); };
  if (R.beam) { if (R.beam.none.length && R.beam.days.length) out.push(`${npNoBeam(R.beam.none)}: ${R.beam.none.length === 1 ? 'it is' : 'they are'} left out of these hours. Next: ${beamSave()}.`); }
  else {
    if (cqBasis() === 'run') {
      const o = {nobeam: 0, unk: 0, odd: 0}; for (const r of R.looms) if (r.out) for (const k of Object.keys(o)) o[k] += r.out[k];
      if (cqNcTxt(o)) out.push(`${npSentence(cqNcTxt(o))}. ${o.nobeam + o.unk + o.odd === 1 ? 'It stays' : 'They stay'} As run. Next: ${o.nobeam ? beamSave() : o.unk ? 'enter the new beam\'s length on the loom at gating' : 'nothing to do'}.`);
    }
    say(cnt((r) => r.low && !r.gone), (n) => `${npUnitN(n, u)} ran under ${CQ_MIN_H} hours in the period, so ${n === 1 ? 'it has' : 'they have'} no figure. Next: pick a longer period, or As run.`);
    say(cnt((r) => !ok(r.v) && !r.gone && !r.low), (n) => `${npUnitN(n, u)} with no ${NP_FG[R.m]} figure in the loom files for the period, so ${n === 1 ? 'it has' : 'they have'} none here. Next: pick a longer period, or ${isPlant() ? 'tell the owner' : 'see Files per day on Data health'}.`);
    say(cnt((r) => ok(r.v) && !ok(r.b) && !r.gone && !r.low), (n) => `${npUnitN(n, u)} with no benchmark yet or no head group ${n === 1 ? 'has' : 'have'} no ${nl ? 'figure against a benchmark' : R.m === 'air' ? 'air over the benchmark' : 'picks lost'} here. Next: ${npAssign()}, or look again in a few days.`);
    if (!nl) say(nL(npMinLs(R)), (n) => `${npUnitN(n, 'looms')} with no ${npBr(R.m) ? `${R.m} minutes` : R.m === 'air' ? 'CFM reading' : 'picks or minutes'} outside a changeover in the loom files: ${R.m === 'air' ? `the air ${n === 1 ? 'it' : 'they'} drew over the benchmark is not known and is` : `${n === 1 ? 'its' : 'their'} picks lost are not known and`} in no total here. Next: ${npNoMin(R.m)[1]}`);
    if (R.m === 'air') say(R.looms.reduce((a, r) => a + (ok(r.v) ? r.nr || 0 : 0), 0), (n) => `${npUnitN(n, 'loom-days')} with no CFM reading: ${one ? `left out of ${n === 1 ? 'its loom\'s' : 'their looms\''} air` : `${n === 1 ? 'it counts' : 'they count'} as 0 in the average of the quality, as on Today`}${one ? ' and' : ', and'} ${one ? '' : `${n === 1 ? 'is' : 'are'} left out `}of the air over the benchmark, never counted as none. Next: ${npNoMin('air')[1]}`);
    if (R.m === 'air') say(R.looms.reduce((a, r) => a + (r.np || 0), 0), (n) => `${npUnitN(n, 'loom-days')} with a CFM reading for one shift only: ${one ? `${n === 1 ? 'its' : 'their'} air is that shift's` : 'the minutes not read count as 0 in the average of the quality'}, and only that shift counts in the air over the benchmark. Next: ${npNoMin('air')[1]}`);
    if (one && R.m === 'weft') say(nL(R.looms.filter((r) => !r.g)), (n) => `${npUnitN(n, 'looms')} with no weft grade: too little running in the 14 days, or no benchmark. Next: look again in a few days.`);
    if (R.money && !R.wait && R.T) say(nL(R.T.all.rows.filter((r) => r.pk > 0 && !ok(r.rs))), (n) => R.m === 'air' ? `${npUnitN(n, 'looms')} drew air over the benchmark with no compressor reading on or before those days: in no rupee. Next: ${tcNext()}.` : `${npUnitN(n, 'looms')} lost picks on a quality with no price in the period: those picks are in no rupee. ${NP_COV}`);
    const F = R.looms.flatMap((r) => r.pf); if (F.length) out.push([pfWords(F), npUnitN(new Set(F.map((x) => x.loom + x.date)).size, 'loom-days')].map((w) => `Plant figure: ${w} sent no reading, so the costing file's own picks are counted, in the picks made, in what a saving is divided by and in the looms that ran; no other figure has them. Next: ${isPlant() ? 'tell the owner' : 'see Missed loom readings on Data health'}.`));
    if (!npBr(R.m) && R.short >= 500) out.push(`${pn(R.short / 1e5, 2)} lakh picks a day are in the header and in no row: a loom that ran a quality for under ${MIN_RUN()} minutes. Next: nothing to do.`);
  }
  return out.flatMap((t) => npPara(...[].concat(t)));
}
function npNote(R, more = '', nl = false) {   // nl: as npLeft
  if (R.m === 'beam') return npPara('Hours the looms stood for a beam: falls, changes and the wait for the next beam. A quality\'s hours are its looms\' together (loom-h).');
  const run = cqBasis() === 'run', cut = run && R.looms.some((r) => r.out && r.out.beam_h + r.out.chg_h >= 0.05);
  const red = npBr(R.m) || R.m === 'eff' ? '' : ` Red: worse than its benchmark${npBy(R.m)}.`, own = NP_LOST[R.m], comp = R.money && R.m === 'air' ? ' Its cost is at the compressor\'s rate of each day, or of the latest day before it with a reading.' : '';
  return npPara(`${more}${cqName()}${run ? `: no changeover shift, no shift the plant was shut, no hours stood for a beam${cut ? ' (what a row had of them is beside its name)' : ''}` : ': every shift'}. Looms that ran at least ${MIN_RUN()} minutes.${nl ? '' : npBr(R.m) ? ` ${LOST_WHAT}, worked on each loom and then added.` : ` ${own()}, worked on each loom, each day, and then added: a day better than ${R.m === 'eff' ? 'the line' : 'the benchmark'} takes nothing off.${comp}`}${more ? '' : red}`,
    `${more}${cqName()}, looms that ran at least ${MIN_RUN()} minutes.${nl ? '' : ` ${R.m === 'air' ? 'Air over the benchmark' : 'Picks lost'}: against ${R.m === 'eff' ? 'the line' : 'its quality\'s benchmark'}, worked on each loom${npBr(R.m) ? '' : ', each day,'} and then added.`}${more ? '' : red} More in the Guide, under New pages.`);
}
function npTot(R) {
  if (!R.T || R.wait) return null; const s = R.T.all, own = npOwn();
  return {qual: 'All of them', loom: 'All of them', pk: R.money || !(s.pkLoom > 0) ? npSvT(R.m, s.pk) : [npSvT(R.m, s.pk), npPkL(R.m, s.pkLoom)], pl: npSvT(R.m, s.pkLoom), rs: npSavCell(s, own, {m: R.m}), rl: ok(s.loom) ? npRs(s.loom) : '—'};
}
// The two changeover periods: how each loom is counted, and the looms with no day yet, why and the next step: a gap, never another period instead (WD3, perBeamNote)
function npEach(P) {
  if (!P.each) return null; const M = D.machine || {}, w = (l) => String((M[l] || {}).width), keep = npPage() === 'q' ? (l) => w(l) === NPQ.w && loomChange(D, l, D.latest).hg === NPQ.hg : (l) => npPage() === 'today' || inW(w(l));
  if (P.k === 'beam') {
    const B = {on: [...P.by.values()].map((o) => o.bp), out: P.out.map((l) => beamPeriod(D, l, D.latest))}, no = B.out.filter((p) => keep(p.loom)), next = [...new Set(no.map((p) => (beamNoWhy(p, beamSave()) || {}).next).filter(Boolean))];
    return npPara(perBeamNote(B, keep).textContent, `Each loom is counted from its own beam changeover, so only averages and amounts a day compare.${no.length ? ` No figure yet: ${npUnitN(no.length, 'looms')} (no beam on, a beam just put on, or not in the beam files).${next.length ? ` Next: ${next.join('; ')}.` : ''}` : ''}`);
  }
  const out = P.out.filter(keep), say = (X, more) => `No figure yet: ${npUnitN(out.length, 'looms')} with no run on record${X.length ? ` (${X.map((l) => loomQ(l, D.latest)).join(', ')}${more})` : ''}. Next: pick another day with the date chip.`;
  return out.length ? npPara(say(out.slice(0, 8), out.length > 8 ? ` and ${out.length - 8} more` : ''), say([], '')) : null;
}
// The two tables of a measure, each on the page's period or its own (id: the card's own name, kept with its period and filters)
function npByQual(m, of = NP_PP[npPage()].of) {
  const id = `${npPage()}-${m}-qual`, P = npP(npCardPer(id, of)), R = npRows(m, P, npKeepF());
  return npSec('', 'qual', 'By quality', `${npSentence(npWhen(P))} · tap a heading to sort, a row to open it`, el('div', {class: 'tools'}, npCardPerCtl(id, of), m === 'beam' ? null : cqSeg()),
    R.quals.length && !npNoData(R) ? npTable({key: id, rows: R.quals, cols: npCols(R, false, 'its own picks'), sort: npSort(R), unit: 'qualities', find: 'Find a quality', lose: npLose(m), loseT: npLoseT(m), tot: npTot(R), row: (r) => npGo(npQAddr(r.w, r.hg))}) : npEmpty(P, R), npLeft(R, false), npEach(P), npNote(R));
}
function npByLoom(m, of = PAGE_PER, title = 'By loom') {
  const id = `${npPage()}-${m}-loom`, P = npP(npCardPer(id, of)), R = npRows(m, P, npKeepF()), two = new Set(R.looms.map((r) => r.l)).size < R.looms.length;
  return npSec('', 'loom', title, `${npSentence(npWhen(P))} · ${two ? 'a loom that changed quality has a row for each · ' : ''}tap a row for the loom's own page`, el('div', {class: 'tools'}, npCardPerCtl(id, of), m === 'beam' ? null : cqSeg()),
    R.looms.length && !npNoData(R) ? npTable({key: id, rows: R.looms, cols: npCols(R, true, 'its own picks'), sort: npSort(R), unit: 'looms', find: R.quals.length > 1 ? null : 'Find a loom', lose: npLose(m), loseT: npLoseT(m), group: R.quals.length > 1, row: (r) => openLoom(r.l, D.latest, npListOf(id))}) : npEmpty(P, R), npLeft(R, true), npEach(P), npNote(R));
}
// Nothing to show: why, and the next step. [what, next]; null when there is something. The same words stand in the one line at the top of the page, so a gap never reads as "all is well"
const npNoData = (R) => !!R.beam && !R.beam.days.length;
function npWhyNone(R, P) {
  const q = npPage() === 'q', wd = q || npPage() === 'today' ? '' : `, ${npWd()}`, pick = `pick another period${q || npPage() === 'today' ? '' : ' or width'} above`;
  if (npNoData(R) && P.days.length) return [`${npNoBeam(P.days, true)}, so the hours stood for a beam are not known.`, `${beamSave()}; the next hourly run reads it.`];
  if (R.beam && P.k === 'beam') return ['A beam stop ends with the next beam, so there are none since a beam changeover.', 'pick another period above.'];
  if (!R.quals.length) return [P.each ? `${q ? 'No loom on it' : 'No loom'} has a day since its changeover yet${wd}.` : `No loom ran ${q ? 'it ' : ''}at least ${MIN_RUN()} minutes ${P.days.length ? npSpan(P) : 'on these days'}${wd}.`, `${pick}.`];
  if (R.beam) return null;
  if (R.quals.every((r) => r.gone)) return ['The readings are missing: only the plant\'s own picks are known.', isPlant() ? 'tell the owner.' : 'see Missed loom readings on Data health.'];
  if (R.quals.every((r) => !ok(r.v))) return [R.quals.some((r) => r.low) ? `${q ? 'It' : 'Every quality'} ran under ${CQ_MIN_H} hours ${P.each ? 'since its changeover' : 'in this period'}, so there is no figure.` : 'The loom files have no such figure on these days.', 'pick a longer period above, or As run on the table.'];
  if (R.quals.every((r) => r.worse == null)) return R.quals.every((r) => r.hg === 'Unassigned') ? ['No head group yet, so there is no benchmark to hold it to.', `${npAssign()}.`] : [q ? 'No benchmark yet on this quality: its looms have not run enough.' : `No benchmark yet for ${low(NP_MS[R.m])}: the looms have not run enough.`, 'look again in a few days, or pick another figure.'];
  return null;
}
const npEmpty = (P, R) => { const [a, b] = npWhyNone(R, P) || ['Nothing to show here.', 'pick another period above.']; return el('p', {class: 'empty', text: `${a} Next: ${b}`}); };
// "No quality is worse than its benchmark": of those that have one, when some have none. it: how the benchmark is said after that
const npNoneOf = (R, line) => { const n = R.quals.filter((r) => r.worse != null).length; return n === R.quals.length ? ['No quality', line || 'its benchmark'] : [`No quality that has a ${line ? 'line' : 'benchmark'} (${n} of ${R.quals.length})`, 'it']; };
// The one line on breaks when no quality has picks lost: none breaks more than its benchmark, or some do and the picks lost are not known. next: what to do in the first case
function npLossV(R, next) {
  const U = npMinLs(R).filter((r) => r.worse > 0), n = new Set(U.map((r) => r.l)).size, [a, b] = npNoneOf(R);
  if (n) return npVerdict(`${npUnitN(n, 'looms')} ${n === 1 ? 'breaks' : 'break'} more ${R.m} than ${n === 1 ? 'its' : 'their'} benchmark, ${npBasis()}. ${npNoMin(R.m)[0]}`, npNoMin(R.m)[1]);
  return npVerdict(`${a} breaks more ${R.m} than ${b}, ${npBasis()}, so no picks are lost to ${R.m} breaks.`, next);
}

// ================================================================ 6. The pages
const npPageEl = (id, head, bars, ...kids) => el('section', {class: 'page np', id: 'np-' + id}, head, bars, el('div', {class: 'ldmain' + (id === 'today' ? ' today' : '')}, typeof nbLineEl === 'function' ? npSay(nbLineEl(id)) : null, kids, npDeep()));   // MB7: the Daily Brief's one line (page_brief.js)
// The beams of the last day, on the page's width. A balance not known (the counter ran past zero) is counted beside both, so 0 never reads as "none" for want of data
function npStand() {
  const B = beamBoard(D, npPage() === 'floor' ? beamW : undefined), u = B.unknown.length, d = dfmt(D.latest); if (!B.file) return [npFact('Beams', 'not known', `no beam balance file for ${d}. Next: ${beamSave()}`)];
  const say = (n, one, many, none) => n ? `${n === 1 ? one : many}, ${d}` : u ? `of the looms whose balance is known, ${d}` : `${none}, ${d}`;
  return [npFact('In a beam fall', String(B.falls.length), say(B.falls.length, 'loom standing for a beam', 'looms standing for a beam', 'no loom stands for one'), 'floor-beam'),
    npFact('Beams due within a day', String(B.low.length), say(B.low.length, 'loom needs its next beam ready', 'looms need their next beam ready', 'no loom needs one yet'), npPage() === 'today' ? 'today/beams' : 'floor-beam/beams'),
    u ? npFact('Beam balance not known', npUnitN(u, 'looms'), `${B.unknown.slice(0, 3).map((x) => loomQ(x.loom, D.latest)).join(', ')}${u > 3 ? ` and ${u - 3} more` : ''}, ${d}. Next: enter the new beam's length on ${u === 1 ? 'that loom' : 'each loom'}`) : null];
}
const npPkF = (b, P, keep, n) => npFact('Picks made a day', ok(b.own) ? `${pn(b.own / 1e5, 2)} lakh` : '—', ok(b.own) ? [n, npPf(P, keep)].filter(Boolean).join(' · ') : 'no loom ran. Next: pick another period above');
const npWhen = (P) => `${npSpan(P)}, ${npWd()}`;
// The loom-days of the last day, with the plant's figure of a loom whose reading is missing (MB2: it ran too)
const npOnDay = () => (D.loomdays || []).filter((x) => x.date === D.latest && x.run > 0).concat(plantFigs(D).rows.filter((x) => x.date === D.latest));
const low = (s) => s.toLowerCase().replace(/rpm/g, 'RPM');
// MB10: the loom-days of a period that count as 0 in its averages of air, said under a table that shows them
const npAirNote = (P, keep) => airOffNote(pageRecs(D, P, keep));
// Every quality, a figure a column; a figure opens its floor page
function pageQualities() {
  const id = 'qualities-all', P = npP(npCardPer(id)), P0 = npP(npPer()), keep = npKeepF(), ms = ['erpm', 'eff', 'weft', 'warp', 'air'], X = Object.fromEntries(ms.map((m) => [m, npRows(m, P, keep)])), on = new Set(npOnDay().filter(keep).map((x) => key(x.width, x.hg)));
  const rows = X.erpm.quals.map((q) => ({...q, f: Object.fromEntries(ms.map((m) => [m, X[m].quals.find((y) => y.w === q.w && y.hg === q.hg) || {}]))})), b = savBase(D, P0, keep);
  // the header and the one line are over the page's period, whatever period the table has of its own
  const W0 = npRows('weft', P0, keep), top = W0.quals.slice().sort((a, c) => c.picks - a.picks)[0], wl = W0.quals.filter((r) => r.sav && r.sav.pk > 0).sort((a, c) => c.sav.pk - a.sav.pk)[0], none = npWhyNone(W0, P0);
  const col = (m) => ({k: m, h: NP_MS[m], s: npBr(m) ? 'times the benchmark' : m === 'eff' ? 'points off the line' : '% off benchmark', hide: m !== 'erpm' && m !== 'weft', v: (r) => r.f[m].worse, t: (r) => r.f[m].low ? npValT(m, r.f[m]) : ok(r.f[m].v) ? [el('button', {type: 'button', class: 'lk nq', 'aria-label': `${npQN(r.hg)}, ${NP_MS[m]} ${npGapT(m, r.f[m].v, r.f[m].b)}: open Floor on it`, onclick: () => npGo('floor-' + m)}, npGapT(m, r.f[m].v, r.f[m].b)), el('small', {text: npFmt(m, r.f[m].v) + (NP_US[m] || '')})] : npDash(npRowWhy(m, {hg: r.hg, ...r.f[m]})), c: (r) => r.f[m].bad ? 'bad' : ''});
  return npPageEl('qualities', npHead({h: 'Qualities', sub: `${on.size} on the looms on ${dfmt(D.latest)}`, small: `figures ${npWhen(P0)}`, hint: 'Tap a name for its own page, or a figure to open Floor on it',
    facts: [npFact('Qualities on the looms', String(on.size), `on ${dfmt(D.latest)}, ${npWd()}`), npFact('Running looms', f1(b.looms), ok(b.looms) ? ['a day', npPf(P0, keep)].filter(Boolean).join(', ') : npGap(npWhyNone(W0, P0))), top ? npFact('Most picks', npQW(top), `${pn(top.picks / 1e5, 2)} lakh a day on ${npUnitN(top.n, 'looms')}`, npQAddr(top.w, top.hg)) : null, wl ? npFact('Most lost to weft', npQW(wl), `${lostPk(wl.sav.pk)} picks a day, ${npBasis()}`, npQAddr(wl.w, wl.hg)) : null]}),
    npBars([['line', 'In one line'], ['all', 'Every quality']], true),
    wl ? npVerdict(`${npQW(wl)} loses the most picks to weft breaks: ${lostPk(wl.sav.pk)} a day on ${npUnitN(wl.n, 'looms')}, ${npBasis()}.`, [npLink('open it for its looms, the worst first ›', npQAddr(wl.w, wl.hg))]) : none ? npVerdict(none[0], none[1]) : npLossV(W0, 'sort the table by another figure.'),
    npSec('', 'all', 'Every quality against its benchmark', `${npSentence(npWhen(P))} · tap a figure to open Floor on it`, el('div', {class: 'tools'}, npCardPerCtl(id), cqSeg()),
      rows.length ? npTable({key: id, rows, unit: 'qualities', find: 'Find a quality', first: 20, sort: ['pk', 'desc'], lose: (r) => ms.some((m) => r.f[m].bad), row: (r) => npGo(npQAddr(r.w, r.hg)), cols: [{k: 'qual', h: 'Quality', left: true, v: (r) => npQN(r.hg).toLowerCase(), t: npQCell}, {k: 'pk', h: 'Picks', s: 'lakh a day', v: (r) => r.picks, t: (r) => pn(r.picks / 1e5, 2)}, ...ms.map(col)]}) : npEmpty(P, X.erpm), npLeft({...X.erpm, money: false}, false, true), npEach(P),
      npNote(X.erpm, `Red is worse than the benchmark: ${npAlwAll()}, breaks by any amount; efficiency under its line. A dash: no benchmark yet, or no such figure in its files. Next: look again in a few days. `, true), npAirNote(P, keep)));
}
// Why a quality's warp or weft is not known, in the app's own words, and the next step (nx: the place; the plant tells the owner)
const npYarnWhy = (x, why, nx) => !x ? 'no loom ran it in the period. Next: pick another period above' : !Array.isArray(D.warp_links) || why === 'coming' ? 'comes with the next daily run. Next: look again tomorrow' : `${why || 'no fabric link'}. Next: ${isPlant() ? 'tell the owner' : `see ${nx || 'Head-group links'}`}`;
// A quality's own page
function pageOneQual() {
  if (!NPQ || !npQuals().of.has(key(NPQ.w, NPQ.hg))) NPQ = npQuals().top;
  if (!NPQ) return npPageEl('q', npHead({h: 'One quality', sub: 'No quality has run yet'}), npBars([], false), npVerdict('No loom has run on the days held.', 'pick another day with the date chip above.'));
  const {w, hg} = NPQ, P = npP(npPer()), keep = npKeepF(), X = npMemo(`q|${P.k}|${npKey(keep)}|${CQB}`, () => Object.fromEntries(['eff', 'rpm', 'erpm', 'weft', 'warp', 'air'].map((m) => [m, npRows(m, P, keep).quals[0] || null]))), b = savBase(D, P, keep), x = pageRecs(D, P, keep).slice(-1)[0], on = [...new Set(npOnDay().filter(keep).map((y) => +y.loom))].sort((a, c) => a - c);
  // what the line says when no figure is worse: why there is nothing to judge, or which figures are not known or have no benchmark yet
  const RO = (m) => npRows(m, P, keep), none = ['erpm', 'weft', 'warp'].every((m) => !X[m] || X[m].worse == null) ? npWhyNone(RO('erpm'), P) : null, noB = Object.keys(X).filter((m) => X[m] && ok(X[m].v) && X[m].worse == null), noF = Object.keys(X).filter((m) => X[m] && !ok(X[m].v)), nms = (L) => L.map((k) => low(NP_MS[k])).join(', ');
  const noT = `${noF.length ? ` No figure in the period for ${nms(noF)}.` : ''}${noB.length ? ` No benchmark yet for ${nms(noB)}.` : ''}`;
  const ms = Object.keys(X).filter((m) => X[m]), worst = ms.filter((m) => X[m].bad).sort((a, c) => (npBr(c) ? 100 : 1) * X[c].worse - (npBr(a) ? 100 : 1) * X[a].worse)[0], m = ms.includes(NPS.pick.q) ? NPS.pick.q : 'weft', t = x && Array.isArray(D.warp_links) ? wtOf(x, x.date) : null, y = x && Array.isArray(D.warp_links) ? wfYarn(D.warp_links, x) : null;
  return npPageEl('q', npHead({h: npQN(hg), sub: `${w} cm`, small: npSpan(P), hint: 'Tap a figure for its looms, a loom for its own page', time: npTime(P, keep),
    facts: [npFact('Its looms', on.length ? String(on.length) : 'none', on.length ? `on ${dfmt(D.latest)}` : `no loom ran it on ${dfmt(D.latest)}. ${b.own == null ? 'Next: pick a longer period above' : 'Its figures are from the days before'}`, on.length ? () => openHg(hg, w, D.latest) : null), npPkF(b, P, keep, `${f1(pagePct(b.own, b.unit))}% of the unit's picks`), npFact('Warp', t && t.type !== 'unknown' ? wtName(t.type) : 'not known', t && t.type !== 'unknown' ? [t.yarn_name, fxGuessTag(wtOfRecs(pageRecs(D, P, keep), D.warp_links), {warp: true})] : npYarnWhy(x, t && wtWhy(t.why), t && wtNext(t.why))), npFact('Weft', y && y.k ? y.name : 'not known', y && y.k ? null : npYarnWhy(x, y && y.why, y && (/ different weft /.test(y.why) ? 'Head-group links' : / no weft yarn /.test(y.why) ? 'Fabric masters' : wtNext(t.why))))]}),
    npBars([['line', 'In one line'], ['tiles', 'The figures'], ['loom', 'Its looms'], ['t24', '24 hours']], false),
    worst ? npVerdict(`${NP_MS[worst]} ${npBr(worst) ? 'are' : 'is'} furthest from ${worst === 'eff' ? 'the line' : npBr(worst) ? 'their benchmark' : 'its benchmark'}: ${npFmtU(worst, X[worst].v)} against ${npFmt(worst, X[worst].b)}, ${npBasis()}.${noT}`, worst === m ? 'start with the first loom below.' : [el('button', {type: 'button', class: 'link', text: 'see its looms on that figure ›', onclick: () => { NPS.pick.q = worst; npSave(); render(); }})]) : none ? npVerdict(none[0], none[1]) : npVerdict(`Nothing ${noT ? 'that can be judged' : 'here'} is worse than its benchmark, ${npBasis()} (${npAlwAll()}; the rest by any amount).${noT}`, noF.length ? npRowWhy(noF[0], X[noF[0]])[1] : noB.length ? 'look again in a few days: a benchmark comes once the looms have run enough.' : 'nothing to do; look again tomorrow.'),
    npTiles(['eff', 'rpm', 'erpm', 'weft', 'warp', 'air'], P, keep, m, (k) => () => { NPS.pick.q = k; npSave(); npRe(`.ldtile[data-m="${k}"]`); }), npByLoom(m, PAGE_PER, `Its looms: ${low(NP_MS[m])}`));
}
// Fix: everything that waits for the Admin or the Owner
function pageFix() {
  const n = navPending();
  return npPageEl('fix', npHead({h: 'Fix', sub: n ? `${npUnitN(n, 'names')} waiting` : 'No name is waiting', hint: 'Names, links, targets, data and people, in one place', facts: [npFact('Names to settle', String(n), n ? 'their figures have no benchmark or no price until then' : 'nothing to do', n ? () => npOldGo('actions', 'Needs a head group') : null)]}),
    npBars([['line', 'In one line']], false),
    npVerdict(n ? `${npUnitN(n, 'names')} ${n === 1 ? 'waits' : 'wait'} for a head group or a loom's right quality.` : 'No name waits for you.', n ? [el('button', {type: 'button', class: 'link', text: 'settle them on Actions ›', onclick: () => npOldGo('actions', 'Needs a head group')})] : 'open a row of All analysis below for links, targets, data and people.'));
}

// ================================================================ 7. "All analysis": every card of the old tabs, on the page it moves to
// [key, page, measures of the floor ('' = all of them), group, title, rows of the card checklist it stands for (claude/2026-12-25_card-checklist.md, docs branch), where it is now: [[old tab, card | null]], 'own' = people who see money, 'adm' = the Admin alone, 'some' = on its tab only when there is something in it].
// A later round that builds a card puts its function in NP_BUILT under the same key; a card that becomes part of the page itself leaves the list. tests/test_round_mb6.py holds the rows: none may go missing.
const NP_G = {n: 'Every loom and quality', d: 'Day by day', w: 'What it is worth', p: 'Main pressure', b: 'Beams', c: 'What is behind it', t: 'What to work on', f: 'Every figure', k: 'Cost', r: 'Realisation and profit', o: 'Production, power, labour, stock', s: 'The plant\'s sheet', l: 'Names and links', a: 'Approvals', m: 'Fabric masters', g: 'Targets', x: 'Data', h: 'Fabric health', u: 'Access', q: ''};
const NP_CARDS = [
  ['b-also', 'daily', '', 'q', 'Also noted', [1], [['brief', 'Also noted']], 'own'],
  ['b-not', 'daily', '', 'q', 'Not covered in this brief', [2], [['brief', 'Not covered in this brief']], 'own'],
  ['b-old', 'daily', '', 'q', 'Earlier briefs, and versions of this one', [3], [['brief', null]], 'own'],
  ['vs-eff', 'floor', 'eff', 'n', 'Now against benchmark, best and target, efficiency', [23, 173], [['quality', 'Current vs reference'], ['actions', null]]],
  ['vs-rpm', 'floor', 'rpm', 'n', 'Now against benchmark, best and target, RPM', [6, 30], [['benchmarks', null], ['actions', null]]],
  ['vs-erpm', 'floor', 'erpm', 'n', 'Now against benchmark, best and target, effective RPM', [45, 46, 53], [['erpm', 'Current vs benchmark, best and target, by loom'], ['erpm', 'Reference vs running effective RPM']]],
  ['vs-air', 'floor', 'air', 'n', 'Now against benchmark, best and target, CFM', [37, 38, 44, 174], [['cfm', 'Current vs benchmark, best and target, by loom'], ['cfm', 'Reference vs running CFM'], ['actions', null]]],
  ['tgt-ro', 'floor', 'erpm rpm air', 'n', 'Targets: CFM and RPM, by quality', [126], [['targets', 'Targets by head group']]],
  ['tr-eff', 'floor', 'eff', 'd', 'Trend, efficiency', [61], [['utilisation', 'Trend']]],
  ['tr-erpm', 'floor', 'erpm rpm', 'd', 'Trend, RPM and effective RPM', [47], [['erpm', 'Trend']]],
  ['tr-weft', 'floor', 'weft', 'd', 'Trend, weft breaks', [62], [['utilisation', 'Trend']]],
  ['tr-warp', 'floor', 'warp', 'd', 'Trend, warp breaks', [69], [['warp', 'Trend']]],
  ['tr-air', 'floor', 'air', 'd', 'Trend, air a loom', [39], [['cfm', 'Trend']]],
  ['picksday', 'floor', 'eff rpm erpm', 'd', 'Picks by day, now and at the reference', [49], [['erpm', 'Picks by day']]],
  ['exday', 'floor', 'air', 'd', 'Excess CFM by day', [43], [['cfm', 'Excess CFM by day']]],
  ['day24', 'floor', 'eff weft warp beam', 'd', 'Where the 24 hours went, day by day', [9, 63], [['utilisation', 'Where the 24 hours went'], ['actions', null]]],
  ['tr-all', 'floor', '', 'd', 'All trends at once', [169], [['utilisation', 'Trend']]],
  ['wif-erpm', 'floor', 'rpm erpm', 'w', 'If every loom ran at its reference effective RPM', [48], [['erpm', 'If every loom ran at its reference effective RPM']]],
  ['wif-air', 'floor', 'air', 'w', 'If every loom ran at its reference CFM', [7, 40, 41], [['cfm', 'If every loom ran at its reference CFM']]],
  ['comp', 'floor', 'air', 'w', 'Air and compressor', [42, 80, 185], [['cfm', 'Air and compressor'], ['costing', 'Power']]],
  ['realnow', 'floor', 'rpm erpm', 'w', 'Realisation now against benchmark, best and target', [50], [['erpm', 'Realisation now vs benchmark, best and target, by loom']], 'own'],
  ['bestprod', 'floor', 'erpm', 'w', 'Best quality for each loom width', [51], [['erpm', 'Realisation now vs benchmark, best and target, by loom']], 'own'],
  ['wif-mx', 'floor', 'air', 'p', 'If every loom ran at its reference pressure', [8, 54], [['pressure', 'If every loom ran at its reference pressure']]],
  ['ladder', 'floor', 'air', 'p', 'Floor ladder', [55], [['pressure', 'Floor ladder']]],
  ['vs-mx', 'floor', 'air', 'p', 'Every loom\'s pressure against its reference', [56, 57, 175], [['pressure', 'Current vs benchmark and best, by loom'], ['pressure', 'Reference vs running pressure']]],
  ['tr-mx', 'floor', 'air', 'p', 'Trend, main pressure', [58], [['pressure', 'Trend']]],
  ['pday', 'floor', 'air', 'p', 'Floor pressure by day and shift', [59], [['pressure', 'Floor by day']]],
  ['phold', 'floor', 'air', 'p', 'Qualities holding the floor up', [60], [['pressure', 'Head groups holding the floor up']]],
  ['other', 'floor', 'eff beam', 'n', 'Other lost time, loom by loom', [64], [['utilisation', 'Other lost time']]],
  ['wq', 'floor', 'weft', 'n', 'Weft by quality, looms by grade', [10, 65], [['utilisation', 'Weft by quality']]],
  ['wfix', 'floor', 'weft', 'n', 'Looms to fix first', [66, 67], [['utilisation', 'Looms to fix first']]],
  ['wbehind', 'floor', 'weft', 'c', 'What is behind the weft breaks', [68], [['utilisation', 'What is behind it']]],
  ['wtype', 'floor', 'warp', 'n', 'By warp type and warp yarn', [70], [['warp', 'By warp type']]],
  ['wqual', 'floor', 'warp', 'n', 'Warp breaks by quality, count and rate', [71, 72], [['warp', 'By quality']]],
  ['wloom', 'floor', 'warp', 'n', 'Loom by loom, for one quality', [73], [['warp', 'By quality']]],
  ['wflag', 'floor', 'warp', 'n', 'Flagged looms', [77], [['warp', 'Flagged looms']]],
  ['wmed', 'floor', 'warp', 'n', 'Qualities at over twice the width\'s median', [78], [['warp', 'Qualities breaking at over twice the width median']]],
  ['wbeam', 'floor', 'warp', 'b', 'Break rate by beam, or by quality from its beams', [74, 75, 186], [['warp', 'Break rate by beam']]],
  ['whist', 'floor', 'warp beam', 'b', 'Beam history', [76], [['warp', 'Beam history']]],
  ['wrow', 'floor', 'warp beam', 'b', 'Beams in a row that break', [79], [['warp', 'Beams in a row that break']]],
  ['cpairs', 'floor', 'beam', 'b', 'Changeovers by pair', [24], [['quality', 'Changeovers by pair']]],
  ['bloss', 'floor', 'beam', 'w', 'Realisation lost to beam stops', [112], [['realisation', 'Realisation lost to beam stops']], 'own'],
  ['beams', 'today floor', 'beam', 'b', 'Beams: falling, changed and low', [11], [['actions', 'Beams']]],
  ['gating', 'today', '', 'b', 'Gating plan', [21], [['actions', 'Gating plan']]],
  ['work', 'today', '', 't', 'Work on these first', [12], [['actions', 'Work on these first']]],
  ['fixed', 'today', '', 't', 'Did the fix work?', [198], [['actions', 'Did the fix work?']]],
  ['flags', 'today', '', 't', 'Data and floor flags', [176], [['actions', 'Data and floor flags']], 'some'],
  ['allfig', 'today', '', 'f', 'Every figure of the day', [13, 172], [['actions', null]]],
  ['t-trend', 'today', '', 'f', 'Trend, any figure', [14], [['actions', 'Trend']]],
  ['q-cvr', 'qualities', '', 'q', 'Now against the reference, every figure', [25, 26], [['quality', 'Current vs reference'], ['quality', 'Gap to the reference, by head group']]],
  ['q-drift', 'qualities', '', 'q', 'Drift: what is getting worse', [27], [['quality', 'Drift alerts']]],
  ['q-trend', 'qualities', '', 'q', 'Trend, any quality and figure', [28], [['actions', 'Trend']]],
  ['q-bm', 'qualities', '', 'q', 'Benchmarks, every quality', [36], [['benchmarks', null]]],
  ['q1-met', 'q', '', 'q', 'Every figure against benchmark, best and target', [31, 184], [['hg', null], ['benchmarks', null]]],
  ['q1-set', 'q', '', 'q', 'Which loom-days set the benchmark', [32, 33, 182], [['benchmarks', null]]],
  ['q1-day', 'q', '', 'q', 'The looms that ran it on the day', [183], [['hg', null]]],
  ['q1-m', 'q', '', 'q', 'Metres a day, by shift', [81], [['costing', 'Metres per day, one head group']]],
  ['q1-share', 'q', '', 'q', 'Its share of the floor', [82], [['costing', 'Production by quality head group']]],
  ['q1-wf', 'q', '', 'q', 'Per folded pick: sale value to profit', [34], [['benchmarks', null]], 'own'],
  ['q1-real', 'q', '', 'q', 'Realisation now against benchmark, best and target', [52], [['erpm', 'Realisation now vs benchmark, best and target, by loom']], 'own'],
  ['q1-trend', 'q', '', 'q', 'Trend, any figure', [35], [['hg', null]]],
  ['q1-all', 'q', '', 'q', 'All trends at once', [170], [['hg', null]]],
  ['m-tiles', 'money', '', 'k', 'The day\'s cost, picks, metres and fixed cost, on any day', [187, 188], [['costing', null]]],
  ['m-cpp', 'money', '', 'k', 'Cost per pick made and folded, month to date, last month', [106], [['costing', 'Cost per pick made']]],
  ['m-rvc', 'money', '', 'k', 'Realisation against cost, day by day', [15, 83], [['costing', 'Realisation against cost per pick folded'], ['actions', null]], 'own'],
  ['m-fixvar', 'money', '', 'k', 'Fixed against variable cost', [84], [['costing', 'Fixed against variable cost']]],
  ['m-why', 'money', '', 'k', 'Why it moved, line by line', [85, 86], [['costing', 'Why cost per pick made moved']]],
  ['m-type', 'money', '', 'k', 'Cost per pick made by cost type', [87], [['costing', 'Cost per pick made by cost type']]],
  ['m-lines', 'money', '', 'k', 'Every expense line, day by day, and the month to date', [88], [['costing', 'Any single expense line']]],
  ['m-line2', 'money', '', 'k', 'Same day last month', [90], [['costing', null]]],
  ['m-targets', 'money', '', 'k', 'Where the saving is: the target cost, step by step', [16, 17, 91], [['actions', 'Where the saving is']]],
  ['r-kpi', 'money', '', 'r', 'Sale value, realisation, break-even and profit', [113], [['realisation', null]], 'own'],
  ['r-loom', 'money', '', 'r', 'Realisation and profit by loom, or by quality', [114], [['realisation', 'By loom / By head group']], 'own'],
  ['r-time', 'money', '', 'r', 'By loom over time', [115], [['realisation', 'By loom over time']], 'own'],
  ['r-wf', 'money', '', 'r', 'Per folded pick: sale value to profit', [116], [['realisation', 'Per folded pick: sale value to profit']], 'own'],
  ['r-width', 'money', '', 'r', 'By width', [117], [['realisation', 'By width']], 'own'],
  ['r-cov', 'money', '', 'r', 'Coverage: how much of the output has a price', [118], [['realisation', 'Coverage']], 'own'],
  ['r-corr', 'money', '', 'r', 'Corrections to past days', [119], [['realisation', 'Corrections']], 'own'],
  ['r-trend', 'money', '', 'r', 'Trend: realisation, profit, cost', [120], [['realisation', 'Trend']], 'own'],
  ['r-perq', 'money', '', 'r', 'Realisation and folded cost a pick, by quality', [92, 93], [['actions', null]], 'own'],
  ['r-days', 'money', '', 'r', 'Loom-days, one by one', [121], [['realisation', null]], 'own'],
  ['m-be', 'money', '', 'r', 'Break-even by day', [18, 94], [['actions', null]], 'own'],
  ['m-production', 'money', '', 'o', 'Production by quality', [95], [['costing', 'Production by quality head group']]],
  ['m-picks', 'money', '', 'o', 'Picks a day', [96], [['costing', 'Picks per day']]],
  ['m-metq', 'money', '', 'o', 'Metres a day, by quality', [97], [['costing', 'Metres per day, one head group']]],
  ['m-short', 'money', '', 'o', 'Folding shortage by day', [19, 98], [['actions', null]]],
  ['m-power', 'money', '', 'o', 'Power: units, rate, amount', [99], [['costing', 'Power']]],
  ['m-labour', 'money', '', 'o', 'Labour: heads, cost, a pick, a running loom', [100], [['costing', 'Labour']]],
  ['m-stock', 'money', '', 'o', 'Stock and dispatch', [101], [['costing', 'Stock and dispatch']]],
  ['m-bgrade', 'money', '', 'o', 'B grade: quality, loom, reason, day, register', [102], [['costing', 'Quality loss']]],
  ['m-checks', 'money', '', 's', 'Sheet checks: what the file has wrong', [103], [['costing', 'Sheet checks']], 'own'],
  ['m-recalc', 'money', '', 's', 'Plant file against the app\'s own working', [104], [['costing', 'Plant file vs recomputed']], 'own'],
  ['m-month', 'money', '', 's', 'The month: file against correct', [105], [['costing', 'Month to date: file vs correct']], 'own'],
  ['m-fh', 'money', '', 's', 'File health, the last 14 days', [107], [['costing', 'File health']], 'own'],
  ['m-rules', 'money', '', 's', 'Day rules: days left out and double pay', [108, 109], [['costing', 'Sheet checks']], 'own'],
  ['f-wait', 'fix', '', 't', 'Waiting for you: names, overrides and guessed links', [20, 131, 177, 178], [['actions', 'Needs a head group'], ['links', 'Names waiting for a fabric']], 'some'],
  ['f-links', 'fix', '', 'l', 'Head-group links, all of them', [127], [['links', 'Head-group links']]],
  ['f-guess', 'fix', '', 'l', 'Guessed links, and what they carry', [128], [['links', 'Guessed links report']]],
  ['f-direct', 'fix', '', 'l', 'Names linked straight to a fabric', [129], [['links', 'Names linked directly']]],
  ['f-two', 'fix', '', 'l', 'Head groups holding two qualities', [130], [['links', 'Head groups holding two qualities']], 'some'],
  ['f-desc', 'fix', '', 'a', 'Changes to names and descriptions', [139], [['approvals', 'Descriptive changes']]],
  ['f-rate', 'fix', '', 'a', 'Rate changes, with their effect before you approve', [140], [['approvals', null]]],
  ['f-cannot', 'fix', '', 'a', 'Changes the app cannot read', [141], [['approvals', 'Cannot read']]],
  ['f-rej', 'fix', '', 'a', 'Changes you rejected', [143], [['approvals', 'Rejected']], 'some'],
  ['f-fab', 'fix', '', 'm', 'Fabrics: price, PPI, yarn cost, realisation', [132, 133], [['masters', 'Fabrics']]],
  ['f-yarn', 'fix', '', 'm', 'Yarns and their rates', [134, 189], [['masters', 'Yarns']]],
  ['f-notin', 'fix', '', 'm', 'Fabrics not brought in', [135], [['masters', 'Not imported']]],
  ['f-switch', 'fix', '', 'm', 'Switches: pause the sync, switch realisation off', [136], [['masters', 'Switches']]],
  ['f-hist', 'fix', '', 'm', 'History of every change', [137, 142], [['masters', 'History'], ['approvals', null]]],
  ['f-first', 'fix', '', 'm', 'First import', [138], [['masters', null]]],
  ['f-tgt', 'fix', '', 'g', 'Set the targets: CFM and RPM for each quality', [123], [['targets', 'Targets by head group']]],
  ['f-rule', 'fix', '', 'g', 'Compressor power rule', [124], [['targets', 'Compressor power rule']]],
  ['f-rtgt', 'fix', '', 'g', 'Realisation targets, and the mix of looms you want', [125], [['targets', 'Realisation targets']], 'adm'],
  ['f-issues', 'fix', '', 'x', 'Data issues, every open one', [180], [['brief', null]], 'own'],
  ['f-30', 'fix', '', 'x', 'Files of the last 30 days', [144, 145], [['data', 'Last 30 days'], ['data', 'Files per day']]],
  ['f-prod', 'fix', '', 'x', 'Production check: loom readings against the costing file', [22, 154], [['data', 'Production check: loom readings vs the costing file']]],
  ['f-miss', 'fix', '', 'x', 'Missed loom readings', [146], [['data', 'Missed loom readings']]],
  ['f-over', 'fix', '', 'x', 'Loom quality overrides', [147], [['data', 'Loom quality overrides']]],
  ['f-days', 'fix', '', 'x', 'Days, and every file read', [148, 149], [['data', 'Days'], ['data', 'Files']]],
  ['f-alerts', 'fix', '', 'x', 'Other alerts', [150], [['data', 'Other alerts']]],
  ['f-back', 'fix', '', 'x', 'Backup, and reload the data', [151, 152], [['data', 'Backup age'], ['data', 'Reload data', 'adm']]],
  ['f-set', 'fix', '', 'x', 'Settings in use', [153], [['data', 'Settings in use']]],
  ['f-read', 'fix', '', 'h', 'Reads of Fabric Database', [155, 156], [['fabric', 'Recent reads']]],
  ['f-flag', 'fix', '', 'h', 'Fabrics flagged, and why; Fabric Database against the app', [4, 157, 181], [['fabric', 'Fabrics'], ['brief', null]]],
  ['f-stop', 'fix', '', 'h', 'When a read stops: what would have changed', [158, 159], [['fabric', 'About this read']]],
  ['f-req', 'fix', '', 'u', 'Requests to join, and people who need a new role', [160, 161], [['access', 'Requests']]],
  ['f-people', 'fix', '', 'u', 'People, roles, and add someone', [162, 163, 164, 165], [['access', 'People']]]
].map(([key, page, ms, g, t, rows, now, only]) => ({key, page: page.split(' '), ms: ms ? ms.split(' ') : [], g: NP_G[g], t, rows, now, only: only || ''}));
const NP_BY = new Map(NP_CARDS.map((c) => [c.key, c])), NP_BUILT = {};   // NP_BUILT: key → () → the card's body, once a round has built it
// The rest of the checklist: rows that are no card of a drawer. brief: the Daily Brief's own page and its line on each page; money: Money's own sections (page_money.js; 89, Fixed-cost absorption, is the picks line of Why it moved and "All fixed lines" of the cost chart: app audit change 22); loom: the loom's own page; ask, guide: their own pages; frame: this frame's own controls
const NP_STAY = {brief: [5, 29, 179], money: [89, 110, 111, 122, 199, 200], loom: [166, 167, 168, 190], guide: [171], ask: [191], frame: [192, 193, 194, 195, 196, 197]};
const npMay = (only) => only === 'own' ? stMoney() : only !== 'adm' || fxIsAdmin(), npNow = (c) => c.now.filter(([t, , only]) => (t === 'hg' || tabAllowed(t)) && npMay(only)), npSee = (c) => npMay(c.only) && npNow(c).length > 0;
const npDeepOf = (p = npPage(), m = npMeas()) => NP_CARDS.filter((c) => c.page.includes(p) && (p !== 'floor' || !c.ms.length || c.ms.includes(m)) && npSee(c));
// To an old tab and its card from a new page: one step of the history, so Back comes back here
function npOldGo(t, name) { npKeep(); history.pushState(null, '', '#' + t); if (name) { setTab(t); navGoCard(t, name); } else setTab(t); }
// The cards are drawn by the old tabs' own functions, which name the old tabs and the tiles over them; under All analysis each is said as the new page has it (MB9). [what, instead, the page alone it holds on]: Today has its
// tiles still, in Every figure of the day. A card drawn again on its own comes here too (cardFn, model.js)
const NP_SAY = [[/\bthe reference picked at the top\b/g, 'the reference picked'], [/\bsee Coverage on (?:the Realisation|this) tab/g, 'see Coverage, under All analysis on Money'], [/\bas on Actions → Beams and Beam stops on Stops/g, 'as Beams on Today'], [/, so Powered down here is less than the tile on Actions when a loom was off for its beam/g, ''],
  [/\bBeam stops on Stops counts/g, 'Beam stops under Where the 24 hours went counts'], [/\bBeam stops on the Stops tab are/g, 'Beam stops under Where the 24 hours went are'], [/\bas the warp yarn on Warp breaks does/g, 'as the warp yarn does in By warp type and warp yarn, under Warp breaks'], [/\b(on|from) the Realisation tab/g, '$1 Money'], [/, the Realisation tab\)/g, ', as on Money)'], [/\bcards on this tab/g, 'cards on this page'],
  [/\bthe tab's period/g, 'the period above'], [/\bBy warp type \(Warp breaks\)/g, 'By warp type, under Warp breaks'], [/\bTab's period/g, 'Period above'], [/\bLoom-wise shows its looms/g, 'Loom by loom shows its looms'], [/\bsee Loom-wise\b/g, 'see Loom by loom'], [/\bWhat is behind it\b/g, 'What is behind the weft breaks'], [/\bthis tab\b/g, 'this page'],
  [/, as (?:on )?the tiles?(?= \(|[.;])/g, '', 'floor'], [/ The tiles? above stays? on [^.]+\./g, '', 'floor'], [/, as the Average CFM per loom tile/g, '', 'floor'], [/\bthe Total CFM consumption tile/g, 'the Total', 'floor'], [/\bThe rows add up to the Powered down tile\./g, 'The rows add up to all the time powered down that day, the time off for a beam in it.', 'floor'], [/\bsee Looms to fix first\b/g, 'see Looms to fix first, under Weft breaks', 'floor'], [/\bthe Floor ladder on Pressure/g, 'Floor ladder, under All analysis', 'floor'], [/\bsee Floor by day\b/g, 'see Floor pressure by day and shift', 'floor'], [/, as on Costing\b/g, '', 'floor'], [/\bsee Other lost time on Stops/g, 'see Other lost time, loom by loom, under Efficiency', 'floor'], [/\bthe Gating plan on Actions/g, 'the Gating plan on Today', 'floor'], [/\bsee Beams on Actions/g, 'see Beams on Today', 'floor'], [/\bRealisation lost to beam stops(?: on Money)?(?=,| counts them)/g, 'Realisation lost to beam stops, under Beam changes', 'floor'], [/\bsee Break rate by beam above\b/g, 'see Break rate by beam, under Warp breaks', 'floor'], [/\bBy loom \/ By head group(?= on Money)/g, 'Realisation and profit by loom, or by quality,', 'floor']];
function npSay(root) {
  if (!npIs() || !root || root.nodeType !== 1) return root; const p = npPage(), L = NP_SAY.filter((s) => !s[2] || s[2] === p), say = (t) => L.reduce((a, [x, y]) => a.replace(x, y), t), T = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = T.nextNode(); n; n = T.nextNode()) { const v = say(n.data); if (v !== n.data) n.data = v; }
  for (const e of [root, ...root.querySelectorAll('[title],[aria-label],[data-tip]')]) for (const k of ['title', 'aria-label', 'data-tip']) { const o = e.getAttribute(k), v = o && say(o); if (v && v !== o) e.setAttribute(k, v); }
  return root;
}
const NP_LINK = new Set();   // the rows a link opened: for the visit, since a link never changes a saved choice
const npRowOn = (c) => !!NPS.open[c.key] || NP_LINK.has(c.key), npRowSet = (c, on) => { NP_LINK.delete(c.key); if (on) NPS.open[c.key] = 1; else delete NPS.open[c.key]; };
function npCardRow(c) {
  const on = npRowOn(c), now = npNow(c), nm = (t) => t === 'hg' ? 'the quality\'s sheet' : TITLES[t], built = NP_BUILT[c.key], id = 'ab-' + c.key;
  const flip = () => { npRowSet(c, !on); npSave(); const e = document.getElementById('a-' + c.key); if (e) { const n = npCardRow(c); e.replaceWith(n); n.querySelector('.anh').focus({preventScroll: true}); } };
  const go = ([t, name]) => el('button', {type: 'button', class: 'link', text: t === 'hg' ? 'Open the quality\'s sheet ›' : name ? `Open ${TITLES[t]}: ${name} ›` : `Open ${TITLES[t]} ›`, onclick: () => t === 'hg' ? NPQ && openHg(NPQ.hg, NPQ.w, D.latest) : npOldGo(t, name)});
  return el('section', {class: 'ldc anc', id: 'a-' + c.key, 'aria-label': c.t}, el('button', {type: 'button', class: 'anh', 'aria-expanded': on ? 'true' : 'false', 'aria-controls': id, onclick: flip}, el('h3', {text: c.t}), el('span', {class: 'ldn', text: built ? '' : `now on ${[...new Set(now.map(([t]) => nm(t)))].join(' and ')}`})),
    on ? el('div', {class: 'anb' + (built ? ' own' : ''), id}, built ? [built()].flat().filter(Boolean).map(npSay) : [el('p', {class: 'ldn', text: `This card has not moved here yet.${c.only === 'some' ? ' It is on its tab only when there is something in it.' : ''} Next: open it where it is today.`}), ...now.map(go)]) : null);
}
const npDeepT = () => npPage() === 'daily' ? 'Also in the brief' : 'All analysis';
function npDeep() {
  const L = npDeepOf(); if (!L.length) return null; const G = new Map(); for (const c of L) { if (!G.has(c.g)) G.set(c.g, []); G.get(c.g).push(c); }
  if (NP_CARD && NP_BY.has(NP_CARD)) NP_LINK.add(NP_CARD);
  const openAll = L.every(npRowOn);
  return el('section', {class: 'deep', id: 's-deep', 'aria-label': npDeepT()}, el('div', {class: 'deeph'}, el('h2', {text: npDeepT()}), el('span', {class: 'ldn', text: `${npUnitN(L.length, 'cards')}, nothing left out`}),
    el('button', {type: 'button', class: 'link', text: openAll ? 'Close all' : 'Open all', onclick: () => { for (const c of L) npRowSet(c, !openAll); npSave(); npRe('.deeph .link'); }})),
    ...[...G].flatMap(([g, X]) => [g ? el('p', {class: 'deepg', text: g}) : null, el('div', {class: 'deepl'}, X.map(npCardRow))]).filter(Boolean));
}

// ================================================================ 8. What nav.js asks
const NP_PAGES = {today: () => pageToday(), ...Object.fromEntries(NP_FLOOR.map((t) => [t, () => pageFloor()])), qualities: pageQualities, q: pageOneQual, fix: pageFix};   // Money: page_money.js
NP_WANT = npRoute(location.hash.slice(1)) ? location.hash.slice(1) : null;
