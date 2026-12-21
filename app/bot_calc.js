// W2 Looms · app/bot_calc.js — the ask bot's tools and its figure checker (B chain BOT-1, Divyam 21 Dec 2026; design
// claude/2026-12-21_ask-bot-design.md sections 4 and 6). Pure functions, no DOM and no page state, loaded by the app after
// brief_calc.js and under Node by the tests. Admin only: the page (BOT-2) calls them only when fxIsAdmin() is true.
// The model picks tools and writes words; it never does arithmetic. Every figure a tool returns is the Daily Brief's figure
// (bcBase / bcFig / bcStat in brief_calc.js, which the brief's check ties to the screens), printed as the app prints it, with
// its days, and its why and next step when there is none (never 0). No tool returns a rate, a price, a master value, a
// passcode or an email. botCheck refuses an answer holding a number no tool returned, at the rounding written.
'use strict';

const BOT_V = 1;
const BOT_LIM = {text: 1800, ask: 200, choice: 40, choices: 4, links: 4, label: 60, daily: 62, rows: 30, find: 8, events: 40, checks: 6};
// The base the tools work on: the brief's base from the data the page has loaded (inp as bcPack's: loom, costing, masters,
// targets, tg, single, compsp, rates, corrections, issues)
function botBase(inp) { return bcBase(inp); }

// ---------------------------------------------------------------- figures: the brief's, plus the bot's own cpicks
// cpicks: the picks in the costing file (lakh a day, floor), as the Production check's costing side
const BOT_CPICKS = {name: 'Picks in the costing file', unit: 'lakh a day', dp: 2, side: 'cost', agg: 'mean', good: 1, add: true, lv: ['floor']};
// B chain COV: the bot's figures beyond the brief's BC_FIGS, one list (each has its reason in BOT_FIG_OUT, beside the tools)
const BOT_XFIGS = {cpicks: BOT_CPICKS};
const botFigDef = (P, fig) => Object.prototype.hasOwnProperty.call(BOT_XFIGS, fig) ? BOT_XFIGS[fig] : bcFigDef(P, fig);
function botVal(P, fig, lv, from, to) {
  if (fig !== 'cpicks') return bcFig(P, fig, lv, from, to);
  const ds = bcWinDays(P, 'cost', from, to), v = ds.map((d) => P.cost[d].pk / 1e5).filter(bcOk);
  return {v: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, n: v.length, of: ds.length, w: v.length};
}
function botDayVals(P, fig, lv, from, to) {
  const F = botFigDef(P, fig); if (!F) return [];
  return bcWinDays(P, F.side, from, to).map((d) => [d, botVal(P, fig, lv, d, d).v]);
}
const botR = (x) => bcOk(x) ? +x.toPrecision(10) : null;
const botDm = (d) => { const t = new Date(d + 'T00:00:00Z'); return t.getUTCDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][t.getUTCMonth()]; };
const botNDays = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;
const botIsDay = (d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d));
// The same number of days just before a window
const botVsOf = (from, to) => ({from: bcAdd(from, -botNDays(from, to)), to: bcAdd(from, -1)});

// ---------------------------------------------------------------- the app's printers
const BOT_SHORT = {'lakh a day': 'lakh', 'metres a day': 'metres a day'};
// A figure as the app prints it: kind 'v' (the value), 'chg' (a change: signed, % figures in points), 'pct' (a % change),
// 'tot' (a total over the window: the unit without "a day")
function botShow(F, v, kind = 'v') {
  if (!F || !bcOk(v)) return 'no figure';
  if (kind === 'pct') return (v > 0 && /[1-9]/.test(fwN(v, 1)) ? '+' : '') + fwN(v, 1) + '%';
  const sg = (s) => kind === 'chg' && v > 0 && /[1-9]/.test(s) ? '+' + s : s;
  const u = kind === 'tot' ? F.unit.replace(/ a day$/, '') : F.unit;
  if (u.startsWith('₹')) return sg(fcLk(v)) + (fcLkU(v) ? ' lakh' : '') + u.slice(1);
  if (u === '%' || u.startsWith('% of')) return sg(fwN(v, F.dp)) + (kind === 'chg' ? ' points' : '%');
  return sg(fwN(v, F.dp)) + ' ' + (kind === 'tot' && u === 'lakh' ? 'lakh' : BOT_SHORT[u] || u);
}
const botRsShow = (x) => bcOk(x) ? fcLk(x) + (fcLkU(x) ? ' lakh' : '') + ' a day' : 'no figure';
const botLvName = (P, lv) => lv === 'floor' ? 'the floor' : bcLvName(lv, P);

// ---------------------------------------------------------------- why a window has no figure, with its next step
function botSpanOf(P, side) { const ds = side === 'loom' || side === 'money' ? P.days : Object.keys(P.cost).sort(); return {a: ds[0] || null, b: ds[ds.length - 1] || null}; }
function botNoWhy(P, F, fig, lv, from, to) {
  if (!F) return {why: `There is no figure "${fig}".`, next: 'Use find (kind figure) or the figure list in the context.'};
  const k = bcLvKind(String(lv || ''));
  if (!k || (k !== 'floor' && !(P.levels || {})[lv])) return {why: `There is no level "${lv}" in the data.`, next: 'Use find to get the id of a quality, loom or width.'};
  if (!F.lv.includes(k)) return {why: `${F.name} is not worked on ${botLvName(P, lv)}.`, next: `Ask about it on ${F.lv.join(' or ')}.`};
  if (!botIsDay(from) || !botIsDay(to) || from > to) return {why: 'The window needs from ≤ to, as YYYY-MM-DD.', next: 'Ask with dates.'};
  if (F.side === 'money' && !P.money) return {why: 'The money figures need the fabric masters, which are not loaded on this page.', next: 'Open Realisation once, then ask again.'};
  const s = botSpanOf(P, F.side);
  if (!s.a) return {why: F.side === 'cost' ? 'There is no costing day in the data.' : 'There is no loom day in the data.', next: 'Wait for the next Daily run.'};
  if (P.day && to > P.day) return {why: `The data reaches ${botDm(P.day)} only (the latest loom day).`, next: `Ask about days up to ${botDm(P.day)}.`};
  if (from < s.a) return F.side === 'cost'
    ? {why: `Costing figures start on ${botDm(s.a)}.`, next: `Ask about a day from ${botDm(s.a)} on.`}
    : {why: `${F.side === 'money' ? 'Money' : 'Loom'} figures reach back to ${botDm(s.a)} only (the loom data's 60 days).`, next: `Ask about a day from ${botDm(s.a)} on.`};
  return null;
}
// One figure on one level over a window: {fig, name, lv, level, from, to, v, shown, unit, n, of, doubt, why?, next?}
function botRec(P, fig, lv, from, to) {
  const F = botFigDef(P, fig), base = {fig, name: F ? F.name : fig, lv, level: botLvName(P, lv), from, to};
  const no = botNoWhy(P, F, fig, lv, from, to);
  if (no) return Object.assign(base, {v: null, shown: 'no figure', unit: F ? F.unit : null, n: 0, of: 0, doubt: []}, no);
  const r = botVal(P, fig, lv, from, to);
  const o = Object.assign(base, {v: botR(r.v), shown: botShow(F, r.v), unit: F.unit, n: r.n, of: r.of, doubt: botDoubt(P, fig, lv, from, to)}, bcOk(r.v) ? botGuessed(P, fig, lv, from, to) : {});
  if (!bcOk(r.v)) Object.assign(o, r.of ? {why: `No figure on these days: ${botLvName(P, lv)} has no ${F.side === 'loom' ? 'loom reading' : F.side === 'money' ? 'priced day' : 'costing figure'} for ${F.name} in the window.`, next: 'Ask about days it ran, or about another level.'}
    : {why: `There is no ${F.side === 'loom' ? 'loom' : 'costing'} day between ${botDm(from)} and ${botDm(to)}.`, next: 'Ask about other days.'});
  return o;
}
// Round GL1 (guessed links design 6): a money figure priced partly on a guessed link carries guessed (its share of the priced
// picks, %) and guessed_shown, which the model must say ("rests on a guessed link"); none: nothing added
function botGuessed(P, fig, lv, from, to) {
  const g = fig === 'cpicks' ? 0 : bcGuessedOf(P, fig, lv, from, to);
  if (!(g > 0)) return {};
  const pc = Math.max(1, Math.round(g * 100));
  return {guessed: pc, guessed_shown: `${pc}% of its priced picks rest on a guessed link (not yet approved)`};
}
function botDoubt(P, fig, lv, from, to) {
  const f = fig === 'cpicks' ? 'prod_m' : fig;
  return bcDoubtOf(P, f, lv, from, to).slice(0, BOT_LIM.checks).map((c) => ({kind: c.kind, what: c.what, next: c.next}));
}
// The value against vs: its change, % change, better or worse by the figure's own direction
function botMove(P, F, a, b) {
  const ch = bcOk(a) && bcOk(b) ? a - b : null, pc = bcOk(ch) && b !== 0 ? ch / Math.abs(b) * 100 : null;
  return {change: botR(ch), change_shown: bcOk(ch) ? botShow(F, ch, 'chg') : 'no figure', pct_change: botR(pc), pct_shown: bcOk(pc) ? botShow(F, pc, 'pct') : 'no figure',
    better: !bcOk(ch) || !F.good ? null : ch * F.good > 0 ? 'better' : ch * F.good < 0 ? 'worse' : 'same'};
}
// Rupees a day a move is worth, at the window's own days: money as it is; per folded pick × the window's A-grade folded picks a
// day; a loom a day × its looms; a cost per pick × the window's picks a day (folded picks for folded cost)
function botRs(P, fig, lv, from, to, dv) {
  const F = botFigDef(P, fig); if (!F || !bcOk(dv) || fig === 'cpicks') return null;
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
// One row: the figure in the window and in vs, its move, rupees a day, notable
function botRow(P, fig, lv, from, to, vs) {
  const F = botFigDef(P, fig), r = botRec(P, fig, lv, from, to);
  const b = vs ? botRec(P, fig, lv, vs.from, vs.to) : null;
  if (b) Object.assign(r, {vs_v: b.v, vs_shown: b.shown}, b.v == null && b.why ? {vs_why: b.why} : {}, botMove(P, F || {}, r.v, b.v));
  if (b && bcOk(r.change)) { const rs = botRs(P, fig, lv, from, to, r.change); r.rs = botR(rs); r.rs_shown = botRsShow(rs); }
  if (b && fig !== 'cpicks') Object.assign(r, botNotable(P, fig, lv, from, r.v, b.v));
  return r;
}
// A row inside a compare or a review, kept short: the window, unit and name are the result's own; a gap's fields and the
// data checks' detail (the result's checks list) left out; doubt = the kinds of check that touch it
function botSlim(r, keepName) {
  const o = {};
  for (const [k, v] of Object.entries(r)) {
    if (k === 'from' || k === 'to' || k === 'level' || (!keepName && (k === 'name' || k === 'unit' || k === 'fig'))) continue;
    if (v == null || (k === 'rs_shown' && v === 'no figure')) continue;
    o[k] = k === 'doubt' ? [...new Set(v.map((c) => c.kind))] : v;
  }
  return o;
}
const botChecksOf = (rows) => { const out = []; for (const r of rows) for (const c of r.doubt || []) if (!out.some((x) => x.kind === c.kind && x.what === c.what)) out.push(c); return out.slice(0, BOT_LIM.checks); };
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
  const figs = Object.keys(BC_FIGS).map((k) => [k, BC_FIGS[k]]).concat(Object.entries(BOT_XFIGS));
  for (const [k, f] of figs) add({id: k, kind: 'figure', name: `${f.name} (${f.unit})`, levels: f.lv}, Math.max(botScore(text, f.name), botScore(text, k.replace(/_/g, ' '))));
  out.sort((x, y) => y.score - x.score || x.name.localeCompare(y.name));
  const m = out.slice(0, BOT_LIM.find);
  return {text, matches: m, count: out.length, more: out.length > m.length, next: m.length ? null : 'Nothing matched: try fewer words, or the figure list in the context.'};
}
// figure: one figure over a window, with vs and a statistic
function botFigure(P, a) {
  a = a || {};
  const r = botRec(P, a.fig, a.lv, a.from, a.to), F = botFigDef(P, a.fig);
  if (r.v == null && r.why && !r.of) return r;
  if (a.vs) {
    if (!botVsCheck(a.vs)) return Object.assign(r, {vs_why: 'vs needs from ≤ to, as YYYY-MM-DD.'});
    const b = botRec(P, a.fig, a.lv, a.vs.from, a.vs.to);
    Object.assign(r, {vs: {from: a.vs.from, to: a.vs.to, v: b.v, shown: b.shown, n: b.n, of: b.of}}, b.why ? {vs_why: b.why} : {}, botMove(P, F, r.v, b.v));
    if (bcOk(r.change)) { const rs = botRs(P, a.fig, a.lv, a.from, a.to, r.change); r.rs = botR(rs); r.rs_shown = botRsShow(rs); }
    if (a.fig !== 'cpicks') Object.assign(r, botNotable(P, a.fig, a.lv, a.from, r.v, b.v), {rule: BOT_RULE});
  }
  if (a.stat && a.stat !== 'value') {
    if (a.fig === 'cpicks') { r.stat = {name: a.stat, v: null, shown: 'no figure', why: 'Picks in the costing file has its value only.'}; return r; }
    const s = bcStat(P, {fig: a.fig, lv: a.lv, from: a.from, to: a.to, stat: a.stat, order: a.order, dir: a.dir, of: a.of});
    const v = s.v, dp = bcStatDp(P, {fig: a.fig, stat: a.stat});
    const shown = !bcOk(v) ? 'no figure' : ['rank', 'days', 'streak'].includes(a.stat) ? String(Math.round(v)) : a.stat === 'share' ? fwN(v, 1) + '%'
      : a.stat === 'slope' ? (v > 0 ? '+' : '') + fwN(v, dp) + ' a day' : a.stat === 'total' ? botShow(F, v, 'tot') : botShow(F, v);
    r.stat = Object.assign({name: a.stat, v: botR(v), shown}, bcOk(v) ? {} : {why: s.why || 'No figure for this statistic in the window.'});
  }
  return r;
}
// daily: one value a day (62 days at most)
function botDaily(P, a) {
  a = a || {};
  const F = botFigDef(P, a.fig), no = botNoWhy(P, F, a.fig, a.lv, a.from, a.to);
  if (no) return Object.assign({fig: a.fig, lv: a.lv, days: []}, no);
  if (botNDays(a.from, a.to) > BOT_LIM.daily) return {fig: a.fig, lv: a.lv, days: [], why: `A day-by-day list is ${BOT_LIM.daily} days at most.`, next: 'Ask for a shorter window, or for the window\'s figure.'};
  const days = botDayVals(P, a.fig, a.lv, a.from, a.to).map(([d, v]) => [d, botR(v), botShow(F, v)]);
  return Object.assign({fig: a.fig, name: F.name, lv: a.lv, level: botLvName(P, a.lv), unit: F.unit, from: a.from, to: a.to, days, n: days.filter((x) => x[1] != null).length, of: days.length, doubt: botDoubt(P, a.fig, a.lv, a.from, a.to)},
    botGuessed(P, a.fig, a.lv, a.from, a.to));   // Round GL1: over the whole window
}
// compare: every level of a kind on one figure (or each cost line), notable and the largest moves first
function botCompare(P, a) {
  a = a || {};
  const kind = {'warp type': 'warptype', 'warp yarn': 'warpyarn'}[a.kind] || a.kind, vs = a.vs || (botIsDay(a.from) && botIsDay(a.to) ? botVsOf(a.from, a.to) : null);
  if (!['quality', 'loom', 'width', 'line', 'warptype', 'warpyarn'].includes(kind)) return {rows: [], why: 'kind must be quality, loom, width, line, warp type or warp yarn.', next: 'Ask again with one of those.'};
  if (!botVsCheck(vs)) return {rows: [], why: 'vs needs from ≤ to, as YYYY-MM-DD.', next: 'Ask with dates.'};
  let pairs;
  if (kind === 'line') pairs = (P.lines || []).map((n) => ['line:' + n, 'floor']);
  else {
    const F = botFigDef(P, a.fig);
    if (!F || a.fig === 'cpicks' || !F.lv.includes(kind)) return {rows: [], why: F ? `${F.name} is not worked on each ${kind}.` : `There is no figure "${a.fig}".`, next: 'Use find (kind figure) for a figure of that level.'};
    pairs = bcLvOf(P, kind).filter((lv) => !a.width || (P.levels[lv] || {}).width === String(a.width)).map((lv) => [a.fig, lv]);
  }
  const rows = pairs.map(([fig, lv]) => Object.assign({id: kind === 'line' ? fig : lv}, botRow(P, fig, lv, a.from, a.to, vs)));
  if (kind !== 'line') botRanks(rows, (botFigDef(P, a.fig) || {}).good || 0);
  else { const ok = rows.filter((x) => bcOk(x.v)).sort((x, y) => y.v - x.v); rows.forEach((x) => { x.rank = bcOk(x.v) ? 1 + ok.indexOf(x) : null; x.rank_of = ok.length; }); }
  rows.sort((x, y) => (y.notable ? 1 : 0) - (x.notable ? 1 : 0) || (bcOk(y.pct_change) ? Math.abs(y.pct_change) : -1) - (bcOk(x.pct_change) ? Math.abs(x.pct_change) : -1));
  const kept = rows.slice(0, BOT_LIM.rows);
  const F0 = kind === 'line' ? {name: 'each cost line, paise per pick', unit: 'paise per pick'} : botFigDef(P, a.fig);
  return {kind, fig: kind === 'line' ? null : a.fig, name: F0.name, unit: F0.unit, from: a.from, to: a.to, vs, width: a.width || null, rows: kept.map((r) => botSlim(r, kind === 'line')), checks: botChecksOf(kept), levels: rows.length, more: rows.length > kept.length,
    notable_count: rows.filter((x) => x.notable).length, rule: BOT_RULE};
}
// review: one level's whole bundle
const BOT_REV_LOOM = ['picks', 'looms', 'eff', 'rpm', 'erpm', 'erpm_gap_t', 'erpm_gap_b', 'cfm', 'air_cfm', 'apk', 'main', 'warp', 'warp_rate', 'off_h', 'lost_h'];
const BOT_REV_MONEY = ['real', 'real_fp', 'cost_fp', 'profit_fp', 'profit', 'real_ld', 'profit_ld', 'coverage'];
function botReview(P, a) {
  a = a || {};
  const lv = a.lv, k = bcLvKind(String(lv || ''));
  if (!k || (k !== 'floor' && !(P.levels || {})[lv])) return {lv, why: `There is no level "${lv}" in the data.`, next: 'Use find to get the id of a quality, loom or width.'};
  if (!botIsDay(a.from) || !botIsDay(a.to) || a.from > a.to) return {lv, why: 'The window needs from ≤ to, as YYYY-MM-DD.', next: 'Ask with dates.'};
  const vs = a.vs || botVsOf(a.from, a.to);
  if (!botVsCheck(vs)) return {lv, why: 'vs needs from ≤ to, as YYYY-MM-DD.', next: 'Ask with dates.'};
  const w = (P.levels[lv] || {}).width, peers = k === 'floor' ? null : bcLvOf(P, k).filter((x) => k === 'width' || (P.levels[x] || {}).width === w);
  const row = (fig) => {
    const r = botRow(P, fig, lv, a.from, a.to, vs);
    if (peers && bcOk(r.v)) { const F = botFigDef(P, fig), all = peers.map((x) => ({lv: x, v: bcFig(P, fig, x, a.from, a.to).v})); botRanks(all, F.good); const me = all.find((x) => x.lv === lv); r.rank = me.rank; r.rank_of = me.rank_of; }
    return r;
  };
  const loom = BOT_REV_LOOM.filter((f) => BC_FIGS[f].lv.includes(k)).map(row);
  const money = P.money ? BOT_REV_MONEY.filter((f) => BC_FIGS[f].lv.includes(k)).map(row) : [];
  const cd = bcWinDays(P, 'money', a.from, a.to), ev = botEventsOf(P, lv, a.from, a.to);
  const checks = botChecksOf(loom.concat(money));
  return {lv, level: botLvName(P, lv), from: a.from, to: a.to, vs, rank_among: peers ? `${k === 'width' ? 'the widths' : k === 'warptype' ? 'the warp types' : k === 'warpyarn' ? 'the warp yarns' : `the ${k === 'quality' ? 'qualities' : 'looms'} on ${w} cm`}` : null,
    loom: loom.map((r) => botSlim(r, true)), money: money.map((r) => botSlim(r, true)), money_days: cd.length ? {from: cd[0], to: cd[cd.length - 1], n: cd.length} : null,
    money_note: !P.money ? 'No money figures: the fabric masters are not loaded on this page. Next: open Realisation once, then ask again.' : cd.length ? 'Money on the costing days inside the window, costs on Actual.' : 'No costing day in the window, so no money figure. Next: ask about days with costing.',
    events: ev, checks, rule: BOT_RULE};
}
// events: what happened in a window (rate approvals: date and fabric only, no value)
function botEventsOf(P, lv, from, to) {
  const k = lv ? bcLvKind(String(lv)) : null, L = k && k !== 'floor' ? (P.levels || {})[lv] || {} : {};
  const mine = (e) => !lv || k === 'floor' || !e.lv || e.lv === lv || (k === 'quality' && ((e.kind === 'changeover' && (e.from === L.hg || e.to === L.hg)) || (e.kind === 'target change' && e.hg === L.hg && String(e.width) === L.width)))
    || (k === 'width' && e.lv && (P.levels[e.lv] || {}).width === L.width);
  return (P.events || []).filter((e) => e.date >= from && e.date <= to && mine(e)).slice(0, BOT_LIM.events).map((e) => {
    const o = {id: e.id, kind: e.kind, date: e.date};
    for (const f of ['loom', 'from', 'to', 'kgf', 'fabric', 'width', 'hg', 'why', 'name']) if (e[f] != null) o[f] = e[f];
    if (e.lv) o.level = botLvName(P, e.lv);
    return o;
  });
}
function botEvents(P, a) {
  a = a || {};
  if (!botIsDay(a.from) || !botIsDay(a.to) || a.from > a.to) return {events: [], why: 'The window needs from ≤ to, as YYYY-MM-DD.', next: 'Ask with dates.'};
  if (a.lv && a.lv !== 'floor' && !(P.levels || {})[a.lv]) return {events: [], why: `There is no level "${a.lv}" in the data.`, next: 'Use find to get the id.'};
  const ev = botEventsOf(P, a.lv || null, a.from, a.to);
  return {lv: a.lv || null, from: a.from, to: a.to, events: ev, count: ev.length};
}

// ---------------------------------------------------------------- the context sent with each question
// Latest days, spans, qualities with widths, looms, cost lines, figures, places, basis: no figure, no money, no rate
function botContext(P) {
  const ld = botSpanOf(P, 'loom'), cd = botSpanOf(P, 'cost'), q = bcLvOf(P, 'quality'), lo = bcLvOf(P, 'loom');
  const figs = Object.keys(BC_FIGS).map((k) => `${k}: ${BC_FIGS[k].name} (${BC_FIGS[k].unit}; ${BC_FIGS[k].lv.join(', ')})`).concat(Object.entries(BOT_XFIGS).map(([k, f]) => `${k}: ${f.name} (${f.unit}; ${f.lv.join(', ')})`));
  const places = BRIEF_PLACES.map((p) => `${p.id}: ${p.tab} · ${p.card}; options: ${['width', 'period', 'qperiod', 'ref', 'view', 'sort', 'wt'].filter((x) => p[x]).map((x) => x === 'period' || x === 'qperiod' ? 'from, to' : x === 'ref' ? `ref (${p.ref.join(', ')})` : x === 'view' ? `view (${p.view.join(', ')})` : x === 'wt' ? `wt (${BP_WT.join(', ')})` : x).concat(p.tab === 'actions' || p.tab === 'costing' ? ['day'] : []).join(', ') || 'none'}; hl: ${p.hl.join(', ')}`);
  const lines = [
    `Latest loom day: ${P.day || 'none'}. Loom data: ${ld.a || '—'} to ${ld.b || '—'} (${(P.days || []).length} days). Costing days: ${cd.a || '—'} to ${cd.b || '—'} (${Object.keys(P.cost || {}).length} days).`,
    `Money figures: ${P.money ? 'on (As sold, the loom cost basis, costs on Actual)' : 'off (the fabric masters are not loaded on this page)'}.`,
    `Widths: ${bcLvOf(P, 'width').join(', ')}.`,
    `Qualities (id): ${q.join('; ')}.`,
    `Looms (id, width, quality on the latest day): ${lo.map((x) => `${x} ${(P.levels[x] || {}).width}${(P.levels[x] || {}).q ? ' ' + P.levels[x].q : ''}`).join('; ')}.`,
    // B chain WT: the warp levels, when the loom data carries them
    ...(bcLvOf(P, 'warptype').length ? [`Warp types (id): ${bcLvOf(P, 'warptype').map((x) => `${x} ${P.levels[x].name}`).join('; ')}.`, `Warp yarns (id): ${bcLvOf(P, 'warpyarn').map((x) => `${x} ${P.levels[x].name}`).join('; ')}.`] : []),
    `Cost lines (figure ids): ${(P.lines || []).map((n) => 'line:' + n).join(', ')}.`,
    'Figures (id: name (unit; levels)):', ...figs,
    'Places for links (id: tab · card; options; what hl may outline):', ...places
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
// What the log holds: entries {x, sign, chg, good, doubt} from every figure, change, rank and rupees a day, and the numbers
// inside the shown texts, whys and next steps; counts (n, of, rows, levels, rank_of) as exact integers
const BOT_VALK = new Set(['v', 'vs_v', 'change', 'pct_change', 'rs', 'rank']);
const BOT_CNTK = new Set(['n', 'of', 'count', 'levels', 'rank_of', 'notable_count']);
const BOT_CHGK = new Set(['change', 'pct_change', 'change_shown', 'pct_shown']);
function botPool(log) {
  const E = [], C = new Set();
  const walk = (o, ctx, key) => {
    if (o == null) return;
    if (Array.isArray(o)) { if (key === 'days' && o.length && Array.isArray(o[0])) C.add(o.length); for (const x of o) walk(x, ctx, key === 'days' ? 'dayv' : key); return; }
    if (typeof o === 'object') {
      const F = typeof o.fig === 'string' ? (BC_FIGS[o.fig] || (o.fig.startsWith('line:') ? {good: -1} : o.fig === 'cpicks' ? BOT_CPICKS : null)) : null;
      const c = F ? {good: F.good || 0, doubt: Array.isArray(o.doubt) && o.doubt.length > 0} : ctx;
      if (Array.isArray(o.rows)) C.add(o.rows.length);
      if (Array.isArray(o.events)) C.add(o.events.length);
      for (const [k, v] of Object.entries(o)) {
        if (typeof v === 'number' && isFinite(v)) {
          if (BOT_CNTK.has(k) && Number.isInteger(v)) C.add(v);
          if (BOT_VALK.has(k)) E.push({x: Math.abs(v), sign: Math.sign(v), chg: BOT_CHGK.has(k), good: c.good, doubt: c.doubt});
        } else if (typeof v === 'string' && (/shown$/.test(k) || ['why', 'next', 'vs_why', 'what', 'rule'].includes(k))) {
          if (/^\d{4}-\d\d-\d\d$/.test(v)) continue;
          const neg = /^\s*[−-]/.test(v), pos = /^\s*\+/.test(v);
          for (const n of botNums(v.replace(/\b\d{4}-\d\d-\d\d\b/g, ' '))) E.push({x: n.x, sign: neg ? -1 : pos ? 1 : 0, chg: BOT_CHGK.has(k), good: c.good, doubt: c.doubt});
        } else if (v && typeof v === 'object') walk(v, c, k);
      }
      return;
    }
    if (typeof o === 'number' && isFinite(o) && key === 'dayv') E.push({x: Math.abs(o), sign: Math.sign(o), chg: false, good: ctx.good, doubt: ctx.doubt});
    else if (typeof o === 'string' && key === 'dayv' && !/^\d{4}-\d\d-\d\d$/.test(o)) for (const n of botNums(o)) E.push({x: n.x, sign: 0, chg: false, good: ctx.good, doubt: ctx.doubt});
  };
  for (const r of log || []) walk(r && r.result !== undefined ? r.result : r, {good: 0, doubt: false}, '');
  return {E, C};
}
// The text with what is not a figure blanked out (same length, so places stay): the digits of a quality's own name, dates
// and date ranges, times, loom numbers of looms in the data, widths
const BOT_NUMW = /\b(half|halved|double|doubled|twice|triple|tripled|quarter|thirds?)\b/i;
const BOT_COUNTW = {two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20};
function botBlank(P, text) {
  const sp = (m) => ' '.repeat(m.length);
  let t = String(text);
  for (const n of bcQNames(P)) if (/\d/.test(n)) t = t.split(n).join(sp(n));
  const M = BC_MON;
  t = t.replace(new RegExp(`\\b\\d{1,2}(st|nd|rd|th)?\\s*[–-]\\s*\\d{1,2}(st|nd|rd|th)? ${M}\\b( \\d{4})?`, 'g'), sp)
    .replace(new RegExp(`\\b${M} \\d{1,2}\\s*[–-]\\s*\\d{1,2}\\b`, 'g'), sp)
    .replace(new RegExp(`\\b\\d{1,2}(st|nd|rd|th)? (of )?${M}\\b( \\d{4})?`, 'g'), sp)
    .replace(new RegExp(`\\b${M} \\d{1,2}(st|nd|rd|th)?\\b(,? \\d{4})?`, 'g'), sp)
    .replace(/\b\d{4}-\d\d-\d\d\b/g, sp).replace(/\b\d{1,2}:\d\d\b/g, sp)
    .replace(/\b(190|280)(?= ?cm\b)/g, sp).replace(/· (190|280)\b/g, sp);
  t = t.replace(/\b(looms?) (\d+(?:(?:, | and | or |, and )\d+)*)/gi, (m, w, g) => g.split(/, and | and | or |, /).every((n) => (P.levels || {})['l|' + n]) ? w + sp(m.slice(w.length)) : m);
  return t;
}
function botNumWhy(P, text, pool, where, ans) {
  const why = [], t = botBlank(P, text), used = [];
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
// ans = the answer tool's input; log = every tool result of this conversation ([{name, input, result}] or the results);
// ctx = {P}. → {ok, why: [reasons]}; nothing is fixed quietly.
function botCheck(ans, log, ctx) {
  const P = (ctx && ctx.P) || ctx, why = [];
  if (!ans || typeof ans !== 'object') return {ok: false, why: ['the answer is not an object']};
  const pool = botPool(log);
  if (ans.ask != null) {
    if (typeof ans.ask !== 'string' || !ans.ask.trim() || ans.ask.length > BOT_LIM.ask) why.push(`ask: a question of 1 to ${BOT_LIM.ask} characters`);
    if (ans.text != null || (ans.links && ans.links.length)) why.push('ask: a question back has no text and no links');
    const ch = ans.choices == null ? [] : ans.choices;
    if (!Array.isArray(ch) || ch.length > BOT_LIM.choices || ch.some((c) => typeof c !== 'string' || !c.trim() || c.length > BOT_LIM.choice)) why.push(`choices: up to ${BOT_LIM.choices}, each 1 to ${BOT_LIM.choice} characters`);
    for (const s of [ans.ask].concat(Array.isArray(ch) ? ch : [])) if (typeof s === 'string' && /\d/.test(botBlank(P, s))) why.push('ask: a question back holds no figure');
    return {ok: !why.length, why};
  }
  if (typeof ans.text !== 'string' || !ans.text.trim() || ans.text.length > BOT_LIM.text) why.push(`text: 1 to ${BOT_LIM.text} characters`);
  const L = Array.isArray(ans.links) ? ans.links : [];
  if (!L.length || L.length > BOT_LIM.links) why.push(`links: 1 to ${BOT_LIM.links}`);
  const T = typeof ans.text === 'string' ? botNumWhy(P, ans.text, pool, 'text', ans) : {why: [], used: []};
  why.push(...T.why);
  const used = T.used.slice();
  L.forEach((k, i) => {
    const y = k && typeof k === 'object' ? bcLinkWhy(P, k) : 'a link is an object';
    if (y) why.push(`link ${i + 1}: ${y}`);
    if (k && typeof k.label === 'string') { const r = botNumWhy(P, k.label, pool, `link ${i + 1} label`, ans); why.push(...r.why); used.push(...r.used); }
  });
  if (typeof ans.text === 'string' && BC_CAUSE.test(ans.text) && !(log || []).some((r) => { const x = r && r.result !== undefined ? r.result : r; return x && ((Array.isArray(x.events) && x.events.length) || Array.isArray(x.rows) && x.rows.length); }))
    why.push('text: "because" needs an event (events or review) or a compare row in this conversation; else say "at the same time as"');
  if (ans.doubt !== true && used.some((u) => !u.cnt && u.hit.length && u.hit.every((e) => e.doubt))) why.push('doubt: a figure the answer uses carries a data check; set doubt: true');
  if (ans.doubt != null && typeof ans.doubt !== 'boolean') why.push('doubt: true or false');
  return {ok: !why.length, why};
}

// ---------------------------------------------------------------- B chain COV: what the figure tool answers (conventions: Wider tools follow every change)
// Every BC_FIGS key can be asked of the figure tool, except those in BOT_FIG_NO (key: reason; none today). Every bot figure
// outside BC_FIGS (BOT_XFIGS) has its reason here (BOT_FIG_OUT). tests/test_cov.py holds both lists to the tools.
const BOT_FIG_NO = {};
const BOT_FIG_OUT = {cpicks: 'the costing file\'s own picks, for a question about pick production by the costing file; the brief compares them with the looms\' picks on the Production check card (place prodchk), not as a figure of its own'};

// ---------------------------------------------------------------- one runner per tool of supabase/functions/ask/tools.json
// BOT_TOOLS[name](P, input, log) → the tool's result; answer is the checker
const BOT_TOOLS = {
  find: (P, a) => botFind(P, a),
  figure: (P, a) => botFigure(P, a),
  daily: (P, a) => botDaily(P, a),
  compare: (P, a) => botCompare(P, a),
  review: (P, a) => botReview(P, a),
  events: (P, a) => botEvents(P, a),
  answer: (P, a, log) => botCheck(a, log, {P})
};
// A tool call from the model: its result, or an error the model can read (never a crash)
function botRun(P, name, input, log) {
  const f = BOT_TOOLS[name];
  if (!f) return {is_error: true, result: {why: `There is no tool "${name}".`}};
  try { return {is_error: false, result: f(P, input || {}, log || [])}; } catch (e) { return {is_error: true, result: {why: `The ${name} tool failed on this input.`, next: 'Ask in other words, or about one figure at a time.'}}; }
}
