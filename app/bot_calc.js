// W2 Looms · app/bot_calc.js — the ask bot's tools and its figure checker (B chain BOT-1, Divyam 21 Dec 2026; design
// claude/2026-12-21_ask-bot-design.md sections 4 and 6). Pure functions, no DOM and no page state, loaded by the app after
// brief_calc.js and under Node by the tests. Admin only: the page (BOT-2) calls them only when fxIsAdmin() is true.
// The model picks tools and writes words; it never does arithmetic. Every figure a tool returns is the Daily Brief's figure
// (bcBase / bcFig / bcStat in brief_calc.js, which the brief's check ties to the screens), printed as the app prints it, with
// its days, and its why and next step when there is none (never 0). No tool returns a rate, a price, a master value, a
// passcode or an email. botCheck refuses an answer holding a number no tool returned, at the rounding written.
'use strict';

const BOT_V = 1;
const BOT_LIM = {text: 1800, ask: 200, choice: 40, choices: 4, links: 4, label: 60, daily: 62, rows: 72, find: 8, events: 40, checks: 6, visuals: 2, doubts: 3};
// The base the tools work on: the brief's base from the data the page has loaded (inp as bcPack's: loom, costing, masters,
// targets, tg, single, rates, corrections, issues)
// BM chain BM1 (22 Dec 2026): the loom-days behind a base, kept beside it (never in it, so the brief's pack is not touched), for a
// loom's qualities in any window
const BOT_SRC = new WeakMap();
function botBase(inp) { const P = bcBase(inp); BOT_SRC.set(P, {recs: (inp.loom && inp.loom.loomdays) || [], loom: inp.loom || {}, wcost: inp.wcost || null, briefs: inp.briefs || []}); return P; }   // BM2: loom, for the beams tool

// ---------------------------------------------------------------- figures: the brief's, plus the bot's own cpicks
// cpicks: the picks in the costing file (lakh a day, floor), as the Production check's costing side
const BOT_CPICKS = {name: 'Picks in the costing file', unit: 'lakh a day', dp: 2, side: 'cost', agg: 'mean', good: 1, add: true, lv: ['floor']};
// B chain COV: the bot's figures beyond the brief's BC_FIGS, one list (each has its reason in BOT_FIG_OUT, beside the tools)
// Round MB13B (MB9's call): the picks lost to speed, to efficiency and to the two together, as Floor's tables (calc.js lostOver): each loom, each day, Running only, against its quality's benchmark (efficiency: the app's own line, as Floor's ldBm, so a cloth too new for a benchmark counts there too), then added. vsref: held to its quality's reference, so a doubt on which quality a loom ran is one on the floor's too
// The three hold the same picks, so none is ever added to another (prompt.js says so)
const BOT_LOSTF = (name) => ({name, unit: 'lakh a day', dp: 2, side: 'loom', agg: 'mean', good: -1, vsref: 1, lv: ['floor', 'width', 'quality', 'loom']});
const BOT_LOST = {rpm_lost: 'rpm', eff_lost: 'eff', erpm_lost: 'erpm'};   // the figure each is worked on
const BOT_XFIGS = {cpicks: BOT_CPICKS, rpm_lost: BOT_LOSTF('Picks lost to speed below the benchmark RPM'), eff_lost: BOT_LOSTF('Picks lost to efficiency below its line'), erpm_lost: BOT_LOSTF('Picks lost to effective RPM below the benchmark, speed and efficiency together')};
const botLostNo = (fig) => `under ${CQ_MIN_H} running hours outside a changeover, or ${fig === 'eff_lost' ? 'no head group' : 'no benchmark yet'}`;   // why a loom cannot be judged
const botFigDef = (P, fig) => Object.prototype.hasOwnProperty.call(BOT_XFIGS, fig) ? BOT_XFIGS[fig] : bcFigDef(P, fig);
const botX = (fig) => Object.prototype.hasOwnProperty.call(BOT_XFIGS, fig);
// O (bcOut): the entries a data check questions, left out: whole days, and the loom-days of a loom or a quality
function botLostVal(P, fig, lv, from, to, O) {
  const L = (BOT_SRC.get(P) || {}).loom || {}, ds = bcWinDays(P, 'loom', from, to), k = bcLvKind(lv), p = String(lv).split('|'), m = BOT_LOST[fig]; if (!ds.length) return {v: null, n: 0, of: 0, w: 0};
  if (!P.bmk) Object.defineProperty(P, 'bmk', {value: new Map((L.benchmarks || []).map((b) => [`${b.width}|${b.hg}`, b]))});   // beside the base, never in what is sent
  const ref = (w, hg) => { const b = P.bmk.get(`${w}|${hg}`); return m === 'eff' ? EFF_BAD() : b ? b[m] : null; }, per = pagePer(L, ds[ds.length - 1], 'dates', {from: ds[0], to: ds[ds.length - 1]});
  if (O && O.all.size) { per.days = per.days.filter((d) => !O.all.has(d)); per.w = per.days.length === 1 ? 1 : per.days.reduce((a, d) => a + cqDayWt(L, d), 0); }
  const out = (x) => { const I = O && O.ld.get(x.date) && O.ld.get(x.date).get(+x.loom), R = P.lds && P.lds.d[x.date]; return !!I && [...I].some((i) => R[i][2] >= 0 && P.lds.lv[R[i][2]] === `q|${x.width}|${x.hg}`); };
  const r = lostOver(L, per, m, ref, (x) => (k === 'floor' || (k === 'loom' ? String(x.loom) === p[1] : String(x.width) === p[1] && (k === 'width' || x.hg === p.slice(2).join('|')))) && !out(x));
  return {v: r.v == null ? null : r.v / 1e5, n: r.n, of: ds.length, w: r.n, ...(r.v == null ? {why: `no loom on it can be judged on these days: ${botLostNo(fig)}`} : {}), ...(r.v != null && r.left ? {unj: r.left} : {})};
}
function botVal(P, fig, lv, from, to, O) {   // O: as botLostVal's
  if (BOT_LOST[fig]) return botLostVal(P, fig, lv, from, to, O);
  if (fig !== 'cpicks') return bcFig(P, fig, lv, from, to);
  const ds = bcWinDays(P, 'cost', from, to), v = ds.map((d) => P.cost[d].pk / 1e5).filter(bcOk);
  return {v: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, n: v.length, of: ds.length, w: v.length};
}
function botDayVals(P, fig, lv, from, to, O) {
  const F = botFigDef(P, fig); if (!F) return [];
  return bcWinDays(P, F.side, from, to).map((d) => [d, botVal(P, fig, lv, d, d, O).v]);
}
const botR = (x) => bcOk(x) ? +x.toPrecision(10) : null;
const botDm = (d) => { const t = new Date(d + 'T00:00:00Z'); return t.getUTCDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][t.getUTCMonth()]; };
const botNDays = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;
const botIsDay = (d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d));
// The same number of days just before a window
const botVsOf = (from, to) => ({from: bcAdd(from, -botNDays(from, to)), to: bcAdd(from, -1)});
// MB5 (app audit change 34): with no vs asked, one day is set against the average of the 7 plant days before it, as every tile's arrow; a longer window against the same number of days before
const botVsDef = (P, from, to) => (from === to && bcPrior(P, to) ? (({from: a, to: b}) => ({from: a, to: b}))(bcPrior(P, to)) : botVsOf(from, to));
const BOT_VS7 = 'the average of the 7 plant days before the day, as the tiles\' arrows; a day with no figure is left out';
const botVsNote = (P, from, to, vs) => (bcIs7(P, {from, to, vs}) ? {vs_note: BOT_VS7 + (bcIsShut(P, to) ? '. One shift was shut on the day, so its amounts are set against half that average (say so)' : '')} : {});
// The figure in the vs window; over the 7 plant days before one day, the tiles' own average (bcAvg7)
// … of the costing file's picks, a day with a shut shift a half, as the Picks tile on Costing (costPrior)
const botAvg7 = (P, fig, lv, vs, day, O) => { const wt = (d) => bcIsShut(P, d) ? 0.5 : 1; return priorMean(botDayVals(P, fig, lv, vs.from, vs.to, O).map(([d, v]) => [v, wt(d)]), wt(day)); };
const botBrkT = (P, fig, lv, from, to) => { const x = bcBrkE(P, fig, lv, from, to); return bcBrkTxt(x.nb, x.rate); };   // Divyam, 30 Dec 2026: the number of breaks and the rate, small behind breaks a loom a day
function botVsRec(P, fig, lv, from, to, vs) {
  const b = botRec(P, fig, lv, vs.from, vs.to), a = b.v != null && bcIs7(P, {from, to, vs}) ? (botX(fig) ? botAvg7(P, fig, lv, vs, to) : bcAvg7(P, fig, lv, to)) : null;
  return a && bcOk(a.v) ? Object.assign(b, {v: botR(a.v), shown: botShow(botFigDef(P, fig), a.v) + botBrkT(P, fig, lv, vs.from, vs.to), n: a.n}) : b;
}

// ---------------------------------------------------------------- the app's printers
const BOT_SHORT = {'lakh a day': 'lakh', 'metres a day': 'metres a day'};
// A figure as the app prints it: kind 'v' (the value), 'chg' (a change: signed, % figures in points), 'pct' (a % change),
// 'tot' (a total over the window: the unit without "a day")
function botShow(F, v, kind = 'v') {
  if (kind === 'gap') return bcOk(v) ? (v > 0 && /[1-9]/.test(fwN(v, 1)) ? '+' : '') + fwN(v, 1) + '%' : 'no figure';   // BM1: a gap to a target or benchmark, signed
  if (!F || !bcOk(v)) return 'no figure';
  if (kind === 'pct') return (v > 0 && /[1-9]/.test(fwN(v, 1)) ? '+' : '') + fwN(v, 1) + '%';
  const sg = (s) => kind === 'chg' && v > 0 && /[1-9]/.test(s) ? '+' + s : s;
  const u = kind === 'tot' ? F.unit.replace(/ a day$/, '') : F.unit;
  if (u === BK_TB && kind === 'v' && v > BK_XMAX) return `over ${BK_XMAX} ${u}`;   // MB5 (29)
  if (u.startsWith('₹')) return sg(fcLk(v)) + (fcLkU(v) ? ' lakh' : '') + u.slice(1);
  if (u === '%' || u.startsWith('% of')) return sg(fwN(v, F.dp)) + (kind === 'chg' ? ' points' : '%');
  return sg(fwN(v, F.dp)) + ' ' + (kind === 'tot' && u === 'lakh' ? 'lakh' : BOT_SHORT[u] || u);
}
const botTimes = (x) => x > BK_XMAX ? `over ${BK_XMAX} ${BK_TB}` : `${fwN(x, 1)} ${BK_TB}`;   // MB5 (29): a break rate against its benchmark
const botRsShow = (x) => bcOk(x) ? fcLk(x) + (fcLkU(x) ? ' lakh' : '') + ' a day' : 'no figure';
// BM1 (his rule: every loom carries its quality): a loom is named with the qualities it ran in the window asked (most run minutes
// first; loomQuals and loomQStr, as the screens), or with its latest day's when no window is given
function botLoomQ(P, n, from, to) {
  const src = BOT_SRC.get(P), lv = 'l|' + n;
  if (src && botIsDay(from)) return loomQStr(loomQuals(src.recs, n, from, to || from));
  return ((P.levels || {})[lv] || {}).q || '';
}
function botLvName(P, lv, from, to) {
  if (lv === 'floor') return 'the floor';
  if (bcLvKind(String(lv)) !== 'loom') return bcLvName(lv, P);
  const q = botLoomQ(P, lv.slice(2), from, to);
  return `loom ${lv.slice(2)}${q ? ` (${q})` : ''}`;
}

// ---------------------------------------------------------------- why a window has no figure, with its next step
function botSpanOf(P, side) { const ds = side === 'loom' || side === 'money' ? P.days : Object.keys(P.cost).sort(); return {a: ds[0] || null, b: ds[ds.length - 1] || null}; }
function botNoWhy(P, F, fig, lv, from, to) {
  if (!F) return {why: `There is no figure "${fig}".`, next: 'Use find (kind figure) or the figure list in the context.'};
  const k = bcLvKind(String(lv || ''));
  if (!k || (k !== 'floor' && !(P.levels || {})[lv])) return {why: `There is no level "${lv}" in the data.`, next: 'Use find to get the id of a quality, loom or width.'};
  if (!F.lv.includes(k)) return {why: `${F.name} is not worked on ${botLvName(P, lv)}.`, next: `Ask about it on ${F.lv.join(' or ')}.`};
  if (!botIsDay(from) || !botIsDay(to) || from > to) return {why: 'The window needs from ≤ to, as YYYY-MM-DD.', next: 'Ask with dates.'};
  if (F.side === 'money' && !P.money) return {why: 'The money figures need the fabric masters, which are not loaded on this page.', next: 'Open Money once, then ask again.'};
  const s = botSpanOf(P, F.side);
  if (!s.a) return {why: F.side === 'cost' ? 'There is no costing day in the data.' : 'There is no loom day in the data.', next: 'Wait for the next Daily run.'};
  if (P.day && to > P.day) return {why: `The data reaches ${botDm(P.day)} only (the latest loom day).`, next: `Ask about days up to ${botDm(P.day)}.`};
  if (from < s.a) return F.side === 'cost'
    ? {why: `Costing figures start on ${botDm(s.a)}.`, next: `Ask about a day from ${botDm(s.a)} on.`}
    : {why: `${F.side === 'money' ? 'Money' : 'Loom'} figures reach back to ${botDm(s.a)} only (the loom data's 60 days).`, next: `Ask about a day from ${botDm(s.a)} on.`};
  return null;
}
// One figure on one level over a window: {fig, name, lv, level, from, to, v, shown, unit, n, of, doubt, why?, next?}
const BOT_PF = ['sale', 'real', 'real_fp', 'real_ld', 'coverage', 'be', 'sale_pace', 'real_pace'];
function botRec(P, fig, lv, from, to) {
  const F = botFigDef(P, fig), base = {fig, name: F ? F.name : fig, lv, level: botLvName(P, String(lv || ''), from, to), from, to};
  const no = botNoWhy(P, F, fig, lv, from, to);
  if (no) return Object.assign(base, {v: null, shown: 'no figure', unit: F ? F.unit : null, n: 0, of: 0, doubt: []}, no);
  const r = botVal(P, fig, lv, from, to);
  const o = Object.assign(base, {v: botR(r.v), shown: botShow(F, r.v) + (BC_BRK[fig] && bcOk(r.v) ? bcBrkTxt(r.nb, r.rate) : ''), unit: F.unit, n: r.n, of: r.of, doubt: botDoubt(P, fig, lv, from, to)}, r.unj ? {left_out: `${r.unj} loom${r.unj === 1 ? '' : 's'} that cannot be judged on these days (${botLostNo(fig)})`} : {}, bcOk(r.v) ? botGuessed(P, fig, lv, from, to) : {}, bcOk(r.v) && r.np_txt ? {not_priced: `${r.np_txt}: their cost counts, their realisation is not known`} : {}, bcOk(r.v) && r.na ? {left_out: `${r.na} loom${from === to ? '' : '-day'}${r.na === 1 ? '' : 's'} with no CFM reading: no loom cost, so in neither the profit nor the looms`} : {},
    bcOk(r.v) && r.held && !r.caught ? {held_at: `held at ${botDm(r.held)}, ${r.forced ? `the day nearest to normal of the last ${LIM('fold_held_max')} costing days, as folding has been off its normal on each of them` : 'the last day folding was caught up'}`} : {}, bcOk(r.v) ? botPaceOf(F, r) : {}, bcOk(r.v) && r.price_changed ? {price_changed: 'its price changed in these days: each day is worked at its own, and the share is of the price in force on the last of them'} : {},
    bcOk(r.v) && r.other_ld ? {other_ld: `${r.other_ld} loom-day${r.other_ld === 1 ? '' : 's'} on another fabric record, left out of its price`} : {});   // MB1: Over break-even; MB3: Folding % at the held day
  // MB2: picks, looms and rupees that hold the plant's own figure for a loom whose reading is missing say so, always
  if (bcOk(r.v) && (fig === 'picks' || fig === 'looms' || (F.side === 'money' && BOT_PF.includes(fig)))) { const t = bcPfTxt(bcPfIn(P, lv, F.pace ? bcPaceFrom(r, to) : from, to)); if (t) o.plant_figure = t; }   // MB4: a pace rests on the month and its 7 plant days
  if (BOT_GAPF[fig]) {
    const G = bcGapSides(P, fig, lv, from, to);
    if (!bcOk(r.v)) return r.of ? Object.assign(o, botGapWhy(P, fig, lv, from, to, G)) : Object.assign(o, {why: `There is no loom day between ${botDm(from)} and ${botDm(to)}.`, next: 'Ask about other days.'});
    o.n = G.n;   // the days with a gap, not every day it ran
    // a gap goes with both its numbers, on the gap's own loom-days, so the three tie
    if (BOT_GAPF[fig].gap) Object.assign(o, {now_v: botR(G.now), now_shown: botShow(BC_FIGS.erpm, G.now), ref_v: botR(G.ref), ref_shown: botShow(BC_FIGS.erpm, G.ref), gap_shown: botGapShown(fig, G)});
    return o;
  }
  if (!bcOk(r.v) && F.beam && r.of) return Object.assign(o, botBeamWhy(P, fig, to, from));   // BM2
  if (!bcOk(r.v) && F.wf && r.why && r.of) return Object.assign(o, {why: `${botLvName(P, lv, from, to)}: ${r.why}.`, next: 'Ask for its weft breaks a loom a day (weft_ld) instead.'});   // CQ3
  if (!bcOk(r.v) && (F.comp || F.press || F.gs) && r.why) return Object.assign(o, {why: `${botLvName(P, lv, from, to)}: ${r.why}.`, next: F.comp ? 'Ask for Compressor kWh over expected, or over other days.' : 'Ask over other days.'});   // CQ4
  if (!bcOk(r.v) && (F.ro || fig === 'chg_h') && r.why && r.of) return Object.assign(o, {why: `${botLvName(P, lv, from, to)}: ${r.why}.`, next: r.low != null ? 'Ask over more days, or for the As run figure.' : 'Ask for the As run figure.'});   // CQ2
  if (!bcOk(r.v) && r.why && r.of && (F.pace || fig === 'price_room' || fig === 'price_floor')) return Object.assign(o, {why: `${botLvName(P, lv, from, to)}: ${r.why}.`, next: F.pace ? (/^under/.test(r.why) ? `Ask once there are ${PACE_N} plant days with a figure, or for the month to date.` : 'Ask over the last days that have a figure.') : r.nolc ? 'Ask over more days, such as the month to date.' : 'See Coverage on Realisation, or ask over other days.'});   // MB4
  if (!bcOk(r.v) && BOT_LOST[fig] && r.of) return Object.assign(o, {why: `${botLvName(P, lv, from, to)}: ${r.why}.`, next: 'Ask over more days.'});   // MB13B
  if (!bcOk(r.v)) Object.assign(o, r.of ? {why: `No figure on these days: ${botLvName(P, lv)} has no ${F.side === 'loom' ? 'loom reading' : F.side === 'money' ? 'priced day' : 'costing figure'} for ${F.name} in the window.`, next: 'Ask about days it ran, or about another level.'}
    : {why: `There is no ${F.side === 'loom' ? 'loom' : 'costing'} day between ${botDm(from)} and ${botDm(to)}.`, next: 'Ask about other days.'});
  return o;
}
// MB4: what a pace is made of, so that the answer says it as one: the month so far, a day over the last plant days, the days left, and the days of the month with no figure
function botPaceOf(F, r) {
  const p = r.pace; if (!p) return {};
  const m = (v) => !bcOk(v) ? 'no figure' : F.pace === 'cpp' ? `${fwN(v, 2)} paise` : fcLk(v) + (fcLkU(v) ? ' lakh' : ''), left = `${p.left} day${p.left === 1 ? '' : 's'} left`;
  return {pace: Object.assign({say: 'a pace, never a forecast', so_far: `${m(p.so)} over ${p.sd} day${p.sd === 1 ? '' : 's'}, to ${botDm(p.sto)}`, a_day: bcOk(p.avg) ? `${m(p.avg)}${F.pace === 'cpp' ? '' : ' a day'} over the last ${PACE_N} plant days (${botDm(p.a0)} to ${botDm(p.a1)})` : null, days_left: left}, p.halves && p.halves.length ? {half_days: `${p.halves.map(botDm).join(', ')}: the plant was shut in one shift, so half a day in the average`} : {}, p.gaps.length ? {no_figure: p.gaps.map(botDm).join(', ')} : {},
    p.unrec > 0 ? {counts: `the priced looms' profit, less ${m(p.unrec)} of loom cost not recovered so far (${p.np_txt}), with no realisation beside it: lower than the plant's real profit`} : p.priced != null && p.priced < 0.995 ? {counts: `only what is priced: ${(100 * p.priced).toFixed(0)}% of the month's picks so far`} : {})};
}
// BM1: the figures measured against a target or a benchmark. A gap prints as "1,036 RPM against a target of 1,117 RPM, −7.2%";
// with none, the why says which side is missing (and says "no saved target" only when there is none)
const BOT_GAPF = {erpm_gap_t: {gap: true, ref: 'target'}, erpm_gap_b: {gap: true, ref: 'benchmark'}, erpm_t: {gap: false, ref: 'target'}, erpm_b: {gap: false, ref: 'benchmark'}};
const botGapShown = (fig, G) => `${botShow(BC_FIGS.erpm, G.now)} against a ${BOT_GAPF[fig].ref} of ${botShow(BC_FIGS.erpm, G.ref)}, ${botShow(null, G.gap, 'gap')}`;
function botGapWhy(P, fig, lv, from, to, G) {
  const n = botLvName(P, lv, from, to), t = BOT_GAPF[fig].ref === 'target';
  if (G.why === 'ref') return t ? {why: `${n} has no saved target RPM on the days it ran.`, next: 'Set it on Targets.'} : {why: `${n} has no benchmark effective RPM on the days it ran.`, next: 'See Qualities: a quality gets a benchmark after enough loom-days.'};
  if (G.why === 'min') return {why: `${n} has no loom-day of ${MIN_RUN()} minutes or more with a head group in the window, so nothing is measured against its ${BOT_GAPF[fig].ref}.`, next: 'Ask about other days.'};
  return {why: `${n} did not run on these days.`, next: 'Ask about days it ran, or about another level.'};
}
// Round GL1 (guessed links design 6): a money figure priced partly on a guessed link carries guessed (its share of the priced
// picks, %) and guessed_shown, which the model must say ("rests on a guessed link"); none: nothing added
function botGuessed(P, fig, lv, from, to) {
  const g = botX(fig) ? 0 : bcGuessedOf(P, fig, lv, from, to);
  if (!(g > 0)) return {};
  const pc = Math.max(1, Math.round(g * 100));
  return {guessed: pc, guessed_shown: `${pc}% of its priced picks rest on a guessed link (not yet approved)`};
}
// MB5 (18): the brief's own rule (bcDue): a check is named only where leaving out what it questions turns the figure or moves it by a tenth; vs: the same for its change against that window
function botDoubt(P, fig, lv, from, to, vs) {
  const f = fig === 'cpicks' ? 'prod_m' : fig, own = BOT_LOST[fig] ? {own: {F: botFigDef(P, fig), as: BOT_LOST[fig], val: (O) => {   // the picks lost themselves, worked again: a loom hardly moves the average speed, and may hold most of what it lost
    const at = (a, b) => botLostVal(P, fig, lv, a, b, O).v, v = at(from, to), b = vs ? at(vs.from, vs.to) : 0, a = vs && b != null && bcIs7(P, {from, to, vs}) ? botAvg7(P, fig, lv, vs, to, O).v : null, w = bcOk(a) ? a : b;   // against what the answer sets it against (botVsRec): half the average when the day had a shift shut
    return bcOk(v) && bcOk(w) ? v - w : null; }}} : {};
  return (vs || own.own ? bcDue(P, {fig: f, lv, from, to, ...(vs ? {stat: 'change', vs} : {stat: 'value'}), ...own}) : bcDoubtOf(P, f, lv, from, to)).slice(0, BOT_LIM.checks).map((c) => ({kind: c.name || c.kind, what: c.what, next: c.next}));
}
// MB5 (18): the figure stands but its change against vs does not: doubt_move names the checks
function botMoved(P, r, fig, lv, from, to, vs) { if (!bcOk(r.change) || !botIsDay(vs.from) || (r.doubt || []).length) return; const d = botDoubt(P, fig, lv, from, to, vs); if (d.length) r.doubt_move = d; }
// The value against vs: its change, % change, better or worse by the figure's own direction
function botMove(P, F, a, b) {
  const ch = bcOk(a) && bcOk(b) ? a - b : null, pc = bcOk(ch) && b !== 0 ? ch / Math.abs(b) * 100 : null;
  return {change: botR(ch), change_shown: bcOk(ch) ? botShow(F, ch, 'chg') : 'no figure', pct_change: botR(pc), pct_shown: bcOk(pc) ? botShow(F, pc, 'pct') : 'no figure',
    better: !bcOk(ch) || !F.good ? null : ch * F.good > 0 ? 'better' : ch * F.good < 0 ? 'worse' : 'same'};
}
// Rupees a day a move is worth, at the window's own days: money as it is; per folded pick × the window's A-grade folded picks a
// day; a loom a day × its looms; a cost per pick × the window's picks a day (folded picks for folded cost)
function botRs(P, fig, lv, from, to, dv) {
  const F = botFigDef(P, fig); if (!F || !bcOk(dv) || fig === 'cpicks' || F.pace) return null;   // MB4: a pace is for the month, not a day, and carries no picks
  if (F.unit.startsWith('₹ a day')) return Math.abs(dv);
  if (/paise/.test(F.unit)) { const f = bcFig(P, fig, F.side === 'money' ? lv : 'floor', from, to); return f.n > 0 && bcOk(f.w) ? Math.abs(dv) * f.w / f.n / 100 : null; }
  if (F.unit === '₹ a loom a day') { const l = bcLvKind(lv) === 'loom' ? 1 : bcFig(P, 'looms', lv, from, to).v; return bcOk(l) ? Math.abs(dv) * l : null; }
  return null;
}

// ---------------------------------------------------------------- 4.1 "Notable": one fixed rule
// Both hold: the % change against vs is 10% or more (either way), and the window's figure sits 2 or more robust units
// (median, 1.4826 × MAD, 5 days at least: bcRobust) from the level's own daily figures over the 30 days before the window.
function botNotable(P, fig, lv, from, v, vsv) {
  const pc = bcOk(v) && bcOk(vsv) && vsv !== 0 ? (v - vsv) / Math.abs(vsv) * 100 : null;
  const z = bcRobust(botDayVals(P, fig, lv, bcAdd(from, -30), bcAdd(from, -1)).map((x) => x[1]), v);
  const big = bcOk(pc) && Math.abs(pc) >= 10, out = bcOk(z) && Math.abs(z) >= 2, p = !bcOk(pc) ? 'no change to compare' : pc === 0 ? 'unchanged' : `${pc > 0 ? 'up' : 'down'} ${fwN(Math.abs(pc), 1)}%`;
  return {notable: big && out, notable_why: big && out ? `${p}, and outside its usual day-to-day spread`
    : !big ? `${p}: under the 10% a notable move needs` : !bcOk(z) ? `${p}, but under 5 days before the window to know its usual spread` : `${p}, but inside its usual day-to-day spread`};
}
// Breaks a loom a day are notable only where the rate per pick is too, so a loom is not marked for weaving more (Divyam, 30 Dec 2026: flags stay on the rate)
function botNotableV(P, fig, lv, from, to, v, vsv, vs) {
  const N = botNotable(P, fig, lv, from, v, vsv), g = BC_LDR[fig];
  return N.notable && g && !botNotable(P, g, lv, from, botVal(P, g, lv, from, to).v, botVsRec(P, g, lv, from, to, vs).v).notable ? {notable: false, notable_why: `${N.notable_why.split(',')[0]}, but not for the picks it wove`} : N;
}
// One row: the figure in the window and in vs, its move, rupees a day, notable
function botRow(P, fig, lv, from, to, vs) {
  const F = botFigDef(P, fig), r = botRec(P, fig, lv, from, to);
  const b = vs ? botVsRec(P, fig, lv, from, to, vs) : null;
  if (b) Object.assign(r, {vs_v: b.v, vs_shown: b.shown}, b.v == null && b.why ? {vs_why: b.why} : {}, botMove(P, F || {}, r.v, b.v));
  if (b && bcOk(r.change)) { const rs = botRs(P, fig, lv, from, to, r.change); r.rs = botR(rs); r.rs_shown = botRsShow(rs); }
  if (b && fig !== 'cpicks') Object.assign(r, botNotableV(P, fig, lv, from, to, r.v, b.v, vs));
  if (b) botMoved(P, r, fig, lv, from, to, {from: b.from, to: b.to});
  return r;
}
// A row inside a compare or a review, kept short: the window, unit and name are the result's own; a gap's fields and the
// data checks' detail (the result's checks list) left out; doubt = the kinds of check that touch it
function botSlim(r, keepName, keepLevel) {   // keepLevel (BM1): a loom's row keeps its name with the qualities it ran
  const o = {};
  for (const [k, v] of Object.entries(r)) {
    if (k === 'from' || k === 'to' || (k === 'level' && !keepLevel) || (!keepName && (k === 'name' || k === 'unit' || k === 'fig'))) continue;
    if (v == null || (k === 'rs_shown' && v === 'no figure')) continue;
    o[k] = k === 'doubt' || k === 'doubt_move' ? [...new Set(v.map((c) => c.kind))] : v;
  }
  return o;
}
const botChecksOf = (rows) => { const out = []; for (const r of rows) for (const c of (r.doubt || []).concat(r.doubt_move || [])) if (!out.some((x) => x.kind === c.kind && x.what === c.what)) out.push(c); return out.slice(0, BOT_LIM.checks); };
// Rank 1 = the best by the figure's own direction (the highest when it has none), among levels; rank_of = how many have a figure
function botRanks(rows, good) {
  const ok = rows.filter((x) => bcOk(x.v)).sort((a, b) => good < 0 ? a.v - b.v : b.v - a.v);
  rows.forEach((x) => { x.rank = bcOk(x.v) ? 1 + ok.filter((y) => good < 0 ? y.v < x.v - 1e-12 : y.v > x.v + 1e-12).length : null; x.rank_of = ok.length; });
}
// The notable rule in words, sent with every result that marks notable (the answer may name it)
const BOT_RULE = 'notable = moved 10% or more against vs and outside its own usual day-to-day spread over the 30 days before the window';
const botVsCheck = (vs) => !vs || (botIsDay(vs.from) && botIsDay(vs.to) && vs.from <= vs.to);

// ---------------------------------------------------------------- the tools
// find: up to 8 matches for some words
const botNorm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim();
function botScore(q, name) {
  const a = botNorm(q), b = botNorm(name); if (!a || !b) return 0;
  if (a === b) return 100;
  if (b.includes(a)) return 80;
  if (a.includes(b)) return 70;
  const qa = a.split(' '), qb = new Set(b.split(' ')), hit = qa.filter((w) => w.length > 1 && qb.has(w)).length;
  return hit ? 50 * hit / qa.length : 0;
}
function botFind(P, a) {
  const text = String((a && a.text) || '').slice(0, 120), kind = a && a.kind, out = [];
  const add = (o, s) => { if (s > 0 && (!kind || o.kind === kind)) out.push(Object.assign(o, {score: Math.round(s)})); };
  // Round GL1: a quality with loom-days priced on a guessed link is found with guessed: true
  const gq = new Set(((P.money && P.money.rows) || []).filter((r) => r.guess).map((r) => 'q|' + r.width + '|' + r.hg));
  for (const lv of bcLvOf(P, 'quality')) {
    const L = P.levels[lv], w = lv.split('|')[1];
    add(Object.assign({id: lv, kind: 'quality', name: `${L.hg} · ${w}`, width: w}, gq.has(lv) ? {guessed: true} : {}), Math.max(botScore(text, L.hg), L.hg0 && L.hg0 !== L.hg ? botScore(text, L.hg0) : 0));
  }
  const nums = (text.match(/\d+/g) || []);
  for (const lv of bcLvOf(P, 'loom')) {
    const n = lv.slice(2), L = P.levels[lv];
    if (nums.includes(n)) add({id: lv, kind: 'loom', name: `loom ${n}${L.q ? ` (${L.q})` : ''}`, width: L.width}, /loom/i.test(text) ? 90 : 60);
  }
  for (const lv of bcLvOf(P, 'width')) { const w = lv.slice(2); if (nums.includes(w) || botScore(text, w + ' cm') >= 50) add({id: lv, kind: 'width', name: `${w} cm looms`}, 85); }
  // B chain WT (design section 6): warp types by their names and short names (TPM, non-TPM, sized, mono, not known), and
  // warp yarns by their names; kind 'warp type' / 'warp yarn'
  const WTW = {tpm: ['sectional tpm', 'tpm'], nontpm: ['sectional non tpm', 'non tpm', 'nontpm'], sized: ['sized beam', 'sized', 'sizing', 'size'], mono: ['mono'], unknown: ['not known', 'unknown']};
  for (const lv of bcLvOf(P, 'warptype')) {
    const t = lv.slice(3), nt = botNorm(text), words = WTW[t] || [];
    let sc = botScore(text, P.levels[lv].name);
    for (const w of words) { if (nt === w) sc = Math.max(sc, 100); else if (new RegExp('(^| )' + w + '( |$)').test(nt)) sc = Math.max(sc, t === 'tpm' && /non tpm|nontpm/.test(nt) ? 0 : 75); }
    add({id: lv, kind: 'warp type', name: P.levels[lv].name}, sc);
  }
  for (const lv of bcLvOf(P, 'warpyarn')) add({id: lv, kind: 'warp yarn', name: P.levels[lv].name}, botScore(text, P.levels[lv].yarn || P.levels[lv].name));
  for (const n of P.lines || []) add({id: 'line:' + n, kind: 'line', name: n + ' (cost line, paise per pick)'}, botScore(text, n));
  const figs = Object.keys(BC_FIGS).filter((k) => !BC_LD[k]).map((k) => [k, BC_FIGS[k]]).concat(Object.entries(BOT_XFIGS));
  for (const [k, f] of figs) add({id: k, kind: 'figure', name: `${f.name} (${f.unit})`, levels: f.lv}, Math.max(botScore(text, f.name), botScore(text, k.replace(/_/g, ' ')), BC_LDR[k] ? Math.max(botScore(text, BC_FIGS[BC_LDR[k]].name), botScore(text, BC_LDR[k].replace(/_/g, ' '))) : 0));   // asked by the rate's name or id, the breaks a loom a day are found
  out.sort((x, y) => y.score - x.score || x.name.localeCompare(y.name));
  const m = out.slice(0, BOT_LIM.find);
  return {text, matches: m, count: out.length, more: out.length > m.length, next: m.length ? null : 'Nothing matched: try fewer words, or the figure list in the context.'};
}
// WD chain WD3 (24 Dec 2026; claude/2026-12-24_weft-drilldowns-and-loom-dashboard-plan.md section 6a): since: 'beam' = a loom's own period since its present beam went on (bcSince,
// the screens' own). → {P, from, to, since (what the answer says)} or {no: {why, next}}
function botSince(P, lv, fig) {
  if (fig && !BC_SINCE.includes(fig)) return {no: {why: `${(botFigDef(P, fig) || {name: fig}).name} is not worked since a beam changeover.`, next: 'Ask it over dates, or ask another figure.'}};
  const S = bcSince(P, lv); if (!S.P) return {no: {why: `${botLvName(P, String(lv))}: ${S.why}.`, next: `${S.next.charAt(0).toUpperCase()}${S.next.slice(1)}.`}};
  if (!BOT_SRC.has(S.P)) BOT_SRC.set(S.P, BOT_SRC.get(P) || {recs: [], loom: {}, briefs: []});
  return {P: S.P, from: S.from, to: S.to, since: {shown: S.txt, first_day: S.from, days: S.n, note: `From the first shift after its present beam went on; the hours of the change are left out${S.half ? `, and ${botDm(S.half)} counts one shift only, half a day` : ''}${S.state === 'before' ? '. The beam was on before the beam files start, so it is counted from their first day' : ''}.`}};
}
const BOT_SINCE_BAD = {why: 'since is beam: since the loom\'s present beam went on.', next: 'Ask with since beam, or with from and to.'};
// figure: one figure over a window, with vs and a statistic
function botFigure(P, a) {
  a = a || {};
  if (a.since != null) {
    if (a.since !== 'beam') return Object.assign({fig: a.fig, lv: a.lv, v: null, shown: 'no figure'}, BOT_SINCE_BAD);
    const S = botSince(P, a.lv, a.fig); if (S.no) return Object.assign({fig: a.fig, lv: a.lv, v: null, shown: 'no figure'}, S.no);
    const r = botRec(S.P, a.fig, a.lv, S.from, S.to), F = botFigDef(P, a.fig); r.since = S.since;
    if (a.vs && botVsCheck(a.vs)) { const b = botRec(P, a.fig, a.lv, a.vs.from, a.vs.to); Object.assign(r, {vs: {from: a.vs.from, to: a.vs.to, v: b.v, shown: b.shown, n: b.n, of: b.of}}, b.why ? {vs_why: b.why} : {}, botMove(P, F, r.v, b.v)); }
    return r;
  }
  const r = botRec(P, a.fig, a.lv, a.from, a.to), F = botFigDef(P, a.fig);
  if (r.v == null && r.why && !r.of) return r;
  if (a.vs) {
    if (!botVsCheck(a.vs)) return Object.assign(r, {vs_why: 'vs needs from ≤ to, as YYYY-MM-DD.'});
    const b = botVsRec(P, a.fig, a.lv, a.from, a.to, a.vs);
    Object.assign(r, {vs: {from: a.vs.from, to: a.vs.to, v: b.v, shown: b.shown, n: b.n, of: b.of}}, botVsNote(P, a.from, a.to, a.vs), b.why ? {vs_why: b.why} : {}, botMove(P, F, r.v, b.v)); botMoved(P, r, a.fig, a.lv, a.from, a.to, {from: a.vs.from, to: a.vs.to});
    if (bcOk(r.change)) { const rs = botRs(P, a.fig, a.lv, a.from, a.to, r.change); r.rs = botR(rs); r.rs_shown = botRsShow(rs); }
    if (a.fig !== 'cpicks') Object.assign(r, botNotableV(P, a.fig, a.lv, a.from, a.to, r.v, b.v, a.vs), {rule: BOT_RULE});
  }
  if (a.stat && a.stat !== 'value') {
    if (botX(a.fig)) { r.stat = {name: a.stat, v: null, shown: 'no figure', why: `${F.name} has its value only.`}; return r; }
    const s = bcStat(P, {fig: a.fig, lv: a.lv, from: a.from, to: a.to, stat: a.stat, order: a.order, dir: a.dir, of: a.of});
    const v = s.v, dp = bcStatDp(P, {fig: a.fig, stat: a.stat});
    const shown = !bcOk(v) ? 'no figure' : ['rank', 'days', 'streak'].includes(a.stat) ? String(Math.round(v)) : a.stat === 'share' ? fwN(v, 1) + '%'
      : a.stat === 'slope' ? (v > 0 ? '+' : '') + fwN(v, dp) + ' a day' : a.stat === 'total' ? botShow(F, v, 'tot') : botShow(F, v) + ((x) => bcBrkTxt(x.nb, x.rate))(bcClaimE(P, {fig: a.fig, lv: a.lv, from: a.from, to: a.to, stat: a.stat}));
    r.stat = Object.assign({name: a.stat, v: botR(v), shown}, bcOk(v) ? {} : {why: s.why || 'No figure for this statistic in the window.'});
  }
  return r;
}
// daily: one value a day (62 days at most)
function botDaily(P, a) {
  a = a || {};
  if (a.since != null) {   // WD3
    const S = a.since === 'beam' ? botSince(P, a.lv, a.fig) : {no: BOT_SINCE_BAD}; if (S.no) return Object.assign({fig: a.fig, lv: a.lv, days: []}, S.no);
    return Object.assign(botDaily(S.P, Object.assign({}, a, {since: null, from: botNDays(S.from, S.to) > BOT_LIM.daily ? bcAdd(S.to, 1 - BOT_LIM.daily) : S.from, to: S.to})), {since: S.since});
  }
  const F = botFigDef(P, a.fig), no = botNoWhy(P, F, a.fig, a.lv, a.from, a.to);
  if (no) return Object.assign({fig: a.fig, lv: a.lv, days: []}, no);
  if (botNDays(a.from, a.to) > BOT_LIM.daily) return {fig: a.fig, lv: a.lv, days: [], why: `A day-by-day list is ${BOT_LIM.daily} days at most.`, next: 'Ask for a shorter window, or for the window\'s figure.'};
  const gap = BOT_GAPF[a.fig] && BOT_GAPF[a.fig].gap;   // BM1: a gap's day carries both its numbers
  const days = botDayVals(P, a.fig, a.lv, a.from, a.to).map(([d, v]) => [d, botR(v), botShow(F, v) + botBrkT(P, a.fig, a.lv, d, d)].concat(gap && bcOk(v) ? [botGapShown(a.fig, bcGapSides(P, a.fig, a.lv, d, d))] : []));
  return Object.assign({fig: a.fig, name: F.name, lv: a.lv, level: botLvName(P, a.lv, a.from, a.to), unit: F.unit, from: a.from, to: a.to, days, n: days.filter((x) => x[1] != null).length, of: days.length, doubt: botDoubt(P, a.fig, a.lv, a.from, a.to)},
    botGuessed(P, a.fig, a.lv, a.from, a.to));   // Round GL1: over the whole window
}
// compare (72 rows at most: every loom of the plant, CQ1; it was 30): every level of a kind on one figure (or each cost line), notable and the largest moves first
// CQ2: the figure to compare a quality or a loom on: its Running only twin (BC_RO), or its As run one when asked
const botRoFig = (P, fig, k, basis) => !P.ro || !['quality', 'loom'].includes(k) ? fig : basis === 'as_run' ? BC_ASRUN[fig] || fig : BC_RO[fig] || fig;
const BOT_RO_NOTE = 'Running only: changeover shifts, the minutes stood for a beam and shifts the plant was shut are taken out. basis as_run gives every shift. Picks and money are always As run.';
const BOT_AR_NOTE = 'As run: every shift counts, changeovers and beam stops too.';
// WD3: every loom on one figure, each since its own beam changeover: ranked, no change against days before (their days are not the same), those with no figure named with why
function botCompareSince(P, a) {
  const kind = a.kind; if (a.since !== 'beam') return Object.assign({rows: []}, BOT_SINCE_BAD);
  if (kind !== 'loom') return {rows: [], why: 'Since beam changeover is a loom\'s own period: it goes with kind loom only.', next: 'Ask with kind loom, or with from and to.'};
  if (a.basis != null && !['running_only', 'as_run'].includes(a.basis)) return {rows: [], why: 'basis is running_only or as_run.', next: 'Ask again with one of those, or leave it out.'};
  const fig = botRoFig(P, a.fig, 'loom', a.basis), F = botFigDef(P, fig), Q = a.quality != null ? (P.levels || {})[a.quality] : null;
  if (!F || !(F.lv || []).includes('loom') || !BC_SINCE.includes(fig)) return {rows: [], why: F ? `${F.name} is not worked for a loom since its beam changeover.` : `There is no figure "${a.fig}".`, next: 'Use find (kind figure) for a figure of a loom.'};
  if (a.quality != null && (!Q || Q.kind !== 'quality')) return {rows: [], why: `There is no quality "${a.quality}" in the data.`, next: 'Use find (kind quality) to get its id.'};
  const rows = [], out = [], recs = (BOT_SRC.get(P) || {recs: []}).recs;
  for (const lv of bcLvOf(P, 'loom')) {
    if (a.width && (P.levels[lv] || {}).width !== String(a.width)) continue;
    const S = botSince(P, lv, fig), q = (d0, d1) => loomQuals(recs, lv.slice(2), d0, d1).qs;
    if (S.no) { if (!Q || q(P.day, P.day).includes(Q.hg)) out.push({id: lv, level: botLvName(P, lv), why: S.no.why, next: S.no.next}); continue; }
    if (Q && !(q(S.from, S.to).includes(Q.hg) && (P.levels[lv] || {}).width === Q.width)) continue;
    const r = Object.assign({id: lv}, botRec(S.P, fig, lv, S.from, S.to), {since_shown: S.since.shown, first_day: S.from}), o = Q ? q(S.from, S.to).filter((h) => h !== Q.hg) : []; if (o.length) r.also_ran = o.map((h) => h === 'Unassigned' ? 'no head group' : h); rows.push(r);
  }
  if (!rows.length && !out.length) return {rows: [], why: 'No loom matches.', next: 'Ask without the quality or the width.'};
  botRanks(rows, F.good || 0); rows.sort((x, y) => (x.rank ?? 1e9) - (y.rank ?? 1e9));
  const kept = rows.slice(0, BOT_LIM.rows);
  return {kind, fig, name: F.name, unit: F.unit, since: 'beam', to: P.day, width: a.width || null, ...(BC_ASRUN[fig] ? {basis_note: BOT_RO_NOTE} : BC_RO[fig] ? {basis_note: BOT_AR_NOTE} : {}), ...(Q ? {quality: a.quality} : {}), since_note: 'Each loom from the first shift after its own present beam went on (since_shown), so the looms cover different days: only rates, averages and amounts a day compare. No total, and no change against the days before.',
    rows: kept.map((r) => botSlim(r, false, true)), checks: botChecksOf(kept), levels: rows.length, more: rows.length > kept.length, no_figure: out.slice(0, 20)};
}
function botCompare(P, a) {
  a = a || {};
  if (a.since != null) return botCompareSince(P, a);
  const kind = {'warp type': 'warptype', 'warp yarn': 'warpyarn'}[a.kind] || a.kind, vs = a.vs || (botIsDay(a.from) && botIsDay(a.to) ? botVsDef(P, a.from, a.to) : null);
  if (!['quality', 'loom', 'width', 'line', 'warptype', 'warpyarn'].includes(kind)) return {rows: [], why: 'kind must be quality, loom, width, line, warp type or warp yarn.', next: 'Ask again with one of those.'};
  if (!botVsCheck(vs)) return {rows: [], why: 'vs needs from ≤ to, as YYYY-MM-DD.', next: 'Ask with dates.'};
  let pairs;
  if (kind === 'line') pairs = (P.lines || []).map((n) => ['line:' + n, 'floor']);
  else {
    // CQ2: qualities and looms are compared on Running only unless As run is asked
    if (a.basis != null && !['running_only', 'as_run'].includes(a.basis)) return {rows: [], why: 'basis is running_only or as_run.', next: 'Ask again with one of those, or leave it out.'};
    if (['quality', 'loom'].includes(kind) && P.ro) { const r = botRoFig(P, a.fig, kind, a.basis); if (r !== a.fig) a = Object.assign({}, a, {fig: r}); }
    const F = botFigDef(P, a.fig);
    if (!F || a.fig === 'cpicks' || !F.lv.includes(kind)) return {rows: [], why: F ? `${F.name} is not worked on each ${kind}.` : `There is no figure "${a.fig}".`, next: 'Use find (kind figure) for a figure of that level.'};
    if (a.quality != null && kind !== 'loom') return {rows: [], why: 'quality keeps the looms that ran one quality: it goes with kind loom only.', next: 'Ask with kind loom, or leave quality out.'};
    pairs = bcLvOf(P, kind).filter((lv) => !a.width || (P.levels[lv] || {}).width === String(a.width)).map((lv) => [a.fig, lv]);
  }
  // BM1 (his rule 7): only the looms that ran one quality on its width in the window; a loom that also ran another says so
  let only = null;
  if (a.quality != null) {
    const Q = (P.levels || {})[a.quality];
    if (!Q || Q.kind !== 'quality') return {rows: [], why: `There is no quality "${a.quality}" in the data.`, next: 'Use find (kind quality) to get its id.'};
    if (!botIsDay(a.from) || !botIsDay(a.to) || a.from > a.to) return {rows: [], why: 'The window needs from ≤ to, as YYYY-MM-DD.', next: 'Ask with dates.'};
    const recs = (BOT_SRC.get(P) || {recs: []}).recs, ran = new Set(recs.filter((x) => x.run > 0 && x.hg === Q.hg && String(x.width) === Q.width && x.date >= a.from && x.date <= a.to).map((x) => 'l|' + x.loom));
    pairs = pairs.filter(([, lv]) => ran.has(lv));
    if (!pairs.length) return {rows: [], why: `No loom ran ${Q.hg} on ${Q.width} cm between ${botDm(a.from)} and ${botDm(a.to)}.`, next: 'Ask about days it ran.'};
    only = Q;
  }
  const rows = pairs.map(([fig, lv]) => Object.assign({id: kind === 'line' ? fig : lv}, botRow(P, fig, lv, a.from, a.to, vs)));
  if (only) for (const r of rows) {
    const o = loomQuals(BOT_SRC.get(P).recs, r.lv.slice(2), a.from, a.to).qs.filter((q) => q !== only.hg);
    if (o.length) r.also_ran = o.map((q) => q === 'Unassigned' ? 'no head group' : q);
  }
  if (kind !== 'line') botRanks(rows, (botFigDef(P, a.fig) || {}).good || 0);
  else { const ok = rows.filter((x) => bcOk(x.v)).sort((x, y) => y.v - x.v); rows.forEach((x) => { x.rank = bcOk(x.v) ? 1 + ok.indexOf(x) : null; x.rank_of = ok.length; }); }
  rows.sort((x, y) => (y.notable ? 1 : 0) - (x.notable ? 1 : 0) || (bcOk(y.pct_change) ? Math.abs(y.pct_change) : -1) - (bcOk(x.pct_change) ? Math.abs(x.pct_change) : -1));
  const kept = rows.slice(0, BOT_LIM.rows);
  const F0 = kind === 'line' ? {name: 'each cost line, paise per pick', unit: 'paise per pick'} : botFigDef(P, a.fig);
  return {kind, fig: kind === 'line' ? null : a.fig, name: F0.name, unit: F0.unit, from: a.from, to: a.to, vs, ...botVsNote(P, a.from, a.to, vs), width: a.width || null, ...(BC_ASRUN[a.fig] ? {basis_note: BOT_RO_NOTE} : BC_RO[a.fig] && ['quality', 'loom'].includes(kind) ? {basis_note: BOT_AR_NOTE} : {}), ...(only ? {quality: a.quality, quality_note: `Only the looms that ran ${only.hg} on ${only.width} cm in the window. A figure is the loom's whole window; also_ran names the other qualities it ran.`} : {}), rows: kept.map((r) => botSlim(r, kind === 'line', kind === 'loom')), checks: botChecksOf(kept), levels: rows.length, more: rows.length > kept.length,
    notable_count: rows.filter((x) => x.notable).length, rule: BOT_RULE};
}
// review: one level's whole bundle
const BOT_REV_LOOM = ['picks', 'looms', 'eff', 'eff_nb', 'rpm', 'erpm', 'erpm_gap_t', 'erpm_gap_b', 'cfm', 'air_cfm', 'apk', 'main', 'warp', 'warp_ld', 'weft', 'weft_ld', 'weft_h', 'weft_x', 'weft_gain', 'warp_lost', 'weft_hl', 'warp_hl', 'off_hl', 'off_h', 'lost_h', 'beam_h', 'beam_chg', 'chg_h', 'comp_kwh', 'comp_air', 'comp_base', 'comp_over', 'comp_over_rs'];
const BOT_REV_MONEY = ['real', 'real_fp', 'cost_fp', 'cost_lf', 'profit_fp', 'profit', 'cost_lc', 'real_ld', 'profit_ld', 'earns_ld', 'price_room', 'price_floor', 'profit_ld_b', 'profit_ld_t', 'gap_rs', 'gap_run', 'gap_beam', 'gap_chg', 'beam_rs', 'weft_rs', 'coverage'];
// WD chain LD (24 Dec 2026; spec section 9): what the loom dashboard says at its top: since when the loom runs its quality and the one before it, and where its 24 hours went over the window, in
// %, beside the average of the looms on the quality (calc.js loomDash: only its days on that quality, the same days for all, or on since beam each from its own beam)
function botLoomPage(P, lv, per, to) {
  const L = (BOT_SRC.get(P) || {}).loom; if (!L || !L.machine) return {}; const o = loomDash(L, +String(lv).slice(2), to, per), C = o.C; if (!C.hg) return {};
  const q = C.hg === 'Unassigned' ? 'no head group' : C.hg, say = {run: 'Running', weft: 'Weft stops', warp: 'Warp stops', beam: 'Beam change', other: 'Other stops', off: 'Powered down', ns: 'Cause not told', miss: 'Reading missing'}, pc = (X) => STOP_PARTS.filter((k) => (k !== 'ns' && k !== 'miss') || X.S[k] > 0.5).map((k) => `${say[k]} ${fwN(100 * X.S[k] / X.tot, 1)}%`).join(', ');
  return {quality_changeover: {quality: q, shown: C.found ? `on it since ${botDm(C.first)}, ${C.n} days` : `on it since before ${botDm(C.days[0])}, where the data starts`, ...(C.prev ? {before_it: C.prev === 'Unassigned' ? 'no head group' : C.prev} : {})},
    ...(o.parts.tot > 0 ? {time_shown: pc(o.parts), ...(o.avg.n > 1 ? {time_average_shown: `${pc(o.avg)} (its quality's ${o.avg.n} looms)`} : {}), time_note: `Share of 24 hours on the ${o.on.length} days it was on ${q}; a shut shift is taken out. A beam stop is in Beam change only.`} : {})};
}
function botReview(P, a) {
  a = a || {};
  if (a.since != null) {   // WD3: a loom's whole set since its beam changeover, with no change against days before
    const S = a.since === 'beam' ? botSince(P, a.lv) : {no: BOT_SINCE_BAD}; if (S.no) return Object.assign({lv: a.lv}, S.no);
    const rec = (f) => botSlim(botRec(S.P, f, a.lv, S.from, S.to), true), of = (L) => L.filter((f) => BC_SINCE.includes(f));
    const loom = of([...new Set(BOT_REV_LOOM.map((f) => botRoFig(P, f, 'loom', a.basis)))]).filter((f) => BC_FIGS[f].lv.includes('loom')).map(rec), money = P.money ? of(BOT_REV_MONEY).filter((f) => BC_FIGS[f].lv.includes('loom')).map(rec) : [];
    return {lv: a.lv, level: botLvName(S.P, a.lv, S.from, S.to), from: S.from, to: S.to, since: S.since, ...botLoomPage(P, a.lv, 'beam', S.to), basis_note: a.basis === 'as_run' ? BOT_AR_NOTE : BOT_RO_NOTE, loom, money, events: botEventsOf(P, a.lv, S.from, S.to), checks: botChecksOf(loom.concat(money))};
  }
  const lv = a.lv, k = bcLvKind(String(lv || ''));
  if (!k || (k !== 'floor' && !(P.levels || {})[lv])) return {lv, why: `There is no level "${lv}" in the data.`, next: 'Use find to get the id of a quality, loom or width.'};
  if (!botIsDay(a.from) || !botIsDay(a.to) || a.from > a.to) return {lv, why: 'The window needs from ≤ to, as YYYY-MM-DD.', next: 'Ask with dates.'};
  const vs = a.vs || botVsDef(P, a.from, a.to);
  if (!botVsCheck(vs)) return {lv, why: 'vs needs from ≤ to, as YYYY-MM-DD.', next: 'Ask with dates.'};
  const w = (P.levels[lv] || {}).width, peers = k === 'floor' ? null : bcLvOf(P, k).filter((x) => k === 'width' || (P.levels[x] || {}).width === w);
  const row = (fig) => {
    const r = botRow(P, fig, lv, a.from, a.to, vs);
    if (peers && bcOk(r.v)) { const F = botFigDef(P, fig), all = peers.map((x) => ({lv: x, v: bcFig(P, fig, x, a.from, a.to).v})); botRanks(all, F.good); const me = all.find((x) => x.lv === lv); r.rank = me.rank; r.rank_of = me.rank_of; }
    return r;
  };
  const ro = P.ro && ['quality', 'loom'].includes(k);   // CQ2: a quality or a loom on Running only, unless As run is asked
  const loom = BOT_REV_LOOM.filter((f) => BC_FIGS[f].lv.includes(k) && (P.comp || !BC_FIGS[f].comp) && bcBrkFig(f, lv, a.from, a.to) === f).map((f) => botRoFig(P, f, k, a.basis)).map(row);
  const money = P.money ? BOT_REV_MONEY.filter((f) => BC_FIGS[f].lv.includes(k)).map(row) : [];
  const cd = bcWinDays(P, 'money', a.from, a.to), ev = botEventsOf(P, lv, a.from, a.to);
  const checks = botChecksOf(loom.concat(money));
  return {lv, level: botLvName(P, lv, a.from, a.to), from: a.from, to: a.to, vs, ...botVsNote(P, a.from, a.to, vs), ...(ro ? {basis_note: a.basis === 'as_run' ? BOT_AR_NOTE : BOT_RO_NOTE} : {}), rank_among: peers ? `${k === 'width' ? 'the widths' : k === 'warptype' ? 'the warp types' : k === 'warpyarn' ? 'the warp yarns' : `the ${k === 'quality' ? 'qualities' : 'looms'} on ${w} cm`}` : null,
    loom: loom.map((r) => botSlim(r, true)), money: money.map((r) => botSlim(r, true)), money_days: cd.length ? {from: cd[0], to: cd[cd.length - 1], n: cd.length} : null,
    money_note: !P.money ? 'No money figures: the fabric masters are not loaded on this page. Next: open Money once, then ask again.' : cd.length ? 'Money on the costing days inside the window, costs on Actual.' : 'No costing day in the window, so no money figure. Next: ask about days with costing.',
    ...(k === 'floor' ? botComp(P) : {}), ...(k === 'loom' ? botLoomPage(P, lv, [a.from, a.to], a.to) : {}), events: ev, checks, rule: BOT_RULE};
}
// CQ4 (plan sections 9, 10 and 13.4): the compressor as on the latest day, in the card's own words: the line, what a CFM saved is worth, a rise of the base load
// (its size, kWh and rupees so far) and the pressure the looms saw. {} with no compressor reading
function botComp(P) {
  const d = P.comp ? Object.keys(P.comp).sort().pop() : null; if (!d) return {};
  const x = P.comp[d], k = (v) => `${fwN(v, 0)} kWh`, rs = (v) => bcOk(v) ? '₹' + fwN(v, 0) : null, ld = P.line ? Object.keys(P.line).sort().pop() : null, l = ld ? P.line[ld] : null;
  const c = {day: d, base_load_shown: bcOk(x.b) ? `${k(x.b)} a day` : 'no figure yet', slope_shown: `${fwN(P.comp_slope, 2)} kWh per 1,000 ft³ of air${P.comp_est ? ', an estimate' : ''}`, cfm_saved_shown: bcOk(x.r) ? `₹${fwN(P.comp_slope * 1.44 * x.r, 2)} a day for each CFM saved` : 'no ₹ a unit that day',
    expected_shown: bcOk(x.e) ? `${k(x.k)} used, ${k(x.e)} expected at the day's air` : `${k(x.k)} used, too few days to expect a figure`, typical_miss_shown: bcOk(P.comp_miss) ? k(P.comp_miss) : 'no figure yet',
    rises: (P.rises || []).map((g) => ({from: g.from, to: g.to, state: g.open ? 'still up' : 'back since', more_shown: `${fwN(g.pct, 1)}% more for the same air`, kwh_shown: `${k(g.kwh)} over ${g.days} day${g.days === 1 ? '' : 's'}`, a_day_shown: `${k(g.kwh / g.days)} a day`, ...(bcOk(g.rs) ? {cost_shown: rs(g.rs), cost_a_day_shown: `${rs(g.rs / g.days)} a day`} : {})})),
    ...(l ? {pressure_shown: `${l.g ? '' : 'at least '}${fwN(l.p, 2)} kgf/cm²`, pressure_day: ld, looms_near_shown: `${l.n} loom${l.n === 1 ? '' : 's'}`} : {}),
    note: 'The compressor\'s set point is not known and not used. A rise names no cause: say what else changed near it only from an event.', place: 'cfm-air'};
  return {compressor: c};
}
// events: what happened in a window (rate approvals: date and fabric only, no value)
function botEventsOf(P, lv, from, to) {
  const k = lv ? bcLvKind(String(lv)) : null, L = k && k !== 'floor' ? (P.levels || {})[lv] || {} : {};
  const mine = (e) => !lv || k === 'floor' || !e.lv || e.lv === lv || (k === 'quality' && ((e.kind === 'changeover' && (e.from === L.hg || e.to === L.hg)) || (e.kind === 'target change' && e.hg === L.hg && String(e.width) === L.width)))
    || (k === 'width' && e.lv && (P.levels[e.lv] || {}).width === L.width);
  // BM2: the beam changes and falls (4 a day) are told on a loom only; over the floor, a width or a quality the beams tool lists them
  const bm = (e) => k === 'loom' || (e.kind !== 'beam change' && e.kind !== 'beam fall');
  // CQ4: over the limit, the loom changeovers give way (changeover_pairs adds them up), so a shut shift, a pressure move or a base load step is never cut
  let R = (P.events || []).filter((e) => e.date >= from && e.date <= to && mine(e) && bm(e));
  if (R.length > BOT_LIM.events) { const co = (e) => e.kind === 'changeover' ? 1 : 0; R = R.map((e, i) => ({e, i})).sort((a, b) => co(a.e) - co(b.e) || a.i - b.i).slice(0, BOT_LIM.events).sort((a, b) => a.i - b.i).map((x) => x.e); }
  return R.map((e) => {
    const o = {id: e.id, kind: e.kind, date: e.date};
    if (e.kind === 'beam change' || e.kind === 'beam fall') { o.stood_shown = botH(e.h); o.left_shown = botM(e.left_m); }   // BM2
    for (const f of ['loom', 'from', 'to', 'shift', 'kgf', 'fabric', 'width', 'hg', 'why', 'name', 'what', 'prev', 'before', 'after', 'days_after', 'other']) if (e[f] != null) o[f] = e[f];   // before, after: the plant days each side of a ticked job, other: the other qualities it ran in them (MB5)
    if (e.lv) o.level = botLvName(P, e.lv, e.date, e.date);
    return o;
  });
}
function botEvents(P, a) {
  a = a || {};
  if (!botIsDay(a.from) || !botIsDay(a.to) || a.from > a.to) return {events: [], why: 'The window needs from ≤ to, as YYYY-MM-DD.', next: 'Ask with dates.'};
  if (a.lv && a.lv !== 'floor' && !(P.levels || {})[a.lv]) return {events: [], why: `There is no level "${a.lv}" in the data.`, next: 'Use find to get the id.'};
  const ev = botEventsOf(P, a.lv || null, a.from, a.to);
  // CQ2: the changeovers of the window by pair of qualities, most hours first
  const pr = P.chgs ? bcPairs(P, a.lv && !/^w[ty]\|/.test(a.lv) ? a.lv : 'floor', a.from, a.to) : [];
  return {lv: a.lv || null, from: a.from, to: a.to, events: ev, count: ev.length, ...(!a.lv || a.lv === 'floor' ? botComp(P) : {}), ...(pr.length ? {changeover_pairs: pr.slice(0, 15).map((r) => ({from: r.from, to: r.to, width: r.width, changes_shown: `${r.n} change${r.n === 1 ? '' : 's'}`, total_shown: botH(r.tot),
    median_shown: r.med != null ? `${fwN(r.med, 1)} h` : `no median under ${CQ_PAIR_N} changes`, ...(r.untold ? {untold_shown: `${r.untold} with no hours: the loom stood over ${CQ_IDLE / 2} days before`} : {})})), pairs_of: pr.length} : {})};
}

// ---------------------------------------------------------------- beams (BM chain BM2, 22 Dec 2026; beam balance design section 8)
// The state of the beams at the latest close, the falls and changes of a window and the beams due in the next 7 days, by the screens' own
// rules (calc.js beamBoard, beamEvents, beamDue). Metres, hours and counts; a balance past zero is "not known" with its next step, never 0.
const BOT_BEAMST = {fall: 'in a beam fall', standing: 'standing, not for its beam', standing_unknown: 'standing, its balance not known', unknown: 'weaving, its balance not known', low: 'low: due within a day', weaving: 'weaving'};
const BOT_BEAMNX = 'Enter the new beam\'s length on the loom.', BOT_NOBEAM = {why: 'No beam balance file has been read for the latest day, so the beams\' state is not known.', next: 'Ask the plant to save BEAM BALANCE in that day\'s folder; the next hourly run reads it.'};
const botM = (v) => bcOk(v) ? fwN(v, 0) + ' m' : 'not known', botH = (v) => bcOk(v) ? fwN(v, 1) + ' h' : 'not known';
function botBeamWhy(P, fig, to, from) {
  if (!P.bst) return {why: 'No beam balance file has been read yet.', next: BOT_NOBEAM.next};
  if (fig === 'beam_rs' && P.bdays.some((d) => d >= from && d <= to)) return {why: 'The looms that stood for a beam on these days are not priced, so there is no rupee figure.', next: 'See Coverage on Money; the hours are beam_h.'};   // BM4
  if (fig === 'beam_due') return {why: `Beams due within a day are known at the latest close (${botDm(P.day)}) with its beam balance file only.`, next: 'Ask for the latest day, or use the beams tool for the next 7 days.'};
  return {why: `There is no beam balance data on these days (it covers ${P.bdays.length ? `${botDm(P.bdays[0])} to ${botDm(P.bdays[P.bdays.length - 1])}` : 'no day yet'}).`, next: 'Ask about days it covers.'};
}
function botBeamStop(P, n, s, from, to) {   // from, to (BM4): the window its rupees are worked in, when the money figures are on
  const o = {loom: +n, level: botLvName(P, 'l|' + n, s.start.day, s.end.day), kind: s.kind === 'fall' ? 'beam fall, still open' : s.kind === 'early' ? 'changed early' : 'beam changed', start: s.start.day, start_shift: s.start.sh, end: s.kind === 'fall' ? null : s.end.day, end_shift: s.kind === 'fall' ? null : s.end.sh,
    stood_shown: botH(s.h), left_shown: botM(s.fin)};
  if (s.beam0) o.beam_shown = s.beam0; if (s.beam1) o.new_beam_shown = s.beam1;
  if (s.set != null) o.length_shown = `${s.about ? 'about ' : ''}${botM(s.set)}`;
  if (s.kind !== 'fall' && !s.jump) { o.why = 'The new beam\'s length was not entered.'; o.next = BOT_BEAMNX; }
  if (P.money && from && to) { const R = bcBeamLossAt(P, from, to).filter((x) => x.id === n + '|' + s.start.day + s.start.sh), t = fcStandLoss(R); if (R.length) o.lost_shown = t.rs == null ? 'not priced' : `${fwR(t.rs)} of realisation lost in the window`; }
  return o;
}
// BM3 (beam balance design section 8): the Beam history card in the bot: about = 'ranking' (the worst beams against their own quality), 'start_end',
// 'length' (len = a length to try, metres) or 'falls' (what makes a fall long), for the floor, a width, a quality or a loom; over every beam in the data
const BOT_BEAMAB = {ranking: ['ranking'], start_end: ['since_on', 'left'], length: ['length'], falls: ['falls']}, BOT_BEAMVW = {ranking: 'Ranking', start_end: 'Start and end', length: 'Length', falls: 'Long falls'};
// MB5 (app audit change 30): the beams numbered in a row that break together, a beam of them still on a loom: one warping job each, by the rule of Work on these first
function botRuns(P, L, keep) {
  const W = beamRunsNow(L, keep), R = W.runs;
  return R.length ? R.map((r) => ({beams_shown: beamRunNames(r), quality: `${r.hg} · ${r.width} cm`, beams: r.beams.map((o) => ({beam_shown: o.no, loom: o.b.loom, level: `Loom ${o.b.loom} (${r.hg})`, on: o.b.on ? o.b.on.day : null, off: o.b.off ? o.b.off.day : null, breaks_a_day_shown: bcBrkP(o.b.rate, o.b.warp, o.b.k, 'a day'), times_shown: o.x == null ? 'not known' : bkTimes(o.x) + ' the cloth\'s other beams',
    picks_lost_shown: bcOk(o.lost) ? `${fwN(o.lost, 0)} picks a day above the other beams` : 'not known'})), others_shown: `${bcBrkP(r.med, null, r.beams[0].b.k, 'a day')} on beam ${r.beams[0].no}'s picks, at the median of the ${r.others} other beams`, next: 'One warping job: ask warping what these beams shared, then set each loom.', place: 'warp-runs'}))
    : W.gap ? {why: 'The machine picks of each shift are not in this data yet, so no beam has a break rate, and whether beams in a row break together is not known.', next: 'They come with the next daily run (every hour, 10:40 to 16:40 IST).'} : {none_shown: `No ${BEAM_RUN_N} of ${BEAM_RUN_OF} beams numbered in a row break over ${BEAM_RUN_X} times their cloth's other beams.`};
}
function botBeamHist(P, L, a) {
  const lv = a.lv || 'floor', k = bcLvKind(String(lv)), q = k === 'quality' ? {width: String(lv).split('|')[1], hg: String(lv).split('|').slice(2).join('|')} : null;
  if (!BOT_BEAMAB[a.about]) return {lv, why: `about is one of ${Object.keys(BOT_BEAMAB).join(', ')}.`, next: 'Ask with one of them.'};
  if (!['floor', 'width', 'quality', 'loom'].includes(k) || (k !== 'floor' && !(P.levels || {})[lv])) return {lv, why: `Beam history is told for the floor, a width, a quality or a loom; there is no "${lv}".`, next: 'Use find to get the id.'};
  if (a.len != null && !(typeof a.len === 'number' && a.len > beamLim(L, 'beam_finish_m'))) return {lv, why: `A length to try is metres above ${botM(beamLim(L, 'beam_finish_m'))}, where beams finish.`, next: 'Ask with a longer length.'};
  const keep = (b) => k === 'floor' || (k === 'width' ? b.width === lv.split('|')[1] : k === 'loom' ? 'l|' + b.loom === lv : b.width === q.width && b.hg === q.hg), H = bcBeamHist(L, keep, a.len);
  if (!H) return {lv, why: 'No beam balance file has been read yet.', next: BOT_NOBEAM.next};
  const out = {lv, level: botLvName(P, lv, H.from, H.to), from: H.from, to: H.to, about: a.about, place: `beam-hist, view "${BOT_BEAMVW[a.about]}"`};
  for (const x of BOT_BEAMAB[a.about]) out[x] = H[x];
  if (a.about === 'ranking') out.beams_in_a_row = botRuns(P, L, keep);   // MB5
  // each beam's loom with the quality this beam wove
  if (out.ranking) out.ranking = {...out.ranking, worst: out.ranking.worst.map((r) => ({...r, level: `Loom ${r.loom} (${r.quality.replace(/ · \d+ cm$/, '')})`}))};
  return out;
}
function botBeams(P, a) {
  a = a || {};
  const L = (BOT_SRC.get(P) || {}).loom || {}, E = beamEvents(L), lv = a.lv || 'floor', k = bcLvKind(String(lv));
  if (a.about != null) return botBeamHist(P, L, a);   // BM3
  if (!['floor', 'width', 'loom'].includes(k) || (k !== 'floor' && !(P.levels || {})[lv])) return {lv, why: `Beams are told for the floor, a width or a loom; there is no "${lv}".`, next: 'Use find to get a loom\'s id.'};
  if ((a.from != null || a.to != null) && !(botIsDay(a.from) && botIsDay(a.to) && a.from <= a.to)) return {lv, why: 'The window needs from ≤ to, as YYYY-MM-DD.', next: 'Ask with dates.'};
  if (!E.ok) return Object.assign({lv}, {why: 'No beam balance file has been read yet.', next: BOT_NOBEAM.next});
  const from = a.from || P.day, to = a.to || P.day, w = (n) => (P.levels['l|' + n] || {}).width, keep = (n) => k === 'floor' || (k === 'width' ? w(n) === lv.split('|')[1] : 'l|' + n === lv);
  const N = beamNow(L), out = {lv, level: botLvName(P, lv, from, to), from, to, at_close: P.day, data: P.bdays && P.bdays.length ? `beam data from ${botDm(P.bdays[0])}` : null};
  const st = (x) => { const o = {loom: x.loom, level: botLvName(P, 'l|' + x.loom, P.day, P.day), state: BOT_BEAMST[x.state], left_shown: botM(x.bal)}; if (x.beam) o.beam_shown = x.beam;
    if (x.left != null) o.days_left_shown = fwN(Math.max(0, x.left), 1) + ' days'; if (x.stop && x.stop.open) { o.stood_shown = botH(x.stop.h); o.since = x.stop.start.day; o.since_shift = x.stop.start.sh; }
    if (x.bal == null) { o.why = 'The counter ran past zero: the new beam\'s length was not entered.'; o.next = BOT_BEAMNX; } return o; };
  const stops = Object.entries(E.looms).filter(([n]) => keep(n)).flatMap(([n, o]) => o.stops.filter((s) => BEAM_KINDS.includes(s.kind) && s.start.day <= to && s.end.day >= from).map((s) => botBeamStop(P, n, s, from, to)))
    .sort((x, y) => (y.end || '9').localeCompare(x.end || '9') || x.loom - y.loom);
  // BM3: every beam this loom has had in the data, newest first (a beam is told by the day it went on, not its number)
  if (k === 'loom') out.beams = (beamLives(L).by[lv.slice(2)] || []).slice().reverse().slice(0, BOT_LIM.events).map((b) => ({beam_shown: b.no || 'no number', number_not_changed: b.same || undefined, qualities: b.hgs, on: b.on ? b.on.day : null, on_note: b.on ? undefined : 'on before the beam data starts',
    off: b.off ? b.off.day : null, now: b.off ? undefined : true, woven_shown: botM(b.m), change_shown: b.h != null ? botH(b.h) : 'not known', breaks_a_day_shown: bcBrkP(b.rate, b.warp, b.k, 'a day')}));
  if (k === 'loom') { const x = N.looms.find((y) => 'l|' + y.loom === lv); if (x) out.now = st(x); else Object.assign(out, N.file ? {why: 'This loom is not in the latest beam balance file.', next: 'Check the monitor\'s sheet for it.'} : BOT_NOBEAM); }
  else if (!N.file) Object.assign(out, BOT_NOBEAM);
  else {
    const B = beamBoard(L, keep), G = beamDue(L, 7);
    out.state = {count_shown: `${B.falls.length} in a beam fall, ${B.changed.length} changed, ${B.low.length} more due within a day, ${B.unknown.length} not known`, falls: B.falls.map(st), changed: B.changed.map((x) => botBeamStop(P, x.loom, x.changed)), low: B.low.map(st), unknown: B.unknown.map(st)};
    out.due = G.days.map((d) => { const l = d.looms.filter(keep); return {day: d.day, due_shown: `${l.length} due`, heavy: d.heavy, looms: l.map((n) => ({loom: n, level: botLvName(P, 'l|' + n, P.day, P.day)}))}; });
    out.beams_in_a_row = botRuns(P, L, (b) => k === 'floor' || b.width === lv.split('|')[1]);   // MB5
    out.rule = `a heavy day has ${beamLim(L, 'beam_heavy_day')} beams or more due on both widths together; days left count down to ${beamLim(L, 'beam_finish_m')} m`;
  }
  out.events = stops.slice(0, BOT_LIM.events); out.count = stops.length; out.more = stops.length > out.events.length;
  return out;
}

// ---------------------------------------------------------------- weft (CQ chain CQ3, 23 Dec 2026; clean quality plan section 4)
// The weft grades of the 14 days to a day, by the Stops tab's own rules (wfGrades in the pack's wfg): how many looms in each grade, the qualities by the picks they lose above the
// benchmark, the looms to fix first with what the benchmark gives each (effective RPM, picks lost, realisation), and the plant's cost per pick at it (the page's wcost: the
// latest costing day's lines held, only the lines that grow with picks added). a = {lv (floor, a width, a quality or a loom), day, grade (A to E: only those looms, WD2), yarn (a weft
// yarn's name, or "all": the looms behind it, on the latest day)}
const BOT_WFROWS = 20;
const botLost = (v) => !bcOk(v) ? 'no figure' : v > 0 ? `${v < 0.5 ? 'under 1' : fwN(v, 0)} picks a day it ran` : 'none';
// The per-day factor (calc.js brkK) of a graded loom: its breaks a day in 24 hours ÷ its rate; of several looms, by their picks and hours
const botWk = (r) => bcOk(r.t) ? brkK(r.p, r.t) : null, botWkL = (L) => L.every((r) => bcOk(r.t)) ? brkK(L.reduce((x, r) => x + r.p, 0), L.reduce((x, r) => x + r.t, 0)) : null;
function botWeft(P, a) {
  a = a || {};
  const lv = a.lv || 'floor', k = bcLvKind(String(lv)), d = a.day || P.day;
  if (a.yarn) return botWeftYarn(P, a, d);
  if (!['floor', 'width', 'quality', 'loom'].includes(k) || (k !== 'floor' && !(P.levels || {})[lv])) return {lv, why: `Weft grades are told for the floor, a width, a quality or a loom; there is no "${lv}".`, next: 'Use find to get the id.'};
  if (!P.ro) return {lv, why: 'The data does not hold each shift\'s rows yet, so no loom can be graded.', next: 'Ask for the figures weft_ld and weft_h; the grades come with the next Daily run.'};
  if (!(P.wfg || {})[d]) return {lv, why: `Weft grades are kept for the last ${BC_WFDAYS} days, up to ${botDm(P.day)}.`, next: 'Ask for a later day.'};
  if (a.grade && !WF_LET.includes(a.grade)) return {lv, why: `There is no grade "${a.grade}".`, next: 'Use A, B, C, D or E.'};
  const from = bcAdd(d, 1 - WF.win), W = BC_FIGS.weft_rate, R = bcWfRows(P, lv, d), G = R.filter((r) => r.g), pp = bcWfPp(P, d), rsOf = (r, v) => { const q = pp.get(`${r.l}|${r.w}|${r.hg}`); return q && bcOk(v) ? v * q.pp / 100 : null; }, now = d === P.day && P.wfb ? P.wfb.q || {} : {};
  const sum = (L, f) => { const v = L.map(f).filter(bcOk); return v.length ? v.reduce((x, y) => x + y, 0) : null; };
  const lost = (L) => { const v = sum(L, (r) => r.fd), m = P.money ? sum(L, (r) => rsOf(r, bcOk(r.fd) ? r.fd / FC_PICKS_PER_INCH : null)) : null; return {picks_lost_shown: v == null ? 'no figure' : v > 0 ? (v / PICK_LAKH < 0.0005 ? 'under 0.001 lakh' : botShow(BC_FIGS.weft_gain, v / PICK_LAKH)) : 'none', ...(P.money ? {realisation_shown: m == null ? 'not priced' : botRsShow(m)} : {})}; };
  const loom = (r) => ({loom: r.l, level: `loom ${r.l} (${r.hg})`, width: r.w, breaks_a_day_shown: bcBrkP(r.r, r.r * r.p / 1e5, botWk(r), 'weft breaks a day'), ...(bcOk(r.b) ? {benchmark_shown: bcBrkP(r.b, null, botWk(r), 'a day on its picks') + (r.e ? ', estimated' : '')} : {}), days_shown: `${r.n} day${r.n === 1 ? '' : 's'}`,
    ...(r.g ? {grade: r.g, times_shown: botTimes(r.x), over_shown: `over ${WF.often} times it on ${r.o} of its last ${r.of} days`, consistent: r.c === 1, ...(bcOk(r.e0) ? {erpm_now_shown: `${fwN(r.e0, 0)} RPM`, erpm_at_benchmark_shown: `${fwN(r.e1, 0)} RPM`} : {}),
      picks_lost_shown: botLost(r.pk), ...(P.money ? {realisation_shown: rsOf(r, r.pk) == null ? 'not priced' : botRsShow(rsOf(r, r.pk))} : {})}
      : {why: `Under ${WF.days} clean days or ${WF.lakh} lakh picks in the ${WF.win} days, so no grade.`, next: 'Ask again once it has run longer.'}),
    ...(bcOk(r.v) ? {average_rpm_shown: `${fwN(r.v, 0)} RPM`, rpm_deviation_shown: bcOk(r.s) ? `${fwN(r.s, 1)} RPM day to day` : `no figure under ${WF.sdn} days`,} : {})});
  const setBy = (q, qk) => { const o = (now[q] || {}).weft; if (!o) return {}; return {...(o.l ? {set_by_shown: `loom ${o.l} (${q.split('|').slice(2).join('|')}), ${botDm(o.a)} to ${botDm(o.z)}${o.d < WF.few ? `, on ${o.d} days` : ''}`} : {}), ...(o.m ? {benchmark_moved_shown: `${bcBrkP(o.m.from, null, qk, 'a loom a day')} the day before: ${o.m.why}`} : {})}; };
  const out = {lv, level: botLvName(P, lv, from, d), from, to: d, rule: `Breaks a day = the loom's weft breaks in 24 hours over the ${WF.win} days, without changeover shifts and the first ${CQ_START} shifts after a new beam. Graded on the breaks for the picks woven, so a fast loom is not marked down, against the quality's benchmark: A ${WF_WORD.A}, B ${WF_WORD.B}, C ${WF_WORD.C}, D ${WF_WORD.D}, E ${WF_WORD.E}. Consistent = D or E, and over ${WF.often} times it on ${WF.need} of the last ${WF.of} days. Picks lost = what the loom would have woven, at its own RPM, in the time its breaks above the benchmark took.`,
    benchmark_rule: `The lowest ${WF.win}-day average one loom of the quality reached in the last ${WF.hold} days${d === P.day && P.wfb ? ` (${botDm(P.wfb.from)} to ${botDm(P.wfb.to)})` : ''}, worked again every day; a loom needs ${WF.days} clean days and ${WF.lakh} lakh picks; under ${WF.looms} looms an estimate.`};
  if (!R.length) return Object.assign(out, {why: 'It did not run in these days.', next: 'Ask about another loom or day.'});
  out.grades_shown = WF_LET.map((g) => `${g}: ${G.filter((r) => r.g === g).length}`).join(', ') + ` (looms on a quality; ${R.length - G.length} with too little running)`; out.consistent_shown = `${G.filter((r) => r.c).length} consistent`;
  out.above_benchmark = lost(G); if (k === 'quality') Object.assign(out, setBy(lv, botWkL(R)));
  if (k !== 'loom' && k !== 'quality') { const by = new Map(); for (const r of R) { const q = `q|${r.w}|${r.hg}`; if (!by.has(q)) by.set(q, []); by.get(q).push(r); }
    out.qualities = [...by].map(([q, L]) => ({q, L, v: sum(L, (r) => r.fd)})).sort((x, y) => (y.v ?? -1) - (x.v ?? -1)).slice(0, BOT_WFROWS).map(({q, L}) => ({lv: q, quality: bcLvName(q), breaks_a_loom_a_day_shown: bcBrkP(L.reduce((x, r) => x + r.r * r.p, 0) / L.reduce((x, r) => x + r.p, 0), L.reduce((x, r) => x + r.r * r.p, 0) / 1e5, botWkL(L)), benchmark_shown: bcOk(L[0].b) ? bcBrkP(L[0].b, null, botWkL(L), 'a loom a day on its picks') + (L[0].e ? ', estimated' : '') : 'none yet', ...setBy(q, botWkL(L)), grades_shown: WF_LET.map((g) => `${g}: ${L.filter((r) => r.g === g).length}`).join(', '), ...lost(L)})); }
  const S = (a.grade ? R.filter((r) => r.g === a.grade) : k === 'loom' ? R : k === 'quality' ? R.slice() : G.filter((r) => 'DE'.includes(r.g))).sort((x, y) => (y.pk ?? -1) - (x.pk ?? -1) || (y.x ?? -1) - (x.x ?? -1) || x.l - y.l);
  if (a.grade) out.grade = `${a.grade}, ${WF_WORD[a.grade]} the benchmark`;
  out.looms = S.slice(0, BOT_WFROWS).map(loom); out.count = S.length; out.more = S.length > out.looms.length;
  const C = (BOT_SRC.get(P) || {}).wcost;
  if (k === 'floor' && !a.grade && d === P.day && P.money) out.cost_per_pick = C && C.ok ? {day: C.date, now_shown: `${fwN(C.now, 2)} paise`, at_benchmark_shown: `${fwN(C.then, 2)} paise`, basis: 'Actual', what: 'Every graded loom at its benchmark on that costing day: the fixed and attendance lines held; compressor power, warping, transport, packing and cut pieces grown with the picks.' + (C.gaps.length ? ' Some of those lines have no reading that day, so it is a little low.' : '')} : {why: 'No costing day with loom data to work it on.', next: 'Ask again once the costing is in.'};
  return out;
}
// WD2 (spec 5): the looms behind a weft yarn over the 14 days to the pack's day, as a bar of Stops → What is behind it opens them (wfBehind in the pack's wfy). Its rates hold the start-up
// shifts, so a loom's can differ from its grade's
function botWeftYarn(P, a, d) {
  const Y = P.wfy || [], W = BC_FIGS.weft_rate, name = (y) => `${y.name}, ${y.w} cm`, w = bcLvKind(String(a.lv || 'floor')) === 'width' ? String(a.lv).split('|')[1] : null, all = Y.filter((y) => !w || y.w === w), from = bcAdd(P.day, 1 - WF.win);
  if (d !== P.day) return {yarn: a.yarn, why: `The looms behind a weft yarn are kept for the latest day only, ${botDm(P.day)}.`, next: 'Ask without a day.'};
  if (!all.length) return {yarn: a.yarn, why: 'No weft yarn is known for the looms of these 14 days.', next: 'The weft yarn comes from each quality\'s fabric link; ask the weft tool by quality instead.'};
  const line = (y) => ({yarn: y.name, width: y.w, breaks_a_loom_a_day_shown: bcBrkP(y.wb / y.p * 1e5, y.wb, brkK(y.p, y.t)), average_at_width_shown: bcBrkP(y.own, null, brkK(y.p, y.t), 'a loom a day on its picks'), breaks_shown: `${fwN(y.wb, 0)} weft breaks`, looms_shown: `${new Set(y.rows.map((r) => r.l)).size} looms`, picks_lost_shown: bcOk(y.pl) ? (y.pl > 0 ? `${botShow(BC_FIGS.weft_gain, y.pl)} above the width's average` : 'none') : 'no figure'});
  const n = String(a.yarn).trim().toLowerCase(), hit = n === 'all' ? [] : all.filter((y) => y.name.toLowerCase() === n), M = hit.length ? hit : n === 'all' ? [] : all.filter((y) => y.name.toLowerCase().includes(n));
  const out = {from, to: P.day, rule: `Weft breaks a loom a day over the ${WF.win} days, the first ${CQ_START} shifts after a new beam counted (the grades leave them out).`};
  if (!M.length) return Object.assign(out, {yarns: all.slice(0, BOT_WFROWS).map(line), more: all.length > BOT_WFROWS, ...(n === 'all' ? {} : {why: `No weft yarn named "${a.yarn}" ran in these days.`, next: 'Use one of the names listed.'})});
  out.yarns = M.slice(0, 3).map((y) => { const by = new Map(); for (const r of y.rows) { const o = by.get(r.hg) || {n: 0, wb: 0, p: 0, t: 0}; o.n++; o.wb += r.wb; o.p += r.p; o.t += r.t; by.set(r.hg, o); }
    return Object.assign(line(y), {qualities: [...by].map(([q, o]) => ({quality: `${q} · ${y.w}`, breaks_a_loom_a_day_shown: bcBrkP(o.wb / o.p * 1e5, o.wb, brkK(o.p, o.t)), looms_shown: `${o.n} loom${o.n === 1 ? '' : 's'}`, breaks_shown: `${fwN(o.wb, 0)} weft breaks`})),
      looms: y.rows.slice(0, BOT_WFROWS).map((r) => ({loom: r.l, level: `loom ${r.l} (${r.hg})`, days_shown: `${r.n} day${r.n === 1 ? '' : 's'}`, breaks_shown: `${fwN(r.wb, 0)} weft breaks`, breaks_a_day_shown: bcBrkP(r.wb / r.p * 1e5, r.wb, brkK(r.p, r.t), 'a day'), ...(bcOk(r.b) ? {benchmark_shown: bcBrkP(r.b, null, brkK(r.p, r.t), 'a day on its picks') + (r.e ? ', estimated' : ''), times_shown: r.b > 0 ? botTimes(r.wb / r.p * 1e5 / r.b) : 'no figure'} : {}), picks_lost_shown: botLost(r.pk), ...(bcOk(r.m) ? {minutes_a_stop_shown: `${fwN(r.m, 1)} minutes a stop`} : {}), ...(r.g ? {grade: r.g} : {})})), more: y.rows.length > BOT_WFROWS}); });
  return out;
}

// ---------------------------------------------------------------- CQ chain CQ5 (24 Dec 2026): a tab's own brief ("Today on this tab"), by day, as it was stored
function botTabBrief(P, a) {
  a = a || {};
  const R = ((BOT_SRC.get(P) || {}).briefs || []).filter((r) => r && (r.tabs || r.lines)), d = a.day || P.day, r = R.find((x) => x.day === d), names = TB_TABS.map((t) => `${t} (${TB_NAME[t]})`).join(', ');
  if (!TB_TABS.includes(a.tab)) return {why: `"${a.tab}" has no brief of its own.`, next: `Use one of ${names}.`};
  const out = {tab: a.tab, name: TB_NAME[a.tab], day: d};
  if (!r) return Object.assign(out, {why: `No tab brief is stored for ${botIsDay(d) ? botDm(d) : 'that day'}.`, days: R.map((x) => x.day).slice(0, 14), next: R.length ? 'Ask for one of the days listed, or use the other tools for that day.' : 'Use the other tools; the first tab briefs come with the next Daily Brief.'});
  if (r.lines) return Object.assign(out, r.lines[a.tab] ? {line_shown: typeof nbParts === 'function' ? nbParts(r.lines[a.tab], r.claims || {}, r.ev || {}, r.saves).map((x) => x.t).join('').replace(/\s+/g, ' ').trim() : tbText(r.lines[a.tab], {claims: r.claims, ev: r.ev}),   /* MB7 part C: the line as its page prints it (a change of a % in points, a unit once) */ next: 'The Daily Brief of that day has the rest.'} : {why: 'The Daily Brief had nothing of its own to say for that page that day.', next: 'Use the other tools for that day.'});   // MB7: the new brief has one line a page
  if (r.tabs.none) return Object.assign(out, {why: 'Fable, which writes the briefs, had reached its limit that day, so no tab brief was written.', next: 'Use the other tools for that day.'});
  const p = (r.tabs.tabs || {})[a.tab] || {left: true}, told = (p.told || []).map((m) => tbText(m.title, {claims: r.claims, ev: r.ev}));
  if (told.length) out.told_in_the_daily_brief_shown = told.join(' · ');
  if (p.left) return Object.assign(out, {why: 'That tab\'s part failed its figure check, so it was left out.', next: 'Use the other tools for that day.'});
  if (p.wait) return Object.assign(out, {why: 'The tab\'s figures were not in when the brief was written.', next: 'Use the other tools for that day.'});
  if (p.quiet) return Object.assign(out, {why: 'Nothing on the tab moved enough to tell that day' + (told.length ? ' beyond the Daily Brief.' : '.'), ...(p.last ? {last_day_with_a_finding: p.last} : {})});
  out.bottom_shown = tbText(p.bottom, p);
  out.findings = (p.findings || []).map((f) => ({title_shown: tbText(f.title, p), text_shown: tbText(f.text, p), ...(tbHeldTxt(f) ? {held_shown: tbHeldTxt(f), since: f.since} : {}), ...(f.doubt ? {data_check: `One of the app's data checks questions a figure of it${brDoubtOf(f, p.ev) ? ` (${brDoubtOf(f, p.ev)})` : ''}: say so.`} : {}),
    figures: (f.claims || []).map((id) => { const c = p.claims[id], e = p.ev[id] || {}; return {fig: c.fig, lv: c.lv, name: e.name, stat: c.stat, from: c.from, to: c.to, shown: brClaim(c, e)}; }), links: f.links}));
  return out;
}
// The stored briefs as the tool reads them: the newest version of each day (briefRows, brief.js), with the claims its tab briefs' "told" lines point to
const botBriefsOf = (rows) => (rows || []).map((r) => { const B = r.brief || {}, E = r.evidence || {}, u = {}; for (const [id, c] of Object.entries(B.claims || {})) { const F = E[id] || BC_FIGS[c.fig] || {}; u[id] = {unit: F.unit, dp: F.dp, ...(F.signed ? {signed: true} : {})}; }
  return {day: String(r.day).slice(0, 10), tabs: r.withdrawn ? null : B.tabs || null, ...(B.shape === 2 && !r.withdrawn ? {lines: B.lines || {}} : {}), claims: B.claims || {}, ev: u}; });

// ---------------------------------------------------------------- the context sent with each question
// Latest days, spans, qualities with widths, looms, cost lines, figures, places, basis: no figure, no money, no rate
// at (MB13B, bot.js botPlace): a place → [the page it is on now, the card's name there]; without it the old tab and its card
function botContext(P, at = (p) => [p.tab, p.card]) {
  const ld = botSpanOf(P, 'loom'), cd = botSpanOf(P, 'cost'), q = bcLvOf(P, 'quality'), lo = bcLvOf(P, 'loom');
  const figs = Object.keys(BC_FIGS).filter((k) => !BC_LD[k]).map((k) => `${k}: ${BC_FIGS[k].name} (${BC_FIGS[k].unit}; ${BC_FIGS[k].lv.join(', ')})`).concat(Object.entries(BOT_XFIGS).map(([k, f]) => `${k}: ${f.name} (${f.unit}; ${f.lv.join(', ')})`));
  // CQ5: a card with nothing to set but the width is one short entry of its tab's line, so the whole list still fits
  const plain = (p) => !p.hl.length && !['period', 'qperiod', 'ref', 'view', 'sort', 'wt', 'since'].some((x) => p[x]), byTab = {}; for (const p of BRIEF_PLACES.filter(plain)) (byTab[at(p)[0]] || (byTab[at(p)[0]] = [])).push(`${p.id} ${at(p)[1]}`);
  const cards = Object.entries(byTab).map(([t, L]) => `${t}: ${L.join('; ')}`);
  const places = BRIEF_PLACES.filter((p) => !plain(p)).map((p) => `${p.id}: ${at(p).join(' · ')}; options: ${['width', 'period', 'qperiod', 'ref', 'view', 'sort', 'wt', 'since'].filter((x) => p[x]).map((x) => x === 'period' || x === 'qperiod' ? 'from, to' : x === 'ref' ? `ref (${p.ref.join(', ')})` : x === 'view' ? `view (${p.view.join(', ')})` : x === 'wt' ? `wt (${BP_WT.join(', ')})` : x).concat(p.tab === 'actions' || p.tab === 'costing' || p.page ? ['day'] : []).join(', ') || 'none'}; hl: ${p.hl.join(', ')}`);
  const lines = [
    `Latest loom day: ${P.day || 'none'}. Loom data: ${ld.a || '—'} to ${ld.b || '—'} (${(P.days || []).length} days). Costing days: ${cd.a || '—'} to ${cd.b || '—'} (${Object.keys(P.cost || {}).length} days).${P.before7 ? ` The 7 plant days before the latest: ${P.before7.from} to ${P.before7.to}.` : ''}`,
    `Money figures: ${P.money ? 'on (As sold, the loom cost basis, costs on Actual)' : 'off (the fabric masters are not loaded on this page)'}.`,
    `Widths: ${bcLvOf(P, 'width').join(', ')}.`,
    `Qualities (id): ${q.join('; ')}.`,
    `Looms (id, width, quality on the latest day): ${lo.map((x) => `${x} ${(P.levels[x] || {}).width}${(P.levels[x] || {}).q ? ' ' + P.levels[x].q : ''}`).join('; ')}.`,
    // B chain WT: the warp levels, when the loom data carries them
    ...(bcLvOf(P, 'warptype').length ? [`Warp types (id): ${bcLvOf(P, 'warptype').map((x) => `${x} ${P.levels[x].name}`).join('; ')}.`, `Warp yarns (id): ${bcLvOf(P, 'warpyarn').map((x) => `${x} ${P.levels[x].name}`).join('; ')}.`] : []),
    `Cost lines (figure ids): ${(P.lines || []).map((n) => 'line:' + n).join(', ')}.`,
    'Figures (id: name (unit; levels)):', ...figs,
    'Places for links (id: page · card; options; what hl may outline):', ...places,
    'Places with nothing to outline (page: id card; option: width on a page with the width row):', ...cards
  ];
  let s = lines.join('\n');
  if (s.length > 19500) s = s.slice(0, 19500) + '\n(cut at 19,500 characters)';
  return s;
}

// ---------------------------------------------------------------- the checker
// Numbers in a text: [{t (as written), x (its size), d (decimals), i (where), int}]; Indian grouping and ordinals read
function botNums(text) {
  const out = [];
  for (const m of String(text).matchAll(/\d+(?:,\d{2,3})*(?:\.\d+)?(?:st|nd|rd|th)?/g)) {
    const t = m[0].replace(/(st|nd|rd|th)$/, ''), dot = t.indexOf('.');
    out.push({t: m[0], x: Math.abs(parseFloat(t.replace(/,/g, ''))), d: dot < 0 ? 0 : t.length - dot - 1, i: m.index, int: dot < 0});
  }
  return out;
}
// What the log holds: entries {x, sign, chg, good, doubt, gap, fig, lv, from, to} from every figure, change, rank and rupees a
// day, and the numbers inside the shown texts, whys and next steps; counts (n, of, rows, levels, rank_of) as exact integers;
// says: the whys and the data checks' words (rule 6: "no target" needs one of them). gap (BM1) = {now, ref} on a gap to a target
// or a benchmark: the answer must give its reference too (rule 5).
const BOT_VALK = new Set(['v', 'vs_v', 'change', 'pct_change', 'rs', 'rank', 'now_v', 'ref_v']);
const BOT_CNTK = new Set(['n', 'of', 'count', 'levels', 'rank_of', 'notable_count']);
const BOT_CHGK = new Set(['change', 'pct_change', 'change_shown', 'pct_shown']);
// Divyam, 30 Dec 2026: breaks a loom a day always stand with their number of breaks, which a result shows in brackets after them. botBrkIn writes the number in where a text gives such a figure without it: the only edit code makes to a figure's sentence, as botBrackets does for a loom's quality
const BOT_BRKR = / a (?:loom a )?day \(([\d,]+) breaks?(?:, [\d,.]+ per 100k)?\)$/;
const botBrkNo = (s) => { const m = BOT_BRKR.exec(typeof s === 'string' ? s : ''); return m ? +m[1].replace(/,/g, '') : null; };
function botBrkIn(P, text, pool, W) {
  let t = String(text); const has = new Set(botNums(t).filter((n) => n.int).map((n) => n.x)), at = [], seen = new Set();
  for (const n of botNums(botBlank(P, t, W))) {
    if (n.int || t.substr(n.i, n.t.length) !== n.t) continue; const tol = 0.5 * Math.pow(10, -n.d) + 1e-9, hit = pool.E.filter((e) => Math.abs(e.x - n.x) <= tol), k = hit.length ? hit[0].brk : null;
    if (k == null || has.has(k) || seen.has(k) || !hit.every((e) => e.brk === k)) continue; seen.add(k);
    const u = /^ (?:(?:warp |weft )?breaks? )?(?:(?:per|a) loom(?: (?:per|a) day)?|(?:per|a) day)/i.exec(t.slice(n.i + n.t.length)); at.push([n.i + n.t.length + (u ? u[0].length : 0), k]);
  }
  for (const [i, k] of at.reverse()) t = t.slice(0, i) + bcBrkTxt(k) + t.slice(i);
  return t;
}
function botPool(log) {
  const E = [], C = new Set(), says = [];
  const put = (c, x, sign, chg, gap, brk) => E.push({x: Math.abs(x), brk: brk == null ? null : brk, sign, chg: !!chg, good: c.good, doubt: c.doubt || (!!chg && !!c.moved), gap: gap || null, fig: c.fig, lv: c.lv, from: c.from, to: c.to, vs: chg && c.moved ? c.vs : null});
  const walk = (o, ctx, key) => {
    if (o == null) return;
    if (Array.isArray(o)) {
      if (key === 'days' && o.length && Array.isArray(o[0])) C.add(o.length);
      for (const x of o) {
        if (key === 'days' && Array.isArray(x) && x[3]) {   // a gap's day: [day, gap, shown, both numbers]
          const m = botNums(x[3]), g = {now: m[0].x, ref: m[1].x};
          put(ctx, x[1], Math.sign(x[1]), false, g); for (const n of botNums(x[2])) put(ctx, n.x, 0, false, g);
          put(ctx, g.now, 0); put(ctx, g.ref, 0);
        } else if (key === 'days' && Array.isArray(x) && botBrkNo(x[2]) != null) { const k = botBrkNo(x[2]); put(ctx, x[1], 1, false, null, k); for (const n of botNums(x[2])) put(ctx, n.x, 0, false, null, n.int ? null : k); }
        else walk(x, ctx, key === 'days' ? 'dayv' : key);
      }
      return;
    }
    if (typeof o === 'object') {
      const fig = typeof o.fig === 'string' ? o.fig : (typeof o.lv === 'string' && ctx.fig) || null;
      const F = fig ? (BC_FIGS[fig] || (fig.startsWith('line:') ? {good: -1} : botX(fig) ? BOT_XFIGS[fig] : null)) : null;
      const c = F ? {good: F.good || 0, doubt: Array.isArray(o.doubt) && o.doubt.length > 0, moved: Array.isArray(o.doubt_move) && o.doubt_move.length > 0, vs: ctx.vs, fig, lv: typeof o.lv === 'string' ? o.lv : ctx.lv, from: ctx.from, to: ctx.to} : Object.assign({}, ctx);
      if (typeof o.lv === 'string' && !F) c.lv = o.lv;
      if (botIsDay(o.from) && botIsDay(o.to)) { c.from = o.from; c.to = o.to; }
      if (o.vs && botIsDay(o.vs.from) && botIsDay(o.vs.to)) c.vs = {from: o.vs.from, to: o.vs.to};
      const gap = typeof o.ref_v === 'number' && typeof o.now_v === 'number' ? {now: o.now_v, ref: o.ref_v} : null;
      if (Array.isArray(o.rows)) C.add(o.rows.length);
      if (Array.isArray(o.events)) C.add(o.events.length);
      for (const [k, v] of Object.entries(o)) {
        if (k === 'gap_shown') continue;   // its three numbers are now, ref and v
        const g = gap && (k === 'v' || k === 'shown') ? gap : null;
        const bn = k === 'v' ? botBrkNo(o.shown) : botBrkNo(v);
        if (typeof v === 'number' && isFinite(v)) {
          if (BOT_CNTK.has(k) && Number.isInteger(v)) C.add(v);
          if (BOT_VALK.has(k)) put(c, v, Math.sign(v), BOT_CHGK.has(k), g, bn);
        } else if (typeof v === 'string' && (/shown$/.test(k) || ['why', 'next', 'vs_why', 'what', 'rule'].includes(k))) {
          if (/^\d{4}-\d\d-\d\d$/.test(v)) continue;
          if (['why', 'vs_why', 'what'].includes(k)) says.push(v);
          const neg = /^\s*[−-]/.test(v), pos = /^\s*\+/.test(v);
          for (const n of botNums(v.replace(/\b\d{4}-\d\d-\d\d\b/g, ' '))) put(c, n.x, neg ? -1 : pos ? 1 : 0, BOT_CHGK.has(k), g, n.int ? null : bn);
        } else if (v && typeof v === 'object') walk(v, c, k);
      }
      return;
    }
    if (typeof o === 'number' && isFinite(o) && key === 'dayv') put(ctx, o, Math.sign(o), false);
    else if (typeof o === 'string' && key === 'dayv' && !/^\d{4}-\d\d-\d\d$/.test(o)) for (const n of botNums(o)) put(ctx, n.x, 0, false);
  };
  for (const r of log || []) walk(r && r.result !== undefined ? r.result : r, {good: 0, doubt: false, moved: false, vs: null, fig: null, lv: null, from: null, to: null}, '');
  return {E, C, says};
}

// ---------------------------------------------------------------- BM1 (his rule 1): every loom carries its quality
// The loom numbers in a text: "loom 65", "looms 12, 14 and 20", each with the brackets right after it: [{n, i, len, br: {i, len,
// text} | null}]. Only looms in the data; a list goes on only after "looms", and stops at a number that counts something
// ("looms 12 and 14, 3 breaks").
const BOT_UNITW = /^\s*(?:%|(?:breaks?|stops?|days?|looms?|hours?|loom-h|h|rpm|cfm|lakh|picks?|points?|paise|metres?|m|kgf|ft³|times?|shifts?|of)\b)/i;
function botLooms(P, text) {
  const t = String(text), out = [], known = (n) => !!(P.levels || {})['l|' + n];
  const re = /\b(looms?) (?=\d)/gi;
  let m;
  while ((m = re.exec(t))) {
    const many = /s$/i.test(m[1]);
    let i = m.index + m[0].length;
    for (;;) {
      const d = /^\d{1,3}(?![\d%]|[.,]\d)/.exec(t.slice(i));
      if (!d || !known(String(+d[0]))) break;
      const rest = t.slice(i + d[0].length);
      if (out.length && many && out[out.length - 1].run === m.index && BOT_UNITW.test(rest)) break;
      const b = /^ ?\((?:[^()]|\([^()]*\))*\)/.exec(rest), o = {n: String(+d[0]), i, len: d[0].length, run: m.index, br: null};
      if (b) { const lead = b[0].startsWith(' ') ? 1 : 0; o.br = {i: i + d[0].length + lead + 1, len: b[0].length - lead - 2, text: b[0].slice(lead + 1, -1)}; }
      out.push(o);
      i += d[0].length + (b ? b[0].length : 0);
      const sep = many ? /^(?:, and | and | or | & |, )(?=\d)/.exec(t.slice(i)) : null;
      if (!sep) break;
      i += sep[0].length;
    }
    re.lastIndex = Math.max(re.lastIndex, i);
  }
  return out;
}
// The windows a conversation used: each result's own, its vs, each event's day, and the latest day
function botWindows(P, log) {
  const W = [], add = (a, b) => { if (botIsDay(a) && botIsDay(b) && a <= b && !W.some((w) => w.from === a && w.to === b)) W.push({from: a, to: b}); };
  for (const r of log || []) {
    for (const o of [r && r.result !== undefined ? r.result : r, r && r.input]) {
      if (!o || typeof o !== 'object') continue;
      add(o.from, o.to); if (o.vs) add(o.vs.from, o.vs.to);
      for (const e of Array.isArray(o.events) ? o.events : []) add(e.date, e.date);
    }
  }
  add(P.day, P.day);
  return W;
}
// The words in a loom's brackets: the qualities it ran in the window of the latest result that names it, else the latest day's
function botQFor(P, n, log) {
  const re = new RegExp(`"l\\|${n}"|"loom":${n}[,}]`);
  for (const r of (log || []).slice().reverse()) {
    const o = r && r.result !== undefined ? r.result : r;
    if (!o || typeof o !== 'object' || !botIsDay(o.from) || !botIsDay(o.to) || !re.test(JSON.stringify(o))) continue;
    const q = botLoomQ(P, n, o.from, o.to); if (q) return q;
  }
  return botLoomQ(P, n, P.day, P.day);
}
// A text with every loom's quality in brackets: a missing one is written in (his yes); a quality the loom did not run in any
// window used is refused with the right name. → {text, why}
function botBrackets(P, text, log, where, W) {
  const why = [], names = bcQNames(P), pad = (s) => ' ' + botNorm(s) + ' ';
  let t = String(text);
  for (const o of botLooms(P, t).reverse()) {
    const q = botQFor(P, o.n, log); if (!q) continue;
    if (!o.br) { t = t.slice(0, o.i + o.len) + ` (${q})` + t.slice(o.i + o.len); continue; }
    const mine = new Set();
    const src = BOT_SRC.get(P);
    if (src) { for (const w of W) for (const x of loomQuals(src.recs, o.n, w.from, w.to).qs) mine.add(x === 'Unassigned' ? 'no head group' : x); }
    else for (const x of names) if (q.includes(x)) mine.add(x);
    let left = o.br.text; const got = [];
    for (const x of names.concat(['no head group'])) if (left.toLowerCase().includes(x.toLowerCase())) { got.push(x); left = left.replace(new RegExp(x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), ' '); }
    const bad = got.find((x) => !mine.has(x));
    if (bad) { why.push(`${where}: loom ${o.n} did not run ${bad} in any window used; it is Loom ${o.n} (${q})`); continue; }
    if (got.length) continue;
    const first = o.br.text.split(',')[0], a = pad(first), rest = o.br.text.slice(first.length);
    let nt = `${q}, ${o.br.text}`;
    if (a.trim().length >= 3 && /[a-z]/.test(a)) {
      if ([...mine].some((x) => pad(x).includes(a))) nt = q + rest;   // a short form of its own quality
      else { const other = names.find((x) => pad(x).includes(a)); if (other) { why.push(`${where}: loom ${o.n} did not run ${first.trim()} in any window used; it is Loom ${o.n} (${q})`); continue; } }
    }
    t = t.slice(0, o.br.i) + nt + t.slice(o.br.i + o.br.len);
  }
  return {text: t, why};
}
// The text with what is not a figure blanked out (same length, so places stay): the digits of a quality's own name, dates
// and date ranges, times, loom numbers of looms in the data, widths
const BOT_NUMW = /\b(half|halved|double|doubled|twice|triple|tripled|quarter|thirds?)\b/i;
const BOT_COUNTW = {two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20};
function botBlank(P, text, W) {
  const sp = (m) => ' '.repeat(m.length), cut = (t, i, n) => t.slice(0, i) + ' '.repeat(n) + t.slice(i + n);
  let t = bcNo7(P, String(text));   // MB5: "the 7 plant days before"
  // loom numbers of looms in the data, and in a loom's brackets the words the app writes for it ("A / B +1", "A, last ran 1 Dec")
  for (const o of botLooms(P, t)) {
    if (o.br) { const own = [...new Set((W || []).map((w) => botLoomQ(P, o.n, w.from, w.to)).concat([botLoomQ(P, o.n, P.day, P.day)]).filter(Boolean))].sort((a, b) => b.length - a.length);
      const q = own.find((x) => o.br.text.startsWith(x)); if (q) t = cut(t, o.br.i, q.length); }
    t = cut(t, o.i, o.len);
  }
  for (const n of bcQNames(P)) if (/\d/.test(n)) t = t.split(n).join(sp(n));
  const M = BC_MON;
  t = t.replace(new RegExp(`\\b\\d{1,2}(st|nd|rd|th)?\\s*[–-]\\s*\\d{1,2}(st|nd|rd|th)? ${M}\\b( \\d{4})?`, 'g'), sp)
    .replace(new RegExp(`\\b${M} \\d{1,2}\\s*[–-]\\s*\\d{1,2}\\b`, 'g'), sp)
    .replace(new RegExp(`\\b\\d{1,2}(st|nd|rd|th)? (of )?${M}\\b( \\d{4})?`, 'g'), sp)
    .replace(new RegExp(`\\b${M} \\d{1,2}(st|nd|rd|th)?\\b(,? \\d{4})?`, 'g'), sp)
    .replace(/\b\d{4}-\d\d-\d\d\b/g, sp).replace(/\b\d{1,2}:\d\d\b/g, sp)
    .replace(/\b(190|280)(?= ?cm\b)/g, sp).replace(/· (190|280)\b/g, sp);
  return t;
}
function botNumWhy(P, text, pool, where, W) {
  const why = [], t = botBlank(P, text, W), used = [];
  const w = t.match(BOT_NUMW); if (w) why.push(`${where}: "${w[0]}" is a figure worked out in words; copy a figure a tool returned instead`);
  for (const m of t.matchAll(/\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/gi)) if (!pool.C.has(BOT_COUNTW[m[1].toLowerCase()])) why.push(`${where}: "${m[1]}" is a count no tool returned`);
  for (const n of botNums(t)) {
    const tol = 0.5 * Math.pow(10, -n.d) + 1e-9, hit = pool.E.filter((e) => Math.abs(e.x - n.x) <= tol);
    const cnt = n.int && pool.C.has(n.x);
    if (!hit.length && !cnt) { why.push(`${where}: "${n.t}" is not a figure any tool returned in this conversation (at the rounding written)`); continue; }
    used.push({n, hit, cnt});
    // direction words next to a number that can only be a change: the sign must agree, and better or worse its direction
    if (!cnt && hit.every((e) => e.chg)) {
      const near = t.slice(Math.max(0, n.i - 60), n.i + n.t.length + 40), up = BC_UP.test(near), dn = BC_DOWN.test(near);
      if (up && !dn && !hit.some((e) => e.sign > 0)) why.push(`${where}: "${n.t}" is a fall, but the words say it rose`);
      if (dn && !up && !hit.some((e) => e.sign < 0)) why.push(`${where}: "${n.t}" is a rise, but the words say it fell`);
      const be = BC_BETTER.test(near), wo = BC_WORSE.test(near);
      if (be && !wo && !hit.some((e) => e.good && e.sign * e.good > 0)) why.push(`${where}: "${n.t}" moved the bad way, but the words say better`);
      if (wo && !be && !hit.some((e) => e.good && e.sign * e.good < 0)) why.push(`${where}: "${n.t}" moved the good way, but the words say worse`);
    }
  }
  return {why, used};
}
// BM1 (his rule 6): "no target", "missing target", "the target is not set" and the like: only when a tool's why or a data check
// says so. The noun must be a figure's setting or reading, not "no rate change".
const BOT_MISSN = '(targets?|benchmarks?|rates?|readings?|settings?|set points?)', BOT_MISSA = '(?:(?:saved|set|effective|rpm|cfm|main|pressure|compressor|sale|valid|own|published|an?|any|the|its)\\s+){0,3}';
const BOT_MISS = [new RegExp(`\\b(?:no|missing|without|lacks?|lacking|not have|not got)\\s+${BOT_MISSA}${BOT_MISSN}\\b(?!\\s+(?:changes?|changed|approvals?|moves?|moved|events?))`, 'gi'),
  new RegExp(`\\b${BOT_MISSN}\\s+(?:(?:is|are|was|were|has|have|been|still|not yet|rpm|cfm)\\s+){0,3}(?:missing|not set|not saved|unset|not there|blank)\\b`, 'gi')];
function botMissWhy(text, pool, where) {
  const why = [];
  for (const re of BOT_MISS) for (const m of String(text).matchAll(re)) {
    const stem = m[1].toLowerCase().replace(/s$/, '');
    if (!pool.says.some((x) => x.toLowerCase().includes(stem) && /\b(no|not|missing|without|blank)\b/i.test(x))) why.push(`${where}: "${m[0]}": no tool result says it is missing; leave it out, or ask the figure tool and say its why`);
  }
  return why;
}
// ans = the answer tool's input; log = every tool result of this conversation ([{name, input, result}] or the results);
// ctx = {P, attempt}. → {ok, why: [reasons], text, links, ask, choices (what the app shows: each loom's quality written in), doubts
// (the data checks that touch the figures used: {what, next}, 3 at most), visuals (the drawable ones), left (why a visual was
// left out, on the retry)}; nothing else is changed, and nothing is fixed quietly.
function botCheck(ans, log, ctx) {
  const P = (ctx && ctx.P) || ctx, why = [], last = !!(ctx && ctx.attempt === 2);
  if (!ans || typeof ans !== 'object') return {ok: false, why: ['the answer is not an object']};
  const pool = botPool(log), W = botWindows(P, log);
  const named = (s, where) => { const r = botBrackets(P, s, log, where, W); why.push(...r.why); return r.text; };
  if (ans.ask != null) {
    if (typeof ans.ask !== 'string' || !ans.ask.trim() || ans.ask.length > BOT_LIM.ask) why.push(`ask: a question of 1 to ${BOT_LIM.ask} characters`);
    if (ans.text != null || (ans.links && ans.links.length) || (ans.visuals && ans.visuals.length)) why.push('ask: a question back has no text, no links and no visuals');
    const ch = ans.choices == null ? [] : ans.choices;
    if (!Array.isArray(ch) || ch.length > BOT_LIM.choices || ch.some((c) => typeof c !== 'string' || !c.trim() || c.length > BOT_LIM.choice)) why.push(`choices: up to ${BOT_LIM.choices}, each 1 to ${BOT_LIM.choice} characters`);
    const say = (s) => typeof s === 'string' ? named(s, 'ask') : s, ask = say(ans.ask), choices = Array.isArray(ch) ? ch.map(say) : [];
    for (const s of [ask].concat(choices)) if (typeof s === 'string' && /\d/.test(botBlank(P, s, W))) why.push('ask: a question back holds no figure');
    return {ok: !why.length, why, ask, choices};
  }
  // the length limit is on the model's own words, before the app writes a quality in
  if (typeof ans.text !== 'string' || !ans.text.trim() || ans.text.length > BOT_LIM.text) why.push(`text: 1 to ${BOT_LIM.text} characters`);
  const L = Array.isArray(ans.links) ? ans.links : [];
  if (!L.length || L.length > BOT_LIM.links) why.push(`links: 1 to ${BOT_LIM.links}`);
  const text = typeof ans.text === 'string' ? botBrkIn(P, named(ans.text, 'text'), pool, W) : '';
  const T = botNumWhy(P, text, pool, 'text', W);
  why.push(...T.why, ...botMissWhy(text, pool, 'text'));
  const used = T.used.slice(), links = [];
  L.forEach((k, i) => {
    const y = k && typeof k === 'object' ? bcLinkWhy(P, k) : 'a link is an object';
    if (y) why.push(`link ${i + 1}: ${y}`);
    if (k && typeof k.label === 'string') {
      const w = `link ${i + 1} label`, lab = named(k.label, w), r = botNumWhy(P, lab, pool, w, W);
      why.push(...r.why, ...botMissWhy(lab, pool, w)); used.push(...r.used); links.push(Object.assign({}, k, {label: lab}));
    } else links.push(k);
  });
  // the visuals (BM1): a bad one sends the answer back once; on the retry it is left out with its reason
  const visuals = [], left = [], V = ans.visuals == null ? [] : ans.visuals;
  if (!Array.isArray(V) || V.length > BOT_LIM.visuals) { if (last) left.push(`A chart or table was left out: ${BOT_LIM.visuals} at most. Next: ask for the other one by itself.`); else why.push(`visuals: ${BOT_LIM.visuals} at most`); }
  for (const [i, v] of (Array.isArray(V) ? V.slice(0, BOT_LIM.visuals) : []).entries()) {
    const y = botVisWhy(P, v);
    if (!y) visuals.push(v); else if (last) left.push(`A ${BOT_VISK[v && v.kind] ? BOT_VISK[v.kind].word : 'chart'} was left out: ${y} Next: ${botVisNext(y)}`); else why.push(`visual ${i + 1}: ${y}`);
  }
  // rule 5: a number that can only be a gap to a target or benchmark needs its reference number in the text, or a visual of it
  for (const u of used) {
    if (u.cnt || !u.hit.length || !u.hit.every((e) => e.gap)) continue;
    const said = u.hit.some((e) => T.used.some((o) => Math.abs(o.n.x - e.gap.ref) <= 0.5 * Math.pow(10, -o.n.d) + 1e-9)), drawn = u.hit.some((e) => visuals.some((v) => botVisHas(v, e.fig, e.lv)));
    if (!said && !drawn) why.push(`text: "${u.n.t}" is a gap: give both its numbers with it, as gap_shown has them (actual, then ${BOT_GAPF[u.hit[0].fig] ? BOT_GAPF[u.hit[0].fig].ref : 'reference'}, then the gap), or draw it`);
  }
  if (typeof ans.text === 'string' && BC_CAUSE.test(ans.text) && !(log || []).some((r) => { const x = r && r.result !== undefined ? r.result : r; return x && ((Array.isArray(x.events) && x.events.length) || Array.isArray(x.rows) && x.rows.length); }))
    why.push('text: "because" needs an event (events or review) or a compare row in this conversation; else say "at the same time as"');
  const dq = used.filter((u) => !u.cnt && u.hit.length && u.hit.every((e) => e.doubt));
  if (ans.doubt !== true && dq.length) why.push('doubt: a figure the answer uses carries a data check; set doubt: true');
  if (ans.doubt != null && typeof ans.doubt !== 'boolean') why.push('doubt: true or false');
  // the checks that touch the figures used, named on the card
  const doubts = [];
  for (const u of dq) for (const e of u.hit) if (e.fig && e.lv && botIsDay(e.from) && botIsDay(e.to)) for (const c of botDoubt(P, e.fig, e.lv, e.from, e.to, e.vs)) if (doubts.length < BOT_LIM.doubts && !doubts.some((x) => x.what === c.what)) doubts.push({name: c.kind, what: c.what, next: c.next, from: e.from, to: e.to});
  return {ok: !why.length, why, text, links, doubts, visuals, left};
}

// ---------------------------------------------------------------- BM1: charts and tables in an answer
// The model names what to draw (kind, figure, levels, window), never a value; every value here comes from the same engine as the
// tools (botRec, bcDaily, bcGapSides). kind: line (daily lines, 1 to 4 levels; effective RPM on one level may carry its Target or
// Benchmark), bars (one figure ranked, 2 to 15 levels), target (effective RPM against its Target or Benchmark, 1 to 15 levels),
// table (1 to 4 figures, 1 to 15 levels; a gap opens into Actual, Target or Benchmark, Gap).
const BOT_VISK = {line: {word: 'line chart', lo: 1, hi: 4}, bars: {word: 'bar chart', lo: 2, hi: 15}, target: {word: 'target chart', lo: 1, hi: 15}, table: {word: 'table', lo: 1, hi: 15}};
const BOT_VREF = {Target: 'erpm_gap_t', Benchmark: 'erpm_gap_b'};
const botVFigs = (v) => v.kind === 'table' ? (Array.isArray(v.figs) ? v.figs : v.fig ? [v.fig] : []) : v.kind === 'target' ? ['erpm'] : [v.fig];
// Why a visual cannot be drawn ('' = it can)
function botVisWhy(P, v) {
  v = botBrkV(v);
  const K = v && typeof v === 'object' ? BOT_VISK[v.kind] : null;
  if (!K) return `kind must be ${Object.keys(BOT_VISK).join(', ')}.`;
  const lv = Array.isArray(v.levels) ? v.levels : [], figs = botVFigs(v);
  if (lv.length < K.lo || lv.length > K.hi || new Set(lv).size !== lv.length) return `a ${K.word} takes ${K.lo} to ${K.hi} different levels.`;
  if (v.kind === 'table' && (!figs.length || figs.length > 4 || new Set(figs).size !== figs.length)) return 'a table takes 1 to 4 different figures (figs).';
  if (v.kind === 'target' && v.fig != null && v.fig !== 'erpm') return 'a target chart draws effective RPM (erpm) only.';
  if (v.kind === 'target' && !BOT_VREF[v.ref]) return 'a target chart needs ref: Target or Benchmark.';
  if (v.kind === 'line' && v.ref != null && !(BOT_VREF[v.ref] && v.fig === 'erpm' && lv.length === 1)) return 'a line\'s ref (Target or Benchmark) goes with effective RPM (erpm) on one level.';
  if ((v.kind === 'bars' || v.kind === 'table') && v.ref != null) return `a ${K.word} takes no ref.`;
  for (const f of figs) for (const x of lv) { const no = botNoWhy(P, botFigDef(P, f), f, x, v.from, v.to); if (no) return no.why; }
  if (v.kind === 'line') {
    if (botNDays(v.from, v.to) > BOT_LIM.daily) return `a line chart is ${BOT_LIM.daily} days at most.`;
    for (const x of lv) if (botDayVals(P, v.fig, x, v.from, v.to).filter((d) => bcOk(d[1])).length < 3) return `a line needs 3 days with a figure; ${botLvName(P, x, v.from, v.to)} has fewer in the window.`;
    return '';
  }
  const ok = lv.filter((x) => figs.some((f) => bcOk(botVal(P, f, x, v.from, v.to).v))).length, need = v.kind === 'table' ? 1 : Math.min(2, lv.length);
  return ok < need ? `it needs ${need === 1 ? 'a row' : need + ' rows'} with a figure; the window has ${ok || 'none'}.` : '';
}
// The next step for a visual left out, by its reason
const botVisNext = (y) => /needs 3 days|days at most/.test(y) ? 'ask with a window of 3 to 62 days.' : /with a figure|no level|reach back|reaches|start on/.test(y) ? 'ask about looms or qualities, and days, that have readings.' : 'ask for it again, naming the figure and the looms or qualities.';
// Does a visual show a gap (rule 5)?
const botVisHas = (v, fig, lv) => !!(BOT_GAPF[fig] && (v.levels || []).includes(lv) && (v.kind === 'target' ? BOT_VREF[v.ref] === fig : v.kind === 'table' && botVFigs(v).includes(fig)));
// "14–20 Dec", "28 Nov – 4 Dec", "20 Dec"
function botSpanTxt(a, b) { return a === b ? botDm(a) : a.slice(0, 7) === b.slice(0, 7) ? `${+a.slice(8)}–${botDm(b)}` : `${botDm(a)} – ${botDm(b)}`; }
// A row's name: a loom shows its quality without pointing ("65 · BSY 3184 68")
function botRowName(P, lv, from, to) {
  if (bcLvKind(lv) === 'loom') { const q = botLoomQ(P, lv.slice(2), from, to); return lv.slice(2) + (q ? ' · ' + q : ''); }
  const n = botLvName(P, lv, from, to); return n[0].toUpperCase() + n.slice(1);
}
// What a visual draws, every value worked here: {kind, title, sub, fig, unit, …}; a day or level with no figure is null, never 0
function botVisual(P, v) {
  v = botBrkV(v);
  const figs = botVFigs(v), F = botFigDef(P, figs[0]), span = botSpanTxt(v.from, v.to), lv = v.levels, nm = (x) => botRowName(P, x, v.from, v.to);
  const o = {kind: v.kind, from: v.from, to: v.to, unit: F.unit, title: `${figs.map((f) => botFigDef(P, f).name).join(' and ')}${v.kind === 'target' ? ` against its ${v.ref.toLowerCase()}` : ''}, ${span}`};
  if (v.kind === 'line') {
    const g = v.ref ? (v.ref === 'Target' ? 'erpm_t' : 'erpm_b') : null, by = lv.map((x) => botDayVals(P, v.fig, x, v.from, v.to));
    o.fig = v.fig; o.dates = by[0].map((d) => d[0]); o.series = lv.map((x, i) => ({lv: x, name: nm(x), vals: by[i].map((d) => bcOk(d[1]) ? d[1] : null), ...(BC_BRK[v.fig] ? ((E) => ({nb: E.map((e) => bcOk(e.nb) ? e.nb : null), rate: E.map((e) => bcOk(e.rate) ? e.rate : null)}))(by[i].map((d) => bcBrkE(P, v.fig, x, d[0], d[0]))) : {})}));
    if (g) o.ref = {name: v.ref, vals: botDayVals(P, g, lv[0], v.from, v.to).map((d) => bcOk(d[1]) ? d[1] : null)};
    if (g && !o.ref.vals.some(bcOk)) { o.ref_why = botGapWhy(P, g, lv[0], v.from, v.to, bcGapSides(P, g, lv[0], v.from, v.to)); o.ref = null; }
    return o;
  }
  const rec = (f, x) => botRec(P, f, x, v.from, v.to), desc = (a, b) => (bcOk(b.v) ? b.v : -Infinity) - (bcOk(a.v) ? a.v : -Infinity);
  if (v.kind === 'bars') { o.fig = v.fig; o.rows = lv.map((x) => { const r = rec(v.fig, x); return {lv: x, name: nm(x), v: r.v, shown: r.shown, why: r.why || null, next: r.next || null}; }).sort(desc); return o; }
  if (v.kind === 'target') {
    // on the gap's own loom-days, so the bar, the mark and the gap tie; with no reference, its effective RPM and why
    o.fig = 'erpm'; o.ref = v.ref;
    o.rows = lv.map((x) => { const g = rec(BOT_VREF[v.ref], x); if (g.v != null) return {lv: x, name: nm(x), v: g.now_v, shown: g.now_shown, ref: g.ref_v, ref_shown: g.ref_shown, gap: g.v, gap_shown: botShow(null, g.v, 'gap')}; const r = rec('erpm', x); return {lv: x, name: nm(x), v: r.v, shown: r.shown, ref: null, why: r.v == null ? r.why : g.why, next: r.v == null ? r.next : g.next}; }).sort(desc);
    return o;
  }
  o.cols = figs.flatMap((f) => { const D = botFigDef(P, f), g = BOT_GAPF[f] && BOT_GAPF[f].gap; return g ? [['Actual', 'RPM'], [BOT_GAPF[f].ref === 'target' ? 'Target' : 'Benchmark', 'RPM'], [BOT_GAPF[f].ref === 'target' ? 'Gap to target' : 'Gap to benchmark', '%']] : [[D.name, D.unit]]; });
  o.rows = lv.map((x) => ({lv: x, name: nm(x), cells: figs.flatMap((f) => { const r = rec(f, x), none = {v: null, shown: 'no figure', why: r.why || null}; return BOT_GAPF[f] && BOT_GAPF[f].gap ? (r.v == null ? [none, none, none] : [{v: r.now_v, shown: r.now_shown}, {v: r.ref_v, shown: r.ref_shown}, {v: r.v, shown: botShow(null, r.v, 'gap')}]) : [r.v == null ? none : {v: r.v, shown: r.shown}]; })}));
  return o;
}

// ---------------------------------------------------------------- B chain COV: what the figure tool answers (conventions: Wider tools follow every change)
// Every BC_FIGS key can be asked of the figure tool, except those in BOT_FIG_NO (key: reason; none today). Every bot figure
// outside BC_FIGS (BOT_XFIGS) has its reason here (BOT_FIG_OUT). tests/test_cov.py holds both lists to the tools.
const BOT_FIG_NO = {};
const BOT_FIG_OUT = {cpicks: 'the costing file\'s own picks, for a question about pick production by the costing file; the brief compares them with the looms\' picks on the Production check card (place prodchk), not as a figure of its own',
  rpm_lost: 'Floor\'s picks lost to speed; the new brief has them as a job of a quality (nb, kind speed), and the figure it scans is the speed itself', eff_lost: 'Floor\'s picks lost to efficiency; the brief tells the most of it by its causes, weft and warp breaks, each with its own job, so telling it again would count the same picks twice', erpm_lost: 'Floor\'s picks lost to effective RPM, speed and efficiency together; the brief tells the parts'};

// ---------------------------------------------------------------- one runner per tool of supabase/functions/ask/tools.json
// BOT_TOOLS[name](P, input, log) → the tool's result; answer is the checker
// Divyam, 30 Dec 2026: one loom on one day is told by its number of breaks, never by a rate. A break rate asked of it is answered by its count, and the result says so.
const BOT_BRKN = 'One loom on one day is told by its number of breaks, not by a rate per 100k machine picks. Over several days it is told by its breaks a day.';
const botBrkSaid = (r, on) => on && r && typeof r === 'object' ? Object.assign(r, {breaks_note: BOT_BRKN}) : r;
function botBrkA(a, lv, one) {   // a tool's input with breaks a loom a day in place of the rate, and the count in place of both where every value is one loom on one day
  const one1 = a && a.since == null && one, f = one1 ? bcBrkFig(a.fig, lv, 'd', 'd') : a && (BC_LD[a.fig] || a.fig); return !a || f === a.fig ? [a, false] : [Object.assign({}, a, {fig: f}), one1 && f === BC_BRK[a.fig]];
}
function botBrkV(v) {   // a visual: a line of looms is a value a day; bars and a table of looms, over one day
  if (!v || typeof v !== 'object') return v;
  const one = Array.isArray(v.levels) && v.levels.length && v.levels.every((x) => bcLvKind(String(x)) === 'loom') && (v.kind === 'line' || v.from === v.to), g = (f) => (one ? BC_BRK[f] : BC_LD[f]) || f; return Object.assign({}, v, v.fig ? {fig: g(v.fig)} : {}, Array.isArray(v.figs) ? {figs: [...new Set(v.figs.map(g))]} : {});
}
const BOT_TOOLS = {
  find: (P, a) => botFind(P, a),
  figure: (P, a) => { const [b, on] = botBrkA(a, a && a.lv, a && a.from === a.to); return botBrkSaid(botFigure(P, b), on); },
  daily: (P, a) => { const [b, on] = botBrkA(a, a && a.lv, true); return botBrkSaid(botDaily(P, b), on); },
  compare: (P, a) => { const [b, on] = botBrkA(a, a && a.kind === 'loom' ? 'l|' : '', a && a.from === a.to); return botBrkSaid(botCompare(P, b), on); },
  review: (P, a) => botReview(P, a),
  events: (P, a) => botEvents(P, a),
  beams: (P, a) => botBeams(P, a),
  weft: (P, a) => botWeft(P, a),   // CQ3
  tab_brief: (P, a) => botTabBrief(P, a),   // CQ5
  answer: (P, a, log) => botCheck(a, log, {P})   // the answer tool is the checker
};
// A tool call from the model: its result, or an error the model can read (never a crash)
function botRun(P, name, input, log) {
  const f = BOT_TOOLS[name];
  if (!f) return {is_error: true, result: {why: `There is no tool "${name}".`}};
  try { return {is_error: false, result: f(P, input || {}, log || [])}; } catch (e) { return {is_error: true, result: {why: `The ${name} tool failed on this input.`, next: 'Ask in other words, or about one figure at a time.'}}; }
}

// ---------------------------------------------------------------- CQ chain CQ1 (23 Dec 2026): what the model is sent
// The page keeps every tool result whole (the log botCheck reads); the model gets it without what it may not copy anyway: the raw
// number beside its shown text. A compare's rows go as lists in the order of row_fields, so 72 looms take about the room 30 took.
const BOT_RAW = {v: 'shown', vs_v: 'vs_shown', change: 'change_shown', pct_change: 'pct_shown', rs: 'rs_shown', now_v: 'now_shown', ref_v: 'ref_shown'};
const BOT_ROWF = ['id', 'level', 'shown', 'vs_shown', 'change_shown', 'pct_shown', 'better', 'rs_shown', 'rank', 'more'];
function botSend(r) {
  if (Array.isArray(r)) return r.map(botSend);
  if (!r || typeof r !== 'object') return r;
  if (typeof r.kind === 'string' && Array.isArray(r.rows) && r.rows.length && r.rows.every((x) => x && typeof x.id === 'string')) {
    const o = botSend(Object.assign({}, r, {rows: null})), named = r.rows.some((x) => x.level), of = r.rows.find((x) => x.rank_of != null), f = BOT_ROWF.filter((k) => k !== 'level' || named);
    o.row_fields = f; if (of) o.rank_of = of.rank_of;
    o.rows = r.rows.map((x) => {
      const y = botSend(x), more = {};
      // the rest of a row only where it says something: a gap's two numbers, a guess, a data check, why there is no figure, why it is notable
      for (const [k, v] of Object.entries(y)) if (!BOT_ROWF.includes(k) && !['lv', 'n', 'of', 'rank_of', 'fig', 'unit', 'now_shown', 'ref_shown', 'guessed'].includes(k) && !(k === 'notable' && !v) && !(k === 'notable_why' && !y.notable) && !(k === 'name' && r.kind !== 'line') && !(Array.isArray(v) && !v.length)) more[k] = v;
      if (y.n != null && y.of != null && y.n !== y.of) more.days = `${y.n} of ${y.of}`;
      const a = f.slice(0, -1).map((k) => y[k] == null ? null : y[k]);
      if (Object.keys(more).length) a.push(more);
      return a;
    });
    return o;
  }
  const o = {};
  for (const [k, v] of Object.entries(r)) {
    if (BOT_RAW[k] && typeof r[BOT_RAW[k]] === 'string') continue;
    // a day by day list: [day, shown] (a gap's day keeps both its numbers)
    o[k] = k === 'days' && Array.isArray(v) && v.every((x) => Array.isArray(x) && x.length >= 3) ? v.map((x) => [x[0]].concat(x.slice(2))) : botSend(v);
  }
  return o;
}
// An older result cut down when a question's messages grow past what one request takes: its own words and window, the first rows, and
// what was left out with its next step. text = the result as it was sent; keep = how many entries of each list stay
function botTrim(text, keep = 5) {
  let r; try { r = JSON.parse(text); } catch (e) { return text; }
  if (!r || typeof r !== 'object') return text;
  const o = {}, cut = [];
  for (const [k, v] of Object.entries(r)) {
    if (Array.isArray(v) && v.length > keep && k !== 'row_fields') { o[k] = v.slice(0, keep); cut.push(`${v.length - keep} more ${k}`); } else if (v && typeof v === 'object' && !Array.isArray(v) && JSON.stringify(v).length > 1500) cut.push(k); else o[k] = v;
  }
  if (!cut.length) return text;
  o.cut = `${cut.join(', ')} left out here to save room: call the tool again if the answer needs them.`;
  const t = JSON.stringify(o);
  return t.length < text.length ? t : text;
}
