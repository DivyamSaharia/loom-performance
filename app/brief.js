// W2 Looms · app/brief.js — The Daily Brief tab (Round D1, Divyam 29 Nov 2026; design 2026-11-29_daily-brief-design.md,
// section 2). Admin and Owner (fxIsOwner(), and the database: 0020 daily_briefs, read through may_see_money(), 0023). It draws the brief the
// Brief load Action stored for the day on the date chip: the bottom line, the scoreboard (eleven tiles worked by code), the
// sections and findings the brief chose (no fixed list, no cap), Also noted and Not covered in this brief (folded), each
// finding's evidence as it was when the brief was written. Every figure in a sentence is a claim printed here in its own
// format: the brief's text holds no typed number. Costs on Actual (no Plant file · Actual switch on this tab).
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step).
'use strict';

// The briefs read once after the owner signs in (and on Refresh): {rows: [...] newest first, err, at}
let BRIEFS = {rows: null, err: '', at: 0};
const BR_OPEN_DEF = !location.hash || location.hash === '#';   // a fresh open with no tab asked for (the owner may open on the brief)
let BR_OPEN_USED = false;
let BR_EARLIER = '';   // a day whose earlier version is shown (this session only)
async function briefLoad() {
  if (!fxIsOwner()) { BRIEFS = {rows: null, err: '', at: 0}; ISSUES = DI_NONE(); FCMP = FC_NONE(); return; }
  await Promise.all([briefRead(), issuesLoad(), fcmpLoad()]);   // Round D3 push 2: the data issues with the briefs; N3: the fabric comparison
}
async function briefRead() {
  try {
    const rows = await sbRows('daily_briefs', (q) => q.select('day, version, written_at, model, covers, brief, board, evidence, not_covered, withdrawn').order('day', {ascending: false}).order('version', {ascending: false}).limit(150));   // CQ5: a day has a row more (its tab briefs)
    // newest day first, then its newest version
    BRIEFS = {rows: (rows || []).slice().sort((a, b) => String(b.day).localeCompare(String(a.day)) || b.version - a.version), err: '', at: Date.now()};
  } catch (e) { BRIEFS = {rows: null, err: sbErr(e), at: Date.now()}; }
}
// The versions stored for a day, newest first. CQ chain CQ5 (24 Dec 2026): the tab briefs come as a version of their own (the table is append-only): the
// same brief with `tabs` beside it. It stands in the place of the version it goes with (tabs.of) and takes that row's evidence, scoreboard and Not covered.
function briefRows(day) {
  const R = (BRIEFS.rows || []).filter((r) => String(r.day).slice(0, 10) === day), of = new Map();
  for (const r of R) { const t = (r.brief || {}).tabs; if (t && t.of != null && !of.has(t.of)) of.set(t.of, r); }
  return R.filter((r) => !of.has(r.version) || of.get(r.version) === r).map((r) => { const t = (r.brief || {}).tabs, m = t && R.find((x) => x.version === t.of);
    return m && m !== r ? Object.assign({}, r, {evidence: r.evidence || m.evidence, board: r.board || m.board, not_covered: r.not_covered || m.not_covered, withdrawn: r.withdrawn || m.withdrawn}) : r; });
}
// The version shown for a day: the newest (a withdrawn one is shown as withdrawn, with its reason)
const briefFor = (day) => briefRows(day)[0] || null;
// The owner's opening tab: the brief when the latest day has one (else Actions, as before), on a fresh open only
function briefOpening() {
  if (BR_OPEN_USED) return null;
  BR_OPEN_USED = true;
  const r = BR_OPEN_DEF && fxIsOwner() && LATEST ? briefFor(LATEST.latest) : null;
  return r && !r.withdrawn ? 'brief' : null;
}

// ---- A claim printed in its own format: brNum, brUnit and brClaim are in brief_calc.js (CQ5: the ask bot prints a tab brief's claims the same way)
// A sentence with its claims filled in (and events by their short name); plain text only, never HTML from the brief
function brText(t, B, E) {
  const claims = (B && B.claims) || {}, out = el('span', {class: 'brtext'});
  if (typeof nbIs === 'function' && nbIs(B)) {   // MB7: the new brief says a unit once, and prints a job's saving in the savings rule's words
    for (const x of nbParts(t, claims, E || {}, B.saves)) out.append(x.c || x.j ? el('b', {class: x.j ? 'brv nbsav' : 'brv', text: x.t}) : document.createTextNode(B.day ? loomsQText(x.t, String(B.day).slice(0, 10)) : x.t)); return out;
  }
  for (const part of String(t || '').split(/(\{c\w+\}|\{e\d+\})/)) {
    const m = part.match(/^\{(c\w+)\}$/);
    if (m) { out.append(el('b', {class: 'brv', text: brClaim(claims[m[1]], (E || {})[m[1]])})); continue; }
    if (/^\{e\d+\}$/.test(part)) continue;   // an event backs a sentence; its words are in the sentence
    if (part) out.append(document.createTextNode(B && B.day ? loomsQText(part, String(B.day).slice(0, 10)) : part));   // K chain R3: "Loom 37 (quality)"; a brief that already has the brackets is left as it is
  }
  return out;
}
// "Based on: 14 days, 12 with a figure" from the evidence of a finding's claims (the widest window)
function brBased(f, E) {
  const ev = (f.claims || []).map((c) => (E || {})[c]).filter((e) => e && e.base);
  if (!ev.length) return null;
  const w = ev.reduce((a, e) => (e.base.of || 0) > (a.base.of || 0) ? e : a);
  const sb = ev.find((e) => e.since);   // WD3: a loom's own period
  if (sb) return `Based on: ${bcLvName(sb.lv)} since its beam changeover (${sb.since})`;
  return `Based on: ${w.base.of} day${w.base.of === 1 ? '' : 's'}${w.base.n !== w.base.of ? `, ${w.base.n} with a figure` : ''}`;
}

// ---- The evidence chart: the claim's daily values with its window in colour (the days before it grey), or the five
// levels of its kind with its own bar marked
function brChart(f, B, E) {
  const ch = f.chart, ev = ch && (E || {})[ch.claim];
  if (!ev) return null;
  // the axis and bar labels carry the amount only (₹ or % where it is one); the unit is in the chart's name
  const u = String(ev.unit || ''), fmt = (v) => brNum(v, u.startsWith('₹') ? '₹' : u.startsWith('%') ? '%' : '', ev.dp), say = (v) => u === BK_TB && v > BK_XMAX ? `over ${BK_XMAX}` : fmt(v);   // MB5 (29): as on the screens; the axis keeps its numbers
  if (ch.kind === 'bars' && ev.bars && ev.bars.length) {
    const neg = ev.bars.some((b) => b.v < 0);
    const rows = ev.bars.map((b) => ({label: b.q && String(b.lv || '').startsWith('l|') ? `${b.name} · ${b.q}` : b.name, loom: String(b.lv || '').startsWith('l|') ? +String(b.lv).slice(2) : null, v: b.v, val: b.v, text: say(b.v) + (ok(b.nb) ? ` · ${brkCt(b.nb)}` : ''), title: `${b.name}${b.q ? ` (${b.q})` : ''}: ${say(b.v)}${bcBrkTxt(b.nb, b.rate)}`,   /* WD1: a loom's bar names its quality */ color: b.lv === ev.lv ? 'var(--c1)' : 'var(--muted)'}));
    const ax = `${ev.name}, ${u.split(' (')[0]}`;
    return el('div', {class: 'brchart'}, neg ? signedBars0(rows, {fmt, aria: ev.name, axis: ax}) : hbars0(rows, {fmt, aria: ev.name, axis: ax}));
  }
  const L = ev.line || [];
  if (L.filter((x) => ok(x[1])).length < 2) return null;
  // the days before the window grey (up to its first day, so the two lines join), the window in colour
  const dates = L.map((x) => x[0]), inWin = (d) => d >= ev.from && d <= ev.to;
  const series = [{name: 'Before', key: 'b', vals: L.map((x) => x[0] <= ev.from ? x[1] : null), color: 'var(--muted)'},
    {name: `${dfmt(ev.from)}${ev.to !== ev.from ? '–' + dfmt(ev.to) : ''}`, key: 'w', vals: L.map((x) => inWin(x[0]) ? x[1] : null), color: 'var(--c1)'}]
    .filter((s) => s.vals.filter(ok).length > (s.key === 'b' ? 1 : 0));
  const n = ev.line_name;   // Divyam, 30 Dec 2026: a loom's break rate is drawn as its number of breaks each day
  return el('div', {class: 'brchart'}, n ? el('p', {class: 'note', text: `${n} each day`}) : null, lineChart({id: 'brief:' + (B.day || '') + ':' + f.id, dates, series, fmt: n ? (v) => brNum(v, '', ev.line_dp) : say, ...(L.some((x) => ok(x[2])) ? {tips: L.map((x) => dfmt(x[0]) + bcBrkTxt(x[2], x[3]))} : {}), aria: (n || ev.name) + ', ' + bcLvName(ev.lv), noread: true, breaks: true, ...(ok(ev.bench) ? {refs: [{v: ev.bench, label: `Benchmark ${say(ev.bench)}`}]} : {})}));   // MB7b: a speed chart shows the benchmark it is read against
}

// ---- Open: a link is a visit, not a setting (Divyam, 29 Nov 2026; design section 3). It opens its place with the filters
// the link carries (width, the card's period, the reference, the view, the Sorting basis), on Actual, unfolds the card and
// outlines the key row, and saves none of it: the choices kept for the email or the device stay as they were. The page's
// own in-memory choices are set for the visit and put back when it ends (leaving the tab, Clear, Back to the brief, or a
// control the person changes on the page, whose own choice is then saved as usual). VISIT.qp, .sort and the card's fold
// are read through qPer, sortGet and foldShut; bSync keeps Actual while a visit lasts.
let VISIT = null;
const brSnap = () => ({W, AP: [APVIEW, CPWPER, APFIT, APPICK.pow], HGF, ACTOPEN, QHM, QREF, CMODE, EMODE, WQV, FXRQV, TCFPER, FXBEPER, CDATE, WPER, WTL, WTF, RNG: {...RNG}, CPG: {...CPG}, LPG: {...LPG}, GAPV: {...GAPV}, BREF: {...BREF}, FXSP: {...FXSP}, BVIEW: {...BVIEW}, EARN: [FXEARNV, FXEARNP], STLOOM, WFVIEW, WFALL, WFO, WFB, TR: Object.fromEntries(Object.entries(TR).map(([k, v]) => [k, {...v}])), TRP: {...TRP}, GPDAY, BHV, BHLEN, BENCH: [BQ, BMET, BKIND]});
const brPut = (o, v) => { for (const k of Object.keys(o)) delete o[k]; Object.assign(o, v); };
function brRestore(x) {
  W = x.W; HGF = x.HGF; ACTOPEN = x.ACTOPEN; QHM = x.QHM; QREF = x.QREF; CMODE = x.CMODE; EMODE = x.EMODE; WQV = x.WQV; FXRQV = x.FXRQV; TCFPER = x.TCFPER; FXBEPER = x.FXBEPER; CDATE = x.CDATE;
  STLOOM = x.STLOOM; WFVIEW = x.WFVIEW; WFALL = x.WFALL; WFO = x.WFO; WFB = x.WFB; GPDAY = x.GPDAY;   // BM2; CQ3: Stops' own switches
  brPut(TR, x.TR); brPut(TRP, x.TRP);   // WD3: a Trend's subject, measure and period
  BHV = x.BHV; BHLEN = x.BHLEN;   // BM3
  if (x.BENCH) [BQ, BMET, BKIND] = x.BENCH;   // CQ5: Benchmarks' quality, figure and Benchmark or Best
  if (x.AP) [APVIEW, CPWPER, APFIT, APPICK.pow] = x.AP;   // CQ4: Air and compressor
  WPER = x.WPER; WTL = x.WTL; WTF = x.WTF;   // B chain WT: Warp's period, By warp type's level and the Warp type box
  brPut(RNG, x.RNG); brPut(CPG, x.CPG); brPut(LPG, x.LPG); brPut(GAPV, x.GAPV); brPut(BREF, x.BREF); brPut(FXSP, x.FXSP); brPut(BVIEW, x.BVIEW); if (x.EARN) [FXEARNV, FXEARNP] = x.EARN;   // MB4
}
// End the visit: the page's own choices come back; redraw unless a handler is about to (a control the person changed).
// B chain BOT-2: a visit that set the loom day (an answer's link with a day on an Actions place) puts the date chip's day
// back once this redraw is done, unless the person changed the date chip itself (keepView: their own choice stands).
function brVisitEnd(draw, keepView) {
  if (!VISIT) return;
  const v = VISIT; VISIT = null; brRestore(v.snap);
  // B chain D2: the email's saved choices that arrived during the visit win now, over the page's own ones put back above
  if (typeof vcPend === 'function' && vcPend() && !draw) setTimeout(() => { if (typeof render === 'function') render(); }, 0);
  if (typeof bSync === 'function') bSync();
  if (v.view0 != null && !keepView && VIEW !== v.view0) { setTimeout(() => { if (!VISIT && VIEW !== v.view0) setView(v.view0); }, 0); return; }
  if (draw) render();
}
const BR_REF = {Benchmark: 'bm', Best: 'best', Target: 'tgt'};
// from: 'brief' (the Daily Brief and its Data issues) or 'bot' (an answer on the Ask page, B chain BOT-2): the visit line's
// words and its Back button. k.day (an answer's link, Actions and Costing places only): the date chip's day for the visit, on
// Costing its Day (CDATE), on Actions the loom day (the date chip, VIEW), put back when the visit ends.
function brOpen(k, from) {
  const pl = BRIEF_PLACES.find((x) => x.id === (k && k.place));
  if (!pl) return;
  if (NP_MENU) from = from === 'bot' ? 'bot' : TAB === 'fix' ? 'fix' : 'daily';   // MB13B: from an answer, a data issue on Fix, or the brief
  if (pl.page) { if (k.hl) ldOpen(+k.hl.key, k.day || D.latest, null, {m: LD_MS[pl.view.indexOf(bpView(pl, k.view))] || 'weft'}); return; }   // LD: a page over this tab; Back closes it
  const view0 = VISIT && VISIT.view0 != null ? VISIT.view0 : VIEW;   // a visit that follows another keeps the first one's day to go back to
  brVisitEnd(false, true);
  const snap = brSnap(), bits = [], o = {place: pl.id, tab: pl.tab, card: pl.card, cards: [pl.card, ...(pl.alt || [])], k, snap, bits, qp: null, sort: null, first: true, from: from === 'bot' || from === 'daily' || from === 'fix' ? from : TB_TABS.includes(from) ? from : 'brief', view0: null, waitView: null};
  if (pl.open) ACTOPEN = pl.open;
  if (pl.tab === 'costing' || pl.tab === 'actions') CDATE = from === 'costing' ? tbDay() : D.latest;   // the brief's own day (the date chip's: the brief shown is D.latest's)
  let toView = null;
  if (k.day && pl.tab === 'costing') { CDATE = k.day; bits.push(dfmt(k.day)); }
  if (k.day && pl.tab === 'actions') {
    const last = LATEST && LATEST.latest, want = k.day === last ? '' : k.day;
    if (want && !((LATEST && LATEST.snapshots) || []).includes(want)) bits.push(`${dfmt(k.day)} is not on the date chip, so ${dfmt(last)} is shown. Next: pick a day with the date chip at the top of the page`);
    else { bits.push(dfmt(k.day)); if (want !== VIEW) toView = want; }
  }
  if (toView != null || view0 !== VIEW) { o.view0 = view0; if (toView == null) toView = view0; }
  if (k.width != null && pl.width) { W = String(k.width); bits.push(W === 'all' ? 'both widths' : W + ' cm'); }
  if (k.from && k.to && (pl.period || pl.qperiod)) {
    const one = k.from === k.to, last = one && k.to === D.latest;
    if (!last || pl.id !== 'q-grid' && pl.id !== 'q-cur') { RNG.from = k.from; RNG.to = k.to; }
    const per = {'act-fold': () => { TCFPER = 'range'; }, 'act-be': () => { FXBEPER = 'range'; }, cpp: () => { CPG.cpp = 'range'; }, 'press-floor': () => { LPG.pfloor = 'range'; }, 'cfm-air': () => { CPWPER = 'range'; }, 'erpm-picks': () => { LPG.erpmday = 'range'; },
      'real-trend': () => { FXSP.trend = 'range'; }, 'real-by': () => { FXSP.by = last ? 'day' : 'range'; }, 'real-width': () => { FXSP.width = 'range'; }, 'beam-loss': () => { FXSP.bst = last ? 'day' : 'range'; }, 'real-earns': () => { FXSP.earn = last ? 'day' : 'range'; },   // BM4, MB4
      'warp-type': () => { WPER = last ? 'day' : 'range'; }, 'beam-rate': () => { WPER = last ? 'day' : 'range'; },
      // BM2: the cards that gained a period bar; Other lost time has no Last day, so one day is Dates on that day
      ...Object.fromEntries([['act-picks', 'act'], ['act-eff', 'act'], ['act-cfm', 'act'], ['act-real', 'act'], ['act-fq', 'act'], ['cfm-cmp', 'cfmcmp'], ['erpm-cmp', 'erpmcmp']].map(([p, g]) => [p, () => { LPG[g] = last ? '1' : 'range'; }])), util: () => { LPG.ucal = 'range'; }, 'stops-24': () => { LPG.st24 = last ? '1' : 'range'; },
      'q-grid': () => { o.qp = last ? 'day' : 'range'; }, 'q-cur': () => { o.qp = last ? 'day' : 'range'; }}[pl.id];
    if (per) { per(); bits.push(one ? dfmt(k.from) : `${dfmt(k.from)} – ${dfmt(k.to)}`); }
  }
  if (k.ref && BR_REF[k.ref]) {
    const m = BR_REF[k.ref], set = {'q-grid': () => { QHM = m; }, 'q-cur': () => { QREF = m; }, 'cfm-cmp': () => { CMODE = m; }, 'erpm-cmp': () => { EMODE = m; delete BREF['erpm-loom']; delete BREF['erpm-hg']; }}[pl.id];
    if (set) { set(); bits.push('against the ' + k.ref.toLowerCase()); }
  }
  // the outline needs its row on the card: a head group on the loom-or-head-group charts and By loom
  const hl = k.hl && k.hl.key != null ? k.hl : null, byHg = (id) => { BVIEW[id] = hl && hl.kind === 'hg' ? 'hg' : 'loom'; };
  // CQ3: Looms to fix first opens whole when a loom is to be outlined; Other lost time opens that loom's days; the view of What is behind it
  if (pl.id === 'weft-fix' && hl) WFALL = true; if (pl.id === 'util') STLOOM = hl && hl.kind === 'loom' ? +hl.key : null;
  if (pl.id === 'weft-why' && k.view) { WFVIEW = WF_VIEWS.find((x) => x[1] === k.view)[0]; bits.push(k.view); }
  // WD2: a yarn opens its looms; a quality with a grade opens that grade's looms (of two widths, the one it runs most on)
  if (pl.id === 'weft-why') { WFB = null; if (hl) { WFVIEW = 'yarn'; const y = wfBehind(D, D.latest, 'yarn', (r) => inW(r.w)).rows.filter((r) => brNorm(r.name) === brNorm(hl.key)).sort((a, b) => b.p - a.p)[0]; if (y) WFB = {v: 'yarn', k: y.k}; } }
  if (pl.id === 'weft-q') { WFO = null; if (hl && k.view) { const q = wfQuals(wfGrades(D, D.latest), (r) => inW(r.w) && r.hg === String(hl.key)).sort((a, b) => b.rows.length - a.rows.length)[0], g = k.view === 'No grade' ? 'no' : k.view === 'All looms' ? 'all' : k.view.slice(-1); if (q && wfHas(q, g)) WFO = {k: `${q.w}|${q.hg}`, g}; else if (q) o.missHl = `no loom of ${q.hg} is ${g === 'no' ? 'without a grade' : `at grade ${g}`} on ${dfmt(D.latest)}. Next: press a grade that has looms`; bits.push(k.view.toLowerCase().replace(/ ([a-e])$/, (m) => m.toUpperCase())); } }
  // CQ4: Compressor power opens on Energy per air, day by day, against what was expected
  if (pl.id === 'cfm-air' && k.view) { APVIEW = AP_VIEWS.find((x) => x[1] === k.view)[0]; if (APVIEW === 'pow') { APPICK.pow = 'kwhAir'; APFIT = 'day'; } bits.push(k.view); }
  // CQ5: Benchmarks opens on the figure of the view and on the quality outlined (its card is that quality's, so nothing is outlined in it)
  if (pl.id === 'bench') {
    const m = BMET_LIST.find((x) => x[1] === (k.view || 'RPM')) || BMET_LIST[0], Q = hl ? (D.benchmarks || []).filter((x) => x.hg === String(hl.key)) : [], b = Q.find((x) => inW(x.width)) || Q[0];
    BMET = m[0]; BKIND = 'pct'; o.cards = [`${BMETA[BMET].label}: benchmark`]; o.noHl = true; bits.push(m[1]);
    if (b) { if (!inW(b.width)) { W = String(b.width); bits.push(W + ' cm'); } BQ = key(b.width, b.hg); } else if (hl) o.missHl = `${hl.key} has no benchmark, so another quality is shown. Next: pick a quality in the list`;   // never another quality under its name
  }
  // WD3: Stops → Trend on one measure, for the loom or the quality named; and any place that lists looms on each one's own beam changeover
  if (pl.id === 'stops-trend') {
    const m = ['eff', 'weft', 'warp', 'weft_hl', 'warp_hl', 'off_hl', 'hours'][Math.max(0, pl.view.indexOf(k.view))], tk = !NP_MENU ? 'utilisation' : {'floor-weft/tr-weft': 'np-weft', 'floor-warp/tr-warp': 'warp'}[nbAt(k)] || 'np-eff', st = TR[tk] = {subj: (TR[tk] || {}).subj || null, metric: m}; if (k.view) bits.push(k.view);
    if (hl) { const c = hl.kind === 'hg' ? hgChoices(true).filter((x) => x.hg === String(hl.key)) : [], q = c.find((x) => inW(x.w)) || c[0], l = +hl.key, mc = hl.kind === 'loom' && (D.machine || {})[l]; o.noHl = true;
      if (mc) { if (!inW(mc.width)) W = 'all'; st.subj = {kind: 'loom', loom: l}; } else if (q) { if (!inW(q.w)) W = String(q.w); st.subj = {kind: 'hg', w: q.w, hg: q.hg}; } else o.missHl = `${hl.key} has not run in the last 30 days, so another is shown. Next: search it in the card`; }
  }
  if (k.since === 'beam' && pl.since) {
    ({'cfm-cmp': () => { LPG.cfmcmp = 'beam'; }, 'erpm-cmp': () => { LPG.erpmcmp = 'beam'; }, 'press-cmp': () => { LPG.presscmp = 'beam'; BVIEW.pressure = 'loom'; }, util: () => { LPG.ucal = 'beam'; }, 'warp-loom': () => { LPG['warp-looms'] = 'beam'; }, 'real-by': () => { FXSP.by = 'beam'; BVIEW['fx-by'] = 'loom'; }, 'real-earns': () => { FXSP.earn = 'beam'; FXEARNV = 'loom'; }, 'stops-trend': () => { TRP.loom = 'beam'; }})[pl.id]();
    bits.push('since beam changeover');
  }
  if (pl.id === 'gating' && hl && hl.kind === 'day') GPDAY = String(hl.key);
  if (pl.id === 'beam-rate') BVIEW.warp = 'loom';   // BM3: the card is the Loom-wise one
  if (pl.id === 'beam-hist') { const v = BH_VIEWS.find((x) => x[1] === (k.view || 'Ranking')); BHV = v[0]; if (k.view) bits.push(v[1]); }
  if (pl.id === 'real-earns') { FXEARNV = hl ? (hl.kind === 'loom' ? 'loom' : 'q') : k.view === 'By loom' || k.since === 'beam' ? 'loom' : 'q'; FXEARNP = 'bill'; if (k.view) bits.push(FXEARNV === 'q' ? 'By quality' : 'By loom'); }   // MB4
  if (pl.id === 'cfm-cmp') byHg('cfm'); if (pl.id === 'erpm-cmp') byHg('erpm'); if (pl.id === 'real-by' && hl) byHg('fx-by');
  if (k.view) {
    const v = k.view, set = {'act-real': () => { FXRQV = v === 'Pie' ? 'pie' : 'bars'; }, 'warp-q': () => { WQV = ['A loom a day', 'Rate'].includes(v) ? 'rate' : ['In all', 'Breaks'].includes(v) ? 'n' : 'pl';   /* a brief kept from before 30 Dec 2026 names the old buttons */ }, 'real-by': () => { BVIEW['fx-by'] = v === 'By head group' ? 'hg' : 'loom'; },
      'warp-type': () => { WTL = v === 'Warp yarn' ? 'yarn' : 'type'; },
      'cfm-cmp': () => { GAPV['cfm-' + (bv('cfm') === 'hg' ? 'hg' : 'loom')] = v === 'Gap' ? 'gap' : 'bars'; }}[pl.id];
    if (set) { set(); bits.push(v); }
  }
  if (k.sort && pl.sort) { o.sort = {basis: String(k.sort.basis), d: k.sort.desc === false ? 'a' : 'd'}; bits.push(`sorted by ${k.sort.basis}`); }
  if (k.wt && pl.wt && typeof wtName === 'function') { WTF = {tab: pl.tab, t: k.wt}; bits.push(`only ${wtName(k.wt)}`); }   // B chain WT: warp-q's Warp type box
  if (hl && o.noHl) { if (!o.missHl) bits.push(hl.kind === 'loom' ? brLoom(hl.key) : String(hl.key)); } else if (hl) bits.push(`${hl.kind === 'loom' ? brLoom(hl.key) : hl.kind === 'day' ? dfmt(hl.key) : hl.key} outlined`);
  if (typeof prefGet === 'function' && prefGet('basis') === 'plant' && !isPlant()) bits.push(`costs on Actual, as the ${o.from === 'bot' ? 'answer' : 'brief'} (your Plant file choice is kept)`);
  VISIT = o;
  // MB13B: the card's place on the new pages, one step of the history, so Back (the phone's too) comes back to the line it was read on. Its row of All analysis opens for the visit alone
  if (NP_MENU) {
    const at = nbAt(k), r = npRoute(at) || {t: at.split('/')[0], q: null, card: null}; o.tab = r.t;   // Round RT: a card of a tab of the setup is on its tab
    o.at = npIs(r.t) ? at : null; if (r.q) NPQ = r.q; if (pl.id === 'bench' && BQ) { const [w, ...h] = BQ.split('|'); NPQ = {w, hg: h.join('|')}; } if (r.card && NP_BY.has(r.card)) NP_LINK.add(r.card); if (r.card === 'f-wait') FPW.all = true;
    npKeep(); history.pushState(null, '', '#' + npAddr(r.t));
  }
  // the loom day first (it loads that day's figures, then redraws); the card is painted once the day is in
  if (toView != null && toView !== VIEW) {
    o.waitView = toView;
    if (TAB !== o.tab) { TAB = o.tab; if (typeof HGF !== 'undefined') HGF = null; npHash(); }
    if (NP_MENU) npSeen();
    setView(toView).then(() => { if (VISIT !== o) return; if (VIEW !== toView) bits.push(`${dfmt(k.day)} could not be loaded, so ${dfmt(D.latest)} is shown`); o.waitView = null; render(); });
    return;
  }
  if (NP_MENU) setTab(npAddr(o.tab)); else if (TAB === pl.tab) render(); else setTab(pl.tab);
}
const brLoom = (l) => `loom ${l}${loomQTxt(+l, D.latest)}`;   // a loom named with its quality in the visit's line too
const brNorm = (t) => String(t || '').trim().toLowerCase().replace(/\s+/g, ' ');
const brHead = (names) => [...document.querySelectorAll('#main .card > .cardhead > h3, #main .card h3')].find((h) => [].concat(names).some((n) => brNorm(h.textContent).startsWith(brNorm(n))));
// The visited card's heading (a card whose name follows a switch, By loom / By head group, answers to each)
const brIsVisited = (h) => !!(VISIT && h && VISIT.cards.some((n) => brNorm(h.textContent).startsWith(brNorm(n))));
// The row, bar or cell a link outlines on its card: a loom or head group by the app's own data-loom / data-hg marks, else
// a row whose first cell (or a bar whose label) names it; a day by its date; a cost line, width or quality by its name
function brFindKey(c, hl) {
  const key = String(hl.key), want = hl.kind === 'day' ? brNorm(dfmt(key)) : hl.kind === 'loom' ? null : brNorm(key);
  const okText = (t) => { const n = brNorm(t); return hl.kind === 'loom' ? new RegExp('^(loom )?' + key.replace(/\D/g, '') + '(\\b|$)').test(n) : n === want || n.startsWith(want + ' ') || n.startsWith(want + ' ·'); };
  if (hl.kind === 'loom') { const m = c.querySelector(`[data-loom="${CSS.escape(key)}"]`); if (m) return m.closest('tr') || m; }
  if (hl.kind === 'day') { const m = c.querySelector(`[data-day="${CSS.escape(key)}"]`); if (m) return m; }   // BM2: the Gating plan's day
  if (hl.kind === 'hg') { const m = [...c.querySelectorAll('[data-hg]')].find((x) => brNorm(x.dataset.hg) === want); if (m) return m.closest('tr') || m; }
  if (hl.kind === 'warptype' || hl.kind === 'warpyarn') { const m = [...c.querySelectorAll('[data-wt]')].find((x) => brNorm(x.dataset.wt) === want || brNorm(x.dataset.wtk) === want); if (m) return m; }   // B chain WT
  if (hl.kind === 'weftyarn') { const m = [...c.querySelectorAll('[data-wy]')].find((x) => brNorm(x.dataset.wy) === want); if (m) return m; }   // WD2: the looms behind it
  if (hl.kind === 'name') { const m = [...c.querySelectorAll('[data-name]')].find((x) => brNorm(x.dataset.name) === want || brNorm(x.dataset.name).startsWith(want)) || [...c.querySelectorAll('li.fx b')].find((x) => okText(x.textContent)); if (m) return m.closest('li.fx') || m; }   // B chain GL2: a guessed name
  const tr = [...c.querySelectorAll('tbody > tr')].find((r) => r.children[0] && okText(r.children[0].textContent));
  if (tr) return tr;
  return [...c.querySelectorAll('svg text')].find((t) => okText(t.textContent)) || null;
}
// After each redraw while a visit lasts: the visited card open (never saved), its line, the key row outlined; the first
// draw scrolls to it
function brVisitPaint() {
  if (!VISIT) return;
  if (TAB !== VISIT.tab) { brVisitEnd(false); return; }
  if (VISIT.waitView != null) return;   // B chain BOT-2: the loom day the link asked for is still loading
  const at = VISIT.at ? npRoute(VISIT.at).card : null, box = at ? document.getElementById(NP_AT[at] ? 's-' + NP_AT[at] : 'ab-' + at) : null;   // MB13B: the card is looked for in its own row of the page, else the row itself is the place
  const h = VISIT.at ? box && [...box.querySelectorAll('.card h3')].find((x) => VISIT.cards.some((n) => brNorm(x.textContent).startsWith(brNorm(n)))) : brHead(VISIT.cards), c = h ? h.closest('.card') : box && (NP_AT[at] || !box.querySelector('.loading')) ? (box.querySelectorAll('.card').length === 1 ? box.querySelector('.card') : box) : null;
  if (!c) { if (VISIT.first && Date.now() - (VISIT.t0 || (VISIT.t0 = Date.now())) < 8000) setTimeout(() => { if (VISIT) brVisitPaint(); }, 300); return; }
  c.classList.remove('shut');
  const old = c.querySelector(':scope > .brvisit'); if (old) old.remove();
  const hl = VISIT.k.hl && VISIT.k.hl.key != null && !VISIT.noHl ? VISIT.k.hl : null, hit = hl ? brFindKey(c, hl) : null;
  if (hit) { hit.classList.add('brhl'); if (hit.classList.contains('cut')) hit.classList.remove('cut'); }
  const what = hl ? (hl.kind === 'loom' ? brLoom(hl.key) : hl.kind === 'day' ? dfmt(String(hl.key)) : String(hl.key)) : '';
  const miss = hl && !hit ? ` · ${what} is not on this card for this period. Next: change the card's period or width, or the date chip at the top of the page` : VISIT.missHl ? ` · ${VISIT.missHl}` : '';
  const bot = VISIT.from === 'bot', back = VISIT.from, fix = back === 'fix', own = !bot && !fix && back !== 'brief' && back !== 'daily';   // own: from a tab's own brief (CQ5); daily: from the brief's new page (MB7), whose Back is the browser's own
  const line = el('div', {class: 'brvisit', role: 'status'},
    el('span', {}, bot ? 'Opened from your question' : fix ? 'Opened from Data issues' : own ? `Opened from Today on this tab, ${TITLES[back]}` : 'Opened from the Daily Brief', VISIT.bits.length ? ': ' + VISIT.bits.join(' · ') : '', miss),
    el('span', {class: 'brvbtns'}, el('button', {type: 'button', class: 'link', text: bot ? 'Back to the answer' : fix ? 'Back to Fix' : own ? 'Back to the top' : 'Back to the brief', onclick: () => { if (back === 'daily' || NP_MENU) { brVisitEnd(false); nbBack(back); return; } brVisitEnd(TAB === back); if (TAB !== back) setTab(back); if (own) window.scrollTo(0, 0); }}),
      el('button', {type: 'button', class: 'link', text: 'Clear', onclick: () => brVisitEnd(true)})));
  const head = c.querySelector(':scope > .cardhead, :scope > .ldch');
  if (head) head.after(line); else c.prepend(line);
  if (VISIT.first) { VISIT.first = false; (hit && hit.scrollIntoView ? hit : c).scrollIntoView({behavior: 'auto', block: hit ? 'center' : 'start'});
    if (NP_MENU) { const v = VISIT; npHold(() => VISIT === v ? document.querySelector('#main .brhl') || document.querySelector('#main .brvisit') : null, hit ? 'center' : 'start'); } }   // the rows above it may still be drawing
}
// A control the person changes while a visit lasts (a period, view, reference, sort, width or date): the visit ends first,
// so the person's own choice is saved over their own earlier choices, never over the visit's
function brVisitGuard(ev) {
  if (!VISIT || !ev.target || !ev.target.closest) return;
  const c = ev.target.closest('.seg button, .segmented button, .perbar button, .sortbar input, .sortbar button, .trsugg button, .rngin, select, .gapsw button');
  // folding the visited card by its heading is the person's own choice too: the visit ends first, so the fold is theirs
  const fold = ev.type === 'click' && ev.target.closest('.cardhead') && !ev.target.closest('button, a') ? ev.target.closest('.cardhead').querySelector('h3') : null;
  if ((c && !c.closest('.brvisit')) || (fold && brIsVisited(fold))) brVisitEnd(false, !!(c && c.id === 'day'));   // the date chip: the person's own day stands
}
document.addEventListener('click', brVisitGuard, true);
document.addEventListener('change', brVisitGuard, true);
const brLinkText = (k) => { const pl = BRIEF_PLACES.find((x) => x.id === (k && k.place)); return k.label || (NP_MENU && pl && !pl.page ? nbAtText(k) : '') || (pl && pl.page ? `${loomQ(+k.hl.key, D.latest)}${k.view ? `, ${k.view.replace(/^[CEW](?=[a-z])/, (c) => c.toLowerCase())}` : ''}` : pl ? pl.card + (pl.tab !== 'actions' || pl.card === 'Trend' ? ` on ${TITLES[pl.tab] || pl.tab}` : '') : 'Open'); };
const brLink = (k, tab) => el('button', {type: 'button', class: 'link bropen', onclick: () => brOpen(k, typeof tab === 'string' ? tab : 'brief')}, 'Open ', brLinkText(k), ' ›');   // tab: the tab whose own brief holds the link (CQ5)

// ---- The scoreboard: eleven tiles, the same every day, drawn from what was stored with the brief
// MB5 (app audit change 34): each arrow is against the average of the 7 plant days before, as on every other tile, with the day before in small grey words. A brief
// stored before MB5 has no average in it and keeps the arrow it was written with (against the day before, named). day: the brief's own
function brBoard(board, day, open = brOpen) {
  const box = el('div', {class: 'kpis brboard'});
  for (const t of board || []) {
    // the tile's figure and its unit: ₹ before the amount; per folded pick in its short form
    const u0 = String(t.unit || '').split(' (')[0].replace(/ a day$/, ''), rs = u0.startsWith('₹');
    const big = !ok(t.v) ? '—' : rs ? brNum(t.v, '₹', 0) : brNum(t.v, '', t.dp), unit = rs ? String(t.unit).split(' (')[0].slice(1).trim() : u0.replace('paise per folded pick', 'p/folded pick');
    const seven = 'avg' in t, ref = seven ? t.avg : t.prev, vs = seven ? priorVs(t.avg_n, t.avg_half) : `vs ${dfmt(t.prev_day)}`, amt = (x) => rs ? brNum(Math.abs(x), '₹', 0) : brNum(Math.abs(x), '', t.dp);
    const d = ok(t.v) && ok(ref) ? t.v - ref : null, good = d == null || !t.good ? null : d * t.good > 0;
    const dl = !ok(t.v) ? null : d == null ? el('span', {class: 'delta flat', text: seven ? `no figure in the 7 plant days before to compare with. Next: see ${t.money ? 'Coverage on Realisation' : 'Files per day on Data health'}` : 'no earlier day with a figure yet'})
      : chgNone(Math.abs(d).toFixed(t.dp)) ? noChg(vs)   // MB1 (change 9)
      : el('span', {class: 'delta ' + (good == null ? 'flat' : good ? 'up-good' : 'up-bad'), text: `${d > 0 ? '▲ +' : '▼ −'}${amt(d)} ${vs}`});
    const y = seven && ok(t.v) && ok(t.prev) ? t.v - t.prev : null, yd = y == null ? null : el('div', {class: 'note bryest', text: `${addDays(t.prev_day, 1) !== day ? `vs ${dfmt(t.prev_day)}` : LATEST && LATEST.latest !== day ? 'vs the day before' : 'vs yesterday'}: ${chgNone(Math.abs(y).toFixed(t.dp)) ? 'no change' : (y > 0 ? '+' : '−') + amt(y)}`});
    const why = t.fig === 'erpm_gap_t' ? 'no figure: no quality that ran has a target RPM. Next: set targets on Targets'
      : t.money ? 'no figure: the day is not priced or its costing is not in. Next: see Coverage on Realisation'
      : 'no figure for the day. Next: see Files per day on Data health';
    const vals = (t.spark || []).map((x) => x[1]);
    const pl = BRIEF_PLACES.find((x) => x.id === t.place), opens = pl && NP_MENU ? `Opens ${nbAtText({place: pl.id})}` : pl ? `Opens ${pl.card}${pl.tab !== 'actions' ? ` on ${TITLES[pl.tab] || pl.tab}` : ''}` : '';
    const tile = el('div', {class: 'card kpi brtile', role: 'button', tabindex: 0, title: opens},
      el('div', {class: 'label', text: t.name + ' ›'}), el('div', {class: 'val'}, el('span', {class: 'brbig' + (big.length > 8 ? ' long' : ''), text: big}), ok(t.v) && unit ? el('small', {text: unit}) : null),
      ok(t.v) ? (t.note || ok(t.nb) ? el('div', {class: 'note', text: t.note || brkSm(t.rate, t.nb)}) : null) : el('div', {class: 'note', text: why}),   // MB1: the looms Over break-even counts
      dl, yd, el('div', {class: 'note onph', text: opens}), vals.filter(ok).length > 1 ? spark(vals, {aria: `${t.name}, this month`, title: (t.spark || []).map((x) => `${dfmt(x[0])} ${ok(x[1]) ? brNum(x[1], '', t.dp) + bcBrkTxt(x[2], x[3]) : '—'}`).join(' · ')}) : null);
    const go = () => open({place: t.place});
    tile.addEventListener('click', go); tile.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    box.append(tile);
  }
  return box;
}

// ---- One finding
// MB5 (18): the tag names the check, and says what it means here; a brief written before MB5 has no name
const brDoubtPill = (f, E) => el('span', {class: 'pill warn', text: 'data doubt' + (brDoubtOf(f, E) ? ': ' + brDoubtOf(f, E) : '')});
const brDoubtSay = (f, E) => (brDoubtOf(f, E) ? 'Without the entries this check questions, a figure here could turn, or move by a tenth or more.' : 'One of the app\'s data checks questions a figure this rests on.') + ' Next: see ';
// … and where to go: the pricing checks have a card of their own, every other is on Data issues
const BR_DOUBT_AT = {'looms not priced': ['Coverage on Realisation', 'real-cover'], 'priced on a guess': ['Guessed links on Actions', 'act-guess'], 'fabric not picked': ['Guessed links on Actions', 'act-guess']};
const brDoubtGo = (f, E, tail) => { const g = BR_DOUBT_AT[brDoubtOf(f, E)]; return [el('button', {type: 'button', class: 'link', text: g ? g[0] : 'Data issues', onclick: () => g ? brOpen({place: g[1]}) : brView('issues')}), g ? '.' : tail]; };
function brFinding(f, B, E) {
  const c = el('div', {class: 'card brfind' + (f.doubt ? ' attn' : '')},
    el('div', {class: 'cardhead'}, el('h3', {}, brText(f.title, B, E)), f.doubt ? brDoubtPill(f, E) : null),
    f.doubt ? el('p', {class: 'note brdoubt'}, brDoubtSay(f, E), ...brDoubtGo(f, E, ' on this tab.')) : null,
    el('p', {class: 'brpara'}, brText(f.text, B, E)));
  const ch = brChart(f, B, E); if (ch) c.append(ch);
  const based = brBased(f, E);
  c.append(el('div', {class: 'brfoot'}, based ? el('span', {class: 'note', text: based}) : null, el('span', {class: 'brlinks'}, ...(f.links || []).map(brLink))));
  return c;
}

// ---- CQ chain CQ5 (24 Dec 2026; clean quality plan section 11): "Today on this tab", the card at the top of nine tabs. Admin and Owner, as the brief (0020).
// It follows the date chip (Costing: its Day). One bottom line, up to four findings with their figures and a link that opens the card with the filter set and
// the row marked, and one line for each point the Daily Brief already tells. Folded, its bottom line stays (style.css .tbcard).
const tbDay = () => TAB === 'costing' && typeof COST !== 'undefined' && COST && typeof cDay === 'function' ? (cDay() || {}).date || D.latest : D.latest;
// Why a tab has no brief of its own that day → [the reason, the next step], or null: no writer, a failed check, or its data not in yet. here: the words for where it is read, so the new pages' one line (page_brief.js) says the same
function tbNone(T, p, day, here = 'this tab', below = 'the cards below') {
  if (T.none && here !== 'this tab') return [`The brief for ${dfmt(day)} has no line for ${here}: the writer (Fable) had used up its limit.`, `Next: read ${below}; the next brief has its line again.`];
  if (T.none) return [`No tab briefs ${day === (LATEST && LATEST.latest) ? 'today' : `for ${dfmt(day)}`}: the writer (Fable) had used up its limit.`, 'Next: read the Daily Brief; the tabs are written again with the next one.'];
  if (!p || p.left) return [`${here[0].toUpperCase()}${here.slice(1)}'s part failed its figure check, so it is not shown.`, `Next: read ${below}; the next Daily Brief brings a new one.`];
  if (p.wait) return [{costing: `The costing for ${dfmt(day)} was not in when the brief was written, so there is nothing to tell on ${here} yet.`, money: `The realisation for ${dfmt(day)} was not worked out when the brief was written, so there is nothing to tell on ${here} yet.`}[p.wait] || `There was no loom data for ${dfmt(day)} when the brief was written.`,
    p.wait === 'money' ? 'Next: see Coverage on Realisation for what is not priced.' : 'Next: nothing to do; the brief is written again once it is in.'];
  return null;
}
// The findings of a tab's own brief, the biggest first. link: how one opens its card (this card's: with Back to its top; the Daily Brief page's: Back to that page)
const tbList = (p, day, link) => { const B = {day, claims: p.claims}, E = p.ev || {}; return el('ol', {class: 'tblist'}, ...(p.findings || []).map((f) => el('li', {class: 'tbfind'},
  el('div', {class: 'tbhead'}, el('b', {}, brText(f.title, B, E)), tbHeldTxt(f) ? el('span', {class: 'pill muted', title: `Since ${dfmt(f.since)}`, text: tbHeldTxt(f)}) : null, f.doubt ? brDoubtPill(f, E) : null),
  el('p', {class: 'tbtext'}, brText(f.text, B, E)),
  f.doubt ? el('p', {class: 'note'}, brDoubtSay(f, E), ...brDoubtGo(f, E, '.')) : null,
  el('span', {class: 'brlinks'}, ...(f.links || []).map(link))))); };
function tbCard(tab) {
  if (!fxIsOwner() || !D || !(BRIEFS.rows || BRIEFS.err)) return null;
  const day = tbDay(), r = briefFor(day), T = r && !r.withdrawn ? (r.brief || {}).tabs : null, p = T && T.tabs ? T.tabs[tab] : null, body = [];
  const say = (bottom, next) => { body.push(el('p', {class: 'tbbottom'}, bottom)); if (next) body.push(el('p', {class: 'note', text: next})); };
  const toBrief = (text) => el('button', {type: 'button', class: 'link', onclick: () => { BRVIEW = 'brief'; setTab('brief'); window.scrollTo(0, 0); }, text});
  const latest = LATEST && LATEST.latest, pick = tab === 'costing' ? 'pick another Day in the list at the top of this tab' : 'pick another day with the date chip';   // Costing has its own Day list
  if (BRIEFS.err) say('The tab briefs could not be read.', 'Next: press Refresh (the round-arrow icon).');
  else if (r && !r.withdrawn && nbIs(r.brief)) {   // MB7: the new brief: one line a tab, in place of a brief of its own
    const l = (r.brief.lines || {})[tab]; if (l) say(brText(l, r.brief, r.evidence || {}), null); else say('The Daily Brief had nothing of its own to say for this tab.', 'Next: read the cards below.');
    body.push(el('p', {class: 'note tbtold'}, toBrief('Read the Daily Brief ›')));
  } else if (!T) {
    if (r && r.withdrawn) say(`The Daily Brief for ${dfmt(day)} was withdrawn, and this tab's with it.`, `Next: ${pick}.`);
    else if (day === latest) say(`Nothing is written on this tab for ${dfmt(day)} yet.`, 'Next: check again after the next hourly brief check (10:50 to 17:50 IST); it is written right after the Daily Brief.');
    else say(`No tab brief was written for ${dfmt(day)}.`, `Next: ${pick}.`);
  } else if (tbNone(T, p, day)) say(...tbNone(T, p, day));
  else if (p.quiet) say(`Nothing on this tab moved enough to tell${(p.told || []).length ? ' beyond the Daily Brief' : ''}. ${p.last ? `The last day something did was ${dfmt(p.last)}.` : 'No earlier day has had a finding here.'}`, 'Next: nothing to do; the cards below have the day\'s figures.');
  else {
    say(brText(p.bottom, {day, claims: p.claims}, p.ev || {}), null);
    body.push(tbList(p, day, (k) => brLink(k, tab)));
  }
  for (const m of (p && p.told) || []) body.push(el('p', {class: 'note tbtold'}, 'In the Daily Brief: ', m.title ? brText(m.title, r.brief, r.evidence || {}) : null, ' ', toBrief('Read it there ›'), day !== D.latest ? ` (pick ${dfmt(day)} with the date chip there)` : null));
  return el('div', {class: 'card tbcard'}, el('div', {class: 'cardhead'}, el('h3', {text: 'Today on this tab'}), el('span', {class: 'note', text: `${dfmt(day)}${['quality', 'costing', 'realisation'].includes(tab) ? ' · costs on Actual' : ''}`})), ...body);
}
// A tab's page with its card under the title
function tbPage(tab, build) {
  return () => { const s = build(), c = s && s.id === tab ? tbCard(tab) : null; if (c) { const h = s.querySelector(':scope>div'); if (h && h.querySelector('h2')) h.after(c); else s.prepend(c); } return s; };
}

// ---- The tab
function pageBrief() {
  const s = el('section', {class: 'page', id: 'brief'});
  if (!fxIsOwner()) { s.append(el('p', {class: 'note', text: 'This screen is for the owner only. Next: open Today.'})); return s; }
  const day = D.latest;
  s.append(el('div', {}, el('h2', {text: `Daily Brief for ${dfmt(day)}`})));
  s.append(brSwitch(day));   // Round D3 push 2: Brief · Data issues; N chain N3: · Fabric comparison
  if (BRVIEW === 'issues') { s.append(pageIssues(day)); return s; }
  if (BRVIEW === 'cmp') { s.append(pageFabricCompare()); return s; }
  // Round GL2 (B chain, 22 Dec 2026; guessed links design 3.2): open guessed links above the brief, whatever day is shown
  const gw = typeof fxGuessBrief === 'function' ? fxGuessBrief() : null;
  if (gw) s.append(gw);
  if (BRIEFS.err) { s.append(el('p', {class: 'err', text: `Could not read the briefs: ${BRIEFS.err}. Next: press Refresh (the round-arrow icon).`})); return s; }
  if (!BRIEFS.rows) { s.append(el('div', {class: 'loading', text: 'Loading the brief…'})); return s; }
  const vs = briefRows(day), r = BR_EARLIER === day && vs[1] ? vs[1] : vs[0];
  if (!r) { s.append(briefNone(day)); return s; }
  const B = r.brief || {}, E = r.evidence || {}, cv = r.covers || {};
  const at = r.written_at ? new Date(r.written_at) : null;
  const when = at ? at.toLocaleTimeString('en-IN', {hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata'}) + ' IST, ' + at.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata'}) : '';
  s.append(el('p', {class: 'lead brmeta'}, `${when ? `Written ${when} · ` : ''}Covers loom data${cv.costing ? ' and costing' : ''} · costs on Actual`.replace(/· Covers/, '· covers'), vs.length > 1 ? ' · ' : null,
    vs.length > 1 ? el('button', {type: 'button', class: 'link', onclick: () => { BR_EARLIER = BR_EARLIER === day ? '' : day; render(); }, text: r === vs[0] ? 'Earlier version of this brief ›' : 'Latest version of this brief ›'}) : null));
  if (!cv.costing) s.append(el('p', {class: 'note brwait', text: 'Costing is not in yet, so the money findings are missing. Next: nothing to do; this brief is written again once the costing lands, so check back after the next hour.'}));
  if (r.withdrawn) { s.append(el('div', {class: 'card attn'}, el('p', {text: `This brief was withdrawn: ${r.withdrawn}`}), el('p', {class: 'note', text: vs[1] ? 'Next: see the earlier version, or pick another day with the date chip.' : 'Next: pick another day with the date chip.'}))); return s; }
  if (shutTxt([day])) s.append(el('p', {class: 'note shutnote', text: `${shutTxt([day])}. Lower picks and a higher cost per pick made on this day are the closed shift, not the looms.`}));   // CQ2
  s.append(el('div', {class: 'card brbottom'}, ...(B.bottom || []).map((t) => el('p', {}, brText(t, B, E)))));
  const also = tbAlso(B);   // CQ5: the tabs whose own brief has a finding this one does not carry
  if (also.length) s.append(el('p', {class: 'note bralsotabs'}, 'Also on the tabs: ', ...also.flatMap((x, i) => [i ? ' · ' : null, el('button', {type: 'button', class: 'link', onclick: () => { setTab(x.tab); window.scrollTo(0, 0); }, text: `${TB_NAME[x.tab]} (${x.n}) ›`})])));
  s.append(brBoard(r.board, day));
  for (const S of B.sections || []) {
    s.append(el('h3', {class: 'brsec', text: S.heading}));
    s.append(el('div', {class: 'brlist'}, ...(S.findings || []).map((f) => brFinding(f, B, E))));
  }
  if ((B.also || []).length) s.append(card('Also noted', null, el('ul', {class: 'bralso'}, ...B.also.map((a) => el('li', {}, brText(a.text, B, E), a.link ? ' ' : null, a.link ? brLink(a.link) : null)))));
  const nc = r.not_covered || [];
  s.append(card('Not covered in this brief', null, nc.length
    ? el('ul', {class: 'bralso'}, ...nc.map((x) => el('li', {}, brNotTxt(x, day), ' ', brLink({place: x.place}))))
    : el('p', {class: 'note', text: 'Nothing worth rupees was left out of this brief.'})));
  return s;
}
// One line of Not covered: a move of the scan, or (MB7) a job or a pattern of the new brief's part, in its own words
const brNotTxt = (x, day) => `${x.kind === 'nb' ? `${loomsQText(x.lvname, day)}: ${x.name}` : `${x.name}, ${loomsQText(x.lvname, day)}: ${brKind(x)}`}${x.from !== x.to ? ` (${dfmt(x.from)}–${dfmt(x.to)})` : ''}${x.rs != null ? `, worth about ${brNum(x.rs, '₹', 0)} a day` : x.pk > 0 ? `, about ${brNum(x.pk, '', 0)} picks a day; no price yet` : ''}${x.also && x.also.length ? `; the same figure moved on ${x.more ? `${x.also.map((n) => loomsQText(n, day)).join(', ')} and ${x.more} more` : nbList(x.also.map((n) => loomsQText(n, day)))} too (the rupees are of the first alone)` : ''}.`;   // rs null: no price, or a pattern that has no rupees of its own
// What a candidate the brief did not touch is, in plain words
function brKind(x) {
  if (x.kind === 'day') return 'a large move on the day';
  if (x.kind === 'run') return 'beams numbered in a row break together';   // MB5
  if (x.kind === 'streak') return `${x.dir === 'up' ? 'rising' : 'falling'} ${x.n} days in a row`;
  if (x.kind === 'drift') return `a steady ${x.slope > 0 ? 'rise' : 'fall'} over ${x.n} days`;
  if (x.kind === 'shift') return `a step ${x.after > x.before ? 'up' : 'down'} from ${dfmt(x.from)}`;
  if (x.kind === 'record') return `its ${x.hi ? 'highest' : 'lowest'} in ${x.n} days`;
  if (x.kind === 'cross') return x.fig === 'over_be' ? `went ${x.up ? 'over' : 'under'} break-even` : /^erpm_gap/.test(x.fig) ? `went ${x.up ? 'over' : 'under'} its ${x.fig === 'erpm_gap_t' ? 'target' : 'benchmark'}` : `went ${x.up ? 'above' : 'below'} zero`;
  return 'moved';
}
// A day with no brief: why, and the next step
function briefNoneTxt(day) {
  const all = BRIEFS.rows || [], first = all.length ? String(all[all.length - 1].day).slice(0, 10) : null, latest = LATEST && LATEST.latest;
  const why = !all.length ? ['No Daily Brief has been written yet: it starts once the Daily Brief scheduled task is switched on.', 'Next: until then, Today has the day\'s figures.']
    : day === latest ? [`The brief for ${dfmt(day)} is not written yet: it is written soon after the day's loom data lands (the brief is checked hourly, 10:50 to 17:50 IST, about 10 minutes after each Daily run).`, 'Next: check again after the next hourly check, or pick an earlier day with the date chip.']
    : first && day < first ? [`No brief was written for ${dfmt(day)}: the Daily Brief started on ${dfmt(first)}.`, 'Next: pick a later day with the date chip.']
    : [`No brief was written for ${dfmt(day)} (a brief is written for the last 3 days only, so a day missed then stays without one).`, 'Next: pick another day with the date chip.'];
  return why;
}
const briefNone = (day) => { const why = briefNoneTxt(day); return el('div', {class: 'card'}, el('p', {text: why[0]}), el('p', {class: 'note', text: why[1]})); };

// ================================================================ Round D3 push 2: the Data issues view (Divyam, 29 Nov 2026;
// design 2026-11-29_data-issues-design.md, sections 2, 3 and 5). Owner only, as the tab (0021: every table is the owner's to
// read). The Brief · Data issues switch and its count; the sweep's top line; filters by source and by who acts; the eight
// sections V1–V8 as folding cards, each issue a folded row that opens into its card (Problem with the evidence strip, Suggested
// solution, Potential impact, Open ›). Push 3 adds the solution box, the Known buttons and Generate prompt (below).
// The figures come from app/issues_calc.js (isView, isStrip, isCorrections); an impact is an estimate and feeds no figure.
const DI_NONE = () => ({rows: null, notes: [], sweeps: [], err: '', at: 0});
let ISSUES = DI_NONE();
let BRVIEW = 'brief';               // the switch, while the page is open
const DIF = {src: '', who: ''};     // the filters, while the page is open
const DIOPEN = new Set();           // the issue cards opened, while the page is open
const DI_COLS = 'key, base, episode, check_id, src, entry, what, days, first_day, last_day, state, sure, where_, why, who, route, next_step, figs, lvl, looms, vals, impact, covered_by, first_seen, last_seen, resolved_at, resolved_how, old_vals, reopened_at';
// a stored row in the sweep's own shape (as pipeline/issues.py to_js)
const diRow = (r) => Object.assign({}, r, {check: r.check_id, values: r.vals || {}, next: r.next_step, old_values: r.old_vals || null, days: r.days || [], figs: r.figs || [], looms: r.looms || []});
// Every row, a page of 1,000 at a time (the database hands out at most 1,000 rows a request), so a long list is never cut short
async function diAll(table, build) {
  const out = [];
  for (let i = 0; i < 50; i++) {
    const page = await sbRows(table, (q) => build(q).range(i * 1000, i * 1000 + 999));
    out.push(...page);
    if (page.length < 1000) return out;
  }
  throw new Error(`more than 50,000 rows in ${table}`);
}
async function issuesLoad() {
  if (!fxIsOwner()) { ISSUES = DI_NONE(); return; }
  try {
    const since = new Date(Date.now() - (IS_RESOLVED_DAYS + 1) * 864e5).toISOString();
    const [open, res, notes, sweeps] = await Promise.all([
      diAll('data_issues', (q) => q.select(DI_COLS).neq('state', 'resolved').order('key')),
      diAll('data_issues', (q) => q.select(DI_COLS).eq('state', 'resolved').gte('resolved_at', since).order('key')),
      diAll('data_issue_notes', (q) => q.select('id, issue_key, kind, known_kind, body, batch, issue_keys, created_at').order('id')),
      sbRows('data_issue_sweeps', (q) => q.select('at, ok, message, checks, counts, levels_missing, sources').order('at', {ascending: false}).limit(5))]);
    ISSUES = {rows: open.concat(res).map(diRow), notes: notes.map((n) => Object.assign({}, n, {reason: n.body})), sweeps: sweeps.slice().sort((a, b) => String(b.at).localeCompare(String(a.at))), err: '', at: Date.now()};
  } catch (e) { ISSUES = {rows: null, notes: [], sweeps: [], err: sbErr(e), at: Date.now()}; }
}
const brView = (v) => { if (NP_MENU) { npGo({issues: 'fix/f-issues', cmp: 'fix/f-flag'}[v] || 'daily'); return; } BRVIEW = v; if (TAB === 'brief') render(); else setTab('brief'); window.scrollTo(0, 0); };
// Whether the day's loom data and costing are in (Could not check names a day with neither)
const diDayHas = (day) => ({loom: (D.loomdays || []).some((x) => x.date === day), costing: COST ? (COST.days || []).some((x) => x.date === day) : null});   // null: the costing is not loaded yet
// The days of this day's energy rate fit (erDay, the CFM tab's fit): a compressor kWh issue on one of them touches the day
const diFit = (day) => { try { return ((typeof erDay === 'function' && erDay(day)) || {}).days ? erDay(day).days.map((x) => x.d) : []; } catch (e) { return []; } };
const diViewOf = (day, o) => isView(ISSUES.rows || [], ISSUES.notes, ISSUES.sweeps, day, new Date().toISOString(), Object.assign({dayHas: diDayHas(day), fitDays: diFit(day)}, o || {}));
// The switch: Brief · Data issues, the count = the issues new on the day (V1; MB1, app audit change 23)
function brSwitch(day) {
  const n = ISSUES.rows ? diViewOf(day).count : null;
  const b = (v, ...kids) => el('button', {type: 'button', 'aria-pressed': BRVIEW === v ? 'true' : 'false', onclick: () => { if (BRVIEW !== v) brView(v); }}, ...kids);
  return el('div', {class: 'toolbar brswbar'}, el('div', {class: 'seg brsw', role: 'group', 'aria-label': 'Daily Brief view'}, b('brief', 'Brief'),
    b('issues', 'Data issues', n ? el('span', {class: 'dicount', 'aria-label': `${n} new issue${n === 1 ? '' : 's'} on this day`, text: String(n)}) : null),
    b('cmp', 'Fabric comparison')));
}
// IST time, as the brief's written line
const diWhen = (iso) => { const t = iso ? new Date(iso) : null; return t && !isNaN(t) ? t.toLocaleTimeString('en-IN', {hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata'}) + ' IST, ' + t.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata'}) : '—'; };
const diDate = (iso) => { const t = iso ? new Date(iso) : null; return t && !isNaN(t) ? t.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata'}) : '—'; };
const diFig = (f) => String(f).startsWith('line:') ? `${f.slice(5)} (cost line)` : (BC_FIGS[f] || {}).name || f;
// The place an issue's Open › goes (a visit, as the brief's links): the loom's card, the cost line's, the day's
let DISER = {d: null, c: null, s: null};
function diSeries() {
  if (DISER.d === D && DISER.c === COST && DISER.s) return DISER.s;
  let s = [];
  try { const X = {L: D || {}, C: COST || {}}, {lv} = isLevels((D || {}).settings); s = isSeries(X, isCalendar(X, lv)); } catch (e) { s = []; }
  DISER = {d: D, c: COST, s}; return s;
}
function diPlace(r) {
  const f = new Set(r.figs || []), d = r.last_day, one = (r.looms || []).length === 1 ? String(r.looms[0]) : null, per = r.first_day && d ? {from: r.first_day, to: d} : {};
  if (r.src === 'loom') {
    if (one && f.has('cfm') && !f.has('picks')) return {place: 'cfm-cmp', hl: {kind: 'loom', key: one}};
    if (one) return {place: 'util', hl: {kind: 'loom', key: one}};
    return {place: 'missed'};
  }
  if (r.src === 'costing') {
    if (/^line /.test(r.entry)) return {place: 'cpp-why', hl: {kind: 'line', key: r.entry.slice(5)}};
    if (f.has('fold_s') || r.check === 'X7') return Object.assign({place: 'act-fold', hl: d ? {kind: 'day', key: d} : null}, per);
    if (f.has('prod_m')) return {place: 'prodchk'};
    if (f.has('real') && !f.has('cpp')) return Object.assign({place: 'real-trend', hl: d ? {kind: 'day', key: d} : null}, per);
    return Object.assign({place: 'cpp', hl: d ? {kind: 'day', key: d} : null}, per);
  }
  if (r.src === 'fabric') return Object.assign({place: 'real-trend'}, per);
  return null;
}
function diOpenLink(r) {
  const k = diPlace(r);
  if (k && BRIEF_PLACES.some((p) => p.id === k.place)) return brLink(k);
  return el('button', {type: 'button', class: 'link bropen', text: 'Open Data health ›', onclick: () => npTab('data')});
}
// The evidence strip: the entry's last 10 values, the issue's days marked
function diStrip(r) {
  const S = isStrip(diSeries(), r, 10);
  if (!S) return el('p', {class: 'note', text: 'Evidence: no day-by-day values for this entry (it is a name, a setting or a count of entries).'});
  const fmt = (v) => v == null ? '—' : Math.abs(v) >= 100 ? Math.round(v).toLocaleString('en-IN') : String(Math.round(v * 100) / 100);
  return el('div', {class: 'distripbox'},
    el('div', {class: 'note', text: `${S.from === 'series' ? `Evidence: its last ${S.pts.length} values up to ${dfmt(r.last_day)}, the days of this issue marked` : 'Evidence: the values kept with the issue (its own days)'}${S.unit ? `, in ${S.unit}` : ''}`}),
    el('div', {class: 'distrip', role: 'list'}, ...S.pts.map((p) => el('span', {class: 'dipt' + (p.bad ? ' bad' : ''), role: 'listitem', title: `${dfmt(p.d)}: ${fmt(p.v)}${p.bad ? ' (this issue)' : ''}`},
      el('span', {class: 'dd', text: dfmt(p.d)}), el('span', {class: 'dv', text: fmt(p.v)})))));
}
// What a state means on the card (Suggested solution): solution given, prompt generated, Known with its reason (as it was typed: data-asis), covered, resolved
const diTyped = (t) => el('span', {'data-asis': '', text: t});
function diStateLines(r) {
  const n = r.notes || {}, out = [];
  if (r.sec === 'V4') {
    if (n.solution) out.push(`Solution given ${diWhen(n.solution)}.`);
    if (n.prompt) out.push(`Prompt generated ${diWhen(n.prompt)}${r.still ? ', still found 3 days later. Next: check the fix was made at the source' : ''}.`);
  }
  if (r.sec === 'V6') out.push(r.kgroup === 'off' ? ['Check switched off for this entry', ...(n.always && n.always.reason ? [': ', diTyped(n.always.reason)] : []), '. The sweep does not raise it again for this entry.']
    : [`Known, ${r.kgroup === 'not_error' ? 'not an error' : 'wrong, cannot be fixed'}`, ...(n.known && n.known.reason ? [': ', diTyped(n.known.reason)] : []), `. ${r.kgroup === 'not_error' ? 'Figures built on it carry no data doubt.' : 'A figure it could turn or move by a tenth or more keeps its data doubt.'} The app opens it again by itself if its value changes.`]);
  if (r.sec === 'V5') out.push(`Covered by ${r.covered_by || 'a correction'}: the app uses the corrected figure; the plant's own entry is kept as it was.`);
  if (r.sec === 'V7') out.push(diHow(r));
  return out;
}
function diHow(r) {
  const was = Object.entries(r.old_values || {}).filter(([k]) => /^\d{4}-\d{2}-\d{2}$/.test(k)).slice(-3).map(([k, v]) => `${dfmt(k)} ${typeof v === 'number' ? (Math.abs(v) >= 100 ? Math.round(v).toLocaleString('en-IN') : v) : v}`);
  const when = diDate(r.resolved_at);
  if (r.resolved_how === 'fixed') return `Fixed, ${when}${was.length ? `: was ${was.join(', ')}` : ''}.`;
  if (r.resolved_how === 'ended') return `Ended, ${when}: the pattern stopped (it was marked Known).`;
  return `No longer flagged, ${when}: a later sweep read the same source and days and found it clean (the entry was corrected, or a level or rule changed)${was.length ? `; it was ${was.join(', ')}` : ''}.`;
}
// One issue, opened: Problem, Suggested solution, Potential impact, Open ›
function diCard(r) {
  const imp = r.impact || {}, sized = imp.method && ok(imp.rs);
  const rs = (v) => '₹' + Math.round(Math.abs(v)).toLocaleString('en-IN');
  const later = !r.days.length ? 'every day while it stands' : isFitIssue(r) ? `${isDays(r.days)}, every later day of the same month through its month to date, and the days whose energy rate fit takes them in`
    : r.src === 'costing' ? `${isDays(r.days)}, and every later day of the same month through its month to date` : isDays(r.days);
  const today = new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Kolkata'});   // the day in India, as the costing file's folders
  const old = r.src === 'costing' && r.last_day && r.last_day < isAdd(today, -IS_REREAD_DAYS);
  const qd = r.first_day || r.last_day || D.latest, qt = r.last_day || qd;   // K chain R3: the qualities over the issue's own days
  const looms = (r.looms || []).length > 1 ? el('p', {class: 'note', text: `Looms: ${[...new Set(r.looms)].sort((a, b) => a - b).map((l) => l + loomQTxt(+l, qd, qt)).join(', ')} (${r.looms.length})`}) : null;
  return el('div', {class: 'dicard'},
    el('div', {class: 'dipart'}, el('h4', {text: 'Problem'}),
      el('p', {text: loomsQText(r.what, qd, qt)}), looms,
      el('p', {class: 'note', text: `Where: ${r.where_ || IS_SRC[r.src] || r.src}`}),
      el('p', {class: 'note', text: `Why it is suspect: ${r.why || isCheckTitle(r.check)} (check ${r.check})`}),
      diStrip(r),
      el('p', {}, 'How sure: ', el('span', {class: 'pill ' + (r.sure === 'likely' ? 'bad' : 'warn'), text: IS_SURE[r.sure] || r.sure}))),
    el('div', {class: 'dipart'}, el('h4', {text: 'Suggested solution'}),
      el('p', {text: `Who acts: ${IS_WHO[r.who] || r.who || '—'}`}),
      el('p', {text: `Next: ${r.next || '—'}`}),
      r.route ? el('p', {class: 'note', text: `Route: ${r.route}`}) : null,
      old ? el('p', {class: 'note', text: `Too old to fix at the source: a costing file is re-read only within ${IS_REREAD_DAYS} days. Next: a named correction in the app (an override row, the compressor kWh backfill or a Config sheet change), or leave it as it is.`}) : null,
      ...diStateLines(r).map((t) => el('p', {class: 'note'}, ...[].concat(t)))),
    el('div', {class: 'dipart'}, el('h4', {text: 'Potential impact'}),
      el('p', {text: `Figures it touches: ${(r.figs || []).length ? [...new Set(r.figs.map(diFig))].join(', ') : 'none named'}`}),
      el('p', {class: 'note', text: `Days: ${later}`}),
      sized ? el('p', {}, el('b', {text: `${IS_METHOD[imp.method] || imp.method}: `}),
        `${rs(imp.rs)} ${r.days.length > 1 ? 'over its days' : 'on the day'}${ok(imp.pp) ? `, ${pn(Math.abs(imp.pp), 3)} paise a pick on those days' picks` : ''}${ok(imp.mtd_pp) ? `, ${pn(Math.abs(imp.mtd_pp), 3)} paise a pick on the month to date` : ''}${imp.rs > 0 ? ' (the true figure would cost more than entered)' : imp.rs < 0 ? ' (the true figure would cost less than entered)' : ''}.`,
        imp.about ? el('span', {class: 'note', text: ` ${imp.about[0].toUpperCase() + imp.about.slice(1)}.`}) : null, imp.why ? el('span', {class: 'note', text: ` ${imp.why}.`}) : null)
        : el('p', {text: `Size not known: ${imp.why || 'no way to size it from the data'}.`}),
      el('p', {class: 'note', text: 'An estimate for ranking and for your decision; it never feeds a tile, a brief or a notification.'})),
    el('div', {class: 'dictl'}, diOpenLink(r)), diControls(r));
}
// A section's table: each issue a folded row (state mark, problem, days, impact, who acts, source, first seen); the row opens its card
function diTable(rows, sec) {
  const kind = sec === 'V6', closed = sec === 'V7';
  const hdr = [['Issue', null], kind ? ['Kind', null] : null, ['Days', null], ['Days affected', null], ['Impact', '₹'], ['Who acts', null], ['Source', null], [closed ? 'Closed' : 'First seen', null]].filter(Boolean);
  const KIND = {not_error: 'Not an error', cannot_fix: 'Wrong, cannot be fixed', off: 'Check switched off for this entry'};
  const t = el('table', {class: 'ditable'});
  t.append(el('thead', {}, el('tr', {}, ...hdr.map(([h, u], i) => th(h, u, i >= (kind ? 3 : 2) && i <= (kind ? 4 : 3))))));
  const tb = el('tbody');
  for (const r of rows) {
    const open = DIOPEN.has(r.key), mark = r.sec === 'V7' ? '✓' : r.sec === 'V6' ? '○' : r.sec === 'V5' ? '↺' : r.sec === 'V4' ? (r.still ? '!' : '…') : r.sure === 'likely' ? '●' : '◐';
    const short = isImpactShort(r.impact) + (isRsOf(r.impact) != null && r.days.length > 1 ? ` over ${r.days.length} days` : ''), who = (IS_WHO[r.who] || r.who || '—').replace(/, in the fabric app|, in this app| through Claude/, '');
    const btn = el('button', {type: 'button', class: 'lk dirow', 'aria-expanded': open ? 'true' : 'false', title: open ? 'Close the issue' : 'Open the issue',
      onclick: (e) => { if (DIOPEN.has(r.key)) DIOPEN.delete(r.key); else DIOPEN.add(r.key); redrawCard(e.currentTarget); }},   // K chain R3: its section's card alone
      el('span', {class: 'dimark ' + (r.sure === 'likely' ? 'likely' : 'look'), 'aria-label': {V7: 'Resolved', V6: 'Known', V5: 'Covered by a correction', V4: r.still ? 'Still found after its prompt' : 'Solution given'}[r.sec] || IS_SURE[r.sure] || '', text: mark}), ' ', (open ? '▾ ' : '▸ ') + loomsQText(r.what, r.first_day || r.last_day || D.latest, r.last_day || r.first_day || D.latest));   // K chain R3
    const cells = [el('td', {}, btn, el('div', {class: 'note onph', text: `${isDays(r.days) || 'undated'} · ${short} · ${who}`}), r.still ? el('span', {class: 'pill warn', text: 'still found'}) : null),
      kind ? el('td', {text: KIND[r.kgroup] || ''}) : null,
      el('td', {text: isDays(r.days) || 'undated'}),
      el('td', {class: 'num', text: r.days.length ? String(r.days.length) : '—'}),
      el('td', {class: 'num', 'data-sort': isRsOf(r.impact) == null ? '' : String(isRsOf(r.impact)), text: short}),
      el('td', {text: who}), el('td', {text: IS_SRC[r.src] || r.src}),
      el('td', {text: closed ? diDate(r.resolved_at) : diDate(r.first_seen)})].filter(Boolean);
    tb.append(el('tr', {'data-key': r.key}, ...cells));
    if (open) tb.append(el('tr', {class: 'drillrow'}, el('td', {colspan: hdr.length}, diCard(r))));
  }
  t.append(tb);
  return el('div', {class: 'tablebox'}, t);
}
// MB1 (app audit change 23): the standing sections by cause: a fold a check, its issues' table inside; a cause with one issue stands open. DIGRP: the folds opened by hand, while the page is open
const DIGRP = new Map();
function diGroups(rows, sec) {
  return isGroups(rows).map((g) => { const k = sec + '|' + g.check, one = g.rows.length === 1;
    const d = el('details', {class: 'digrp', 'data-k': k, open: (DIGRP.has(k) ? DIGRP.get(k) : one) ? '' : null}, el('summary', {}, el('b', {text: g.title}), el('span', {class: 'note', text: ` · ${g.rows.length} issue${one ? '' : 's'}${g.rs != null ? ` · ${one ? '' : 'largest '}${isImpactShort({method: 'both', rs: g.rs})}` : ''}`})), diTable(g.rows, sec));
    d.querySelector('summary').addEventListener('click', () => DIGRP.set(k, !d.open));
    return d; });
}
const DI_EMPTY = {V1: 'Nothing new was found in this day\'s entries. Next: read Standing, and it affects this day.', V2: 'No standing issue touches this day\'s figures. Next: nothing to do for this day.',
  V3: 'No other standing issue. Next: nothing to do.', V4: 'No solution is waiting for its fix. Next: nothing to do.', V6: 'Nothing is marked Known. Next: nothing to do.',
  V7: `Nothing closed in the last ${IS_RESOLVED_DAYS} days. Next: nothing to do.`};
// The view
function pageIssues(day) {
  const out = el('div', {class: 'diview'});
  if (ISSUES.err) { out.append(el('p', {class: 'err', text: `Could not read the data issues: ${ISSUES.err}. Next: press Refresh (the round-arrow icon).`})); return out; }
  if (!ISSUES.rows) { out.append(el('div', {class: 'loading', text: 'Loading the data issues…'})); return out; }
  const V = diViewOf(day, DIF), all = diViewOf(day);
  const top = V.top ? `Checked ${diWhen(V.top.at)}: ${V.top.ran} checks over ${V.top.sources} sources; ${V.top.notrun ? `${V.top.notrun} could not run (each is under Could not check)` : 'every check ran'}` : 'No sweep has finished yet, so nothing has been checked. Next: check back after the next Daily run.';
  out.append(el('p', {class: 'lead brmeta', text: `${top} · Entries that may be wrong or missing in the plant's sheets, for ${dfmt(day)}. Nothing here changes the plant's data.`}));
  if (V.failed) out.append(el('p', {class: 'note brwait', text: `The last sweep failed (${diWhen(V.failed.at)})${V.failed.message ? ': ' + V.failed.message : ''}. The list is the one kept from the sweep before it. Next: the next Daily run tries again; if it fails twice, ask a session to read that run's "Dual-write into Supabase" step.`}));
  // the filters: by source and by who acts (while the page is open)
  const sel = (id, label, cur, opts, set) => { const s = el('select', {id, 'aria-label': label}, el('option', {value: '', text: 'All'}), ...opts.map(([v, t]) => el('option', {value: v, text: t, selected: cur === v ? true : null})));
    s.addEventListener('change', () => { set(s.value); render(); }); return [el('span', {class: 'dif'}, el('label', {for: id, text: label}), s)]; };
  const has = (k) => [...new Set((ISSUES.rows || []).map((r) => r[k]).filter(Boolean))];
  out.append(el('div', {class: 'toolbar difilt'}, ...sel('di-src', 'Source', DIF.src, has('src').map((v) => [v, IS_SRC[v] || v]), (v) => { DIF.src = v; }),
    ...sel('di-who', 'Who acts', DIF.who, has('who').map((v) => [v, IS_WHO[v] || v]), (v) => { DIF.who = v; }),
    DIF.src || DIF.who ? el('span', {class: 'note', text: `Showing ${V.total} of ${all.total} issues.`}) : null,
    DIF.src || DIF.who ? el('button', {type: 'button', class: 'link', text: 'Clear the filters', onclick: () => { DIF.src = ''; DIF.who = ''; render(); }}) : null));
  out.append(diGenBar(all, 'top'));   // Round D3 push 3: "n solutions ready · Generate prompt" (at the bottom on a phone)
  for (const [id, name] of IS_SECTIONS) {
    if (id === 'V8') {
      if (!V.v8.length) continue;
      out.append(card(name, `${V.v8.length} check${V.v8.length === 1 ? '' : 's'}`, table(['Check', 'Why it could not check', 'Next step'], V.v8.map((x) => [x.kind === 'check' || x.kind === 'design' ? `${x.id} · ${x.title}` : x.title, x.why, x.next.replace(/^Next: /, '')])),
        el('p', {class: 'note', text: 'A check listed here did not look at this day, so an empty section above is not a clean day for it.'})));
      continue;
    }
    if (id === 'V5') {
      const C = isCorrections(day, D, COST || {}, diFit(day)), rows = V.sec.V5;
      out.append(card(name, `${rows.length} issue${rows.length === 1 ? '' : 's'} · ${C.length} correction${C.length === 1 ? '' : 's'} in force`,
        el('h4', {class: 'dih', text: `Corrections in force on ${dfmt(day)}`}),
        C.length ? el('ul', {class: 'bralso'}, ...C.map((c) => el('li', {}, el('b', {text: c.what}), el('span', {class: 'note', text: ` · ${c.why}`})))) : el('p', {class: 'note', text: 'No correction is in force on this day. Next: nothing to do.'}),
        el('p', {class: 'note', text: 'A newer costing file that replaced an older one is on Files on Data health; realisation corrections are on Corrections on Realisation.'}),
        el('h4', {class: 'dih', text: 'Issues a correction covers'}),
        rows.length ? diTable(rows, 'V5') : el('p', {class: 'note', text: 'No issue is covered by a correction. Next: nothing to do.'})));
      continue;
    }
    // K chain R3: a section is one build function; opening or closing an issue redraws its section alone
    out.append(cardFn(() => {
      const rows = V.sec[id];
      const std = id === 'V2' || id === 'V3', ng = std ? isGroups(rows).length : 0;
      const note = rows.length ? `${rows.length} issue${rows.length === 1 ? '' : 's'}${std ? ` · ${ng} cause${ng === 1 ? '' : 's'}` : ''}${id === 'V4' && rows.some((r) => r.still) ? ` · ${rows.filter((r) => r.still).length} still found` : ''}` : 'none';
      const empty = DIF.src || DIF.who ? 'None with these filters. Next: Clear the filters to see every issue.' : DI_EMPTY[id];
      return card(name, note, ...(rows.length && std ? diGroups(rows, id) : [null]), rows.length ? (std ? null : diTable(rows, id)) : el('p', {class: 'note', text: empty}), id === 'V4' ? diKept() : null);
    }));
  }
  out.append(diGenBar(all, 'bottom'));
  out.append(el('p', {class: 'note', text: 'Tap an issue to open it. Within a section the largest impact comes first, then "size not known"; Likely wrong (●) before Worth a look (◐); the other marks: … a solution given, ! still found after its prompt, ↺ covered by a correction, ○ Known, ✓ resolved. The standing sections are grouped by cause, the check that finds them: tap a cause for its issues. The count on the Data issues button is the new issues of this day only.'}));
  return out;
}

// ================================================================ Round D3 push 3: the solution box, Known and Generate prompt (Divyam,
// 29 Nov 2026; design 2026-11-29_data-issues-design.md, sections 5 and 6). Owner only: every note goes through data_issue_note()
// (0021: the owner only, one row added, never changed), so a solution typed on the phone is there on the laptop. Nothing here
// changes the plant's data: a solution is put into effect by a Claude session from the generated prompt, and the next Daily run
// marks what it fixed. The prompt comes from issues_calc.js (isPrompt), built by code, no model call.
const DIDRAFT = new Map();     // the box's text per issue, while the page is open
const DIKNOWN = new Map();     // the Known form per issue {kind, reason}, while the page is open
const DIUNTICK = new Set();    // issues unticked for the next prompt, while the page is open
const DIMSG = new Map();       // the last save's result per issue (or 'gen')
let DIBUSY = false;
const DI_KNOWN_KINDS = [['not_error', 'Known: not an error (the entry is right; the rule was too tight)'], ['cannot_fix', 'Known: wrong, cannot be fixed (the data doubt stays)'],
  ['always', 'Known for this entry always (switch the check off for this entry)']];
// One note, then the list read again; the result is said under the controls
async function diNote(key, args, okText) {
  if (DIBUSY) return;
  DIBUSY = true; DIMSG.set(key, {cls: 'meta', text: 'Saving…'}); render();
  try {
    const c = await sbClient();
    const {error} = await c.rpc('data_issue_note', Object.assign({p_key: null, p_kind: null, p_body: null, p_known_kind: null, p_batch: null, p_keys: null}, args));
    if (error) throw sbFail(error);
    await issuesLoad();
    DIMSG.set(key, {cls: 'note ok', text: okText});
    return true;
  } catch (e) { DIMSG.set(key, {cls: 'err', text: saveFail(e, 'save it', 'the button')}); return false; }
  finally { DIBUSY = false; render(); }
}
const diMsg = (key) => { const m = DIMSG.get(key); return m ? el('p', {class: m.cls, role: 'status', text: m.text}) : null; };
// The Known form: the kind and a one-line reason
function diKnownForm(r) {
  const f = DIKNOWN.get(r.key) || {kind: 'not_error', reason: ''};
  const kind = el('select', {'aria-label': 'Which kind of Known'}, ...DI_KNOWN_KINDS.map(([v, t]) => el('option', {value: v, text: t, selected: f.kind === v ? true : null})));
  kind.addEventListener('change', () => { f.kind = kind.value; DIKNOWN.set(r.key, f); });
  const why = el('input', {type: 'text', maxlength: String(IS_REASON_MAX), value: f.reason, placeholder: 'Why, in one line', 'aria-label': 'Why it is Known, in one line'});
  why.addEventListener('input', () => { f.reason = why.value; DIKNOWN.set(r.key, f); });
  const go = el('button', {type: 'button', class: 'ghost', text: 'Mark Known', disabled: DIBUSY ? true : null, onclick: () => {
    const t = why.value.trim(); f.reason = why.value; DIKNOWN.set(r.key, f);
    if (!t) { DIMSG.set(r.key, {cls: 'err', text: 'Known needs a one-line reason. Next: type why, then Mark Known.'}); render(); return; }
    const a = f.kind === 'always' ? {p_key: r.key, p_kind: 'known_always', p_body: t} : {p_key: r.key, p_kind: 'known', p_body: t, p_known_kind: f.kind};
    diNote(r.key, a, f.kind === 'always' ? 'Saved: the check is switched off for this entry; it is listed under Known. Next: nothing more to do.' : 'Saved: marked Known; it is listed under Known. Next: nothing more to do.').then((ok) => { if (ok) DIKNOWN.delete(r.key); });
  }});
  return el('div', {class: 'diknown'}, el('label', {class: 'note', text: 'Or mark it Known, so the sweep does not raise it again. Next: pick the kind, type why, then Mark Known.'}), el('div', {class: 'dirowf'}, kind), el('div', {class: 'dirowf'}, why, go));
}
// The controls under an issue's card, by its section
function diControls(r) {
  const box = el('div', {class: 'disol'}, el('h4', {text: 'Your solution'}));
  const n = r.notes || {};
  if (r.sec === 'V7' || r.sec === 'V5') return null;   // resolved, or covered by a correction: nothing to type
  if (!fxIsAdmin()) {   // N chain N4: the Owner role reads the solutions given, and types, marks and generates nothing
    const given = r.sec === 'V4' ? (n.sols || []).filter((x) => !r.reopened_at || Date.parse(x.at) > Date.parse(r.reopened_at)) : [];
    return given.length ? el('div', {class: 'disol'}, el('h4', {text: 'Solution given'}), el('ul', {class: 'bralso'}, ...given.map((x) => el('li', {}, el('span', {class: 'note', text: `${diWhen(x.at)}: `}), diTyped(`“${x.body}”`))))) : null;
  }
  if (r.sec === 'V6') {
    const off = r.kgroup === 'off';
    box.append(el('p', {class: 'note', text: off ? 'The check is off for this entry. Next: switch it back on if the entry should be checked again.' : 'Marked Known. Next: undo it if it should be open again.'}),
      el('div', {class: 'dirowf'}, el('button', {type: 'button', class: 'ghost', text: off ? 'Switch the check back on' : 'Undo Known', disabled: DIBUSY ? true : null,
        onclick: () => diNote(r.key, off ? {p_key: r.key, p_kind: 'reopen', p_body: 'Check switched back on'} : {p_key: r.key, p_kind: 'undo', p_body: 'Known undone'}, off ? 'Saved: the check is on again for this entry. Next: the next Daily run checks it again.' : 'Saved: Known undone; it is open again. Next: type a solution, or leave it open.')})),
      diMsg(r.key));
    return box;
  }
  // what he has given so far (V4), each with its time
  const given = (n.sols || []).filter((x) => !r.reopened_at || Date.parse(x.at) > Date.parse(r.reopened_at));
  if (r.sec === 'V4' && given.length) box.append(el('ul', {class: 'bralso'}, ...given.map((x) => el('li', {}, el('span', {class: 'note', text: `${diWhen(x.at)}: `}), diTyped(`“${x.body}”`)))));
  if (r.sec === 'V4' && (r.unsent || []).length) {
    const tick = el('input', {type: 'checkbox', id: 'ditk-' + r.key.replace(/[^A-Za-z0-9]+/g, '-'), checked: DIUNTICK.has(r.key) ? null : true});
    tick.addEventListener('change', () => { if (tick.checked) DIUNTICK.delete(r.key); else DIUNTICK.add(r.key); render(); });
    box.append(el('p', {class: 'dirowf'}, tick, el('label', {for: tick.id, text: 'In the next prompt'})));
  }
  // the box and its quick picks
  const ta = el('textarea', {rows: '3', maxlength: String(IS_SOL_MAX), 'aria-label': 'Your solution for this issue', placeholder: r.sec === 'V4' ? 'Add to or replace the solution above' : 'Type the solution, or pick one below'});
  ta.value = DIDRAFT.get(r.key) || '';
  const left = el('span', {class: 'note', text: `${ta.value.length} of ${IS_SOL_MAX}`});
  ta.addEventListener('input', () => { DIDRAFT.set(r.key, ta.value); left.textContent = `${ta.value.length} of ${IS_SOL_MAX}`; });
  const picks = el('div', {class: 'dipicks', role: 'group', 'aria-label': 'Quick picks'}, ...IS_PICKS.map((p) => el('button', {type: 'button', class: 'chip', text: isPickText(p, r), onclick: () => {
    if (p.known) { DIKNOWN.set(r.key, Object.assign({kind: 'not_error', reason: ''}, DIKNOWN.get(r.key), {reason: (DIKNOWN.get(r.key) || {}).reason || 'Leave as is'}));
      DIMSG.set(r.key, {cls: 'note', text: 'Leave as is: the Known form below is filled in. Next: check its kind and reason, then Mark Known.'}); render(); return; }
    DIDRAFT.set(r.key, isPickText(p, r)); render();
  }})));
  const save = el('button', {type: 'button', class: 'primary', text: 'Save solution', disabled: DIBUSY ? true : null, onclick: () => {
    const t = (DIDRAFT.get(r.key) || '').trim();
    if (!t) { DIMSG.set(r.key, {cls: 'err', text: 'The box is empty. Next: type the solution or pick one, then Save solution.'}); render(); return; }
    if (/___|\(…\)|\(date\)/.test(t)) { DIMSG.set(r.key, {cls: 'err', text: 'The box still has a blank (___, (…) or (date)). Next: fill it in, then Save solution.'}); render(); return; }
    diNote(r.key, {p_key: r.key, p_kind: 'solution', p_body: t}, 'Saved: it waits under Solution given, waiting for the fix. Next: Generate prompt.').then((ok) => { if (ok) DIDRAFT.delete(r.key); });
  }});
  box.append(picks, ta, el('div', {class: 'dirowf'}, save, left,
    r.sec === 'V4' ? el('button', {type: 'button', class: 'ghost', text: given.length > 1 ? 'Withdraw the solutions' : 'Withdraw the solution', disabled: DIBUSY ? true : null,
      onclick: () => diNote(r.key, {p_key: r.key, p_kind: 'undo', p_body: 'Solution withdrawn'}, 'Saved: withdrawn; the issue is open again. Next: type another solution, or leave it open.')}) : null),
    diMsg(r.key), diKnownForm(r));
  return box;
}
// The bar: "n solutions ready · Generate prompt" (top of the view; on a phone it sticks to the bottom)
function diGenBar(V, where) {
  const ready = (V.ready || []), on = ready.filter((k) => !DIUNTICK.has(k));
  if (!ready.length || !fxIsAdmin()) return document.createDocumentFragment();   // nothing ready, or the Owner role (N4): no bar
  return el('div', {class: 'digen ' + where, role: 'region', 'aria-label': 'Generate prompt'},
    el('span', {text: `${on.length} solution${on.length === 1 ? '' : 's'} ready${ready.length > on.length ? ` (${ready.length - on.length} unticked)` : ''}`}),
    el('button', {type: 'button', class: 'primary', text: 'Generate prompt', disabled: on.length && !DIBUSY ? null : true, onclick: () => diGenerate(on)}),
    diMsg('gen'));
}
// Generate: the prompt(s) for the ticked issues, kept as batches (one note each), then shown with Copy
async function diGenerate(keys) {
  if (DIBUSY || !keys.length) return;
  const day = new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Kolkata'});
  const P = isPrompt(ISSUES.rows || [], ISSUES.notes, keys, {day, seq: isPromptSeq(ISSUES.notes, day), fig: diFig});
  if (!P.length) { DIMSG.set('gen', {cls: 'err', text: 'No ticked issue has a solution to send. Next: type a solution on an issue, then Generate prompt.'}); render(); return; }
  DIBUSY = true; let err = ''; const kept = [];
  try {
    const c = await sbClient();
    for (const p of P) { const {error} = await c.rpc('data_issue_note', {p_key: null, p_kind: 'prompt', p_body: null, p_known_kind: null, p_batch: p.batch, p_keys: p.keys}); if (error) throw sbFail(error); kept.push(p); }
  } catch (e) { err = saveFail(e, 'keep the prompt', 'Generate prompt'); }
  try { await issuesLoad(); } catch (e) { /* issuesLoad keeps its own error for the view */ }
  DIBUSY = false;
  // only the prompts that were kept are shown: one that was not kept is not marked as sent, so it stays ready
  if (err) DIMSG.set('gen', {cls: 'err', text: kept.length ? `${kept.map((p) => p.batch).join(' and ')} kept; the rest not: ${err}` : err});
  else DIMSG.delete('gen');
  DIUNTICK.clear(); render();
  if (kept.length) diSheet(kept, err && kept.length < P.length ? `Only ${kept.length} of ${P.length} prompts were kept; the rest stay ready on the view. Next: press Generate prompt again for them.` : '');
}
// The kept prompts, under Solution given, waiting for the fix: each can be copied again
function diKept() {
  const B = isBatches(ISSUES.notes).slice(0, 8);
  if (!B.length) return null;
  return el('div', {class: 'dikept'}, el('h4', {class: 'dih', text: 'Prompts generated'}),
    el('ul', {class: 'bralso'}, ...B.map((b) => el('li', {}, el('b', {text: b.batch}), el('span', {class: 'note', text: ` · ${diWhen(b.at)} · ${b.keys.length} issue${b.keys.length === 1 ? '' : 's'} `}),
      !fxIsAdmin() ? null : el('button', {type: 'button', class: 'link', text: 'Copy again', onclick: () => {   // N4: the prompts are the Admin's to send
        const P = isPrompt(ISSUES.rows || [], ISSUES.notes, b.keys, {batch: b.batch, upTo: b.id, fig: diFig});
        const gone = b.keys.filter((k) => !(ISSUES.rows || []).some((r) => r.key === k)).length;
        if (!P.length) { DIMSG.set('kept', {cls: 'note', text: `Nothing to copy for ${b.batch}: its issues are no longer listed (resolved over ${IS_RESOLVED_DAYS} days ago). Next: nothing more to do.`}); render(); return; }
        DIMSG.delete('kept');
        diSheet(P, gone ? `${gone} of its issues ${gone === 1 ? 'is' : 'are'} no longer listed (resolved over ${IS_RESOLVED_DAYS} days ago), so ${gone === 1 ? 'it is' : 'they are'} left out. Next: copy the rest.` : '', true);
      }}))), diMsg('kept')));
}
// The sheet: each prompt with Copy (no model call; paste it into a new chat in the CFM analysis project)
let DISHEET = null;
function diSheet(P, err, info) {
  if (!DISHEET) { DISHEET = el('dialog', {class: 'wks diprompt', 'aria-labelledby': 'dip-t'}); document.body.append(DISHEET); }
  const close = el('button', {type: 'button', class: 'ghost', text: 'Close', onclick: () => DISHEET.close()});
  DISHEET.replaceChildren(el('div', {class: 'wkhead'}, el('h2', {id: 'dip-t', text: P.length > 1 ? `${P.length} prompts` : P.length ? `Prompt ${P[0].batch}` : 'Prompt'}), close),
    el('div', {class: 'wke'},
      err ? el('p', {class: info ? 'note' : 'err', text: err}) : null,
      el('p', {class: 'note', text: 'It approves nothing in advance: the session asks before each write, and the next Daily run marks what was fixed. It is kept under Solution given, waiting for the fix, with Copy again. Next: tap Copy and paste it into a new chat in the CFM analysis project.'}),
      ...P.map((p) => {
        const ta = el('textarea', {readonly: true, rows: '14', class: 'diptext', 'aria-label': `Prompt ${p.batch}`}); ta.value = p.text;
        const said = el('span', {class: 'note', role: 'status'});
        const copy = el('button', {type: 'button', class: 'primary', text: P.length > 1 ? `Copy ${p.batch}` : 'Copy', onclick: () => {
          const done = () => { said.textContent = 'Copied.'; };
          const fall = () => { ta.focus(); ta.select(); let okc = false; try { okc = document.execCommand('copy'); } catch (e) { okc = false; } said.textContent = okc ? 'Copied.' : 'Could not copy. Next: the text is selected; copy it with your device\'s Copy.'; };
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(p.text).then(done, fall); else fall();
        }});
        return el('div', {class: 'dipone'}, P.length > 1 ? el('h4', {text: `${p.batch}: ${p.keys.length} issue${p.keys.length === 1 ? '' : 's'} (${p.routes.join(', ')})`}) : null, ta, el('div', {class: 'dirowf'}, copy, said));
      })));
  if (!DISHEET.open) openDlg(DISHEET);
}
// The search (nav.js): the view's sections are places on the Daily Brief tab; picking one switches to Data issues first
const DI_SEARCH = () => typeof fxIsOwner === 'function' && fxIsOwner() ? IS_SECTIONS.filter(([id]) => id !== 'V8').map(([, name]) => name).concat(FC_PARTS.map((p) => p[1])) : [];
function diSearchView(name) {
  // Also noted and Not covered are on the brief; N3: the comparison's two parts open the Fabric comparison view
  const want = IS_SECTIONS.some(([, n]) => n === name) ? 'issues' : FC_PARTS.some((p) => p[1] === name) ? 'cmp' : 'brief';
  if (!NP_MENU && BRVIEW !== want) { BRVIEW = want; if (TAB === 'brief') render(); }
}

// ================================================================ N chain N3: the Fabric comparison view (Divyam, 5 Dec 2026; plan
// 2026-12-05_n-chain-plan.md section 7). Owner only, as the tab (0008: fm_settings is the owner's to read). Where the fabric
// database app and this app disagree, as at Monday: part A against this app's copy of the masters, part B against the plant
// data. The sync builds it at the first fabric read of each week (pipeline/fabric_masters.py weekly_compare) and keeps it in
// fm_settings 'weekly_compare' as {current, previous}; every line, count and value here is the stored one (no arithmetic).
const FC_NONE = () => ({snap: null, paused: false, imported: null, err: '', at: 0});
let FCMP = FC_NONE();
const FC_PARTS = [['a', 'Fabric app against the masters', ['A1', 'A2', 'A3']], ['b', 'Fabric app and masters against the plant data', ['B1', 'B2', 'B3', 'B4', 'B5']]];
const FC_SECS = {A1: 'In the fabric app, not in the masters (or cannot be read)', A2: 'In the masters, gone from the fabric app', A3: 'Fields that differ',
  B1: 'Ran in the last 7 days with no fabric link', B2: 'Picks per inch against the costing file\'s PICK', B3: 'Warp or weft shortage blank or outside 0–15%',
  B4: 'Linked to a retired or gone fabric', B5: 'Linked fabric carries none of the group\'s style-name codes'};
const FC_GO = {links: ['Head-group links', '#links'], approvals: ['Approvals', '#approvals'], masters: ['Fabric masters', '#masters'], fabric: ['Fabric health', '#fabric'],
  actions: ['Guessed links on Actions', '#actions']};   // B chain GL2: a head group priced on a guessed link (B1)
async function fcmpLoad() {
  if (!fxIsOwner()) { FCMP = FC_NONE(); return; }
  try {
    const [set, imp] = await Promise.all([sbRows('fm_settings', (q) => q.select('key, value, set_at').in('key', ['weekly_compare', 'sync_paused'])),
      sbRows('fm_imports', (q) => q.select('id').limit(1))]);
    const v = (k) => (set.find((r) => r.key === k) || {}).value;
    const w = v('weekly_compare');
    FCMP = {snap: w && typeof w === 'object' && w.current ? w.current : null, paused: v('sync_paused') === true, imported: imp.length > 0, err: '', at: Date.now()};
  } catch (e) { FCMP = {snap: null, paused: false, imported: null, err: sbErr(e), at: Date.now()}; }
}
// a stored day (YYYY-MM-DD) or time (ISO) in words, IST
const fcDay = (d, year) => d ? new Date(String(d).slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-GB', Object.assign({weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC'}, year ? {year: 'numeric'} : {})).replace(',', '') : '—';
const fcAt = (iso) => { const t = iso ? new Date(iso) : null; return t && !isNaN(t) ? t.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata'}) + ' ' + t.toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata'}) + ' IST' : '—'; };
function fcNext(x) {
  const g = FC_GO[x.go], can = !g || typeof tabAllowed !== 'function' || tabAllowed(g[1].slice(1));   // N4: the Owner role cannot open Links, Approvals or Masters
  return el('div', {class: 'fcnext'}, `Next: ${x.next}`, g ? ' · ' : null, g ? (can ? el('a', {href: g[1], text: `${g[0]} ›`}) : el('span', {class: 'note', text: `Divyam does this on ${g[0]}.`})) : el('span', {class: 'note', text: ' (in the fabric app)'}));
}
function fcLine(x) {
  return el('li', {class: 'fcline'}, el('span', {class: 'fcwhat', text: x.what}), ' ', x.new ? el('span', {class: 'pill info', text: 'new this week'}) : null,
    el('div', {class: 'note', text: [`since the week of ${dfmt(x.since)}`, x.first ? `first seen ${dfmt(x.first)}` : null, x.state || null].filter(Boolean).join(' · ')}), fcNext(x));
}
function fcPart(P, [k, name, secs]) {
  const lines = P[k] || [], n = P.n || {}, cl = P.cleared;
  const body = [], notes = k === 'b' ? P.notes || [] : [];
  // a check that could not look is said first, so an empty part never reads as clear when part of it did not run
  for (const t of notes) body.push(el('p', {class: 'note brwait', text: t}));
  if (!lines.length) body.push(el('p', {class: 'note', text: notes.length ? 'No line from the checks that could run; the note above names what could not be checked, so this part is not clear. Next: see the note above.' : 'Nothing differs this week. Next: nothing to do.'}));
  for (const sc of secs) {
    const xs = lines.filter((x) => x.sec === sc);
    if (!xs.length) continue;
    body.push(el('h4', {class: 'dih', text: `${sc} · ${FC_SECS[sc]} (${n[sc]})`}), el('ul', {class: 'bralso fclist'}, ...xs.map(fcLine)));
  }
  if (k === 'b') {
    body.push(el('p', {class: 'note', text: 'Not checked: a fabric\'s reed space against the loom width it is linked on (the rule is Divyam\'s to decide).'}));
  }
  body.push(el('p', {class: 'note', text: cl ? `Cleared since last week: ${cl[k]}` : 'Cleared since last week: — (the first comparison; next week shows what cleared)'}));
  return el('details', {class: 'card collapsible fcpart', open: true}, el('summary', {}, el('h3', {text: name}), el('span', {class: 'note', text: `${n[k]} line${n[k] === 1 ? '' : 's'}${notes.length ? ' · not all checked' : ''}`})), ...body);
}
function pageFabricCompare() {
  const out = el('div', {class: 'fcview'});
  if (FCMP.err) { out.append(el('p', {class: 'err', text: `Could not read the fabric comparison: ${FCMP.err}. Next: press Refresh (the round-arrow icon).`})); return out; }
  if (!FCMP.at) { out.append(el('div', {class: 'loading', text: 'Loading the fabric comparison…'})); return out; }
  const P = FCMP.snap;
  out.append(el('p', {class: 'lead brmeta', text: P ? `Week of ${fcDay(P.week_of, true)} · built ${fcAt(P.built_at)} · next revision ${fcDay(P.next_rev)}` : 'Where the fabric app and this app disagree, revised every Monday.'}));
  if (FCMP.imported === false) { out.append(el('p', {class: 'note brwait'}, 'The first import into the fabric masters is not accepted yet, so there is nothing to compare. Next: ', fxIsAdmin() ? 'review and accept it on ' : 'Divyam reviews and accepts it on Fabric masters.', fxIsAdmin() ? el('a', {href: '#masters', text: 'Fabric masters ›'}) : null)); return out; }
  if (FCMP.paused) out.append(el('p', {class: 'note brwait'}, `The fabric sync is paused, so this comparison is not revised${P ? ' (the one below is the last built)' : ''}. Next: ${typeof isOwnerRole === 'function' && isOwnerRole() ? 'tell Divyam, who resumes it on Fabric masters.' : 'resume the sync on '}`,
    typeof isOwnerRole === 'function' && isOwnerRole() ? null : el('a', {href: '#masters', text: 'Fabric masters ›'})));   // N4 review: the switch is on Fabric masters
  if (!P) { if (!FCMP.paused) out.append(el('p', {class: 'note brwait', text: 'No comparison yet: the first one lands with the next fabric read (after the first Daily run from 09:00 IST, and the first from 15:00 IST). Next: check back after it.'})); return out; }
  out.append(el('p', {class: 'note', text: 'Part A: the fabric app against this app\'s copy of the masters. Part B: the fabric app and the masters against the plant data. Each line says what differs, since which week, and its next step; "new this week" marks a line that was not there last week.'}));
  for (const part of FC_PARTS) out.append(fcPart(P, part));
  return out;
}
