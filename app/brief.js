// W2 Looms · app/brief.js — The Daily Brief tab (Round D1, Divyam 29 Nov 2026; design 2026-11-29_daily-brief-design.md,
// section 2). Owner only (fxIsOwner(), and the database: 0020 daily_briefs is the owner's to read). It draws the brief the
// Brief load Action stored for the day on the date chip: the bottom line, the scoreboard (ten tiles worked by code), the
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
  if (!fxIsOwner()) { BRIEFS = {rows: null, err: '', at: 0}; return; }
  try {
    const rows = await sbRows('daily_briefs', (q) => q.select('day, version, written_at, model, covers, brief, board, evidence, not_covered, withdrawn').order('day', {ascending: false}).order('version', {ascending: false}).limit(90));
    // newest day first, then its newest version
    BRIEFS = {rows: (rows || []).slice().sort((a, b) => String(b.day).localeCompare(String(a.day)) || b.version - a.version), err: '', at: Date.now()};
  } catch (e) { BRIEFS = {rows: null, err: sbErr(e), at: Date.now()}; }
}
// The versions stored for a day, newest first
const briefRows = (day) => (BRIEFS.rows || []).filter((r) => String(r.day).slice(0, 10) === day);
// The version shown for a day: the newest (a withdrawn one is shown as withdrawn, with its reason)
const briefFor = (day) => briefRows(day)[0] || null;
// The owner's opening tab: the brief when the latest day has one (else Actions, as before), on a fresh open only
function briefOpening() {
  if (BR_OPEN_USED) return null;
  BR_OPEN_USED = true;
  const r = BR_OPEN_DEF && fxIsOwner() && LATEST ? briefFor(LATEST.latest) : null;
  return r && !r.withdrawn ? 'brief' : null;
}

// ---- A claim printed in its own format (the unit from its evidence, as it was stored)
const BR_ORD = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
function brNum(v, unit, dp, signed) {
  if (!ok(v)) return '—';
  const s = signed ? (v > 0 ? '+' : v < 0 ? '−' : '±') : (v < 0 ? '−' : ''), a = Math.abs(v);
  if (String(unit).startsWith('₹')) { const r = Math.round(a); return s + '₹' + r.toLocaleString('en-IN') + (unit === '₹ a day' ? '' : unit.slice(1)); }
  const n = a.toLocaleString('en-IN', {minimumFractionDigits: dp, maximumFractionDigits: dp});
  const u = String(unit).split(' (')[0];
  return s + n + (u.startsWith('%') ? '%' : u ? ' ' + u : '');
}
// One day's unit drops "a day"; a window keeps it
const brUnit = (u, c) => c.from === c.to && !/a loom a day$/.test(u || '') ? String(u || '').replace(/ a day$/, '') : String(u || '');
function brClaim(c, ev) {
  if (!c) return '—';
  const u = brUnit((ev && ev.unit) || '', c), dp = ev && ok(ev.dp) ? ev.dp : 2, v = c.value;
  switch (c.stat) {
    case 'value': case 'highest': case 'lowest': case 'total': return brNum(v, c.stat === 'total' ? u.replace(/ a day$/, '') : u, dp);
    case 'change': case 'mix': case 'rate': return brNum(v, u, dp, true);
    case 'pct_change': return brNum(v, '%', 1, true);
    case 'slope': return brNum(v, u.replace(/ a day$/, ''), dp + 1, true) + ' a day';
    case 'share': return brNum(v, '%', 1);
    case 'streak': return `${v} day${v === 1 ? '' : 's'}`;
    case 'days': return String(v);
    case 'rank': return BR_ORD(v);
  }
  return brNum(v, u, dp);
}
// A sentence with its claims filled in (and events by their short name); plain text only, never HTML from the brief
function brText(t, B, E) {
  const claims = (B && B.claims) || {}, out = el('span', {class: 'brtext'});
  for (const part of String(t || '').split(/(\{c\w+\}|\{e\d+\})/)) {
    const m = part.match(/^\{(c\w+)\}$/);
    if (m) { out.append(el('b', {class: 'brv', text: brClaim(claims[m[1]], (E || {})[m[1]])})); continue; }
    if (/^\{e\d+\}$/.test(part)) continue;   // an event backs a sentence; its words are in the sentence
    if (part) out.append(document.createTextNode(part));
  }
  return out;
}
// "Based on: 14 days, 12 with a figure" from the evidence of a finding's claims (the widest window)
function brBased(f, E) {
  const ev = (f.claims || []).map((c) => (E || {})[c]).filter((e) => e && e.base);
  if (!ev.length) return null;
  const w = ev.reduce((a, e) => (e.base.of || 0) > (a.base.of || 0) ? e : a);
  return `Based on: ${w.base.of} day${w.base.of === 1 ? '' : 's'}${w.base.n !== w.base.of ? `, ${w.base.n} with a figure` : ''}`;
}

// ---- The evidence chart: the claim's daily values with its window in colour (the days before it grey), or the five
// levels of its kind with its own bar marked
function brChart(f, B, E) {
  const ch = f.chart, ev = ch && (E || {})[ch.claim];
  if (!ev) return null;
  // the axis and bar labels carry the amount only (₹ or % where it is one); the unit is in the chart's name
  const u = String(ev.unit || ''), fmt = (v) => brNum(v, u.startsWith('₹') ? '₹' : u.startsWith('%') ? '%' : '', ev.dp);
  if (ch.kind === 'bars' && ev.bars && ev.bars.length) {
    const neg = ev.bars.some((b) => b.v < 0);
    const rows = ev.bars.map((b) => ({label: b.name, v: b.v, val: b.v, text: fmt(b.v), title: `${b.name}: ${fmt(b.v)}`, color: b.lv === ev.lv ? 'var(--c1)' : 'var(--muted)'}));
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
  return el('div', {class: 'brchart'}, lineChart({id: 'brief:' + (B.day || '') + ':' + f.id, dates, series, fmt, aria: ev.name + ', ' + bcLvName(ev.lv), noread: true, breaks: true}));
}

// ---- Open: a link is a visit, not a setting (Divyam, 29 Nov 2026; design section 3). It opens its place with the filters
// the link carries (width, the card's period, the reference, the view, the Sorting basis), on Actual, unfolds the card and
// outlines the key row, and saves none of it: the choices kept for the email or the device stay as they were. The page's
// own in-memory choices are set for the visit and put back when it ends (leaving the tab, Clear, Back to the brief, or a
// control the person changes on the page, whose own choice is then saved as usual). VISIT.qp, .sort and the card's fold
// are read through qPer, sortGet and foldShut; bSync keeps Actual while a visit lasts.
let VISIT = null;
const brSnap = () => ({W, ACTOPEN, QHM, QREF, CMODE, EMODE, WQV, FXRQV, TCFPER, FXBEPER, CDATE, RNG: {...RNG}, CPG: {...CPG}, LPG: {...LPG}, GAPV: {...GAPV}, FXSP: {...FXSP}, BVIEW: {...BVIEW}});
const brPut = (o, v) => { for (const k of Object.keys(o)) delete o[k]; Object.assign(o, v); };
function brRestore(x) {
  W = x.W; ACTOPEN = x.ACTOPEN; QHM = x.QHM; QREF = x.QREF; CMODE = x.CMODE; EMODE = x.EMODE; WQV = x.WQV; FXRQV = x.FXRQV; TCFPER = x.TCFPER; FXBEPER = x.FXBEPER; CDATE = x.CDATE;
  brPut(RNG, x.RNG); brPut(CPG, x.CPG); brPut(LPG, x.LPG); brPut(GAPV, x.GAPV); brPut(FXSP, x.FXSP); brPut(BVIEW, x.BVIEW);
}
// End the visit: the page's own choices come back; redraw unless a handler is about to (a control the person changed)
function brVisitEnd(draw) {
  if (!VISIT) return;
  const v = VISIT; VISIT = null; brRestore(v.snap);
  if (typeof bSync === 'function') bSync();
  if (draw) render();
}
const BR_REF = {Benchmark: 'bm', Best: 'best', Target: 'tgt'};
function brOpen(k) {
  const pl = BRIEF_PLACES.find((x) => x.id === (k && k.place));
  if (!pl) return;
  brVisitEnd(false);
  const snap = brSnap(), bits = [], o = {place: pl.id, tab: pl.tab, card: pl.card, cards: [pl.card, ...(pl.alt || [])], k, snap, bits, qp: null, sort: null, first: true};
  if (pl.open) ACTOPEN = pl.open;
  if (pl.tab === 'costing' || pl.tab === 'actions') CDATE = D.latest;   // the brief's own day (the date chip's: the brief shown is D.latest's)
  if (k.width != null && pl.width) { W = String(k.width); bits.push(W === 'all' ? 'both widths' : W + ' cm'); }
  if (k.from && k.to && (pl.period || pl.qperiod)) {
    const one = k.from === k.to, last = one && k.to === D.latest;
    if (!last || pl.id !== 'q-grid' && pl.id !== 'q-cur') { RNG.from = k.from; RNG.to = k.to; }
    const per = {'act-fold': () => { TCFPER = 'range'; }, 'act-be': () => { FXBEPER = 'range'; }, cpp: () => { CPG.cpp = 'range'; }, 'press-floor': () => { LPG.pfloor = 'range'; },
      'real-trend': () => { FXSP.trend = 'range'; }, 'real-by': () => { FXSP.by = last ? 'day' : 'range'; }, 'real-width': () => { FXSP.width = 'range'; },
      'q-grid': () => { o.qp = last ? 'day' : 'range'; }, 'q-cur': () => { o.qp = last ? 'day' : 'range'; }}[pl.id];
    if (per) { per(); bits.push(one ? dfmt(k.from) : `${dfmt(k.from)} – ${dfmt(k.to)}`); }
  }
  if (k.ref && BR_REF[k.ref]) {
    const m = BR_REF[k.ref], set = {'q-grid': () => { QHM = m; }, 'q-cur': () => { QREF = m; }, 'cfm-cmp': () => { CMODE = m; }, 'erpm-cmp': () => { EMODE = m; }}[pl.id];
    if (set) { set(); bits.push('against the ' + k.ref.toLowerCase()); }
  }
  // the outline needs its row on the card: a head group on the loom-or-head-group charts and By loom
  const hl = k.hl && k.hl.key != null ? k.hl : null, byHg = (id) => { BVIEW[id] = hl && hl.kind === 'hg' ? 'hg' : 'loom'; };
  if (pl.id === 'cfm-cmp') byHg('cfm'); if (pl.id === 'erpm-cmp') byHg('erpm'); if (pl.id === 'real-by' && hl) byHg('fx-by');
  if (k.view) {
    const v = k.view, set = {'act-real': () => { FXRQV = v === 'Pie' ? 'pie' : 'bars'; }, 'warp-q': () => { WQV = v === 'Rate' ? 'rate' : 'n'; }, 'real-by': () => { BVIEW['fx-by'] = v === 'By head group' ? 'hg' : 'loom'; },
      'cfm-cmp': () => { GAPV['cfm-' + (bv('cfm') === 'hg' ? 'hg' : 'loom')] = v === 'Gap' ? 'gap' : 'bars'; }, 'erpm-cmp': () => { GAPV['erpm-' + (bv('erpm') === 'hg' ? 'hg' : 'loom')] = v === 'Gap' ? 'gap' : 'bars'; }}[pl.id];
    if (set) { set(); bits.push(v); }
  }
  if (k.sort && pl.sort) { o.sort = {basis: String(k.sort.basis), d: k.sort.desc === false ? 'a' : 'd'}; bits.push(`sorted by ${k.sort.basis}`); }
  if (hl) bits.push(`${hl.kind === 'loom' ? 'loom ' + hl.key : hl.kind === 'day' ? dfmt(hl.key) : hl.key} outlined`);
  if (typeof prefGet === 'function' && prefGet('basis') === 'plant' && !isPlant()) bits.push('costs on Actual, as the brief (your Plant file choice is kept)');
  VISIT = o;
  if (TAB === pl.tab) render(); else setTab(pl.tab);
}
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
  if (hl.kind === 'hg') { const m = [...c.querySelectorAll('[data-hg]')].find((x) => brNorm(x.dataset.hg) === want); if (m) return m.closest('tr') || m; }
  const tr = [...c.querySelectorAll('tbody > tr')].find((r) => r.children[0] && okText(r.children[0].textContent));
  if (tr) return tr;
  return [...c.querySelectorAll('svg text')].find((t) => okText(t.textContent)) || null;
}
// After each redraw while a visit lasts: the visited card open (never saved), its line, the key row outlined; the first
// draw scrolls to it
function brVisitPaint() {
  if (!VISIT) return;
  if (TAB !== VISIT.tab) { brVisitEnd(false); return; }
  const h = brHead(VISIT.cards), c = h && h.closest('.card');
  if (!c) { if (VISIT.first && Date.now() - (VISIT.at || (VISIT.at = Date.now())) < 8000) setTimeout(() => { if (VISIT) brVisitPaint(); }, 300); return; }
  c.classList.remove('shut');
  const old = c.querySelector(':scope > .brvisit'); if (old) old.remove();
  const hl = VISIT.k.hl && VISIT.k.hl.key != null ? VISIT.k.hl : null, hit = hl ? brFindKey(c, hl) : null;
  if (hit) { hit.classList.add('brhl'); if (hit.classList.contains('cut')) hit.classList.remove('cut'); }
  const what = hl ? (hl.kind === 'loom' ? 'loom ' + hl.key : hl.kind === 'day' ? dfmt(String(hl.key)) : String(hl.key)) : '';
  const miss = hl && !hit ? ` · ${what} is not on this card for this period. Next: change the card's period or width, or the date chip at the top of the page` : '';
  const line = el('div', {class: 'brvisit', role: 'status'},
    el('span', {}, 'Opened from the Daily Brief', VISIT.bits.length ? ': ' + VISIT.bits.join(' · ') : '', miss),
    el('span', {class: 'brvbtns'}, el('button', {type: 'button', class: 'link', text: 'Back to the brief', onclick: () => { brVisitEnd(false); setTab('brief'); }}),
      el('button', {type: 'button', class: 'link', text: 'Clear', onclick: () => brVisitEnd(true)})));
  const head = c.querySelector(':scope > .cardhead');
  if (head) head.after(line); else c.prepend(line);
  if (VISIT.first) { VISIT.first = false; (hit && hit.scrollIntoView ? hit : c).scrollIntoView({behavior: 'auto', block: hit ? 'center' : 'start'}); }
}
// A control the person changes while a visit lasts (a period, view, reference, sort, width or date): the visit ends first,
// so the person's own choice is saved over their own earlier choices, never over the visit's
function brVisitGuard(ev) {
  if (!VISIT || !ev.target || !ev.target.closest) return;
  const c = ev.target.closest('.seg button, .segmented button, .perbar button, .sortbar input, .sortbar button, .trsugg button, .rngin, select, .gapsw button');
  // folding the visited card by its heading is the person's own choice too: the visit ends first, so the fold is theirs
  const fold = ev.type === 'click' && ev.target.closest('.cardhead') && !ev.target.closest('button, a') ? ev.target.closest('.cardhead').querySelector('h3') : null;
  if ((c && !c.closest('.brvisit')) || (fold && brIsVisited(fold))) brVisitEnd(false);
}
document.addEventListener('click', brVisitGuard, true);
document.addEventListener('change', brVisitGuard, true);
const brLinkText = (k) => { const pl = BRIEF_PLACES.find((x) => x.id === (k && k.place)); return k.label || (pl ? pl.card + (pl.tab !== 'actions' ? ` on ${TITLES[pl.tab] || pl.tab}` : '') : 'Open'); };
const brLink = (k) => el('button', {type: 'button', class: 'link bropen', onclick: () => brOpen(k)}, 'Open ', brLinkText(k), ' ›');

// ---- The scoreboard: ten tiles, the same every day, drawn from what was stored with the brief
function brBoard(board) {
  const box = el('div', {class: 'kpis brboard'});
  for (const t of board || []) {
    // the tile's figure and its unit: ₹ before the amount; per folded pick in its short form
    const u0 = String(t.unit || '').split(' (')[0].replace(/ a day$/, ''), rs = u0.startsWith('₹');
    const big = !ok(t.v) ? '—' : rs ? brNum(t.v, '₹', 0) : brNum(t.v, '', t.dp), unit = rs ? String(t.unit).split(' (')[0].slice(1).trim() : u0.replace('paise per folded pick', 'p/folded pick');
    const d = ok(t.v) && ok(t.prev) ? t.v - t.prev : null, good = d == null || !t.good ? null : d * t.good > 0;
    const dl = !ok(t.v) ? null : d == null ? el('span', {class: 'delta flat', text: 'no earlier day with a figure yet'})
      : Math.abs(d) < Math.pow(10, -t.dp) / 2 ? el('span', {class: 'delta flat', text: `±0 vs ${dfmt(t.prev_day)}`})
      : el('span', {class: 'delta ' + (good == null ? 'flat' : good ? 'up-good' : 'up-bad'), text: `${d > 0 ? '▲ +' : '▼ −'}${rs ? brNum(Math.abs(d), '₹', 0) : brNum(Math.abs(d), '', t.dp)} vs ${dfmt(t.prev_day)}`});
    const why = t.fig === 'erpm_gap_t' ? 'no figure: no quality that ran has a target RPM. Next: set targets on Targets'
      : t.money ? 'no figure: the day is not priced or its costing is not in. Next: see Coverage on Realisation'
      : 'no figure for the day. Next: see Files per day on Data health';
    const vals = (t.spark || []).map((x) => x[1]);
    const pl = BRIEF_PLACES.find((x) => x.id === t.place), opens = pl ? `Opens ${pl.card}${pl.tab !== 'actions' ? ` on ${TITLES[pl.tab] || pl.tab}` : ''}` : '';
    const tile = el('div', {class: 'card kpi brtile', role: 'button', tabindex: 0, title: opens},
      el('div', {class: 'label', text: t.name + ' ›'}), el('div', {class: 'val'}, el('span', {class: 'brbig', text: big}), ok(t.v) && unit ? el('small', {text: unit}) : null),
      ok(t.v) ? null : el('div', {class: 'note', text: why}),
      dl, el('div', {class: 'note onph', text: opens}), vals.filter(ok).length > 1 ? spark(vals, {aria: `${t.name}, this month`, title: (t.spark || []).map((x) => `${dfmt(x[0])} ${ok(x[1]) ? brNum(x[1], '', t.dp) : '—'}`).join(' · ')}) : null);
    const go = () => brOpen({place: t.place});
    tile.addEventListener('click', go); tile.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    box.append(tile);
  }
  return box;
}

// ---- One finding
function brFinding(f, B, E) {
  const c = el('div', {class: 'card brfind' + (f.doubt ? ' attn' : '')},
    el('div', {class: 'cardhead'}, el('h3', {}, brText(f.title, B, E)), f.doubt ? el('span', {class: 'pill warn', text: 'data doubt'}) : null),
    f.doubt ? el('p', {class: 'note brdoubt', text: 'One of the app\'s data checks questions a figure this rests on. Next: see Data health.'}) : null,
    el('p', {class: 'brpara'}, brText(f.text, B, E)));
  const ch = brChart(f, B, E); if (ch) c.append(ch);
  const based = brBased(f, E);
  c.append(el('div', {class: 'brfoot'}, based ? el('span', {class: 'note', text: based}) : null, el('span', {class: 'brlinks'}, ...(f.links || []).map(brLink))));
  return c;
}

// ---- The tab
function pageBrief() {
  const s = el('section', {class: 'page', id: 'brief'});
  if (!fxIsOwner()) { s.append(el('p', {class: 'note', text: 'This screen is for the owner only. Next: open Actions.'})); return s; }
  const day = D.latest;
  s.append(el('div', {}, el('h2', {text: `Daily Brief for ${dfmt(day)}`})));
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
  s.append(el('div', {class: 'card brbottom'}, ...(B.bottom || []).map((t) => el('p', {}, brText(t, B, E)))));
  s.append(brBoard(r.board));
  for (const S of B.sections || []) {
    s.append(el('h3', {class: 'brsec', text: S.heading}));
    s.append(el('div', {class: 'brlist'}, ...(S.findings || []).map((f) => brFinding(f, B, E))));
  }
  if ((B.also || []).length) s.append(card('Also noted', null, el('ul', {class: 'bralso'}, ...B.also.map((a) => el('li', {}, brText(a.text, B, E), a.link ? ' ' : null, a.link ? brLink(a.link) : null)))));
  const nc = r.not_covered || [];
  s.append(card('Not covered in this brief', null, nc.length
    ? el('ul', {class: 'bralso'}, ...nc.map((x) => el('li', {}, `${x.name}, ${x.lvname}: ${brKind(x)}${x.from !== x.to ? ` (${dfmt(x.from)}–${dfmt(x.to)})` : ''}, worth about ${brNum(x.rs, '₹', 0)} a day. `, brLink({place: x.place}))))
    : el('p', {class: 'note', text: 'Nothing worth rupees was left out of this brief.'})));
  return s;
}
// What a candidate the brief did not touch is, in plain words
function brKind(x) {
  if (x.kind === 'day') return 'a large move on the day';
  if (x.kind === 'streak') return `${x.dir === 'up' ? 'rising' : 'falling'} ${x.n} days in a row`;
  if (x.kind === 'drift') return `a steady ${x.slope > 0 ? 'rise' : 'fall'} over ${x.n} days`;
  if (x.kind === 'shift') return `a step ${x.after > x.before ? 'up' : 'down'} from ${dfmt(x.from)}`;
  if (x.kind === 'record') return `its ${x.hi ? 'highest' : 'lowest'} in ${x.n} days`;
  if (x.kind === 'cross') return x.fig === 'over_be' ? `went ${x.up ? 'over' : 'under'} break-even` : /^erpm_gap/.test(x.fig) ? `went ${x.up ? 'over' : 'under'} its ${x.fig === 'erpm_gap_t' ? 'target' : 'benchmark'}` : `went ${x.up ? 'above' : 'below'} zero`;
  return 'moved';
}
// A day with no brief: why, and the next step
function briefNone(day) {
  const all = BRIEFS.rows || [], first = all.length ? String(all[all.length - 1].day).slice(0, 10) : null, latest = LATEST && LATEST.latest;
  const why = !all.length ? ['No Daily Brief has been written yet: it starts once the Daily Brief scheduled task is switched on.', 'Next: until then, Actions has the day\'s figures.']
    : day === latest ? [`The brief for ${dfmt(day)} is not written yet: it is written within the hour after the day's loom data lands (hourly, 11:10 to 17:10 IST).`, 'Next: check again after the next hour, or pick an earlier day with the date chip.']
    : first && day < first ? [`No brief was written for ${dfmt(day)}: the Daily Brief started on ${dfmt(first)}.`, 'Next: pick a later day with the date chip.']
    : [`No brief was written for ${dfmt(day)} (a brief is written for the last 3 days only, so a day missed then stays without one).`, 'Next: pick another day with the date chip.'];
  return el('div', {class: 'card'}, el('p', {text: why[0]}), el('p', {class: 'note', text: why[1]}));
}
