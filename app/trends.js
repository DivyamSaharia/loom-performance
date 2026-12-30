// W2 Looms · app/trends.js — Trend cards and the all-trends panel.
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step).
'use strict';
// ---------------------------------------------------------------- Trend lines
// Each analysis tab carries a Trend card: one head group or one loom, one point per complete day, every point labelled and
// clickable, drawn against the LATEST benchmark, best and target (even when an earlier day is being viewed) as flat lines for
// the quality at the end of the period; a loom's days on an earlier quality are shown but not judged. "View all trends"
// opens every metric for the same subject in the panel. Loom periods: 7 days or since the last head-group changeover;
// head-group periods: 7, 14 or 30 days. Values use the same records and formulas as the tables, so the two always agree.
function svgEl(tag, attrs = {}) { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v); return n; }
function svgText(attrs, text) { const t = svgEl('text', attrs); t.textContent = text; return t; }

// Metrics a trend can show. hi = higher is better; tol = tolerance before a point counts as worse than its reference.
const TM = {
  erpm: {label: 'Effective RPM', unit: 'RPM × eff', fmt: f0, hi: true, tol: (r) => tolRpm(r)},
  rpm: {label: 'RPM', unit: 'machine picks/min', fmt: f0, hi: true, tol: (r) => tolRpm(r)},
  eff: {label: 'Efficiency', unit: '%', fmt: f1, hi: true},
  cfm: {label: 'CFM', unit: 'ft³/min running', fmt: f1, hi: false, tol: (r) => tolAir(r)},
  apk: {label: 'Air per 1,000 picks', unit: 'ft³ / 1,000 picks', fmt: f1, hi: false, tol: (r) => tolAir(r)},
  main_max: {label: 'Main pressure', unit: 'kgf/cm², day max', fmt: f2, hi: false, tol: () => tolP()},
  warp: {label: 'Warp breaks', unit: BRK_U, fmt: f1, hi: false},
  // WD chain WD3 (Divyam, 24 Dec 2026; spec claude/2026-12-24_weft-drilldowns-and-loom-dashboard-plan.md section 6, docs branch): Stops' own measures. The three hours are the
  // parts of Where the 24 hours went (stopTrend, calc.js), so a day reads the same in both
  weft: {label: 'Weft breaks', unit: BRK_U, fmt: f1, hi: false, tol: () => 0},
  weft_hl: {label: 'Hours lost to weft', unit: 'h a loom a day', fmt: f1, hi: false},
  warp_hl: {label: 'Hours lost to warp', unit: 'h a loom a day', fmt: f1, hi: false},
  off_hl: {label: 'Hours powered down', unit: 'h a loom a day', fmt: f1, hi: false},
  looms: {label: 'Looms running', get unit() { return `looms, ≥ ${MIN_RUN()} min`; }, fmt: f0, hi: true},
  hours: {label: 'Hours', unit: 'run · stopped · powered down', fmt: f1, hi: true},
  // 12 Nov 2026 (owner, analysis on): loom realisation, As sold
  real_ld: {label: 'Loom realisation, per loom', unit: '₹ per loom per day', fmt: (v) => rsShort(v), hi: true, tol: () => 0},
  real_tot: {label: 'Loom realisation, total', unit: '₹ in the day', fmt: (v) => rsShort(v), hi: true, tol: () => 0}};
const rsShort = (v) => !ok(v) ? '—' : (v < 0 ? '−₹' : '₹') + (Math.abs(v) >= 1e5 ? (Math.abs(v) / 1e5).toFixed(2) + 'L' : Math.abs(v) >= 1e3 ? (Math.abs(v) / 1e3).toFixed(1) + 'k' : Math.round(Math.abs(v)));
const REAL_M = new Set(['real_ld', 'real_tot']);
const HRS_M = {weft_hl: 'weft', warp_hl: 'warp', off_hl: 'off'};   // measure → its part of the day
// What each tab plots: metric switch (first = default) and whose reference switch colours the points.
const TRTABS = {
  actions: {get metrics() { return ['eff', 'rpm', 'erpm', 'cfm', 'apk', 'main_max', 'warp', ...(typeof fxOn === 'function' && fxOn() ? ['real_ld', 'real_tot'] : [])]; }, mode: () => 'bm'},
  cfm: {metrics: ['cfm'], stack: ['cfm', 'apk'], mode: () => CMODE},
  erpm: {metrics: ['erpm', 'rpm', 'eff'], mode: () => EMODE},
  pressure: {metrics: ['main_max'], mode: () => PMODE, allWidths: true},
  utilisation: {metrics: ['eff', 'weft', 'warp', 'weft_hl', 'warp_hl', 'off_hl', 'hours'], mode: () => 'bm'},
  warp: {metrics: ['warp'], mode: () => 'bm'},
  // MB10: Stops' Trend is on Floor twice, each opening on its own page's figure with its own choice kept. Not named as the pages are (TAB): the rows there would each get a ↗ of the old tabs (addRowTrendButtons)
  'np-eff': {metrics: ['eff', 'weft', 'warp', 'weft_hl', 'warp_hl', 'off_hl', 'hours'], mode: () => 'bm'},
  'np-weft': {metrics: ['weft', 'weft_hl', 'eff', 'warp', 'warp_hl', 'off_hl', 'hours'], mode: () => 'bm'},
  // MB11: any quality and figure, on Qualities; the quality of the page, or one of its looms, on its own page (either width)
  'q-any': {get metrics() { return [...TRTABS.actions.metrics, 'weft']; }, mode: () => 'bm'},
  'q-one': {get metrics() { return [...TRTABS.actions.metrics, 'weft', 'hours']; }, mode: () => 'bm', allWidths: true}};
const DASH_METRICS = ['erpm', 'rpm', 'eff', 'cfm', 'apk', 'main_max', 'warp', 'weft'];
const TR = {};                                   // per tab: {subj, metric}
const TRP = {loom: '7', hg: '7'};                // period per subject kind, kept with the email (B chain D2)
vcReg('w2-trend-period', (raw) => { const p = vcJ(raw) || {};
  TRP.loom = ['7', '14', '30', 'mtd', 'beam', 'co', 'rng'].includes(p.loom) ? p.loom : '7'; TRP.hg = ['7', '14', '30', 'mtd', 'rng'].includes(p.hg) ? p.hg : '7'; });
function setPer(kind, v) { TRP[kind] = v; lsSet('w2-trend-period', TRP); }

// ---- the latest benchmarks (data.enc.json), whatever day the date chip shows
let LBM = null, LBM_SRC = null, LBM_SIG = '';
function lbench(w, hg) {
  const src = LATEST || D; if (!src) return null;
  if (src === D) return bench(w, hg);
  const sig = [...SINGLE].sort().join('|');
  if (LBM_SRC !== src || LBM_SIG !== sig) {
    applyPanna(src); addErpm(src);
    LBM = new Map(); for (const b of src.benchmarks || []) LBM.set(key(b.width, b.hg), b);
    LBM_SRC = src; LBM_SIG = sig;
  }
  return LBM.get(key(w, hg)) || null;
}
function lbest(b, m) {
  if (!b) return null;
  const R = b.runs && b.runs[m];
  if (R && R.best && ok(R.best[m]) && (m !== 'main_max' || R.best[m] > 0)) return R.best[m];
  return ok(b['best_' + m]) ? b['best_' + m] : null;
}
const latestDay = () => (LATEST && LATEST.latest) || D.latest;
// Reference lines for one metric of one quality. rpm = the RPM the CFM benchmark is worked at.
function trRefs(w, hg, m, rpm) {
  const none = {bm: null, best: null, tg: null};
  if (!hg || hg === 'Unassigned') return m === 'eff' ? {line: EFF_BAD()} : none;
  const b = lbench(w, hg), t = tgt(w, hg) || {};
  if (m === 'eff') return {line: EFF_BAD()};
  if (m === 'looms' || m === 'hours' || REAL_M.has(m) || HRS_M[m]) return none;
  if (m === 'weft') { const src = LATEST || D, B = wfBench(src, src.latest).of(w, hg); return {...none, bm: B ? B.v : null}; }   // WD3: the weft benchmark, whatever reference the tab is on
  if (!b) return {bm: null, best: null, tg: m === 'rpm' ? t.rpm : m === 'erpm' ? tgtE(w, hg) : m === 'cfm' ? t.cfm : null};
  if (m === 'rpm') return {bm: b.rpm, best: lbest(b, 'rpm'), tg: t.rpm, pct: 'P90'};
  if (m === 'erpm') return {bm: b.erpm, best: lbest(b, 'erpm'), tg: tgtE(w, hg), pct: 'P90'};
  if (m === 'apk') return {bm: b.apk, best: lbest(b, 'apk'), tg: null, pct: 'P10'};
  if (m === 'cfm') return {bm: cfmOf(b.apk, w, hg, rpm), best: cfmOf(lbest(b, 'apk'), w, hg, rpm), tg: t.cfm, pct: 'Bm'};
  if (m === 'main_max') { const pk = pkey(b); return {bm: b[pk], best: lbest(b, pk), tg: null, pct: 'P10'}; }   // Round A2: no pressure target
  if (m === 'warp') { const med = b.warp_med, src = LATEST || D, B = wpBench(src, src.latest).of(w, hg); return {bm: B ? B.v : null, line: ok(med) ? Math.max((S().warp_multiple || 2) * med, S().warp_min_rate || 3) : null}; }
  return none;
}

// ---- subjects, periods and day slots
const days0 = () => (D.complete_days || []).filter((d) => d <= D.latest);
function loomRecs(loom) {
  const by = new Map();
  for (const x of D.loomdays || []) if (x.loom === loom) { if (!by.has(x.date)) by.set(x.date, []); by.get(x.date).push(x); }
  return by;
}
const mainRec = (R) => R && R.length ? R.slice().sort((a, b) => b.run - a.run)[0] : null;
// The run of days the loom has been on its current head group, back to the changeover day. Days powered down don't break it (calc.js loomChange, the loom dashboard's too).
const changeover = (loom) => loomChange(D, loom, D.latest);
function coLabel(co) {
  // WD3: back to the last change of quality; Since beam changeover (beamPeriod, calc.js) is its own period, so each says which
  if (!co || co.hg == null) return 'Since quality changeover';
  if (co.found) return `Since quality changeover (${co.n} day${co.n === 1 ? '' : 's'})`;
  return co.days.length >= 60 ? 'Since quality changeover (60+ days)' : `Since quality changeover (${co.n}+ days)`;
}
function subjWidth(s) { return s.kind === 'loom' ? String(((D.machine || {})[s.loom] || {}).width || '') : String(s.w); }
const subjBare = (s) => s.kind === 'loom' ? `Loom ${s.loom}` : `${s.hg} · ${s.w} cm`;   // what the search box holds and matches
function subjName(s) { return s.kind === 'loom' ? loomQ(s.loom, D.latest) : subjBare(s); }   // WD1: a loom with its quality everywhere else
function trDates(s) {
  const days = days0();
  if (TRP[s.kind] === 'rng') { const ds = rngDays(days); return {dates: ds, want: ds.length || 1}; }
  // audit D1 (Divyam, 21 Dec 2026): Month to date joins the set on both kinds; a loom also has 14 and 30 days
  if (TRP[s.kind] === 'mtd') { const ds = days.filter((d) => d.slice(0, 7) === D.latest.slice(0, 7)); return {dates: ds, want: ds.length || 1}; }
  if (s.kind === 'hg') return {dates: days.slice(-(+TRP.hg || 7)), want: +TRP.hg || 7};
  // WD3: since its present beam went on. dates.beam: the period; trSlots cuts the change day to the shift after it
  if (TRP.loom === 'beam') { const p = beamPeriod(D, s.loom, D.latest), ds = p.days.slice(); ds.beam = p; return {dates: ds, beam: p, want: ds.length || 1}; }
  if (TRP.loom === 'co') { const co = changeover(s.loom); return {dates: days.slice(co.start), co, want: co.n || 7}; }
  const n = +TRP.loom || 7;
  return {dates: days.slice(-n), want: n};
}
// One slot per complete day: the record(s) behind it, the value source A, and the head group whose references apply.
function trSlots(s, dates, hrs) {   // hrs (WD3): the hours measures' parts of the day are wanted too
  const w = subjWidth(s);
  let slots;
  if (s.kind === 'loom') {
    const by = loomRecs(s.loom), bp = dates.beam || null, cut = bp && bp.cut, H = hrs ? stopTrend(D, bp ? stopDaysBeam(D, [bp]) : stopDays(D, dates), s) : new Map();
    const U = new Map((D.util || []).filter((u) => u.loom === s.loom).map((u) => [u.date, u]));
    slots = dates.map((d) => { const part = cut && cut.day === d ? cut.sh : null, R0 = by.get(d) || [], R = part ? R0.map((x) => shiftRec(D, x, part)).filter(Boolean) : R0, r = mainRec(R), P = part ? stopShift(D, {loom: s.loom, date: d}, part) : null;
      return {d, w, recs: R, r, A: r, hg: r ? r.hg : null, short: !!r && r.run < MIN_RUN(), util: P ? {run: P.run, stop: STOP_PARTS.reduce((a, k) => a + (k === 'run' || k === 'off' || k === 'miss' ? 0 : P[k]), 0), off: P.off, miss: P.miss} : U.get(d), beam: r ? r.beam : null, h: H.get(d) || null, part}; });
  } else {
    const set = new Set(dates);
    const by = new Map(dates.map((d) => [d, []]));
    for (const x of D.loomdays || []) if (set.has(x.date) && String(x.width) === w && x.hg === s.hg && x.run > 0) by.get(x.date).push(x);
    const H = hrs ? stopTrend(D, stopDays(D, dates, (x) => String(x) === w), s) : new Map();
    slots = dates.map((d) => { const L = by.get(d), L60 = L.filter((x) => x.run >= MIN_RUN()); return {d, h: H.get(d) || null, w, recs: L, L60, A: agg(L60), hg: s.hg, looms: new Set(L60.map((x) => x.loom)).size}; });
  }
  // a loom's empty days take the head group of the day before (or after) them for their reference lines
  let last = null; for (const sl of slots) { if (sl.hg) last = sl.hg; sl.rhg = sl.hg || last; }
  let next = null; for (const sl of slots.slice().reverse()) { if (sl.hg) next = sl.hg; if (!sl.rhg) sl.rhg = next; }
  return slots;
}
// Divyam, 30 Dec 2026: a day of one loom (one) is its number of breaks, never a rate; a head group's day, many looms together, is its breaks a loom a day
// (calc.js brkPd; the same day, later). slotVal gives the rate per 100k machine picks for a head group: the verdicts are judged on it and trSeries turns it into the figure drawn
const trOne = (m, one) => !!one && (m === 'warp' || m === 'weft');
const trBrk = (x) => !ok(x) ? '—' : Math.abs(x - Math.round(x)) < 1e-9 ? f0(x) : f1(x);
const trM = (m, one) => trOne(m, one) ? Object.assign({}, TM[m], {unit: 'breaks a day', fmt: trBrk, n: true}) : TM[m];
function slotVal(sl, m, one) {
  const A = sl.A;
  if (trOne(m, one)) return A && ok(A[m]) && A.picks > 0 ? A[m] : null;
  if (m === 'looms') return sl.looms != null ? sl.looms : null;
  // WD3: hours a loom a day; no loom with its warp and weft minutes told: a gap, never 0. Powered down 0 h is a real 0
  if (HRS_M[m]) { const h = sl.h; return !h ? null : m === 'off_hl' ? h.off / 60 / h.n : h.k ? h[HRS_M[m]] / 60 / h.k : null; }
  if (REAL_M.has(m)) { const q = fxRecsReal(sl.d, sl.recs, sl.looms != null ? {w: sl.w, hg: sl.hg} : null); return q ? (m === 'real_ld' ? q.real / q.n : q.real) : null; }
  if (m === 'hours') return sl.util ? sl.util.run / 60 : (A ? A.run / 60 : null);
  if (!A) return null;
  if (m === 'warp') return ok(A.warpRate) ? A.warpRate : ok(A.warp_rate) ? A.warp_rate : null;
  if (m === 'weft') return ok(A.weftRate) ? A.weftRate : ok(A.weft) && A.picks > 0 ? A.weft / A.picks * 1e5 : null;
  if (m === 'erpm') return ok(A.erpm) ? A.erpm : erpmOf(A);
  if (m === 'main_max') return A.main_max > 0 ? A.main_max : null;
  if ((m === 'cfm' || m === 'apk') && npIs() && !(A[m] > 0)) return null;   // MB9: no loom with a CFM reading is a gap on the new pages, never 0
  return ok(A[m]) ? A[m] : null;
}
// Everything a chart needs: values, references, colour verdicts, changeover and beam markers, the period figure.
function trSeries(s, m, mode, dates) {
  const sl = trSlots(s, dates, !!HRS_M[m]);
  const one = trOne(m, s.kind === 'loom'), M = trM(m, one), br = !one && (m === 'warp' || m === 'weft');
  // Reference lines are flat (10 Nov 2026): the latest benchmark, best and target of the quality the subject is on at the end
  // of the period, and for CFM worked at the RPM of its latest running day there. A loom's days on another quality before a
  // changeover are drawn but not judged against them (marked "other quality"), so a line never jumps at a changeover.
  const cur = sl.slice().reverse().find((x) => x.rhg) || null;
  const curRpm = cur ? ((sl.slice().reverse().find((x) => x.rhg === cur.rhg && x.A && ok(x.A.rpm)) || {}).A || {}).rpm : null;
  let Rc = cur ? trRefs(cur.w, cur.rhg, m, curRpm) : null;
  if (REAL_M.has(m)) { const ls = sl.slice().reverse().find((x) => x.rhg && ok(slotVal(x, m))); Rc = ls ? fxSlotRefs(ls.d, s, ls.w, ls.rhg, m) : {bm: null, best: null, tg: null}; }
  const pts = sl.map((x) => {
    const v = slotVal(x, m);
    const other = !!(cur && x.rhg && x.rhg !== cur.rhg);
    const R = Rc || trRefs(x.w, x.rhg, m, x.A ? x.A.rpm : null);
    let ref = null, worse = null;
    if (m === 'eff') { ref = R.line; worse = ok(v) ? v < R.line : null; }
    else if (m === 'warp') { ref = R.line; worse = ok(v) && ok(R.line) ? v > R.line : null; }
    else if (ok(R.bm) || ok(R.best) || ok(R.tg)) { ref = refOf(mode, R.bm, R.best, R.tg); if (ok(v) && ok(ref)) worse = M.hi ? v < ref - M.tol(ref) : v > ref + M.tol(ref); }
    if (other) worse = null;
    // a loom's breaks: the count, against what each reference allows on that day's picks (one loom-day, so the verdict is the rate's own). R0: the rates, for the picks lost
    if (one) { const al = (y) => x.A && !other ? brkAllowed(y, x.A.picks) : null; return Object.assign({v: slotVal(x, m, true), R0: R, R: Object.fromEntries(Object.entries(R).map(([k, y]) => [k, al(y)])), ref: other ? null : al(ref), worse, other}, x); }
    // a head group's breaks: the rate and each reference as breaks a loom a day on that day's own picks and hours, so the verdict is the rate's own. R0: the rates
    if (br) { const k = x.A ? x.A[m + 'K'] : null, al = (y) => brkPd(y, k); return Object.assign({v: al(v), rate: v, R0: R, R: Object.fromEntries(Object.entries(R).map(([q, y]) => [q, al(y)])), ref: other ? null : al(ref), worse, other}, x); }
    // the hours of a day count however short the loom ran: only a rate needs min_run_min (60) minutes
    return Object.assign({v, R, ref: other ? null : ref, worse, other}, x, HRS_M[m] ? {short: false} : null);
  });
  const marks = [];
  if (s.kind === 'loom') {
    let prev = null;
    pts.forEach((p, i) => { if (!p.hg) return; if (prev && p.hg !== prev) marks.push({i, text: '→ ' + p.hg}); prev = p.hg; });
  }
  const beams = [];
  // BM3 (beam balance design 5.6): a B on the day a beam went on, by the beam rules; before the beam balance files, where the number changed
  if (s.kind === 'loom') {
    const V = beamLives(D), G = V.ok ? V.by[s.loom] || [] : [];
    let pb = null; pts.forEach((p, i) => { if (!p.beam || (G.length && p.d >= V.from)) return; if (pb && p.beam !== pb) beams.push({i, from: pb, to: p.beam}); pb = p.beam; });
    if (G.length && pb && !G[0].on && beamKey(pb) !== beamKey((G[0].id.split('#')[1]) || '')) { const i = pts.findIndex((p) => p.d >= V.from); if (i > 0) beams.push({i, from: pb, to: G[0].no}); }
    G.forEach((b, k) => { const i = b.on ? pts.findIndex((p) => p.d === b.on.day) : -1; if (i >= 0) beams.push({i, from: G[k - 1] ? G[k - 1].no : '', to: b.no, same: b.same}); });
  }
  // period figure: summed totals of the counted loom-days (≥ min_run_min (60) minutes), not an average of the points
  const counted = s.kind === 'loom' ? pts.filter((p) => p.r && !p.short).flatMap((p) => p.recs.filter((r) => r.run >= MIN_RUN())) : pts.flatMap((p) => p.L60 || []);
  const PA = agg((m === 'cfm' || m === 'apk') && npIs() && !counted.some((x) => x.air > 0) ? [] : counted);
  let per = null;
  if (m === 'looms') { const vs = pts.map((p) => p.v).filter(ok); per = vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null; }
  // WD3: the hours added ÷ the days (a day cut to one shift is a half day), never an average of the points
  else if (HRS_M[m]) { const K = pts.filter((p) => ok(p.v)), w = K.reduce((a, p) => a + (m === 'off_hl' ? p.h.wt : p.h.kw), 0); per = w > 0 ? K.reduce((a, p) => a + p.h[HRS_M[m]], 0) / 60 / w : null; }
  else if (m === 'hours') { const K = pts.filter((p) => ok(p.v)), n = K.reduce((a, p) => a + (p.part ? 0.5 : 1), 0); per = K.length ? K.reduce((a, p) => a + p.v, 0) / n : null; }
  else if (REAL_M.has(m)) { let re = 0, n = 0, days = 0; for (const p of pts) { const q = fxRecsReal(p.d, p.recs); if (q) { re += q.real; n += q.n; days += p.part ? 0.5 : 1; } } per = !days ? null : m === 'real_ld' ? re / n : re / days; }
  else if (one || br) per = PA ? brkPd(PA[m + 'Rate'], PA[m + 'K']) : null;   // breaks a day, or a loom a day: 24 hours of a loom, run plus stopped, so a part day counts as its part
  else if (PA) per = m === 'main_max' ? (Math.max(...counted.map((r) => r.main_max || 0)) || null) : PA[m];
  return {s, m, M, pts, marks, beams, per, PA};
}

// ---- the chart
const narrowW = () => window.innerWidth < 640;
// Chart width in px of the space it will sit in, so labels draw at their real size on a phone and a laptop.
function trWidth(where) {
  const vw = window.innerWidth;
  if (where === 'panel-small') { const pw = vw >= 1024 ? Math.min(1100, vw * 0.8) : vw; return Math.max(300, Math.floor(vw >= 1024 ? (pw - 32 - 14) / 2 - 32 : pw - 32 - 32)); }
  if (where === 'panel') { const pw = vw >= 1024 ? Math.min(1100, vw * 0.8) : vw; return Math.max(300, Math.floor(pw - 32 - 32)); }
  const side = vw >= 1366 ? 232 : vw >= 1024 ? 208 : 0, pad = vw >= 1366 ? 56 : 32;
  return Math.max(300, Math.min(1080, Math.floor(vw - side - pad - 32)));
}
// Reference lines on the trend charts (benchmark, best, target, efficiency or beam line, median) switch on and off with toggle
// boxes; the data line always shows. One setting for every trend chart, kept with the email (B chain D2).
const TRHIDE = new Set();
vcReg('w2-trend-hide', (raw) => { const h = vcJ(raw); TRHIDE.clear(); if (Array.isArray(h)) for (const k of h) TRHIDE.add(k); });
const TRREF = {bm: ['Benchmark', 'var(--muted)', true], best: ['Best', 'var(--good)', true], tg: ['Target', 'var(--ink)', false], line: ['Line', 'var(--warn)', true], med: ['Median', 'var(--muted)', true], avg: ['Period average', 'var(--series)', true]};
// Round C2a (Divyam, 28 Nov 2026, audit #29): the card's own period figure (T.per: the pooled loom-days of min_run_min (60) minutes or more;
// looms and hours the mean of the days) drawn as a dotted line, thinner than the reference lines. None for main pressure (its
// period figure is the highest of the day maxima) or under 2 days with a figure. n of m: the days counted of the days shown.
function trAvg(T) {
  if (!T || T.m === 'main_max' || !ok(T.per)) return null;
  // looms, hours and the realisation metrics average every day with a figure; the pooled loom metrics only the days counted (≥ min_run_min (60) minutes)
  const all = T.m === 'looms' || T.m === 'hours' || HRS_M[T.m] || (typeof REAL_M !== 'undefined' && REAL_M.has(T.m));
  const n = T.pts.filter((p) => ok(p.v) && (all || !p.short)).length;
  return n >= 2 ? {v: T.per, n, m: T.pts.length} : null;
}
const trRefKeys = (Ts) => Object.keys(TRREF).filter((k) => k === 'avg' ? Ts.some((T) => trAvg(T)) : Ts.some((T) => T.pts.some((p) => ok(p.R[k]))));
function trRefToggles(keys, m) {
  if (!keys.length) return null;
  const name = (k) => k === 'avg' ? 'Period average' : k !== 'line' ? TRREF[k][0] : m === 'warp' ? 'Beam line' : m === 'eff' ? 'Efficiency line' : 'Efficiency and beam lines';
  return el('div', {class: 'togs', role: 'group', 'aria-label': 'Reference lines shown'}, keys.map((k) => {
    const on = !TRHIDE.has(k), [, col, dash] = TRREF[k];
    return el('button', {type: 'button', class: 'tog', 'aria-pressed': on ? 'true' : 'false', title: (on ? 'Hide ' : 'Show ') + name(k).toLowerCase(),
      onclick: (e) => { if (on) TRHIDE.add(k); else TRHIDE.delete(k); lsSet('w2-trend-hide', [...TRHIDE]); if (e.currentTarget.closest('dialog')) drawPanel(true); else redrawCard(e.currentTarget); }},
      el('i', {style: k === 'avg' ? `background:repeating-linear-gradient(90deg,${col} 0 2px,transparent 2px 5px)` : dash ? `background:repeating-linear-gradient(90deg,${col} 0 4px,transparent 4px 7px)` : `background:${col}`}), name(k));
  }));
}
function trChart(T, o = {}) {
  const pts = T.pts, M = T.M, n = pts.length;
  const Wd = o.width || trWidth(), compact = !!o.compact;
  const H = o.height || (compact ? 200 : narrowW() ? 240 : 270);
  const m = {l: 40, r: Wd < 420 ? 62 : 84, t: 30, b: 28};
  const wrap = el('div', {class: 'trchart'});
  const vals = pts.map((p) => p.v).filter(ok);
  if (!vals.length) { wrap.append(el('div', {class: 'empty', text: trNone(T)})); return wrap; }
  const refVals = [];
  for (const p of pts) for (const k of ['bm', 'best', 'tg', 'line', 'med']) if (ok(p.R[k]) && !TRHIDE.has(k)) refVals.push(p.R[k]);
  const AV = TRHIDE.has('avg') ? null : trAvg(T);
  if (AV) refVals.push(AV.v);
  let lo = Math.min(...vals, ...refVals), hi = Math.max(...vals, ...refVals);
  if (T.m === 'looms') lo = 0;
  const span = hi - lo || Math.abs(hi) * 0.05 || 1; lo -= span * 0.08; hi += span * 0.16;
  if (lo < 0 && Math.min(...vals) >= 0) lo = 0;
  const x = (i) => n === 1 ? m.l + (Wd - m.l - m.r) / 2 : m.l + 10 + i * (Wd - m.l - m.r - 20) / (n - 1);
  const y = (v) => m.t + (H - m.t - m.b) * (1 - (v - lo) / (hi - lo));
  const svg = svgEl('svg', {viewBox: `0 0 ${Wd} ${H}`, width: '100%', class: 'chart trsvg', role: 'img', 'aria-label': `${M.label} trend, ${subjName(T.s)}`});
  const muted = css('--muted'), grid = css('--line'), ink = css('--ink'), series = css('--series') || '#2f5fc4';
  const cGood = css('--good'), cWarn = css('--warn-dot') || css('--warn'), cGrey = css('--muted-2'), panel = css('--panel');
  const fsz = 11;
  // grid and y ticks
  // audit 20 Dec 2026: gridlines on round figures (steps of 1, 2 or 5; calc.js ticksIn), never finer than the figure's own
  // rounding; it drew four lines at even spacing wherever they fell ("670, 769, 868, 967")
  const fdec = ((M.fmt(1.23456).match(/[.](\d+)/) || [])[1] || '').length;
  for (const v of ticksIn(lo, hi, compact || H < 220 ? 4 : 7, Math.pow(10, -fdec))) {
    svg.append(svgEl('line', {x1: m.l, x2: Wd - m.r, y1: y(v), y2: y(v), stroke: grid, 'stroke-width': 0.6}));
    svg.append(svgText({x: m.l - 6, y: y(v) + 4, 'text-anchor': 'end', 'font-size': 10.5, fill: muted, class: 'ytick'}, M.fmt(v)));
  }
  svg.append(svgText({x: 2, y: 12, 'font-size': 10.5, fill: muted}, M.unit));
  // date labels
  const stepD = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((Wd - m.l - m.r) / 46))));
  pts.forEach((p, i) => { if (i % stepD && i !== n - 1) return; if (i !== n - 1 && n - 1 - i < stepD && n > 2) return; svg.append(svgText({x: x(i), y: H - 8, 'text-anchor': 'middle', 'font-size': 10.5, fill: muted}, dfmt(p.d))); });
  // reference lines: flat at the latest figures of the quality at the end of the period
  const refPath = (k) => {
    let d = '', prev = null, lastY = null, lastHg = null;
    pts.forEach((p, i) => {
      const v = p.R[k]; if (!ok(v)) { prev = null; return; }
      const X = x(i), Y = y(v);
      const half = n === 1 ? (Wd - m.l - m.r) / 2 - 10 : (x(1) - x(0)) / 2;
      if (prev == null) d += `M${(i === 0 ? m.l : X - half).toFixed(1)} ${Y.toFixed(1)}L${X.toFixed(1)} ${Y.toFixed(1)}`;
      else if (p.rhg !== lastHg) d += `L${X.toFixed(1)} ${lastY.toFixed(1)}L${X.toFixed(1)} ${Y.toFixed(1)}`;
      else d += `L${X.toFixed(1)} ${Y.toFixed(1)}`;
      if (i === n - 1) d += `L${(Wd - m.r).toFixed(1)} ${Y.toFixed(1)}`;
      prev = v; lastY = Y; lastHg = p.rhg;
    });
    return d;
  };
  const lastOf = (k) => { for (let i = n - 1; i >= 0; i--) if (ok(pts.at(i).R[k])) return pts.at(i).R[k]; return null; };
  const pctL = 'Bm';   // the toggle box says Benchmark, so the line says Bm on every metric (not P10 / P90)
  const lines = [
    ['bm', {stroke: muted, 'stroke-width': 1.4, 'stroke-dasharray': '6 4'}, pctL, muted],
    ['best', {stroke: cGood, 'stroke-width': 1.6, 'stroke-dasharray': '2 3'}, 'Best', cGood],
    ['tg', {stroke: ink, 'stroke-width': 1, opacity: 0.6}, 'Tgt', ink],
    ['line', {stroke: cWarn, 'stroke-width': 1.3, 'stroke-dasharray': '6 4'}, T.m === 'warp' ? 'Beam' : 'Line', cWarn],
    ['med', {stroke: muted, 'stroke-width': 1.2, 'stroke-dasharray': '6 4'}, 'Median', muted]];
  const rl = [];
  for (const [k, st, lab, col] of lines) {
    if (TRHIDE.has(k)) continue;
    const d = refPath(k); if (!d) continue;
    svg.append(svgEl('path', Object.assign({d, fill: 'none'}, st)));
    const lv = lastOf(k); if (ok(lv)) rl.push({y: y(lv), text: `${lab} ${M.fmt(lv)}`, col});
  }
  if (AV) {   // Round C2a (#29): the period average, dotted, its label with the reference lines' at the right
    const ln = svgEl('line', {x1: m.l, x2: Wd - m.r, y1: y(AV.v), y2: y(AV.v), class: 'pavg', stroke: series, 'stroke-width': 1.1, 'stroke-dasharray': '1.5 3.5', 'stroke-linecap': 'round'});
    const tt = svgEl('title'); tt.textContent = `Period average: ${perLabel(AV, M.fmt)}`; ln.append(tt); svg.append(ln);
    rl.push({y: y(AV.v), text: `Avg ${M.fmt(AV.v)}`, col: series});
  }
  rl.sort((a, b) => a.y - b.y); let py = -1e9;
  for (const r of rl) { const yy = Math.max(r.y + 4, py + 12); py = yy; svg.append(svgText({x: Wd - m.r + 5, y: yy, 'font-size': 10.5, fill: r.col}, r.text)); }
  // changeover markers
  for (const mk of T.marks) {
    const X = x(mk.i);
    svg.append(svgEl('line', {x1: X, x2: X, y1: m.t - 14, y2: H - m.b, stroke: series, 'stroke-width': 1, 'stroke-dasharray': '4 4'}));
    const right = X > Wd - m.r - 90;
    svg.append(svgText({x: right ? X - 4 : X + 4, y: m.t - 18, 'text-anchor': right ? 'end' : 'start', 'font-size': 11, 'font-weight': 600, fill: series}, mk.text));
  }
  // beam changes: a B on the axis
  for (const bm of T.beams) {
    const tx = svgText({x: x(bm.i), y: H - m.b - 4, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, fill: css('--info')}, 'B');
    const tt = svgEl('title'); tt.textContent = bm.same ? `Beam changed (its number was not changed: ${bm.to || 'no number'})` : `Beam changed: ${bm.from || 'no number'} → ${bm.to || 'no number'}`; tx.append(tt); svg.append(tx);
  }
  // the line: solid between consecutive days, dotted across days with no record
  for (let i = 0, j = null; i < n; i++) {
    if (!ok(pts.at(i).v)) continue;
    if (j != null) svg.append(svgEl('line', {x1: x(j), y1: y(pts.at(j).v), x2: x(i), y2: y(pts.at(i).v), stroke: series, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-dasharray': i - j > 1 ? '2 5' : null}));
    j = i;
  }
  // which points carry a label without a tap
  const vi = pts.map((p, i) => ok(p.v) ? i : -1).filter((i) => i >= 0);
  const full = !compact && (n <= 14 || Wd >= 700);
  const keep = new Set();
  if (full) vi.forEach((i) => keep.add(i));
  else {
    keep.add(vi[0]); keep.add(vi.at(-1));
    let mx = vi[0], mn = vi[0]; for (const i of vi) { if (pts.at(i).v > pts.at(mx).v) mx = i; if (pts.at(i).v < pts.at(mn).v) mn = i; }
    keep.add(mx); keep.add(mn);
    const bad = vi.filter((i) => pts.at(i).worse);
    if (bad.length <= 4) bad.forEach((i) => keep.add(i));   // a few misses are worth a label; a run of them is just the line
  }
  const dots = [], labs = [];
  const rDot = n > 1 ? Math.max(2.6, Math.min(4.6, (x(1) - x(0)) / 3)) : 4.6;
  let prevBox = null;
  vi.forEach((i) => {
    const p = pts.at(i), X = x(i), Y = y(p.v);
    const col = p.short ? cGrey : p.worse === true ? cWarn : p.worse === false ? cGood : cGrey;
    const g = svgEl('g', {class: 'trpt', tabindex: '0', role: 'button', 'aria-label': `${dfmt(p.d)}: ${M.fmt(p.v)} ${M.unit}${trND(T, p) ? `, ${trND(T, p)}` : ''}${((t) => t ? `, ${t}` : '')(trLost(T, p))}`});
    g.append(svgEl('circle', {cx: X, cy: Y, r: 14, fill: 'transparent'}));
    const dot = svgEl('circle', {cx: X, cy: Y, r: rDot, fill: p.short ? panel : col, stroke: p.short ? cGrey : panel, 'stroke-width': p.short ? 1.6 : 1.2});
    g.append(dot);
    const txt = M.fmt(p.v), tw = txt.length * 6.2 + 4;
    const vp = i > 0 && ok(pts.at(i - 1).v) ? pts.at(i - 1).v : null, vn = i < n - 1 && ok(pts.at(i + 1).v) ? pts.at(i + 1).v : null;
    const dip = (vp != null || vn != null) && (vp == null || p.v < vp) && (vn == null || p.v < vn);
    let ly = dip ? Y + 17 : Y - 9;
    if (ly > H - m.b - 2) ly = Y - 9;
    if (prevBox && Math.abs(prevBox.x - X) < (prevBox.w + tw) / 2 + 2 && Math.abs(prevBox.y - ly) < 12) ly = Y + 17;
    if (ly < m.t - 4) ly = Y + 17;
    const lab = svgText({x: X, y: ly, 'text-anchor': i === vi.at(-1) && X > Wd - m.r - 20 ? 'end' : 'middle', 'font-size': fsz, 'font-weight': p.worse ? 700 : 500, fill: p.short ? cGrey : ink, visibility: keep.has(i) ? 'visible' : 'hidden'}, txt);
    if (keep.has(i)) prevBox = {x: X, y: ly, w: tw};
    g.append(lab);
    const sel = () => pick(i);
    g.addEventListener('click', sel); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sel(); } });
    if (!compact) g.addEventListener('mouseenter', () => { if (window.matchMedia('(hover:hover)').matches) sel(); });
    svg.append(g); dots[i] = dot; labs[i] = lab;
  });
  const box = el('div', {class: 'tablebox'}, svg);
  const det = el('div', {class: 'trdet', hidden: compact ? true : null});
  function pick(i) {
    if (o.onPoint) { o.onPoint(i); return; }
    dots.forEach((d, k) => { if (d) d.setAttribute('r', k === i ? rDot + 2 : rDot); });
    labs.forEach((l, k) => { if (l) l.setAttribute('visibility', k === i || keep.has(k) ? 'visible' : 'hidden'); });
    det.hidden = false; det.replaceChildren(...detail(T, i));
  }
  if (!compact) wrap.append(trRefToggles(trRefKeys([T]), T.m) || '');
  wrap.append(box);
  if (!compact) {
    wrap.append(trSummary(T), det);
    det.replaceChildren(el('span', {class: 'note', text: narrowW() ? 'Tap a point for its day.' : 'Point at or click a point for its day.'}));
  }
  return wrap;
}
// WD2 (spec 6b): a day's picks lost to warp (WD3: or weft) breaks above the benchmark line drawn, in words ('' when the point is not held to it)
function trLost(T, p) {
  if (!['warp', 'weft'].includes(T.m) || p.other || !ok(p.v) || !ok(p.R.bm) || !(p.recs || []).length) return '';
  const L = bkLost(D, D.latest, p.recs.filter((x) => x.hg === p.hg && (T.s.kind === 'loom' || x.run >= MIN_RUN())), T.m, [p.d], () => (p.R0 || p.R).bm);
  return L.v == null ? `picks lost not known: ${L.why}` : `${T.s.kind === 'loom' ? lostPk(L.rows[0].lost) : L.v > 0 ? `${lostLk(L.v)} lakh` : 'none'} picks lost to breaks above the benchmark`.replace(/^none/, 'no');
}
// WD3: why a chart has nothing to draw, with the next step
function trNone(T) {
  const h = (T.pts || []).some((p) => p.h && p.h.n), nx = typeof tcNext === 'function' ? tcNext() : 'tell the owner';   // Data health is the owner's: the plant is told to tell him
  return HRS_M[T.m] && T.m !== 'off_hl' && h ? `No ${HRS_M[T.m]} minutes in the loom files of these days. Next: ${nx}.` : T.m === 'weft' && T.pts.some((p) => p.A) ? `The loom files of these days hold no count of weft breaks. Next: ${nx}.` : 'No running record in this period. Next: pick another period or day.';
}
// The detail strip under a chart for one day.
function detail(T, i) {
  const p = T.pts.at(i), M = T.M, out = [];
  out.push(el('b', {text: dfmt(p.d) + (p.part ? `, shift ${p.part} only` : '')}));   // WD3: the day its beam changed
  out.push(el('span', {}, el('b', {text: M.fmt(p.v)}), ' ', M.n ? `${T.m} break${p.v === 1 ? '' : 's'}` : M.unit));
  const R = p.R;
  if (T.m === 'eff') out.push(el('span', {text: `line ${f0(R.line)}`}));
  else if (T.m === 'warp') { const rr = M.n ? [ok(R.bm) ? `the benchmark allows ${f1(R.bm)}` : '', ok(R.line) ? `the beam line ${f1(R.line)}` : ''] : [ok(R.bm) ? `benchmark ${f1(R.bm)}` : '', ok(R.line) ? `beam line ${f1(R.line)}` : ''].filter(Boolean); if (rr.length) out.push(el('span', {text: rr.join(' · ')}));
    const lt = trLost(T, p); if (lt) out.push(el('span', {text: lt})); if (trND(T, p)) out.push(el('span', {text: trND(T, p)})); }
  else if (T.m === 'weft') { if (ok(R.bm)) out.push(el('span', {text: `${M.n ? `the benchmark allows ${f1(R.bm)}` : `benchmark ${f1(R.bm)}`}${R.bm > 0 && !p.other ? ` · ${bkTimesW(p.v / R.bm)}` : ''}`})); if (p.other) out.push(el('span', {class: 'note', text: `on ${p.rhg}: the line is ${T.pts.at(-1).rhg || 'the current quality'}'s, so this day is not judged`}));
    const lt = trLost(T, p); if (lt) out.push(el('span', {text: lt})); if (trND(T, p)) out.push(el('span', {text: trND(T, p)})); }
  else if (HRS_M[T.m]) { const h = p.h; if (T.s.kind === 'hg') out.push(el('span', {text: `${f1((T.m === 'off_hl' ? h.off : h[HRS_M[T.m]]) / 60)} h over ${T.m === 'off_hl' ? h.n : h.k} loom${(T.m === 'off_hl' ? h.n : h.k) === 1 ? '' : 's'}${T.m === 'off_hl' && h.last ? `, ${h.last} of them off all day and counted under ${h.last === 1 ? 'its' : 'their'} last quality` : ''}`})); }
  else {
    const refs = [['benchmark', R.bm], ['best', R.best], ['target', R.tg]].filter((r) => ok(r[1])).map((r) => `${r[0]} ${M.fmt(r[1])}`);
    if (refs.length) out.push(el('span', {text: refs.join(' · ')}));
    if (p.other) out.push(el('span', {class: 'note', text: `on ${p.rhg}: the lines are ${T.pts.at(-1).rhg || 'the current quality'}'s, so this day is not judged`}));
    else if (ok(p.ref) && ok(p.v)) { const g = p.v - p.ref; out.push(el('span', {class: p.worse ? 'up-bad' : 'up-good', text: `${g >= 0 ? '+' : '−'}${M.fmt(Math.abs(g))} vs reference`})); }
  }
  const AV = TRHIDE.has('avg') ? null : trAvg(T);
  if (AV && ok(p.v)) { const g = p.v - AV.v; out.push(el('span', {class: 'note vsavg', text: `vs avg ${Math.abs(g) < 1e-9 ? '±' : g > 0 ? '+' : '−'}${M.fmt(Math.abs(g))} (${perLabel(AV, M.fmt)})`})); }   // Round C2a (#29)
  const A = p.A;
  if (A) {
    out.push(el('span', {text: `run ${f1(A.run / 60)} h · stopped ${f1(A.stop / 60)} h`}));
    const pl = pfOf(D, (d) => d === p.d, () => true).filter((x) => T.s.kind === 'loom' ? +x.loom === +T.s.loom : x.hg === T.s.hg && String(x.width) === String(T.s.w)), fp = (ok(A.fpicks) ? A.fpicks : (A.picks || 0) * pf(p.w, p.hg)) + pl.reduce((a, x) => a + x.fpicks, 0);   // MB2
    out.push(el('span', {text: `Picks ${f2(fp / PICK_LAKH)}${pl.length ? `, incl. the plant figure for ${pfWords(pl)}` : ''}`}));
  }
  if (T.s.kind === 'hg' && !HRS_M[T.m]) out.push(el('span', {text: `${p.looms} loom${p.looms === 1 ? '' : 's'}`}));
  if (T.s.kind === 'loom') {
    if (p.hg) out.push(el('span', {text: p.hg}));
    if (p.short) out.push(el('span', {class: 'note', text: `ran under ${MIN_RUN()} min: not counted in the period figure`}));
    const other = (p.recs || []).filter((r) => r !== p.r);
    if (other.length) out.push(el('span', {class: 'note', text: 'also ran ' + other.map((r) => `${r.hg} for ${f1(r.run / 60)} h`).join(', ')}));
    if (p.util && p.util.miss) out.push(el('span', {class: 'note', text: pfSay(T.s.loom, p.d) || 'Its reading is missing.'}));   // MB2
    if (!p.r && p.util && p.util.off) out.push(el('span', {class: 'note', text: `powered down ${f1(p.util.off / 60)} h`}));
  }
  if (p.A || (p.recs || []).length) out.push(el('button', {class: 'link', type: 'button', text: 'Open this day ›', onclick: () => T.s.kind === 'loom' ? openLoom(T.s.loom, p.d) : openHg(T.s.hg, T.s.w, p.d)}));
  else out.push(el('span', {class: 'note', text: T.s.kind === 'loom' ? 'No running record this day.' : 'Not run this day.'}));
  return out;
}
// The number of breaks and the rate behind a head group's day (one loom's day is its breaks already) and behind the period's figure, in words: '' on every other measure
const trNo = (T) => ['warp', 'weft'].includes(T.m), trND = (T, p) => trNo(T) && !T.M.n && p && ok(p.v) && p.A ? brkSm(p.rate, p.A[T.m]) : '', trNP = (T) => trNo(T) && ok(T.per) && T.PA ? brkSm(T.PA[T.m + 'Rate'], T.PA[T.m]) : '', trAnd = (t, x) => x ? `${t} (${x.replace(' · ', ', ')})` : t;
function trSummary(T) {
  const M = T.M, P = T.pts.filter((p) => ok(p.v));
  if (!P.length) return el('div', {class: 'trsum'});
  const first = P[0], last = P.at(-1), ch = last.v - first.v;
  const better = M.hi ? ch > 0 : ch < 0;
  const judged = P.filter((p) => p.worse != null && !p.short), worse = judged.filter((p) => p.worse).length;
  const refName = T.m === 'eff' ? 'the line' : T.m === 'warp' ? 'the beam line' : T.m === 'weft' ? 'the weft benchmark' : 'reference';
  return el('div', {class: 'trsum'},
    el('span', {}, 'Latest ', el('b', {text: trAnd(M.fmt(last.v), trND(T, last))})),
    el('span', {}, T.m === 'looms' || T.m === 'hours' || HRS_M[T.m] || M.n ? 'Average ' : 'Period ', el('b', {text: trAnd(M.fmt(T.per), trNP(T))})),
    P.length > 1 ? el('span', {}, 'Change ', chgNone(M.fmt(Math.abs(ch))) ? el('b', {class: 'flat', text: 'no change'}) : el('b', {class: better ? 'up-good' : 'up-bad', text: `${ch >= 0 ? '+' : '−'}${M.fmt(Math.abs(ch))} ${ch > 0 ? '▲' : ch < 0 ? '▼' : ''}`})) : null,
    judged.length ? el('span', {}, `Days worse than ${refName} `, el('b', {text: `${worse} of ${judged.length}`})) : null);
}
// Run / stopped / powered-down hours per day: stacked 24-hour bars, run hours labelled (loom). A head group gets looms per day.
function hoursChart(T, o = {}) {
  const pts = T.pts, n = pts.length, Wd = o.width || trWidth(), H = o.height || (o.compact ? 200 : 240);
  const m = {l: 40, r: 20, t: 18, b: 28};
  const svg = svgEl('svg', {viewBox: `0 0 ${Wd} ${H}`, width: '100%', class: 'chart trsvg', role: 'img', 'aria-label': `Hours run, stopped and powered down, ${subjName(T.s)}`});
  const muted = css('--muted'), grid = css('--line'), ink = css('--ink');
  const y = (h) => m.t + (H - m.t - m.b) * (1 - h / 24);
  const bw = Math.min(34, (Wd - m.l - m.r) / n * 0.6);
  const x = (i) => m.l + (i + 0.5) * (Wd - m.l - m.r) / n;
  for (const h of [0, 8, 16, 24]) { svg.append(svgEl('line', {x1: m.l, x2: Wd - m.r, y1: y(h), y2: y(h), stroke: grid, 'stroke-width': 0.6})); svg.append(svgText({x: m.l - 6, y: y(h) + 4, 'text-anchor': 'end', 'font-size': 10.5, fill: muted}, h + ' h')); }
  const stepD = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((Wd - m.l - m.r) / 46))));
  pts.forEach((p, i) => {
    if (!(i % stepD) || i === n - 1) svg.append(svgText({x: x(i), y: H - 8, 'text-anchor': 'middle', 'font-size': 10.5, fill: muted}, dfmt(p.d)));
    const u = p.util || {run: p.A ? p.A.run : 0, stop: p.A ? p.A.stop : 0, off: 0};
    const run = (u.run || 0) / 60, stop = (u.stop || 0) / 60, off = (u.off || 0) / 60, miss = (u.miss || 0) / 60;
    let top = 0;
    for (const [h, fill] of [[run, css('--series') || '#2f5fc4'], [stop, css('--warn-dot') || css('--warn')], [off, css('--muted-2')], [miss, css('--st-miss')]]) {
      if (h <= 0) continue;
      svg.append(svgEl('rect', {x: x(i) - bw / 2, y: y(top + h), width: bw, height: Math.max(0.5, y(top) - y(top + h)), fill, opacity: fill === css('--muted-2') ? 0.45 : 0.85}));
      top += h;
    }
    const t = svgText({x: x(i), y: Math.min(y(run) - 4, H - m.b - 4), 'text-anchor': 'middle', 'font-size': 10.5, fill: ink}, f1(run)); svg.append(t);
    const tt = svgEl('title'); tt.textContent = `${dfmt(p.d)}: run ${f1(run)} h · stopped ${f1(stop)} h · powered down ${f1(off)} h${miss ? ` · reading missing ${f1(miss)} h` : ''}`; t.append(tt);
  });
  const wrap = el('div', {class: 'trchart'}, el('div', {class: 'tablebox'}, svg),
    el('div', {class: 'legend'}, ...[['Run', css('--series') || '#2f5fc4'], ['Stopped', css('--warn-dot') || css('--warn')], ['Powered down', css('--muted-2')], ...(pts.some((p) => p.util && p.util.miss) ? [['Reading missing', css('--st-miss')]] : [])].map(([l, c]) => el('span', {class: 'lg'}, el('span', {class: 'sq', style: `background:${c}`}), l))));
  return wrap;
}
const drawTrend = (T, o) => T.m === 'hours' && T.s.kind === 'loom' ? hoursChart(T, o) : trChart(T, o);

// ---- the Trend card on each tab
function hgChoices(allW) {
  const ds = new Set(days0().slice(-30)); const seen = new Map();
  for (const x of D.loomdays || []) if (ds.has(x.date) && x.hg !== 'Unassigned' && (allW || inW(x.width))) seen.set(key(x.width, x.hg), {w: String(x.width), hg: x.hg});
  return [...seen.values()].sort((a, b) => a.hg.localeCompare(b.hg) || a.w.localeCompare(b.w));
}
function loomChoices(allW) {
  return Object.keys(D.machine || {}).map(Number).filter((l) => allW || inW(D.machine[l].width)).sort((a, b) => a - b);
}
function validSubj(s, allW) {
  if (!s) return false;
  if (s.kind === 'loom') return loomChoices(allW).includes(s.loom);
  return hgChoices(allW).some((c) => c.w === String(s.w) && c.hg === s.hg);
}
// Search inside a trend: a loom number or any part of a head-group name, across both kinds. Focused while empty it lists
// the current kind, so it also works as a dropdown to browse.
function trSearch(cur, allW, onPick) {
  const hgNow = D.loom_hg || {};
  const both = allW || W === 'all';
  const opts = () => [
    ...loomChoices(allW).map((l) => ({kind: 'loom', s: {kind: 'loom', loom: l}, label: `Loom ${l}`, sub: `${hgNow[l] || 'no run'}${both ? ` · ${D.machine[l].width} cm` : ''}`})),
    ...hgChoices(allW).map((v) => ({kind: 'hg', s: {kind: 'hg', w: v.w, hg: v.hg}, label: v.hg, sub: `${v.w} cm`}))];
  const match = (q) => {
    const all = opts(); q = q.trim().toLowerCase();
    if (!q) {
      const mine = all.filter((o) => o.kind === cur.kind);
      if (cur.kind !== 'loom') return mine;
      // Round L1: opened empty on a loom, the looms of its head group on the day come first, then the rest
      const g = loomGroup(D.loomdays, cur.loom, D.latest); if (!g) return mine;
      const same = new Set(groupLooms(D.loomdays, g, D.latest, cur.loom));
      const a = mine.filter((o) => same.has(o.s.loom)), b = mine.filter((o) => !same.has(o.s.loom));
      if (a.length) a[0].head = `Same head group (${a.length})`;
      if (a.length && b.length) b[0].head = 'Other looms';
      return [...a, ...b];
    }
    const n = q.replace(/^loom\s*/, '');
    if (/^\d+$/.test(n)) return all.filter((o) => o.kind === 'loom' && String(o.s.loom).startsWith(String(+n)));
    return all.filter((o) => o.label.toLowerCase().includes(q) || (o.kind === 'loom' && o.sub.toLowerCase().includes(q)))
      .sort((a, b) => (a.kind === 'hg' ? 0 : 1) - (b.kind === 'hg' ? 0 : 1));
  };
  const curText = subjBare(cur);
  const inp = el('input', {type: 'search', class: 'trq', value: curText, placeholder: 'Search loom or head group', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Search a loom or head group for this trend', role: 'combobox', 'aria-autocomplete': 'list'});
  const list = el('div', {class: 'trsugg', role: 'listbox', hidden: true});
  let items = [], idx = -1;
  const draw = () => {
    list.replaceChildren(...(items.length ? items.slice(0, 60).flatMap((o, i) => [o.head ? el('div', {class: 'trgh', role: 'presentation', text: o.head}) : null, el('button', {type: 'button', role: 'option', class: i === idx ? 'on' : null, 'aria-selected': i === idx ? 'true' : 'false',
      onmousedown: (e) => e.preventDefault(), onclick: () => go(i)}, el('span', {class: 'k', text: o.kind === 'loom' ? 'Loom' : 'Head group'}), el('span', {text: o.label}), el('span', {class: 's', text: o.sub}))]).filter(Boolean)
      : [el('div', {class: 'none', text: 'No loom or head group matches.'})]));
    list.hidden = false;
  };
  const go = (i) => { const o = items[i]; if (!o) return; list.hidden = true; inp.blur(); onPick(o.s); };
  const update = () => { items = match(inp.value === curText ? '' : inp.value); idx = items.length ? 0 : -1; draw(); };
  inp.addEventListener('focus', () => { inp.select(); update(); });
  inp.addEventListener('input', update);
  inp.addEventListener('blur', () => setTimeout(() => { list.hidden = true; if (!inp.value.trim()) inp.value = curText; }, 150));
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); idx = (idx + 1) % Math.min(items.length, 60); draw(); }
    else if (e.key === 'ArrowUp' && items.length) { e.preventDefault(); idx = (idx - 1 + Math.min(items.length, 60)) % Math.min(items.length, 60); draw(); }
    else if (e.key === 'Enter') { e.preventDefault(); go(idx < 0 ? 0 : idx); }
    else if (e.key === 'Escape') { inp.value = curText; list.hidden = true; inp.blur(); }
    e.stopPropagation();
  });
  return el('div', {class: 'trsearch'}, el('span', {class: 'ic', 'aria-hidden': 'true'}, icon('search', 16)), inp, list);
}
// The tab's worst offender: the top loom of its loom-wise table, or the head group with the most at stake in quality-wise view.
function trDefault(items, view, top) {
  if (view === 'quality') {
    const by = new Map();
    for (const it of items) { if (it.x.hg === 'Unassigned') continue; const k = key(it.x.width, it.x.hg); by.set(k, (by.get(k) || 0) + (it.w || 0)); }
    const best = [...by.entries()].sort((a, b) => b[1] - a[1])[0];
    if (best) { const [w, ...h] = best[0].split('|'); return {kind: 'hg', w, hg: h.join('|')}; }
  }
  return top ? {kind: 'loom', loom: top.loom} : null;
}
function trendCard(tab, def) {
  const tid = npIs() ? 'trend-card-' + tab : 'trend-card';   // MB9: a new page can have two of them open (air and main pressure)
  const cfg = TRTABS[tab]; const allW = !!cfg.allWidths;
  const st = TR[tab] || (TR[tab] = {subj: null, metric: cfg.metrics[0]});
  if (!validSubj(st.subj, allW)) st.subj = validSubj(def, allW) ? def : (hgChoices(allW)[0] ? Object.assign({kind: 'hg'}, hgChoices(allW)[0]) : null);
  if (!cfg.metrics.includes(st.metric)) st.metric = cfg.metrics[0];
  const s = st.subj;
  const c = el('div', {class: 'card trendcard', id: tid});
  const head = el('div', {class: 'cardhead'}, el('h3', {text: 'Trend'}), s ? el('button', {class: 'link', type: 'button', text: 'View all trends ›', onclick: () => openTrends(s, cfg.mode())}) : null);
  c.append(head);
  if (!s) { c.append(el('div', {class: 'empty', text: `Nothing has run ${W === 'all' ? 'on any loom' : 'on this width'} in the last 30 days. Next: ${W === 'all' ? '' : 'pick Both widths or another width at the top of the page, or '}pick an earlier day with the date chip.`})); return c; }
  const kindSeg = el('div', {class: 'seg', role: 'group', 'aria-label': 'Trend of'},
    el('button', {type: 'button', 'aria-pressed': s.kind === 'hg' ? 'true' : 'false', text: 'Head group', onclick: () => { if (s.kind === 'hg') return; const h = hgChoices(allW); const l = mainRec((loomRecs(s.loom).get(D.latest)) || []); const pickH = l && h.find((c2) => c2.hg === l.hg && c2.w === String(l.width)); st.subj = pickH ? {kind: 'hg', w: pickH.w, hg: pickH.hg} : h[0] ? Object.assign({kind: 'hg'}, h[0]) : s; render(); }}),
    el('button', {type: 'button', 'aria-pressed': s.kind === 'loom' ? 'true' : 'false', text: 'Loom', onclick: () => { if (s.kind === 'loom') return; const L = (D.loomdays || []).filter((x) => x.date === D.latest && x.hg === s.hg && String(x.width) === String(s.w)).sort((a, b) => a.loom - b.loom); const ls = loomChoices(allW); st.subj = {kind: 'loom', loom: L[0] ? L[0].loom : ls[0]}; render(); }}));
  const sel = trSearch(s, allW, (ns) => { st.subj = ns; render(); const c2 = $('#' + tid); if (c2) c2.scrollIntoView({block: 'nearest'}); });
  const per = perSeg(s, (e) => redrawCard(e && e.currentTarget));   // K chain R2: the card alone (render() where the card has no build function)
  c.append(el('div', {class: 'toolbar'}, kindSeg, sel, per, trWk(s, (cfg.stack || [st.metric === 'hours' && s.kind === 'hg' ? 'looms' : st.metric])[0], cfg.mode())));
  // Round L1: on Loom, the stepper through the looms of its head group on the day at the top of the app
  if (s.kind === 'loom') c.append(loomStep({loom: s.loom, date: D.latest, metric: (cfg.stack || [st.metric])[0], where: 'card', root: c,
    go: (l, dir) => { st.subj = {kind: 'loom', loom: l}; render(); lsRefocus($('#' + tid), dir); },
    pick: (ns) => { st.subj = ns; render(); const c2 = $('#' + tid); if (c2) c2.scrollIntoView({block: 'nearest'}); }}));
  // 12 Nov 2026 (Divyam): the metric is a searchable drop-down
  if (cfg.metrics.length > 1) c.append(el('div', {class: 'toolbar'}, pickSelect({label: 'Metric', aria: 'Metric', placeholder: 'Search a metric', value: st.metric,
    items: cfg.metrics.map((k) => ({v: k, label: k === 'hours' ? (s.kind === 'loom' ? 'Hours run / stopped / off' : 'Looms running') : TM[k].label, sub: trM(k, s.kind === 'loom').unit})), onPick: (k) => { st.metric = k; render(); }})));
  const {dates, want} = trDates(s);
  const metrics = cfg.stack || [st.metric === 'hours' && s.kind === 'hg' ? 'looms' : st.metric];
  const notes = [];
  if (dates.length < want) notes.push(`${dates.length} of ${want} days on record`);
  if (s.kind === 'hg' && s.hg === 'Unassigned') notes.push('assign a head group to get a benchmark');
  const mode = cfg.mode();
  const bn = trBeamNote(s, dates); if (bn && !dates.length) { c.append(bn); return trSub(c, head, s, dates, mode, notes); }
  for (const k of metrics) {
    const T = trSeries(s, k, mode, dates);
    if (metrics.length > 1) c.append(el('h4', {class: 'trh', text: TM[k].label}));
    c.append(drawTrend(T));
    const off = k === 'cfm' || k === 'apk' ? airOffNote(T.pts.flatMap((p) => p.L60 || p.recs || [])) : null; if (off) c.append(off);
  }
  if (HRS_M[st.metric] && !cfg.stack) c.append(trHrsNote(st.metric, s));
  if (bn) c.append(bn);
  return trSub(c, head, s, dates, mode, notes);
}
function trSub(c, head, s, dates, mode, notes) {
  const sub = [s.kind === 'loom' && dates.length ? loomQ(s.loom, dates[0], dates[dates.length - 1]) : subjName(s), s.kind === 'loom' ? `${(D.machine[s.loom] || {}).width} cm ${(D.machine[s.loom] || {}).type || ''}` : null, `references: latest ${mode === 'tgt' ? 'target (benchmark where unset)' : mode === 'best' ? 'best (benchmark where none)' : 'benchmark'}`, ...notes].filter(Boolean).join(' · ');
  head.insertBefore(el('span', {class: 'note', text: sub}), head.lastChild);
  return c;
}
// WD3: under a loom's chart on Since beam changeover: which shift the change day counts, or why there is nothing yet and the next step
function trBeamNote(s, dates) {
  const p = s.kind === 'loom' ? dates.beam : null; if (!p) return null;
  if (p.q) return el('p', {class: 'note trbeam', text: p.state === 'before' ? `It has run one quality on every day held, so it is drawn from the first, ${dfmt(p.from)}.` : `Its days since it last changed quality, on ${dfmt(p.from)}: the days on its earlier quality are left out.`});   // MB12: since its quality changeover, on Money
  const no = dates.length ? null : beamNoWhy(p, typeof beamSave === 'function' ? beamSave() : 'save the beam balance file');
  if (no) return el('p', {class: 'empty', text: `${loomQ(s.loom, D.latest)}: ${no.why}. Next: ${no.next}.`});
  return el('p', {class: 'note trbeam', text: p.state === 'before' ? `Its beam was on before the beam files start (${dfmt(p.from)}), so the days since then are drawn.`
    : `Its present beam went on ${dfmt(p.on.day)}, by the end of shift ${p.on.sh}; the hours of the change are left out${p.cut ? `, and that day counts its shift ${p.cut.sh} only (half a day)` : ''}.`});
}
// WD3: what the hours measures are, in one line
function trHrsNote(m, s) {
  const hg = s.kind === 'hg';
  return el('p', {class: 'note', text: `The same hours as Where the 24 hours went: a beam stop is left out of ${m === 'off_hl' ? 'powered down' : m === 'warp_hl' ? 'warp' : 'the other parts'}${m === 'off_hl' ? ', and a shift the plant was shut is not powered down' : ''}. ${hg ? `Average a loom a day; a loom that ran two qualities counts under the one it ran longest that day${m === 'off_hl' ? ', and a loom off all day under its last quality in the 7 days before' : ''}. ` : ''}${m === 'off_hl' ? '' : `A day with no warp or weft minutes in the file is a gap. `}Next: Where the 24 hours went shows ${m === 'off_hl' ? 'which looms were off' : 'the looms behind it'}.`});
}
// This week vs last week on a Trend period bar (Round D, Divyam 17 Nov 2026): the subject's period figure for the metric shown,
// worked by trSeries exactly as the card's period figure (the counted loom-days' totals; looms and hours an average a day;
// main pressure the average of the day maxima, as D3 compares averages), over the 7 complete days to the day shown and the 7 before.
// Plain units on the line (the chart units carry shorthand such as "RPM × eff").
const TR_WK = {erpm: {unit: 'RPM'}, rpm: {unit: 'RPM'}, eff: {unit: '%', dunit: 'points'}, cfm: {unit: 'ft³ a minute'}, apk: {unit: 'ft³ per 1,000 picks'},
  main_max: {what: 'Main pressure, average of the day maxima', unit: 'kgf/cm²'}, warp: {what: 'Warp breaks', unit: BRK_U}, weft: {what: 'Weft breaks', unit: BRK_U},
  weft_hl: {unit: 'h a loom a day'}, warp_hl: {unit: 'h a loom a day'}, off_hl: {unit: 'h a loom a day'},
  hours: {what: 'Hours run', unit: 'hours a day'}, looms: {what: 'Looms running', unit: 'a day'}, real_ld: {unit: 'per loom per day'}, real_tot: {unit: 'a day'}};
function trWk(s, m, mode) {
  const M = TM[m] && s ? trM(m, s.kind === 'loom') : null; if (!s || !M || !D.latest) return null;
  const fig = m === 'main_max' ? (L) => { const v = trSeries(s, m, mode, L).pts.map((p) => p.v).filter(ok); return v.length ? v.reduce((a, x) => a + x, 0) / v.length : null; }
    : (L) => trSeries(s, m, mode, L).per;
  const o = m === 'cfm' && npIs() ? {unit: 'CFM'} : TR_WK[m] || {};
  return wkPill(wkBy(days0(), D.latest, (d) => d, fig, M.hi ? 'up' : 'down'), {what: o.what || M.label, fmt: M.fmt, unit: M.n ? 'a day' : o.unit || M.unit, dunit: o.dunit, n: ['warp', 'weft'].includes(m) ? (x) => ((T) => T.PA ? T.PA[m] : null)(trSeries(s, m, mode, days0().filter((d) => d >= x.from && d <= x.to))) : null});
}
// The Trend card's period bar (audit D1, Divyam 21 Dec 2026): the standard set without Last day (a Trend draws day by day, and one
// day is one dot): 7, 14, 30 days, Month to date, then a loom's own Since beam changeover (WD3) and Since quality changeover, then Dates. The span it covers sits beside it.
function perSeg(s, redraw) {
  const b = (v, text, sh) => el('button', {type: 'button', 'aria-pressed': TRP[s.kind] === v ? 'true' : 'false', 'aria-label': text, onclick: (e) => { setPer(s.kind, v); redraw(e); }},
    el('span', {class: 'lgl', text}), el('span', {class: 'sml', text: sh || text}));
  const std = [b('7', '7 days', '7d'), b('14', '14 days', '14d'), b('30', '30 days', '30d'), b('mtd', 'Month to date', 'MTD')];
  const seg = el('div', {class: s.kind === 'hg' ? 'seg' : 'seg seg7', role: 'group', 'aria-label': 'Period'}, ...std, ...(s.kind === 'hg' ? [] : [b('beam', 'Since beam changeover', 'Beam'), b('co', coLabel(changeover(s.loom)), 'Quality')]), b('rng', 'Dates'));
  const ds = trDates(s).dates, span = ds.beam && ds.length ? beamSince(ds.beam) : ds.length ? `${ds.length === 1 ? dfmt(ds[0]) : `${dfmt(ds[0])} – ${dfmt(ds[ds.length - 1])}`} · ${ds.length} day${ds.length === 1 ? '' : 's'}` : '';
  return el('span', {class: 'rng'}, seg, TRP[s.kind] === 'rng' ? rngCtl(days0(), () => redraw()) : null, span ? el('span', {class: 'note', text: span}) : null);   // K chain R2: the shared dates: no event, so a card redraw falls back to render()
}
// ↗ next to the first loom or head group in each table row: load it into this tab's Trend card.
function trendBtn(subj) {
  return el('button', {type: 'button', class: 'trb', title: `Trend for ${subjName(subj)}`, 'aria-label': `Show the trend for ${subjName(subj)}`, text: '↗',
    onclick: (e) => { e.stopPropagation(); const st = TR[TAB] || (TR[TAB] = {subj: null, metric: TRTABS[TAB].metrics[0]}); st.subj = subj; render(); const c = $('#trend-card'); if (c) c.scrollIntoView({behavior: 'smooth', block: 'start'}); }, onkeydown: stopKey});
}
function addRowTrendButtons(root) {
  for (const tr of root.querySelectorAll('tbody > tr')) {
    if (tr.closest('.trendcard')) continue;
    const td = tr.querySelector(':scope > td'); if (!td) continue;
    const a = td.querySelector('button.lk, button.hgl'); if (!a) continue;
    const at = a.parentElement && a.parentElement.classList.contains('lq') ? a.parentElement : a;   // K chain R3: after "Loom n (quality)", not between them
    if (at.nextElementSibling && at.nextElementSibling.classList.contains('trb')) continue;
    if (a.classList.contains('lk')) { const l = +a.dataset.loom; if ((D.machine || {})[l]) at.after(trendBtn({kind: 'loom', loom: l})); }
    else if (a.dataset.w) a.after(trendBtn({kind: 'hg', w: a.dataset.w, hg: a.dataset.hg}));
  }
}

// ---- all-trends dashboard (panel)
// Round L1: ctx = {hg, w, looms} when a loom is opened from a head group's list; its stepper then walks that list.
function openTrends(subj, mode, ctx) { const st = {mode: mode || 'bm'}; pushView(() => trendsView(subj, st, ctx)); }
// The full-size chart of one metric (from the all-trends panel). On a loom it has the loom stepper too.
function trBigView(s, k, label, st, ctx) {
  const {dates} = trDates(s), T = trSeries(s, k, st.mode, dates);
  return {title: `${subjName(s)} · ${label}`, sub: T.M.unit, body: [
    s.kind === 'loom' ? loomStep({loom: s.loom, date: D.latest, ctx, metric: k, where: 'panel', go: (l, dir) => loomStepGo(() => trBigView({kind: 'loom', loom: l}, k, label, st, ctx), dir),
      pick: (ns) => loomStepGo(ns.kind === 'loom' ? () => trBigView(ns, k, label, st) : () => trendsView(ns, st))}) : null,
    el('div', {class: 'toolbar', style: 'margin:0'}, perSeg(s, () => { STACK.pop(); drawPanel(true); }), trWk(s, k === 'hours' && s.kind === 'hg' ? 'looms' : k, st.mode)),
    el('div', {class: 'card'}, T.pts.length ? drawTrend(T, {width: trWidth('panel')}) : null, trBeamNote(s, dates))]};
}
function trendsView(s, st, ctx) {
  const mc = s.kind === 'loom' ? (D.machine || {})[s.loom] || {} : null;
  const {dates, want} = trDates(s);
  const T = {}; for (const k of DASH_METRICS) T[k] = trSeries(s, k, st.mode, dates);
  T.hours = trSeries(s, s.kind === 'loom' ? 'hours' : 'looms', st.mode, dates);
  const last = (k) => { const P = T[k].pts.filter((p) => ok(p.v)); return P.at(-1); };
  // header
  let sub;
  if (s.kind === 'loom') {
    const lr = mainRec((loomRecs(s.loom).get(D.latest)) || []) || (T.erpm.pts.filter((p) => p.r).at(-1) || {}).r;
    sub = [`${mc.width} cm ${mc.type || ''}`, lr ? `on ${lr.hg}` : 'no run on record', lr && lr.beam ? `beam ${lr.beam}` : null, String(mc.width) === '280' && lr ? (pf(mc.width, lr.hg) === 2 ? 'double panna' : 'single panna') : null,
      lr && lr.date !== D.latest ? `powered down on ${dfmt(D.latest)}` : null].filter(Boolean).join(' · ');
  } else {
    const nl = T.erpm.pts.at(-1) ? T.erpm.pts.at(-1).looms : 0;
    sub = [`${s.w} cm`, String(s.w) === '280' ? (pf(s.w, s.hg) === 2 ? 'double panna' : 'single panna') : null, `${nl} loom${nl === 1 ? '' : 's'} on ${dfmt(D.latest)}`].filter(Boolean).join(' · ');
  }
  const b = s.kind === 'hg' ? lbench(s.w, s.hg) : null;
  const per = perSeg(s, () => drawPanel(true));
  const nT = Object.keys(TG).filter((k) => ok(TG[k].rpm) || ok(TG[k].cfm)).length;
  const modeB = (v, text) => el('button', {type: 'button', 'aria-pressed': st.mode === v ? 'true' : 'false', text, onclick: () => { st.mode = v; drawPanel(true); }});
  const mseg = el('div', {class: 'seg', role: 'group', 'aria-label': 'Colour points against'}, modeB('bm', 'Benchmark'), modeB('best', 'Best'), modeB('tgt', `Target (${nT} set)`));
  const notes = [];
  if (dates.length < want) notes.push(`${dates.length} of ${want} days on record.`);
  notes.push(`Reference lines are the latest benchmark, best and target (${dfmt(latestDay())}). Points are coloured against the ${st.mode === 'tgt' ? 'target, or the benchmark where no target is set' : st.mode === 'best' ? 'best, or the benchmark where there is none' : 'benchmark'}; efficiency against the ${f0(EFF_BAD())}% line, warp breaks against the beam line, weft breaks against the weft benchmark.`);
  // scorecard
  const tiles = el('div', {class: 'trtiles'}, ...[...DASH_METRICS, 'hours'].map((k) => {
    const S2 = T[k], p = last(k), M = S2.M;
    let arrow = null;
    if (p && p.worse != null) arrow = el('span', {class: p.worse ? 'up-bad' : 'up-good', text: p.worse ? (M.hi ? ' ▼ worse' : ' ▲ worse') : ' ✓ ok'});
    const label = k === 'hours' ? (s.kind === 'loom' ? 'Run hours' : 'Looms running') : M.label;
    return el('button', {type: 'button', class: 'trtile', onclick: () => { const t = document.getElementById('trc-' + k); if (t) t.scrollIntoView({behavior: 'smooth', block: 'start'}); }},
      el('div', {class: 'label', text: label}), el('div', {class: 'big'}, p ? M.fmt(p.v) : '—', arrow), trND(S2, p) ? el('div', {class: 'note', text: trND(S2, p)}) : null,
      el('div', {class: 'note', text: k === 'hours' ? `avg ${M.fmt(S2.per)} ${s.kind === 'loom' ? 'h a day' : 'looms a day'}` : `period ${M.fmt(S2.per)} · ${M.unit}${trNP(S2) ? ` · ${trNP(S2)}` : ''}`}));
  }));
  // charts
  const small = (k, label) => {
    const S2 = T[k];
    const big = () => pushView(() => trBigView(s, k, label, st, ctx));
    return el('div', {class: 'card', id: 'trc-' + k},
      el('div', {class: 'cardhead'}, el('h3', {text: label}), el('span', {class: 'note', text: S2.M.unit})),
      drawTrend(S2, {compact: true, width: trWidth('panel-small'), onPoint: () => big()}),
      el('div', {class: 'trfoot'}, trSummary(S2), el('button', {class: 'link', type: 'button', text: 'Full size ›', onclick: big})));
  };
  const charts = el('div', {class: 'trgrid'}, ...DASH_METRICS.map((k) => small(k, TM[k].label)), small('hours', s.kind === 'loom' ? 'Hours run, stopped, powered down' : 'Looms running'));
  // records
  let recs;
  const ds = new Set(dates);
  if (s.kind === 'loom') {
    const R = (dates.beam ? beamRecs(D, dates.beam) : (D.loomdays || []).filter((x) => x.loom === s.loom && ds.has(x.date))).sort((a, c) => c.date.localeCompare(a.date) || c.run - a.run);
    recs = card(`Loom-days in this period · ${R.length}`, 'The records behind the charts', R.length ? runTable(R, mc.width, null, {hgCol: true, noLoom: true}) : el('div', {class: 'empty', text: 'No loom-day in this period. Next: pick another period above.'}));
  } else {
    const L = (D.loomdays || []).filter((x) => ds.has(x.date) && String(x.width) === String(s.w) && x.hg === s.hg && x.run >= MIN_RUN());
    const by = new Map(); for (const x of L) { if (!by.has(x.loom)) by.set(x.loom, []); by.get(x.loom).push(x); }
    const rows = [...by.entries()].map(([loom, R]) => ({loom, R, A: agg(R), days: new Set(R.map((x) => x.date)).size})).filter((r) => r.A).sort((a, c) => c.A.cfm - a.A.cfm);
    recs = card(`Looms on ${s.hg} in this period · ${rows.length}`, `Period figures per loom (loom-days of ${MIN_RUN()} min or more). Open a loom for its own trends.`,
      table(['Loom', ['Days', 'ran'], ['RPM', 'machine picks/min'], ['Eff', '%'], ['Eff. RPM', 'RPM × eff'], ['CFM', 'ft³/min running'], ['Air', 'ft³/1,000 picks'], ['Main max', 'kgf/cm²'], ['Warp breaks', 'a day'], ['Weft breaks', 'a day']],
        rows.map((r) => [el('span', {}, el('button', {type: 'button', class: 'lk', 'data-loom': String(r.loom), text: String(r.loom), onclick: (e) => openTrends({kind: 'loom', loom: r.loom}, st.mode, lsListCtx({hg: s.hg, w: s.w}, e.currentTarget))}), el('div', {class: 'note', text: r.R[0].type || ''})),
          r.days, f0(r.A.rpm), f1(r.A.eff), f0(r.A.erpm), f1(r.A.cfm), f1(r.A.apk), f2(Math.max(...r.R.map((x) => x.main_max || 0)) || null), brkDayC(r.A.warpRate, r.A.warp, r.A.warpK), brkDayC(r.A.weftRate, r.A.weft, r.A.weftK)]), [1, 2, 3, 4, 5, 6, 7, 8, 9]));
  }
  return {title: `${subjName(s)} · all trends`, sub,
    body: [s.kind === 'loom' ? loomStep({loom: s.loom, date: D.latest, ctx, metric: null, where: 'panel', go: (l, dir) => loomStepGo(() => trendsView({kind: 'loom', loom: l}, st, ctx), dir),
      pick: (ns) => loomStepGo(() => trendsView(ns, st))}) : null,
      el('div', {class: 'toolbar', style: 'margin:0'}, trSearch(s, true, (ns) => { STACK[STACK.length - 1] = () => trendsView(ns, st); drawPanel(); })),
      el('div', {class: 'toolbar', style: 'margin:0'}, per, mseg, s.kind === 'hg' ? benchTag(b) : null,
        s.kind === 'loom' ? el('button', {class: 'link', type: 'button', text: `${loomQ(s.loom, D.latest)} on ${dfmt(D.latest)} ›`, onclick: () => openLoom(s.loom, D.latest)}) : el('button', {class: 'link', type: 'button', text: `Looms on ${dfmt(D.latest)} ›`, onclick: () => openHg(s.hg, s.w, D.latest)}), trWk(s, 'erpm', st.mode)),
      el('p', {class: 'note', style: 'margin:0', text: notes.join(' ')}), trBeamNote(s, dates),
      ...(dates.beam && !dates.length ? [] : [tiles, trRefToggles(trRefKeys(Object.values(T)), null), charts, compTrendBlock(s, dates), recs])]};
}
// Compact 7-day trend for the head group panel (LD: a loom has its own page, app/loomdash.js, its days there).
function panelTrend(s) {
  const m = (TR[TAB] && TR[TAB].metric) || (TRTABS[TAB] ? TRTABS[TAB].metrics[0] : 'erpm');
  const mm = m === 'hours' ? 'erpm' : m;
  const T = trSeries(s, mm, TRTABS[TAB] ? TRTABS[TAB].mode() : 'bm', days0().slice(-7));
  return card(`${TM[mm].label}, last 7 days`, T.M.unit, drawTrend(T, {width: trWidth('panel'), height: 210}),
    el('button', {class: 'link', type: 'button', text: 'View all trends ›', onclick: () => openTrends(s, TRTABS[TAB] ? TRTABS[TAB].mode() : 'bm')}));
}
let trResizeW = window.innerWidth;
window.addEventListener('resize', () => {
  const w = window.innerWidth; if (Math.abs(w - trResizeW) < 60) return; trResizeW = w;
  clearTimeout(window.__trT); window.__trT = setTimeout(() => { if (D && TRTABS[TAB] && !busyEditing('#gsearch') && !busyEditing('.trsearch')) render(); if (dlg && dlg.open) drawPanel(true); }, 200);
});
