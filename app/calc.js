// W2 Looms · app/calc.js — Pure calculations behind the comparison visuals (heat grids, floor ladder, beams, calendars,
// cost types). No DOM and no page state: each function takes plain records and returns plain records, so
// tests/test_calc.py can run them under Node on hand-made inputs. Loaded after model.js (uses ok and agg).
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step).
'use strict';

// ---- gap to a reference, for the heat grids. p = (now − reference) ÷ reference × 100, signed the way the value sits
// (+ above, − below); worse says whether that side is the bad one for the metric (hi = higher is better).
function gapPct(now, ref, hi) {
  if (!ok(now) || !ok(ref) || ref === 0) return null;
  const p = (now - ref) / Math.abs(ref) * 100;
  return {p, worse: Math.abs(p) < 1e-9 ? false : hi ? p < 0 : p > 0};
}
// Round C1 (Divyam, 28 Nov 2026, audit #5): the colour strength of a gap, 0 to 1, in five fixed bands of the gap's size (under
// 2%, 2–5%, 5–10%, 10–25%, 25% or more), so a colour means the same from day to day and period to period. Round E1 (audit
// H1): the four steps are the Settings tab's gap_bands_pct (four rising numbers; LIM falls back to 2, 5, 10, 25 otherwise).
const heatBands = () => LIM('gap_bands_pct');
const HEAT_LV = [0.1, 0.3, 0.55, 0.8, 1];
const heatPc = (x) => (Math.round(x * 100) / 100).toLocaleString('en-IN') + '%';
const heatBandTxt = () => { const b = heatBands(); return [`under ${heatPc(b[0])}`, `${b[0]}–${heatPc(b[1])}`, `${b[1]}–${heatPc(b[2])}`, `${b[2]}–${heatPc(b[3])}`, `${heatPc(b[3])} or more`]; };
const heatBand = (p) => { if (!ok(p)) return null; const B = heatBands(), a = Math.abs(p); let i = 0; while (i < B.length && a >= B[i]) i++; return i; };
const heatLevel = (p) => !ok(p) ? 0 : HEAT_LV[heatBand(p)];
// Round E1 (audit H1): a gap smaller than the Settings tab's gap_none_pct either side (0.05%) has no colour and reads ±
const gapNone = (p) => Math.abs(p) < LIM('gap_none_pct');

// ---- Round E1 (audit W1/Q8, Divyam 29 Nov 2026): the Month to date card's daily averages (every line, the cut piece loss,
// the total, Average looms) divide by the month's costing days up to the day shown, on both bases: a day left out of costing
// (a day rule) or with no costing file is not one. days: the costing days' dates (any order); d: the day shown.
// Returns {n, cal, out}: costing days so far, the day of the month, and the dates of the month so far that are not costing days.
function mtdDays(days, d) {
  if (!d) return {n: 0, cal: 0, out: []};
  const ym = String(d).slice(0, 7), have = new Set((days || []).filter((x) => String(x).slice(0, 7) === ym && x <= d)), cal = +String(d).slice(8, 10), out = [];
  for (let i = 1; i <= cal; i++) { const x = `${ym}-${String(i).padStart(2, '0')}`; if (!have.has(x)) out.push(x); }
  return {n: have.size, cal, out};
}
const mtdDaily = (v, n) => ok(v) && n > 0 ? v / n : null;

// ---- Round C2a (Divyam, 28 Nov 2026, audit #29): the period average a line chart draws as a dotted line, over every day of
// the card's period (L, in day order). s: the series' spec, as the chart's Weekly view adds days up (Costing's aggDays):
//  · s.wk(L): the chart's own sum for a run of days (e.g. the days' rows added up, profit after the loom cost not recovered);
//  · agg 'w': Σ value × weight ÷ Σ weight (per-pick figures, ratios), over the days with a figure and a weight above 0;
//  · agg 'last' (a level such as closing stock) and the default: the mean of the days with a figure.
// A day with no figure, or with a figure but no weight, is left out and counted (n of m), never taken as 0. Under 2 days with
// a figure: no average (null). s.per === false: none (a month-to-date or other running line is already an average).
// Returns {v, n, m}: the average, the days it counts, the days in the period.
function perAvg(L, s) {
  if (!s || s.per === false || !L || !L.length) return null;
  const m = L.length, w = (d) => s.w ? s.w(d) : 1;
  const keep = L.filter((d) => ok(s.get(d)) && (s.agg !== 'w' || (ok(w(d)) && w(d) > 0)));
  const n = keep.length;
  if (n < 2) return null;
  let v;
  if (s.wk) v = s.wk(L);
  else if (s.agg === 'w') { const W = keep.reduce((a, d) => a + w(d), 0); v = W > 0 ? keep.reduce((a, d) => a + s.get(d) * w(d), 0) / W : null; }
  else v = keep.reduce((a, d) => a + s.get(d), 0) / n;
  return ok(v) ? {v, n, m} : null;
}
const perLabel = (p, fmt) => `avg ${fmt(p.v)} · ${p.n} of ${p.m} day${p.m === 1 ? '' : 's'}`;

// ---- Pressure: the floor ladder. looms: [{loom, hg, width, main, ref}], every loom on the compressor. At each step the
// loom setting the floor is brought down to its reference (lowest loom number first on a tie) and the floor is worked out
// again. The ladder stops after `max` steps, or when a loom at the floor cannot come down (no reference, or already at or
// below it): `held` names it. drop = how far that step lowered the floor (0 when another loom sits at the same level).
// K4 (K chain R1, audit B2): a main pressure of 0 (or below) is not a reading: the loom file had no pressure for it.
const pRead = (v) => ok(v) && v > 0;
// In place on a day's data (show, loader.js), once: pressure.looms keeps the looms with a reading (pressure.noread lists the
// others) and a floor of 0 becomes a gap (floor null, no loom named), so no tile, card, chart or ladder shows 0.00 kgf/cm².
function pressRead(data) {
  const P = data && data.pressure;
  if (!P || Array.isArray(P.noread)) return data;
  const L = P.looms || [];
  P.noread = L.filter((l) => !pRead(l.main)).map((l) => l.loom);
  P.looms = L.filter((l) => pRead(l.main));
  P.floor = (P.floor || []).map((f) => pRead(f.floor) ? f : {...f, floor: null, loom: null, hg: null});
  return data;
}
function floorLadder(looms, max = 5) {
  const L = (looms || []).filter((l) => pRead(l.main));
  if (!L.length) return {now: null, steps: [], held: null, after: null};
  const cur = new Map(L.map((l) => [l.loom, l.main]));
  const top = () => Math.max(...cur.values());
  const now = top();
  let floor = now, held = null;
  const steps = [];
  while (steps.length < max) {
    const at = L.filter((l) => Math.abs(cur.get(l.loom) - floor) < 1e-9).sort((a, b) => a.loom - b.loom);
    const stuck = at.find((l) => !(ok(l.ref) && l.ref < cur.get(l.loom) - 1e-9));
    if (stuck) { held = {loom: stuck.loom, hg: stuck.hg, width: stuck.width, main: cur.get(stuck.loom), why: !ok(stuck.ref) ? 'no reference' : 'at or below its reference'}; break; }
    const fix = at[0];
    cur.set(fix.loom, fix.ref);
    const nf = top();
    steps.push({loom: fix.loom, hg: fix.hg, width: fix.width, from: fix.main, to: fix.ref, before: floor, floor: nf, drop: floor - nf});
    floor = nf;
  }
  return {now, steps, held, after: floor};
}

// ---- Warp breaks by beam. recs: loom-day records (run ≥ min_run_min (60) minutes already applied). One row per loom and beam:
// breaks ÷ machine picks × 100,000 over every day the beam ran. idOf(record) → {id, no, life}: which beam it ran on (BM3: beamOfRec, the loom and
// the day the beam went on); without it, the number in the record. recs: the beam's records.
const beamOwnNo = (x) => x.beam ? {id: x.beam, no: x.beam} : null;
function beamStats(recs, idOf = beamOwnNo) {
  const by = new Map();
  for (const x of recs || []) {
    const o = idOf(x); if (!o) continue;
    const k = x.loom + '|' + o.id;
    let b = by.get(k);
    if (!b) by.set(k, b = {loom: x.loom, beam: o.no, id: o.id, life: o.life || null, recs: [], hg: x.hg, width: x.width, dates: new Set(), picks: 0, warp: 0, first: x.date, last: x.date});
    b.recs.push(x); if (o.life && !b.life) { b.life = o.life; b.beam = o.no; }
    b.dates.add(x.date); b.picks += x.picks || 0; b.warp += x.warp || 0;
    if (x.date < b.first) b.first = x.date;
    if (x.date >= b.last) { b.last = x.date; b.hg = x.hg; }
  }
  return [...by.values()].map((b) => ({...b, days: b.dates.size, dates: [...b.dates].sort(), rate: b.picks > 0 ? b.warp / b.picks * 1e5 : null, k: brkK(b.picks, recMin(b.recs))}))
    .sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || a.loom - b.loom || a.beam.localeCompare(b.beam));
}
// The beam each loom carries now: the beam of its latest record (the longer-running one when a day has two). A beam that has
// been changed out is history and no longer actionable (Divyam, 10 Nov 2026), so the warp tab lists only these.
function currentBeams(recs, idOf = beamOwnNo) {   // → Map loom → the beam's id (its number without idOf)
  const cur = new Map();
  for (const x of recs || []) {
    const o = idOf(x); if (!o) continue;
    const c = cur.get(x.loom);
    if (!c || x.date > c.date || (x.date === c.date && (x.run || 0) > c.run)) cur.set(x.loom, {date: x.date, run: x.run || 0, beam: o.id});
  }
  return new Map([...cur].map(([l, c]) => [l, c.beam]));
}

// ---- dates
const addDays = (d, k) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);   // b − a, in days
const weekStart = (d) => { const t = new Date(d + 'T00:00:00Z'); return addDays(d, -((t.getUTCDay() + 6) % 7)); };

// ---- Data health: one cell per calendar day for the n days ending on `end`. days: [{date, status}] from the daily run.
// status: complete; missing (a file came but the day is not complete, or no file came and a later day did); later
// (after the newest day with a file: not in yet); before (before the oldest day on record).
function dayCalendar(days, end, n = 30) {
  const st = new Map((days || []).map((d) => [d.date, d.status]));
  const newest = (days || []).reduce((a, d) => d.date > a ? d.date : a, ''), oldest = (days || []).reduce((a, d) => !a || d.date < a ? d.date : a, '');
  const out = [];
  for (let k = n - 1; k >= 0; k--) {
    const date = addDays(end, -k), s = st.get(date);
    out.push({date, status: s === 'complete' ? 'complete' : s ? 'missing' : date > newest ? 'later' : date < oldest ? 'before' : 'missing', raw: s || null});
  }
  return out;
}
// Files the daily run looked at, per folder day and status: {date: {ingested: 2, quarantined: 1, ...}}.
function filesPerDay(files) {
  const out = {};
  for (const f of files || []) { const d = f.folder_date || f.date; if (!d) continue; const o = out[d] = out[d] || {}; o[f.status || 'other'] = (o[f.status || 'other'] || 0) + 1; }
  return out;
}

// ---- Costing: cost per pick split by cost type, in paise. Each type = its lines' rupees ÷ picks; cut = cut-piece loss ÷
// picks. They add up to the headline cost per pick whenever the day's lines add up to its total (the Files check).
const COST_TYPES = ['fixed', 'attendance', 'output', 'lumpy'];
function costTypes(day) {
  if (!day || !(day.picks > 0)) return null;
  const P = day.picks * 1e5, o = {fixed: 0, attendance: 0, output: 0, lumpy: 0};
  for (const l of day.lines || []) { const t = COST_TYPES.includes(l.t) ? l.t : 'lumpy'; o[t] += (l.a || 0) / P * 100; }
  o.cut = (day.cut || 0) / P * 100;
  o.sum = COST_TYPES.reduce((a, t) => a + o[t], 0) + o.cut;
  return o;
}
// The same over a list of days (a week): rupees summed, then ÷ the days' picks.
function costTypesOf(days) {
  const L = (days || []).filter((d) => d && d.picks > 0);
  if (!L.length) return null;
  const sum = {picks: L.reduce((a, d) => a + d.picks, 0), cut: L.reduce((a, d) => a + (d.cut || 0), 0), lines: L.flatMap((d) => d.lines || [])};
  return costTypes(sum);
}

// ---- B grade: a head group × period grid of B-grade share (latest day on its own, the rest in 7-day blocks).
// days: [{date, reg}] (reg = the register was read that day); reg: [{date, hg, m}]; hgM: {date: {hg: produced metres}}.
// Share = B-grade metres ÷ produced metres of the head group in that week, register days only.
function hgWeekShare(days, reg, hgM) {
  const regDays = (days || []).filter((d) => d.reg).map((d) => d.date).sort();
  const weeks = [...new Set(regDays.map(weekStart))];
  return hgBucketShare(weeks.map((w) => regDays.filter((d) => weekStart(d) === w)), reg, hgM, weeks);
}
// The register days of a period split so the LATEST day stands alone at the right, and the days before it fall in 7-day
// blocks counted back from the day before it (the oldest block may be shorter). Divyam, 10 Nov 2026: the latest data on its
// own, the rest of the period separately. Returns [[dates], …] oldest first, the last one being [latest].
function latestBuckets(days) {
  const R = (days || []).filter((d) => d.reg).map((d) => d.date).sort();
  if (!R.length) return [];
  const last = R.at(-1), rest = R.slice(0, -1), out = [];
  if (rest.length) {
    const end = addDays(last, -1);
    const by = new Map();
    for (const d of rest) { const k = Math.floor(daysBetween(d, end) / 7); if (!by.has(k)) by.set(k, []); by.get(k).push(d); }
    for (const k of [...by.keys()].sort((a, b) => b - a)) out.push(by.get(k));
  }
  out.push([last]);
  return out;
}
// B-grade share of each head group in each bucket of register days (buckets: [[dates]]), and over all of them.
function hgBucketShare(buckets, reg, hgM, ids) {
  const cell = {};   // hg -> bucket index -> {m, prod}
  const idx = new Map(); buckets.forEach((L, i) => L.forEach((d) => idx.set(d, i)));
  const get = (hg, i) => { const c = cell[hg] = cell[hg] || {}; return c[i] = c[i] || {m: 0, prod: 0}; };
  for (const [d, i] of idx) for (const [hg, m] of Object.entries((hgM || {})[d] || {})) get(hg, i).prod += m || 0;
  for (const e of reg || []) if (idx.has(e.date)) get(e.hg, idx.get(e.date)).m += e.m || 0;
  const rows = Object.keys(cell).map((hg) => {
    const cells = buckets.map((_, i) => { const c = cell[hg][i]; const id = ids ? ids[i] : i; return c ? {week: id, m: c.m, prod: c.prod, pct: c.prod > 0 ? 100 * c.m / c.prod : null} : {week: id, m: 0, prod: 0, pct: null}; });
    const m = cells.reduce((a, c) => a + c.m, 0), prod = cells.reduce((a, c) => a + c.prod, 0);
    return {hg, cells, m, prod, pct: prod > 0 ? 100 * m / prod : null};
  }).filter((r) => r.prod > 0 || r.m > 0).sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || b.m - a.m || a.hg.localeCompare(b.hg));
  return {weeks: ids || buckets.map((_, i) => i), buckets, rows};
}

// ---- top k layers of a stacked chart by their total; the rest are added into one "Other" layer.
// layers: [{name, vals}] with vals aligned on the same days.
function topLayers(layers, k, otherName = 'Other') {
  const tot = (l) => l.vals.reduce((a, v) => a + (ok(v) ? v : 0), 0);
  const L = (layers || []).filter((l) => tot(l) > 0).sort((a, b) => tot(b) - tot(a) || a.name.localeCompare(b.name));
  if (L.length <= k + 1) return L;
  const rest = L.slice(k), n = L[0].vals.length;
  return [...L.slice(0, k), {name: otherName, other: rest.length, vals: Array.from({length: n}, (_, i) => rest.reduce((a, l) => a + (ok(l.vals[i]) ? l.vals[i] : 0), 0))}];
}

// ---- Rounded figures that still add up: each value to `dec` decimals, then the units lost to rounding go to the values with
// the largest remainders, so the shown figures sum exactly to the rounded total (the bridges' effects on screen).
function balanced(vals, dec = 2) {
  const k = Math.pow(10, dec), raw = vals.map((v) => (ok(v) ? v : 0) * k);
  const fl = raw.map(Math.floor), want = Math.round(raw.reduce((a, v) => a + v, 0));
  let left = want - fl.reduce((a, v) => a + v, 0);
  const order = raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const out = fl.slice();
  for (let j = 0; left > 0 && j < order.length; j++, left--) out[order[j][1]] += 1;
  return out.map((v) => v / k);
}

// ---- 12 Nov 2026 round
// B grade in rupees from the plant's B.LOSS table (12 Nov 2026, Divyam): the pipeline gives each register entry its metres
// × its quality's rupees per metre in that day's B.LOSS (50% of the quality's rate) as e.rs. An entry without one (B.LOSS not
// read that day, or no line for its quality) stays unvalued (null: a gap, never ₹0).
function bgEntryRs(entries) {
  return (entries || []).map((e) => e && ok(e.rs) ? e.rs : null);
}
// Summed by a key of the entry (head group, loom): {key: {rs, miss}}; rs is null when no entry of the key could be valued.
function bgRsBy(entries, keyOf) {
  const v = bgEntryRs(entries), out = {};
  (entries || []).forEach((e, i) => { const k = keyOf(e), o = out[k] || (out[k] = {rs: null, miss: 0}); if (ok(v[i])) o.rs = (o.rs || 0) + v[i]; else o.miss++; });
  return out;
}
// Savings as paise per pick of the whole floor (CFM tab, 12 Nov 2026): each row's rupees ÷ the floor's picks, so the rows
// add up to the floor's total paise per pick saved. null where rupees or picks are missing.
function floorPaise(rupees, picks) {
  const each = rupees.map((r) => ok(r) && picks > 0 ? 100 * r / picks : null);
  const tot = rupees.filter(ok).reduce((a, r) => a + r, 0);
  return {each, total: picks > 0 && rupees.some(ok) ? 100 * tot / picks : null};
}

// ---- Sheet checks on the Costing tab (Divyam, 14 Nov 2026; owner only). Three sources, three names on screen:
//   "Plant file"  = the plant's costing.xlsx as uploaded (app_data 'cost_checks', days[d].plant);
//   "Recomputed"  = the CPP task's corrected tab (the plant's own entries with per-pick, progressives, totals and cost per pick
//                   worked out again), the Plant file basis of the app-wide switch (COST.days_entered);
//   Realisation and profit use "Recomputed + power fix" (COST.days), which these cards do not compare.
// A missing figure is a gap: its difference is null (shown "—"), never 0.
// Under these the two sides agree: rupees, the files' 2-decimal rounding; picks, the app data's lakh to 4 decimals (±5 picks);
// paise per pick, the files' 5-decimal rupees.
// Round E1 (audit H1): the Settings tab's sc_tol_rs (owner only), sc_tol_picks and sc_tol_paise (₹0.50, 10 picks, 0.001 paise when built)
const SC_TOL = {get rs() { return LIM('sc_tol_rs'); }, get picks() { return LIM('sc_tol_picks'); }, get paise() { return LIM('sc_tol_paise'); }};
const scDiff = (p, c, unit) => !ok(p) || !ok(c) ? {d: null, state: 'gap'} : (Math.abs(p - c) < SC_TOL[unit] ? {d: p - c, state: 'agree'} : {d: p - c, state: 'differ'});

// The plant's lines, same-named lines added together (OPERATOR appears twice), as the pipeline's line_map does for the
// recomputed side. lines: [[name, amount, progressive, month total]]. A null in any copy of a line keeps that figure null.
function scPlantLines(lines) {
  const out = new Map();
  for (const [n, a, prog, mt] of lines || []) {
    const o = out.get(n);
    if (!o) { out.set(n, {n, a: ok(a) ? a : null, prog: ok(prog) ? prog : null, mt: ok(mt) ? mt : null}); continue; }
    o.a = ok(o.a) && ok(a) ? o.a + a : null; o.prog = ok(o.prog) && ok(prog) ? o.prog + prog : null; o.mt = ok(o.mt) && ok(mt) ? o.mt + mt : null;
  }
  return out;
}

// Plant file vs recomputed for one day. plant = cost_checks days[d].plant ({lines, total, prog_total, month_total, picks, prog_picks,
// month_picks, cpp, fcpp}: rupees, picks, rupees per pick); day = the Recomputed day (COST.days_entered: lines {n, a, prog, mt},
// total, prog_total, mtd.amount, picks and mtd.picks in lakh, cpp_ex and fcpp in paise). One row per figure:
// {line, fig: 'Day' | 'Progressive' | 'Month', unit, plant, corr, d, state}; the statement's totals first, then the lines.
// Order: differing rows (totals, then the biggest difference), then gaps, then the rows that agree in statement order.
// adj (optional) = sheetAdjust(...) for that day: the expected part of the file's Progressive and Month figures under the day
// rules; with it, and with the plant's POWER (COMPRESSOR) counted again in TOTAL AMOUNT (scCompPart), each row carries exp
// (expected part, null when it cannot be worked out) and left (difference − expected), and a difference that is all expected
// gets state 'expected' instead of 'differ'.
function sheetPlantVs(plant, day, adj) {
  if (!plant || !day) return null;
  const rows = [], add = (line, fig, unit, p, c, total, e) => {
    const r = {line, fig, unit, plant: ok(p) ? p : null, corr: ok(c) ? c : null, total: !!total, ...scDiff(p, c, unit)};
    rows.push(scExpect(r, e === undefined ? 0 : e, unit));
  };
  const lk = (x) => ok(x) ? x * 1e5 : null, pz = (x) => ok(x) ? x * 100 : null;
  const m = day.mtd || {};
  const at = adj ? adj.total : 0, al = (n) => !adj ? 0 : !ok(adj.total) ? null : ((adj.lines[n] || {}).total || 0);
  const plus = (a, b) => ok(a) && ok(b) ? a + b : null;
  add('TOTAL AMOUNT', 'Day', 'rs', plant.total, day.total, true, scCompPart(plant, 'a'));
  add('TOTAL AMOUNT', 'Progressive', 'rs', plant.prog_total, day.prog_total, true, plus(at, scCompPart(plant, 'prog')));
  add('TOTAL AMOUNT', 'Month', 'rs', plant.month_total, m.amount, true, plus(at, scCompPart(plant, 'mt')));
  add('PICK', 'Day', 'picks', plant.picks, lk(day.picks), true);
  add('PICK', 'Month', 'picks', plant.month_picks, lk(m.picks), true, adj ? adj.picks : 0);
  add('COST PER PICK', 'Day', 'paise', pz(plant.cpp), day.cpp_ex, true);
  add('COST PER PICK (FOLDED)', 'Day', 'paise', pz(plant.fcpp), day.fcpp, true);
  const P = scPlantLines(plant.lines), C = new Map((day.lines || []).map((l) => [l.n, l]));
  const names = [...P.keys(), ...[...C.keys()].filter((n) => !P.has(n))];
  for (const n of names) {
    const p = P.get(n) || {}, c = C.get(n) || {};
    add(n, 'Day', 'rs', p.a, c.a); add(n, 'Progressive', 'rs', p.prog, c.prog, false, al(n)); add(n, 'Month', 'rs', p.mt, c.mt, false, al(n));
  }
  const rank = {differ: 0, gap: 1, expected: 2, agree: 3};
  const idx = new Map(rows.map((r, i) => [r, i]));
  const big = (r) => Math.abs(ok(r.left) ? r.left : r.d);
  rows.sort((a, b) => rank[a.state] - rank[b.state] || (a.state === 'differ' ? (b.total - a.total) || big(b) - big(a) : 0) || idx.get(a) - idx.get(b));
  const n = (s) => rows.filter((r) => r.state === s).length;
  return {rows, differ: n('differ'), gap: n('gap'), agree: n('agree'), expected: n('expected')};
}

// A row's expected part: exp (0 = none, null = cannot be worked out) and left = difference − exp. A differing row whose
// difference is all expected becomes 'expected'. Gaps and agreeing rows keep their state.
function scExpect(r, e, unit) {
  r.exp = ok(e) ? e : (e === null ? null : 0);
  r.left = ok(r.d) && ok(r.exp) ? r.d - r.exp : (ok(r.d) && r.exp === null ? null : r.d);
  if (r.state === 'differ' && ok(r.exp) && Math.abs(r.exp) >= SC_TOL[unit] && Math.abs(r.left) < SC_TOL[unit]) r.state = 'expected';
  return r;
}

// ---- Day rules (Config Sheet Settings tab; Diwali break, Divyam 14 Nov 2026). rules = cost_checks.json `rules`:
// {excluded, reason, double, double_except, double_extra}. Excluded days are left out of costing; the plant still carries their
// amounts in its month totals. Double-pay days are costed single; the plant books the double (the day's single amount on every
// line above the salary TOTAL except double_except, plus double_extra) into the next day's PROGRESSIVE. Both are an expected
// part of the file's month totals, not errors; a double-pay line the plant booked differently is a reconciliation issue.
// Mirrors pipeline/day_rules.py and costing.py mtd_expected (the notification); cpp.py's validator checks the same carry.
const drKey = (n) => String(n == null ? '' : n).replace(/\s+/g, '').toUpperCase();
function drIsDouble(name, above, R) {
  const k = drKey(name);
  return (above && !(R.double_except || []).includes(k)) || (R.double_extra || []).includes(k);
}

// The expected part of the plant file's PROGRESSIVE and TOTAL columns on day d (both carry it): the plant's day amounts on the
// excluded days of the month before d, and the correct double for the double-pay days of the month before d. cc = cost_checks
// days ({date: {plant}}). null when no rule touches the month before d. A day the rules need whose plant file is not read
// (or whose salary TOTAL could not be placed) is listed in missing, and every figure is then null: never guessed.
function sheetAdjust(cc, R, d) {
  if (!R || !d || !cc) return null;
  const ym = d.slice(0, 7), exs = R.excluded || [];
  const ex = exs.filter((x) => x.slice(0, 7) === ym && x < d).sort();
  const db = (R.double || []).filter((x) => x.slice(0, 7) === ym && x < d && !exs.includes(x)).sort();
  if (!ex.length && !db.length) return null;
  const lines = {}, missing = [];
  const add = (n, k, v) => { const o = lines[n] || (lines[n] = {line: n, excl: 0, dbl: 0, total: 0}); o[k] += v; o.total += v; };
  let picks = 0;
  for (const x of ex) {
    const p = (cc[x] || {}).plant;
    if (!p) { missing.push(x); continue; }
    for (const [n, a] of p.lines || []) if (ok(a) && a) add(n, 'excl', a);
    picks = ok(picks) && ok(p.picks) ? picks + p.picks : null;   // the plant's PICK month figure carries them too
  }
  for (const x of db) {
    const p = (cc[x] || {}).plant;
    if (!p || !ok(p.above)) { missing.push(x); continue; }
    (p.lines || []).forEach(([n, a], i) => { if (ok(a) && a && drIsDouble(n, i < p.above, R)) add(n, 'dbl', a); });
  }
  const known = !missing.length, sum = (k) => Object.values(lines).reduce((t, o) => t + o[k], 0);
  return {excluded: ex, doubled: db, reason: R.reason || '', missing: missing.sort(), lines: known ? lines : {},
          excl: known ? sum('excl') : null, dbl: known ? sum('dbl') : null, total: known ? sum('total') : null, picks: known ? picks : null};
}

// The plant's POWER (COMPRESSOR) counted again in its TOTAL AMOUNT for one figure ('a' day, 'prog', 'mt' month): the part of
// TOTAL AMOUNT its own lines do not explain, when that equals the compressor line's amount, progressive or month total (within
// ₹1). Expected: the compressor is inside POWER and never a cost (8 Nov 2026), but the plant's TOTAL AMOUNT counted it (in the
// day figure before 10 Nov, in the progressive since). 0 otherwise.
function scCompPart(plant, fig) {
  const c = plant && plant.comp, col = {a: 1, prog: 2, mt: 3}[fig];
  const tot = plant ? {a: plant.total, prog: plant.prog_total, mt: plant.month_total}[fig] : null;
  if (!c || !ok(tot)) return 0;
  let sum = 0;
  for (const l of plant.lines || []) { if (!ok(l[col])) return 0; sum += l[col]; }
  const rest = tot - sum;
  return [c.a, c.prog, c.mt].some((v) => ok(v) && Math.abs(v) >= SC_TOL.rs && Math.abs(rest - v) <= 1) ? rest : 0;
}

// The previous day's double pay in day d's PROGRESSIVE, line by line (rows of the statement, the 2nd OPERATOR as its own row):
// expected = the previous plant day's single amount on a double-pay line (else 0), added = d's PROGRESSIVE − the previous
// day's TOTAL column, gap = added − expected. The previous plant day is the latest one read before d (an excluded day too);
// null unless it is a double-pay day. rows null (with why) when either file or the salary TOTAL's place is missing.
// Rows: the misses (gap of ₹0.50 or more) biggest first, then the lines that carry the double as they should.
function sheetDoublePay(cc, R, d) {
  if (!R || !(R.double || []).length || !cc || !d) return null;
  const p = Object.keys(cc).filter((x) => x < d && x.slice(0, 7) === d.slice(0, 7) && cc[x] && cc[x].plant).sort().pop();
  if (!p || !R.double.includes(p)) return null;
  const P = cc[p].plant, T = (cc[d] || {}).plant;
  if (!T) return {from: p, rows: null, why: 'the plant file for this day has not been read'};
  if (!ok(P.above)) return {from: p, rows: null, why: `the salary TOTAL could not be placed in the ${p} file`};
  const occ = (L) => { const c = {}; return (L || []).map(([n, a, prog, mt], i) => ({n, a, prog, mt, i, k: (c[n] = (c[n] || 0) + 1)})); };
  const PR = occ(P.lines), TR = occ(T.lines);
  const rows = [];
  for (const t of TR) {
    const q = PR.find((x) => x.n === t.n && x.k === t.k);
    const exp = q && ok(q.a) && q.a && drIsDouble(t.n, q.i < P.above, R) ? q.a : 0;
    const added = q && ok(t.prog) && ok(q.mt) ? t.prog - q.mt : null;
    const gap = ok(added) ? added - exp : null;
    if (exp || !ok(gap) || Math.abs(gap) >= SC_TOL.rs)
      rows.push({line: t.n, nth: t.k, expected: exp, added, gap, state: !ok(gap) ? 'gap' : Math.abs(gap) < SC_TOL.rs ? 'agree' : 'differ', i: t.i});
  }
  const misses = rows.filter((r) => r.state === 'differ').sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap) || a.i - b.i);
  const rest = rows.filter((r) => r.state !== 'differ');
  const s = (L, f) => L.reduce((t, r) => t + (ok(r[f]) ? r[f] : 0), 0);
  return {from: p, rows: [...misses, ...rest], misses: misses.length, expected: s(rows, 'expected'), added: s(rows, 'added'),
          short: s(misses.filter((r) => r.gap < 0), 'gap'), over: s(misses.filter((r) => r.gap > 0), 'gap'), net: s(misses, 'gap')};
}

// Month to date, file vs correct, on day `date`. plant = that day's plant file (its TOTAL column is the file's month to date);
// days = the Recomputed days (any order). Correct = the sum of the recomputed day amounts from the 1st to `date`. When a day of
// the month up to `date` is not in `days`, every correct figure is a gap (missing lists those days): it is never filled with 0.
// A line that is not in a day's statement counts 0 for that day (the day is there; the line had no amount).
// lines: the lines whose month total differs, biggest first; rest: what the TOTAL AMOUNT difference has that the lines' don't
// (the file's TOTAL column not adding up its own lines). cpp: month cost per pick (excl. cut piece loss), paise.
// With the day rules (R, adj = sheetAdjust for `date`): the excluded days are left out of the month (not missing), each line's
// row and the total carry the expected part (exp, left, state 'expected' as in sheetPlantVs), comp is the plant's POWER
// (COMPRESSOR) counted again in its TOTAL AMOUNT, and rest is what is left after it.
function sheetMtd(plant, days, date, adj, R) {
  if (!plant || !date) return null;
  const by = new Map((days || []).map((d) => [d.date, d]));
  const month = [], skip = new Set((R && R.excluded) || []);
  for (let k = 1; k <= +date.slice(8, 10); k++) { const x = date.slice(0, 8) + String(k).padStart(2, '0'); if (!skip.has(x)) month.push(x); }
  const missing = month.filter((d) => !by.has(d) || !ok(by.get(d).total));
  const have = !missing.length;
  const corr = new Map();
  if (have) for (const d of month) for (const l of by.get(d).lines || []) corr.set(l.n, (corr.get(l.n) || 0) + (ok(l.a) ? l.a : 0));
  const P = scPlantLines(plant.lines);
  const all = [];
  for (const n of [...P.keys(), ...[...corr.keys()].filter((x) => !P.has(x))]) {
    const file = (P.get(n) || {}).mt, correct = have ? (corr.get(n) || 0) : null;
    const e = !adj ? 0 : !ok(adj.total) ? null : ((adj.lines[n] || {}).total || 0);
    all.push(scExpect({line: n, file: ok(file) ? file : null, correct, ...scDiff(file, correct, 'rs')}, e, 'rs'));
  }
  const tc = have ? month.reduce((a, d) => a + by.get(d).total, 0) : null;
  const tp = have ? month.reduce((a, d) => a + (ok(by.get(d).picks) ? by.get(d).picks * 1e5 : NaN), 0) : null;
  const comp = scCompPart(plant, 'mt');
  const te = !adj ? comp : ok(adj.total) ? adj.total + comp : null;
  const total = scExpect({line: 'TOTAL AMOUNT', file: ok(plant.month_total) ? plant.month_total : null, correct: tc, ...scDiff(plant.month_total, tc, 'rs')}, te, 'rs');
  const big = (r) => Math.abs(ok(r.left) ? r.left : r.d);
  const lines = all.filter((r) => r.state === 'differ').sort((a, b) => big(b) - big(a));
  const expected = all.filter((r) => r.state === 'expected').sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  const gaps = all.filter((r) => r.state === 'gap' && have);
  const sumL = [...lines, ...expected].reduce((a, r) => a + r.d, 0);
  const rest0 = ok(total.d) ? total.d - sumL - comp : null;
  const cppC = have && ok(tp) && tp > 0 ? 100 * tc / tp : null, cppF = ok(plant.cpp_month) ? plant.cpp_month * 100 : null;
  return {days: month.length, missing, total, lines, expected, gaps, comp, adj: adj || null,
          rest: ok(rest0) && Math.abs(rest0) >= SC_TOL.rs ? rest0 : (ok(rest0) ? 0 : null),
          cpp: {file: cppF, correct: cppC, ...scDiff(cppF, cppC, 'paise')}};
}

// The CPP task's checks of the plant's file for one day (cost_checks days[d].checks: {headline, counts, counts_fig, findings,
// more}). null = the day was not validated (a gap). Errors and warnings only, new first, errors before warnings.
// 16 Nov 2026 (Divyam): a finding carries `fig`, the app figure it can change ('' = none, hidden here and counted in `hidden`).
// A day checked before then has counts_fig null and fig null on every finding: classified = false, nothing is hidden.
// mode 'new' (the card opens on it) | 'standing' | 'all' filters the rows; tabs = each button's count. The counts (KPI tiles)
// are the findings that can change a figure (counts_fig; on an older day every finding) and never follow the mode. Counts come
// from the validator's headline and cover every finding, also those past the 40 the Validation tab lists (unlisted).
function sheetChecks(c, mode) {
  if (!c) return null;
  mode = ['new', 'standing', 'all'].includes(mode) ? mode : 'new';
  const sev = {ERROR: 0, WARN: 1};
  const classified = !!c.counts_fig;
  const all = (c.findings || []).filter((f) => f.sev in sev).map((f, i) => ({...f, i}))
    .sort((a, b) => (a.status === 'new' ? 0 : 1) - (b.status === 'new' ? 0 : 1) || sev[a.sev] - sev[b.sev] || a.i - b.i);
  const shown = classified ? all.filter((f) => f.fig !== '' && f.fig !== null && f.fig !== undefined) : all;
  const isNew = (f) => f.status === 'new';
  const pick = {new: shown.filter(isNew), standing: shown.filter((f) => !isNew(f)), all: shown};
  const k = classified ? c.counts_fig : (c.counts || null), kAll = c.counts || null;
  const kn = k ? {new: k.errors_new + k.warnings_new, all: k.errors + k.warnings} : null;
  if (kn) kn.standing = kn.all - kn.new;
  const tabs = kn ? {new: Math.max(kn.new, pick.new.length), standing: Math.max(kn.standing, pick.standing.length), all: Math.max(kn.all, pick.all.length)}
    : {new: pick.new.length, standing: pick.standing.length, all: pick.all.length};
  const hidden = !classified ? 0 : (kAll && k) ? Math.max(0, kAll.errors + kAll.warnings - k.errors - k.warnings) : all.length - shown.length;
  return {rows: pick[mode], mode, classified, counts: k, tabs, hidden,
    unlisted: kn ? Math.max(0, kn[mode] - pick[mode].length) : null, headline: c.headline || ''};
}
// What a Sheet checks finding can change, as the card names it under the message (fig: the validator's labels, ", "-joined).
const SC_FIG = {'cost chain': 'cost per pick made, folded cost and profit', 'file side': 'the Plant file figures in Plant file vs recomputed and Month to date',
  'production': 'production by quality, looms and picks', 'B grade': 'B grade % and rupee impact', 'stock': 'the Stock card',
  'whole day': 'every figure of this day', 'day rules': 'the Day rules card',
  'not classified': 'possibly any figure: this check is new and not yet sorted, so treat it as one that can'};
function scFigText(fig) {
  if (!fig) return '';
  const parts = String(fig).split(', ').filter((x) => x && x !== 'not checked').map((x) => SC_FIG[x] || x);
  return parts.join('; ');
}
const scNotChecked = (f) => !!f && (f.cat === 'validator' || String(f.fig || '').split(', ').includes('not checked'));

// ---- Why cost per pick moved, against a chosen basis (16 Nov 2026, Divyam). Day records are the Costing tab's days
// (costing.json days / days_entered): picks in lakh, total and cut in rupees, looms, lines [{n, a}] in rupees.
// avgDay: the picks-weighted average day of `days`: the mean of picks, total, cut piece loss and each line's rupees (a line
// missing on a day counts ₹0 that day), so its cost per pick = (Σ total + Σ cut) ÷ Σ picks. Looms are averaged only when
// every day has them (else null, and the volume split is not shown).
function avgDay(days) {
  const L = (days || []).filter((d) => d && ok(d.picks) && d.picks > 0 && ok(d.total));
  if (!L.length) return null;
  const n = L.length, mean = (f) => L.reduce((a, d) => a + f(d), 0) / n;
  const names = [...new Set(L.flatMap((d) => (d.lines || []).map((l) => l.n)))];
  const lines = names.map((nm) => ({n: nm, a: mean((d) => (d.lines || []).filter((l) => l.n === nm).reduce((a, l) => a + (ok(l.a) ? l.a : 0), 0))}));
  return {date: null, n, from: L[0].date, to: L[n - 1].date, picks: mean((d) => d.picks), total: mean((d) => d.total), cut: mean((d) => ok(d.cut) ? d.cut : 0),
    looms: L.every((d) => ok(d.looms) && d.looms > 0) ? mean((d) => d.looms) : null, lines};
}
// cppBridge: costing.py bridge() on these records, in paise per pick, so against the day before it gives the pipeline's own
// daily bridge. Volume = the reference's cost (incl. cut piece loss) over the day's picks less the reference's cost per pick;
// each line (and CUT PIECE LOSS) = its change in rupees ÷ the day's picks. The effects add up exactly to the change.
function cppBridge(ref, r) {
  if (!ref || !r || !(ref.picks > 0) || !(r.picks > 0)) return null;
  const P = r.picks * 1e5, Pp = ref.picks * 1e5, cut = (d) => ok(d.cut) ? d.cut : 0, Np = ref.total + cut(ref);
  const amt = (d) => { const m = new Map(); for (const l of d.lines || []) m.set(l.n, (m.get(l.n) || 0) + (ok(l.a) ? l.a : 0)); return m; };
  const lm = amt(r), pl = amt(ref);
  const lines = [...new Set([...lm.keys(), ...pl.keys()])].sort().map((n) => { const d = (lm.get(n) || 0) - (pl.get(n) || 0); return {n, d, e: d / P * 100}; });
  const dc = cut(r) - cut(ref);
  lines.push({n: 'CUT PIECE LOSS', d: dc, e: dc / P * 100});
  lines.sort((a, b) => Math.abs(b.e) - Math.abs(a.e) || (a.n < b.n ? -1 : a.n > b.n ? 1 : 0));
  let vs = null;
  if (ok(r.looms) && r.looms > 0 && ok(ref.looms) && ref.looms > 0) {
    const fromL = (r.looms - ref.looms) * (Pp / ref.looms);
    vs = {looms0: ref.looms, looms1: r.looms, ppl0: Pp / ref.looms, ppl1: P / r.looms, picks_looms: fromL / 1e5, picks_perloom: (P - Pp - fromL) / 1e5, picks_change: (P - Pp) / 1e5};
  }
  return {prev_cpp: Np / Pp * 100, now_cpp: (r.total + cut(r)) / P * 100, volume: (Np / P - Np / Pp) * 100, picks0: ref.picks, picks1: r.picks, lines, vol_split: vs};
}
// MB12: what a day's total holds and none of its lines does (REST_LINE), against the day or average day it is compared with, in paise of the day's own picks like cppBridge's lines: 0 when every line is there on both sides
function bridgeOff(ref, r) { const off = (d) => d.total - (d.lines || []).reduce((a, l) => a + (ok(l.a) ? l.a : 0), 0); return 100 * (off(r) - off(ref)) / (r.picks * 1e5); }
// bridgeBasis: what the day `date` is compared with. mode:
//   'prev'  V yesterday: the last costing day before it (excluded days are not in `days`, so 10 Nov meets 7 Nov);
//   'mtd'   V yesterday avg: the average day of its month from the 1st costing day up to the day before;
//   'month' V running avg: the average day of its month, every costing day so far (the whole month once it is over);
//   'date'  Select date: the costing day `pick`.
// Returns {ref, label, n} or {ref: null, why} when there is nothing to compare with (a gap, never a zero change).
function bridgeBasis(days, date, mode, pick) {
  const D = (days || []).filter((d) => d && d.date), ym = String(date).slice(0, 7);
  const cur = D.find((d) => d.date === date);
  if (!cur) return {ref: null, why: 'no costing day'};
  if (mode === 'prev') {
    const p = D.filter((d) => d.date < date).at(-1);
    return p ? {ref: p, label: p.date, n: 1} : {ref: null, why: 'first'};
  }
  if (mode === 'mtd' || mode === 'month') {
    const L = D.filter((d) => d.date.slice(0, 7) === ym && (mode === 'month' || d.date < date));
    if (!L.length) return {ref: null, why: 'month-first'};
    if (mode === 'month' && L.length === 1) return {ref: null, why: 'month-only'};
    const a = avgDay(L);
    return a ? {ref: a, label: null, n: a.n, from: a.from, to: a.to} : {ref: null, why: 'month-first'};
  }
  if (mode === 'date') {
    const p = D.find((d) => d.date === pick);
    if (!p) return {ref: null, why: 'pick'};
    if (p.date === date) return {ref: null, why: 'same'};
    return {ref: p, label: p.date, n: 1};
  }
  return {ref: null, why: 'mode'};
}

// ---- Round A8 (Divyam, 25 Nov 2026, the Quality period bar, answer 4 a with b on pointing): the floor's effective RPM gap
// to the reference over a set of loom-days: now = Σ picks ÷ Σ (minutes run + stopped); reference = Σ (each loom-day's
// reference effective RPM × its minutes) ÷ Σ minutes, over the loom-days that have a reference (the others are left out of
// both sides, counted in miss). p = (now − reference) ÷ reference × 100 (+ faster, − slower). L: [{picks, run, stop, ref}].
// → {now, ref, p, n, miss} or null (no loom-day with a reference and minutes: a gap, never 0).
function erpmGapPool(L) {
  let p = 0, m = 0, rm = 0, n = 0, miss = 0;
  for (const x of L || []) {
    const mm = (x.run || 0) + (x.stop || 0);
    if (!ok(x.ref) || !(x.ref > 0) || !(mm > 0)) { miss++; continue; }
    p += x.picks || 0; m += mm; rm += x.ref * mm; n++;
  }
  if (!(m > 0)) return null;
  const now = p / m, ref = rm / m;
  return {now, ref, p: (now - ref) / ref * 100, n, miss};
}
// The head groups worse than the reference over the same loom-days: each group's erpmGapPool, worse when its gap is −(Settings gap_none_pct, 0.05)%
// or lower (the grid shows ±0.0% above that). keyOf(x) → the group's key. → {worse, of} (of = groups with a figure).
function erpmWorse(L, keyOf) {
  const by = new Map();
  for (const x of L || []) { const k = keyOf(x); if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  let worse = 0, of = 0;
  for (const R of by.values()) { const g = erpmGapPool(R); if (!g) continue; of++; if (g.p <= -LIM('gap_none_pct')) worse++; }
  return {worse, of};
}

// ---- This week vs last week on every period bar (Round D, Divyam 17 Nov 2026, D1–D4).
// D1: "this week" = the 7 days to the day shown, "last week" = the 7 days before them (rolling, not calendar weeks).
const WK_N = 7;
function wkSpans(end) {
  return {cur: {from: addDays(end, -(WK_N - 1)), to: end}, prev: {from: addDays(end, -(2 * WK_N - 1)), to: addDays(end, -WK_N)}};
}
// D2/D3: one week's figure from any records. fig(records) is the card's own headline formula, so the week's figure is
// worked exactly as the card works its period (totals, weighted or averages); days = the days of the week whose own records
// give a figure. A week with no such day has no figure (null, never 0). dateOf(record) → 'YYYY-MM-DD'.
function wkSide(recs, sp, dateOf, fig) {
  const by = new Map();
  for (const r of recs || []) { const d = dateOf(r); if (d >= sp.from && d <= sp.to) { if (!by.has(d)) by.set(d, []); by.get(d).push(r); } }
  let days = 0; for (const L of by.values()) if (ok(fig(L))) days++;
  const v = days ? fig([...by.values()].flat()) : null;
  return {from: sp.from, to: sp.to, v: ok(v) ? v : null, days: ok(v) ? days : 0};
}
// The comparison: d = this week − last week, pct = d ÷ |last week| × 100. better: 'up' (higher is better), 'down', or null
// (neither: no colour). dir: 'up' / 'down' / 'flat' (exactly equal), null when either week has no figure.
function wkCompare(cur, prev, better) {
  const has = ok(cur.v) && ok(prev.v), d = has ? cur.v - prev.v : null;
  const dir = !has ? null : Math.abs(d) < 1e-9 ? 'flat' : d > 0 ? 'up' : 'down';
  return {cur, prev, of: WK_N, d, pct: has && prev.v !== 0 ? d / Math.abs(prev.v) * 100 : null, dir,
    good: !dir || dir === 'flat' || !better ? null : dir === better, short: cur.days < WK_N || prev.days < WK_N};
}
function wkBy(recs, end, dateOf, fig, better) {
  const S = wkSpans(end);
  return wkCompare(wkSide(recs, S.cur, dateOf, fig), wkSide(recs, S.prev, dateOf, fig), better);
}
// Day rows with one figure a day: the week's figure is Σ v·w ÷ Σ w over the days with a figure and a weight above 0
// (w omitted: 1, a plain average a day; w = picks: the picks-weighted mean, which for a per-pick figure is the week's
// rupees ÷ the week's picks).
function wkMean(days, end, get, w, better) {
  const pts = (days || []).map((d) => ({date: d.date, v: get(d), w: w ? w(d) : 1})).filter((p) => ok(p.v) && ok(p.w) && p.w > 0);
  const fig = (L) => { const W = L.reduce((a, p) => a + p.w, 0); return W > 0 ? L.reduce((a, p) => a + p.v * p.w, 0) / W : null; };
  return wkBy(pts, end, (p) => p.date, fig, better);
}

// ================================================================ Round T (Divyam, 20 Nov 2026): the air and compressor card
// One day of the whole floor (both widths: one compressor serves them) for the CFM tab's top card, its three views
// (CFM, Air per 1,000 picks, Compressor power). L: the day's loom-days that ran [{cfm, run, fpicks, tcfm}] (tcfm = the
// head group's target CFM, null where it has none); comp: that day's own Power (Compressor) line {kwh, rate, rupees}, or
// null (a day with no reading is a gap for the compressor figures, never borrowed and never 0).
// Air = Σ CFM × minutes run (ft³). Floor CFM = air ÷ 1,440 (the 24-h average draw). Average CFM per loom = air ÷ minutes
// run (CFM while running). At target: each loom with a target CFM at the lower of its CFM and the target (Target cost per
// pick, step 1); a loom with no target stays as it ran and is counted in noTarget; with no target on any loom the
// target figures are a gap (null), never the day's own figures. Air per 1,000 picks is on fabric picks
// (as the Air column and the benchmarks); the per-pick figures are on picks = fabric picks ÷ 39.37 (the costing basis).
function airDay(L, comp) {
  const R = (L || []).filter((x) => x.run > 0 && ok(x.cfm));
  if (!R.length) return null;
  let air = 0, run = 0, fp = 0, tair = 0, nT = 0;
  for (const x of R) {
    const a = x.cfm * x.run; air += a; run += x.run; fp += ok(x.fpicks) ? x.fpicks : 0;
    if (ok(x.tcfm)) { nT++; tair += Math.min(x.cfm, x.tcfm) * x.run; } else tair += a;
  }
  const picks = fp / 39.37, cfm = air / 1440, c = comp && ok(comp.kwh) && ok(comp.rupees) && air > 0 ? comp : null;
  return {looms: R.length, noTarget: R.length - nT, air, run, fpicks: fp, picks, tair: nT ? tair : null,
    cfm, tcfm: nT ? tair / 1440 : null, gap: nT ? (tair - air) / 1440 : null, lcfm: run > 0 ? air / run : null,
    apk: fp > 0 ? 1000 * air / fp : null, tapk: fp > 0 && nT ? 1000 * tair / fp : null,
    kwh: c ? c.kwh : null, rate: c ? c.rate : null, rupees: c ? c.rupees : null,
    rsCfm: c ? c.rupees / cfm : null, kwhLakh: c && picks > 0 ? 1e5 * c.kwh / picks : null, ppPick: c && picks > 0 ? 100 * c.rupees / picks : null,
    kwhAir: c ? 1000 * c.kwh / air : null, rsAir: c ? 1000 * c.rupees / air : null,
    ref: {bm: airRef(R, 'bm', air, run, fp, c), best: airRef(R, 'best', air, run, fp, c), tg: airRef(R, 'tcfm', air, run, fp, c)}};
}
// Round U (Divyam, 20 Nov 2026): the card's reference line, one per reference (bm benchmark, best, tg target; key = the
// loom-day field holding that reference CFM). Each loom above its reference is brought down to it, a loom at or below it
// or with none stays as it ran (counted in `none`), as the at-target figures of Round T did. The compressor's kWh and
// rupees fall by the air taken off × the energy rate for the CFM saving (CQ4: the fitted slope;
// comp.k), at the day's ₹ a unit (as Target cost per pick step 1), so Cost per CFM,
// Energy per air and Cost per air have no line (they would not move). No loom with that reference = every figure null.
// over / overApk: now − the line (CFM; ft³ per 1,000 picks), never below 0.
function airRef(R, key, air, run, fp, c) {
  let ra = 0, n = 0;
  for (const x of R) { const v = x[key], a = x.cfm * x.run; if (ok(v)) { n++; ra += Math.min(x.cfm, v) * x.run; } else ra += a; }
  const none = R.length - n;
  if (!n) return {n, none, air: null, cfm: null, over: null, lcfm: null, apk: null, overApk: null, kwh: null, rupees: null, kwhLakh: null, ppPick: null};
  // Round V: with the energy rate for the CFM saving (c.k, kWh per ft³) the kWh fall by the air taken off × that rate, the
  // rupees at the day's ₹ a unit; without it (no valid day for the fit) in step with the air, as before
  const f = air > 0 ? ra / air : null, picks = fp / 39.37;
  const kwh = c && ok(f) ? (ok(c.k) ? Math.max(0, c.kwh - (air - ra) * c.k) : c.kwh * f) : null;
  const rupees = c && ok(kwh) ? (ok(c.k) ? (c.kwh > 0 ? kwh * c.rupees / c.kwh : null) : c.rupees * f) : null;
  return {n, none, air: ra, cfm: ra / 1440, over: (air - ra) / 1440, lcfm: run > 0 ? ra / run : null,
    apk: fp > 0 ? 1000 * ra / fp : null, overApk: fp > 0 ? 1000 * (air - ra) / fp : null,
    kwh, rupees, kwhLakh: ok(kwh) && picks > 0 ? 1e5 * kwh / picks : null, ppPick: ok(rupees) && picks > 0 ? 100 * rupees / picks : null};
}

// ================================================================ CQ chain CQ4 (Divyam, 23 Dec 2026; plan sections 9, 10 and 13.4): the compressor
// Two parts: kWh a day = base load (the level: leaks, dryer, a compressor running unloaded) + slope × the floor's air (1,000 ft³).
//  · the slope, what a CFM saving saves, is a robust (Huber) line over every valid day since ER_START the loom data still holds, with steps in the
//    level allowed; valid = a compressor kWh and floor air on the day. It never moves for pressure: no set point is known, so none is used;
//  · the level now = the median of (kWh − slope × air) over the last CP.win valid days, since the last step;
//  · a step: CP.need of CP.of days in a row over CP.step % above (or below) the level before it, the first of them over;
//  · a saving always uses the slope, never the average. Under the Settings tab's er_min_days days, or a slope outside CP.lo to the average kWh per
//    1,000 ft³, the slope is held to those limits and called estimated;
//  · expected (cpDays): each day's kWh as the days BEFORE it say, base load + slope × its own air, so a day is never judged by a line it helped draw.
//    typical miss = the median size of those misses; an outlier is over the Settings tab's er_outlier_sd robust standard deviations of them;
//  · two equal readings in a row, or a day CP.pair % high followed by one as low whose mean is usual, are one reading split wrongly over 2 days:
//    joined and judged on their mean.
// Huber: tuning constant 1.345, iteratively reweighted least squares from the ordinary fit, the scale taken again each pass.
const ER_START = '2026-11-05', ER_K = 1.345;
const CP = {win: 7, base: 3, step: 3, of: 4, need: 3, lo: 1.5, pair: 5, back: 1.5};
// Weighted least squares through the normal equations (rows X with the intercept column, weights w): β, or null when singular.
function erWls(X, y, w) {
  const p = X[0].length, A = Array.from({length: p}, () => new Array(p + 1).fill(0));
  X.forEach((x, i) => { for (let j = 0; j < p; j++) { for (let k = 0; k < p; k++) A[j][k] += w[i] * x[j] * x[k]; A[j][p] += w[i] * x[j] * y[i]; } });
  for (let c = 0; c < p; c++) {
    let m = c; for (let r = c + 1; r < p; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r;
    if (Math.abs(A[m][c]) < 1e-12) return null;
    [A[c], A[m]] = [A[m], A[c]];
    for (let r = 0; r < p; r++) if (r !== c) { const q = A[r][c] / A[c][c]; for (let k = c; k <= p; k++) A[r][k] -= q * A[c][k]; }
  }
  return A.map((r, i) => r[p] / r[i]);
}
const erMed = (v) => { const s = v.slice().sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
// The robust standard deviation of residuals: 1.4826 × the median absolute deviation from their median.
const erScale = (r) => { const m = erMed(r); return m == null ? null : erMed(r.map((x) => Math.abs(x - m))) / 0.6744897501960817; };
function huberFit(X, y) {
  const n = y.length; let w = new Array(n).fill(1), b = erWls(X, y, w);
  if (!b) return null;
  const res = (bb) => y.map((v, i) => v - X[i].reduce((a, x, j) => a + x * bb[j], 0));
  let it = 0;
  for (; it < 200; it++) {
    const r = res(b), s = erScale(r);
    if (!(s > 0)) break;   // the points sit on the line: nothing to down-weight
    w = r.map((x) => Math.abs(x) <= ER_K * s ? 1 : ER_K * s / Math.abs(x));
    const nb = erWls(X, y, w); if (!nb) return null;
    const done = nb.every((v, j) => Math.abs(v - b[j]) <= 1e-10 * (1 + Math.abs(v)));
    b = nb; if (done) break;
  }
  const r = res(b), my = y.reduce((a, v) => a + v, 0) / n, tot = y.reduce((a, v) => a + (v - my) ** 2, 0);
  return {beta: b, w, resid: r, scale: erScale(r), r2: tot > 0 ? 1 - r.reduce((a, v) => a + v * v, 0) / tot : null, iter: it};
}
// The model's days from the loom data: each day with a compressor reading, its kWh, ₹ a unit and the floor's air (0 when no loom-day is held)
function cpSeries(L) {
  const P = (L && L.power && L.power.days) || {}, air = new Map();
  for (const x of (L && L.loomdays) || []) if (x.run > 0 && ok(x.cfm)) air.set(x.date, (air.get(x.date) || 0) + x.cfm * x.run);
  return Object.keys(P).sort().map((d) => ({d, kwh: P[d].kwh, rate: ok(P[d].rate) ? P[d].rate : null, air: air.get(d) || 0}));
}
const cpRes = (u, b) => u.kwh - b * u.x;
const cpOff = (u, b, L) => { const e = L + b * u.x; return e > 0 ? 100 * (u.kwh - e) / e : null; };
// The first units of each level (always 0 first), at a slope: the walk of the rule above
function cpSteps(U, b) {
  const st = [0];
  for (let i = CP.base; i < U.length; i++) {
    const s = st[st.length - 1]; if (i < s + CP.base) continue;
    const L = erMed(U.slice(Math.max(s, i - CP.win), i).map((u) => cpRes(u, b))), g = Math.sign(cpOff(U[i], b, L) || 0);
    if (!(Math.abs(cpOff(U[i], b, L)) > CP.step)) continue;
    let n = 0, c = 0; for (let j = i; j < U.length && n < CP.of; j++) { const k = Math.min(U[j].ds.length, CP.of - n); n += k; if (g * cpOff(U[j], b, L) > CP.step) c += k; }
    if (c >= CP.need) st.push(i);
  }
  return st;
}
// The line on units [{ds, kwh, x (1,000 ft³)}]: slope and steps worked in turn until neither moves
function cpSolve(U, avg) {
  const hi = avg, lo = Math.min(CP.lo, avg), hold = (b) => !ok(b) ? lo : Math.min(hi, Math.max(lo, b));
  let st = [0], b = lo, raw = null, fit = null;
  for (let k = 0; k < 10; k++) {
    fit = U.length >= st.length + 2 ? huberFit(U.map((u, i) => [u.x].concat(st.map((s, j) => i >= s && (j === st.length - 1 || i < st[j + 1]) ? 1 : 0))), U.map((u) => u.kwh)) : null;
    raw = fit && ok(fit.beta[0]) ? fit.beta[0] : null; b = hold(raw);
    const n = cpSteps(U, b); if (n.join() === st.join()) break; st = n;
  }
  return {st, b, raw, fit};
}
// series: [{d, kwh, air (ft³), rate (₹ a unit, or null)}], any order; date: the day shown. →
// {used: 'slope' | 'est' | 'none', why (est: 'few' | 'flat' | 'low' | 'high'), k (kWh per ft³ saved), rate = b (per 1,000 ft³), raw (the fit's own slope),
//  avg, level (base load now, kWh a day; null under CP.base units), since (the day the level began), r2 (on the day's kWh, steps in), n (days), from, to,
//  units, seg [{from, to, level, before}], joins [{ds, kind: 'same' | 'late'}], rises [{from, prev, to, open, base, extra (kWh), rs, days, pct}]}
// rises: the times the level stepped up: from its first day until the level is back within CP.back % of the one before it (or still on: open).
// (kept by series and by the last valid day up to `date`: a page and the brief ask for the same days many times)
const CP_MEMO = new WeakMap();
function cpFit(series, date) {
  if (!Array.isArray(series)) return cpFit1([], date);
  let m = CP_MEMO.get(series); if (!m) CP_MEMO.set(series, m = new Map());
  let k = ''; for (const r of series) if (r && r.d >= ER_START && r.d <= date && r.d > k && r.kwh > 0 && r.air > 0) k = r.d;
  if (!m.has(k)) m.set(k, cpFit1(series, k)); return m.get(k);
}
function cpFit1(series, date) {
  const W = (series || []).filter((r) => r && r.d >= ER_START && r.d <= date && r.kwh > 0 && r.air > 0).sort((a, b) => a.d.localeCompare(b.d)), n = W.length;
  if (!n) return {used: 'none', why: 'none', k: CP.lo / 1000, rate: CP.lo, b: CP.lo, raw: null, avg: null, level: null, since: null, r2: null, n: 0, from: null, to: null, days: [], units: [], seg: [], joins: [], rises: []};
  const avg = 1000 * W.reduce((a, r) => a + r.kwh, 0) / W.reduce((a, r) => a + r.air, 0);
  const one = (r) => ({ds: [r.d], kwh: r.kwh, x: r.air / 1000, rows: [r]}), next = (a, b) => addDays(a.ds[a.ds.length - 1], 1) === b.ds[0];
  const join = (a, b, kind) => ({ds: a.ds.concat(b.ds), kwh: (a.kwh + b.kwh) / 2, x: (a.x + b.x) / 2, rows: a.rows.concat(b.rows), kind});
  let U = [];
  for (const r of W) { const u = one(r), p = U[U.length - 1]; if (p && p.ds.length === 1 && next(p, u) && Math.abs(p.kwh - u.kwh) < 0.05) U[U.length - 1] = join(p, u, 'same'); else U.push(u); }
  let S = cpSolve(U, avg);
  for (let k = 0; k < 6; k++) {   // a high day, then a low one: the late reading
    let hit = -1;
    for (let i = CP.base; i + 1 < U.length && hit < 0; i++) {
      const a = U[i], z = U[i + 1]; if (a.ds.length > 1 || z.ds.length > 1 || !next(a, z)) continue;
      const L = erMed(U.slice(Math.max(0, i - CP.win), i).map((u) => cpRes(u, S.b)));
      if (cpOff(a, S.b, L) >= CP.pair && cpOff(z, S.b, L) <= -CP.pair && Math.abs(cpOff(join(a, z), S.b, L)) <= CP.step) hit = i;
    }
    if (hit < 0) break;
    U = U.slice(0, hit).concat([join(U[hit], U[hit + 1], 'late')], U.slice(hit + 2)); S = cpSolve(U, avg);
  }
  const {st, b, raw} = S, med = (i, j) => erMed(U.slice(Math.max(i, j - CP.win), j).map((u) => cpRes(u, b)));
  const seg = st.map((s, j) => { const e = j + 1 < st.length ? st[j + 1] : U.length; return {i: s, e, from: U[s].ds[0], to: U[e - 1].ds[U[e - 1].ds.length - 1], level: med(s, e), before: j ? med(st[j - 1], s) : null}; });
  const why = n < LIM('er_min_days') ? 'few' : raw == null ? 'flat' : raw < Math.min(CP.lo, avg) ? 'low' : raw > avg ? 'high' : null;
  let r2 = null;
  if (U.length >= CP.base) {
    const my = U.reduce((a, u) => a + u.kwh, 0) / U.length, tot = U.reduce((a, u) => a + (u.kwh - my) ** 2, 0);
    // held to a limit, or too few days: the R² of the line as it is drawn, each level at its own median
    const res = why ? seg.flatMap((g) => { const L = erMed(U.slice(g.i, g.e).map((u) => cpRes(u, b))); return U.slice(g.i, g.e).map((u) => cpRes(u, b) - L); }) : S.fit.resid;
    r2 = tot > 0 ? 1 - res.reduce((a, v) => a + v * v, 0) / tot : null;
  }
  const rises = []; let R = null;
  const close = (to, open) => { const us = U.slice(R.i, to), E = us.reduce((a, u) => a + u.ds.length * (R.base + b * u.x), 0), rows = us.flatMap((u) => u.rows);
    const x = rows.reduce((a, r) => a + r.kwh - R.base - b * r.air / 1000, 0), priced = rows.every((r) => ok(r.rate));
    rises.push({from: U[R.i].ds[0], prev: U[R.i - 1].ds[U[R.i - 1].ds.length - 1], to: rows[rows.length - 1].d, open, base: R.base, extra: x, rs: priced ? rows.reduce((a, r) => a + (r.kwh - R.base - b * r.air / 1000) * r.rate, 0) : null, days: rows.length, pct: E > 0 ? 100 * x / E : null}); R = null; };
  const up = (g, base) => { const m = U.slice(g.i, g.e).reduce((a, u) => a + u.x, 0) / (g.e - g.i); return 100 * (g.level - base) / (base + b * m); };
  seg.forEach((g, j) => {
    if (R && up(g, R.base) <= CP.back) close(g.i, false);
    if (!R && j && g.level > g.before) R = {i: g.i, base: g.before};
  });
  if (R) { if (up(seg[seg.length - 1], R.base) <= CP.back) close(U.length, false); else close(U.length, true); }
  const last = seg[seg.length - 1];
  return {used: why ? 'est' : 'slope', why, k: b / 1000, rate: b, b, raw, avg, level: U.length >= CP.base ? last.level : null, since: last.from, r2, n, from: W[0].d, to: W[n - 1].d,
    days: W.map((r) => ({d: r.d})), units: U, seg, joins: U.filter((u) => u.kind).map((u) => ({ds: u.ds, kind: u.kind})), rises};
}
// Every day with its expected kWh, oldest first: [{d, kwh, air, rate, exp (null: under CP.base days before it), level, b, dev, pct (a joined reading: its
// 2 days' mean against theirs), z, out, join (its days, or null), step (the level stepped on this day)}] and the typical miss {kwh, pct} over the readings
function cpDays(series, date) {
  const F = cpFit(series, date), rows = [], miss = [], steps = new Set(F.seg.slice(1).map((g) => g.from));
  for (const u of F.units) {
    const M = cpFit(series, addDays(u.ds[0], -1)), has = M.units.length >= CP.base, e = (r) => has ? M.level + M.b * r.air / 1000 : null;
    const E = has ? M.level + M.b * u.x : null, dev = has ? u.kwh - E : null, pct = has && E > 0 ? 100 * dev / E : null;
    if (has) miss.push({dev, pct});
    for (const r of u.rows) rows.push({d: r.d, kwh: r.kwh, air: r.air, rate: ok(r.rate) ? r.rate : null, exp: e(r), level: has ? M.level : null, b: has ? M.b : null, dev, pct, join: u.kind ? u.ds : null, kind: u.kind || null, step: steps.has(r.d)});
  }
  const sd = erScale(miss.map((m) => m.dev));
  for (const r of rows) { r.z = ok(r.dev) && sd > 0 ? r.dev / sd : null; r.out = F.n >= LIM('er_min_days') && ok(r.z) && Math.abs(r.z) > LIM('er_outlier_sd'); }
  return {F, rows, miss: {kwh: erMed(miss.map((m) => Math.abs(m.dev))), pct: erMed(miss.map((m) => m.pct).filter(ok).map(Math.abs)), n: miss.length}};
}
// Over or under expected in a window: {kwh, rs (null when a day has no ₹ a unit), n (days), of (days with a reading)}
function cpOver(rows, from, to) {
  const W = (rows || []).filter((r) => r.d >= from && r.d <= to), R = W.filter((r) => ok(r.dev));
  return {kwh: R.length ? R.reduce((a, r) => a + r.dev, 0) : null, rs: R.length && R.every((r) => ok(r.rate)) ? R.reduce((a, r) => a + r.dev * r.rate, 0) : null, n: R.length, of: W.length};
}
// The day's kWh in one of the card's three units: the same day is the same % off in each. to: 'kwhAir' (kWh per 1,000 ft³), 'rsAir' (₹ per 1,000 ft³),
// 'rsCfm' (₹ a day per CFM: 1.44 thousand ft³ a day)
function cpUnit(to, kwh, air, rate) {
  if (!ok(kwh) || !(air > 0)) return null;
  const e = 1000 * kwh / air; return to === 'kwhAir' ? e : !ok(rate) ? null : to === 'rsAir' ? e * rate : e * rate * 1.44;
}
// The line at a level over the air drawn (x in 1,000 ft³): [[x, kWh], [x, kWh]]; null with no level or under 2 points
function cpLine(level, b, xs) {
  const v = (xs || []).filter(ok); if (!ok(level) || !ok(b) || v.length < 2) return null;
  const lo = Math.min(...v), hi = Math.max(...v); return [[lo, level + b * lo], [hi, level + b * hi]];
}
// Round V: the week line, the average size of the deviation (|%|) over a week's days
const erAbsPct = (x) => x && ok(x.pct) ? Math.abs(x.pct) : null;

// ================================================================ CQ4 (plan section 10): the pressure, with no set point
// Nobody can say what the compressor is set at, so the app neither asks for it nor uses it. What it can see is the looms' own main pressure.
// A pressure saving = the rule's pct % of the compressor's energy a kgf/cm² × how far the highest main pressure comes down (`from` to `to`: the pipe
// loss is the same on both sides, so it cancels), if the compressor is turned down by the same amount. 0 where nothing comes down; null = a gap.
function pressFrac(from, to, pct) { return ok(from) && ok(to) && ok(pct) ? pct / 100 * Math.max(0, from - to) : null; }
// Line pressure seen by the looms, shift by shift (L.shifts: pipeline.py shift_rows; main at index 7), looms that ran min_run_min (60) minutes or more:
// top = the shift's highest main pressure; near = the looms within LP.near of it; none = no reading (0 on LP.zero of them or more);
// pinned = LP.n looms or more near the top for LP.hold shifts running: the top is then what the line gives; else the line gives at least it.
const LP = {near: 0.1, n: 3, hold: 3, move: 0.2, zero: 0.9};
const LP_MEMO = new WeakMap();
function linePress(L) {
  const B = L && L.shifts; if (!B || !B.days) return {ok: false, shifts: []};
  const T = L.latest || '9999', hit = LP_MEMO.get(B); if (hit && hit.T === T) return hit.out;
  const MR = L.settings && ok(L.settings.min_run_min) ? L.settings.min_run_min : LIM('min_run_min'), out = [];
  for (const day of Object.keys(B.days).sort()) for (const sh of ['A', 'B']) {
    if (day > T || !B.days[day][sh]) continue;
    const m = new Map(); for (const r of B.days[day][sh]) if (r[2] >= MR) m.set(r[0], Math.max(m.get(r[0]) || 0, r[7] || 0));
    if (!m.size) continue;   // no loom ran (or the plant was shut)
    const v = [...m.values()], good = v.filter((x) => x > 0), none = !good.length || (v.length - good.length) / v.length >= LP.zero, top = none ? null : Math.max(...good);
    out.push({k: day + sh, day, sh, ran: v.length, zero: v.length - good.length, none, top, near: none ? null : good.filter((x) => x >= top - LP.near - 1e-6).length, pinned: false});
  }
  out.forEach((s, i) => { const R = out.slice(Math.max(0, i - LP.hold + 1), i + 1); s.pinned = R.length === LP.hold && R.every((x) => !x.none && x.near >= LP.n); });
  const res = {ok: true, shifts: out}; LP_MEMO.set(B, {T, out: res}); return res;
}
// Its moves: the top LP.move or more from the level before (the median of up to 6 shifts), or LP.n more (fewer) looms near it, held LP.hold shifts.
// → [{kind: 'top' | 'near', from, to (kgf/cm²), n0, n1 (looms near it), prev (the last shift before), at (the first after)}], oldest first
function lineMoves(P) {
  const R = ((P && P.shifts) || []).filter((s) => !s.none), out = []; let s = 0;
  for (let i = LP.hold; i + LP.hold <= R.length; i++) {
    if (i < s + LP.hold) continue;
    const B = R.slice(Math.max(s, i - 6), i), A = R.slice(i, i + LP.hold), t0 = erMed(B.map((x) => x.top)), n0 = erMed(B.map((x) => x.near)), all = (f) => A.every(f);
    const top = all((x) => x.top - t0 >= LP.move - 1e-6) || all((x) => t0 - x.top >= LP.move - 1e-6), near = !top && (all((x) => x.near - n0 >= LP.n) || all((x) => n0 - x.near >= LP.n));
    if (top || near) { out.push({kind: top ? 'top' : 'near', from: t0, to: erMed(A.map((x) => x.top)), n0, n1: erMed(A.map((x) => x.near)), prev: B[B.length - 1], at: A[0]}); s = i; }
  }
  return out;
}

// A move in words: what the looms saw, and what the compressor's kWh per 1,000 ft³ did beside it (the readings of the 7 days before and the 7 from
// it on). It never says what the compressor was set to, nor who changed it.
function lineMoveTxt(m, series) {
  const day = (a, b) => a.day === b.day ? `on ${dfmt(b.day)}` : `between ${dfmt(a.day)} and ${dfmt(b.day)}`, v = (x) => x.toFixed(1);
  const w = (lo, hi) => { const R = (series || []).filter((r) => r.d >= lo && r.d <= hi && r.kwh > 0 && r.air > 0), a = R.reduce((t, r) => t + r.air, 0); return a > 0 ? 1000 * R.reduce((t, r) => t + r.kwh, 0) / a : null; };
  const e0 = w(addDays(m.prev.day, -6), m.prev.day), e1 = w(m.at.day, addDays(m.at.day, 6));
  return (m.kind === 'top' ? `The looms' top pressure moved from about ${v(m.from)} to ${v(m.to)} kgf/cm² ${day(m.prev, m.at)}` : `The looms near the top pressure (about ${v(m.to)} kgf/cm²) went from ${f0(m.n0)} to ${f0(m.n1)} ${day(m.prev, m.at)}`)
    + (ok(e0) && ok(e1) ? `; the compressor used ${e0.toFixed(2)} kWh per 1,000 ft³ in the week before and ${e1.toFixed(2)} from then` : '') + '.';
}

// ---- Folding shortage (Divyam, 18 Nov 2026), month to date up to the day shown, dropped days left out (they are not in
// the costing days): 1 − (A-grade folded picks + B grade picks + cut piece picks) ÷ production picks. B grade picks = each
// register entry's metres × its quality's PICK (PROD.PICK = metres × PICK, so the units meet); an entry whose quality has
// no PICK takes the floor's weighted PICK (the day's production picks ÷ its metres), as cut pieces do. A day without the
// figures it needs (no picks, no A-grade folded picks, no cut piece metres, no B grade register) is left out, never 0.
// days: costing days [{date, picks (lakh), afold (lakh), metres, bgrade: {cut_pcs}}]; reg: [{date, m, ppi}];
// regDays: dates that have a register. → {s, days, of, from, to, A, B, C, P, avgM, out: [{date, why}]} (picks in units).
function foldShort(days, reg, regDays, date) {
  const ym = String(date || '').slice(0, 7), has = new Set(regDays || []);
  const mtd = (days || []).filter((d) => d.date.slice(0, 7) === ym && d.date <= date).sort((a, b) => a.date.localeCompare(b.date));
  const byDay = new Map();
  for (const e of reg || []) { if (!byDay.has(e.date)) byDay.set(e.date, []); byDay.get(e.date).push(e); }
  let A = 0, B = 0, C = 0, P = 0, avgM = 0, n = 0; const out = [], used = [];
  for (const d of mtd) {
    const x = foldDay(d, byDay, has);
    if (x.why) { out.push({date: d.date, why: x.why}); continue; }
    A += x.A; B += x.B; C += x.C; P += x.P; avgM += x.avgM; n += 1; used.push(d.date);
  }
  return {s: P > 0 ? 1 - (A + B + C) / P : null, days: n, of: mtd.length, from: used[0] || null, to: used[used.length - 1] || null, A, B, C, P, avgM, out};
}
// One costing day's parts of the folding shortage, counted as foldShort counts them (Round A1 shares it): A-grade folded,
// B grade and cut piece picks against production picks; why = the figure the day is missing (the day is then left out).
function foldDay(d, byDay, has) {
  const cut = d.bgrade ? d.bgrade.cut_pcs : null;
  const why = !(d.picks > 0) ? 'no production picks' : !ok(d.afold) ? 'no A-grade folded picks' : !(d.metres > 0) ? 'no metres' : !ok(cut) ? 'no cut piece metres' : !has.has(d.date) ? 'no B grade register' : null;
  if (why) return {date: d.date, why};
  const p = d.picks * 1e5, w = p / d.metres;
  let b = 0, avgM = 0;
  for (const e of byDay.get(d.date) || []) { if (!ok(e.m)) continue; if (ok(e.ppi) && e.ppi > 0) b += e.m * e.ppi; else { b += e.m * w; avgM += e.m; } }
  return {date: d.date, why: null, A: d.afold * 1e5, B: b, C: cut * w, P: p, avgM};
}
// ---- Round A1 (Divyam, 24 Nov 2026): the folding shortage day by day for the Folding shortage tile's chart. Every costing
// day up to `date` (oldest first): its own shortage (s) and the month to date up to it (mtd, as the tile works it: the same
// month, days missing a figure left out); a day missing a figure has s null and says why.
// MB3 (Divyam, 25 Dec 2026; rebuild spec 3.F): each day also carries how far folding was behind as at it (fbd, days; fbm, metres; fbn: foldBehind) and the plant's
// normal folding shortage as at it (ns, from nn days, nthin: foldNorm on its raw figure), so every reader takes the same held day (foldHeld).
// early: costing days before the ones given ({date, picks, afold, metres}), read only for those two (the page drops the days before COST_FROM), so
// November's normal shortage rests on 30 costing days, October's among them, as in the brief.
function foldDays(days, reg, regDays, date, early) {
  const has = new Set(regDays || []), byDay = new Map();
  for (const e of reg || []) { if (!byDay.has(e.date)) byDay.set(e.date, []); byDay.get(e.date).push(e); }
  const L = (days || []).filter((d) => !date || d.date <= date).sort((a, b) => a.date.localeCompare(b.date));
  const run = {}, out = [], first = L.length ? L[0].date : '', all = [...(early || []).filter((d) => d.date < first).sort((a, b) => a.date.localeCompare(b.date)), ...L], N = foldNorm(all), off = all.length - L.length;
  for (const [i, d] of L.entries()) {
    const x = foldDay(d, byDay, has), ym = d.date.slice(0, 7), m = run[ym] || (run[ym] = {A: 0, B: 0, C: 0, P: 0, n: 0});
    if (!x.why) { m.A += x.A; m.B += x.B; m.C += x.C; m.P += x.P; m.n += 1; }
    out.push({...x, s: x.why ? null : 1 - (x.A + x.B + x.C) / x.P, mtd: m.P > 0 ? 1 - (m.A + m.B + m.C) / m.P : null, mtdDays: m.n, ...foldAsAt(all, off + i, N)});
  }
  return out;
}
const foldAsAt = (L, i, N) => { const b = foldBehindAt(L, i, N), n = N.get(L[i].date); return {fbd: b.days, fbm: b.m, fbn: b.n, ns: n.s, nn: n.n, nthin: n.thin}; };
// ---- MB3 (rebuild spec 3.F): the held day of a day T: the latest costing day up to T, with a folding figure, on which folding was
// within fold_held_tol (0.1) days of normal, behind or ahead. When more than fold_held_max (10) costing days have passed since it, the
// day nearest to normal among the last 10 instead (forced). fd: foldDays. → {day, forced, since (costing days since folding was
// last within the limit; null: never yet), behind (days, as at T's last costing day)}, or null while no day can say how far folding is behind.
const foldCaught = (x) => !x.why && ok(x.fbd) && Math.abs(x.fbd) < LIM('fold_held_tol');
function foldHeld(fd, T) {
  const c = (fd || []).filter((x) => x.date <= T && !x.why), cap = LIM('fold_held_max');
  if (!c.length) return null;
  let i = c.length - 1;
  while (i >= 0 && !foldCaught(c[i])) i--;
  const since = i >= 0 ? c.length - 1 - i : null, behind = ok(c[c.length - 1].fbd) ? c[c.length - 1].fbd : null;
  if (since != null && since <= cap) return {day: c[i].date, forced: false, since, behind};
  const w = c.slice(-cap).filter((x) => ok(x.fbd)).sort((a, b) => Math.abs(a.fbd) - Math.abs(b.fbd));
  return w.length ? {day: w[0].date, forced: true, since, behind} : null;
}

// Nothing is held: folding was caught up on the latest costing day itself (H: foldHeld). A loom day after it, its costing not in yet, holds nothing either.
const foldNow = (H) => !!H && !H.forced && H.since === 0;

// ---- CQF (Divyam, 23 Dec 2026, spec 13.1): the folded cost per pick that late folding cannot swing. A day's figure = its
// rupees (OPEX + net B grade + cut piece loss) ÷ (its production picks × (1 − s)), s = the plant's normal folding shortage: over the last FN_DAYS
// costing days to that day, 1 − Σ A-grade folded picks ÷ Σ production picks (B grade and cut pieces come out, as in the A-grade
// folded picks the plant's own figure divides by). A dropped day is no costing day; a day with no folding figure stays out of
// s and still has a figure of its own. Under FN_MIN days with a figure in those FN_DAYS: the last FN_DAYS there are, marked (thin).
// The same s on both bases (picks and A-grade folded picks are equal in both sets). A period = Σ rupees ÷ Σ those picks.
const FN_DAYS = 30, FN_MIN = 10;
// The day's rupees: the plant's own folded cost × its folded picks (its file's OPEX row, on either basis); on a day with
// nothing folded, the OPEX row with both B grade figures. null when the file has neither (a gap, never 0).
function foldRs(d) {
  if (ok(d.fcpp) && d.afold > 0) return d.fcpp / 100 * d.afold * 1e5;
  const b = d.bgrade || {};
  return ok(d.opex) && ok(b.loss) && ok(b.rev) ? d.opex + b.loss - b.rev + (ok(d.cut) ? d.cut : 0) : null;
}
// → Map(date → {date, s, n (days behind s), thin, rs, picks (production picks), nf (picks made after the normal shortage), v (paise)})
// MB3 (rebuild spec 3.F, point 6): with fd (foldDays), a day's s is the one of its held day (foldHeld), named (held, forced; now: nothing is held). Without fd: the
// raw figure, which foldBehind keeps, or the test for the held day would chase itself.
function foldNorm(days, fd) {
  const L = (days || []).slice().sort((a, b) => a.date.localeCompare(b.date)), has = (d) => d.picks > 0 && ok(d.afold), out = new Map();
  const at = fd ? new Map(fd.map((x) => [x.date, x])) : null;
  L.forEach((d, i) => {
    let W = L.slice(Math.max(0, i + 1 - FN_DAYS), i + 1).filter(has), thin = W.length < FN_MIN;
    if (thin) W = L.slice(0, i + 1).filter(has).slice(-FN_DAYS);
    const P = W.reduce((a, x) => a + x.picks, 0), H = at ? foldHeld(fd, d.date) : null, h = H && ok(at.get(H.day).ns) ? at.get(H.day) : null;
    let s = P > 0 ? 1 - W.reduce((a, x) => a + x.afold, 0) / P : null, n = W.length;
    if (h) { s = h.ns; n = h.nn; thin = h.nthin; }
    const picks = d.picks > 0 ? d.picks * 1e5 : null, nf = picks != null && s != null && s < 1 ? picks * (1 - s) : null, rs = foldRs(d);
    out.set(d.date, {date: d.date, s, n, thin, ...(h ? {held: H.day, forced: H.forced, now: foldNow(H)} : {}), rs, picks, nf, v: nf > 0 && rs != null ? 100 * rs / nf : null});
  });
  return out;
}
// A period's figure, paise: Σ rupees ÷ Σ picks made after the normal shortage, over the dates that have one; null with none
function foldNormPer(N, dates) {
  let r = 0, p = 0;
  for (const d of dates || []) { const x = N.get(d); if (x && x.v != null) { r += x.rs; p += x.nf; } }
  return p > 0 ? 100 * r / p : null;
}
// Folding behind (spec 13.1): over the last FN_DAYS costing days to `date`, Σ (each day's production less its normal shortage (its
// own s above) less what was folded that day), in metres (picks at the day's own picks per metre) and in days of the same
// days' average production. Above 0: folding is behind; below 0: it caught up on older cloth. Never a loss. A day with no
// folding or metres figure is left out; under FN_MIN days with one: no figure (v null, with the reason).
function foldBehind(days, date, N) {
  const L = (days || []).filter((d) => d.date <= date).sort((a, b) => a.date.localeCompare(b.date));
  return foldBehindAt(L, L.length - 1, N || foldNorm(days));
}
// The same as at the i-th of the costing days given in order (N: foldNorm's raw figures)
function foldBehindAt(days, i, M) {
  const L = days.slice(Math.max(0, i + 1 - FN_DAYS), i + 1);
  let m = 0, prod = 0, n = 0;
  for (const d of L) {
    const x = M.get(d.date);
    if (!(d.metres > 0) || !(d.picks > 0) || !ok(d.afold) || !x || x.nf == null) continue;
    m += (x.nf - d.afold * 1e5) * d.metres / (d.picks * 1e5); prod += d.metres; n++;
  }
  return n < FN_MIN ? {m: null, days: null, n, of: L.length, why: `under ${FN_MIN} costing days with a folding figure`} : {m, days: m / (prod / n), n, of: L.length, why: null};
}

// CQF (spec 13.2): a costing file name still with no head group that nobody waits for: last in the file over COST_OLD days before the
// file's latest day (at), or on one costing day only. One rule for the card, the badge, Data issues and the brief's checks.
const COST_OLD = 31;
const costNameOld = (u, at) => !!u && ((!!u.last && !!at && u.last < addDays(at, -COST_OLD)) || u.days === 1);

// ---- PACKING grows at the month-to-date rupees per metre: Σ PACKING ÷ Σ metres over the month's costing days up to the
// day shown (dropped days are not costing days). A day without a PACKING amount or metres is left out (never ₹0); null
// when no day has both.
function packRate(days, date) {
  const ym = String(date || '').slice(0, 7);
  let a = 0, m = 0;
  for (const d of days || []) {
    if (d.date.slice(0, 7) !== ym || d.date > date || !(d.metres > 0)) continue;
    const l = (d.lines || []).find((x) => x.n === 'PACKING');
    if (!l || !ok(l.a)) continue;
    a += l.a; m += d.metres;
  }
  return m > 0 ? a / m : null;
}

// ---- Target cost per pick (Divyam, 18 Nov 2026). The headline cost per pick, on the day passed (Round B1: the chosen basis), for one day: (total expenses +
// cut piece loss) ÷ production picks. Steps applied in order, so they add up:
//   1. CFM: each loom at its target CFM (excess air only, never more air); the compressor's kWh fall by the air saved ×
//      the energy rate for the CFM saving (comp.k: CQ4, the fitted slope; else the day's own kWh
//      per ft³, Power (Compressor) kWh ÷ the floor's air), at its ₹ per unit.
//   2. Pressure: the highest main pressure brought down to what it is with every loom at its best (CQ4: frac = pressFrac, a share of its energy), on the kWh
//      left after step 1.
//   3. Extra picks: each loom that ran at its target effective RPM (erpm_target_pct (93%) of target RPM); one already above adds nothing.
//      Fixed costs spread over the larger pick count.
//   4. The lines that grow with the extra picks: POWER (the compressor's units for the extra picks at the loom's new air
//      per pick and the lower pressure), WARPING and TRANSPORT (the rate on the day's file × extra metres) and PACKING
//      (month-to-date ₹ per metre × extra metres). Extra metres loom by loom: extra picks ÷ its quality's PICK.
//   5. No B grade and no cut pieces (Divyam, 18 Nov 2026): the B GRADE line and the cut piece loss to 0.
// Every other line stays fixed. A loom with no target, or no PICK for its quality, is a gap for the step it lacks (never
// 0) and counts in the coverage. A missing compressor reading, main pressure or line rate leaves that part out, named in gaps.
// Picks are on the costing basis (fabric picks ÷ 39.37); paise per pick; rupees for the day.
// inp = {day: {date, picks (lakh), total, cut, lines: [{n, a, r}], hg: [{hg, root, ppi}]}, comp: {kwh, rate} | null,
//        pack: ₹ per metre | null, frac: pressure share | null, fracWhy, looms: [{loom, width, hg, hg0, run, stop, cfm,
//        erpm, fpicks, pf, tcfm, terpm}]}
const TC_PPI = 39.37;
// Extra fabric picks of one loom-day at its target effective RPM: (target − now) × its run + stop minutes × its panna
// factor; 0 when it already runs at or above the target; null with no target.
function tcExtraFab(x) { return x && ok(x.terpm) && ok(x.erpm) ? Math.max(0, x.terpm - x.erpm) * ((x.run || 0) + (x.stop || 0)) * (x.pf || 1) : null; }
function targetCost(inp) {
  const day = inp && inp.day;
  if (!day || !(day.picks > 0) || !ok(day.total)) return {ok: false, why: 'no costing'};
  const P = day.picks * 1e5, N0 = day.total + (ok(day.cut) ? day.cut : 0);
  const line = (n) => (day.lines || []).find((x) => x.n === n) || null;
  const rate = (n) => { const l = line(n); return l && ok(l.r) ? l.r : null; };
  const ppiBy = new Map();
  for (const h of day.hg || []) { if (!(h.ppi > 0)) continue; if (h.root) ppiBy.set('r:' + h.root, h.ppi); ppiBy.set('n:' + h.hg, h.ppi); }
  const L = (inp.looms || []).filter((x) => x.run > 0);
  const comp = inp.comp && ok(inp.comp.kwh) && ok(inp.comp.rate) ? inp.comp : null;
  const F = L.reduce((a, x) => a + (ok(x.cfm) ? x.cfm * x.run : 0), 0);
  // Round V: comp.k, the energy rate for the CFM saving (kWh per ft³: the fitted slope), when given;
  // else the day's own kWh ÷ the floor's air, as before
  const k = comp && F > 0 ? (ok(comp.k) ? comp.k : comp.kwh / F) : null, rho = comp ? comp.rate : null;
  const f = ok(inp.frac) ? inp.frac : null;
  const rW = rate('WARPING'), rT = rate('TRANSPORT'), rP = ok(inp.pack) ? inp.pack : null;
  const recs = L.map((x) => {
    const a0 = ok(x.cfm) ? x.cfm * x.run : 0;
    const a1 = ok(x.tcfm) && ok(x.cfm) ? Math.min(x.cfm, x.tcfm) * x.run : a0;
    const eFab = tcExtraFab(x);
    const E = ok(eFab) ? eFab / TC_PPI : null;
    const ppi = ppiBy.get('r:' + (x.hg0 || x.hg)) || ppiBy.get('n:' + x.hg) || null;
    const dM = ok(E) && ppi ? E / ppi : null;
    const xAir = ok(eFab) && x.fpicks > 0 ? eFab * a1 / x.fpicks : null;
    // no CFM reading: its saving and the air its extra picks need are unknown (a gap, never 0)
    const cfmKwh = k != null && ok(x.tcfm) && ok(x.cfm) ? (a0 - a1) * k : null;
    const addKwh = k != null && ok(x.cfm) && ok(xAir) ? xAir * k * (1 - (f != null ? f : 0)) : null;
    const gaps = [];
    if (!ok(x.cfm)) gaps.push('no CFM reading');
    else if (!ok(x.tcfm)) gaps.push('no target CFM');
    if (!ok(x.terpm)) gaps.push('no target RPM');
    else if (E > 0 && !ppi) gaps.push('no picks per metre for its quality in the day\'s costing');
    else if (E > 0 && !(x.fpicks > 0)) gaps.push('no picks recorded for this loom that day');
    // extra picks count only where the extra metres can be worked out, so every added cost has its picks and vice versa
    const Ek = ok(E) && (E === 0 || (ppi && x.fpicks > 0)) ? E : null;
    return {x, a0, a1, eFab, E: Ek, dM: Ek == null ? null : Ek === 0 ? 0 : dM, ppi, xAir: Ek == null ? null : xAir, cfmKwh, addKwh: Ek == null ? null : addKwh, gaps};
  });
  const sum = (g) => recs.reduce((a, r) => a + (ok(g(r)) ? g(r) : 0), 0);
  const E = sum((r) => r.E), dM = sum((r) => r.dM);
  const gaps = [];
  const Sc = k != null ? sum((r) => r.cfmKwh) * rho : null;
  if (!comp) gaps.push('compressor');
  const K1 = comp ? comp.kwh - (k != null ? sum((r) => r.cfmKwh) : 0) : null;
  const Sp = comp && f != null ? K1 * f * rho : null;
  if (comp && f == null) gaps.push('pressure');
  // the extra picks' compressor power counts whenever there is a reading; without the pressure step it is at today's pressure
  const add = {power: comp && k != null ? sum((r) => r.addKwh) * rho : null,
    warping: rW != null ? rW * dM : null, transport: rT != null ? rT * dM : null, packing: rP != null ? rP * dM : null};
  for (const [n, v] of [['WARPING', add.warping], ['TRANSPORT', add.transport], ['PACKING', add.packing]]) if (v == null && dM > 0) gaps.push('rate:' + n);
  const Add = (add.power || 0) + (add.warping || 0) + (add.transport || 0) + (add.packing || 0);
  const bl = line('B GRADE'), Bq = (bl && ok(bl.a) ? bl.a : 0) + (ok(day.cut) ? day.cut : 0);
  const s0 = 100 * N0 / P, s1 = 100 * (N0 - (Sc || 0)) / P, s2 = 100 * (N0 - (Sc || 0) - (Sp || 0)) / P;
  const s3 = 100 * (N0 - (Sc || 0) - (Sp || 0)) / (P + E), s4 = 100 * (N0 - (Sc || 0) - (Sp || 0) + Add) / (P + E);
  const s5 = 100 * (N0 - (Sc || 0) - (Sp || 0) + Add - Bq) / (P + E);
  const steps = [
    {id: 'cfm', pp: Sc != null ? s1 - s0 : null, rs: Sc != null ? -Sc : null},
    {id: 'press', pp: Sp != null ? s2 - s1 : null, rs: Sp != null ? -Sp : null},
    // step 3 saves no rupee: the same fixed costs are shared over more picks, so its rupees are 0 and the rupee column adds to
    // the foot exactly (Divyam, 19 Nov, H1 option d); its paise still add up. Its effect shows only per pick.
    {id: 'picks', pp: s3 - s2, rs: 0},
    {id: 'added', pp: s4 - s3, rs: Add, parts: add},
    {id: 'quality', pp: s5 - s4, rs: -Bq, bgrade: bl && ok(bl.a) ? bl.a : 0, cut: ok(day.cut) ? day.cut : 0}];
  // per loom (its loom-day records together): CFM saving, extra picks and metres, and its effect on the target cost per
  // pick = (− its CFM saving + its added costs − today's cost per pick × its extra picks) ÷ the target day's picks, so the
  // looms' effects plus the floor-wide pressure and quality steps add up to the whole change.
  const c0 = N0 / P;
  const parts = recs.map((r) => {
    const cRs = r.cfmKwh != null ? r.cfmKwh * rho : null;
    const aRs = (r.addKwh != null ? r.addKwh * rho : 0) + (r.dM != null ? (rW || 0) * r.dM + (rT || 0) * r.dM + (rP || 0) * r.dM : 0);
    // Round A6: a1 (its air after step 1, ft³) and addRs (its added costs, ₹) for the target folded cost per pick by quality
    return {loom: r.x.loom, width: r.x.width, hg: r.x.hg, cfmRs: cRs, E: r.E, Eraw: ok(r.eFab) ? r.eFab / TC_PPI : null, dM: r.dM, gaps: r.gaps, a1: r.a1, addRs: aRs,
      effect: 100 * (-(cRs || 0) + aRs - c0 * (ok(r.E) ? r.E : 0)) / (P + E)};
  });
  const rows = tcGroup(parts, (q) => q.loom);
  const cover = {looms: rows.length, full: rows.filter((o) => !o.gap).length, cfm: recs.filter((r) => ok(r.x.tcfm) && ok(r.x.cfm)).length, rpm: recs.filter((r) => ok(r.x.terpm) && r.ppi).length, recs: recs.length};
  // the whole-floor parts on the same footing as the loom rows (over the target day's picks), so rows + these = the change
  const floorPp = {press: Sp != null ? -100 * Sp / (P + E) : null, quality: s5 - s4};
  return {ok: true, date: day.date, P, E, dM, c0: s0, cpp: s5, steps, rows, parts, floorPp, gaps, cover, Sc, Sp, Add, Bq, add, f, kwhFt3: k, rate: rho,
    rates: {warping: rW, transport: rT, packing: rP}};
}
// targetCost's per-record parts added up by a key (the loom, or head group × width): a figure no record has stays null
// (a gap, never 0); gaps are listed once each.
function tcGroup(parts, key) {
  const by = new Map();
  for (const q of parts || []) {
    const k = key(q), o = by.get(k) || {key: k, loom: q.loom, width: q.width, hgs: [], looms: [], cfmRs: null, E: null, dM: null, effect: 0, gaps: []};
    if (!o.hgs.includes(q.hg)) o.hgs.push(q.hg);
    if (!o.looms.includes(q.loom)) o.looms.push(q.loom);
    if (ok(q.cfmRs)) o.cfmRs = (o.cfmRs || 0) + q.cfmRs;
    if (ok(q.E)) o.E = (o.E || 0) + q.E;
    if (ok(q.dM)) o.dM = (o.dM || 0) + q.dM;
    o.effect += q.effect;
    for (const g of q.gaps) if (!o.gaps.includes(g)) o.gaps.push(g);
    by.set(k, o);
  }
  return [...by.values()].map((o) => ({...o, gap: o.gaps.length ? o.gaps.join('; ') : null, none: o.cfmRs == null && o.E == null}));
}
// Round A9 (Divyam, 26 Nov 2026, point 10): targetFolded, the per pick basis's target folded cost, is removed; Target profit
// per pick uses fcTargetFoldLc (app/fabric_calc.js), the loom cost basis, since Round A4.

// ================================================================ Round J (18 Nov 2026): the Working
// Each "=" mark on a tile or card title opens the Working: the formula in words (app/working.js), then the same line with
// the day's own figures and the result. The screens hand the figures they drew with to wkPut (working.js); WKL[id](d)
// turns them into {line, res, unit}. One rule holds for every entry, by construction (wkOut): the line names the figures
// that go in and ENDS on its result with its unit, so the Result row never shows a figure the line does not end on, and
// never a bare number. res is worked here from those figures and formatted the way the tile or card prints it, so the
// Working and the screen can be checked against each other (tests/test_working.py by hand, headless check_working on
// every mark for every role). null = the figure is a gap.
const wkN = (x, d = 0) => { if (!ok(x)) return '—'; const s = Math.abs(x).toLocaleString('en-IN', {minimumFractionDigits: d, maximumFractionDigits: d}); return (x < 0 && /[1-9]/.test(s) ? '−' : '') + s; };
const wkR = (x, d = 0) => !ok(x) ? '—' : (x < 0 && /[1-9]/.test(Math.abs(x).toFixed(d)) ? '−₹' : '₹') + wkN(Math.abs(x), d);
const wkF = (x, d) => !ok(x) ? '—' : x.toFixed(d);   // toFixed, as most tiles print (no grouping)
const wkS = (x, d) => !ok(x) ? '—' : (x > 0 && /[1-9]/.test(x.toFixed(d)) ? '+' : x < 0 && /[1-9]/.test(Math.abs(x).toFixed(d)) ? '−' : '') + Math.abs(x).toFixed(d);   // signed
const wkPz = (x) => !ok(x) ? '—' : x.toFixed(x !== 0 && Math.abs(x) < 0.1 ? 3 : 2);   // paise per pick of a saving, as on the CFM and Pressure tabs
const wkSum = (xs, f) => xs.reduce((a, x) => a + f(x), 0);
// up to n terms written out, then "+ k more" (a sum over many looms)
const wkTerms = (xs, f, n = 3) => xs.slice(0, n).map(f).join(' + ') + (xs.length > n ? ` + ${xs.length - n} more` : '');
const wkPn = (pf) => pf === 2 ? ' × 2 panels' : '';
// The result with its unit, as the Result row shows it ("83.3%", "10.14 lakh", "₹2,135 a day")
const wkShown = (res, unit) => !unit ? res : unit === '%' ? res + '%' : `${res} ${unit}`;
// MB1 (Divyam, 25 Dec 2026; app audit change 4): a costing day's total cost as its cost per pick has it: the file's total expenses (its B grade line inside) + the cut piece loss
const costTot = (d) => !d || !ok(d.total) ? null : d.total + (ok(d.cut) ? d.cut : 0);
// ---- MB4 (Divyam, 25 Dec 2026; app audit change 32): the month at this pace. A pace, never a forecast: the month so far + the average of the last PACE_N plant days × the days left,
// each day left taken as a whole plant day. vals = [{date, v, w}], one a plant day (a day the plant ran, with its data in), v = null with no figure, w = its weight in the average (cqDayWt: a day
// with one shift shut is half a day; left out: 1), so avg = Σ v ÷ Σ w; day = the day shown. halves = the half days among those 7.
// so = Σ of the month's days up to `to`, its last day with a figure (a day still waiting for its file after that is a day left, not a gap); gaps = the days of the month before `to` with no
// figure: named, never filled in. avg = over the last PACE_N days with a figure, which go back into the month before on a month's first days. Fewer than PACE_N, or no figure this
// month: no pace (null, with why). On the last day there are 0 days left and the pace is the month itself. part: a day that is not whole in the loom data counts in the month, never in the average (parts: those days).
const PACE_N = 7;
// The first day whose figures the pace of `day` can need: two weeks before the month, for the 7 plant days of a month's first days
const paceFrom = (day) => addDays(String(day).slice(0, 8) + '01', -14);
function monthPace(vals, day) {
  const V = (vals || []).filter((x) => x && ok(x.v) && x.date <= day).sort((a, b) => a.date.localeCompare(b.date)), ym = String(day || '').slice(0, 7), M = V.filter((x) => x.date.slice(0, 7) === ym);
  const [y, m] = ym.split('-').map(Number), end = `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`, o = {ym, end, so: null, n: M.length, from: null, to: null, left: null, avg: null, a0: null, a1: null, halves: [], gaps: [], parts: M.filter((x) => x.part).map((x) => x.date), pace: null, why: null};
  if (!M.length) return Object.assign(o, {why: 'none'});
  const to = M[M.length - 1].date, have = new Set(M.map((x) => x.date)), L = V.filter((x) => !x.part).slice(-PACE_N), so = M.reduce((a, x) => a + x.v, 0), left = +end.slice(8) - +to.slice(8);
  for (let i = 1; i < +to.slice(8); i++) { const d = `${ym}-${String(i).padStart(2, '0')}`; if (!have.has(d)) o.gaps.push(d); }
  Object.assign(o, {so, from: M[0].date, to, left});
  if (L.length < PACE_N) return Object.assign(o, {pace: left ? null : so, why: left ? 'few' : null, have: L.length});
  const w = (x) => ok(x.w) ? x.w : 1, avg = L.reduce((a, x) => a + x.v, 0) / L.reduce((a, x) => a + w(x), 0);
  return Object.assign(o, {avg, halves: L.filter((x) => w(x) < 1).map((x) => x.date), a0: L[0].date, a1: L[PACE_N - 1].date, pace: so + avg * left});
}
// {line, res, unit, v}: the line is `pre`, then sep (" = " unless the result is read, not worked), then the result and unit
const wkOut = (pre, res, unit, v, sep = ' = ') => ({line: pre + sep + wkShown(res, unit), res, unit: unit || '', v});
// Breaks a loom a day (30 Dec 2026): the breaks ÷ the loom-days of the hours, run plus stopped (24 hours each), which is the rate × brkK; the rate per 100k machine picks stands small before it. t: the minutes; one: a loom or a beam
const wkPdOut = (pre, n, what, p, t, one) => { const v = brkPd(n / p * 1e5, brkK(p, t)); return wkOut(`${pre}${wkN(n)} ${what} break${n === 1 ? '' : 's'} (${wkF(n / p * 1e5, 2)} per 100k machine picks) ÷ ${wkN(t / 1440, 2)} ${one ? 'days' : 'loom-days'} of 24 hours`, wkF(v, 1), one ? 'a day' : 'a loom a day', v); };
const WKL = {
  // ---- A. ideas used on every tab
  A1: (d) => { if (!d || !(d.fpicks > 0)) return null; const p = d.fpicks / 39.37, v = p / 1e5 / (d.days || 1);
    return wkOut(`${wkN(d.fpicks)} fabric picks ÷ 39.37 = ${wkN(p)} picks${d.days > 1 ? ` over ${d.days} days` : ''}`, wkF(v, 2), 'lakh', v); },
  A6: (d) => { if (!d || !ok(d.now) || !ok(d.prev)) return null; const v = d.now - d.prev, zero = !/[1-9]/.test(Math.abs(v).toFixed(d.dp));
    return wkOut(`${wkF(d.now, d.dp)} ${d.unit} on the day − ${wkF(d.prev, d.dp)} ${d.unit}, ${d.half ? 'half ' : ''}the average of the ${d.n} plant day${d.n === 1 ? '' : 's'} before${d.half ? ' (one shift was shut on the day)' : ''}`,
      zero ? 'no change' : (v > 0 ? '▲ +' : '▼ −') + Math.abs(v).toFixed(d.dp), d.unit, v); },
  A2e: (d) => { if (!d || !(d.tot > 0)) return null; const v = 100 * d.run / d.tot; return wkOut(`${wkN(d.run)} minutes run ÷ ${wkN(d.tot)} minutes run and stopped × 100`, wkF(v, 1), '%', v); },
  A2r: (d) => { if (!d || !(d.run > 0)) return null; const v = d.picks / d.run; return wkOut(`${wkN(d.picks)} machine picks ÷ ${wkN(d.run)} minutes run`, f0(v), 'RPM', v); },
  A2x: (d) => { if (!d || !(d.tot > 0)) return null; const v = d.picks / d.tot; return wkOut(`${wkN(d.picks)} machine picks ÷ ${wkN(d.tot)} minutes run and stopped`, f0(v), 'effective RPM', v); },
  A3: (d) => { if (!d || !(d.fpicks > 0)) return null; const v = 1000 * d.air / d.fpicks; return wkOut(`${wkN(d.air)} ft³ of air ÷ ${wkN(d.fpicks)} fabric picks × 1,000`, wkF(v, 1), 'ft³ per 1,000 picks', v); },
  A3b: (d) => { if (!d || !ok(d.apk) || !ok(d.rpm)) return null; const v = d.apk * d.pf * d.rpm / 1000;
    return wkOut(`Loom ${d.loom} (${d.hg}): benchmark ${wkF(d.apk, 1)} ft³ per 1,000 picks × ${d.pf} panel${d.pf === 1 ? '' : 's'} × its own ${wkN(d.rpm)} RPM ÷ 1,000`, wkF(v, 1), 'CFM', v); },
  A5: (d) => { if (!d || !ok(d.now) || !ok(d.ref)) return null; const t = d.ref * d.tol / 100, g = d.now - d.ref, miss = d.hi ? d.now < d.ref - t : d.now > d.ref + t;
    return wkOut(`${d.hg}: ${d.what} ${wkN(d.now, d.dp)} against ${d.name} ${wkN(d.ref, d.dp)}. Tolerance ${d.tol}% of ${wkN(d.ref, d.dp)} = ${wkN(t, d.dp + 1)}, so anything ${d.hi ? 'under' : 'over'} ${wkN(d.hi ? d.ref - t : d.ref + t, d.dp + 1)} is marked ${d.hi ? '▼' : '▲'} (this one ${miss ? 'is' : 'is not'}). Gap ${wkN(d.now, d.dp)} − ${wkN(d.ref, d.dp)}`,
      (g >= 0 ? '+' : '−') + Math.abs(g).toFixed(d.dp), d.what, g); },
  A7: (d) => { if (!d || !ok(d.cur) || !ok(d.prev)) return null; const v = d.cur - d.prev, zero = !/[1-9]/.test(d.fmt(Math.abs(v)));
    const of = d.of || 7, u = d.unit || '', du = String(d.dunit != null ? d.dunit : u).trim();
    return wkOut(`this week ${d.fmt(d.cur)}${u}${d.cn < of ? ` (${d.cn} of ${of} days)` : ''} − last week ${d.fmt(d.prev)}${u}${d.pn < of ? ` (${d.pn} of ${of} days)` : ''}`,
      zero ? 'no change' : (v > 0 ? '▲ +' : '▼ −') + d.fmt(Math.abs(v)), du, v); },
  A8: (d) => { if (!d || !ok(d.rs) || !(d.picks > 0)) return null; const v = 100 * d.rs / d.picks;
    return wkOut(`${wkR(d.rs)} saved a day ÷ ${wkN(d.picks)} picks × 100${d.own ? ` (÷ the ${wkN(d.own.n)} picks of its own × 100 = ${wkPz(100 * d.rs / d.own.n)} paise on ${d.own.of})` : ''}`, wkPz(v), 'paise per pick', v); },
  // ---- B. Actions
  B1c: (d) => { if (!d || !(d.run > 0)) return null; const v = d.air / d.run; return wkOut(`${wkN(d.air)} ft³ of air ÷ ${wkN(d.run)} minutes run`, wkF(v, 1), 'CFM', v); },
  B1t: (d) => { if (!d || !ok(d.air)) return null; const v = d.air / 1440; return wkOut(`${wkN(d.air)} ft³ of air in the day ÷ 1,440 minutes`, f0(v), 'CFM', v); },
  B1o: (d) => { if (!d || !ok(d.min)) return null; const v = d.min / 60; return wkOut(`${wkN(d.min)} loom-minutes powered down (24 h less run and stopped, loom by loom) ÷ 60`, wkF(v, 1), 'loom-h', v); },
  B1w: (d) => { if (!d || !(d.picks > 0)) return null; const v = d.wb / d.picks * 1e5; if (d.t > 0) return wkPdOut('', d.wb, 'weft', d.picks, d.t); return wkOut(`${wkN(d.wb)} weft breaks ÷ ${wkN(d.picks)} machine picks × 1,00,000`, wkF(v, 2), 'per 100k machine picks', v); },
  B1f: (d) => { if (!d || !ok(d.floor)) return null; return wkOut(`the highest main pressure of any loom that day, on loom ${d.loom} (${d.hg})`, wkF(d.floor, 2), 'kgf/cm²', d.floor, ': '); },
  B3: (d) => { if (!d || !ok(d.c0)) return null; const S = d.steps.filter((s) => ok(s.pp)), v = d.c0 + wkSum(S, (s) => s.pp);
    return wkOut(`${wkF(d.c0, 2)} paise now ${S.map((s) => `${s.pp < 0 ? '−' : '+'} ${Math.abs(s.pp).toFixed(Math.abs(s.pp) < 0.1 && s.pp !== 0 ? 3 : 2)} (${s.name})`).join(' ')}${d.left ? ` (left out: ${d.left})` : ''}`, wkF(v, 2), 'paise', v); },
  B4: (d) => { if (!d || !(d.P > 0)) return null; const v = 1 - (d.A + d.B + d.C) / d.P;
    return wkOut(`${d.days} of ${d.of} days: 1 − (A-grade folded picks ${wkN(d.A)} + B grade picks ${wkN(d.B)} + cut piece picks ${wkN(d.C)}) ÷ production picks ${wkN(d.P)}`, wkF(v * 100, 1), '%', v); },
  // Round A10 (Divyam, 26 Nov 2026): each quality's own folding % (B4:q) and the check line under By quality (B4:qt)
  'B4q': (d) => { if (!d || !(d.pf > 0) || !ok(d.s)) return null; const own = d.num / d.pf, pre = `${d.name}: its ${d.n} of ${d.m} days with a figure${d.held ? ` up to ${d.held}` : ''}, each day's own folding % weighted by its loom picks that day (${wkN(d.pf)} picks)`;
    return d.src === 'own' ? wkOut(pre, wkF(own * 100, 2), '%', own)
      : wkOut(`${pre} = its own ${wkF(own * 100, 2)}%; it ran under ${d.min} such days, so it uses ${d.src === 'own-last' ? 'its own figure from last month' : d.held ? 'the plant\'s over the same days' : 'the plant\'s month to date'}`, wkF(d.s * 100, 2), '%', d.s, ': '); },
  'B4qt': (d) => { if (!d || !ok(d.readd) || !ok(d.ps)) return null; const v = 100 * (d.readd - d.ps);
    return wkOut(`each quality's figure used × its loom picks, added up ÷ ${wkN(d.lp)} loom picks = ${wkF(d.readd * 100, 2)}%, against the plant's ${wkF(d.ps * 100, 2)}%`, `${Math.round(v * 100) < 0 ? '−' : '+'}${Math.abs(v).toFixed(2)}`, 'points', v, ': '); },
  // Round A10: the Quality bar's pooling (C6) and its week line (C7)
  C9: (d) => { if (!d || !ok(d.now) || !(d.ld > 0)) return null; return wkOut(`${d.hg}: profit ${wkR(d.tot)} ÷ ${wkN(d.ld)} loom-day${d.ld === 1 ? '' : 's'} with a loom cost${ok(d.ref) ? `; ${wkR(d.ref)} at its ${d.name} effective RPM` : ''}`, wkR(d.now), 'a loom a day', d.now); },
  C8: (d) => { if (!d || !d.hs || !d.hs.length) return null; const s = d.hs.slice().sort((a, b) => a - b), n = s.length;
    return wkOut(`${d.name}, ${d.w} cm: ${n} changes of ${wkTerms(s, (x) => wkF(x, 1), 6)} h, ${wkF(d.tot, 1)} h in all; the middle one`, wkF(d.med, 1), 'h', d.med); },
  C6: (d) => { if (!d || !(d.run > 0)) return null; const v = d.picks / d.run;
    return wkOut(`${d.hg}, ${d.w} cm: ${wkN(d.picks)} picks ÷ ${wkN(d.run)} minutes run over ${d.ld} loom-day${d.ld === 1 ? '' : 's'} of ${MIN_RUN()} minutes or more (Looms ran: ${d.ld})`, f0(v), 'RPM', v); },
  C7: (d) => { if (!d || !ok(d.now) || !(d.ref > 0)) return null; const v = (d.now - d.ref) / d.ref * 100;
    return wkOut(`this week, ${d.n} loom-day${d.n === 1 ? '' : 's'}: ${wkF(d.now, 1)} effective RPM against the ${d.nm} ${wkF(d.ref, 1)} (each loom-day's weighted by its minutes): (${wkF(d.now, 1)} − ${wkF(d.ref, 1)}) ÷ ${wkF(d.ref, 1)} × 100`, wkS(v, 1), '%', v); },
  B6: (d) => { if (!d) return null; const parts = [];
    if (ok(d.rsPicks)) parts.push(`lost picks ${wkN(d.picks)} × ${wkF(d.pp, 2)} paise ${d.by === 'realisation' ? 'of realisation per pick (the owner\'s valuation, in place of the cost per pick made)' : 'of cost per pick made (the lines paid whether or not the loom weaves)'} = ${wkR(d.rsPicks)}`);
    if (ok(d.rsAir) && d.ft3 > 0) parts.push(`extra air ${wkN(d.ft3)} ft³ × ₹${wkF(d.rsFt3 * 1000, 2)} per 1,000 ft³ = ${wkR(d.rsAir)}`);
    if (ok(d.rsPress) && d.press > 0) parts.push(`its step of the floor ladder (the compressor saving when its pressure comes down to its reference) ${wkR(d.rsPress)}`);
    if (!parts.length) return null; const v = (ok(d.rsPicks) ? d.rsPicks : 0) + (ok(d.rsAir) ? d.rsAir : 0) + (ok(d.rsPress) ? d.rsPress : 0);
    return wkOut(`Loom ${d.loom}${d.q || ''}: ${parts.join(' + ')}${parts.length > 1 ? '; together' : '; in all'}`, wkR(v), 'a day', v, ' '); },   // K chain R2: d.q, the quality in brackets
  C1: (d) => { if (!d || !ok(d.now) || !ok(d.ref) || d.ref === 0) return null; const p = (d.now - d.ref) / Math.abs(d.ref) * 100;
    return wkOut(`${d.hg}, ${d.what}: (${wkN(d.now, d.dp)} − ${d.name} ${wkN(d.ref, d.dp)}) ÷ ${wkN(d.ref, d.dp)} × 100`, `${gapNone(p) ? '±' : p > 0 ? '+' : '−'}${Math.abs(p).toFixed(1)}%`, '', p); },
  D1: (d) => { if (!d || !(d.n > 0)) return null; const k = (d.n - 1) * d.p, f = Math.floor(k), w = k - f, v = d.lo + (d.hi - d.lo) * w;
    return wkOut(`${d.hg}, ${d.what}: ${d.n} loom-days in order; ${wkN(d.p * 100)}% of the way along the ${d.n - 1} step${d.n === 2 ? '' : 's'} between them is ${wkN(k, 2)} steps, so ${wkN(w, 2)} of the way from ${wkN(d.lo, d.dp)} to ${wkN(d.hi, d.dp)}: ${wkN(d.lo, d.dp)} × ${wkN(1 - w, 2)} + ${wkN(d.hi, d.dp)} × ${wkN(w, 2)}`, wkN(v, d.dp), d.u || '', v); },
  L1: (d) => { if (!d || !ok(d.rpm)) return null; const v = erpmTgt() * d.rpm; return wkOut(`${d.hg}, ${d.w} cm: ${f0(erpmTgt() * 100)}% × target RPM ${wkN(d.rpm)}`, f0(v), 'effective RPM', v); },
  // ---- E. CFM and compressor money
  E1n: (d) => d && ok(d.air) ? wkOut(`${wkN(d.air)} ft³ of air in the day ÷ 1,440 minutes`, f0(d.air / 1440), 'CFM', d.air / 1440) : null,
  E1a: (d) => d && ok(d.after) ? wkOut(`${wkN(d.after)} ft³ (each loom above its reference brought down to it, the rest as they ran) ÷ 1,440 minutes`, f0(d.after / 1440), 'CFM', d.after / 1440) : null,
  E1s: (d) => { if (!d || !ok(d.air)) return null; const v = (d.air - d.after) / 1440;
    return wkOut(`${wkN(d.air)} − ${wkN(d.after)} = ${wkN(d.air - d.after)} ft³ a day${d.date ? ` on ${d.date}` : ''}; ÷ 1,440 minutes`, f0(v), 'CFM', v); },
  E1p: (d) => { if (!d || !(d.air > 0)) return null; const v = 100 * (d.air - d.after) / d.air; return wkOut(`${wkN(d.air - d.after)} ft³ saved ÷ ${wkN(d.air)} ft³ now × 100`, wkF(v, 1), '%', v); },
  E2k: (d) => { if (!d || !ok(d.ft3)) return null; const v = d.ft3 * d.kwhFt3; return wkOut(`${wkN(d.ft3)} ft³ of air saved × ${wkF(d.kwhFt3 * 1000, 2)} kWh per 1,000 ft³${d.how ? ` (${d.how})` : ''}`, f0(v), 'kWh a day', v); },
  // CQ4: the energy rate for the CFM saving (cpFit's figures, costing.js erWk), the base load and a day's kWh against what was expected
  E9: (d) => { if (!d || !ok(d.rate)) return null;
    const span = `${d.n} day${d.n === 1 ? '' : 's'}, ${d.from} – ${d.to}`, held = {few: `under ${d.min} days, so the slope is an estimate`, flat: 'the air hardly moves on these days, so the slope is an estimate', low: `the line's own slope ${wkF(d.raw, 2)} is under ${wkF(CP.lo, 2)}, so it is held there, an estimate`, high: `the line's own slope ${wkF(d.raw, 2)} is over the average ${wkF(d.avg, 2)}, so it is held there, an estimate`}[d.why];
    const pre = d.used === 'none' ? `no day from 5 Nov 2026 with a compressor reading and loom data up to ${d.date}, so the lowest slope is used, an estimate`
      : `line over ${span}${d.steps ? `, with ${d.steps} step${d.steps === 1 ? '' : 's'} in the base load` : ''}: kWh = ${ok(d.level) ? wkN(d.level) : 'base load'} + ${wkF(d.rate, 2)} × air in 1,000 ft³${ok(d.r2) ? `, R² ${wkF(d.r2, 2)}` : ''}; ${held || 'a saving uses the slope only'}`;
    return wkOut(pre, wkF(d.rate, 2), 'kWh per 1,000 ft³', d.rate); },
  E10: (d) => { if (!d || !ok(d.level)) return null;
    return wkOut(`the middle one of (kWh − ${wkF(d.b, 2)} × air in 1,000 ft³) over the last ${d.n} readings, ${d.from} – ${d.to}: ${d.list.map((v) => wkN(v)).join(', ')}`, f0(d.level), 'kWh a day', d.level); },
  E11: (d) => { if (!d || !ok(d.k) || !ok(d.rate)) return null; const v = d.k * 1.44 * d.rate;
    return wkOut(`1 CFM all day = 1.44 thousand ft³; × the slope ${wkF(d.k, 2)} kWh × ₹${wkF(d.rate, 2)} a unit`, wkR(v, 2), 'a day per CFM saved', v); },
  G6: (d) => { if (!d || !ok(d.kwh) || !ok(d.exp)) return null; const v = d.kwh - d.exp, p = d.exp > 0 ? 100 * v / d.exp : null;
    return wkOut(`${d.date}${ok(d.z) ? `, ${wkS(d.z, 1)} robust standard deviations from expected${d.out ? ' (an outlier)' : ' (not an outlier)'}` : ''}: ${wkN(d.kwh)} kWh − ${wkN(d.exp)} kWh expected (${wkN(d.level)} + ${wkF(d.b, 2)} × ${wkN(d.air / 1000)} thousand ft³, from the days before it)`, `${wkS(v, 0)} kWh (${wkS(p, 2)}%)`, '', v); },
  G3k: (d) => { if (!d || !ok(d.frac)) return null; const v = d.frac * d.kwh; return wkOut(`${wkF(d.frac * 100, 1)}% of the compressor's ${wkN(d.kwh)} kWh`, f0(v), 'kWh a day', v); },
  E2r: (d) => { if (!d || !ok(d.kwh)) return null; const v = d.kwh * d.rate; return wkOut(`${wkN(d.kwh, 1)} kWh × ₹${wkF(d.rate, 2)} a unit`, wkR(v), 'a day', v); },
  E2m: (d) => { if (!d || !ok(d.rs)) return null; const n = LIM('month_days'); return wkOut(`${wkR(d.rs, 2)} a day × ${wkN(n)} days`, wkR(d.rs * n), '', d.rs * n); },
  // Round U: d.src names where the kWh came from (5-19 Nov 2026: the power register, at the costing sheet's ₹ a unit)
  E3d: (d) => d && ok(d.rupees) ? wkOut(`${d.src || 'the costing sheet\'s Power (Compressor) line'} on ${d.date}, ${wkN(d.kwh)} kWh at ₹${wkF(d.rate, 2)} a unit`, wkR(d.rupees), '', d.rupees, ': ') : null,
  E3k: (d) => d && ok(d.kwh) ? wkOut(`${d.src || 'the costing sheet\'s Power (Compressor) line'} on ${d.date}`, f0(d.kwh), 'kWh', d.kwh, ': ') : null,
  E3e: (d) => { if (!d || !(d.ft3 > 0)) return null; const v = d.kwh / d.ft3 * 1000;   // Round T: ft³ only
    return wkOut(`${wkN(d.kwh)} kWh ÷ ${wkN(d.ft3)} ft³ of floor air × 1,000`, wkF(v, 2), 'kWh per 1,000 ft³', v); },
  E3a: (d) => { if (!d || !(d.ft3 > 0)) return null; const v = d.rupees / d.ft3 * 1000; return wkOut(`${wkR(d.rupees)} ÷ ${wkN(d.ft3)} ft³ of floor air × 1,000`, wkR(v, 2), 'per 1,000 ft³', v); },
  // Round T (20 Nov 2026): the CFM and Air per 1,000 picks views of the air and compressor card (calc.js airDay)
  // Round U (20 Nov 2026): the gap to the reference line (calc.js airRef), on the switch's reference (d.w)
  E7o: (d) => { if (!d || !ok(d.rair)) return null; const v = (d.air - d.rair) / 1440;
    return wkOut(`${wkN(d.air)} ft³ now − ${wkN(d.rair)} ft³ with each loom above its ${d.w} CFM brought down to it${d.none ? ` (${d.none} loom${d.none === 1 ? '' : 's'} with no ${d.w} CFM as ${d.none === 1 ? 'it' : 'they'} ran)` : ''} = ${wkN(d.air - d.rair)} ft³; ÷ 1,440 minutes`, f0(v), 'CFM', v); },
  E7r: (d) => { if (!d || !ok(d.rupees) || !(d.air > 0)) return null; const c = d.air / 1440, v = d.rupees / c;
    return wkOut(`${wkR(d.rupees)} ÷ ${wkF(c, 2)} CFM (${wkN(d.air)} ft³ ÷ 1,440 minutes)`, wkR(v, 2), 'a day per CFM', v); },
  E8o: (d) => { if (!d || !(d.fpicks > 0) || !ok(d.rair)) return null; const v = 1000 * (d.air - d.rair) / d.fpicks;
    return wkOut(`(${wkN(d.air)} ft³ now − ${wkN(d.rair)} ft³ with each loom above its ${d.w} CFM brought down to it) ÷ ${wkN(d.fpicks)} fabric picks × 1,000`, wkF(v, 1), 'ft³ per 1,000 picks', v); },
  E8k: (d) => { if (!d || !ok(d.kwh) || !(d.fpicks > 0)) return null; const p = d.fpicks / 39.37, v = 1e5 * d.kwh / p;
    return wkOut(`${wkN(d.kwh)} kWh ÷ ${wkN(p)} picks (${wkN(d.fpicks)} fabric picks ÷ 39.37) × 1,00,000`, f0(v), 'kWh per lakh picks', v); },
  E8r: (d) => { if (!d || !ok(d.rupees) || !(d.fpicks > 0)) return null; const p = d.fpicks / 39.37, v = 100 * d.rupees / p;
    return wkOut(`${wkR(d.rupees)} ÷ ${wkN(p)} picks (${wkN(d.fpicks)} fabric picks ÷ 39.37) × 100`, wkF(v, 2), 'paise per pick', v); },
  E6: (d) => { if (!d || !ok(d.rsFt3)) return null; const v = d.ft3 * d.rsFt3; return wkOut(`${d.date}: this ${d.what}'s ${wkN(d.ft3)} ft³ × the floor's ₹${wkF(d.rsFt3 * 1000, 2)} per 1,000 ft³`, wkR(v), '', v); },
  // ---- F. Effective RPM
  F1n: (d) => d && ok(d.now) ? wkOut(`${wkN(d.now)} fabric picks ÷ 39.37 = ${wkN(d.now / 39.37)} picks`, wkF(d.now / 39.37 / 1e5, 2), 'lakh', d.now / 39.37 / 1e5) : null,
  F1g: (d) => { if (!d || !ok(d.gain)) return null; const v = d.gain / 39.37 / 1e5;
    return wkOut(`(reference − effective RPM) × (run + stopped) minutes × panels, for each loom below its reference: ${d.terms.length ? wkTerms(d.terms, (t) => `loom ${t.loom}${t.q || ''}: (${wkN(t.ref)} − ${wkN(t.now, 1)}) × ${wkN(t.min)}${t.pf === 2 ? ' × 2' : ''}`) : 'no loom'} = ${wkN(d.gain)} fabric picks; ÷ 39.37 = ${wkN(d.gain / 39.37)} picks`, wkF(v, 2), 'lakh', v); },
  F1a: (d) => d && ok(d.now) ? wkOut(`${wkN(d.now)} + ${wkN(d.gain)} fabric picks gained = ${wkN(d.now + d.gain)}; ÷ 39.37 = ${wkN((d.now + d.gain) / 39.37)} picks`, wkF((d.now + d.gain) / 39.37 / 1e5, 2), 'lakh', (d.now + d.gain) / 39.37 / 1e5) : null,
  // the Shortfall cell prints "−n" for a loom below its reference and "0" for one at or past it
  F2: (d) => { if (!d || !ok(d.ref)) return null; const s = d.ref - d.now, p = Math.max(0, s) * d.min * d.pf / 39.37;
    return wkOut(`Loom ${d.loom}${d.q || ''}: picks short = its shortfall of ${wkN(Math.max(0, s), 1)} effective RPM × ${wkN(d.min)} minutes run and stopped${wkPn(d.pf)} ÷ 39.37 = ${wkN(p)} picks (${wkF(p / 1e5, 2)} lakh). The shortfall: reference ${wkN(d.ref, 1)} − ${wkN(d.now, 1)} now = ${wkN(Math.max(0, s), 1)}, shown as`, s > 0.5 ? '−' + f0(s) : '0', 'effective RPM', s, ' '); },
  // ---- G. Pressure
  G1n: (d) => d && ok(d.floor) ? wkOut(`the highest main pressure of any loom, both widths, on loom ${d.loom}${d.q || ''}`, wkF(d.floor, 2), 'kgf/cm²', d.floor, ': ') : null,
  G1a: (d) => d && ok(d.floor) ? wkOut(`each loom above its reference brought down to it, the rest as they ran; the highest is then${d.held ? ` on loom ${d.held}${d.hq || ''}` : ''}`, wkF(d.floor, 2), 'kgf/cm²', d.floor, ': ') : null,
  G2: (d) => { if (!d || !ok(d.top)) return null;
    return wkOut(`shift ${d.sh} of ${d.date}: ${d.near} loom${d.near === 1 ? '' : 's'} within ${LP.near} of the highest main pressure of any loom that ran${d.pinned ? `, and ${LP.n} or more in each of the last ${LP.hold} shifts, so the line gives` : `; not ${LP.n} or more for ${LP.hold} shifts running, so the line gives at least`}`, wkF(d.top, 2), 'kgf/cm²', d.top, ' '); },
  G3: (d) => { if (!d) return null; const v = pressFrac(d.now, d.after, d.rule); if (!ok(v)) return null;
    return wkOut(`the highest main pressure ${wkF(d.now, 2)} → ${wkF(d.after, 2)} after the work: ${wkF(Math.max(0, d.now - d.after), 2)} × ${d.rule}%`, wkF(v * 100, 1), '%', v); },
  G4: (d) => { if (!d) return null; return wkOut(`step 1: loom ${d.loom}${d.q || ''} (it sets the floor) brought from ${wkF(d.from, 2)} to its reference ${wkF(d.to, 2)}; the floor worked out again drops ${wkF(d.drop, 2)}, from ${wkF(d.before, 2)} to`, wkF(d.floor, 2), 'kgf/cm²', d.floor, ' '); },
  G5: (d) => { if (!d) return null; return wkOut(`${d.hg}: only its looms brought down to their reference (the others as they ran); the highest main pressure is then`, wkF(d.floor, 2), 'kgf/cm²', d.floor, ' '); },
  // ---- H, I. Stops (CQ3) and Warp breaks
  H1: (d) => { if (!d || !(d.tot > 0)) return null; const v = wkSum(d.parts, (p) => p.m) / 60; return wkOut(`${d.span}: ${d.parts.map((p) => `${p.n.toLowerCase()} ${wkN(p.m / 60, 1)}`).join(' + ')} loom-hours`, wkN(v, 1), 'loom-h, every loom\'s 24 hours', v); },
  H3: (d) => { if (!d || !(d.p > 0) || !(d.b > 0)) return null; const v = d.wb / d.p * 1e5, x = v / d.b, k = d.t > 0 ? brkK(d.p, d.t) : null;
    if (k) return wkOut(`${d.name || `Loom ${d.loom}`}: ${wkN(d.wb)} weft breaks ÷ ${wkN(d.t / 1440, 2)} loom-days of 24 hours = ${wkF(brkPd(v, k), 1)} a loom a day; ÷ the ${wkF(brkPd(d.b, k), 1)} its ${d.est ? 'estimated ' : ''}benchmark of ${wkF(d.b, 2)} per 100k allows on the same ${wkN(d.p)} machine picks`, x > BK_XMAX ? `over ${BK_XMAX}` : wkF(x, 2), BK_TB, x);
    return wkOut(`${d.name || `Loom ${d.loom}`}: ${wkN(d.wb)} weft breaks ÷ ${wkN(d.p)} machine picks × 1,00,000 = ${wkF(v, 2)} per 100k machine picks; ÷ its ${d.est ? 'estimated ' : ''}benchmark ${wkF(d.b, 2)}`, x > BK_XMAX ? `over ${BK_XMAX}` : wkF(x, 2), BK_TB, x); },
  H4: (d) => { if (!d) return null; const A = {run: d.run, stop: d.stop, p: d.p, rate: d.rate, mpb: d.mpb, fp: d.p * d.pf}, W = wfGain(A, d.b); if (!W) return null; const v = W.fp / 39.37 / d.nd;
    return wkOut(`Loom ${d.loom}${d.q || ''}: on for ${wkN(d.run + d.stop)} minutes, ran ${wkN(d.run)}; (${wkF(d.rate, 2)} − ${wkF(d.b, 2)}) ÷ 1,00,000 × ${wkN(d.p)} picks × ${wkF(d.mpb, 2)} minutes a stop = ${wkN((d.rate - d.b) / 1e5 * d.p * d.mpb)} minutes saved; run at the benchmark ${wkN(d.run + W.min)}, ${wkF((W.k - 1) * 100, 1)}% more; effective RPM ${wkN(W.erpm0)} → ${wkN(W.erpm1)}; ${wkN(W.fp)} fabric picks ÷ 39.37 ÷ ${wkN(d.nd, d.nd % 1 ? 1 : 0)} days it ran`, wkN(v), 'picks lost a day', v); },
  H5: (d) => { if (!d || !(d.P > 0)) return null; const N = d.now * d.P / 100, v = 100 * (N + d.add + d.cut) / (d.P + d.E);
    return wkOut(`${d.date}: (${wkR(N)} + ${wkR(d.add)} of the lines that grow + ${wkR(d.cut)} of cut pieces) ÷ (${wkN(d.P)} + ${wkN(d.E)} picks) × 100, against ${wkF(d.now, 2)} now`, wkF(v, 2), 'paise', v); },
  I1: (d) => { if (!d || !(d.picks > 0)) return null; const v = d.warp / d.picks * 1e5, al = d.one ? brkAllowed(d.bm, d.picks) : null;   // d.one: one day of the loom, told by its number of breaks (Divyam, 30 Dec 2026)
    if (d.one) return al > 0 ? wkOut(`${d.what}, ${wkN(d.warp)} warp breaks (${bkTimes(d.warp / al)}): its quality's warp benchmark of ${wkF(d.bm, 2)} per 100k × ${wkN(d.picks)} machine picks ÷ 1,00,000`, wkF(al, 1), 'breaks the benchmark allows', al) : wkOut(`${d.what}: the warp breaks in the loom file that day; no benchmark yet`, wkN(d.warp), 'warp breaks', d.warp);
    if (d.t > 0) { const k = brkK(d.picks, d.t); return wkPdOut(`${d.what}${ok(d.bm) && d.bm > 0 ? ` (${bkTimes(v / d.bm)} the ${wkF(brkPd(d.bm, k), 1)} a day its quality's warp benchmark allows on its picks)` : ''}: `, d.warp, 'warp', d.picks, d.t, d.loom); }
    return wkOut(`${d.what}${ok(d.bm) && d.bm > 0 ? ` (${bkTimes(v / d.bm)} its quality's warp benchmark of ${wkF(d.bm, 2)})` : ''}: ${wkN(d.warp)} warp breaks ÷ ${wkN(d.picks)} machine picks × 1,00,000`, wkF(v, 2), 'per 100k machine picks', v); },
  I2: (d) => { if (!d || !(d.picks > 0)) return null; const v = d.warp / d.picks * 1e5;
    if (d.t > 0) return wkPdOut(`Beam ${d.beam} on loom ${d.loom} (${d.q ? d.q.slice(2, -1) + '; ' : ''}its beam line allows ${wkF(brkPd(d.line, brkK(d.picks, d.t)), 1)} a day): `, d.warp, 'warp', d.picks, d.t, true);
    return wkOut(`Beam ${d.beam} on loom ${d.loom} (${d.q ? d.q.slice(2, -1) + '; ' : ''}its beam line is ${wkF(d.line, 2)}): ${wkN(d.warp)} breaks ÷ ${wkN(d.picks)} machine picks over its ${d.days} day${d.days === 1 ? '' : 's'} × 1,00,000`, wkF(v, 2), 'per 100k machine picks', v); },
  I4: (d) => d && d.med > 0 && ok(d.rate) ? d.k > 0 ? wkOut(`Beam ${d.beam} on loom ${d.loom}${d.q || ''}: ${wkF(brkPd(d.rate, d.k), 1)} breaks a day (${wkF(d.rate, 2)} per 100k machine picks) ÷ ${wkF(brkPd(d.med, d.k), 1)}, what the median of the ${d.n} other beams on this cloth (${wkF(d.med, 2)}) gives on the same picks`, bkTimes(d.rate / d.med), 'the other beams', d.rate / d.med) : wkOut(`Beam ${d.beam} on loom ${d.loom}${d.q || ''}: ${wkF(d.rate, 2)} breaks per 100k machine picks ÷ ${wkF(d.med, 2)}, the median of the ${d.n} other beams on this cloth`, bkTimes(d.rate / d.med), 'the other beams', d.rate / d.med) : null,
  B8: (d) => { if (!d || !ok(d.a) || !ok(d.b)) return null; const v = d.a - d.b, [f, u, w] = d.k === 'air' ? [(x) => wkF(x, 1), 'CFM', 'CFM'] : d.k === 'press' ? [(x) => wkF(x, 2), 'kgf/cm²', 'kgf/cm² of main pressure'] : [wkN, 'picks a day', 'picks a whole day'];   // the job judged by what it was for
    return wkOut(`Loom ${d.loom} on ${d.q}: ${f(d.a)} ${w} over ${d.na} day${d.na === 1 ? '' : 's'} after − ${f(d.b)} over ${d.nb} before`, (v < 0 ? '−' : v > 0 ? '+' : '') + f(Math.abs(v)), u, v); },
};
// ---- J. Costing (picks in lakh, as the costing days carry them)
Object.assign(WKL, {
  J1: (d) => { if (!d || !(d.picks > 0)) return null; const v = 100 * (d.total + (d.cut || 0)) / (d.picks * 1e5);
    return wkOut(`(total expenses ${wkR(d.total)} + cut piece loss ${wkR(d.cut || 0)}) ÷ ${wkN(d.picks * 1e5)} production picks × 100`, wkF(v, 2), 'paise', v); },
  // CQF (spec 13.1): the day's rupees over the picks made after the normal folding shortage. OPEX is recovered from the day's rupees
  // (foldRs), so the line shows each part.
  J2: (d) => { if (!d || !ok(d.rs) || !(d.picks > 0) || !ok(d.s) || !(d.s < 1)) return null; const bl = ok(d.bl) ? d.bl : 0, br = ok(d.brev) ? d.brev : 0, cut = d.cut || 0;
    const opex = d.rs - (bl + cut - br), nf = d.picks * (1 - d.s), v = 100 * d.rs / nf;
    return wkOut(`(OPEX ${wkR(opex)}, the costing sheet's operating expenses row, + B grade loss ${wkR(bl)} + cut piece loss ${wkR(cut)} − B grade revenue ${wkR(br)}) ÷ (${wkN(d.picks)} production picks × (1 − ${wkF(d.s * 100, 2)}% normal folding shortage, from ${d.n} costing day${d.n === 1 ? '' : 's'}) = ${wkN(nf)}) × 100`, wkF(v, 2), 'paise', v); },
  J3p: (d) => { if (!d || !ok(d.picks)) return null; const pk = ok(d.prev) && d.prev > 0 ? (d.picks / d.prev - 1) * 100 : null;
    return wkOut(`${ok(pk) ? `${wkS(pk, 1)}% against ${wkF(d.prev, 2)} lakh, ${d.half ? 'half ' : ''}the average of the ${d.n} plant day${d.n === 1 ? '' : 's'} before${d.half ? ', as one shift was shut on the day' : ''} ((${wkF(d.picks, 2)} ÷ ${wkF(d.prev, 2)} − 1) × 100); ` : ''}the costing file's production picks (metres × picks per inch)`, wkF(d.picks, 2), 'lakh', d.picks, ': '); },
  // MB1 (app audit change 4): the total cost the cost per pick is made of; the file's own total (its B grade line inside) and the cut piece loss it leaves out are the steps
  J3t: (d) => { if (!d || !ok(d.total)) return null; const v = d.total + (d.cut || 0);
    return wkOut(`the costing file's total expenses ${wkR(d.total)} (its total row, TOTAL AMOUNT${ok(d.bl) ? `, its B grade line ${wkR(d.bl)} inside` : ''}) + cut piece loss ${wkR(d.cut || 0)}, which that row leaves out`, wkR(v), '', v); },
  J3m: (d) => d && ok(d.metres) ? wkOut(`picks per loom = ${wkN(d.picks * 1e5)} picks ÷ ${wkN(d.looms, 1)} looms running = ${wkN(d.picks * 1e5 / d.looms)}; the costing file's metres produced`, f0(d.metres), 'm', d.metres, ': ') : null,
  J4: (d) => { if (!d || !(d.total > 0)) return null; const v = d.fixed / d.total; return wkOut(`${wkR(d.fixed)} on lines that are fixed per day ÷ ${wkR(d.total)} total expenses × 100`, wkF(v * 100, 1) + '%', '', v); },
  // MB4: the month at this pace, on Costing: total cost and picks each at the pace, the one ÷ the other = cost per pick made
  J23: (d) => { if (!d || !ok(d.so) || !(d.pso > 0)) return null; const g = (x) => (ok(x) ? x : 0) * d.left, c = d.so + g(d.avg), p = d.pso + g(d.pavg), v = 100 * c / p, days = `${d.left} day${d.left === 1 ? '' : 's'} left`;
    return wkOut(`total cost ${wkR(d.so)} over ${d.n} costing day${d.n === 1 ? '' : 's'} so far${d.left ? ` + ${wkR(d.avg)} a day (the last ${d.days}) × ${days}` : ''} = ${wkR(c)}; picks ${wkN(d.pso)}${d.left ? ` + ${wkN(d.pavg)} × ${d.left}` : ''} = ${wkN(p)}; ${wkR(c)} ÷ ${wkN(p)} × 100`, wkF(v, 2), 'paise', v); },
  J5: (d) => { if (!d || !(d.picks > 0)) return null; const v = 100 * (d.amount + (d.cut || 0)) / (d.picks * 1e5);
    return wkOut(`(the month's expenses ${wkR(d.amount)} + its cut piece loss ${wkR(d.cut || 0)}) ÷ ${wkN(d.picks * 1e5)} picks over ${d.days} day${d.days === 1 ? '' : 's'} × 100`, wkF(v, 2), 'paise', v); },
  J6: (d) => d && ok(d.ly) ? wkOut(`today ${wkF(d.cpp, 2)} paise, ${wkS(d.cpp - d.ly, 2)} paise against the same date last month; that date, ${d.lyDate}: (its expenses + cut piece loss) ÷ its picks`, wkF(d.ly, 2), 'paise', d.ly) : null,
  J7: (d) => { if (!d || !ok(d.prev)) return null; const v = wkSum(d.parts, (p) => p.e);
    const sg = (x) => (x > 0 ? '+' : x < 0 ? '−' : '±') + Math.abs(x).toFixed(2);   // as the card's Total row
    return wkOut(`${d.ref}: ${wkF(d.prev, 2)} paise; ${d.date}: ${wkF(d.prev + v, 2)} paise. The parts, in paise: ${d.parts.map((p, i) => `${p.e < 0 ? '−' : i ? '+' : ''} ${Math.abs(p.e).toFixed(2)} (${p.n})`.trim()).join(' ')}`, sg(v), 'paise', v); },
  J9: (d) => { if (!d || !(d.picks > 0)) return null; const P = d.picks * 1e5, v = 100 * (wkSum(d.types, (t) => t.a) + (d.cut || 0)) / P;
    return wkOut(`${d.types.map((t) => `${t.name.toLowerCase()} ${wkR(t.a)}`).join(' + ')} + cut piece loss ${wkR(d.cut || 0)}, each ÷ ${wkN(P)} picks × 100: ${d.types.map((t) => wkF(100 * t.a / P, 2)).join(' + ')} + ${wkF(100 * (d.cut || 0) / P, 2)}`, wkF(v, 2), 'paise', v); },
  J10: (d) => { if (!d || !(d.picks > 0)) return null; const v = 100 * d.fixed / (d.picks * 1e5); return wkOut(`${d.date}: fixed lines ${wkR(d.fixed)} ÷ ${wkN(d.picks * 1e5)} picks × 100`, wkF(v, 2), 'paise', v); },
  J11: (d) => { if (!d || !(d.picks > 0) || !ok(d.a)) return null; const v = 100 * d.a / (d.picks * 1e5); return wkOut(`${d.date}: ${d.n} ${wkR(d.a)} ÷ ${wkN(d.picks * 1e5)} picks × 100`, wkF(v, 2), 'paise', v); },
  J12: (d) => { if (!d || !(d.picks > 0) || !ok(d.units)) return null; const v = d.units / d.picks;
    return wkOut(`power cost per pick made ${wkR(d.amount)} ÷ ${wkN(d.picks * 1e5)} picks × 100 = ${wkF(100 * d.amount / (d.picks * 1e5), 2)} paise; ${wkN(d.units)} units ÷ ${wkF(d.picks, 2)} lakh picks`, wkF(v, 0), 'units per lakh picks', v); },
  J13: (d) => { if (!d || !(d.picks > 0) || !ok(d.cost)) return null; const v = 100 * d.cost / (d.picks * 1e5);
    return wkOut(`${wkR(d.cost)} ÷ ${wkN(d.looms, 1)} looms running = ${wkR(d.cost / d.looms)} a loom; labour lines ${wkR(d.cost)} ÷ ${wkN(d.picks * 1e5)} picks × 100`, wkF(v, 2), 'paise', v); },
  J14: (d) => { if (!d || !ok(d.ppi) || !ok(d.cpp)) return null; const v = d.cpp / 100 * d.ppi;
    return wkOut(`${d.hg}: ${wkN(d.tm)} m × ${wkF(d.ppi, 1)} picks per inch = ${wkN(d.tm * d.ppi)} picks; converting cost ${wkF(d.cpp, 2)} paise × ${wkF(d.ppi, 1)} ÷ 100`, '₹' + wkF(v, 2), 'a metre', v); },
  J15: (d) => { if (!d || !(d.produced > 0) || !ok(d.closing)) return null; const v = d.closing / d.produced;
    return wkOut(`${ok(d.dispatch) ? `dispatch ${wkN(d.dispatch)} m ÷ ${wkN(d.produced)} m × 100 = ${wkF(100 * d.dispatch / d.produced, 1)}%; ` : ''}stock days: ${wkN(d.closing)} m closing stock ÷ ${wkN(d.produced)} m produced`, wkF(v, 1), 'days', v); },
  J17: (d) => { if (!d || !(d.af > 0)) return null; const P = d.af, b = ok(d.bl) ? 100 * d.bl / P : null, c = ok(d.cl) ? 100 * d.cl / P : null; if (!ok(b) && !ok(c)) return null;   // P: A-grade folded picks, as the B grade register days carry them
    const v = (ok(b) ? b : 0) + (ok(c) ? c : 0), parts = [ok(b) ? `B grade loss ${wkR(d.bl)} ÷ ${wkN(P)} A-grade folded picks × 100 = ${wkF(b, 2)} paise` : 'no B grade loss on the file (left out)', ok(c) ? `cut piece loss ${wkR(d.cl)} ÷ the same picks × 100 = ${wkF(c, 2)} paise` : 'no cut piece loss on the file (left out)'];
    return wkOut(`${d.date}: ${ok(d.bm) && d.fm > 0 ? `B grade ${wkN(d.bm)} m ÷ ${wkN(d.fm)} m folded × 100 = ${wkF(100 * d.bm / d.fm, 2)}%; ` : ''}${parts.join('; ')}; together`, wkF(v, 2), 'paise', v, ' '); },
  J18: (d) => { if (!d || !(d.prod > 0)) return null; const v = 100 * d.m / d.prod; return wkOut(`${d.hg}: ${wkN(d.m)} m of B grade ÷ ${wkN(d.prod)} m it produced on register days × 100`, wkF(v, 2), '%', v); },
  J19: (d) => { if (!d || !ok(d.file) || !ok(d.calc)) return null; const v = d.file - d.calc, u = d.unit;
    const fm = (x) => u === 'rs' ? wkR(x, 2) : u === 'picks' ? wkN(x) + ' picks' : x.toFixed(3) + ' paise', sg = (x) => (x > 0 ? '+' : '−') + (u === 'rs' ? wkR(Math.abs(x), 2) : u === 'picks' ? wkN(Math.abs(x)) : Math.abs(x).toFixed(3));
    if (d.agree) return wkOut(`${d.what}: ${fm(d.file)} in the plant's file and ${fm(d.calc)} recomputed are within ₹${wkF(SC_TOL.rs, 2)}, ${wkN(SC_TOL.picks)} picks or ${SC_TOL.paise} paise of each other`, 'agrees', '', v, ': ');
    return wkOut(`${d.what}: ${ok(d.exp) && d.exp !== 0 ? `${sg(d.exp)} of it is expected from the day rules, ${sg(v - d.exp)} is unexplained; ` : ''}${fm(d.file)} in the plant's file − ${fm(d.calc)} recomputed`, sg(v), u === 'picks' ? 'picks' : u === 'rs' ? '' : 'paise', v); },
  J20: (d) => { if (!d || !ok(d.file) || !ok(d.correct)) return null; const v = d.file - d.correct;
    return wkOut(`the file's month total ${wkR(d.file)} is ${Math.abs(v) < 0.5 ? 'the same as' : `${wkR(Math.abs(v))} ${v >= 0 ? 'more' : 'less'} than`} the correct one: the recomputed day amounts from the 1st, added up`, wkR(d.correct), '', v); },
  J21: (d) => { if (!d || !ok(d.expected) || !ok(d.added)) return null; const v = d.added - d.expected;
    if (Math.abs(v) < 0.5) return wkOut(`${d.line}: the plant added ${wkR(d.added)} (today's running total before the day less ${d.prevDate}'s month total), and ${wkR(d.expected)} was expected (the single amount)`, 'as it should be', '', v, ': ');
    return wkOut(`${d.line}: the plant added ${wkR(d.added)} (today's running total before the day less ${d.prevDate}'s month total); ${wkR(d.expected)} was expected (the single amount); gap ${wkR(d.added)} − ${wkR(d.expected)}`, wkR(v), '', v); },
});

// ================================================================ Round A1 (Divyam, 24 Nov 2026): the Actions tiles' views
// One day's loom-days that ran (already filtered to the day and the width shown), grouped by quality (head group × width):
// picks, fabric picks, minutes run and stopped, air and looms, with efficiency (run ÷ run + stopped), average CFM per loom
// (air ÷ minutes run), the share of the floor's picks and of its air. The groups add up to the floor (the Actions tiles).
// Largest picks first.
// MB2: a plant figure (x.plant: a loom-shift whose reading is missing) brings its picks and its loom, never minutes or air: pf = the looms with one, per row.
function actByQuality(L) {
  const by = new Map(), add = (o, x) => { o.picks += x.picks || 0; o.fpicks += ok(x.fpicks) ? x.fpicks : (x.picks || 0); o.run += x.run || 0; o.stop += x.stop || 0; o.air += x.air || 0; o.looms.add(x.loom); if (x.plant) o.pf.add(x.loom); };
  const nu = () => ({picks: 0, fpicks: 0, run: 0, stop: 0, air: 0, looms: new Set(), pf: new Set()}), tot = nu();
  for (const x of L || []) {
    if (!(x.run > 0) && !x.plant) continue;
    const k = x.hg + '|' + x.width;
    if (!by.has(k)) by.set(k, Object.assign(nu(), {key: k, hg: x.hg, width: String(x.width)}));
    add(by.get(k), x); add(tot, x);
  }
  const fin = (o) => Object.assign(o, {n: o.looms.size, eff: o.run + o.stop > 0 ? 100 * o.run / (o.run + o.stop) : null, cfm: o.run > 0 ? o.air / o.run : null,
    floor_cfm: o.air / 1440, share: tot.fpicks > 0 ? o.fpicks / tot.fpicks : null, airShare: tot.air > 0 ? o.air / tot.air : null});
  return {rows: [...by.values()].map(fin).sort((a, b) => b.fpicks - a.fpicks || a.key.localeCompare(b.key)), total: fin(tot)};
}
// A loom's last change of quality in the loom data up to `upto`: the latest day it ran a head group it did not run on the
// day it last ran before, or ran two head groups in one day (a change within the day). L: loom-days [{date, loom, hg, run}].
// change: {date, from: [...], to: [...]} or null; first: the first day the data holds for the loom (null: it never ran).
function lastChange(L, loom, upto) {
  const by = new Map();
  for (const x of L || []) { if (String(x.loom) !== String(loom) || !(x.run > 0) || (upto && x.date > upto)) continue; if (!by.has(x.date)) by.set(x.date, new Set()); by.get(x.date).add(x.hg); }
  const ds = [...by.keys()].sort();
  let change = null;
  ds.forEach((d, i) => {
    const cur = by.get(d), prev = i ? by.get(ds[i - 1]) : null;
    if (cur.size > 1) change = {date: d, from: prev ? [...prev].sort() : [], to: [...cur].sort()};
    else if (prev && ![...cur].some((h) => prev.has(h))) change = {date: d, from: [...prev].sort(), to: [...cur].sort()};
  });
  return {change, first: ds[0] || null};
}
// The looms at the floor pressure (the day's highest main pressure, both widths), and the next level down with its looms.
// looms: [{loom, hg, width, main}] (D.pressure.looms). A loom is at the floor when its main pressure equals it (1e-6).
function floorLooms(looms, floor) {
  const L = (looms || []).filter((l) => pRead(l.main));   // K4
  if (!pRead(floor) || !L.length) return {at: [], next: null, nextLooms: [], of: L.length};
  const at = L.filter((l) => Math.abs(l.main - floor) < 1e-6), rest = L.filter((l) => l.main < floor - 1e-6);
  const next = rest.length ? Math.max(...rest.map((l) => l.main)) : null;
  return {at, next, nextLooms: next == null ? [] : rest.filter((l) => Math.abs(l.main - next) < 1e-6), of: L.length};
}
// The looms powered down on one day: util rows [{loom, width, run, stop, off}] (off in minutes, already for the day and the
// width shown) with the head groups each ran that day (L: the day's loom-days), else its latest head group (hgNow, the
// loom's last quality: 'last'). Most minutes first; total = the minutes added up (the Powered down tile).
function offLooms(util, L, hgNow) {
  const ran = new Map();
  for (const x of L || []) { if (!(x.run > 0)) continue; const k = String(x.loom); if (!ran.has(k)) ran.set(k, new Set()); ran.get(k).add(x.hg); }
  const rows = (util || []).filter((u) => u.off > 0).map((u) => {
    const h = ran.get(String(u.loom)), last = !h && hgNow ? hgNow[u.loom] || hgNow[String(u.loom)] || null : null;
    return {loom: u.loom, width: String(u.width), off: u.off, run: u.run || 0, stop: u.stop || 0, hgs: h ? [...h].sort() : last ? [last] : [], last: !h && !!last};
  }).sort((a, b) => b.off - a.off || a.loom - b.loom);
  return {rows, total: rows.reduce((a, r) => a + r.off, 0)};
}

// ================================================================ Round A9 (Divyam, 26 Nov 2026): the production check
// One day's loom readings against the costing file's production table, by quality × loom width, and (MB2) loom by loom inside each row. L: the day's loom-days (D.loomdays of that date, both widths:
// {loom, width, hg0, hg, fpicks, picks, run}); P: that costing day's production rows (COST.days[].prod: {q, root, looms,
// rpm, dm, nm, tm, ppi, pp}); names: {root|width: shown name} (from every loom-day, so an Excel row finds its name on a day
// its quality did not run); set: {pct, m}, the flag levels (app_settings, 0019; 2% and 100 m to begin with).
// - The file has no width column: a row takes the width its quality ran on in the loom readings that day; a quality on both
//   widths gives each row the width whose loom RPM (machine picks ÷ minutes run) is nearer the row's RPM; a quality the looms
//   ran on both widths with fewer than two file lines (or a line with no RPM) is compared across both widths at once ('both').
// - Rows are compared by the shown name × width, so qualities shown as one head group (Pashmina Twill and Rangila Twill as
//   Rangila Twill 54) are compared together, as the plant books them.
// - Loom metres = each loom-day's fabric picks ÷ 39.37 ÷ the file's picks per inch for its own quality (PROD.PICK ÷ metres of
//   its rows, that width), else the name's; loom picks = fabric picks ÷ 39.37 (the file's PROD.PICK unit).
// - Gap = loom − file; % of the file. Flagged when |gap| > set.m metres AND |gap %| > set.pct. A row on one side only
//   (the file has the quality and no loom ran it, the loom readings have it and the file does not, or the file's quality name
//   has no head group) is never 0: it is named with its reason and flagged when its own metres pass set.m (a loom-only row:
//   its picks ÷ the file's picks per metre for the whole day, as it has no picks per inch of its own).
// - MB2 (Divyam, 25 Dec 2026; app audit change 8): rd = the day's READING sheet (rdDay; null = not known: everything above, as before). With it a line takes the width the sheet gives its
//   name; a name still waiting for its head group is counted with the quality its looms ran by their own files (two thirds of its metres), before a gap is told (r.wait names it), or with
//   the looms that have no head group either (r.un); and every row carries its looms (r.by: {loom, m, xl, gone}), so a loom only one side counts is named (r.one):
//   file = [{loom, m, sh}] metres in the costing file and no reading (sh: the shifts missing); loom = [{loom, m}] a reading and no metres in the file; as = [{loom, m, hg}] the file counts it
//   here and its own file says another quality (hg); to = [{loom, m, q}] it ran here and the file counts it under q.
function prodCheck(L, P, names, set, rd) {
  const key = (n, w) => n + '|' + w, nm = names || {};
  const loom = new Map(), rootW = new Map();   // root -> {width: {picks, run}}
  for (const x of L || []) {
    if (!x || !(x.fpicks > 0) || !x.hg0 || x.hg0 === 'Unassigned') continue;
    const w = String(x.width), rw = rootW.get(x.hg0) || {}; rootW.set(x.hg0, rw);
    const t = rw[w] = rw[w] || {picks: 0, run: 0}; t.picks += x.picks || 0; t.run += x.run || 0;
  }
  const xl = new Map(), noHg = [], ppiOf = new Map(), xlOnly = [], both = new Set();
  const lines = new Map(); for (const p of P || []) if (p && p.root) lines.set(p.root, (lines.get(p.root) || 0) + (ok(p.rpm) ? 1 : 1e9));
  for (const [root, rw] of rootW) if (Object.keys(rw).length > 1 && !((lines.get(root) || 0) >= 2 && lines.get(root) < 1e9)) both.add(root);
  const RD = rd ? rd.rows : [], mainOf = new Map(), rdW = new Map(), waitOf = new Map(), unOf = new Map();   // MB2
  for (const x of L || []) if (x && x.fpicks > 0) { const o = mainOf.get(+x.loom); if (!o || x.fpicks > o.fpicks) mainOf.set(+x.loom, x); }
  if (RD.length) {
    const size = new Map(), took = new Set(), kOf = (p) => rdKey(p.q), mOf = (p) => (p.dm || 0) + (p.nm || 0), PL = (P || []).filter(Boolean);
    for (const r of RD) { if (!size.has(r.key)) size.set(r.key, new Map()); const z = size.get(r.key); z.set(r.w, (z.get(r.w) || 0) + r.m); }
    for (const p of PL) {
      const k = kOf(p), z = size.get(k); if (!z) continue;
      if (z.size === 1) rdW.set(p, [...z.keys()][0]);
      else if (PL.filter((x) => kOf(x) === k).length > 1) { const free = [...z].filter(([w]) => !took.has(k + w)).sort((a, b) => Math.abs(a[1] - mOf(p)) - Math.abs(b[1] - mOf(p)))[0]; if (free) { took.add(k + free[0]); rdW.set(p, free[0]); } }
      if (p.root) continue;
      const R = RD.filter((r) => r.key === k), tot = R.reduce((a, r) => a + r.m, 0), by = new Map(); for (const r of R) { const x = mainOf.get(r.loom), g = !x || r.gone ? '' : x.hg0 && x.hg0 !== 'Unassigned' ? x.hg0 : 'Unassigned'; by.set(g, (by.get(g) || 0) + r.m); }
      const [g, gm] = [...by].sort((a, b) => b[1] - a[1])[0]; if (!g || gm < RD_SHARE * tot - 1e-9) continue;
      if (g !== 'Unassigned') waitOf.set(p, g); else unOf.set(k, {p, picks: 0, looms: new Set(), w: rdW.get(p) || null, by: new Map()});
    }
    for (const root of [...both]) { const S = PL.filter((p) => (p.root || waitOf.get(p)) === root); if (S.length && S.every((p) => rdW.has(p))) both.delete(root); }
  }
  const keyOfLoom = (n) => { const R = RD.filter((r) => r.loom === n); return R.length ? R.reduce((a, r) => r.m > a.m ? r : a).key : null; };
  for (const p0 of P || []) {
    if (!p0) continue;
    const m = (p0.dm || 0) + (p0.nm || 0), wait = !p0.root && waitOf.has(p0), p = wait ? Object.assign({}, p0, {root: waitOf.get(p0)}) : p0;
    if (!p.root) { if (!unOf.has(rdKey(p.q))) noHg.push({q: p.q, m, picks: p.pp || 0, looms: p.looms || 0}); continue; }
    const rw = rootW.get(p.root) || {}, ws = Object.keys(rw);
    let w = ws.length === 1 ? ws[0] : null;
    if (both.has(p.root)) w = 'both'; else if (rdW.has(p0)) w = rdW.get(p0);   // one file line (or no RPM) for a quality the looms ran on both widths: compared across both
    else if (ws.length > 1) w = ws.map((k) => [k, rw[k].run > 0 ? rw[k].picks / rw[k].run : null]).filter((a) => a[1] != null)
      .sort((a, b) => Math.abs(a[1] - p.rpm) - Math.abs(b[1] - p.rpm) || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? null;
    if (!w) { xlOnly.push({q: p.q, root: p.root, m, picks: p.pp || 0, looms: p.looms || 0}); continue; }
    const name = nm[key(p.root, w)] || nm[key(p.root, '190')] || nm[key(p.root, '280')] || p.root, k = key(name, w);
    const g = xl.get(k) || {name, width: w, m: 0, picks: 0, looms: 0, qs: [], wait: []}; xl.set(k, g);
    g.m += m; g.picks += p.pp || 0; g.looms += p.looms || 0; g.qs.push(p.q); if (wait) g.wait.push(p.q);
    const pk = key(p.root, w), o = ppiOf.get(pk) || {pp: 0, m: 0}; ppiOf.set(pk, o); o.pp += p.pp || 0; o.m += m;
  }
  const unas = {picks: 0, looms: new Set()};
  for (const x of L || []) {
    if (!x || !(x.fpicks > 0)) continue;
    if (!x.hg0 || x.hg0 === 'Unassigned') {
      const u = unOf.get(keyOfLoom(+x.loom)); if (u) { const pk = x.fpicks / 39.37; u.picks += pk; u.looms.add(x.loom); u.by.set(+x.loom, (u.by.get(+x.loom) || 0) + pk); u.w = u.w || String(x.width); continue; }
      unas.picks += x.fpicks / 39.37; unas.looms.add(x.loom); continue;
    }
    const w = both.has(x.hg0) ? 'both' : String(x.width), name = both.has(x.hg0) ? (nm[key(x.hg0, '190')] || x.hg || x.hg0) : (x.hg || nm[key(x.hg0, w)] || x.hg0), k = key(name, w);
    const g = loom.get(k) || {name, width: w, picks: 0, m: 0, nom: 0, looms: new Set(), roots: new Set(), by: new Map()}; loom.set(k, g);
    const pk = x.fpicks / 39.37, o = ppiOf.get(key(x.hg0, w)), X = xl.get(k);
    const ppi = o && o.m > 0 ? o.pp / o.m : X && X.m > 0 ? X.picks / X.m : null;
    g.picks += pk; g.looms.add(x.loom); g.roots.add(x.hg0);
    if (ppi > 0) { g.m += pk / ppi; g.by.set(+x.loom, (g.by.get(+x.loom) || 0) + pk / ppi); } else g.nom += pk;
  }
  const rows = [], S = set || {}, big = (m) => Math.abs(m) > (S.m ?? 0);
  const fpm = (() => { let a = 0, b = 0; for (const p of P || []) if (p) { a += p.pp || 0; b += (p.dm || 0) + (p.nm || 0); } return b > 0 ? a / b : null; })();
  for (const k of new Set([...loom.keys(), ...xl.keys()])) {
    const a = loom.get(k), b = xl.get(k);
    const r = {name: (a || b).name, width: (a || b).width, looms: a ? [...a.looms].sort((p, q) => p - q) : [], xlLooms: b ? b.looms : null, qs: b ? b.qs : [],
               loomM: a && !a.nom ? a.m : null, loomPicks: a ? a.picks : null, xlM: b ? b.m : null, xlPicks: b ? b.picks : null, gapM: null, gapPicks: null, pct: null, flag: false, why: null, wait: b ? b.wait : []};
    if (RD.length) prodLooms(r, a, RD, mainOf);
    if (!a) { r.why = 'not in the loom readings'; r.flag = big(b.m); }
    else if (!b) { r.why = 'not in the costing file\'s production table'; r.loomM = null; r.flag = fpm > 0 && big(a.picks / fpm); }   // flagged at the file's own picks per metre for the day
    else if (a.nom) { r.why = 'no picks per inch for it in the costing file'; r.gapPicks = a.picks - b.picks; r.flag = fpm > 0 && big(r.gapPicks / fpm); }
    else {
      r.gapM = a.m - b.m; r.gapPicks = a.picks - b.picks; r.pct = b.m > 0 ? 100 * r.gapM / b.m : null;
      r.flag = r.pct != null && Math.abs(r.gapM) > (S.m ?? 0) && Math.abs(r.pct) > (S.pct ?? 0);
    }
    rows.push(r);
  }
  for (const u of unOf.values()) {   // MB2: a costing name and its looms, neither with a head group yet: one row, compared
    const xm = (u.p.dm || 0) + (u.p.nm || 0), ppi = xm > 0 && u.p.pp > 0 ? u.p.pp / xm : null, m = ppi ? u.picks / ppi : null, r = {name: u.p.q, width: u.w, looms: [...u.looms].sort((a, b) => a - b), xlLooms: u.p.looms || 0, qs: [u.p.q], loomM: m, loomPicks: u.picks, xlM: xm, xlPicks: u.p.pp || 0,
      gapM: m == null ? null : m - xm, gapPicks: u.picks - (u.p.pp || 0), pct: m == null || !(xm > 0) ? null : 100 * (m - xm) / xm, flag: false, why: m == null ? 'no picks per inch for it in the costing file' : null, wait: [], un: true};
    r.flag = r.gapM != null ? r.pct != null && big(r.gapM) && Math.abs(r.pct) > (S.pct ?? 0) : fpm > 0 && big(r.gapPicks / fpm);
    prodLooms(r, {looms: u.looms, by: new Map([...u.by].map(([n, pk]) => [n, ppi ? pk / ppi : 0]))}, RD, mainOf); rows.push(r);
  }
  if (unas.picks > 0) rows.push({name: 'Unassigned', width: null, looms: [...unas.looms].sort((p, q) => p - q), xlLooms: null, qs: [], loomM: null, loomPicks: unas.picks, xlM: null, xlPicks: null, gapM: null, gapPicks: null, pct: null,
    flag: fpm > 0 && big(unas.picks / fpm), why: 'the loom\'s style has no head group (Needs a head group on Actions)'});
  for (const n of noHg) rows.push({name: n.q, width: null, looms: [], xlLooms: n.looms, qs: [n.q], loomM: null, loomPicks: null, xlM: n.m, xlPicks: n.picks, gapM: null, gapPicks: null, pct: null, flag: big(n.m), why: 'the costing file\'s quality name has no head group'});
  for (const n of xlOnly) rows.push({name: nm[key(n.root, '190')] || nm[key(n.root, '280')] || n.root, width: null, looms: [], xlLooms: n.looms, qs: [n.q], loomM: null, loomPicks: null, xlM: n.m, xlPicks: n.picks, gapM: null, gapPicks: null, pct: null, flag: big(n.m), why: 'not in the loom readings'});
  rows.sort((p, q) => (q.flag - p.flag) || Math.abs(q.gapM ?? q.xlM ?? 0) - Math.abs(p.gapM ?? p.xlM ?? 0) || (p.name < q.name ? -1 : 1));
  const T = (f) => rows.reduce((s, r) => s + (r.gapM == null ? 0 : r[f]), 0);
  return {rows, flagged: rows.filter((r) => r.flag).length, loomM: T('loomM'), xlM: T('xlM')};
}
// MB2: the looms of one row on both sides, and those only one side counts. a: the row's loom side {looms, by: Map loom → metres} (null = none); RD: the day's sheet; mainOf: each loom's
// main record of the day
function prodLooms(r, a, RD, mainOf) {
  const keys = new Set(r.qs.map(rdKey)), M = new Map(), at = (n) => M.get(n) || M.set(n, {loom: n, m: null, xl: null, gone: 0, sh: ''}).get(n);
  for (const [n, m] of a ? a.by : []) at(n).m = m;
  const ran = new Set(a ? [...a.looms].map(Number) : []);   // a loom that ran here with no picks per inch to turn into metres is on both sides
  for (const x of RD) if (keys.has(x.key) && (r.width === 'both' || !x.w || x.w === String(r.width))) { const o = at(x.loom); o.xl = (o.xl || 0) + x.m; if (x.gone) { o.gone += x.m; o.sh += x.sh; } }
  r.by = [...M.values()].sort((p, q) => Math.abs((q.m || 0) - (q.xl || 0)) - Math.abs((p.m || 0) - (p.xl || 0)) || p.loom - q.loom);
  const one = {file: [], loom: [], as: [], to: []};
  for (const o of r.by) {
    if (o.gone > 0) one.file.push({loom: o.loom, m: o.gone, sh: o.sh});
    else if (o.xl > 0 && o.m == null && !ran.has(o.loom)) { const x = mainOf.get(o.loom); if (x) one.as.push({loom: o.loom, m: o.xl, hg: x.hg || 'Unassigned'}); else one.file.push({loom: o.loom, m: o.xl, sh: ''}); }
    else if (o.m > 0 && o.xl == null) { const q = RD.filter((x) => x.loom === o.loom).sort((p, z) => z.m - p.m)[0]; if (q) one.to.push({loom: o.loom, m: o.m, q: q.name}); else one.loom.push({loom: o.loom, m: o.m}); }
  }
  r.one = one;
}
// The one-sided looms of a row, in words ([] = every loom is on both sides)
function prodOneTxt(r) {
  const O = r.one; if (!O) return [];
  const f = (x) => Math.round(x).toLocaleString('en-IN'), ls = (A, t) => A.slice(0, 4).map(t).join(', ') + (A.length > 4 ? ` and ${A.length - 4} more` : ''), s = (A) => `Loom${A.length === 1 ? '' : 's'}`, out = [];
  if (O.file.length) out.push(`${s(O.file)} ${ls(O.file, (x) => `${x.loom} (${f(x.m)} m${x.sh && x.sh.length === 1 ? `, shift ${x.sh}` : ''})`)}: in the costing file only, no loom reading`);
  if (O.loom.length) out.push(`${s(O.loom)} ${ls(O.loom, (x) => `${x.loom} (${f(x.m)} m)`)}: in the loom files only, no metres in the costing file`);
  const by = (A, k) => [...A.reduce((m, x) => m.set(x[k], (m.get(x[k]) || []).concat(x)), new Map())];
  for (const [hg, A] of by(O.as, 'hg')) out.push(`${s(A)} ${ls(A, (x) => `${x.loom} (${f(x.m)} m)`)}: the costing file counts ${A.length === 1 ? 'it' : 'them'} here; ${A.length === 1 ? 'its' : 'their'} own loom file says ${hg === 'Unassigned' ? 'a name with no head group' : hg}`);
  for (const [q, A] of by(O.to, 'q')) out.push(`${s(A)} ${ls(A, (x) => `${x.loom} (${f(x.m)} m)`)}: ${A.length === 1 ? 'its' : 'their'} own loom file says this quality; the costing file counts ${A.length === 1 ? 'it' : 'them'} under "${q}"`);
  return out;
}
// The names each Style-map head group shows on each width, from every loom-day: {root|width: name}.
function prodNames(L) { const o = {}; for (const x of L || []) if (x && x.hg0 && x.hg) o[x.hg0 + '|' + x.width] = x.hg; return o; }
// A missed reading is "likely" when its loom-day's quality × width row on the day's production check has the loom readings
// below the file by more than the flag levels (the file counted production the loom readings miss).
function missedLikely(m, chk) {
  if (!m || m.kind !== 'short' || !chk) return false;
  const r = chk.rows.find((x) => x.name === m.hg && (x.width === String(m.width) || x.width === 'both'));
  return !!(r && r.flag && r.gapM != null && r.gapM < 0);
}

// ---- Round C2a (Divyam, 28 Nov 2026; audit #30, #31, #40, #41, #42): the charts drawn above Costing's tables. Each takes the
// table's own figures, so the chart and the table under it always agree. Gaps stay gaps (null), never 0.
// #30 Fixed against variable cost: the day's lines by cost type (fixed, attendance, output, lumpy, in that order, the types
// present): amount ₹, share of the day's cost (₹ ÷ total) and paise per pick (₹ ÷ (lakh picks × 1e5) × 100).
const CT_ORDER = ['fixed', 'attendance', 'output', 'lumpy'];
function costTypeSplit(lines, total, picks) {
  const by = {};
  for (const l of lines || []) { const o = by[l.t] = by[l.t] || {t: l.t, a: 0, lines: []}; o.a += l.a; o.lines.push(l); }
  return CT_ORDER.filter((t) => by[t]).map((t) => ({...by[t], share: total ? by[t].a / total : null, pp: picks ? by[t].a / (picks * 1e5) * 100 : null}));
}
// BM chain BM4 (Divyam, 22 Dec 2026, period options): the same split over a period: each line's rupees added over the days (the largest first),
// ÷ the days' cost and ÷ their picks added, never an average of daily paise. A day with no picks has no cost per pick: left out and named (out).
function costTypePer(days) {
  const U = (days || []).filter((d) => d.picks > 0 && ok(d.total)), by = new Map();
  for (const d of U) for (const l of d.lines || []) { if (!ok(l.a)) continue; const k = l.t + '|' + l.n; if (!by.has(k)) by.set(k, {n: l.n, t: l.t, a: 0}); by.get(k).a += l.a; }
  const lines = [...by.values()].sort((a, b) => b.a - a.a || (a.n < b.n ? -1 : 1)), total = U.reduce((a, d) => a + d.total, 0), picks = U.reduce((a, d) => a + d.picks, 0);
  return {n: U.length, lines, total, picks, split: costTypeSplit(lines, total, picks), out: (days || []).filter((d) => !U.includes(d)).map((d) => d.date)};
}
// Costing's Production by quality head group over a period: each head group's metres, picks and loom-days added over the costing days of the period
function prodPer(days) {
  const by = {};
  for (const d of days || []) for (const h of d.hg || []) { const g = by[h.hg] = by[h.hg] || {hg: h.hg, names: new Set(), dm: 0, nm: 0, tm: 0, pp: 0, loomdays: 0}; for (const n of h.names || []) g.names.add(n); g.dm += h.dm || 0; g.nm += h.nm || 0; g.tm += h.tm; g.pp += h.pp; g.loomdays += h.looms; }
  return Object.values(by).sort((a, c) => c.tm - a.tm);
}
// The calendar days between two days that are not among `have` (a period's days with no costing file: named, never counted as 0)
function daysMissing(from, to, have) {
  const H = new Set(have || []), out = []; if (!from || !to) return out;
  for (let d = from; d <= to; d = addDays(d, 1)) if (!H.has(d)) out.push(d);
  return out;
}
// #31 Production by quality head group: rows {hg, dm, nm, tm} → bars of metres with day and night parts and each row's share of
// all metres (tm ÷ Σ tm). A row with no metres is left out of the chart (it stays in the table).
function prodBars(rows) {
  const R = (rows || []).filter((r) => ok(r.tm) && r.tm > 0), T = R.reduce((a, r) => a + r.tm, 0);
  return R.map((r) => ({hg: r.hg, tm: r.tm, dm: ok(r.dm) ? r.dm : null, nm: ok(r.nm) ? r.nm : null, share: T ? r.tm / T : null}));
}
// #40 B grade by head group: rows {hg, m, prod, pct, rs, miss} → bars of the B grade share (% of produced metres); a row with no
// share (no produced metres on register days) is left out of the chart and named (out).
function bgHgBars(rows) {
  const R = rows || [];
  return {bars: R.filter((r) => ok(r.pct)), out: R.filter((r) => !ok(r.pct)).map((r) => r.hg)};
}
// #42 Month to date by expense line: the table's rows (the top n lines by month total, "Other lines (k)" for the rest, then the
// cut piece loss), each with its paise per pick for the month (month ₹ ÷ (month lakh picks × 1e5) × 100) and its share of the
// month's cost incl. cut piece loss (month ₹ ÷ (Σ month ₹ of the lines + month cut piece loss)).
function mtdLineBars(lines, mtdPicks, mtdCut, n = 14) {
  const L = (lines || []).slice().sort((a, c) => c.mt - a.mt), pp = (v) => mtdPicks ? v / (mtdPicks * 1e5) * 100 : null;
  const tot = L.reduce((a, l) => a + l.mt, 0) + (mtdCut || 0);
  const rows = L.slice(0, n).map((l) => ({label: l.n, mt: l.mt}));
  if (L.length > n) rows.push({label: `Other lines (${L.length - n})`, mt: L.slice(n).reduce((a, l) => a + l.mt, 0), other: true});
  rows.push({label: 'Cut piece loss', mt: mtdCut || 0, cut: true});
  return rows.map((r) => ({...r, pp: pp(r.mt), share: tot ? r.mt / tot : null}));
}

// ---- Round C2b (Divyam, 28 Nov 2026; claude/2026-11-28_data-viz-audit.md items 8, 9, 37): the pure pieces of the Actions charts.
// #8 Where the saving is as a bridge: cost per pick now, the five steps (each its own paise, so they add up), the target cost
// per pick. A step with no figure (left out: no compressor reading, no main pressure) is a gap: its slot reads "—", no bar, and
// the running figure carries on, as the table's foot (tc.cpp) leaves it out too. names: {id: label}.
function tcBridge(tc, names, nowLabel, endLabel) {
  if (!tc || !tc.ok || !ok(tc.c0) || !ok(tc.cpp)) return null;
  const nm = (id) => (names && names[id]) || id;
  return [{label: nowLabel, v: tc.c0, total: true},
    ...tc.steps.map((s) => ok(s.pp) ? {label: nm(s.id), v: s.pp} : {label: nm(s.id), v: null, gap: true}),
    {label: endLabel, v: tc.cpp, total: true}];
}
// #9 The axis window of a line drawn with faint dots under it: the lead line's lowest and highest values, widened by pad. A
// dot inside the window sets the axis like any value; a dot outside it is drawn at the axis edge as an arrow with its value
// (charts.js), so one wild day does not flatten the lead line. null when the lead line has no value.
function dotWin(lead, pad) {
  const v = (lead || []).filter(ok);
  return v.length ? [Math.min(...v) - pad, Math.max(...v) + pad] : null;
}
// Cost per pick axis (18 Dec 2026, Divyam: "the y axis needs to be bifurcated better"). spikeWin: the axis window of a line
// with one-off days (late folding, a lumpy line): its quartiles widened by the larger of 3 × the spread between them and 10% of
// the middle value; a day outside it is drawn at the axis edge as an arrow with its value. null under 7 days with a figure.
function qtl(s, p) { const i = (s.length - 1) * p, f = Math.floor(i); return f + 1 < s.length ? s[f] + (s[f + 1] - s[f]) * (i - f) : s[f]; }
function spikeWin(vals) {
  const s = (vals || []).filter(ok).sort((x, y) => x - y);
  if (s.length < 7) return null;
  const q1 = qtl(s, 0.25), q3 = qtl(s, 0.75), w = Math.max(3 * (q3 - q1), 0.1 * Math.abs(qtl(s, 0.5)));
  return [q1 - w, q3 + w];
}
// fineAxis: the values' range padded 5%, cut into about n steps of 1, 2 or 5 (× a power of 10), the ends on a step: so close
// values fill the panel and each gridline is labelled (15.9 to 22.6 paise, n 8: 15 to 23, a line every paise).
function fineAxis(lo, hi, n = 8) {
  if (!ok(lo) || !ok(hi)) return [0, 1, [0, 1]];
  const pad = (hi - lo) * 0.05 || Math.max(Math.abs(hi) * 0.05, 0.5), L = lo - pad, H = hi + pad, raw = (H - L) / n;
  const mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 5, 10].map((m) => m * mag).find((x) => x >= raw - 1e-12);
  const a = Math.floor(L / step + 1e-9) * step, b = Math.ceil(H / step - 1e-9) * step, t = [];
  for (let v = a; v <= b + step / 2; v += step) t.push(+v.toFixed(6));
  return [+a.toFixed(6), +b.toFixed(6), t];
}
// Axes on every chart (Divyam 20 Dec 2026: "audit the axes of all the visualisations ... fix them"; design
// claude/2026-12-20_axes-filters-audit.md). One step rule for every axis: 1, 2 or 5 × a power of 10, never 2.5, so a
// gridline is a figure a person would say and a count never gets a half step.
// niceStep(raw): the smallest such step at or above raw (0.23 → 0.5, 3 → 5, 67 → 100).
function niceStep(raw) {
  if (!ok(raw) || !(raw > 0)) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(raw) + 1e-9));
  return +([1, 2, 5, 10].map((m) => m * mag).find((x) => x >= raw * (1 - 1e-9)) || 10 * mag).toPrecision(12);
}
// niceAxis(lo, hi, n = 5): [from, to, ticks]: the range rounded out to a step of about (hi − lo) ÷ n, a tick on every step.
// A flat series (lo = hi) sits in the middle of an axis 5% of its value either side (0.5 at least), not on the bottom line;
// a series flat at 0 keeps 0 to 1 (nothing is drawn below a figure that cannot go below 0).
function niceAxis(lo, hi, n = 5) {
  if (!ok(lo) || !ok(hi)) return [0, 1, [0, 1]];
  if (hi - lo < 1e-9) { if (Math.abs(lo) < 1e-9) return [0, 1, [0, 1]]; const h = Math.max(Math.abs(lo) * 0.05, 0.5); lo -= h; hi += h; }
  const step = niceStep((hi - lo) / n), a = Math.floor(lo / step + 1e-9) * step, b = Math.ceil(hi / step - 1e-9) * step, t = [];
  for (let v = a; v <= b + step / 2; v += step) t.push(+v.toFixed(9));
  return [+a.toFixed(9), +b.toFixed(9), t];
}
// ticksIn(lo, hi, n = 6, min = 0): the steps that fall inside an axis whose ends are already set (the Trend cards keep their
// own room above and below the line): about n steps, never finer than min (the figure's own rounding, so two gridlines never
// read the same). Fewer than two inside: the two ends.
function ticksIn(lo, hi, n = 6, min = 0) {
  if (!ok(lo) || !ok(hi) || !(hi > lo)) return [];
  const step = Math.max(niceStep((hi - lo) / n), niceStep(min || 1e-9)), t = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step) t.push(+v.toFixed(9));
  return t.length >= 2 ? t : [lo, hi];
}
// axisLabels(ticks): one way of writing for every label on an axis, so no axis reads "950, 1k, 1.05k" or "4.5, 4.55":
// 1 lakh and over in lakh with the decimals the step needs (2 at most: "22.0L, 22.5L"); thousands as "3k" only when every
// tick is a whole thousand, else the whole number with Indian commas ("1,050") (a lakh axis that would need a third decimal:
// thousands with a decimal, "102.5k"); under 1,000 the same decimals on every label (4 at most); 0 is "0"; a proper minus.
// unit (audit D6, 21 Dec 2026): written after every label of an axis in that unit ("30%", "−5%", and 0 as "0%"); none by default.
function axisLabels(ticks, unit) {
  const T = (ticks || []).filter(ok); if (!T.length) return [];
  const mx = Math.max(...T.map(Math.abs)), mn = (s) => /[1-9]/.test(s) ? s.replace(/^-/, '−') : s.replace(/^-/, '');
  const dec = (V, cap) => { for (let d = 0; d <= cap; d++) if (V.every((v) => Math.abs(v - +v.toFixed(d)) < 1e-9)) return d; return null; };
  const fx = (V, d, u) => V.map((v) => Math.abs(v) < 1e-12 ? '0' : mn(v.toFixed(d)) + u);
  if (unit) return axisLabels(ticks).map((t) => t + unit);
  if (mx >= 1e5) { const L = T.map((v) => v / 1e5), d = dec(L, 2); if (d != null) return fx(L, Math.max(d, 1), 'L'); const K = T.map((v) => v / 1000), dk = dec(K, 2); return fx(K, dk == null ? 2 : dk, 'k'); }
  if (mx >= 1000) { if (T.every((v) => Math.abs(v / 1000 - Math.round(v / 1000)) < 1e-9)) return fx(T.map((v) => v / 1000), 0, 'k'); const d = dec(T, 2);
    return T.map((v) => Math.abs(v) < 1e-12 ? '0' : mn(v.toLocaleString('en-IN', {minimumFractionDigits: d || 0, maximumFractionDigits: d == null ? 2 : d}))); }
  const d = dec(T, 4); return fx(T, d == null ? 4 : d, '');
}
// gridAt: the gridlines of a reference or bullet chart (pages-looms.js refChart, bulletChart) never crowd into a hatch on a narrow chart. Every step is
// drawn while steps sit 12 px or more apart; closer than that, only the labelled steps' own line (every labelEvery; closer
// still, only the lines that carry a label). px = pixels per unit of the axis; skip = the labels' own spacing.
function gridAt(v, o, px, skip) {
  if (o.step * px >= 12) return true;
  const k = v / o.labelEvery, whole = Math.abs(k - Math.round(k)) < 1e-9;
  return whole && (o.labelEvery * px >= 12 || Math.round(k) % skip === 0);
}
// A share as a % with d decimals, a proper minus, and no sign on a figure that shows as zero ("0.0%", never "−0.0%").
function pcz(v, d = 1) {
  if (!ok(v)) return '—';
  const t = (100 * v).toFixed(d);
  return (/^-0\.?0*$/.test(t) ? t.slice(1) : t.replace('-', '−')) + '%';
}
// #37 Work on these first as bars: a loom's rupees a day in its parts, left to right, the parts that carry rupees only (lost
// picks when they are valued, extra air, floor pressure). They add up to the loom's total (fcPrioValue's rs).
function prioParts(o) {
  return [['picks', o.pickBy ? o.rsPicks : 0], ['air', o.rsAir], ['press', o.rsPress]].filter(([, v]) => ok(v) && v > 0).map(([k, v]) => ({k, v}));
}

// MB5 (app audit change 30): one warping job (r: a run of beamRunsNow) in place of its looms' own rows (all: Work on these first's rows): every part is
// its looms' added up, a floor pressure no loom could be given in rupees stays a gap; looms: [] when none of them is off its reference
function prioJob(r, all) {
  const L = (all || []).filter((o) => r.now.includes(+o.x.loom)), sum = (k) => L.reduce((a, o) => a + (o[k] || 0), 0);
  return {run: r, looms: L, x: {loom: null, hg: r.hg, width: r.width}, why: [], lakh: sum('lakh'), ft3: sum('ft3'), press: sum('press'), rsAir: sum('rsAir'), rsPress: L.some((o) => o.rsPress == null) ? null : sum('rsPress'),
    rsPicks: sum('rsPicks'), rsCost: sum('rsCost'), rs: sum('rs'), rsReal: L.some((o) => o.rsReal != null) ? sum('rsReal') : null, pickBy: L.some((o) => o.pickBy) ? L.find((o) => o.pickBy).pickBy : null};
}

// ---------------------------------------------------------------- Round C3 (Divyam, 28 Nov 2026; data viz audit, loom tabs and Data health)
// #10 the Gap view beside the comparison bars: each row's gap to its reference, signed (now − reference), and whether it is on
// the worse side (above it where less is better, below it where more is better). A row with no reference or no figure is
// named, never drawn as 0. hi: more is better (effective RPM, realisation); else less is better (CFM).
function refGapRows(rows, hi, name) {
  const out = [], none = [];
  for (const r of rows || []) {
    const ref = ok(r.ref) ? r.ref : null;
    if (!ok(ref) || !ok(r.v)) { none.push(name(r)); continue; }
    const g = r.v - ref;
    out.push({...r, gap: g, worse: hi ? g < 0 : g > 0});
  }
  return {rows: out, none};
}
// A loom-day's warp and weft stop minutes from its loom-day records (a changeover day has two): each the sum, null when the
// day has no record or any record has none.
function utilMins(recs) {
  if (!recs || !recs.length) return {warp: null, weft: null};
  const add = (k) => recs.every((x) => ok(x[k])) ? recs.reduce((a, x) => a + x[k], 0) : null;
  return {warp: add('warp_min'), weft: add('weft_min')};
}
// #13 warp breaks by quality: each quality's share of the period's breaks (its breaks ÷ the total), a gap with no total.
function shareOf(rows, get) {
  const t = (rows || []).reduce((a, r) => a + (ok(get(r)) ? get(r) : 0), 0);
  return (rows || []).map((r) => ({...r, share: t > 0 && ok(get(r)) ? get(r) / t : null}));
}
// #45 missed loom readings as a loom × day grid: the days (oldest first), the looms (most missed days first), and each cell's
// kind ('shift' a loom missing from a shift file, 'short' a loom-day under the minutes, 'both'); an empty cell has none.
function missGrid(M, days) {
  const cell = {}, n = {};
  for (const m of M || []) {
    const k = m.loom + '|' + m.date, was = cell[k];
    cell[k] = !was || was === m.kind ? m.kind : 'both';
    if (!was) n[m.loom] = (n[m.loom] || 0) + 1;
  }
  const looms = Object.keys(n).map(Number).sort((a, b) => n[b] - n[a] || a - b);
  return {days: (days || []).slice().sort(), looms, cell, n};
}

// ---- Round L1 push 1 (Divyam, 29 Nov 2026; claude/2026-11-29_head-group-loom-navigation-design.md section 3): moving
// through the looms of one head group. recs = the loom-day records (D.loomdays: {loom, date, width, hg, run}), whose head
// group already follows the loom quality overrides and today's head groups. A loom's group on a day is the head group ×
// width of its main record that day (the record with the most run minutes, 1 minute or more; the first such on a tie, as
// mainRec). A loom that did not run that day takes the group of its last quality before that day (src 'last', on = that
// day). Unassigned is a group too. null when the loom has no run on record up to the day.
function loomMain(recs, loom, date) {
  let m = null;
  for (const x of recs || []) if (x.loom === loom && x.date === date && x.run >= 1 && (!m || x.run > m.run)) m = x;
  return m;
}
function loomGroup(recs, loom, date) {
  const m = loomMain(recs, loom, date);
  if (m) {
    const qs = new Set((recs || []).filter((x) => x.loom === loom && x.date === date && x.run >= 1).map((x) => key(x.width, x.hg)));
    return {hg: m.hg, w: String(m.width), src: 'day', on: date, changed: qs.size > 1};
  }
  let b = null;
  for (const x of recs || []) if (x.loom === loom && x.date < date && x.run >= 1 && (!b || x.date > b.date || (x.date === b.date && x.run > b.run))) b = x;
  return b ? {hg: b.hg, w: String(b.width), src: 'last', on: b.date, changed: false} : null;
}
// The group's looms on the day, by loom number: every loom whose main record that day is the group's head group × width,
// plus the loom being viewed (cur) even if it did not run. A changeover loom is a member of its main record's group only.
function groupLooms(recs, g, date, cur) {
  if (!g) return cur != null ? [cur] : [];
  const main = new Map();
  for (const x of recs || []) if (x.date === date && x.run >= 1) { const m = main.get(x.loom); if (!m || x.run > m.run) main.set(x.loom, x); }
  const out = [...main.values()].filter((x) => x.hg === g.hg && String(x.width) === String(g.w)).map((x) => x.loom);
  if (cur != null && !out.includes(cur)) out.push(cur);
  return out.sort((a, b) => a - b);
}
// The next (dir +1) or previous (dir −1) loom in a list, wrapping round at either end (Call 2). null for a list of one.
function loomStepTo(list, cur, dir) {
  const n = (list || []).length; if (n < 2) return null;
  const i = list.indexOf(cur);
  return i < 0 ? list[0] : list[(i + dir + n) % n];
}
// Everything a stepper bar needs. ctx = {hg, w, looms} when the loom was opened from a list of one head group (its own
// order, its Sorting basis): the stepper then walks that list. Otherwise the loom's group on the day, by loom number.
function loomStepInfo(recs, loom, date, ctx) {
  if (ctx && Array.isArray(ctx.looms) && ctx.looms.length) {
    const looms = ctx.looms.includes(loom) ? ctx.looms.slice() : [loom, ...ctx.looms];
    const g0 = loomGroup(recs, loom, date);
    return {g: {hg: ctx.hg, w: String(ctx.w), src: 'list', on: date, changed: !!(g0 && g0.changed)}, own: g0, looms, i: looms.indexOf(loom), n: looms.length, order: 'list'};
  }
  const g = loomGroup(recs, loom, date);
  const looms = groupLooms(recs, g, date, loom);
  return {g, own: g, looms, i: looms.indexOf(loom), n: looms.length, order: 'loom'};
}

// ---- Round V1 (Divyam, 30 Nov 2026): "Group by quality" on every loom-wise chart and table. gbqGroups puts rows (looms, in
// the order they arrive: the card's Sorting basis within a group) under their quality; a group's figure is the total where
// the column totals (rule 'sum') and the average where it averages (rule 'avg'); the groups follow their figure in the
// sort's direction (dir 'a' / 'd'), else stay in order of first appearance. A row with no quality goes last.
const GBQ_NONE = 'No quality on record';
function gbqGroups(items, qual, val, rule, dir) {
  const m = new Map();
  for (const it of items || []) { const q = qual(it) || GBQ_NONE; if (!m.has(q)) m.set(q, []); m.get(q).push(it); }
  const out = [...m.entries()].map(([name, rows], i) => {
    const v = rows.map(val).filter((a) => typeof a === 'number' && isFinite(a));
    const t = v.reduce((a, b) => a + b, 0);
    return {name, rows, n: rows.length, i, fig: v.length ? (rule === 'sum' ? t : t / v.length) : null};
  });
  const by = dir === 'a' || dir === 'd' ? (a, b) => (a.fig == null) - (b.fig == null) || (a.fig == null ? 0 : dir === 'a' ? a.fig - b.fig : b.fig - a.fig) || a.i - b.i : (a, b) => a.i - b.i;
  return out.sort((a, b) => (a.name === GBQ_NONE) - (b.name === GBQ_NONE) || by(a, b));
}
// A table column's own rule: 'sum' when its closing Total row is the sum of its rows (within 0.5%), else 'avg'.
function gbqRule(vals, total) {
  const v = (vals || []).filter((a) => typeof a === 'number' && isFinite(a));
  if (typeof total !== 'number' || !isFinite(total) || !v.length) return 'avg';
  const t = v.reduce((a, b) => a + b, 0);
  return Math.abs(t - total) <= 0.005 * Math.max(Math.abs(total), 1e-9) ? 'sum' : 'avg';
}
// MB4: a quality's figure on its heading: rupees read as the cells under it do (their ₹, no more decimals than they show); any other figure to 2 decimals, as before. txt: the cells' own words
function gbqFig(v, txt) {
  const T = txt.map((t) => String(t).trim().match(/^[−-]?₹[−-]?\d[\d,]*(?:\.(\d+))?(?! ?(?:lakh|crore|\d))/)).filter(Boolean), rs = T.length > 0 && !txt.some((t) => /lakh|crore/.test(t));
  return rs ? (v < 0 ? '−₹' : '₹') + (+Math.abs(v).toFixed(Math.max(...T.map((m) => (m[1] || '').length)))).toLocaleString('en-IN') : (+v.toFixed(2)).toLocaleString('en-IN');
}
// The quality a loom's row sits under on the day shown: its main record's head group · width (loomGroup).
function gbqQualOf(recs, loom, date) { const g = loomGroup(recs, +loom, date); return g ? `${g.hg} · ${g.w}` : null; }

// ---- Round L1 push 2 (design section 4): the head group filter. A filter f = {hg, w} keeps the loom rows of one head
// group × width; it never changes a figure. A day card keeps the rows whose own head group × width is f (a changeover loom
// with the record of the picked quality only). A period card keeps a loom that ran f on any day of the period (Call 6):
// its days on f are 'in', its other days 'grey', every other loom 'out'. Unassigned is a head group too.
const hgfName = (f) => f ? (f.hg === 'Unassigned' ? 'Unassigned (no head group)' : f.hg) + ' · ' + f.w : '';
const hgfShort = (f) => f ? (f.hg === 'Unassigned' ? 'Unassigned' : f.hg) : '';
function hgfIn(x, f) { return !!(x && f && x.hg === f.hg && String(x.width) === String(f.w)); }
// The looms that ran f on any day of recs (a record of 1 minute or more, or o.min).
function hgfLooms(recs, f, o = {}) {
  const min = o.min != null ? o.min : 1, s = new Set();
  for (const x of recs || []) if (hgfIn(x, f) && (x.run == null || x.run >= min)) s.add(x.loom);
  return s;
}
// One loom-day of a period card: 'in' (on f), 'grey' (a loom that ran f in the period, this day on another quality or not
// run) or 'out'. looms = hgfLooms of the period.
function hgfState(x, f, looms) {
  if (!f) return 'in';
  if (hgfIn(x, f)) return 'in';
  return looms && looms.has(x.loom) ? 'grey' : 'out';
}
// The head groups a card's rows carry, for its picker: [{hg, w}] by name, then width; Unassigned last.
function hgfOpts(recs) {
  const m = new Map();
  for (const x of recs || []) if (x && x.hg && x.hg !== '—' && x.width != null) m.set(key(x.width, x.hg), {hg: x.hg, w: String(x.width)});
  return [...m.values()].sort((a, b) => (a.hg === 'Unassigned') - (b.hg === 'Unassigned') || a.hg.localeCompare(b.hg) || a.w.localeCompare(b.w));
}

// ---- K chain R2 (section 6.1, Divyam 4 Dec 2026): the quality in brackets after a loom number. The qualities a loom ran
// from `from` to `to` (one day when to is left out): the head group name of each record of 1 minute or more (the records
// already follow the loom quality overrides and today's head groups), most run minutes first (a tie keeps the order of the
// records). None in the span (powered down all day): its last quality in the 7 days before `from`, with that day (last);
// none there either: no quality. recs = D.loomdays; the records of one loom are indexed once per array.
const LQ_IDX = new WeakMap(), LQ_PLANT = new WeakMap();   // LQ_PLANT: the plant's figures of the same loom data (MB2)
function lqIndex(recs) {
  let m = LQ_IDX.get(recs);
  if (!m) { m = new Map(); for (const x of recs) { const l = +x.loom; if (!m.has(l)) m.set(l, []); m.get(l).push(x); } LQ_IDX.set(recs, m); }
  return m;
}
function loomQuals(recs, loom, from, to) {
  if (!recs || !from) return {qs: [], last: null};
  to = to || from;
  const L = Array.isArray(recs) ? lqIndex(recs).get(+loom) || [] : [];
  const run = new Map();
  for (const x of L) if (x.date >= from && x.date <= to && x.run >= 1) { const q = x.hg || 'Unassigned'; run.set(q, (run.get(q) || 0) + x.run); }
  if (run.size) return {qs: [...run.entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0]), last: null};
  // MB2: no reading, but the costing file gives the loom metres: the quality it names (plantReady hands the figures over)
  const F = ((Array.isArray(recs) && LQ_PLANT.get(recs)) || []).filter((x) => +x.loom === +loom), P = F.filter((x) => x.date >= from && x.date <= to);
  if (P.length) return {qs: [...new Set(P.map((x) => x.hg || 'Unassigned'))], last: null};
  const lo = addDays(from, -7);
  let b = null;
  for (const x of L) if (x.date < from && x.date >= lo && x.run >= 1 && (!b || x.date > b.date || (x.date === b.date && x.run > b.run))) b = x;
  for (const x of F) if (x.date < from && x.date >= lo && (!b || x.date > b.date)) b = x;
  return b ? {qs: [b.hg || 'Unassigned'], last: b.date} : {qs: [], last: null};
}
// K chain R3 (section 7.1): the words inside the brackets from loomQuals' answer, one source for the screens (loomQTxt,
// app/model.js) and the Daily Brief's pack (brief_calc.js): "A", "A / B", "A / B +n", "A, last ran 1 Dec"; Unassigned is
// "no head group"; no quality: ''.
function loomQStr(r) {
  const n = ((r && r.qs) || []).map((q) => q === 'Unassigned' ? 'no head group' : q);
  if (!n.length) return '';
  return `${n.length > 2 ? `${n[0]} / ${n[1]} +${n.length - 2}` : n.join(' / ')}${r.last ? `, last ran ${dfmt(r.last)}` : ''}`;
}

// ================================================================ B chain WT (21 Dec 2026): warp type and warp yarn
// Design claude/2026-12-21_warp-type-analysis-design.md sections 1.3 and 1.4 (docs branch). The rule that gives a fabric its
// warp type lives in pipeline/warp_types.py only (no JS copy); the daily run publishes each link's warp as D.warp_links, one row
// per link key × width × from date ({key, width, from, to, type, yarn_key, yarn_name, yarns, why, fabric, rfd_differs}; names
// and types only, no money). wtOf finds a loom-day's row by the realisation engine's own precedence (fcDayLinks, Round LNK): a
// direct link 'nm:' in force, else the head-group link 'hg:<hg0>', else each style name's plain link. No link, a trial or a
// fabric whose warp is unclear: Not known ('unknown'), its own row, never a guess and never spread into the types.
const WT_ORDER = ['tpm', 'nontpm', 'sized', 'mono', 'unknown'];   // the way a beam is made, then Not known
const WT_NAMES = {tpm: ['Sectional TPM', 'TPM'], nontpm: ['Sectional non-TPM', 'Non-TPM'], sized: ['Sized beam', 'Sized'], mono: ['Mono', 'Mono'], unknown: ['Not known', 'Not known']};
const wtName = (t) => (WT_NAMES[t] || WT_NAMES.unknown)[0];
const wtShort = (t) => (WT_NAMES[t] || WT_NAMES.unknown)[1];
// One colour per type (conventions, one chart palette: slots 1, 2 and 3 pass every pair in both themes and no fourth slot
// passes beside all three), so Sectional non-TPM is Sectional TPM's colour drawn outlined (wtHollow); Not known grey
const WT_COL = {tpm: 'var(--c1)', nontpm: 'var(--c1)', sized: 'var(--c2)', mono: 'var(--c3)', unknown: 'var(--muted-2)'};
const wtColor = (t) => WT_COL[t] || WT_COL.unknown;
const wtHollow = (t) => t === 'nontpm';
// Why a loom-day's warp is Not known, in words, and the next step
const WT_WHY = {'no fabric link': ['no fabric link', 'Head-group links'], trial: ['a trial or sample (linked as not a fabric to value)', 'Head-group links, if it is not a trial'], 'two types': ['its fabric\'s warp falls in two warp types', 'Data issues'],
  'no warp yarn': ['its fabric has no warp yarn in the master', 'Data issues'], 'no fabric': ['its fabric is not in the masters', 'Head-group links'], styles: ['its style names are on two different warps', 'Head-group links']};
const wtWhy = (w) => (WT_WHY[w] || [String(w || 'not known'), null])[0];
const wtNext = (w) => (WT_WHY[w] || [null, null])[1];
const WT_IDX = new WeakMap();
function wtIdx(WL) {
  let m = WT_IDX.get(WL);
  if (!m) {
    m = {rows: new Map(), nm: false, gs: false, memo: new Map()};
    for (const r of WL) { const k = r.key + '|' + r.width; if (!m.rows.has(k)) m.rows.set(k, []); m.rows.get(k).push(r); if (String(r.key).startsWith('nm:')) m.nm = true; if (String(r.key).startsWith('guess:')) m.gs = true; }
    WT_IDX.set(WL, m);
  }
  return m;
}
function wtRow(I, k, w, d) { const rs = I.rows.get(k + '|' + w); if (!rs) return null; for (const r of rs) if (r.from <= d && (r.to == null || d <= r.to)) return r; return null; }
// The warp of loom-day x on day d (its own date by default): {type, why, yarn_key, yarn_name, key (the link key its warp comes
// from), keys (one per link the engine uses), rows (those links' warp_links rows), fabric}. Memoised by (link inputs, day)
// per published list.
function wtOfL(WL, x, d) {
  d = d || x.date;
  const none = (why) => ({type: 'unknown', why, yarn_key: null, yarn_name: null, key: null, keys: [], fabric: null});
  if (!Array.isArray(WL) || !WL.length) return none('no fabric link');
  const I = wtIdx(WL), w = String(x.width), st = x.styles || [];
  const mk = [x.hg0 || '', x.hg || '', w, st.join('\u0002'), d].join('\u0001');
  if (I.memo.has(mk)) return I.memo.get(mk);
  const hl = x.hg && x.hg !== 'Unassigned' ? wtRow(I, 'hg:' + (x.hg0 || x.hg), w, d) : null;
  let rows = null;
  if (I.nm) { const dl = st.map((s) => wtRow(I, 'nm:' + fcStyleKey(s), w, d)); if (dl.some(Boolean)) rows = st.map((s, i) => dl[i] || hl || wtRow(I, s, w, d)); }
  if (!rows) rows = hl ? [hl] : st.map((s) => wtRow(I, s, w, d));
  // Round GL1 (guessed links design 3.5): an empty slot takes its open sure guess's row ('guess:' + the slot key, published only
  // while the switch is On), as fcDayLinks fills it; the result then carries guess: true
  if (I.gs && rows.length && rows.length === st.length && !rows.every(Boolean))
    rows = rows.map((r, i) => r || wtRow(I, 'guess:' + (x.hg && x.hg !== 'Unassigned' ? 'hg:' + (x.hg0 || x.hg) : 'nm:' + fcStyleKey(st[i])), w, d));
  let out;
  if (!rows.length || !rows.every(Boolean)) out = none('no fabric link');
  else {
    const r = rows[0], same = rows.every((o) => (o.type || null) === (r.type || null) && (o.yarn_key || null) === (r.yarn_key || null) && (o.why || null) === (r.why || null));
    if (!same) out = none('styles');
    else if (!r.type) out = Object.assign(none(r.why || 'no warp yarn'), {key: r.key, fabric: r.fabric || null});
    else out = {type: r.type, why: null, yarn_key: r.yarn_key, yarn_name: r.yarn_name, key: r.key, fabric: r.fabric || null};
    out.keys = [...new Set(rows.map((o) => o.key))]; out.rows = rows;
    if (rows.some((o) => o.guess)) out.guess = true;
  }
  I.memo.set(mk, out);
  return out;
}
const wtOf = (x, d) => wtOfL(typeof D !== 'undefined' && D ? D.warp_links : null, x, d);
// The By warp type card's rows (design 1.4): the tab's loom-days L (its period and width, min_run_min (60) minutes or more)
// grouped by warp type (level 'type') or warp yarn ('yarn'). Each row: breaks, machine picks, rate = breaks ÷ machine picks ×
// 100,000, share of the period's breaks, looms, qualities (width|head group), loom-days, and for Not known its picks by
// reason. No new arithmetic: the tab's own sums, one level up. Types in WT_ORDER; yarns by breaks. tot: the floor's.
function wtGroups(L, level, WL) {
  const by = new Map(), tot = {warp: 0, picks: 0, ld: 0};
  for (const x of L || []) {
    const t = wtOfL(WL, x, x.date), unk = t.type === 'unknown', k = level === 'yarn' && !unk ? t.yarn_key : t.type;
    let o = by.get(k);
    if (!o) by.set(k, o = {k, type: t.type, name: level === 'yarn' && !unk ? t.yarn_name : wtName(t.type), at: '', warp: 0, picks: 0, ld: 0, looms: new Set(), qs: new Set(), yarns: new Set(), why: {}, recs: [], gp: 0, gld: 0});
    if (level === 'yarn' && !unk && x.date >= o.at) { o.at = x.date; o.name = t.yarn_name; }   // a renamed yarn shows its newest name
    o.warp += x.warp || 0; o.picks += x.picks || 0; o.ld++; o.looms.add(x.loom); o.recs.push(x);
    // Round GL2 (guessed links design 3.5): a loom-day whose type comes from an open guessed link, and its picks
    if (t.guess) { o.gp += x.picks || 0; o.gld++; }
    if (x.hg && x.hg !== 'Unassigned') o.qs.add(String(x.width) + '|' + x.hg);
    if (!unk && t.yarn_key) o.yarns.add(t.yarn_key);
    if (unk) o.why[t.why] = (o.why[t.why] || 0) + (x.picks || 0);
    tot.warp += x.warp || 0; tot.picks += x.picks || 0; tot.ld++;
  }
  const rows = [...by.values()].map((o) => Object.assign(o, {rate: o.picks > 0 ? o.warp / o.picks * 1e5 : null, pk: brkK(o.picks, recMin(o.recs)), share: tot.warp > 0 ? o.warp / tot.warp : null, pshare: tot.picks > 0 ? o.picks / tot.picks : null,
    guessed: o.picks > 0 ? o.gp / o.picks : o.gld ? 1 : 0, guess_ld: o.gld}));
  const ix = (t) => WT_ORDER.indexOf(t);
  rows.sort(level === 'yarn' ? (a, b) => (a.type === 'unknown') - (b.type === 'unknown') || b.warp - a.warp || String(a.name).localeCompare(String(b.name)) : (a, b) => ix(a.type) - ix(b.type));
  tot.rate = tot.picks > 0 ? tot.warp / tot.picks * 1e5 : null; tot.k = brkK(tot.picks, recMin(L));
  return {rows, tot};
}
// CQF (Divyam, 23 Dec 2026, spec 13.3): the qualities under one warp yarn (or Not known) as rows of the same columns: recs = that row's
// own loom-days; each quality (width|head group) with its looms, machine picks, breaks, rate and its share of the row's
// breaks. now = its looms on the period's latest day (last; null when the period is one day). A loom that changed quality
// counts in both, so the looms can add up to more than the row's; the picks and breaks add up to it. Most breaks first.
function wtQRows(recs, last) {
  const by = new Map();
  let W = 0;
  for (const x of recs || []) {
    const k = String(x.width) + '|' + x.hg;
    let o = by.get(k);
    if (!o) by.set(k, o = {k, hg: x.hg, w: String(x.width), warp: 0, picks: 0, looms: new Set(), on: new Set(), recs: []});
    o.warp += x.warp || 0; o.picks += x.picks || 0; o.looms.add(x.loom); o.recs.push(x); W += x.warp || 0;
    if (last && x.date === last) o.on.add(x.loom);
  }
  return [...by.values()].map((o) => Object.assign(o, {rate: o.picks > 0 ? o.warp / o.picks * 1e5 : null, pk: brkK(o.picks, recMin(o.recs)), share: W > 0 ? o.warp / W : null, now: last ? o.on.size : null}))
    .sort((a, b) => b.warp - a.warp || b.picks - a.picks || a.k.localeCompare(b.k));
}
// A quality's warp type over loom-days (the By quality column and box): one type when its loom-days agree, else 'mixed'
// (a merged head group whose members differ, or a link change inside the period: design 3.7), with each type's loom-days
function wtOfRecs(recs, WL) {
  const n = {};
  let gp = 0, p = 0, gld = 0;   // Round GL2: the loom-days whose type rests on an open guessed link, and their share of the picks
  for (const x of recs || []) { const T = wtOfL(WL, x, x.date), t = T.type; n[t] = (n[t] || 0) + 1; p += x.picks || 0; if (T.guess) { gp += x.picks || 0; gld++; } }
  const ks = Object.keys(n).sort((a, b) => WT_ORDER.indexOf(a) - WT_ORDER.indexOf(b));
  return {type: ks.length === 1 ? ks[0] : ks.length ? 'mixed' : 'unknown', by: n, guessed: p > 0 ? gp / p : gld ? 1 : 0, guess_ld: gld};
}

// ================================================================ BM chain BM1 part B (Divyam, 22 Dec 2026): beam balance
// Design claude/2026-12-22_beam-balance-design.md sections 3 and 4 (docs branch). The daily run publishes D.beams
// (pipeline/beams.py block): each close's balance, beam number and style by loom, how far each file ran behind (lag), and each
// loom-shift's minutes and metres. The rules are here only, so the page, the brief pack and the ask bot use one set. Metres,
// hours and counts: every role, no money. A balance past zero (the new length was not entered at gating) is a minus in the
// block and "not known" in every answer here (bal null), never 0.
//
// The limits are Settings keys with these built-in values; a Settings tab row wins. They are not in pipeline/limits.py LIMITS (a
// key there with no row makes every daily run complain, and no round writes the sheet): Data health lists them.
const BEAM_DEF = {
  beam_stop_min: 120,    // long stop: this many standing minutes in a shift
  beam_low_m: 850,       // beam fall: a long stop with this balance or less
  beam_far_m: 1500,      // or a stop of beam_far_h hours or more with the balance up to this
  beam_far_h: 7,
  beam_jump_m: 1000,     // a new beam: the balance rises by more than this
  beam_finish_m: 420,    // the counter when a beam finishes: days left count down to it
  beam_low_days: 1,      // low beam: this many days left or fewer
  beam_heavy_day: 8,     // gating plan: a day with this many beams due is heavy
  beam_line_looms: 6,    // a line stop: this many looms of one line standing (almost) the whole shift
  beam_lag_m: 100        // the file is "behind" by more than this (read by pipeline/beams.py)
};
const BEAM_WHAT = {beam_stop_min: ['minutes', 'Beams: a long stop is this many standing minutes in a shift'], beam_low_m: ['m', 'Beams: a long stop with this much left or less is a beam fall'],
  beam_far_m: ['m', 'Beams: a longer stop (beam_far_h) up to this much left is a beam fall too'], beam_far_h: ['hours', 'Beams: the longer stop that beam_far_m goes with'],
  beam_jump_m: ['m', 'Beams: the balance rising by more than this is a new beam'], beam_finish_m: ['m', 'Beams: the balance a beam finishes at; days left count down to it'],
  beam_low_days: ['days', 'Beams: a beam with this many days left or fewer is low'], beam_heavy_day: ['beams', 'Beams: this many due on one day is a heavy day'],
  beam_line_looms: ['looms', 'Beams: this many looms of one line standing a whole shift is a line stop, not beams'], beam_lag_m: ['m', 'Beams: the monitor\'s file is behind when it lags by more than this']};
const BEAM_SHIFT = 720, BEAM_LINE = 18, BEAM_LINE_MIN = 700, BEAM_LATE_DAYS = 14, BEAM_MIN_PACE = 50;
const beamGood = (v) => typeof v === 'number' && isFinite(v) && v >= 0;
const beamLim = (L, k) => { const v = ((L && L.settings) || {})[k]; return beamGood(v) ? v : BEAM_DEF[k]; };
const beamKey = (s) => String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]/g, '');
// Standing minutes of one loom in one shift: stopped less warp and weft minutes, plus powered down, plus the warp minutes above
// 10 a warp stop (part of a warp-out is logged as one long warp stop). No row in the shift: the whole shift. x = [run, stop,
// warp min, weft min, warp stops, metres]; with no warp or weft minutes only the powered-down part is known to be standing.
// BM2: in their three parts, so Stops can take them out of its other parts: off (powered down), other
// (stopped less warp and weft), warp (the warp minutes above 10 a stop).
function beamStandParts(x) {
  if (!x) return {off: BEAM_SHIFT, other: 0, warp: 0};
  const f = BEAM_SHIFT - x[0] - x[1], off = f > 10 ? f : 0;
  if (!ok(x[2]) || !ok(x[3])) return {off, other: 0, warp: 0};
  return {off, other: Math.max(0, x[1] - x[2] - x[3]), warp: Math.max(0, x[2] - 10 * (x[4] || 0))};
}
function beamStand(x) { const p = beamStandParts(x); return p.other + p.off + p.warp; }
// ---- Every long stop and every new length in the data, by loom. → {ok, day, looms: {n: {rows, stops, free, snaps}}, lines}
// rows: a loom's shifts, oldest first {day, sh, stand, m, e0, e1 (balance before and after; null before any file), line, long}.
// stops: {loom, start, end ({day, sh}), sh (shifts), h (hours standing), fin (balance at the stop: the last close less the metres
//   woven since, at the end of its first shift), kind, how, jump (the day of the file that shows the new length), b (the balance
//   then), open (still standing at the end of the data), beam0, beam1, style0, style1, same (number not changed), set, about}
// kind: 'fall' (open beam fall) · 'changed' (a beam fall followed by a new beam) · 'early' (changed early: a new beam after a
//   long stop above the beam fall levels) · 'near' (stood near the beam's end: a fall that turned out not to be one) ·
//   'unknown' (a short stop while already past zero, or the metres before it are not known) · 'other' (standing, not beam)
// A shift whose metres are not in its file (null in the block) is a gap, never 0 m: the balance over it is not known (e0, e1 and
//   fin null) until the next close, a stop's balance is then worked back from that close where the metres after it are known,
//   the set length is null, and that day is left out of the pace.
// how: 'same' (the length was entered at the stop) · 'late' (days after it, dated back) · 'before' (while the old beam still
//   ran: the old beam's metres are carried on by metres woven) · null (no new length yet: the loom weaves on past zero)
// free: a rise of the balance with no stop of its own [{day, up}]
const BEAM_MEMO = new WeakMap();
function beamEvents(L) {
  const B = L && L.beams;
  if (!B || !B.snap || !Object.keys(B.snap).length) return {ok: false, day: (L && L.latest) || null, looms: {}, lines: []};
  const lim = (k) => beamLim(L, k), shut = cqShut(L), sig = Object.keys(BEAM_DEF).map(lim).join('|') + '#' + [...shut].sort().join(), hit = BEAM_MEMO.get(B);
  if (hit && hit.sig === sig) return hit.out;
  const LONG = lim('beam_stop_min'), LOW = lim('beam_low_m'), FAR = lim('beam_far_m'), FARH = lim('beam_far_h'), JUMP = lim('beam_jump_m'), LINE = lim('beam_line_looms');
  const days = (B.days || []).slice().sort(), sd = Object.keys(B.snap).sort(), SH = [];
  for (const d of days) for (const s of ['A', 'B']) if (B.sh[d] && B.sh[d][s]) SH.push([d, s]);
  const nums = new Set(); for (const d of sd) for (const n of Object.keys(B.snap[d])) nums.add(+n);
  for (const [d, s] of SH) for (const n of Object.keys(B.sh[d][s])) nums.add(+n);
  const looms = [...nums].sort((a, b) => a - b), top = Math.max(0, ...looms), at = (d, s, n) => B.sh[d][s][n] || null;
  const gone = (d, s, n) => (((B.miss || {})[d] || {})[s] || []).includes(n);   // MB2: its reading is missing while the costing file gives it metres: not standing, and its metres are a gap
  // a line stop: LINE looms or more of one 18-loom line standing 700 minutes or more of the shift
  const lines = [], isLine = new Set();
  for (const [d, s] of SH) for (let k = 0; k * BEAM_LINE < top; k++) {
    if (shut.has(d + s)) continue;   // CQ2: the plant was shut in the shift, so no loom stood for a beam or a line
    const z = looms.filter((n) => n > k * BEAM_LINE && n <= (k + 1) * BEAM_LINE && !gone(d, s, n) && beamStand(at(d, s, n)) >= BEAM_LINE_MIN);
    if (z.length >= LINE) { isLine.add(d + s + k); lines.push({day: d, sh: s, line: k + 1, looms: z}); }
  }
  const gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5), out = {};
  for (const n of looms) {
    // the closes with a balance for this loom, moved by the file's lag
    const snaps = sd.filter((d) => B.snap[d][n] && ok(B.snap[d][n][0])).map((d) => ({day: d, bal: B.snap[d][n][0] - ((B.lag || {})[d] || 0), beam: B.snap[d][n][1], style: B.snap[d][n][2]}));
    // m: the metres woven; not in the shift's file = powered down, 0 m; in the file with no metres = null, a gap
    const sh = SH.map(([d, s]) => { const x = at(d, s, n), g = gone(d, s, n), off = shut.has(d + s) || g; return {day: d, sh: s, shut: off && !g, stand: off ? 0 : beamStand(x), parts: off ? {off: 0, other: 0, warp: 0} : beamStandParts(x), m: g ? null : !x ? 0 : ok(x[5]) ? x[5] : null, run: x ? x[0] : 0, ...(g ? {miss: true} : {})}; });
    const add = (t, m) => t == null || m == null ? null : t + m;
    const woven = (a, b) => sh.reduce((t, x) => x.day > a && x.day <= b ? add(t, x.m) : t, 0);
    let si = -1, since = 0, cur = null;
    const stops = [];
    for (const x of sh) {
      while (si + 1 < snaps.length && snaps[si + 1].day < x.day) { si++; since = woven(snaps[si].day, addDays(x.day, -1)); }
      x.e0 = si < 0 || since == null ? null : snaps[si].bal - since; since = add(since, x.m); x.e1 = si < 0 || since == null ? null : snaps[si].bal - since;
      x.line = isLine.has(x.day + x.sh + Math.floor((n - 1) / BEAM_LINE)) && x.stand >= BEAM_LINE_MIN;
      x.long = x.stand >= LONG && !x.line;
      if (x.long) { if (!cur) { cur = {x: []}; stops.push(cur); } cur.x.push(x); } else if (!((x.line || x.shut) && cur)) cur = null;
    }
    for (const s of stops) { const a = s.x[0], z = s.x[s.x.length - 1]; Object.assign(s, {loom: n, start: {day: a.day, sh: a.sh}, end: {day: z.day, sh: z.sh}, fin: a.e1, h: s.x.reduce((t, x) => t + x.stand, 0) / 60, J: null, how: null}); }
    // is a stop a beam fall by its balance? Already past zero: a stop under FARH hours is none until a new beam shows
    const isFall = (s) => ok(s.fin) && !(s.fin <= 0 && s.h < FARH && !s.J) && (s.fin <= LOW || (s.fin <= FAR && s.h >= FARH));
    // every rise of the balance by over JUMP metres (with the metres not known, the rise itself, which is less than the true one)
    const free = [], ups = [];
    for (let i = 1; i < snaps.length; i++) {
      const p = snaps[i - 1], d = snaps[i], w = woven(p.day, d.day), up = d.bal - p.bal + (w || 0);
      if (up > JUMP) ups.push({day: d.day, prev: p.day, up, w, a: p.bal, b: d.bal, nc: beamKey(d.beam) !== beamKey(p.beam), sc: beamKey(d.style) !== beamKey(p.style)});
    }
    // a stop whose balance the metres before it do not give: worked back from the next close, when no rise lies between
    for (const s of stops) {
      if (s.fin != null) continue;
      const a = s.x[0], c = snaps.find((z) => z.day >= a.day); if (!c || ups.some((j) => j.day === c.day)) continue;
      const w = sh.reduce((t, x) => x.day <= c.day && (x.day > a.day || (x.day === a.day && x.sh > a.sh)) ? add(t, x.m) : t, 0);
      if (w != null) s.fin = c.bal + w;
    }
    for (const j of ups) {
      const p = {day: j.prev}, d = {day: j.day}, nx = days.find((x) => x > d.day) || d.day;
      // the stop it belongs to: one that touches the days since the file before (or starts the shift after them), the longest;
      // else, dated back, the loom's latest beam fall of the last 14 days with no new beam yet
      let near = stops.filter((s) => !s.J && s.start.day <= nx && s.end.day > p.day && !(s.start.day > d.day && s.start.sh === 'B'));
      const own = near.filter((s) => s.start.day <= d.day); if (own.length) near = own;
      const back = stops.filter((s) => !s.J && s.end.day <= p.day && isFall(s) && gap(s.end.day, d.day) <= BEAM_LATE_DAYS), late = j.a <= 0 && !j.nc && !j.sc && back.length > 0;
      let s = null;
      if (near.length && !late) { s = near.reduce((a, b) => b.h > a.h ? b : a); s.how = 'same'; if (s.start.day > d.day) { s.how = 'before'; s.fin = j.w == null ? null : j.a - j.w; } }
      else if (back.length) { s = back[back.length - 1]; s.how = 'late'; }
      if (s) s.J = j; else free.push({day: j.day, up: j.up, b: j.b});
    }
    const last = SH.filter(([d, s]) => !shut.has(d + s)).pop() || null;
    stops.forEach((s, i) => {
      const nxt = stops[i + 1], till = nxt ? nxt.start.day : '9', fall = isFall(s);
      s.open = !!last && s.end.day === last[0] && s.end.sh === last[1];
      if (s.J) s.kind = fall || !ok(s.fin) ? 'changed' : 'early';
      else if (!ok(s.fin)) s.kind = 'unknown';
      else if (!fall) s.kind = s.fin <= 0 ? 'unknown' : 'other';
      else if (s.open) s.kind = 'fall';
      else {
        // it wove on: past zero = a new beam whose length was not entered, unless under JUMP metres on it stopped again for the
        // change itself (no beam is finished in that)
        const past = snaps.some((c) => c.day < till && c.bal <= 0 && (c.day > s.end.day || (c.day === s.end.day && s.end.sh === 'A')));
        const ch = stops.slice(i + 1).find((y) => y.J), wove = ch ? sh.filter((x) => (x.day > s.end.day || (x.day === s.end.day && x.sh > s.end.sh)) && (x.day < ch.start.day || (x.day === ch.start.day && x.sh <= ch.start.sh))).reduce((t, x) => add(t, x.m), 0) : Infinity;
        s.kind = past && (wove == null || wove >= JUMP) ? 'changed' : 'near';
      }
      // the beam that came off and the one that went on, as the files name them
      const b0 = snaps.filter((c) => c.day < s.start.day).pop() || snaps[0] || null, b1 = s.J ? snaps.find((c) => c.day === s.J.day) : snaps[snaps.length - 1] || null;
      s.beam0 = b0 ? b0.beam : ''; s.style0 = b0 ? b0.style : '';
      const chg = s.kind === 'changed' || s.kind === 'early';
      s.beam1 = chg && b1 ? b1.beam : null; s.style1 = chg && b1 ? b1.style : null;
      s.jump = s.J ? s.J.day : null; s.b = s.J ? s.J.b : null;
      // the set length, worked out: the first balance after the change + the metres woven on the new beam since the stop (a
      // one-shift stop: half that shift's metres); "about" when the length was entered on another day than the change
      s.set = null; s.about = false;
      if (s.J) { const e = sh.findIndex((x) => x.day === s.end.day && x.sh === s.end.sh), z = sh.slice(e).filter((x) => x.day <= s.J.day);
        const w = z.reduce((t, x, k) => add(t, x.m == null ? null : k === 0 && s.x.length === 1 ? x.m / 2 : x.m), 0);
        s.set = w == null ? null : s.J.b + w; s.about = s.how !== 'same'; }
    });
    // the number not changed at a change: still the old number at the latest file before the loom's next change
    const chg = stops.filter((s) => s.kind === 'changed' || s.kind === 'early');
    chg.forEach((s, i) => { const till = chg[i + 1] ? chg[i + 1].start.day : '9', c = snaps.filter((x) => x.day >= (s.jump || s.end.day) && x.day < till); s.same = !!beamKey(s.beam0) && c.length > 0 && c.every((x) => beamKey(x.beam) === beamKey(s.beam0)); });
    for (const s of stops) { s.sh = s.x.length; delete s.x; delete s.J; }
    out[n] = {rows: sh, stops, free, snaps};
  }
  const res = {ok: true, day: days[days.length - 1] || sd[sd.length - 1], looms: out, lines};
  BEAM_MEMO.set(B, {sig, out: res});
  return res;
}
// ---- Every loom at the close of the latest day. → {day, file (that day's file was read), looms: [{loom, state, bal (m; null = not
// known), past (metres past zero), left (days to the finish level; null = no pace or not known), pace (m a day), beam, style,
// stop (its latest stop), changed (its latest change)}]}. state: 'fall' · 'standing' (not beam) · 'standing_unknown' · 'unknown'
// (weaving past zero) · 'low' · 'weaving'. No file for the day: file false and no loom (nobody is left out for beams).
function beamNow(L) {
  const E = beamEvents(L), T = (L && L.latest) || E.day, B = (L && L.beams) || {};
  if (!E.ok || !B.snap[T]) return {day: T, file: false, looms: []};
  const FIN = beamLim(L, 'beam_finish_m'), LOWD = beamLim(L, 'beam_low_days'), days = (B.days || []).filter((d) => d <= T).slice(-3), out = [];
  for (const [n, o] of Object.entries(E.looms)) {
    const c = o.snaps.find((x) => x.day === T); if (!c) continue;
    const w = days.map((d) => o.rows.filter((x) => x.day === d).reduce((t, x) => t == null || x.m == null ? null : t + x.m, 0)).filter((v) => v != null).sort((a, b) => a - b), pace = w.length ? (w.length % 2 ? w[w.length >> 1] : (w[w.length / 2 - 1] + w[w.length / 2]) / 2) : null;
    const known = c.bal > 0, left = known && pace > BEAM_MIN_PACE ? (c.bal - FIN) / pace : null, s = o.stops[o.stops.length - 1] || null, st = s && s.open ? s : null;
    const state = st && st.kind === 'fall' ? 'fall' : st && st.kind === 'unknown' ? 'standing_unknown' : st && st.kind === 'other' ? 'standing' : !known ? 'unknown' : left != null && left <= LOWD ? 'low' : 'weaving';
    out.push({loom: +n, state, bal: known ? c.bal : null, past: known ? null : -c.bal, left, pace, beam: c.beam, style: c.style, stop: s, changed: o.stops.filter((x) => x.kind === 'changed' || x.kind === 'early').pop() || null});
  }
  return {day: T, file: true, looms: out.sort((a, b) => a.loom - b.loom)};
}
// ---- The beams due on each of the next `n` days (the gating plan): a loom is due on day T + its days left, rounded up (at least
// the next day). Looms in an open beam fall are not counted as due; looms whose balance is not known are counted beside it.
function beamDue(L, n = 7) {
  const N = beamNow(L), heavy = beamLim(L, 'beam_heavy_day'), days = [];
  for (let i = 1; i <= n; i++) days.push({day: addDays(N.day, i), looms: [], heavy: false});
  if (!N.file) return {day: N.day, file: false, days: [], unknown: []};
  for (const x of N.looms) { if (x.left == null || !['low', 'weaving', 'standing'].includes(x.state)) continue; const k = Math.max(1, Math.ceil(x.left - 1e-9)); if (k <= n) days[k - 1].looms.push(x.loom); }
  for (const d of days) d.heavy = d.looms.length >= heavy;
  return {day: N.day, file: true, days, unknown: N.looms.filter((x) => x.state === 'unknown' || x.state === 'standing_unknown').map((x) => x.loom)};
}

// ================================================================ BM chain BM2 part B (Divyam, 22 Dec 2026): beams on the daily screens
// Design claude/2026-12-22_beam-balance-design.md sections 5.1 to 5.5. Hours and counts, every role. Used by Actions, Stops, the brief
// pack and the ask bot, so every one of them counts a beam stop the same way.
// ---- The minutes each loom stood in a beam stop (a beam fall, a beam changed or changed early), day by day.
// → {ok, days (the days with shift data in the block), looms: {n: {day: {min, off, other, warp, unk (minutes in a stop whose balance is
// not known, so a beam change or not cannot be told), kind}}}}. A day with no beam stop has no record (0 h, a true zero); a day not in
// `days` has no beam data (a gap). A shift of a line stop inside a beam stop is not counted, as in the stop's own hours.
const BEAM_KINDS = ['fall', 'changed', 'early'];
const BEAMH_MEMO = new WeakMap();
function beamHours(L) {
  const E = beamEvents(L); if (!E.ok) return {ok: false, days: [], looms: {}};
  if (BEAMH_MEMO.has(E)) return BEAMH_MEMO.get(E);
  const out = {ok: true, days: [...new Set(Object.values(E.looms).flatMap((o) => o.rows.map((x) => x.day)))].sort(), looms: {}};
  for (const [n, o] of Object.entries(E.looms)) {
    const by = out.looms[n] = {};
    for (const s of o.stops) {
      const beam = BEAM_KINDS.includes(s.kind); if (!beam && s.kind !== 'unknown') continue;
      const a = s.start.day + s.start.sh, z = s.end.day + s.end.sh;
      for (const x of o.rows) { const t = x.day + x.sh; if (!x.long || t < a || t > z) continue;
        const r = by[x.day] || (by[x.day] = {min: 0, off: 0, other: 0, warp: 0, unk: 0, kind: null});
        if (!beam) { r.unk += x.stand; continue; }
        r.min += x.stand; r.kind = s.kind; for (const k of ['off', 'other', 'warp']) r[k] += x.parts[k]; }
    }
  }
  BEAMH_MEMO.set(E, out);
  return out;
}
// The minutes a loom stood in a beam stop on a day (0 = none; null = no beam data for the day)
const beamMin = (H, loom, day) => !H.ok || !H.days.includes(day) || !H.looms[loom] ? null : (H.looms[loom][day] || {min: 0}).min;
// ---- BM chain BM4 (beam balance design 5.7): what each beam stop held up, day by day, for the realisation lost to it (fcStandLoss, fabric_calc.js, puts the
// rupees on it; no money here). → [{loom, width, hg, day, min (standing minutes of the stop that day, as beamHours), warp (the warp minutes in
// them), kind, start, end (null = still open), sh0, sh1, id (loom|start of the stop), ref (the day of the loom's last running shift), rpm, pf
// (panna factor), why}]. The loom's last running shift = the last one up to the stop's own first shift in which it ran: its RPM (machine picks ÷
// minutes run; the loom-day's own RPM until the shift's picks are read) and its quality. Nothing before the stop in the beam data: the loom's
// latest earlier loom-day. No quality or no run on record: why, a gap, never 0.
const BEAMS_MEMO = new WeakMap();
function beamLossRows(L) {
  const E = beamEvents(L); if (!E.ok) return [];
  const recs = (L && L.loomdays) || [], pn = (L && L.panna_n) || 0, hit = BEAMS_MEMO.get(E); if (hit && hit.recs === recs && hit.pn === pn) return hit.out;   // pn: a panna switch changes the loom-days in place (applyPanna)
  const LD = new Map(), by = new Map(), out = [], B = L.beams;
  for (const r of recs) { if (!(r.run > 0)) continue; const k = r.loom + '|' + r.date; if (!LD.has(k)) LD.set(k, []); LD.get(k).push(r); if (!by.has(r.loom)) by.set(r.loom, new Set()); by.get(r.loom).add(r.date); }
  for (const [n, o] of Object.entries(E.looms)) for (const s of o.stops) {
    if (!BEAM_KINDS.includes(s.kind)) continue;
    const a = s.start.day + s.start.sh, z = s.end.day + s.end.sh, x0 = o.rows.filter((x) => x.day + x.sh <= a && x.run > 0).pop() || null, raw = x0 ? B.sh[x0.day][x0.sh][n] : null;
    const ref = x0 ? x0.day : [...(by.get(+n) || [])].filter((d) => d < s.start.day).sort().pop() || null, R = ref ? LD.get(n + '|' + ref) || [] : [];
    // its quality: the loom-day's; on a day of two, the one that holds the shift's own style (with no such shift, the one it ran longest)
    const st = raw && raw[7] != null ? R.filter((r) => (r.styles || []).includes(raw[7])) : [];
    const q = R.length < 2 ? R[0] || null : st.length === 1 ? st[0] : raw ? null : R.reduce((x, y) => y.run > x.run ? y : x);
    const mc = ((L.machine || {})[n] || {}).width, rpm = raw && raw[0] > 0 && raw[6] > 0 ? raw[6] / raw[0] : q && ok(q.rpm) ? q.rpm : q && q.picks > 0 ? q.picks / q.run : null;
    const why = !ref || !R.length ? 'no run on record before the stop' : !q ? 'two qualities that day, and the shift\'s own is not known' : q.hg === 'Unassigned' ? 'no head group' : !ok(rpm) ? 'no RPM for its last running shift' : null;
    const day = new Map();
    for (const x of o.rows) { const t = x.day + x.sh; if (!x.long || t < a || t > z) continue; const d = day.get(x.day) || {min: 0, warp: 0}; d.min += x.stand; d.warp += x.parts.warp; day.set(x.day, d); }
    for (const [d, v] of day) out.push({loom: +n, width: String(q ? q.width : mc != null ? mc : ''), hg: q ? q.hg : null, day: d, min: v.min, warp: v.warp, kind: s.kind, start: s.start.day, sh0: s.start.sh, end: s.kind === 'fall' ? null : s.end.day, sh1: s.kind === 'fall' ? null : s.end.sh,
      id: n + '|' + a, ref, rpm: why ? null : rpm, pf: q && q.picks > 0 && ok(q.fpicks) ? q.fpicks / q.picks : 1, why});
  }
  BEAMS_MEMO.set(E, {recs, pn, out});
  return out;
}
// ---- A loom-day's warp-stop minutes less those inside its beam stops (beamHours), so the realisation lost on each beam and that lost to beam stops
// never count a minute twice. → {min (what is left; null = no warp minutes in the file), out (what was taken off)}. A loom that ran two qualities in
// the day has two records: they are taken off the one with the most warp minutes first, never below 0.
function beamWarpNet(L, x) {
  if (!ok(x.warp_min) || x.warp_min < 0) return {min: null, out: 0};
  if (x.only) return {min: x.warp_min, out: 0};   // WD3: the shift after a beam change holds none of its minutes
  const H = beamHours(L), r = H.ok && H.looms[x.loom] ? H.looms[x.loom][x.date] : null; if (!r || !(r.warp > 0)) return {min: x.warp_min, out: 0};
  let left = r.warp;
  const R = ((L && L.loomdays) || []).filter((y) => y.loom === x.loom && y.date === x.date && ok(y.warp_min) && y.warp_min > 0).sort((a, b) => b.warp_min - a.warp_min || (a.hg < b.hg ? -1 : 1));
  if (!R.includes(x)) return {min: Math.max(0, x.warp_min - left), out: Math.min(x.warp_min, left)};
  for (const y of R) { const t = Math.min(y.warp_min, left); if (y === x) return {min: x.warp_min - t, out: t}; left -= t; }
  return {min: x.warp_min, out: 0};
}
// ---- Efficiency with the beam stops taken out: run ÷ (run + stopped − the stopped part of the beam stops), %, over loom-days
// recs [{loom, date, run, stop}]. The powered-down part of a beam stop is not in efficiency, so it is not taken out. null = no beam data
// on any of the days; loom-days on days with no beam data are left out of both sides.
function beamEff(L, recs) {
  const H = beamHours(L); if (!H.ok) return null;
  let run = 0, stop = 0, out = 0; const seen = new Set();
  for (const x of recs || []) {
    if (!H.days.includes(x.date) || !H.looms[x.loom]) continue;
    run += x.run || 0; stop += x.stop || 0;
    const k = x.loom + '|' + x.date; if (seen.has(k)) continue; seen.add(k);
    const r = H.looms[x.loom][x.date]; if (r) out += r.other + r.warp;
  }
  const t = run + Math.max(0, stop - out);
  return t > 0 ? {eff: 100 * run / t, all: 100 * run / (run + stop), min: out} : null;
}
// ---- The Beams card of the latest day: the open falls (longest first), the looms whose change ended in the day (longest first), the
// low beams (soonest first) and the looms whose balance is not known. keep(loom) = the looms on the width shown. No file for the day:
// file false and every list empty.
function beamBoard(L, keep = () => true) {
  const N = beamNow(L), R = N.looms.filter((x) => keep(x.loom)), by = (f) => (a, b) => f(b) - f(a) || a.loom - b.loom;
  return {day: N.day, file: N.file,
    falls: R.filter((x) => x.state === 'fall').sort(by((x) => x.stop.h)),
    changed: R.filter((x) => x.state !== 'fall' && x.changed && x.changed.end.day === N.day).sort(by((x) => x.changed.h)),
    low: R.filter((x) => x.state === 'low' && !(x.changed && x.changed.end.day === N.day)).sort((a, b) => a.left - b.left || a.loom - b.loom),
    unknown: R.filter((x) => x.state === 'unknown' || x.state === 'standing_unknown').sort((a, b) => a.loom - b.loom)};
}
// ---- The looms Work on these first leaves out for their beam: Map loom → {why: 'fall' | 'changed' | 'low', x}. Changed = in the last
// 2 shifts (the latest day's), even on the same quality. A loom whose balance is not known stays in, unless it changed in those shifts.
function beamOut(L) {
  const B = beamBoard(L), m = new Map();
  for (const why of ['low', 'changed', 'fall']) for (const x of B[why === 'fall' ? 'falls' : why]) m.set(x.loom, {why, x});
  return m;
}

// ================================================================ BM chain BM2 part A (Divyam, 22 Dec 2026): a loom card over a period
// One row a loom × head group × width over the period's loom-days (already filtered to the days, the width and the minimum run
// minutes): Σ ÷ Σ, never an average of daily averages. recs: those loom-days, kept for what is added day by day. n: the days it ran that
// quality; of: the days in the period. CFM and air per 1,000 picks: over the loom-days with a CFM reading (cfm_n; 0 is no reading); main: each
// day's highest main pressure averaged over the run minutes of the days with a reading (main_n). No reading at all = null, never 0.
function perLoomRows(L, of) {
  const by = new Map(), sum = (R, k) => R.reduce((a, x) => a + (x[k] || 0), 0);
  for (const x of L || []) { if (!(x.run > 0)) continue; const k = x.loom + '|' + x.width + '|' + x.hg; if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  return [...by.values()].map((R) => {
    const x0 = R.reduce((a, x) => x.date > a.date ? x : a), run = sum(R, 'run'), stop = sum(R, 'stop'), picks = sum(R, 'picks');
    const fp = (x) => ok(x.fpicks) ? x.fpicks : (x.picks || 0), C = R.filter((x) => x.cfm > 0), cr = sum(C, 'run'), air = C.reduce((a, x) => a + x.cfm * x.run, 0), cfp = C.reduce((a, x) => a + fp(x), 0);
    const M = R.filter((x) => x.main_max > 0), mr = sum(M, 'run'), days = (Q) => new Set(Q.map((x) => x.date)).size;
    return {loom: x0.loom, hg: x0.hg, hg0: x0.hg0, width: x0.width, type: x0.type, date: x0.date, per: true, recs: R, n: days(R), of,
      run, stop, picks, fpicks: R.reduce((a, x) => a + fp(x), 0), air, warp: sum(R, 'warp'), rpm: picks / run, eff: 100 * run / (run + stop), erpm: picks / (run + stop),
      cfm: cr > 0 ? air / cr : null, cfm_run: cr, cfm_n: days(C), apk: cfp > 0 ? 1000 * air / cfp : null, main: mr > 0 ? M.reduce((a, x) => a + x.main_max * x.run, 0) / mr : null, main_n: days(M)};
  }).sort((a, b) => a.loom - b.loom || b.run - a.run);
}
// What each day's own excess (or shortfall) adds up to over the period: items [{date, q (ft³)}], rate(date) = ₹ per ft³ on a day with a
// compressor reading, else null; cdays = the period's days with a reading. → {q (Σ), rs (Σ ₹ on those days), rs_day (÷ cdays; null with none)}
function perAdd(items, rate, cdays) {
  let q = 0, rs = 0;
  for (const i of items || []) { q += i.q; const r = rate(i.date); if (ok(r)) rs += i.q * r; }
  return {q, rs: cdays > 0 ? rs : null, rs_day: cdays > 0 ? rs / cdays : null};
}

// ================================================================ BM chain BM3 (Divyam, 22 Dec 2026): beam to beam
// Design claude/2026-12-22_beam-balance-design.md sections 5.6 and 5.9. A beam is one loom + the day it went on, by the rules above, never
// its number (28 of 96 changes kept the old one). Metres, hours, counts and breaks: every role, no money. Used by the Warp breaks tab, the
// Trend cards, the loom dashboard, the brief pack and the ask bot.
const BEAM_RANK_M = 1500;   // ranked only with this many metres woven or more
const BEAM_MIN_N = 5;       // a rank within a quality, and a median of falls, need this many
const BEAM_START = [[0, 400], [400, 1000], [1000, 2500], [2500, Infinity]];   // metres since the beam went on, at the shift's start
const BEAM_END = [[900, Infinity], [600, 900], [0, 600]];   // metres left, at the middle of the shift
const beamMed = (a) => { const s = a.filter(ok).sort((x, y) => x - y), n = s.length; return !n ? null : n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };
// ---- Every beam in the data. → {ok, from, to, beams, by: {loom: [its beams, oldest first]}}
// a beam: {loom, id, no (its number as the files name it last), same (the number was not changed when it went on), width, on, off ({day, sh}: the
//   shifts the stops ended and began; on null = it was on before the data starts, off null = on the loom now), h (hours of the change that
//   put it on; null = began before the data), how, early, set, about, fin (metres left when it came off), m (metres woven: a change of one
//   shift gives each beam half the shift, a longer one its first shift to the old beam and the rest to the new; null = a shift's metres are
//   not known), hg (the quality it wove most picks of), hgs (all of them), days ({day: metres}), and over its whole shifts (the shifts of
//   the changes left out, minRun minutes or more, with metres, picks and warp stops read): n, mr (metres), picks, warp, run, stop, rate
//   (warp stops per 100k picks; null with no picks), eff, xs (those shifts)}
const BEAML_MEMO = new WeakMap();
function beamLives(L) {
  const E = beamEvents(L); if (!E.ok) return {ok: false, from: null, to: null, beams: [], by: {}};
  const recs = (L && L.loomdays) || [], hit = BEAML_MEMO.get(E); if (hit && hit.recs === recs) return hit.out;
  const B = L.beams, MR = beamGood((L.settings || {}).min_run_min) ? L.settings.min_run_min : 60, LD = new Map();
  for (const r of recs) { const k = r.loom + '|' + r.date; if (!LD.has(k)) LD.set(k, []); LD.get(k).push(r); }
  // the quality of a loom's shift: its loom-day's; on a day of two, the one that holds the shift's own style (null = cannot be told)
  const hgOf = (n, x, raw) => { const R = LD.get(n + '|' + x.day) || []; if (R.length < 2) return R.length ? R[0].hg : null; const m = raw && raw[7] != null ? R.filter((r) => (r.styles || []).includes(raw[7])) : []; return m.length === 1 ? m[0].hg : null; };
  const out = {ok: true, from: null, to: null, beams: [], by: {}};
  for (const [n, o] of Object.entries(E.looms)) {
    const R = o.rows, C = o.stops.filter((s) => s.kind === 'changed' || s.kind === 'early'), at = (p) => R.findIndex((x) => x.day === p.day && x.sh === p.sh); if (!R.length) continue;
    if (!out.from || R[0].day < out.from) out.from = R[0].day; if (!out.to || R[R.length - 1].day > out.to) out.to = R[R.length - 1].day;
    out.by[n] = [];
    for (let i = 0; i <= C.length; i++) {
      const p = C[i - 1] || null, q = C[i] || null, a = p ? at(p.end) : -1, z = q ? at(q.start) : R.length, days = {}; let m = 0;
      const add = (x, f) => { const w = x.m == null ? null : f * x.m; m = m == null || w == null ? null : m + w; days[x.day] = days[x.day] === null || w == null ? null : (days[x.day] || 0) + w; };
      if (p) { const s0 = at(p.start); if (s0 === a) add(R[a], 0.5); else for (let j = s0 + 1; j <= a; j++) add(R[j], 1); }
      for (let j = a + 1; j < z; j++) add(R[j], 1);
      if (q) add(R[z], at(q.end) === z ? 0.5 : 1);
      // its number: the last file that shows this beam (a length and number entered before the next change belong to the next one)
      const S = o.snaps.filter((c) => (!p || c.day >= (p.jump && p.how !== 'before' ? p.jump : p.end.day)) && (!q || c.day < (q.how === 'before' && q.jump ? q.jump : q.start.day)));
      const no = S.length ? S[S.length - 1].beam : p ? p.beam1 || '' : q ? q.beam0 : o.snaps.length ? o.snaps[o.snaps.length - 1].beam : '';
      const b = {loom: +n, id: p ? `${n}|${p.end.day}` : `${n}|#${beamKey(o.snaps.length ? o.snaps[0].beam : no)}`, no, same: !!(p && p.same), on: p ? p.end : null, off: q ? q.start : null,
        h: p && at(p.start) > 0 ? p.h : null, how: p ? p.how : null, early: !!p && p.kind === 'early', set: p ? p.set : null, about: !!p && p.about, fin: q ? q.fin : null, m, days,
        n: 0, mr: 0, picks: 0, warp: 0, run: 0, stop: 0, wm: 0, wmb: 0, xs: [], pg: false};
      const by = new Map();
      let since = p ? (() => { const s0 = at(p.start); let t = 0; for (let j = s0 === a ? a : s0 + 1; j <= a; j++) t = t == null || R[j].m == null ? null : t + (s0 === a ? 0.5 : 1) * R[j].m; return t; })() : null;
      for (let j = a + 1; j < z; j++) {
        const x = R[j], raw = B.sh[x.day][x.sh][n] || null, s0 = since; since = since == null || x.m == null ? null : since + x.m;
        if (raw && x.run >= MR && !ok(raw[6])) b.pg = true;   // picks not read into the block yet
        if (!raw || x.run < MR || x.m == null || !ok(raw[4]) || !(raw[6] > 0)) continue;
        const hg = hgOf(n, x, raw);
        // left: the metres left on this beam at the middle of the shift; null while the counter still shows the old beam (until the file with
        // the new length) or already the next one (a length entered before the change)
        const old = p && p.how !== 'before' && (!p.jump || x.day <= p.jump), nxt = q && q.how === 'before' && x.day > q.jump;
        b.xs.push({day: x.day, sh: x.sh, m: x.m, picks: raw[6], warp: raw[4], run: raw[0], stop: raw[1], long: x.long || x.line, since: s0, left: old || nxt || x.e0 == null || x.e1 == null ? null : (x.e0 + x.e1) / 2, hg});
        b.n += 1; b.mr += x.m; b.picks += raw[6]; b.warp += raw[4]; b.run += raw[0]; b.stop += raw[1];
        if (ok(raw[2]) && !x.long && !x.line) { b.wm += raw[2]; b.wmb += raw[4]; }   // WD2: its warp minutes a break, off the shifts with a long stop
        if (hg) by.set(hg, (by.get(hg) || 0) + raw[6]);
      }
      const H = [...by.entries()].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).map((x) => x[0]);
      // no whole shift counted: the quality of the days it was on, the latest first
      if (!H.length) for (const d of Object.keys(days).sort().reverse()) { const r = LD.get(n + '|' + d) || []; if (r.length === 1) { H.push(r[0].hg); break; } }
      const w0 = LD.get(n + '|' + Object.keys(days).sort().pop()), mc = ((L.machine || {})[n] || {}).width;
      Object.assign(b, {hg: H[0] || null, hgs: H, width: String(mc != null ? mc : w0 && w0[0] ? w0[0].width : ''), rate: b.picks > 0 ? b.warp / b.picks * 1e5 : null, k: brkK(b.picks, b.run + b.stop), eff: b.run + b.stop > 0 ? 100 * b.run / (b.run + b.stop) : null});
      out.beams.push(b); out.by[n].push(b);
    }
  }
  BEAML_MEMO.set(E, {recs, out});
  return out;
}
// ---- Which beam a loom-day record ran on → {id, no} (null = no beam known). On a change day: the beam whose number the record carries, when only
// one of them does, else the one that wove the most metres that day. A day outside the beam data: the record's own number, as before BM3 (the beam
// on the loom when the data starts keeps that identity, so its earlier days stay with it).
function beamOfRec(L, x) {
  const V = beamLives(L), own = x.beam ? {id: `${x.loom}|#${beamKey(x.beam)}`, no: x.beam} : null;
  const S = V.ok ? (V.by[x.loom] || []).filter((b) => x.date in b.days) : []; if (!S.length) return own;
  const k = beamKey(x.beam), hit = S.length > 1 && k ? S.filter((b) => beamKey(b.no) === k) : [];
  const b = S.length === 1 ? S[0] : hit.length === 1 ? hit[0] : S.reduce((a, c) => (c.days[x.date] || 0) >= (a.days[x.date] || 0) ? c : a);
  return {id: b.id, no: b.no || x.beam || '', life: b};
}
// ---- Beam ranking: each beam against the others of its own quality (head group and width). Ranked: 1,500 m or more on its whole shifts, went on
// inside the data, its quality known. → {rows ({b, n, med, x (times its quality's median; null with fewer than 5 beams or a median of 0), rank}),
// the worst first by x, then those with no rank by rate), med, p90 (of all of them), worst (share of the warp stops on the worst fifth, %), cut (on
// before the data), short, noq, gap (picks or metres not read)}
// WD2: a beam's picks lost a day (two whole shifts) above a rate, by wfGain; null with no warp minutes in its shifts
function beamLostDay(b, rate) {
  const W = wfGain({run: b.run, stop: b.stop, p: b.picks, fp: b.picks * pf(b.width, b.hg), rate: b.rate, mpb: b.wmb > 0 ? b.wm / b.wmb : null}, rate);
  return W && b.n > 0 ? W.fp / 39.37 / (b.n / 2) : null;
}
function beamRank(L, keep = () => true) {
  const V = beamLives(L), A = V.beams.filter((b) => keep(b)), out = {ok: V.ok, from: V.from, to: V.to, cut: 0, short: 0, noq: 0, gap: 0, rows: []}, by = new Map();
  for (const b of A) {
    if (!b.on) out.cut++;
    else if (b.rate == null || b.m == null) { if (b.pg || b.m == null) out.gap++; else out.short++; }
    else if (b.mr < BEAM_RANK_M) out.short++;
    else if (!b.hg || b.hg === 'Unassigned') out.noq++;
    else { const k = b.width + '|' + b.hg; if (!by.has(k)) by.set(k, []); by.get(k).push(b); }
  }
  for (const G of by.values()) {
    const S = G.slice().sort((a, b) => b.rate - a.rate || a.loom - b.loom), n = S.length, med = beamMed(S.map((b) => b.rate));
    for (const b of S) out.rows.push({b, n, med: n >= BEAM_MIN_N ? med : null, x: n >= BEAM_MIN_N && med > 0 ? b.rate / med : null, rank: n >= BEAM_MIN_N ? 1 + S.filter((c) => c.rate > b.rate).length : null, lost: n >= BEAM_MIN_N && med > 0 ? beamLostDay(b, med) : null});
  }
  const v = (x) => x == null ? -1 : x;
  out.rows.sort((a, b) => v(b.x) - v(a.x) || b.b.rate - a.b.rate || a.b.loom - b.b.loom);
  const r = out.rows.map((x) => x.b).sort((a, b) => b.rate - a.rate), k = Math.floor(r.length / 5), W = r.reduce((a, b) => a + b.warp, 0);
  out.med = beamMed(r.map((b) => b.rate)); out.p90 = r.length ? r[r.length - 1 - Math.floor(0.9 * r.length)].rate : null;
  const pd = r.map((b) => brkPd(b.rate, b.k)).filter((v) => v != null).sort((a, b) => b - a); out.med_d = beamMed(pd); out.p90_d = pd.length ? pd[pd.length - 1 - Math.floor(0.9 * pd.length)] : null;   // the same two in breaks a day
  out.worst = k > 0 && W > 0 ? 100 * r.slice(0, k).reduce((a, b) => a + b.warp, 0) / W : null; out.k = k;
  return out;
}
// ---- MB chain MB5 (app audit change 30, Divyam, 25 Dec 2026): beams numbered in a row that break. One bad warping run is one job, not one job a
// loom. A beam is still known by its loom and the day it went on; its number is used only here, to see which beams were warped one after another.
// A number is its series (the letters and figures before the last run of figures, dots and dashes left out: "W.B-1815" and "WB 1815" are both WB)
// and that last run. A beam put on with its number not changed carries the old beam's number, so it is left out of the row.
// The rule: on one cloth (head group and width), of BEAM_RUN_OF beams numbered in a row, BEAM_RUN_N or more break over BEAM_RUN_X times the middle rate
// of that cloth's other beams, and over the floor rate of a beam line (warp_min_rate). A beam counts after BEAM_RUN_SH whole shifts; the others are at
// least BEAM_RUN_OTH beams, or nothing is said. A number not in the data still takes its place among the five. Where such fives overlap they are one
// longer run, and the others are the beams outside all of it.
// → {ok, runs: [{id, pre, a, z (first and last number), hg, width, beams (the breaking ones by number: {b, no, num, x (times the others), lost (picks a
//   day above them)}), between (numbers in the run that do not break so), med, others (how many), now (looms that carry one of them still)}],
//   ranked by the picks lost}; keep(beam) leaves in the runs with a beam it takes
const BEAM_RUN_OF = 5, BEAM_RUN_N = 3, BEAM_RUN_X = 3, BEAM_RUN_SH = 2, BEAM_RUN_OTH = 2;
const BEAMR_MEMO = new WeakMap();
function beamNum(no) { const m = /^(.*?)(\d+)$/.exec(String(no == null ? '' : no).toUpperCase().trim()); return m ? {pre: beamKey(m[1]), n: +m[2]} : null; }
// The breaking numbers N (sorted) hold together as one run: every one is in a five with BEAM_RUN_N of them, and those fives share a number
function beamRunWhole(N) {
  let end = -1;
  for (let i = 0; i + BEAM_RUN_N <= N.length; i++) { if (N[i + BEAM_RUN_N - 1] - N[i] >= BEAM_RUN_OF) continue; if (end < 0 ? i > 0 : i > end) return false; end = i + BEAM_RUN_N - 1; }
  return end >= 0 && end === N.length - 1;
}
function beamRuns(L, keep) {
  const V = beamLives(L), LINE = ok(((L || {}).settings || {}).warp_min_rate) ? L.settings.warp_min_rate : 3, mine = keep ? V.beams.filter(keep) : V.beams,
    pick = (R) => ({ok: V.ok, runs: keep ? R.filter((r) => r.beams.some((o) => keep(o.b))) : R, gap: V.ok && mine.length > 0 && !mine.some((b) => b.rate != null)});   // gap (MB15A): no beam has a break rate (no machine picks a shift), so whether any run together is not known
  const mem = V.ok ? BEAMR_MEMO.get(V) : null; if (mem && mem.LINE === LINE) return pick(mem.runs);
  const cloth = new Map(), runs = [];
  for (const b of V.beams) {
    if (b.rate == null || b.n < BEAM_RUN_SH || !b.hg || b.hg === 'Unassigned') continue;
    const k = b.width + '|' + b.hg; if (!cloth.has(k)) cloth.set(k, []); cloth.get(k).push({b, no: b.no, at: b.same ? null : beamNum(b.no)});
  }
  for (const [k, G] of cloth) {
    const [width, ...hg] = k.split('|'), found = [];
    for (const pre of new Set(G.filter((o) => o.at).map((o) => o.at.pre))) {
      const N = [...new Set(G.filter((o) => o.at && o.at.pre === pre).map((o) => o.at.n))].sort((x, y) => x - y);
      for (let i = 0; i < N.length; i++) for (let j = i + BEAM_RUN_N - 1; j < N.length; j++) {
        const inR = (o) => !!o.at && o.at.pre === pre && o.at.n >= N[i] && o.at.n <= N[j], O = G.filter((o) => !inR(o)); if (O.length < BEAM_RUN_OTH) continue;
        const med = beamMed(O.map((o) => o.b.rate)), I = G.filter(inR), B = I.filter((o) => o.b.rate > BEAM_RUN_X * med && o.b.rate > LINE), M = [...new Set(B.map((o) => o.at.n))].sort((x, y) => x - y);
        if (M[0] !== N[i] || M[M.length - 1] !== N[j] || !beamRunWhole(M)) continue;
        found.push({pre, a: N[i], z: N[j], n: M.length, med, others: O.length, I, B});
      }
    }
    // the run with the most beams first, and no beam in two runs
    const used = [];
    for (const f of found.sort((x, y) => y.n - x.n || (x.z - x.a) - (y.z - y.a) || x.a - y.a)) {
      if (used.some((u) => u.pre === f.pre && f.a <= u.z && f.z >= u.a)) continue; used.push(f);
      const nm = (v) => `${f.pre}${f.pre ? '-' : ''}${v}`;
      const beams = f.B.sort((x, y) => x.at.n - y.at.n || x.b.loom - y.b.loom).map((o) => ({b: o.b, no: o.no, num: o.at.n, x: f.med > 0 ? o.b.rate / f.med : null, lost: beamLostDay(o.b, f.med)}));
      runs.push({id: `${nm(f.a)}..${nm(f.z)}`, pre: f.pre, a: f.a, z: f.z, hg: hg.join('|'), width, beams, between: f.I.filter((o) => !f.B.includes(o)).sort((x, y) => x.at.n - y.at.n).map((o) => o.no), med: f.med, others: f.others,
        now: beams.filter((o) => !o.b.off).map((o) => o.b.loom).sort((x, y) => x - y)});
    }
  }
  const v = (r) => r.beams.reduce((a, o) => a + (o.b.off ? 0 : o.lost || 0), 0);
  runs.sort((x, y) => v(y) - v(x) || (x.id < y.id ? -1 : 1));
  if (V.ok) BEAMR_MEMO.set(V, {LINE, runs});
  return pick(runs);
}
// The runs with a beam still on a loom: what warping and the floor can act on
const beamRunsNow = (L, keep) => { const R = beamRuns(L, keep); return {ok: R.ok, gap: R.gap, runs: R.runs.filter((r) => r.now.length)}; };
const beamRunNames = (r) => { const n = [...new Set(r.beams.map((o) => o.no))]; return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n.join(''); };
// ---- Start and end of a beam: warp stops per 100k picks and efficiency by metres since the beam went on and by metres left on it. Whole shifts only
// (minRun minutes or more), shifts with a long stop left out; Σ ÷ Σ. → {ok, start: [{lo, hi, n (shifts), beams, rate, eff}], end: the same}
function beamEnds(L, keep = () => true) {
  const V = beamLives(L), A = V.beams.filter((b) => keep(b));
  const bin = (B, f) => B.map(([lo, hi]) => { const o = {lo, hi, n: 0, picks: 0, warp: 0, run: 0, stop: 0}, S = new Set();
    for (const b of A) for (const x of b.xs) { const v = f(x); if (x.long || v == null || v < lo || v >= hi) continue; o.n++; S.add(b.id); for (const k of ['picks', 'warp', 'run', 'stop']) o[k] += x[k]; }
    return {...o, beams: S.size, rate: o.picks > 0 ? o.warp / o.picks * 1e5 : null, k: brkK(o.picks, o.run + o.stop), eff: o.run + o.stop > 0 ? 100 * o.run / (o.run + o.stop) : null}; });
  return {ok: V.ok, from: V.from, to: V.to, gap: A.some((b) => b.pg), start: bin(BEAM_START, (x) => x.since), end: bin(BEAM_END, (x) => x.left > 0 ? x.left : null)};
}
// ---- Beam length: changes and beam-stop hours per lakh metres woven, by quality, at its own set length and at `len` metres. A beam weaves its set length less
// the level the counter finishes at (beam_finish_m). Own length = the median worked-out set length of its beams (one entered on another day than the
// change is left out). Hours a change = the average of the quality's changes, or of its width's with fewer than 5. No length known = a gap.
// → {ok, fin, rows: [{hg, width, n (beams that went on), k (with a length), set, per (changes a lakh metres), hc, hn, own (the quality's own hours), hrs
//   (hours a lakh metres), per2, hrs2, less (% fewer changes at len; a minus = more)}], late (beams with no length or one entered late)}
function beamLength(L, len, keep = () => true) {
  const V = beamLives(L), FIN = beamLim(L, 'beam_finish_m'), A = V.beams.filter((b) => keep(b) && b.on && b.hg && b.hg !== 'Unassigned'), by = new Map(), W = new Map(), avg = (a) => a.reduce((t, x) => t + x, 0) / a.length;
  for (const b of A) { const k = b.width + '|' + b.hg; if (!by.has(k)) by.set(k, []); by.get(k).push(b); }
  for (const b of V.beams) if (b.on && b.h != null) { if (!W.has(b.width)) W.set(b.width, []); W.get(b.width).push(b.h); }
  const per = (l) => l != null && l > FIN ? 1e5 / (l - FIN) : null, t = beamGood(len) && len > FIN ? len : null, mul = (a, b) => a == null || b == null ? null : a * b;
  const rows = [...by.values()].map((G) => {
    const S = G.filter((b) => b.set != null && !b.about).map((b) => b.set), H = G.filter((b) => b.h != null).map((b) => b.h), w = W.get(G[0].width) || [], own = H.length >= BEAM_MIN_N, Q = own ? H : w;
    const set = beamMed(S), hc = Q.length >= BEAM_MIN_N ? avg(Q) : null, p1 = per(set), p2 = per(t);
    return {hg: G[0].hg, width: G[0].width, n: G.length, k: S.length, set, per: p1, hc, hn: Q.length, own, hrs: mul(p1, hc), per2: p1 == null ? null : p2, hrs2: p1 == null ? null : mul(p2, hc), less: p1 == null || p2 == null ? null : 100 * (1 - p2 / p1)};
  }).sort((a, b) => b.n - a.n || (a.hg < b.hg ? -1 : 1));
  return {ok: V.ok, from: V.from, to: V.to, fin: FIN, len: t, rows, late: A.filter((b) => b.set == null || b.about).length};
}
// ---- What makes a fall long: the hours of the beam falls that ended in a new beam (one that began before the data starts left out), median by width,
// by looms standing for a beam in the shift it began (both widths), by that shift, and by a change of quality. Fewer than 5 falls = no figure.
// → {ok, all: {n, med}, groups: [{k, name, rows: [{v, name, n, med}]}], noq (falls whose old or new quality is not known)}
function beamFallsBy(L, keep = () => true) {
  const E = beamEvents(L), V = beamLives(L), F = [], down = new Map(), key = (p) => p.day + p.sh;
  for (const o of Object.values(E.looms)) for (const s of o.stops) if (BEAM_KINDS.includes(s.kind)) { const a = key(s.start), z = key(s.end); for (const x of o.rows) if (x.long && key(x) >= a && key(x) <= z) down.set(key(x), (down.get(key(x)) || 0) + 1); }
  for (const [n, o] of Object.entries(E.looms)) for (const s of o.stops) {
    if (s.kind !== 'changed' || !o.rows.length || key(s.start) === key(o.rows[0])) continue;
    const G = V.by[n] || [], i = G.findIndex((b) => b.on && key(b.on) === key(s.end)), b = G[i], a = G[i - 1]; if (!b || !keep(b)) continue;
    const c = down.get(key(s.start)) || 1, known = (y) => y && y.hg && y.hg !== 'Unassigned';
    // the quality that came off is the old beam's last, the one that went on the new beam's first
    const last = (y, first) => { const q = y.xs.filter((x) => x.hg); return q.length ? q[first ? 0 : q.length - 1].hg : y.hg; };
    F.push({loom: +n, h: s.h, width: b.width, down: c <= 3 ? 0 : c <= 5 ? 1 : 2, sh: s.start.sh, q: known(a) && known(b) ? (last(a) === last(b, true) ? 0 : 1) : null});
  }
  const one = (R) => ({n: R.length, med: R.length >= BEAM_MIN_N ? beamMed(R.map((x) => x.h)) : null});
  const g = (k, name, f, vs) => ({k, name, rows: vs.map(([v, t]) => ({v, name: t, ...one(F.filter((x) => x[f] === v))}))});
  return {ok: E.ok, from: V.from, to: V.to, all: one(F), noq: F.filter((x) => x.q == null).length,
    groups: [g('width', 'Loom width', 'width', [...new Set(F.map((x) => x.width))].sort().map((w) => [w, `${w} cm`])), g('down', 'Looms standing for a beam then', 'down', [[0, '1 to 3 standing'], [1, '4 or 5 standing'], [2, '6 or more standing']]),
      g('sh', 'Shift it began in', 'sh', [['A', 'Shift A'], ['B', 'Shift B']]), g('q', 'Quality', 'q', [[0, 'The same quality'], [1, 'Another quality']])]};
}
// A beam's warp type: its quality's, on the last day it wove it ('unknown' with none; null while the data carries no warp types)
function beamWt(L, b) {
  if (!Array.isArray(L.warp_links)) return null;
  const R = (L.loomdays || []).filter((x) => x.loom === b.loom && x.hg === b.hg && x.date in b.days), r = R.reduce((a, x) => !a || x.date > a.date ? x : a, null);
  return r ? wtOfL(L.warp_links, r, r.date).type : 'unknown';
}
// The ranking's beams by warp type, in the app's order: [{type, n, med (null with fewer than 5 beams), rate (breaks ÷ picks over them all)}]
function beamRankWt(L, R) {
  if (!Array.isArray(L.warp_links)) return [];
  const by = new Map(); for (const x of R.rows) { const t = beamWt(L, x.b); if (!by.has(t)) by.set(t, []); by.get(t).push(x.b); }
  return WT_ORDER.filter((t) => by.has(t)).map((t) => { const B = by.get(t), p = B.reduce((a, b) => a + b.picks, 0); return {type: t, n: B.length, med: B.length >= BEAM_MIN_N ? beamMed(B.map((b) => b.rate)) : null, med_d: B.length >= BEAM_MIN_N ? beamMed(B.map((b) => brkPd(b.rate, b.k)).filter((v) => v != null)) : null, rate: p > 0 ? B.reduce((a, b) => a + b.warp, 0) / p * 1e5 : null}; });
}

// ================================================================ CQ chain CQ2 (Divyam, 23 Dec 2026): clean quality figures
// Design claude/2026-12-23_clean-quality-and-weft-plan.md sections 2 and 3 (docs branch). A quality is judged on the hours it was
// really running. Every loom-shift goes in one box, worked here once for every screen, the brief and the ask bot:
//   shut (Settings plant_shut_shifts) · change (the quality changed: no quality owns the shift) · beam (the standing minutes of a
//   beam fall, change or early change are taken out, the rest of the shift stays) · start-up (the first CQ_START shifts the loom ran
//   after a new beam: kept in the figure and marked, left out of benchmarks) · running.
// Two figures, both named: "As run" (every shift, as before) and "Running only" (shut, change and beam taken out). Plant totals
// and money are As run always. What cannot be told (no beam data, a stop whose balance is not known) stays As run, tagged "not
// cleaned", never guessed. Minutes, breaks and counts: every role, no money.
// L.shifts (pipeline.py shift_rows): each row [loom, quality index, run, stop, picks, air ft³, CFM, main, warp, weft, warp min, weft min].
const CQ_START = 3;     // start-up: this many shifts the loom ran after a new beam
const CQ_MIN_H = 6;     // under this many running hours in a window: no figure
const CQ_IDLE = 4;      // a loom that stood more whole shifts than this before the new quality: the hours are not the change's
const CQ_PAIR_N = 3;    // a median needs this many changes of a pair
const cqNo = (v) => typeof v === 'number' && isFinite(v);
// The shifts the plant was shut, as 'YYYY-MM-DDA' keys, and by day
const cqShut = (L) => new Set(((L && L.shut_shifts) || []).map((x) => x.date + x.shift));
const cqShutOn = (L, day) => ((L && L.shut_shifts) || []).filter((x) => x.date === day).map((x) => x.shift).sort();
// A day as part of a whole day: 1, or 0.5 with one shift shut (an average a day counts it as a half)
const cqDayWt = (L, day) => 1 - 0.5 * Math.min(1, cqShutOn(L, day).length);
// ---- MB5 (Divyam, 26 Dec 2026; app audit change 34): one comparison for every arrow on a tile: the average of the 7 plant days before its day.
// A plant day is a complete loom day or a day whose costing file has picks, so every tab and the brief look at the same 7 days. A day with no
// figure is left out of that figure's average, and the tile says how many days are in it ("vs 6-day avg").
const PRIOR_N = 7;
const plantDaysOf = (loomDays, cost) => [...new Set((loomDays || []).concat((cost || []).filter((d) => d.picks > 0).map((d) => d.date)))].sort();
const priorPlant = (loomDays, cost, day, n = PRIOR_N) => plantDaysOf(loomDays, cost).filter((d) => d < day).slice(-n);
// half: the day itself had one shift shut, so its amount is set against half an average day, and the words say so
const priorVs = (n, half) => `vs ${half ? 'half the ' : ''}${n}-day avg`;
// An amount's average day: V = [[amount, the day's weight]] (a day with one shift shut weighs a half), times the weight of the day it is set against → {v, n}
function priorMean(V, wt = 1) {
  const U = (V || []).filter((x) => cqNo(x[0]) && x[1] > 0), w = U.reduce((a, x) => a + x[1], 0);
  return {v: w > 0 ? U.reduce((a, x) => a + x[0], 0) / w * wt : null, n: U.length};
}
// Costing's tiles over the costing days given: cost per pick made = Σ total cost ÷ Σ picks; picks and total cost a day. wt(day): its part of a whole day (the
// picks only: a half day carries the whole day's fixed cost)
function costPrior(days, wt = () => 1) {
  const U = (days || []).filter((d) => d.picks > 0 && costTot(d) != null), p = U.reduce((a, d) => a + d.picks, 0), t = U.reduce((a, d) => a + costTot(d), 0);
  return {n: U.length, cpp: p > 0 ? 100 * t / (p * 1e5) : null, picks: priorMean(U.map((d) => [d.picks, wt(d.date)])).v, total: U.length ? t / U.length : null};
}
// MB8 (Today): the cost per pick made of these days, line by line, in paise: each line's rupees ÷ the picks made, over the days that have a cost and picks; the cut piece loss is a line of its own, and
// what the file's total holds beyond its lines, so they add up to the cost per pick made (pageCost's cpp) → {n (days), cpp, lines: Map name → paise} | null
const CUT_LINE = 'CUT PIECE LOSS', REST_LINE = 'NOT ON ANY LINE';
function costLinesPp(days) {
  const U = (days || []).filter((d) => d.picks > 0 && costTot(d) != null), P = U.reduce((a, d) => a + d.picks, 0) * 1e5; if (!(P > 0)) return null;
  const lines = new Map(), add = (n, v) => lines.set(n, (lines.get(n) || 0) + 100 * v / P), tot = U.reduce((a, d) => a + costTot(d), 0); let on = 0;
  for (const d of U) { for (const l of d.lines || []) if (ok(l.a) && l.a) { add(l.n, l.a); on += l.a; } if (ok(d.cut) && d.cut) { add(CUT_LINE, d.cut); on += d.cut; } }
  if (Math.abs(100 * (tot - on) / P) >= 0.005) add(REST_LINE, tot - on);
  return {n: U.length, cpp: 100 * tot / P, lines};
}
// The lines of one day (A) beside those of the days before (B; null: none to compare with), both of costLinesPp. Every line of either side: one paid before and not on the day has its fall too, so the changes add up
// to the total's. Shown: the 6 biggest (the larger of its two sides), then the 2 that moved most of what is left; the others together → {rows: [{n, v, c (null: nothing before)}], rest: {n (lines), v, c} | null, v, c}
function costLinesMove(A, B, big = 6, moved = 2) {
  const L = [...new Set([...A.lines.keys(), ...(B ? B.lines.keys() : [])])].map((n) => { const v = A.lines.get(n) || 0, w = B ? B.lines.get(n) || 0 : null; return {n, v, c: B ? v - w : null, top: Math.max(Math.abs(v), Math.abs(w || 0))}; });
  const by = L.sort((x, y) => y.top - x.top || (x.n < y.n ? -1 : 1)), S = by.slice(0, big), R = by.slice(big).sort((x, y) => Math.abs(y.c || 0) - Math.abs(x.c || 0) || y.top - x.top), rest = R.slice(moved), sum = (k) => rest.reduce((a, x) => a + x[k], 0);
  return {rows: [...S, ...R.slice(0, moved)].sort((x, y) => y.v - x.v || y.top - x.top).map(({n, v, c}) => ({n, v, c})), rest: rest.length ? {n: rest.length, v: sum('v'), c: B ? sum('c') : null} : null, v: A.cpp, c: B ? A.cpp - B.cpp : null};
}
// ---- MB12 (Money): the cost figures of its own cards. The total cost and the picks of these days, over those that have both → {rs, pk (lakh), n (days)}; ÷ each other they are the cost per pick made
function costSum(days) { const U = (days || []).filter((d) => d.picks > 0 && costTot(d) != null); return {rs: U.reduce((a, d) => a + costTot(d), 0), pk: U.reduce((a, d) => a + d.picks, 0), n: U.length}; }
// Rupees of a day → paise a pick made (null: no picks, or no rupees)
const costPp = (d, rs) => cqNo(rs) && d.picks > 0 ? 100 * rs / (d.picks * 1e5) : null;
// A day's rupees on one line of the picker: 'all' (the total cost), 'cut' (the cut piece loss), 't:<type>' (every line of a cost type) or 'l:<name>' (a line; two of one name are added). null: not in the day's file
function costLineRs(d, k) {
  if (k === 'cut') return ok(d.cut) ? d.cut : null; if (k === 't:fixed') return ok(d.fixed_amt) ? d.fixed_amt : null; if (!/^[tl]:/.test(k)) return costTot(d);
  const T = k[0] === 't', n = k.slice(2), L = (d.lines || []).filter((l) => (T ? l.t : l.n) === n && ok(l.a)); return L.length || (T && (d.lines || []).length) ? L.reduce((a, l) => a + l.a, 0) : null;
}
// Where one day's paise go: its lines (costLinesPp), the largest first, rounded so that what is shown adds up to the cost per pick made as shown. Past top + 1 lines the smaller ones are one row with their number;
// what is on no line (REST_LINE) keeps its own row, last → {cpp, n (lines), rows: [{n, p, no}], rest: {n (how many), p} | null} | null: no cost, no picks or no line in the day's file
function costGoes(d, top = 11, all = false) {
  const X = d && costLinesPp([d]), L = X ? [...X.lines].filter(([n]) => n !== REST_LINE).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)) : []; if (!L.length) return null;
  const off = X.lines.get(REST_LINE), Z = off == null ? L : [...L, [REST_LINE, off]], B = balanced(Z.map((z) => z[1])), R = Z.map(([n], i) => ({n, p: B[i], no: n === REST_LINE})), S = R.filter((r) => !r.no), cut = all || S.length < top + 2 ? S : S.slice(0, top), rest = S.slice(cut.length);
  return {cpp: X.cpp, n: L.length, rows: [...cut, ...R.filter((r) => r.no)], rest: rest.length ? {n: rest.length, p: rest.reduce((a, r) => a + r.p, 0)} : null};
}
// The looms that ran on each quality on two days (a loom that wove two counts on both), the quality that gained the most first; looms with no head group left out → [{k ('<width>|<head group>'), n0, n1}]
function loomsGained(rows, d0, d1) {
  const on = (d) => { const m = new Map(); for (const x of rows || []) if (x.date === d && x.run > 0 && x.hg && x.hg !== 'Unassigned') { const k = `${x.width}|${x.hg}`; if (!m.has(k)) m.set(k, new Set()); m.get(k).add(+x.loom); } return m; }, A = on(d0), B = on(d1), n = (m, k) => (m.get(k) || new Set()).size;
  return [...new Set([...B.keys(), ...A.keys()])].map((k) => ({k, n0: n(A, k), n1: n(B, k)})).sort((x, y) => (y.n1 - y.n0) - (x.n1 - x.n0) || y.n1 - x.n1 || (x.k < y.k ? -1 : 1));
}
// Two days side by side, line by line, in paise a pick made: every line of either day, the biggest change first, what is on no line among them, so each column and the changes add up to the cost per pick made →
// [{n, a, b (null: not in that day's file), c (the change; a line only one day has counts whole)}]
function costTwoDays(d0, d1) {
  const at = (d) => { const m = new Map(), add = (n, v) => m.set(n, (m.get(n) || 0) + costPp(d, v)); for (const l of d.lines || []) if (ok(l.a)) add(l.n, l.a); if (ok(d.cut)) add(CUT_LINE, d.cut); const X = costLinesPp([d]); if (X && X.lines.has(REST_LINE)) m.set(REST_LINE, X.lines.get(REST_LINE)); return m; }, A = at(d0), B = at(d1), g = (m, n) => m.has(n) ? m.get(n) : null;
  return [...new Set([...A.keys(), ...B.keys()])].map((n) => ({n, a: g(A, n), b: g(B, n), c: (g(B, n) || 0) - (g(A, n) || 0)})).sort((x, y) => Math.abs(y.c) - Math.abs(x.c) || (x.n < y.n ? -1 : 1));
}
// MB5 (app audit change 29): how many times its benchmark a break rate is: the small figure beside the picks lost, and past 10 it says only that (a benchmark close to 0 makes any rate 40 times it)
const BK_XMAX = 10;
const BK_TB = 'times the benchmark';
const bkTimes = (x, d = 1) => !cqNo(x) ? '' : x > BK_XMAX ? `over ${BK_XMAX}×` : `${x.toFixed(d)}×`;
const bkTimesW = (x) => bkTimes(x).replace('×', ' times');   // in a sentence: "1.3 times", "over 10 times"
const cqMain = (r) => ({run: r[2], stop: r[3], warp: r[8], wm: r[10], fm: r[11]});
// Standing minutes of a loom's shift, from its own rows (none: the whole shift)
function cqStand(R) {
  if (!R.length) return {off: BEAM_SHIFT, other: 0, warp: 0};
  const s = (f) => R.reduce((a, r) => a == null || !cqNo(f(r)) ? null : a + f(r), 0), m = R.map(cqMain);
  const stop = m.reduce((a, r) => a + r.stop, 0), p = beamStandParts([m.reduce((a, r) => a + r.run, 0), stop, s((r) => r[10]), s((r) => r[11]), m.reduce((a, r) => a + (r.warp || 0), 0)]);
  p.warp = Math.min(p.warp, Math.max(0, stop - p.other));   // a file whose warp minutes are over its stopped minutes takes out no more than it stopped
  return p;
}
const cqSum = (p) => p.off + p.other + p.warp;
const CQ_MEMO = new WeakMap();
// → {ok, by: Map 'date|loom|quality' → {slots: [{k, rows, box: 'shut' | 'change' | '', beam (kind), parts, su}], nc}, changes}
// changes: [{loom, width, from, to, day, sh, day0, sh0, h (standing hours; null = not told), why, n (shifts)}], oldest first.
// The shift of a change is booked whole to one quality, sometimes the wrong one, so the change is where the loom stood: the whole
// shifts between the two qualities, and of the last shift on the old and the first on the new, the one (or both) with a long stop
// (beam_stop_min); with none, the first shift on the new quality.
function cqShifts(L) {
  const B = L && L.shifts, none = {ok: false, by: new Map(), changes: []};
  if (!B || !B.days || !Array.isArray(B.q)) return none;
  const recs = L.loomdays || [], E = beamEvents(L), hit = CQ_MEMO.get(B);
  const Ek = E.ok ? E : null; if (hit && hit.recs === recs && hit.E === Ek) return hit.out;
  const shut = cqShut(L), LONG = beamLim(L, 'beam_stop_min'), slots = [], at = new Map(), looms = new Set(), PF = plantFigs(L);
  for (const d of Object.keys(B.days).sort()) for (const s of ['A', 'B']) if (B.days[d][s]) {
    const m = new Map(); for (const r of B.days[d][s]) { if (!m.has(r[0])) m.set(r[0], []); m.get(r[0]).push(r); looms.add(r[0]); }
    slots.push({k: d + s, day: d, sh: s}); at.set(d + s, m);
  }
  const name = (q) => B.q[q][0] !== 'Unassigned' ? B.q[q][0] : `style ${B.q[q][1] || 'not named'}`, by = new Map(), changes = [];
  const H = beamHours(L), hd = new Set(H.ok ? H.days : []), runOf = (R) => R.filter((r) => r[2] > 0);
  for (const n of [...looms].sort((a, b) => a - b)) {
    const R = slots.map((s) => at.get(s.k).get(n) || []), box = slots.map((s) => shut.has(s.k) ? 'shut' : ''), std = R.map(cqStand);
    let p = -1, pq = null, idle = [];
    slots.forEach((s, i) => {
      if (box[i]) return;
      const A = runOf(R[i]); if (!A.length) { if (!PF.sh.has(s.k + '|' + n)) idle.push(i); return; }   // MB2: a shift whose reading is missing did not stand
      const mins = new Map(); for (const r of A) mins.set(r[1], (mins.get(r[1]) || 0) + r[2]);
      const qs = [...mins.keys()].sort((a, b) => mins.get(b) - mins.get(a) || a - b), mid = qs.length > 1, to = mid ? qs.find((q) => q !== pq) : qs[0];
      if (mid || (pq != null && to !== pq)) {
        const from = pq != null ? pq : qs.find((q) => q !== to), C = pq != null && !qs.includes(pq) ? idle.slice() : [];
        if (mid) C.push(i);
        else { const a = p >= 0 && cqSum(std[p]) >= LONG, b = cqSum(std[i]) >= LONG; if (a) C.unshift(p); if (b || (!a && !C.length)) C.push(i); }
        for (const j of C) box[j] = 'change';
        const long = C.filter((j) => !runOf(R[j]).length).length > CQ_IDLE, a = slots[C[0]], z = slots[C[C.length - 1]], w = ((L.machine || {})[n] || {}).width;
        changes.push({loom: n, width: w != null ? String(w) : '', from: name(from), to: name(to), day: z.day, sh: z.sh, day0: a.day, sh0: a.sh, n: C.length,
          h: long ? null : C.reduce((t, j) => t + cqSum(std[j]), 0) / 60, why: long ? `the loom stood over ${CQ_IDLE / 2} days before the new quality` : null});
      }
      p = i; pq = to; idle = [];
    });
    // the beam stops (the app's own rules, beamEvents) and the start-up shifts after each new beam
    const beam = {}, unk = {}, su = {}, o = E.ok ? E.looms[n] : null;
    for (const s of o ? o.stops : []) {
      const kind = BEAM_KINDS.includes(s.kind) ? s.kind : s.kind === 'unknown' ? 'unknown' : null; if (!kind) continue;
      const a = s.start.day + s.start.sh, z = s.end.day + s.end.sh;
      for (const x of o.rows) { const k = x.day + x.sh; if (x.long && k >= a && k <= z) (kind === 'unknown' ? unk : beam)[k] = kind; }
      if (s.kind === 'changed' || s.kind === 'early') { let c = 0; for (let i = 0; i < slots.length && c < CQ_START; i++) if (slots[i].k > z && box[i] !== 'shut' && runOf(R[i]).length) su[slots[i].k] = ++c; }
    }
    slots.forEach((s, i) => { for (const q of new Set(R[i].map((r) => r[1]))) {
      const k = `${s.day}|${n}|${B.q[q][0]}`; if (!by.has(k)) by.set(k, {slots: [], nc: !hd.has(s.day) ? 'beam' : null});
      // a shift with a second style's row: each takes its own stopped minutes, and the powered-down part goes to the one that ran longest
      const o2 = by.get(k), rows = R[i].filter((r) => r[1] === q), one = rows.length === R[i].length, P1 = one ? std[i] : {...cqStand(rows), off: R[i].reduce((a, r) => r[2] > a[2] ? r : a)[1] === q ? std[i].off : 0};
      o2.slots.push({k: s.k, rows, box: box[i], beam: beam[s.k] || null, parts: P1, su: su[s.k] || 0});
      if (unk[s.k] && !o2.nc && !box[i]) o2.nc = 'unknown';
    } });
  }
  // two styles with no head group on one loom-day are two records and one key: neither is touched
  const seen = new Map(); for (const x of recs) { const k = `${x.date}|${x.loom}|${x.hg}`; seen.set(k, (seen.get(k) || 0) + 1); }
  for (const [k, v] of seen) if (v > 1) by.delete(k);
  // a loom-day whose shift rows do not add up to it is not touched either (it stays As run and says so)
  for (const x of recs) { const k = `${x.date}|${x.loom}|${x.hg}`, I = by.get(k); if (I && Math.abs(I.slots.reduce((a, s) => a + s.rows.reduce((b, r) => b + r[2], 0), 0) - (x.run || 0)) > 1) by.delete(k); }
  changes.sort((a, b) => (a.day + a.sh).localeCompare(b.day + b.sh) || a.loom - b.loom);
  const out = {ok: true, by, changes};
  CQ_MEMO.set(B, {recs, E: Ek, out});
  return out;
}
// ---- One loom-day on Running only: the record itself when nothing is taken out, a copy with its own figures worked again when
// something is (cq: what was), null when nothing is left. The page's data without shift rows: every loom-day as it is.
// WD3: a loom-day's slots; a record cut to one shift (shiftRec: x.only) keeps that shift's alone
function cqOf(S, x) {
  const I = S.ok ? S.by.get(`${x.date}|${x.loom}|${x.hg}`) : null;
  return I && x.only ? Object.assign({}, I, {slots: I.slots.filter((s) => s.k.slice(-1) === x.only)}) : I || null;
}
function cqRec(L, x) {
  const S = cqShifts(L), I = cqOf(S, x); if (!I) return x;
  const drop = I.slots.filter((s) => s.box), keep = I.slots.filter((s) => !s.box), cut = keep.filter((s) => s.beam && s.parts.other + s.parts.warp > 0);
  if (!drop.length && !cut.length) return x;
  const R = keep.flatMap((s) => s.rows), sum = (i) => R.reduce((a, r) => a + (r[i] || 0), 0), gap = (i) => R.some((r) => !cqNo(r[i])) ? null : sum(i), whole = !drop.length;
  const run = whole ? x.run : sum(2); if (!(run > 0)) return null;
  const oth = cut.reduce((a, s) => a + s.parts.other, 0), wrp = cut.reduce((a, s) => a + s.parts.warp, 0), stop0 = whole ? x.stop : sum(3), stop = Math.max(0, stop0 - oth - wrp);
  const picks = whole ? x.picks : sum(4), air = whole ? x.air : sum(5), warp = whole ? x.warp : sum(8), wm = whole ? x.warp_min : gap(10);
  const o = Object.assign({}, x, {run, stop, picks, air, warp, warp_min: wm == null ? null : Math.max(0, wm - wrp), eff: 100 * run / (run + stop), rpm: run ? picks / run : 0, erpm: picks / (run + stop), warp_rate: picks > 0 ? warp / picks * 1e5 : null});
  o.fpicks = cqNo(x.fpicks) && x.picks > 0 ? x.fpicks * picks / x.picks : picks; o.apk = o.fpicks > 0 && cqNo(air) ? 1000 * air / o.fpicks : null;
  if (!whole) {
    const am = R.reduce((a, r) => a + (r[6] > 0 ? r[5] / r[6] : 0), 0); o.cfm = am > 0 ? air / am : 0;   // air over the minutes with a reading, as the loom-day's own
    o.main = R.reduce((a, r) => a + r[7] * r[2], 0) / run; o.main_max = Math.max(0, ...R.filter((r) => r[2] >= (cqNo((L.settings || {}).min_run_min) ? L.settings.min_run_min : 60)).map((r) => r[7]));
    o.weft = sum(9); o.weft_min = gap(11);
  }
  o.cq = {drop: drop.length, beam: oth + wrp};
  return o;
}
// ---- MB chain MB5 (app audit change 33, Divyam, 25 Dec 2026): did the fix work? A job of Work on these first is ticked done (job_ticks, migration 0024: rows
// only ever added; the newest row of a day and job is the one in force, an untick is a row with done false). Its loom is then compared with itself: the
// TICK_SIDE plant days before the day it was ticked against the TICK_SIDE after it; the day itself is in neither, since the job was done during it.
const TICK_SIDE = 7, TICK_MIN = 3;
const istDay = (at) => { const t = at ? new Date(at) : null; return t && !isNaN(t) ? t.toLocaleDateString('en-CA', {timeZone: 'Asia/Kolkata'}) : null; };
// The jobs ticked done and still in force, newest first: [{id, day, job, what, looms, quality, t (the day it was ticked, in India)}]
function ticksDone(rows) {
  const by = new Map();
  for (const r of rows || []) { const k = String(r.day).slice(0, 10) + '|' + r.job, o = by.get(k); if (!o || +r.id > +o.id) by.set(k, r); }
  return [...by.values()].filter((r) => r.done && istDay(r.set_at)).map((r) => ({id: +r.id, day: String(r.day).slice(0, 10), job: r.job, what: r.what, looms: (r.looms || []).map(Number), quality: r.quality || null, t: istDay(r.set_at)})).sort((a, b) => b.id - a.id);
}
// A job's key, the same words each day it comes back: "loom|46" (its quality is in its own column), "beams|A-1322..A-1324". A warping run can gain or lose a
// beam from one day to the next, so it keeps the key of a stored tick on the same quality whose numbers overlap its own.
function jobKey(o, rows) {
  if (!o.run) return 'loom|' + o.x.loom;
  const r = o.run, P = (k) => { const m = /^beams\|(.+)\.\.(.+)$/.exec(k), a = m && beamNum(m[1]), z = m && beamNum(m[2]); return a && z ? {pre: a.pre, a: a.n, z: z.n} : null; };
  const hit = (rows || []).filter((t) => t.quality === r.hg && String(t.job).startsWith('beams|')).sort((x, y) => +x.id - +y.id).find((t) => { const p = P(t.job); return p && p.pre === r.pre && p.a <= r.z && p.z >= r.a; });
  return hit ? hit.job : 'beams|' + r.id;
}
// What a ticked job did. days: the plant's days. Running only, the loom-days on the job's own quality with CQ_MIN_H running hours or more; a loom needs TICK_MIN days a side.
// → {state: 'none' (no loom to compare) | 'wait' (its days after are not over: n of TICK_SIDE) | 'few' (no loom has TICK_MIN days a side) | 'ok', from, to (each side's days), n,
//    rows: [{loom, b, a (each side: {n, eff, warp, pk (picks a whole day), cfm, main}), d (picks a whole day more)}] of the looms that count, left (the others),
//    b, a (all of those looms together), d (their picks a whole day more, added up)}
// cfm and main as on the loom cards over a period (perLoomRows): over the days with a reading, by running minutes, main = each day's highest main pressure; under TICK_MIN
// such days there is no figure (null)
function tickSide(R) {
  const s = (k) => R.reduce((t, x) => t + (x[k] || 0), 0), m = s('run') + s('stop'), p = s('picks');
  const w = (k) => { const Q = R.filter((x) => x[k] > 0), r = Q.reduce((t, x) => t + x.run, 0); return Q.length >= TICK_MIN && r > 0 ? Q.reduce((t, x) => t + x[k] * x.run, 0) / r : null; };
  return {n: R.length, cfm: w('cfm'), main: w('main_max'), eff: m > 0 ? 100 * s('run') / m : null, warp: p > 0 ? 1e5 * s('warp') / p : null, warp_n: p > 0 ? s('warp') : null, warp_d: p > 0 ? brkPd(1e5 * s('warp') / p, brkK(p, m)) : null, pk: m > 0 ? R.reduce((t, x) => t + (cqNo(x.fpicks) ? x.fpicks : x.picks || 0), 0) / 39.37 / m * 1440 : null};
}
// What a ticked job was for, from its own stored words (jobRow, app/pages-looms.js: "Loom 46 on Organza Twill 50: Efficiency 57.6%, …; Air 512.0 CFM, …"), so it is judged by the
// same thing: air in CFM, main pressure in kgf/cm², everything else (and a job whose words name none of these) in picks. → {kinds, picks, air, press}
const TICK_KINDS = ['Efficiency', 'Speed', 'Warp breaks', 'Air', 'Main pressure'];
function tickFor(t) {
  const s = String(t.what || ''), i = t.quality ? s.indexOf(`${t.quality}: `) : -1, W = (i < 0 ? s : s.slice(i + t.quality.length + 2)).split('; ');
  const kinds = String(t.job).startsWith('beams|') ? ['Warp breaks'] : TICK_KINDS.filter((k) => W.some((w) => w.startsWith(k))), air = kinds.includes('Air'), press = kinds.includes('Main pressure');
  return {kinds, picks: !kinds.length || kinds.some((k) => k !== 'Air' && k !== 'Main pressure'), air, press};
}
function tickEffect(L, t, days) {
  const B = (days || []).filter((d) => d < t.t).slice(-TICK_SIDE), A = (days || []).filter((d) => d > t.t).slice(0, TICK_SIDE), out = {state: 'none', before: B, after: A, n: A.length, rows: [], left: [], b: null, a: null, d: null};
  if (!t.looms.length || !t.quality) return out;
  if (A.length < TICK_SIDE) { out.state = 'wait'; return out; }
  const all = {b: [], a: []}, on = (n, D) => cqRecs(L, ((L || {}).loomdays || []).filter((x) => +x.loom === n && (x.hg === t.quality || x.hg0 === t.quality) && x.run > 0 && D.includes(x.date))).filter((x) => x.run >= CQ_MIN_H * 60);
  for (const n of t.looms) { const b = on(n, B), a = on(n, A); if (b.length < TICK_MIN || a.length < TICK_MIN) { out.left.push(n); continue; }
    const sb = tickSide(b), sa = tickSide(a); all.b.push(...b); all.a.push(...a); out.rows.push({loom: n, b: sb, a: sa, d: sa.pk - sb.pk, on: b.concat(a).map((x) => ({date: x.date, hg: x.hg}))}); }
  out.state = out.rows.length ? 'ok' : 'few'; if (!out.rows.length) return out;
  out.b = tickSide(all.b); out.a = tickSide(all.a); out.d = out.rows.reduce((s, r) => s + r.d, 0);
  return out;
}
// ---- CQ4 (plan section 2, money split): where a loom-day's gap to a reference effective RPM lies, as shares of the picks it wove (so they are worth its own
// realisation): f = its picks at the reference ÷ its picks; chg = what it wove in the shifts of a quality change less what the reference would have in those
// minutes; beam = the picks not woven while it stood for a beam (its stopped minutes less warp's and weft's own share, at the RPM it ran before: the method
// of Realisation lost to beam stops). Standing powered down is in neither side of the gap. chg and beam null = not told (no shift rows). x: a loom-day; E: the RPM.
const GAP_RPM = new WeakMap();
function gapParts(L, x, E) {
  const M = (x.run || 0) + (x.stop || 0), p = pf(x.width, x.hg) / 39.37, W = (cqNo(x.fpicks) ? x.fpicks : x.picks) / 39.37;
  if (!cqNo(E) || !(M > 0) || !(W > 0)) return null;
  const out = {f: E * M * p / W, chg: null, beam: null}, S = cqShifts(L), I = cqOf(S, x); if (!I) return out;
  const R = beamLossRows(L); let rp = GAP_RPM.get(R); if (!rp) { rp = new Map(); for (const r of R) if (!r.why && cqNo(r.rpm)) rp.set(r.loom + '|' + r.day, r.rpm); GAP_RPM.set(R, rp); }
  const own = rp.get(x.loom + '|' + x.date); out.chg = 0; out.beam = 0;
  for (const s of I.slots) {
    const t = (i) => s.rows.reduce((a, r) => a + (r[i] || 0), 0);
    if (s.box === 'change') out.chg += (x.picks > 0 ? t(4) / x.picks : 0) - E * (t(2) + t(3)) * p / W;
    else if (!s.box && s.beam) out.beam -= (s.parts.other + s.parts.warp) * (cqNo(own) ? own : x.rpm) * p / W;
  }
  return out;
}
const cqRecs = (L, recs) => (recs || []).map((x) => cqRec(L, x)).filter(Boolean);
// ---- What was taken out of these loom-days, and what could not be cleaned: {n (loom-days), beam_h (standing hours of the beam stops), chg (loom-shifts
// of a change), chg_h (their hours, run + stopped), shut (loom-shifts), su (start-up loom-shifts, kept), nobeam (loom-days with no beam data), unk (loom-days
// with a stop whose balance is not known), odd (loom-days with no shift rows that add up to them), run / stop / picks / warp (taken out, so Running only + these = As run)}
function cqOut(L, recs) {
  const S = cqShifts(L), o = {n: 0, beam_h: 0, chg: 0, chg_h: 0, shut: 0, su: 0, nobeam: 0, unk: 0, odd: 0, run: 0, stop: 0, picks: 0, warp: 0};
  for (const x of recs || []) {
    o.n++; const I = cqOf(S, x); if (!I) { o.odd++; continue; }
    for (const s of I.slots) {
      const m = (i) => s.rows.reduce((a, r) => a + (r[i] || 0), 0);
      if (s.box) { if (s.box === 'change') { o.chg++; o.chg_h += (m(2) + m(3)) / 60; } else o.shut++; }
      else { if (s.beam) o.beam_h += cqSum(s.parts) / 60; if (s.su) o.su++; }
    }
    const c = cqRec(L, x); for (const k of ['run', 'stop', 'picks', 'warp']) o[k] += (x[k] || 0) - (c ? c[k] || 0 : 0);
    if (I.nc === 'beam') o.nobeam++; else if (I.nc) o.unk++;
  }
  return o;
}
// ---- A quality's (or a loom's) figures over loom-days on one basis: {A (agg, model.js; null = no figure), h (running hours), low (under CQ_MIN_H running
// hours: no figure), out (cqOut), recs}. basis 'run' = Running only, else As run.
function cqAgg(L, recs, basis) {
  if (basis !== 'run' || !cqShifts(L).ok) return {A: agg(recs), h: (recs || []).reduce((a, x) => a + (x.run || 0), 0) / 60, low: false, out: null, recs};
  const R = cqRecs(L, recs), h = R.reduce((a, x) => a + (x.run || 0), 0) / 60, low = h < CQ_MIN_H;
  return {A: low ? null : agg(R), h, low, out: cqOut(L, recs), recs: R};
}
// What was taken out, in words ('' when nothing was), and what could not be cleaned
function cqOutTxt(o) {
  if (!o) return '';
  const p = [], n = (x, w) => `${x} ${w}${x === 1 ? '' : 's'}`;
  if (o.beam_h > 0) p.push(`${o.beam_h.toFixed(1)} h of beam stops`);
  if (o.chg) p.push(n(o.chg, 'changeover shift'));
  if (o.shut) p.push(`${n(o.shut, 'loom-shift')} with the plant shut`);
  return p.join(', ');
}
function cqNcTxt(o) {
  if (!o || !(o.nobeam || o.unk || o.odd)) return '';
  return 'not cleaned: ' + [o.nobeam ? `${o.nobeam} loom-day${o.nobeam === 1 ? '' : 's'} with no beam data` : '', o.unk ? `${o.unk} with a stop whose balance is not known` : '', o.odd ? `${o.odd} whose shift rows do not add up to the day` : ''].filter(Boolean).join(', ');
}
// ---- Changeovers by pair (from → to on a width) over the days asked (the day the change ended), most hours first. med: with CQ_PAIR_N changes or
// more whose hours are told; nh: the changes whose hours are told, avg: tot ÷ nh. → {rows: [{from, to, width, n, nh, avg, med, tot, list}], n, tot, untold}
function cqPairs(L, inDay, inWidth = () => true) {
  const by = new Map(), C = cqShifts(L).changes.filter((c) => inDay(c.day, c.loom, c.sh) && inWidth(c.width));
  for (const c of C) { const k = [c.from, c.to, c.width].join('|'); if (!by.has(k)) by.set(k, {from: c.from, to: c.to, width: c.width, list: []}); by.get(k).list.push(c); }
  const rows = [...by.values()].map((r) => { const h = r.list.map((c) => c.h).filter(cqNo); return Object.assign(r, {n: r.list.length, nh: h.length, avg: h.length ? h.reduce((a, b) => a + b, 0) / h.length : null, med: h.length >= CQ_PAIR_N ? beamMed(h) : null, tot: h.length ? h.reduce((a, b) => a + b, 0) : null}); })
    .sort((a, b) => (b.tot ?? -1) - (a.tot ?? -1) || b.n - a.n || a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
  return {rows, n: C.length, tot: rows.reduce((a, r) => a + (r.tot || 0), 0), untold: C.filter((c) => c.h == null).length};
}
// ---- Benchmarks, bests, medians and drift alerts on Running only, worked in place once on a day's data, right after addErpm (which calls
// this), so the page, the brief pack and the bot read the same references. The rules of pipeline.py (bench, bench_runs, the day on day and week on
// week alerts) on the cleaned loom-days: a loom-day with a changeover, shut or start-up shift is left out whole, a beam stop's minutes are taken out.
// Over the loom-days the data holds (60 days). b.cq = {n, left (loom-days left out), cut (with a beam stop taken out), clean (days with beam
// data), days}; a quality with no loom-day left keeps its As run benchmark (cq.none).
const CQ_RUNF = ['date', 'loom', 'type', 'beam', 'run', 'stop', 'rpm', 'eff', 'erpm', 'cfm', 'apk', 'main', 'main_max', 'picks', 'fpicks', 'panna', 'air', 'warp', 'warp_rate', 'weft', 'styles', 'cq'];
const cqR4 = (v) => cqNo(v) ? Math.round(v * 1e4) / 1e4 : v;
const cqPct = (v, p) => { const s = v.filter(cqNo).sort((a, b) => a - b); return s.length ? qtl(s, p / 100) : null; };
function cqBenchRun(P, m, p, high, r4 = cqR4) {
  if (!P.length) return null;
  const s = P.slice().sort((a, b) => a[m] - b[m] || a.date.localeCompare(b.date) || a.loom - b.loom), k = (s.length - 1) * p / 100, f = Math.floor(k), c = Math.ceil(k), fr = k - f;
  const rec = (x) => { const o = {}; for (const z of CQ_RUNF) if (x[z] !== undefined) o[z] = x[z]; return o; }, val = f === c ? s[f][m] : s[f][m] + (s[c][m] - s[f][m]) * fr;
  const better = s.filter((x) => high ? x[m] >= val - 1e-9 : x[m] <= val + 1e-9).sort((a, b) => (high ? b[m] - a[m] : a[m] - b[m]) || a.date.localeCompare(b.date) || a.loom - b.loom);
  const o = {pct: p, value: r4(val), pos: k, of: s.length, lo: rec(s[f]), lo_w: f === c ? 1 : 1 - fr, dropped: [], best: rec(high ? s[s.length - 1] : s[0]), n_better: better.length};
  if (f !== c) Object.assign(o, {hi: rec(s[c]), hi_w: fr});
  if (p !== 50) o.top = better.slice(0, 40).map(rec);
  return o;
}
function cqApply(L) {
  if (!L || L._cq || !L.shifts) return; L._cq = true;
  const S = cqShifts(L); if (!S.ok) return;
  const st = L.settings || {}, num = (k, d) => cqNo(st[k]) ? st[k] : d, HI = num('benchmark_pct_high', 90), LO = num('benchmark_pct_low', 10), H = beamHours(L), hd = new Set(H.ok ? H.days : []);
  const d30 = new Set((L.complete_days || []).filter((d) => !L.latest || d <= L.latest).slice(-30)), pool = new Map(), SP = new Set((L.panna && L.panna.single) || []);
  for (const x of L.loomdays || []) { if (!x.eligible || (L.latest && x.date > L.latest)) continue; const k = x.width + '|' + x.hg; if (!pool.has(k)) pool.set(k, []); pool.get(k).push(x); }
  for (const b of L.benchmarks || []) {
    const all = pool.get(b.width + '|' + b.hg) || [], I = (x) => S.by.get(`${x.date}|${x.loom}|${x.hg}`), R = all.filter((x) => { const i = I(x); return !i || !i.slots.some((s) => s.box || s.su); }).map((x) => cqRec(L, x)).filter(Boolean);
    const days = [...new Set(R.map((x) => x.date))];
    b.cq = {n: R.length, left: all.length - R.length, cut: R.filter((x) => x.cq).length, clean: days.filter((d) => hd.has(d)).length, days: days.length};
    if (!R.length) { b.cq.none = true; continue; }
    // MB14: air per 1,000 picks is rounded at the panna of the published data, whatever the switch now is, so a benchmark is the same figure whether the saved switches were read before the data or after it
    const u = pf(b.width, b.hg) / (String(b.width) === '280' && !SP.has(b.hg) ? 2 : 1), a4 = (x) => cqNo(x) ? cqR4(x * u) / u : x;
    const get = (m, f = () => true) => R.filter((x) => cqNo(x[m]) && f(x)), v = (m, f) => get(m, f).map((x) => x[m]), pos = (m) => (x) => x[m] > 0, rec = R.filter((x) => d30.has(x.date)), med = (m, r4 = cqR4) => rec.length ? r4(cqPct(rec.map((x) => x[m]), 50)) : null;
    const lo = (m, r4 = cqR4) => r4(cqPct(v(m, pos(m)), LO)), mn = (m) => { const a = v(m, pos(m)); return a.length ? Math.min(...a) : null; }, mx = (m) => Math.max(...v(m));
    Object.assign(b, {n: R.length, dates: days.length, looms: new Set(R.map((x) => x.loom)).size, rpm: cqR4(cqPct(v('rpm'), HI)), eff: cqR4(cqPct(v('eff'), HI)), erpm: cqR4(cqPct(v('erpm'), HI)), apk: lo('apk', a4), main: lo('main') || 0, main_max: lo('main_max') || 0,
      warp_med: cqR4(cqPct(v('warp_rate'), 50)) || 0, best_rpm: mx('rpm'), best_eff: mx('eff'), best_erpm: mx('erpm'), best_apk: mn('apk'), best_cfm: mn('cfm'), best_main_max: mn('main_max'), best_main: mn('main') || 0, cur_rpm: med('rpm'), cur_eff: med('eff'), cur_apk: med('apk', a4),
      panna: pf(b.width, b.hg), runs: {}});
    for (const [m, p, high, f] of [['rpm', HI, true], ['erpm', HI, true], ['apk', LO, false, pos('apk')], ['main_max', LO, false, pos('main_max')], ['main', LO, false, pos('main')], ['warp_rate', 50, false]]) { const r = cqBenchRun(get(m, f), m, p, high, m === 'apk' ? a4 : cqR4); if (r) b.runs[m] = r; }
    b.status = b.n >= num('benchmark_min_loom_days', 15) && b.dates >= num('benchmark_min_dates', 5) ? (b.looms >= num('benchmark_min_looms', 2) ? 'published' : 'single-loom') : 'provisional';
    delete b._o;   // applyPanna (model.js) starts again from these, at this panna
  }
  if (Array.isArray(L.alerts)) {
    const ord = {Critical: 0, Warning: 1, Info: 2};
    L.alerts = L.alerts.filter((a) => a.scope !== 'Quality').concat(cqDrift(L)).map((a, i) => ({a, i})).sort((x, y) => ord[x.a.level] - ord[y.a.level] || x.i - y.i).map((x) => x.a);
  }
}
// Round NR (Divyam, 30 Dec 2026): a target no loom of the quality has reached in one day. tg, best: the target and the best loom-day (low: the lowest one, for CFM), held side by side as the page
// writes them (dp decimals), so a target that reads the same as the best counts as reached; with no target or no best nothing is said
const tgNever = (tg, best, dp = 0, low = false) => { if (!cqNo(tg) || !cqNo(best)) return false; const t = +tg.toFixed(dp), b = +best.toFixed(dp); return low ? b > t : b < t; };
function cqDrift(L) {   // w, hg, m (MB11): the quality and the figure of a line, for its mark in the table of Qualities
  const st = L.settings || {}, num = (k, d) => cqNo(st[k]) ? st[k] : d, MR = num('min_run_min', 60), T = L.latest, C = (L.complete_days || []).filter((d) => d <= T), out = [];
  const say = (msg, b, m) => out.push({level: 'Warning', scope: 'Quality', msg, w: String(b.width), hg: b.hg, m}), f0_ = (x) => x.toFixed(0), f1_ = (x) => x.toFixed(1), by = new Map();
  for (const x of L.loomdays || []) if (x.run >= MR) { const k = x.width + '|' + x.hg; if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  const side = (R, days) => { const s = new Set(days), Q = R.filter((x) => s.has(x.date)), G = cqAgg(L, Q, 'run'); return G.A ? Object.assign(G.A, {days: new Set(G.recs.map((x) => x.date)).size}) : null; };
  const B = (L.benchmarks || []).map((b) => ({b, R: by.get(b.width + '|' + b.hg) || []}));
  for (const {b, R} of B) {
    const A1 = side(R, [T]), A0 = side(R, C.slice(-8, -1)), n = `${b.hg} ${b.width} cm`; if (!A1 || !A0 || A0.days < 3) continue;
    if (A1.rpm < A0.rpm * (1 - num('tol_rpm_pct', 3) / 100)) say(`${n}: RPM ${f0_(A1.rpm)} vs ${f0_(A0.rpm)} 7-day mean`, b, 'rpm');
    if (A1.eff < A0.eff - num('tol_eff_pts', 5)) say(`${n}: efficiency ${f1_(A1.eff)}% vs ${f1_(A0.eff)}% 7-day mean`, b, 'eff');
    if (A1.apk > A0.apk * (1 + num('tol_air_pct', 5) / 100)) say(`${n}: air ${f1_(A1.apk)} vs ${f1_(A0.apk)} ft³/1000 picks 7-day mean`, b, 'air');
  }
  if (C.length >= 14) for (const {b, R} of B) {
    const A1 = side(R, C.slice(-7)), A0 = side(R, C.slice(-14, -7)), n = `${b.hg} ${b.width} cm`; if (!A1 || !A0) continue;
    if (A1.rpm < A0.rpm * num('wow_rpm_ratio', 0.98)) say(`${n}: RPM down week on week (${f0_(A0.rpm)} → ${f0_(A1.rpm)})`, b, 'rpm');
    if (A1.eff < A0.eff - num('wow_eff_pts', 3)) say(`${n}: efficiency down week on week (${f1_(A0.eff)}% → ${f1_(A1.eff)}%)`, b, 'eff');
    if (A1.apk > A0.apk * num('wow_apk_ratio', 1.03)) say(`${n}: air up week on week (${f1_(A0.apk)} → ${f1_(A1.apk)})`, b, 'air');
  }
  return out;
}

// ================================================================ WD chain WD3 (Divyam, 24 Dec 2026, 11:56): "Since beam changeover"
// Spec claude/2026-12-24_weft-drilldowns-and-loom-dashboard-plan.md section 6a (docs branch). A loom's own period: from the first shift after its present beam went on
// (beamLives: on = the last shift of the change) to day T. The hours of the change are left out. One place for every card, the brief and the bot, so the same loom reads the
// same everywhere. Every role, no money (a day's rupees go by the counted shift's share of its picks, share below).
// ---- One loom-day cut to one of its shifts: the record worked again from that shift's rows, with only (the shift) and share (its picks ÷ the day's); null when the loom did not
// run in it, or when the day's shift rows do not add up to it (cqShifts)
function shiftRec(L, x, sh) {
  const I = cqOf(cqShifts(L), x); if (!I) return null;
  const R = I.slots.filter((s) => s.k.slice(-1) === sh).flatMap((s) => s.rows), sum = (i) => R.reduce((a, r) => a + (r[i] || 0), 0), gap = (i) => R.some((r) => !cqNo(r[i])) ? null : sum(i);
  const run = sum(2), stop = sum(3), picks = sum(4), air = sum(5); if (!(run > 0)) return null;
  const am = R.reduce((a, r) => a + (r[6] > 0 ? r[5] / r[6] : 0), 0), MR = cqNo((L.settings || {}).min_run_min) ? L.settings.min_run_min : 60, share = x.picks > 0 ? picks / x.picks : 0;
  const o = Object.assign({}, x, {only: sh, share, run, stop, picks, air, warp: sum(8), warp_min: gap(10), weft: gap(9), weft_min: gap(11), rpm: picks / run, eff: 100 * run / (run + stop), erpm: picks / (run + stop), warp_rate: picks > 0 ? sum(8) / picks * 1e5 : null,
    cfm: am > 0 ? air / am : 0, main: R.reduce((a, r) => a + r[7] * r[2], 0) / run, main_max: Math.max(0, ...R.filter((r) => r[2] >= MR).map((r) => r[7]))});
  o.fpicks = cqNo(x.fpicks) && x.picks > 0 ? x.fpicks * picks / x.picks : picks; o.apk = o.fpicks > 0 ? 1000 * air / o.fpicks : null;
  return o;
}
// ---- → {loom, state, b (its beam, beamLives), on ({day, sh}: the last shift of the change), from (the first day that counts), days (complete days from then to T), cut ({day, sh}: a
// change over by the end of shift A: that day counts its shift B alone) | null, w (the days as whole days: a cut day and a day with a shut shift are a half), off ({day, sh}: the
// stop it stands in)}. state: 'on' · 'before' (on since before the beam files start: from their first day) · 'new' (no whole shift since) · 'off' (no beam on: a beam fall not
// yet over) · 'gone' (the loom is not in the beam files) · 'none' (no beam file read). days is empty in the last four: a gap, never another period instead.
const BEAMP_MEMO = new WeakMap();
function beamPeriod(L, loom, T) {
  T = T || (L && L.latest) || ''; const V = beamLives(L), out = {loom: +loom, state: 'none', b: null, on: null, from: null, days: [], cut: null, w: 0, off: null}; if (!V.ok) return out;
  let M = BEAMP_MEMO.get(V); if (!M || M.S !== cqShifts(L)) BEAMP_MEMO.set(V, M = {S: cqShifts(L), at: new Map()});
  const key = `${loom}|${T}`; if (M.at.has(key)) return M.at.get(key);
  M.at.set(key, out);
  const G = V.by[loom] || [], E = beamEvents(L).looms[loom]; if (!G.length) { out.state = 'gone'; return out; }
  const b = G.filter((x) => !x.on || x.on.day <= T).pop(); if (!b) { out.state = 'gone'; return out; }
  out.b = b; out.on = b.on;
  const fall = E.stops.filter((s) => s.kind === 'fall' && s.open && s.start.day <= T).pop(); out.off = b.off && b.off.day <= T ? b.off : fall ? fall.start : null;
  if (out.off) { out.state = 'off'; return out; }
  const all = (L.complete_days || []).filter((d) => d <= T).slice().sort();
  if (!b.on) { out.state = 'before'; out.from = V.from; }
  else {
    out.state = 'on'; out.from = addDays(b.on.day, 1);
    // shift B of the day the change ended in shift A: only when every record of that day can be told apart by shift
    const R = lqOf(L, loom, b.on.day);
    if (b.on.sh === 'A' && all.includes(b.on.day) && !cqShut(L).has(b.on.day + 'B') && M.S.ok && R.every((x) => cqOf(M.S, x))) { out.cut = {day: b.on.day, sh: 'B'}; out.from = b.on.day; }
  }
  out.days = all.filter((d) => d >= out.from); if (!out.days.length) { out.state = 'new'; out.cut = null; return out; }
  if (out.cut && out.days[0] !== out.cut.day) out.cut = null;
  out.w = out.days.reduce((a, d) => a + (out.cut && d === out.cut.day ? 0.5 : cqDayWt(L, d)), 0);
  return out;
}
const lqOf = (L, loom, d) => (lqIndex((L && L.loomdays) || []).get(+loom) || []).filter((x) => x.date === d && x.run > 0);
// Its loom-days: every record of those days, the change day's cut to the shift after it
function beamRecs(L, p) {
  const S = new Set(p.days);
  return (lqIndex((L && L.loomdays) || []).get(p.loom) || []).filter((x) => S.has(x.date) && x.run > 0).map((x) => p.cut && x.date === p.cut.day ? shiftRec(L, x, p.cut.sh) : x).filter(Boolean);
}
// The words: since when, for a row or beside a period bar; and for a loom with no figure, why, with its next step (save: beamSave's words of the page)
const beamSince = (p) => !p.days.length ? '' : `${p.state === 'before' ? `on${p.q ? ' it' : ''} since before ${dfmt(p.from)}` : `since ${dfmt(p.on.day)}`}, ${p.days.length} day${p.days.length === 1 ? '' : 's'}`;
function beamNoWhy(p, save) {
  const at = (x) => `${dfmt(x.day)}, shift ${x.sh}`;
  return p.state === 'off' ? {why: `no beam on, waiting since ${at(p.off)}`, next: 'see Beams on Actions'} : p.state === 'new' ? {why: `its beam went on ${at(p.on)}; first figure tomorrow`, next: 'look again after the next daily run'}
    : p.state === 'gone' ? {why: 'not in the beam balance files', next: save} : p.state === 'none' ? {why: 'no beam balance file read yet', next: save} : null;
}

// ================================================================ CQ chain CQ3 (Divyam, 23 Dec 2026): weft breaks and where the 24 hours went
// Design claude/2026-12-23_clean-quality-and-weft-plan.md sections 4 and 8 (docs branch). Weft is the stop the floor can do most about, and it is not the
// machine: a loom is graded against the weft benchmark of the quality it runs. Rates are weft breaks per 100k machine picks on Running only with the
// start-up shifts after a new beam left out as well. One place for the page, the brief pack and the bot. Minutes, breaks and picks: every role, no money.
const WF = {win: 14, days: 3, lakh: 20, looms: 3, hold: 60, run: 120, dlakh: 2, often: 2, of: 10, need: 7, few: 5, sd: 60, sdn: 3};
// win: a grade's days, and a stretch's · days, lakh: enough running, for a benchmark and a grade alike: this many clean days (over run minutes each) and lakh machine
// picks in them (WD2, Divyam 24 Dec 2026) · looms: a quality's own benchmark needs this many looms · hold: a benchmark reads the last 60 days, worked again every day ·
// dlakh: a day counts for "consistent" with this many lakh picks · often, need, of: over 2 times the benchmark on 7 of its last 10 such days · few: a stretch under
// this many clean days says so · sd, sdn: a day over this many run minutes counts in the RPM deviation, which needs this many days
const WF_CUT = [1.5, 2, 3, 4], WF_LET = ['A', 'B', 'C', 'D', 'E'];
const WF_WORD = {A: 'up to 1.5 times', B: '1.5 to 2 times', C: '2 to 3 times', D: '3 to 4 times', E: 'over 4 times'};
const wfGrade = (x) => cqNo(x) ? WF_LET[WF_CUT.filter((c) => x > c + 1e-9).length] : null;
// ---- Each loom-day's weft and warp figures: [{d, l, w, hg, p (machine picks), run, stop, fp (fabric picks), wb (weft breaks), m (minutes on weft), mb (the breaks those
// minutes are of), cb, cm, cmb (the same of warp; cb null = its file holds no warp count)}]. With shift rows: changeover, shut and start-up shifts out, a beam stop's
// minutes out (of warp too). Data with none (made before them): as run.
const WFD_MEMO = new WeakMap();
function wfDays(L) {
  const recs = (L && L.loomdays) || [], S = cqShifts(L), k = S.ok ? S : null, pn = (L && L.panna_n) || 0, hit = WFD_MEMO.get(recs); if (hit && hit.k === k && hit.pn === pn) return hit;   // pn: the same picks, at the panna of now (MB13B: Today is drawn before the saved panna switches are read)
  const rows = []; let first = null;
  for (const x of recs) {
    if (!first || x.date < first) first = x.date;
    if (!(x.run > 0) || !(x.picks > 0) || !x.hg || x.hg === 'Unassigned') continue;
    const I = k ? S.by.get(`${x.date}|${x.loom}|${x.hg}`) : null, o = {d: x.date, l: x.loom, w: String(x.width), hg: x.hg, wb: 0, p: 0, m: 0, mb: 0, run: 0, stop: 0, fp: 0, cb: 0, cm: 0, cmb: 0};
    if (I) for (const s of I.slots) {
      if (s.box || s.su) continue;
      for (const r of s.rows) {
        o.wb += r[9] || 0; o.p += r[4] || 0; o.run += r[2] || 0; o.stop += r[3] || 0; if (cqNo(r[11])) { o.m += r[11]; o.mb += r[9] || 0; }
        o.cb = o.cb == null || !cqNo(r[8]) ? null : o.cb + r[8]; if (cqNo(r[10]) && cqNo(r[8])) { o.cm += r[10]; o.cmb += r[8]; }
      }
      if (s.beam) { o.stop -= s.parts.other + s.parts.warp; o.cm = Math.max(0, o.cm - s.parts.warp); }
    } else {
      if (!cqNo(x.weft)) continue; Object.assign(o, {wb: x.weft, p: x.picks, run: x.run, stop: x.stop || 0, cb: cqNo(x.warp) ? x.warp : null}); if (cqNo(x.weft_min)) { o.m = x.weft_min; o.mb = x.weft; }
      if (cqNo(x.warp_min) && cqNo(x.warp)) { o.cm = x.warp_min; o.cmb = x.warp; }
    }
    if (!(o.p > 0) || !(o.run > 0)) continue;
    o.stop = Math.max(0, o.stop); o.fp = o.p * (cqNo(x.fpicks) ? x.fpicks / x.picks : 1); rows.push(o);
  }
  const by = new Map(); for (const r of rows) { const q = `${r.w}|${r.hg}|${r.l}`; if (!by.has(q)) by.set(q, []); by.get(q).push(r); }
  for (const R of by.values()) R.sort((a, b) => a.d.localeCompare(b.d));
  const out = {k, pn, rows, by, first, clean: !!k, bench: new Map(), at: new Map(), run: {}};
  WFD_MEMO.set(recs, out);
  return out;
}
// Loom-days added up for one cause, 'weft' or 'warp': {wb (its breaks), p, m, mb, run, stop, fp, days (clean days), rate, mpb (minutes a break)}. A day with no warp
// count is no part of a warp sum.
function wfSum(R, cause = 'weft') {
  const o = {wb: 0, p: 0, m: 0, mb: 0, run: 0, stop: 0, fp: 0, days: 0}, c = cause === 'warp';
  for (const r of R) {
    if (c && r.cb == null) continue;
    o.wb += c ? r.cb : r.wb; o.m += c ? r.cm : r.m; o.mb += c ? r.cmb : r.mb; o.p += r.p; o.run += r.run; o.stop += r.stop; o.fp += r.fp; if (r.run > WF.run) o.days++;
  }
  o.rate = o.p > 0 ? o.wb / o.p * 1e5 : null; o.k = brkK(o.p, o.run + o.stop); o.mpb = o.mb > 0 ? o.m / o.mb : null;
  return o;
}
const wfEnough = (A) => A.days >= WF.days && A.p >= WF.lakh * 1e5;
// ---- WD2 (Divyam, 24 Dec 2026; claude/2026-12-24_weft-drilldowns-and-loom-dashboard-plan.md section 6c): the weft and the warp benchmark of a quality and width on day T, both from
// the stretches of 14 days inside the last 60 days up to T, worked again every day. A loom counts with its lowest stretch that has enough running.
// Weft: the lowest of them, the best one loom reached (a loom with no weft break in it is a counter that did not read, never a benchmark). Warp: the level the best quarter of the
// looms reached (a good beam can make one loom look best; no warp break in a stretch counts, a warp can run clean). Under 3 looms: the best tenth (weft) or quarter (warp) of
// all looms at that width, or its own best loom if lower: estimated.
// The stretches do not depend on T, so they are worked once: every loom and quality → [{e (last day), v (rate), a, z (its first and last day run), n (clean days)}]
function wfRuns(L, cause) {
  const W = wfDays(L); if (W.run[cause]) return W.run[cause];
  const out = new Map(), last = W.rows.reduce((a, r) => r.d > a ? r.d : a, W.first || ''), ends = [];
  if (W.first) for (let e = W.first; e <= last; e = addDays(e, 1)) ends.push([addDays(e, 1 - WF.win), e]);
  for (const [k, R] of W.by) {
    const S = []; let i = 0, j = 0;
    for (const [a, e] of ends) {
      while (i < R.length && R[i].d < a) i++; while (j < R.length && R[j].d <= e) j++;
      if (j <= i) continue;
      const Q = R.slice(i, j), A = wfSum(Q, cause); if (wfEnough(A) && (cause === 'warp' || A.wb > 0)) S.push({e, v: A.rate, a: Q[0].d, z: Q[Q.length - 1].d, n: A.days});
    }
    out.set(k, S);
  }
  return W.run[cause] = out;
}
// → {from, to, of(w, hg) → {v, est, n (looms with enough running), loom, a, z, days (the stretch that set it; null for the warp's quarter and an estimate from the width)} | null, looms(w, hg)}
function wfBench(L, T, cause = 'weft') {
  const W = wfDays(L), key = `${cause}|${T}`; if (W.bench.has(key)) return W.bench.get(key);
  const h0 = addDays(T, 1 - WF.hold), from = W.first && W.first > h0 ? W.first : h0, e0 = addDays(from, WF.win - 1), lo = e0 < T ? e0 : T, q = new Map(), wd = new Map(), warp = cause === 'warp';
  const held = L.part && L.part.bk && T === L.latest ? L.part.bk[cause] : null, list = held ? held.list : [], add = (g, w, o) => { if (!q.has(g)) q.set(g, []); q.get(g).push(o); if (!wd.has(w)) wd.set(w, []); wd.get(w).push(o); };   // MB14: the first part of the loom data brings them worked out on every day held
  if (held) for (const [g, w, o] of list) add(g, w, o);
  else for (const [k, S] of wfRuns(L, cause)) {
    const [w, ...h] = k.split('|'), l = +h.pop(), g = `${w}|${h.join('|')}`; let best = null;
    for (const s of S) if (s.e >= lo && s.e <= T && (best == null || s.v <= best.v)) best = s;   // the latest of two alike
    if (!best) continue;
    const o = {l, v: best.v, a: best.a, z: best.z, days: best.n, e: best.e, k}; list.push([g, w, o]); add(g, w, o);
  }
  for (const a of q.values()) a.sort((x, y) => x.v - y.v || x.l - y.l);
  const own = (o, est, n) => ({v: o.v, est, n, loom: o.l, a: o.a, z: o.z, days: o.days, e: o.e}), none = {loom: null, a: null, z: null, days: null, e: null};
  const out = {from: held ? held.from : from, to: T, list, looms: (w, hg) => q.get(`${w}|${hg}`) || [], width: (w) => wd.get(String(w)) || [], of: (w, hg) => {
    const a = q.get(`${w}|${hg}`) || []; if (a.length >= WF.looms) return warp ? {v: cqPct(a.map((x) => x.v), 25), est: false, n: a.length, ...none} : own(a[0], false, a.length);
    const p = cqPct((wd.get(String(w)) || []).map((x) => x.v), warp ? 25 : 10); if (p == null) return null;
    return a.length && a[0].v < p ? own(a[0], true, a.length) : {v: p, est: true, n: a.length, ...none};
  }};
  W.bench.set(key, out);
  return out;
}
const wpBench = (L, T) => wfBench(L, T, 'warp');
// A benchmark that is not the day before's: {from, to, why} or null (the same to 2 decimals). A stretch that has left the data held is not seen, so a move up can go unsaid.
function wfMove(L, T, w, hg, cause = 'weft') {
  const ds = ((L && L.complete_days) || []).filter((d) => d < T).sort(), y = ds[ds.length - 1]; if (!y) return null;
  const B = wfBench(L, T, cause), Y = wfBench(L, y, cause), b = B.of(w, hg), p = Y.of(w, hg); if (!b || !p || b.v.toFixed(2) === p.v.toFixed(2)) return null;
  const now = b.est ? B.width(w) : B.looms(w, hg), was = new Map((p.est ? Y.width(w) : Y.looms(w, hg)).map((o) => [o.k, o.v])), at = new Map(now.map((o) => [o.k, o.v]));
  const why = T < addDays(B.from, WF.win - 1) ? `under ${WF.win} days are held yet, so it still moves` : b.est !== p.est ? (b.est ? `under ${WF.looms} looms with enough running now, so it is estimated` : `${WF.looms} looms have run enough now, so it is no longer estimated`)
    : b.v < p.v ? (now.some((o) => !was.has(o.k) || o.v < was.get(o.k)) ? 'a better stretch' : `a worse stretch passed ${WF.hold} days`)
      : [...was].some(([k, v]) => !at.has(k) || at.get(k) > v) ? `the old one passed ${WF.hold} days` : 'more looms have run enough';
  return {from: p.v, to: b.v, why};
}
// ---- Picks lost (6b): what reaching the benchmark b gives a loom (its sums A, of weft or of warp): the stopped minutes its breaks above b took, a minute run, are spread over the same
// time on: run minutes, then picks at its own RPM. → {k (run minutes now → then), fp (fabric picks lost), min (run minutes more), erpm0, erpm1}; null with no minutes to go by
function wfGain(A, b) {
  const t = A.run + A.stop, e0 = t > 0 ? A.p / t : null; if (!(t > 0)) return null;
  if (!(A.rate > b)) return {k: 1, fp: 0, min: 0, erpm0: e0, erpm1: e0};
  if (A.mpb == null) return null;
  const s = Math.max(0, A.stop / A.run - (A.rate - b) / 1e5 * A.p * A.mpb / A.run), run = t / (1 + s), k = run / A.run;
  return {k, fp: A.fp * (k - 1), min: run - A.run, erpm0: e0, erpm1: e0 * k};
}
// Loom-days of a card, on that card's own basis (recs: loomdays, as run or cqRec'd), against the benchmarks of day T. Rates are the card's; the minutes a break leave a beam's
// standing minutes out. One row a loom and quality: {l, w, hg, A, b, est, x (times), W, dq (days it ran, a shut shift's day a half), lost (picks a day it ran | null), why}.
// WR: one day on its own (a Trend's point, the day picked on the loom dashboard, a card on Last day) is that day's picks lost as they were, never doubled on a half day; over more days a
// record cut to one shift (only, since a beam changeover) is half a day, as its breaks a day are.
// v = the looms' picks lost ÷ the card's days, lakh a day (a loom below its benchmark counts 0, never netted off); null with why when no loom can be told. line: another
// line to hold them to, (w, hg, l) → rate
// Divyam, 30 Dec 2026: one loom on one day is told by its number of breaks, never by a rate. What a rate (a benchmark, the beam line) allows on that day's machine picks: null with no rate or no picks
const brkAllowed = (rate, picks) => cqNo(rate) && picks > 0 ? rate * picks / 1e5 : null;
// Divyam, 30 Dec 2026 (evening): over several looms or days the main figure is the breaks a loom a day, then their number, then the rate. A loom counts by its hours, run plus stopped: 24 of them are
// one loom-day, so a loom powered down for half the day, or left with half of it on Running only, counts as half. brkK: the machine picks such a loom-day makes, in 100k; a rate × it is the breaks a loom
// a day, for the loom's own rate and for a benchmark on the same picks alike, so a row stands to its benchmark as its rate does: what is graded, flagged or lost does not move
const brkK = (picks, min) => picks > 0 && min > 0 ? picks / 1e5 * 1440 / min : null;
const recMin = (R) => (R || []).reduce((a, x) => a + (x.run || 0) + (x.stop || 0), 0);   // the hours of loom-days, in minutes: run plus stopped
// The same for a quality with no picks of its own beside the figure (a benchmark or a median standing alone): its loom-days of min_run_min (60) minutes or more in the 14 days to T, or in every day held where it did not run in those
function brkKQ(L, w, hg, T) {
  const MR = cqNo((L.settings || {}).min_run_min) ? L.settings.min_run_min : 60, A = (L.loomdays || []).filter((x) => x.hg === hg && String(x.width) === String(w) && x.run >= MR && x.date <= T), d0 = (L.complete_days || []).filter((d) => d <= T).slice(-14)[0];
  const R = A.filter((x) => d0 && x.date >= d0), S = R.length ? R : A; return brkK(S.reduce((a, x) => a + (x.picks || 0), 0), recMin(S));
}
const brkPd = (rate, k) => cqNo(rate) && cqNo(k) ? rate * k : null;
// A loom of Flagged looms (pipeline.py warp_list: rate = the average of the rates of its days past the line, days of the last 5 it ran its quality): the warp breaks of those same days, added up; null
// when the days here are not the ones the pipeline counted
function warpFlagN(L, w) {
  const st = L.settings || {}, num = (k, d) => cqNo(st[k]) ? st[k] : d, lim = Math.max(num('warp_multiple', 2) * w.median, num('warp_min_rate', 3));
  const R = (L.loomdays || []).filter((x) => +x.loom === +w.loom && x.hg === w.hg && x.run >= num('min_run_min', 60) && x.date <= L.latest).sort((a, b) => a.date < b.date ? -1 : 1).slice(-5).filter((x) => (x.warp_rate || 0) > lim);
  return R.length === w.days ? {n: R.reduce((a, x) => a + (x.warp || 0), 0), k: brkK(R.reduce((a, x) => a + (x.picks || 0), 0), recMin(R))} : null;
}
function bkSum(L, recs, cause) {
  const o = {wb: 0, p: 0, m: 0, mb: 0, run: 0, stop: 0, fp: 0}, w = cause === 'warp', mk = w ? 'warp_min' : 'weft_min', nk = w ? 'warp' : 'weft';
  for (const x of recs) {
    if (!cqNo(x[nk]) || !(x.picks > 0)) continue;
    o.wb += x[nk]; o.p += x.picks; o.run += x.run || 0; o.stop += x.stop || 0; o.fp += cqNo(x.fpicks) ? x.fpicks : x.picks;
    const c = x.cq ? x : cqRec(L, x); if (c && cqNo(c[mk]) && cqNo(c[nk])) { o.m += c[mk]; o.mb += c[nk]; }
  }
  o.rate = o.p > 0 ? o.wb / o.p * 1e5 : null; o.k = brkK(o.p, o.run + o.stop); o.mpb = o.mb > 0 ? o.m / o.mb : null;
  return o;
}
function bkLost(L, T, recs, cause, days, line = null) {
  const B = line ? null : wfBench(L, T, cause), by = new Map(), one = !!days && days.length === 1, wt = (ds, cut) => one ? 1 : ds.reduce((a, d) => a + (cut && cut.has(d) ? 0.5 : cqDayWt(L, d)), 0);
  for (const x of recs || []) { if (!x.hg || x.hg === 'Unassigned') continue; const k = `${x.loom}|${x.width}|${x.hg}`; if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  const rows = [...by.values()].map((R) => {
    const x = R[0], A = bkSum(L, R, cause), r = line ? {v: line(String(x.width), x.hg, x.loom), est: false} : B.of(String(x.width), x.hg), b = r && cqNo(r.v) ? r.v : null, dq = wt([...new Set(R.map((y) => y.date))], new Set(R.filter((y) => y.only).map((y) => y.date)));
    const W = b == null || A.rate == null ? null : wfGain(A, b);
    return {l: x.loom, w: String(x.width), hg: x.hg, A, b, est: !!(r && r.est), x: b > 0 && A.rate != null ? A.rate / b : null, W, dq, lost: W && dq > 0 ? W.fp / 39.37 / dq : null,
      why: A.rate == null ? `no ${cause} breaks in its files` : b == null ? 'no benchmark yet' : W ? null : `no ${cause} minutes in its files`};
  });
  const K = rows.filter((r) => r.W), nd = days ? wt(days) : 0;
  return {rows, v: K.length && nd > 0 ? K.reduce((a, r) => a + r.W.fp, 0) / PICK_LAKH / nd : null, n: K.length, why: K.length ? null : rows.length ? rows[0].why : 'no loom ran'};
}
// ---- Every loom on each quality it ran in the 14 days to T: {from, to, days, nd (days, a shut shift's day a half), bench, wbench (the warp's), clean, rows: [{l, w, hg, R (its loom-days), dq (days it
// ran the quality, a shut shift's a half), A, ok, why, b, est, B (the benchmark whole), x (times the benchmark), g (grade), W (wfGain), gain (picks lost, lakh a day over the 14 days, which add up),
// lost (picks a day it ran), day: [[date, rate | null]], over, of, cons, warp: {A, ok, why, b, est, x, W, gain, lost}}]}. ok false = not enough running: no grade.
function wfGrades(L, T) {
  const W = wfDays(L); if (W.at.has(T)) return W.at.get(T);
  const from = addDays(T, 1 - WF.win), days = ((L && L.complete_days) || []).filter((d) => d >= from && d <= T), nd = days.reduce((a, d) => a + cqDayWt(L, d), 0), B = wfBench(L, T), C = wpBench(L, T), rows = [];
  const put = (o, R, Bn, cause) => {
    const A = wfSum(R, cause), b = Bn.of(o.w, o.hg); Object.assign(o, {A, ok: false, why: null, B: b, b: b ? b.v : null, est: !!(b && b.est), x: null, W: null, gain: null, lost: null});
    if (!wfEnough(A)) o.why = cause === 'warp' && !(A.p > 0) ? 'no warp breaks in its loom files' : `${A.days} day${A.days === 1 ? '' : 's'} and ${(A.p / 1e5).toFixed(1)} lakh machine picks in the 14 days: ${cause === 'warp' ? 'it' : 'a grade'} needs ${WF.days} days and ${WF.lakh} lakh`;
    else if (!b) o.why = 'no loom at this width has run enough for a benchmark yet';
    else { o.ok = true; o.x = b.v > 0 ? A.rate / b.v : null; o.W = wfGain(A, b.v); if (o.W) { o.gain = o.W.fp / PICK_LAKH / nd; o.lost = o.W.fp / 39.37 / o.dq; } else o.why = `no ${cause} minutes in its loom files`; }
    return o;
  };
  for (const [k, R0] of W.by) {
    const R = R0.filter((r) => r.d >= from && r.d <= T); if (!R.length) continue;
    const [w, ...h] = k.split('|'), l = +h.pop(), hg = h.join('|'), dq = [...new Set(R.map((r) => r.d))].reduce((a, d) => a + cqDayWt(L, d), 0);
    const o = put({l, w, hg, R, dq, g: null, last: R[R.length - 1].d}, R, B, 'weft'), b = o.B, lk = (r) => r.p >= WF.dlakh * 1e5, at = new Map(R.map((r) => [r.d, r]));
    o.day = days.map((d) => { const r = at.get(d); return [d, r && lk(r) ? r.wb / r.p * 1e5 : null]; });
    const H = R0.filter((r) => r.d <= T && lk(r)).slice(-WF.of); o.of = H.length; o.over = b ? H.filter((r) => r.wb / r.p * 1e5 > WF.often * b.v).length : 0;
    if (o.ok) o.g = wfGrade(o.x);
    o.cons = o.ok && 'DE'.includes(o.g) && o.over >= WF.need; o.warp = put({w, hg, dq}, R, C, 'warp');
    rows.push(o);
  }
  rows.sort((a, b) => a.l - b.l || b.A.p - a.A.p);
  const out = {from, to: T, days, nd, bench: B, wbench: C, clean: W.clean, rows};
  W.at.set(T, out);
  return out;
}
// ---- Section 4: one loom on one quality by the day, over the days it ran it (r: a row of wfGrades, or several of one quality together): {n (days, a shut shift's a half), rpm (picks ÷ run minutes), sd
// (the sample standard deviation of its daily RPM, days over 60 run minutes; null under 3 of them), sdn, brk (weft breaks a day), bm (breaks a day at the benchmark rate, on the same picks)}.
// brk ÷ bm is the rate's own "times": both over the same hours (a day = 24 hours of the loom running or stopped: brkK).
function wfLoomDay(r) {
  const rs = Array.isArray(r) ? r : [r], s = (f) => rs.reduce((a, x) => a + f(x), 0), n = s((x) => x.dq), run = s((x) => x.A.run), v = rs.length === 1 ? rs[0].R.filter((x) => x.run > WF.sd).map((x) => x.p / x.run) : [];
  const m = v.reduce((a, x) => a + x, 0) / (v.length || 1), b = rs[0].b, k = brkK(s((x) => x.A.p), s((x) => x.A.run + x.A.stop));   // k: the day of a loom is 24 of its hours (30 Dec 2026)
  return {n, rpm: run > 0 ? s((x) => x.A.p) / run : null, sd: v.length >= WF.sdn ? Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / (v.length - 1)) : null, sdn: v.length, brk: s((x) => x.A.p) > 0 ? brkPd(s((x) => x.A.wb) / s((x) => x.A.p) * 1e5, k) : null, bm: brkPd(b, k)};
}
// A loom's own row: on the quality asked, else the one it ran last (most picks of two)
const wfLoom = (L, T, l, w, hg) => { const R = wfGrades(L, T).rows.filter((r) => r.l === +l && (hg == null || (r.hg === hg && r.w === String(w)))); return R.sort((a, b) => b.last.localeCompare(a.last) || b.A.p - a.A.p)[0] || null; };
// ---- By quality: {w, hg, rate and mpb (all its looms), b, est, B (the benchmark whole), n (looms by grade, A to E), no (looms with no grade), gain (picks lost, lakh a day), rows}, most picks lost first
function wfQuals(G, keep = () => true) {
  const by = new Map(); for (const r of G.rows) { if (!keep(r)) continue; const k = `${r.w}|${r.hg}`; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  return [...by.values()].map((R) => { const s = (k) => R.reduce((a, r) => a + r.A[k], 0), known = R.filter((r) => r.gain != null);
    return {w: R[0].w, hg: R[0].hg, rows: R, rate: s('wb') / s('p') * 1e5, wb: s('wb'), k: brkK(s('p'), s('run') + s('stop')), mpb: s('mb') > 0 ? s('m') / s('mb') : null, b: R[0].b, est: R[0].est, B: R[0].B, n: WF_LET.map((g) => R.filter((r) => r.g === g).length), no: R.filter((r) => !r.g).length, gain: known.length ? known.reduce((a, r) => a + r.gain, 0) : null}; })
    .sort((a, b) => (b.gain ?? -1) - (a.gain ?? -1) || b.rate - a.rate);
}
// What to do next where a weft yarn is not known (wfYarn's reason)
const YARN_NEXT = {coming: ['not in this day\'s data yet', 'nothing to do; they come with the next daily run'], 'its style names are on different weft yarns': [null, 'check its style names on Head-group links'], 'its fabric has no weft yarn in the master': [null, 'fill its weft yarn on Fabric masters'], 'its style names are on two different warps': [null, 'check its style names on Head-group links'], 'no loom-day': [null, 'nothing to do']};
const yarnNext = (why, owner = true) => { const n = YARN_NEXT[why], w = Object.values(WT_WHY).find((x) => x[0] === why); return {why: n && n[0] || why, next: why === 'coming' || why === 'no loom-day' ? n[1] : !owner ? 'tell the owner' : n ? n[1] : w && w[1] ? `link it on ${w[1]}` : 'see Head-group links'}; };
// ---- The weft yarn of a loom-day: its links' (pipeline/warp_types.py weft_key, weft_name), by the realisation engine's own precedence (wtOfL)
function wfYarn(WL, x) {
  const t = wtOfL(WL, x, x.date), R = t.rows || []; if (!R.length) return {k: null, why: wtWhy(t.why)};
  if (R.every((r) => r.weft_key === undefined)) return {k: null, why: 'coming'};
  return !R[0].weft_key || R.some((r) => r.weft_key !== R[0].weft_key) ? {k: null, why: R[0].weft_key ? 'its style names are on different weft yarns' : t.why === 'trial' ? wtWhy('trial') : 'its fabric has no weft yarn in the master'} : {k: R[0].weft_key, name: R[0].weft_name};
}
// ---- What is behind it, over the 14 days to T. Every loom-shift kept on Running only (start-up shifts stay in here: a new beam is one of the questions). Each group's
// rate beside what its own mix would give at each quality's average (exp), so a group is never judged on the qualities it happens to run.
// view: 'yarn' (weft yarn by width; exp = the width's average) · 'beam' (time since the last new beam) · 'line' (line and shift) · 'restart' (each loom's minutes a weft stop)
const WF_SINCE = [[1, 2, 'First day'], [3, 6, '2nd and 3rd day'], [7, 14, '4th to 7th day'], [15, 1e9, 'After a week']];
function wfBehind(L, T, view, keep = () => true) {
  const S = cqShifts(L), from = addDays(T, 1 - WF.win), C = [], WL = L && L.warp_links;
  if (!S.ok && view === 'beam') return {rows: [], why: 'shifts'};
  const E = view === 'beam' ? beamEvents(L) : null; if (E && !E.ok) return {rows: [], why: 'beam'};
  for (const x of (L && L.loomdays) || []) {
    if (x.date < from || x.date > T || !(x.run > 0) || !x.hg || x.hg === 'Unassigned' || !keep({l: x.loom, w: String(x.width), hg: x.hg})) continue;
    const I = S.ok ? S.by.get(`${x.date}|${x.loom}|${x.hg}`) : null, fpp = cqNo(x.fpicks) && x.picks > 0 ? x.fpicks / x.picks : 1, base = {x, d: x.date, l: x.loom, q: `${x.width}|${x.hg}`, w: String(x.width), hg: x.hg};
    if (I) { for (const s of I.slots) if (!s.box) {
      const r = {...base, sh: s.k.slice(-1), k: s.k, wb: 0, p: 0, m: 0, mb: 0, run: 0, stop: 0, fp: 0};
      for (const z of s.rows) { r.wb += z[9] || 0; r.p += z[4] || 0; r.run += z[2] || 0; r.stop += z[3] || 0; if (cqNo(z[11])) { r.m += z[11]; r.mb += z[9] || 0; } }
      if (s.beam) r.stop = Math.max(0, r.stop - s.parts.other - s.parts.warp);
      r.fp = r.p * fpp; if (r.p > 0) C.push(r);
    } } else if (cqNo(x.weft) && x.picks > 0) C.push({...base, sh: null, k: null, wb: x.weft, p: x.picks, m: cqNo(x.weft_min) ? x.weft_min : 0, mb: cqNo(x.weft_min) ? x.weft : 0, run: x.run, stop: x.stop || 0, fp: x.picks * fpp});
  }
  const pool = (f) => { const m = new Map(); for (const c of C) { const k = f(c), o = m.get(k) || {wb: 0, p: 0, m: 0, mb: 0}; for (const z of ['wb', 'p', 'm', 'mb']) o[z] += c[z]; m.set(k, o); } return m; };
  const Q = pool((c) => view === 'yarn' ? c.w : c.q), by = new Map(), left = {p: 0, why: {}}, tot = C.reduce((a, c) => a + c.p, 0), ends = {};
  // the shifts a loom ran after each new beam, counted from the change's last shift; before its first known change: not known
  if (E) for (const [n, o] of Object.entries(E.looms)) { const z = o.stops.filter((s) => s.kind === 'changed' || s.kind === 'early').map((s) => s.end.day + s.end.sh).sort(), ran = o.rows.filter((r) => r.run > 0).map((r) => r.day + r.sh), at = ends[n] = {}; let i = 0, c = 0; for (const t of ran) { while (i < z.length && z[i] < t) { i++; c = 0; } if (i) at[t] = ++c; } }
  const out = (c, why) => { left.p += c.p; left.why[why] = (left.why[why] || 0) + c.p; };
  for (const c of C) {
    let k, name, sort;
    if (view === 'yarn') { const y = wfYarn(WL, c.x); if (!y.k) { out(c, y.why); continue; } k = `${y.k}|${c.w}`; name = y.name; sort = 0; }
    else if (view === 'beam') { const n = (ends[c.l] || {})[c.k], i = n ? WF_SINCE.findIndex(([a, b]) => n >= a && n <= b) : -1; if (i < 0) { out(c, 'no new beam seen on the loom yet'); continue; } k = String(i); name = WF_SINCE[i][2]; sort = i; }
    else if (view === 'line') { const n = Math.floor((c.l - 1) / BEAM_LINE) + 1; k = `${n}${c.sh || ''}`; name = `Line ${n}${c.sh ? `, shift ${c.sh}` : ''}`; sort = n * 2 + (c.sh === 'B' ? 1 : 0); }
    else { k = String(c.l); name = `Loom ${c.l}`; sort = 0; }
    const o = by.get(k) || {k, name, sort, w: c.w, l: view === 'restart' ? c.l : null, wb: 0, p: 0, m: 0, mb: 0, t: 0, exp: 0, expm: 0, looms: new Set(), qs: new Set(), at: new Map()}, q = Q.get(view === 'yarn' ? c.w : c.q);
    for (const z of ['wb', 'p', 'm', 'mb']) o[z] += c[z]; o.t += c.run + c.stop; o.exp += c.p * q.wb / q.p; if (q.mb > 0) o.expm += c.mb * q.m / q.mb; o.looms.add(c.l); o.qs.add(c.q); by.set(k, o);
    const pk = `${c.l}|${c.q}`, z0 = o.at.get(pk) || {l: c.l, w: c.w, hg: c.hg, q: c.q, wb: 0, p: 0, m: 0, mb: 0, run: 0, stop: 0, fp: 0, ds: new Set(), avg: q.wb / q.p * 1e5}; for (const z of ['wb', 'p', 'm', 'mb', 'run', 'stop', 'fp']) z0[z] += c[z]; z0.ds.add(c.d); o.at.set(pk, z0);
  }
  // WD2: the loom × quality rows behind each group (their breaks and picks add up to it), each against its quality's benchmark, and the group's picks lost against its own tick (avg): the
  // looms above it, a day over the 14 days, lakh; null with no weft minutes
  const nd = ((L && L.complete_days) || []).filter((d) => d >= from && d <= T).reduce((a, d) => a + cqDayWt(L, d), 0), BM = wfBench(L, T), GR = new Map(wfGrades(L, T).rows.map((r) => [`${r.l}|${r.w}|${r.hg}`, r]));
  for (const o of by.values()) {
    o.parts = [...o.at.values()].map((r) => { const A = {...r, rate: r.wb / r.p * 1e5, k: brkK(r.p, r.run + r.stop), mpb: r.mb > 0 ? r.m / r.mb : null}, b = BM.of(r.w, r.hg), W = b ? wfGain(A, b.v) : null, t = wfGain(A, r.avg), dq = [...r.ds].reduce((a, d) => a + cqDayWt(L, d), 0);
      return {l: r.l, w: r.w, hg: r.hg, q: r.q, A, days: r.ds.size, dq, b: b ? b.v : null, est: !!(b && b.est), x: b && b.v > 0 ? A.rate / b.v : null, W, lost: W ? W.fp / 39.37 / dq : null, gt: t ? t.fp : null, g: (GR.get(`${r.l}|${r.w}|${r.hg}`) || {}).g || null, avg: r.avg}; })
      .sort((a, b) => (b.A.wb - b.avg * b.A.p / 1e5) - (a.A.wb - a.avg * a.A.p / 1e5) || a.l - b.l);
    const K = o.parts.filter((r) => r.gt != null); o.pl = K.length && nd > 0 ? K.reduce((a, r) => a + r.gt, 0) / PICK_LAKH / nd : null; delete o.at;
  }
  const rows = [...by.values()].map((o) => ({...o, looms: o.looms.size, qs: [...o.qs], rate: o.wb / o.p * 1e5, pk: brkK(o.p, o.t), own: o.exp / o.p * 1e5, x: o.exp > 0 ? o.wb / o.exp : null, mpb: o.mb > 0 ? o.m / o.mb : null, ownm: o.mb > 0 ? o.expm / o.mb : null}))
    .filter((o) => view !== 'restart' || o.mb >= 50).map((o) => ({...o, lost: o.mpb != null && o.ownm != null ? (o.mpb - o.ownm) * o.mb / 60 : null}));
  rows.sort(view === 'yarn' ? (a, b) => (b.x ?? 0) - (a.x ?? 0) : view === 'restart' ? (a, b) => (b.lost ?? -1e9) - (a.lost ?? -1e9) || a.l - b.l : (a, b) => a.sort - b.sort);
  return {rows, left, share: tot > 0 ? left.p / tot : 0, why: rows.length ? null : 'none', clean: S.ok};
}
// ---- Where the 24 hours went: one loom-day's minutes in parts that add up to its run + stopped + powered down. u: its util row; m: its warp and weft minutes (utilMins); b: its
// beam-stop minutes (beamHours; null = none or no beam data). A beam stop's minutes come out of warp, other and off. ns = stopped with no cause in the loom file. miss (MB2) = the
// shifts whose reading is missing while the costing file gives the loom metres: it was not standing, and how it ran is not known.
const STOP_PARTS = ['run', 'weft', 'warp', 'beam', 'other', 'off', 'ns', 'miss'];
function stopParts(u, m, b) {
  const o = {run: u.run || 0, weft: 0, warp: 0, beam: 0, other: 0, off: u.off || 0, ns: 0, miss: u.miss || 0}, st = u.stop || 0;
  const told = st < 0.5 || (m && cqNo(m.warp) && cqNo(m.weft) && m.warp + m.weft <= st + 1);
  if (told) { o.weft = m && st >= 0.5 ? Math.min(m.weft, st) : 0; o.warp = m && st >= 0.5 ? m.warp : 0; o.other = Math.max(0, st - o.warp - o.weft); if (o.warp + o.weft > st) o.warp = Math.max(0, st - o.weft); } else o.ns = st;
  if (b && b.min > 0) for (const [k, v] of [['off', b.off], ['warp', b.warp], [told ? 'other' : 'ns', b.other]]) { const t = Math.min(o[k], v || 0); o[k] -= t; o.beam += t; }
  return o;
}
// CQ6: weft minutes up to a minute over the stopped ones (the file rounds each) count as all of them, so the parts still add to the day
// The loom-days asked, each with its parts: [{l, w, d, P}]
function stopDays(L, days, inWidth = () => true) {
  const S = new Set(days), LD = new Map(), H = beamHours(L);
  for (const x of (L && L.loomdays) || []) { if (!S.has(x.date)) continue; const k = x.loom + '|' + x.date; if (!LD.has(k)) LD.set(k, []); LD.get(k).push(x); }
  return ((L && L.util) || []).filter((u) => S.has(u.date) && inWidth(u.width)).map((u) => ({l: u.loom, w: String(u.width), d: u.date, R: LD.get(u.loom + '|' + u.date) || [], P: stopParts(u, utilMins(LD.get(u.loom + '|' + u.date)), H.ok && H.looms[u.loom] ? H.looms[u.loom][u.date] : null)}));
}
const stopSum = (rows) => { const o = Object.fromEntries(STOP_PARTS.map((k) => [k, 0])); for (const r of rows) for (const k of STOP_PARTS) o[k] += r.P[k]; return o; };
// ---- WD3: the same parts since each loom's present beam went on. periods: beamPeriod's, by loom. A change day has its shift B alone (the shift's own rows; no row = powered down
// the whole shift), and none of the change's minutes
function stopShift(L, u, sh) {
  const R = ((((L && L.shifts) || {}).days || {})[u.date] || {})[sh]; if (!R) return null;
  const A = R.filter((r) => r[0] === u.loom), t = (i) => A.reduce((a, r) => a + (r[i] || 0), 0), g = (i) => A.some((r) => !cqNo(r[i])) ? null : t(i), off = BEAM_SHIFT - t(2) - t(3), lim = cqNo((L.settings || {}).off_ignore_min) ? L.settings.off_ignore_min : 10, gone = plantFigs(L).sh.has(u.date + sh + '|' + u.loom);   // gone (MB2): its reading is missing
  return stopParts({run: t(2), stop: t(3), off: gone || off < lim ? 0 : off, miss: gone ? off : 0}, {warp: g(10), weft: g(11)}, null);
}
function stopDaysBeam(L, periods, inWidth = () => true) {
  const P = [...periods].filter((p) => p.days.length), by = new Map(P.map((p) => [p.loom, new Set(p.days)])), of = new Map(P.map((p) => [p.loom, p]));
  return stopDays(L, new Set(P.flatMap((p) => p.days)), inWidth).filter((r) => by.has(r.l) && by.get(r.l).has(r.d)).map((r) => { const c = of.get(r.l).cut; if (!c || c.day !== r.d) return r; const Q = stopShift(L, {loom: r.l, date: r.d}, c.sh); return Q ? {...r, P: Q, only: c.sh, R: r.R.map((x) => shiftRec(L, x, c.sh)).filter(Boolean)} : null; }).filter(Boolean);
}
// ---- WD3 (spec 6): Stops → Trend's hours, day by day, for one loom or one quality of a width, in the parts above, so a day reads the same in both. s: {kind: 'loom', loom} or
// {kind: 'hg', w, hg}. A loom's day counts whole under the quality it ran longest that day; a loom that did not run counts under its last quality of the 7 days before (loomQuals).
// → Map day → {n (loom-days), wt (a day with a shut or cut shift a half), off (minutes powered down), last (looms counted under their last quality), k, kw (loom-days that ran with their minutes
// told, and their weight), weft, warp (their minutes)}. A day with none told: weft and warp null, a gap, never 0. rows: stopDays' (a loom's own period cut already).
const stopQ = (L, r) => { if (r.q === undefined) { const A = r.R.filter((x) => x.run > 0).sort((a, b) => b.run - a.run)[0]; r.q = A ? A.hg : loomQuals(L.loomdays, r.l, r.d).qs[0] || null; r.ql = !A; } return r.q; };
function stopTrend(L, rows, s) {
  const out = new Map();
  for (const r of rows) {
    let last = false;
    if (s.kind === 'loom') { if (r.l !== +s.loom) continue; }
    else {
      if (r.w !== String(s.w)) continue;
      if (stopQ(L, r) !== s.hg) continue; last = r.ql;
    }
    // MB2: a loom-day with no reading at all is a gap here, never 0 h powered down; one with a shift's reading missing is a half
    const known = 1 - r.P.miss / Math.max(1, STOP_PARTS.reduce((a, k) => a + r.P[k], 0)); if (known < 0.01) continue;
    const wt = (r.only ? 0.5 : cqDayWt(L, r.d)) * (known < 0.99 ? 0.5 : 1), o = out.get(r.d) || {n: 0, wt: 0, off: 0, last: 0, k: 0, kw: 0, weft: null, warp: null}; out.set(r.d, o);
    o.n++; o.wt += wt; o.off += r.P.off; if (last) o.last++;
    if (r.R.some((x) => x.run > 0) && stopTold(r)) { o.k++; o.kw += wt; o.weft = (o.weft || 0) + r.P.weft; o.warp = (o.warp || 0) + r.P.warp; }
  }
  return out;
}
const stopTold = (r) => { const R = r.R.filter((x) => x.run > 0); return !(r.P.ns > 0) && R.every((x) => cqNo(x.warp_min) && cqNo(x.weft_min)); };
// The fabric picks a minute a loom would weave on a day: that day's own RPM and panna (its longest run), else its latest day's before it. → (loom, day) → {ppm, hg, w, d} | null
function stopPace(L) {
  const by = new Map(); for (const x of (L && L.loomdays) || []) if (x.run > 0 && x.picks > 0) { if (!by.has(x.loom)) by.set(x.loom, []); by.get(x.loom).push(x); }
  for (const R of by.values()) R.sort((a, b) => b.date.localeCompare(a.date) || b.run - a.run);
  return (l, d) => { const x = (by.get(l) || []).find((r) => r.date <= d); return x ? {ppm: (cqNo(x.fpicks) ? x.fpicks : x.picks) / x.run, hg: x.hg, w: String(x.width), d: x.date} : null; };
}
// ---- The plant's cost per pick on a costing day with every graded loom at its weft benchmark: the day's lines held, and only the lines that grow with the extra picks added
// (targetCost's step 4: the compressor's units, warping, transport, packing) and the cut piece loss, at the day's own rate a pick. inp: targetCost's; up(x) = run minutes at
// the benchmark ÷ now for a loom-day (wfGain k; 1 = nothing to gain). → {ok, now, then (paise), E (picks), add (₹), cut (₹), gaps}
function wfCost(inp, up) {
  const T = targetCost({...inp, frac: null, looms: (inp.looms || []).map((x) => ({...x, tcfm: null, terpm: cqNo(x.erpm) ? x.erpm * up(x) : null}))}); if (!T.ok) return T;
  const N = inp.day.total + (cqNo(inp.day.cut) ? inp.day.cut : 0), cut = (cqNo(inp.day.cut) ? inp.day.cut : 0) * T.E / T.P;
  return {ok: true, date: T.date, now: 100 * N / T.P, then: 100 * (N + T.Add + cut) / (T.P + T.E), P: T.P, E: T.E, add: T.Add, cut, gaps: T.gaps.filter((g) => g !== 'pressure')};
}

// ================================================================ WD chain LD (Divyam, 24 Dec 2026): the loom dashboard
// Spec claude/2026-12-24_weft-drilldowns-and-loom-dashboard-plan.md section 8 (docs branch). Every figure of the page but its rupees (fcLoomCpp, fabric_calc.js), worked by the
// functions the tabs use, so a loom reads the same here and there. Every role, no money.
const LD_PER = ['7', '14', '30', 'beam', 'quality'], LD_OVER = 1.25, LD_MIN_H = 0.1;   // over 1.25 times the quality's average a part is amber; under 0.1 h a day more than it no cause stands out
// ---- The loom's present unbroken run on its quality, as the Trend's Since quality changeover (a day counts under the quality it ran longest; a day powered down does not break it)
// → {hg, start (index in days), found (a quality before it is in the data), days (complete days to T), n, first, last (its latest day that ran), prev, prevDay (the quality before, its last day)}
function loomChange(L, loom, T) {
  const days = ((L && L.complete_days) || []).filter((d) => d <= T), by = new Map();
  for (const x of lqIndex((L && L.loomdays) || []).get(+loom) || []) { const m = by.get(x.date); if (!m || x.run > m.run) by.set(x.date, x); }
  let i = days.length - 1, cur = null, last = null;
  for (; i >= 0; i--) { const r = by.get(days[i]); if (r) { cur = r.hg; last = days[i]; break; } }
  if (cur == null) return {start: Math.max(0, days.length - 7), found: false, hg: null, days, n: Math.min(7, days.length), first: null, last: null, prev: null, prevDay: null};
  let start = i, found = false, prev = null, prevDay = null;
  for (let j = i - 1; j >= 0; j--) { const r = by.get(days[j]); if (!r) continue; if (r.hg !== cur) { found = true; prev = r.hg; prevDay = days[j]; break; } start = j; }
  if (!found) start = 0;
  return {start, found, hg: cur, days, n: days.length - start, first: days[start] || null, last, prev, prevDay};
}
// ---- One loom over a period (LD_PER, or [from, to]: the ask bot's window) to day T, against every loom on its quality and width. Averages are over the days on the quality it runs now (on); its days on an earlier quality
// are drawn and left out (pale). On the two Since periods each loom is counted from its own changeover, so beams of a like age are compared; on 7, 14 and 30 days on the same days.
// → {loom, w, hg, C (loomChange), days (drawn), on, pale, wt (on, a shut shift's day a half), bp (beamPeriod), recs (its loom-days that count, as run), day: Map day → {d, P (its parts of
// the 24 hours | null), tot, r (the record it ran longest | null), R, hg, on, only}, parts: {S (stopSum), tot, wt}, avg: the same of the quality's looms (n: how many), looms: [{l, recs, wf, dq, on}],
// weft, warp: {A, b, B, x, W, dq, brk, bm, lost, fpd (picks a day)}, rpm, sd, sdn, shifts: [{sh, n, eff, rpm, weft, warp, stop}] | null, why (no run on its quality in the period)}
function loomDash(L, loom, T, per) {
  loom = +loom; const C = loomChange(L, loom, T), w = String(((L.machine || {})[loom] || {}).width || ''), hg = C.hg, own = lqIndex(L.loomdays || []).get(loom) || [], S = cqShifts(L), W = wfDays(L);
  const bp = per === 'beam' ? beamPeriod(L, loom, T) : null, days = bp ? bp.days.slice() : per === 'quality' ? (hg ? C.days.slice(C.start) : []) : Array.isArray(per) ? C.days.filter((d) => d >= per[0] && d <= per[1]) : C.days.slice(-(+per || 14));
  const main = new Map(); for (const x of own) if (x.run > 0) { const m = main.get(x.date); if (!m || x.run > m.run) main.set(x.date, x); }
  const isOn = (d) => hg != null && (d >= C.first && C.found || !C.found ? true : main.has(d) ? main.get(d).hg === hg : loomQuals(L.loomdays, loom, d).qs[0] === hg), on = days.filter(isOn), onS = new Set(on);
  // whose days: this loom's; every loom's on the quality (its own start on the two Since periods)
  const peers = per === 'beam' || per === 'quality' ? Object.keys(L.machine || {}).map(Number).filter((l) => String(L.machine[l].width) === w && loomChange(L, l, T).hg === hg) : null;
  const P = new Map(); if (per === 'beam') for (const l of peers) P.set(l, l === loom ? bp : beamPeriod(L, l, T));
  const ownDays = new Map(); if (peers) for (const l of peers) { const c = loomChange(L, l, T); ownDays.set(l, l === loom ? onS : new Set(per === 'beam' ? P.get(l).days : c.days.slice(c.start))); }
  const has = (l, d) => ownDays.size ? (ownDays.get(l) || new Set()).has(d) : onS.has(d), wd = (x) => String(x) === w, cut = (l, d) => { const p = P.get(l); return !!(p && p.cut && p.cut.day === d); };
  const parts = (R) => { const s = stopSum(R); return {S: s, tot: STOP_PARTS.reduce((a, k) => a + s[k], 0), wt: R.reduce((a, r) => a + (r.only ? 0.5 : cqDayWt(L, r.d)), 0), n: new Set(R.map((r) => r.l)).size}; };
  const rowsOf = (l0) => per === 'beam' ? stopDaysBeam(L, l0 ? [bp] : P.values(), wd) : stopDays(L, l0 ? days : ownDays.size ? [...new Set([...ownDays.values()].flatMap((s) => [...s]))] : on, wd);
  const mine = rowsOf(true).filter((r) => r.l === loom), all = hg ? rowsOf(false).filter((r) => r.l === loom ? onS.has(r.d) : has(r.l, r.d) && stopQ(L, r) === hg) : [];
  const day = new Map(days.map((d) => { const p = mine.find((r) => r.d === d) || null, c = cut(loom, d), R = own.filter((x) => x.date === d && x.run > 0).map((x) => c ? shiftRec(L, x, bp.cut.sh) : x).filter(Boolean).sort((a, b) => b.run - a.run);
    return [d, {d, P: p ? p.P : null, tot: p ? STOP_PARTS.reduce((a, k) => a + p.P[k], 0) : 0, r: R[0] || null, R, hg: R[0] ? R[0].hg : loomQuals(L.loomdays, loom, d).qs[0] || null, on: onS.has(d), only: c ? bp.cut.sh : null}]; }));
  const recsOf = (l) => (P.has(l) ? beamRecs(L, P.get(l)) : (lqIndex(L.loomdays || []).get(l) || []).filter((x) => x.run > 0)).filter((x) => x.hg === hg && String(x.width) === w && has(l, x.date));
  // breaks on Running only without the first shifts after a new beam (wfDays): the change day is one of them, so it is never in here
  const wfOfL = (l) => { const R = (W.by.get(`${w}|${hg}|${l}`) || []).filter((r) => has(l, r.d) && !cut(l, r.d)); return {R, dq: [...new Set(R.map((r) => r.d))].reduce((a, d) => a + cqDayWt(L, d), 0)}; };
  const B = {weft: wfBench(L, T), warp: wpBench(L, T)}, hasQ = hg != null && hg !== 'Unassigned';
  const brk = (o, cause) => { const A = wfSum(o.R, cause), b0 = hasQ ? B[cause].of(w, hg) : null, b = b0 ? b0.v : null, W1 = b == null || A.rate == null ? null : wfGain(A, b);
    return {A, B: b0, b, x: b > 0 && A.rate != null ? A.rate / b : null, W: W1, dq: o.dq, brk: brkPd(A.rate, A.k), bm: brkPd(b, A.k), lost: W1 && o.dq > 0 ? W1.fp / 39.37 / o.dq : null, fpd: o.dq > 0 ? A.fp / 39.37 / o.dq : null,
      why: !(A.p > 0) ? (o.R.length ? `no ${cause} breaks in its files` : 'no whole shift on this quality after a new beam or a changeover in these days') : b == null ? 'no benchmark yet' : W1 ? null : `no ${cause} minutes in its files`}; };
  const ids = !hg ? [] : peers || [...new Set((L.loomdays || []).filter((x) => onS.has(x.date) && x.hg === hg && String(x.width) === w && x.run > 0).map((x) => x.loom))];
  const looms = ids.map((l) => { const recs = recsOf(l), o = wfOfL(l); return {l, recs, on: [...new Set(recs.map((x) => x.date))].sort(), weft: brk(o, 'weft'), warp: brk(o, 'warp'), wf: o}; }).filter((x) => x.recs.length).sort((a, b) => a.l - b.l);
  const me = looms.find((x) => x.l === loom) || {l: loom, recs: [], on: [], weft: brk({R: [], dq: 0}, 'weft'), warp: brk({R: [], dq: 0}, 'warp'), wf: {R: [], dq: 0}};
  const D1 = me.wf.R.length ? wfLoomDay({R: me.wf.R, dq: me.wf.dq, A: me.weft.A, b: me.weft.b}) : {rpm: null, sd: null, sdn: 0};
  return {loom, w, hg, T, per, C, bp, days, on, pale: days.filter((d) => !onS.has(d)), wt: on.reduce((a, d) => a + (cut(loom, d) ? 0.5 : cqDayWt(L, d)), 0), recs: me.recs, day, parts: parts(mine.filter((r) => onS.has(r.d))), avg: parts(all), looms, weft: me.weft, warp: me.warp, wfR: me.wf,
    rpm: D1.rpm, sd: D1.sd, sdn: D1.sdn, shifts: loomShifts(L, S, me.recs.filter((x) => !x.only)), why: me.recs.length ? null : !hg ? 'none' : days.length ? 'period' : 'days'};
}
// ---- Its two shifts side by side, on Running only without the first shifts after a new beam (so both rates add up to the loom's own); null with no shift rows
function loomShifts(L, S, recs) {
  if (!S.ok) return null;
  const at = {A: null, B: null};
  for (const x of recs) { const I = cqOf(S, x); if (!I) continue; for (const s of I.slots) { if (s.box || s.su) continue; const k = s.k.slice(-1), o = at[k] || (at[k] = {sh: k, n: 0, run: 0, stop: 0, p: 0, wb: 0, cb: 0});
    o.n++; for (const r of s.rows) { o.run += r[2] || 0; o.stop += r[3] || 0; o.p += r[4] || 0; o.wb += r[9] || 0; o.cb = o.cb == null || !cqNo(r[8]) ? null : o.cb + r[8]; } if (s.beam) o.stop -= s.parts.other + s.parts.warp; } }
  return ['A', 'B'].map((k) => at[k]).filter((o) => o && o.run > 0).map((o) => ({sh: o.sh, n: o.n, eff: 100 * o.run / (o.run + Math.max(0, o.stop)), rpm: o.p / o.run, weft: o.p > 0 ? o.wb / o.p * 1e5 : null, warp: o.p > 0 && o.cb != null ? o.cb / o.p * 1e5 : null, wb: o.wb, cb: o.cb, k: brkK(o.p, o.run + Math.max(0, o.stop)), stop: Math.max(0, o.stop) / 60 / o.n}));
}
// ---- A measure of the loom-days given, on Running only (as the benchmarks): a loom-day of minRun minutes or more, a CFM only over the loom-days with a reading; null under CQ_MIN_H running hours
const LD_M = {eff: 'eff', rpm: 'rpm', erpm: 'erpm', cfm: 'cfm'};
function loomFig(L, recs, m) {
  const MR = cqNo((L.settings || {}).min_run_min) ? L.settings.min_run_min : 60, R = (recs || []).filter((x) => x.run >= MR && (m !== 'cfm' || x.cfm > 0)), G = cqAgg(L, R, 'run');
  return {v: G.A ? G.A[LD_M[m]] : null, rpm: G.A ? G.A.rpm : null, why: G.A ? null : !(recs || []).length ? 'did not run' : !R.length ? (m === 'cfm' ? 'no CFM reading' : `no day over ${MR} run minutes`) : `under ${CQ_MIN_H} running hours left`};
}
// ---- The part of the 24 hours that costs the loom the most hours a day above its quality's average (Running aside) → {k, h (its hours a day), more (above the average)} | null
function loomWorst(o) {
  if (!(o.parts.tot > 0) || !(o.avg.tot > 0)) return null;
  const R = STOP_PARTS.filter((k) => k !== 'run' && k !== 'miss').map((k) => ({k, h: 24 * o.parts.S[k] / o.parts.tot, more: 24 * (o.parts.S[k] / o.parts.tot - o.avg.S[k] / o.avg.tot)})).sort((a, b) => b.more - a.more);
  return R[0].more >= LD_MIN_H ? R[0] : null;
}

// ================================================================ MB chain MB2 (Divyam, 25 Dec 2026): the costing file's READING sheet
// Design claude/2026-12-25_rebuild-spec.md sections 3.B, 3.C and 3.E (docs branch). The sheet names the quality on every loom, shift by shift, with its metres and picks; the daily run
// reads it (pipeline/reading.py) and publishes it in the loom data: L.reading {names: [[name, its saved head group or null]], days: {day: {A: [[loom, name, size, metres, picks]], B}},
// not: {day: why}} for the last 31 days, and L.plant_figs, one row a day, loom and name for each loom-shift whose own reading is missing. No money: every role.
// ---- The plant's figures as loom-day records that never ran: metres, picks and a quality, no minutes, air, breaks or beam. They are added where a TOTAL is told (picks, looms that ran,
// realisation), always marked "plant figure"; nothing that divides by minutes or picks of the loom files takes them. → {rows, sh: Set 'day + shift|loom'}
const PF_MEMO = new WeakMap(), PF_NONE = {rows: [], sh: new Set()};
function plantFigs(L) {
  const R = L && Array.isArray(L.plant_figs) && L.plant_figs.length ? L.plant_figs : null; if (!R) return PF_NONE;   // its picks are always known: a row without them is in no total (pipeline.py), never a 0
  let m = PF_MEMO.get(R);
  if (!m) {
    m = {rows: R.filter((x) => ok(x.picks) && ok(x.fpicks)).map((x) => ({...x, width: String(x.width), hg: x.hg || 'Unassigned', hg0: x.hg0 || x.hg || 'Unassigned', styles: [], plant: true})), sh: new Set()};
    for (const x of m.rows) for (const s of x.sh) m.sh.add(x.date + s + '|' + x.loom);
    PF_MEMO.set(R, m);
  }
  return m;
}
// MB13A: what each head group (its Style-map name) wove on a loom width over DAYS (a Set): 'head group|width' → {fp: fabric picks, the plant's figures of missing readings in them; pf: those figures}; ÷ PICK_LAKH = lakh picks
function rootPicks(L, days) {
  const by = new Map(), at = (x) => { const k = `${x.hg0 || x.hg}|${x.width}`; if (!by.has(k)) by.set(k, {fp: 0, pf: []}); return by.get(k); };
  for (const x of ldAll(L)) if (days.has(x.date)) { const o = at(x); o.fp += x.fpicks || 0; if (x.plant) o.pf.push(x); }
  return by;
}
// Hands the figures to loomQuals, so a loom whose reading is missing is named with the quality it wove; called wherever loom data is made ready (addErpm)
function plantReady(L) { if (L && Array.isArray(L.loomdays)) LQ_PLANT.set(L.loomdays, plantFigs(L).rows); }
// The loom-days and the plant's figures together, for the totals; the same array each time (the memos are by array)
const PF_ALL = new WeakMap();
function ldAll(L) {
  const recs = (L && L.loomdays) || [], F = plantFigs(L).rows; if (!F.length) return recs;
  let a = PF_ALL.get(recs); if (!a || a.F !== F) { a = {F, all: recs.concat(F)}; PF_ALL.set(recs, a); }
  return a.all;
}
// Those of some days and looms, and in words: "loom 1 (Sushi Voile 64)" on one day; "4 loom-days (loom 1)" over more ('' with none)
const pfOf = (L, has, inWidth = () => true) => plantFigs(L).rows.filter((x) => has(x.date) && inWidth(x.width));
function pfWords(F) {
  if (!F.length) return '';
  const looms = [...new Set(F.map((x) => +x.loom))].sort((a, b) => a - b), days = new Set(F.map((x) => x.date)), nm = (l) => `${l} (${[...new Set(F.filter((x) => +x.loom === l).map((x) => x.hg === 'Unassigned' ? 'no head group' : x.hg))].join(' / ')})`;
  const list = `loom${looms.length === 1 ? '' : 's'} ${looms.length > 4 ? `${looms.slice(0, 4).map(nm).join(', ')} +${looms.length - 4} more` : looms.map(nm).join(', ')}`;
  return days.size === 1 ? list : `${new Set(F.map((x) => x.date + '|' + x.loom)).size} loom-days (${list})`;
}

// ---- The sheet itself. → {ok, names: [{name, key, root}], by: Map key → [name indexes], days: Map day → [{sh, loom, i, w, m, pk}], last, not}
const RD_MEMO = new WeakMap(), RD_NONE = {ok: false, names: [], by: new Map(), days: new Map(), last: null, not: {}};
const rdKey = (s) => String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]/g, '');   // letters and digits, as the Style map's lookup
const RD_SHARE = 2 / 3;   // a suggestion needs this share of the loom-shifts behind it
// ---- Round RQ (Divyam, 29 Dec 2026): the sheet's quality loom by loom is NOT used. The loom files alone say which quality a loom wove; where the two differ nothing is shown or suggested.
// Off with it: the looms whose panel and the sheet disagree (rdDiffers: the card on Fix and data issue L24), the production check loom by loom (rdDay: it compares by quality, as before
// MB2), and a costing name's width and suggestion from the sheet (rdName, rdLoomGuess, rdCostGuess on Needs a head group). KEPT: the plant's figure for a loom-shift whose own reading
// is missing (plantFigs, worked by the daily run). The functions stay pure and tested; the screens, the data issues, the brief and the bot ask through rdqDiffers and rdqDay.
const RD_QUAL = false;
const rdqDiffers = (L) => RD_QUAL ? rdDiffers(L) : [];
const rdqDay = (L, d) => RD_QUAL ? rdDay(L, d) : null;
function rdIdx(L) {
  const R = L && L.reading && L.reading.days ? L.reading : null; if (!R) return RD_NONE;
  let o = RD_MEMO.get(R); if (o) return o;
  o = {ok: true, names: R.names.map((n) => ({name: n[0], key: rdKey(n[0]), root: n[1] || null})), by: new Map(), days: new Map(), last: null, not: R.not || {}};
  o.names.forEach((n, i) => { if (!o.by.has(n.key)) o.by.set(n.key, []); o.by.get(n.key).push(i); });
  for (const d of Object.keys(R.days).sort()) { const a = []; for (const sh of ['A', 'B']) for (const r of R.days[d][sh] || []) a.push({sh, loom: r[0], i: r[1], w: String(r[2]), m: r[3], pk: r[4]}); o.days.set(d, a); o.last = d; }
  RD_MEMO.set(R, o);
  return o;
}
// What the loom files say a loom was on in one shift: the record it ran longest there (the day's, on data with no shift rows) → a loom-day record, or null (it did not run)
function rdOwn(L, d, sh, loom) {
  const R = (lqIndex((L && L.loomdays) || []).get(+loom) || []).filter((x) => x.date === d && x.run > 0); if (!R.length) return null;
  const B = L.shifts, at = B && B.days && B.days[d]; if (!at) return R.reduce((a, x) => x.run > a.run ? x : a);
  const S = (at[sh] || []).filter((r) => r[0] === +loom && r[2] > 0).sort((a, b) => b[2] - a[2])[0]; if (!S) return null;
  const [hg, st] = B.q[S[1]];
  return R.find((x) => x.hg === hg && (hg !== 'Unassigned' || (x.styles || []).some((s) => rdKey(s) === rdKey(st)))) || R.find((x) => x.hg === hg) || null;
}
// A head group's name on screen on a width
const rdShown = (L, root, w) => { const n = ((L && L.hg_names) || []).find((x) => x.root === root && String(x.width) === String(w)); if (n) return n.name; const x = ((L && L.loomdays) || []).find((y) => y.hg0 === root && String(y.width) === String(w)); return x ? x.hg : root; };
// A costing name in the sheet: {w (the widths it ran on), looms, days, m (metres), n (loom-shifts)}; null = the sheet does not hold it in these days
function rdName(L, name) {
  const X = rdIdx(L), I = new Set(X.by.get(rdKey(name)) || []); if (!I.size) return null;
  const o = {w: new Set(), looms: new Set(), days: new Set(), m: 0, n: 0};
  for (const [d, rows] of X.days) for (const r of rows) if (I.has(r.i)) { if (r.w) o.w.add(r.w); o.looms.add(r.loom); o.days.add(d); o.m += r.m; o.n++; }
  return o.n ? {w: [...o.w].sort(), looms: [...o.looms].sort((a, b) => a - b), days: [...o.days].sort(), m: o.m, n: o.n} : null;
}
const rdTally = (m, k, r, d, x) => { const o = m.get(k) || {n: 0, m: 0, looms: new Set(), days: new Set(), ...x}; o.n++; o.m += r.m; o.looms.add(r.loom); o.days.add(d); m.set(k, o); };
const rdBest = (m) => [...m.values()].sort((a, b) => b.n - a.n || b.m - a.m).map((o) => ({...o, looms: [...o.looms].sort((a, b) => a - b), days: [...o.days].sort()}));
// ---- C1. The quality of a loom name with no head group: the name the sheet gives its looms in the shifts they ran it, read through that name's own saved answer.
// → {name, root (null = that name is not answered yet either), hg, w, n (loom-shifts), of, looms, days} or null (the sheet says nothing, or no one name on two thirds of them)
function rdLoomGuess(L, style) {
  const X = rdIdx(L), k = rdKey(style), m = new Map(); let of = 0; if (!X.ok || !k) return null;
  for (const [d, rows] of X.days) for (const r of rows) { const x = rdOwn(L, d, r.sh, r.loom); if (!x || x.hg !== 'Unassigned' || !(x.styles || []).some((s) => rdKey(s) === k)) continue; of++; rdTally(m, X.names[r.i].key, r, d, {i: r.i, w: String(x.width)}); }
  const b = rdBest(m)[0]; if (!b || b.n < RD_SHARE * of - 1e-9) return null;
  const nm = X.names[b.i];
  return {name: nm.name, root: nm.root, hg: nm.root ? rdShown(L, nm.root, b.w) : null, w: b.w, n: b.n, of, looms: b.looms, days: b.days};
}
// The head group of a costing name with none: what the looms the sheet puts it on ran by their own files. → {rows: [{root, hg, w, n, m, looms, days}] (most loom-shifts first), of (its
// loom-shifts on a loom with a head group), sure (the first has two thirds of them)}; null = the sheet does not hold the name, or its looms have no head group either
function rdCostGuess(L, name) {
  const X = rdIdx(L), I = new Set(X.by.get(rdKey(name)) || []), m = new Map(); let of = 0; if (!I.size) return null;
  for (const [d, rows] of X.days) for (const r of rows) { if (!I.has(r.i)) continue; const x = rdOwn(L, d, r.sh, r.loom); if (!x || x.hg === 'Unassigned') continue; of++; rdTally(m, (x.hg0 || x.hg) + '|' + x.width, r, d, {root: x.hg0 || x.hg, hg: x.hg, w: String(x.width)}); }
  const rows = rdBest(m); return rows.length ? {rows, of, sure: rows[0].n >= RD_SHARE * of - 1e-9} : null;
}
// ---- C2. The looms whose own name and the sheet disagree on the quality. A loom-day counts when the loom ran, every name on the sheet that wove is answered, and none of them is a quality
// the loom's file shows that day. One day alone is a change of quality booked a day apart, and no disagreement, when the loom's own file shows the sheet's quality on its next running day,
// or showed it on the day before and the two agree again on the next. An override that gives the sheet's quality settles it, as the loom-days carry it.
// → [{loom, w, hg, root0, styles (the panel's), to: {root, hg, name}, days, n (loom-shifts), first, last}], the latest first
function rdDiffers(L) {
  const X = rdIdx(L), out = new Map(), IX = lqIndex((L && L.loomdays) || []), per = new Map(); if (!X.ok) return [];
  for (const [d, rows] of X.days) for (const r of rows) { if (!per.has(r.loom)) per.set(r.loom, new Map()); const m = per.get(r.loom); if (!m.has(d)) m.set(d, []); m.get(d).push(r); }
  for (const [loom, by] of per) {
    const own = new Map(); for (const x of IX.get(loom) || []) if (x.run > 0) { if (!own.has(x.date)) own.set(x.date, []); own.get(x.date).push(x); }
    const ds = [...own.keys()].sort(), at = new Map();   // the loom-days that differ: day → {says, k, …}
    for (const [d, R] of by) {
      const day = own.get(d); if (!day || day.some((x) => x.hg === 'Unassigned') || R.some((r) => !X.names[r.i].root)) continue;
      const w = String(day[0].width), says = new Set(R.map((r) => rdShown(L, X.names[r.i].root, w))); if (day.some((x) => says.has(x.hg))) continue;
      const nm = X.names[R.reduce((a, r) => r.m > a.m ? r : a).i], main = day.reduce((a, x) => x.run > a.run ? x : a);
      at.set(d, {says, day, R, w, nm, main, to: rdShown(L, nm.root, w)});
    }
    const shows = (d, S) => !!d && own.get(d).some((x) => S.has(x.hg));
    for (const [d, o] of at) {
      const i = ds.indexOf(d), prev = ds[i - 1], next = ds[i + 1];
      if (!at.has(prev) && next && !at.has(next) && (shows(next, o.says) || shows(prev, o.says))) continue;
      const k = `${loom}|${o.main.hg}|${o.to}`, z = out.get(k) || {loom, w: o.w, hg: o.main.hg, root0: o.main.hg0 || o.main.hg, styles: new Set(), to: {root: o.nm.root, hg: o.to, name: o.nm.name}, days: [], n: 0};
      for (const x of o.day) for (const s of x.styles || []) z.styles.add(s); z.days.push(d); z.n += o.R.length; out.set(k, z);
    }
  }
  return [...out.values()].map((o) => ({...o, styles: [...o.styles], first: o.days[0], last: o.days[o.days.length - 1]})).sort((a, b) => b.last.localeCompare(a.last) || a.loom - b.loom);
}
// One day of the sheet for the production check: null = not known
function rdDay(L, d) {
  const X = rdIdx(L), R = X.days.get(d); if (!R) return null;
  return {rows: R.map((r) => ({...r, name: X.names[r.i].name, key: X.names[r.i].key, root: X.names[r.i].root, gone: plantFigs(L).sh.has(d + r.sh + '|' + r.loom)}))};
}

// ================================================================ MB chain, MB6 (26 Dec 2026): the new pages' periods, and THE SAVINGS RULE (rebuild spec 1.3 and 1.6)
// ---- A page's or a card's period up to day T. k: '1' (the last day), '7', '14', '30', 'mtd', 'beam', 'quality' or 'dates' (range {from, to}).
// → {k, T, days (old to new), w (as whole days: a day with one shift shut a half, one day on its own whole as everywhere), each: false}
// On the two changeover periods each loom has its own days: {…, each: true, by: Map loom → {loom, days, w, cut (a first day of one shift), hg (since a quality changeover: the one it is on), bp, found (false: on that quality since before the data)}, out: [looms with no day yet]}
const PAGE_PER = ['1', '7', '14', '30', 'mtd', 'beam', 'quality', 'dates'], SAV_IN = 39.37;   // SAV_IN: fabric picks ÷ 39.37 = the picks every cost is divided by
function pagePer(L, T, k, range) {
  const all = [...new Set([...((L && L.complete_days) || []), T])].filter((d) => d && d <= T).sort(), sumW = (ds) => ds.length === 1 ? 1 : ds.reduce((a, d) => a + cqDayWt(L, d), 0);
  if (k !== 'beam' && k !== 'quality') {
    const days = k === 'mtd' ? all.filter((d) => d.slice(0, 7) === T.slice(0, 7)) : k === 'dates' ? all.filter((d) => range && d >= range.from && d <= range.to) : all.slice(-(+k || 14));
    return {k, T, days, w: sumW(days), each: false};
  }
  const by = new Map(), out = [];
  for (const [l, m] of Object.entries((L && L.machine) || {})) {
    if (m.active === false) continue; let o;
    if (k === 'beam') { const p = beamPeriod(L, +l, T); o = {loom: +l, days: p.days, w: p.w, cut: p.cut ? p.cut.day : null, hg: null, bp: p}; }
    else { const C = loomChange(L, +l, T), days = C.hg ? C.days.slice(C.start) : []; o = {loom: +l, days, w: days.reduce((a, d) => a + cqDayWt(L, d), 0), cut: null, hg: C.hg, bp: null, found: C.found, prev: C.prevDay}; }
    if (o.days.length) by.set(+l, o); else out.push(+l);
  }
  const days = [...new Set([...by.values()].flatMap((o) => o.days))].sort();
  return {k, T, days, w: null, each: true, by, out};
}
// Is a change (its last shift: day, sh) of a loom in a period? Since a changeover each loom's own: from the change it is counted from, that one in it, never one before it. → (day, loom, sh) => true | false
function pageChg(L, P) {
  if (!P.each) { const S = new Set(P.days); return (d) => S.has(d); }
  const C = P.k === 'quality' ? (cqShifts(L).changes || []) : [], from = new Map([...P.by].map(([l, o]) => {
    if (o.bp) return [l, o.bp.on ? o.bp.on.day + o.bp.on.sh : o.days[0] + 'A'];
    const c = o.prev ? C.filter((q) => +q.loom === l && q.to === o.hg && q.day >= o.prev && q.day <= o.days[0]).pop() : null; return [l, c ? c.day0 + c.sh0 : o.days[0] + 'A'];   // the shift it went onto its present quality can be on the day before
  }));
  return (d, l, sh) => d <= P.T && from.has(+l) && d + sh >= from.get(+l);
}
// The loom-days of a period that ran (keep: the ones wanted); since a changeover each loom's own, its first day cut to the shift after the beam went on, or on its present quality alone
function pageRecs(L, P, keep = () => true) {
  if (!P.each) { const S = new Set(P.days); return ((L && L.loomdays) || []).filter((x) => S.has(x.date) && x.run > 0 && keep(x)); }
  return [...P.by.values()].flatMap((o) => { if (o.bp) return beamRecs(L, o.bp); const S = new Set(o.days); return (lqIndex(L.loomdays || []).get(o.loom) || []).filter((x) => S.has(x.date) && x.run > 0 && x.hg === o.hg); }).filter(keep);
}
// The 24 hours of each loom-day of a period (stopDays), each loom's own days since a changeover
function pageStops(L, P, inWidth = () => true) {
  if (!P.each) return stopDays(L, P.days, inWidth);
  if (P.k === 'beam') return stopDaysBeam(L, [...P.by.values()].map((o) => o.bp), inWidth);
  const S = new Map([...P.by].map(([l, o]) => [l, new Set(o.days)])); return stopDays(L, P.days, inWidth).filter((r) => S.has(r.l) && S.get(r.l).has(r.d));
}
// The plant's figures of a period (MB2: a loom whose reading is missing wove too): in the picks a saving is divided by, as in every total; never on a day cut to one shift
function pagePlant(L, P, keep = () => true) {
  const S = new Set(P.days); return plantFigs(L).rows.filter((x) => { if (!S.has(x.date) || !keep(x)) return false; if (!P.each) return true; const o = P.by.get(+x.loom); return !!o && o.days.includes(x.date) && x.date !== o.cut && (!o.hg || o.hg === x.hg); });
}
const savPk = (x) => (cqNo(x.fpicks) ? x.fpicks : x.picks || 0) / SAV_IN;
// Every pick the unit made, by day. Kept by the loom data's own array, and worked again when a panna switch changes the loom-days in place (applyPanna, model.js: panna_n)
const SAV_UNIT = new WeakMap();
function savUnitDays(L) { const all = ldAll(L), n = (L && L.panna_n) || 0; let o = SAV_UNIT.get(all); if (!o || o.n !== n) { o = {n, m: new Map()}; for (const x of all) o.m.set(x.date, (o.m.get(x.date) || 0) + savPk(x)); SAV_UNIT.set(all, o); } return o.m; }
// ---- What a saving is divided by, a day: {unit (every pick the unit made, both widths), own (the picks of the width, quality or loom itself), looms (looms that ran), w}, over the same days as the rupees.
// keep: the looms and qualities it is of. Looms that ran = loom-shifts with running minutes, or with the plant's figure (MB2: a loom whose reading is missing wove too, so it is in the picks and in the looms
// alike), ÷ 2 ÷ days; since a changeover each loom counts once, over its own days. No loom-day at all: own and looms are null, a gap, never 0.
function savBase(L, P, keep = () => true) {
  const R = pageRecs(L, P, keep), F = pagePlant(L, P, keep), some = R.length + F.length > 0, sum = (X) => X.reduce((a, x) => a + savPk(x), 0);
  if (P.each) {
    const own = (X) => X.reduce((a, x) => { const o = P.by.get(+x.loom); return o && o.w > 0 ? a + savPk(x) / o.w : a; }, 0);
    return {unit: own(pageRecs(L, P)) + own(pagePlant(L, P)), own: some ? own(R) + own(F) : null, looms: some ? new Set([...R, ...F].map((x) => +x.loom)).size : null, w: null};
  }
  const S = cqShifts(L), U = savUnitDays(L), ran = new Set(), w = P.w || 0;
  for (const x of R) { const I = S.ok ? cqOf(S, x) : null; if (I) { for (const s of I.slots) if (s.rows.some((r) => r[2] > 0)) ran.add(x.loom + '|' + s.k); } else for (const s of ['A', 'B']) if (!cqShutOn(L, x.date).includes(s)) ran.add(x.loom + '|' + x.date + s); }
  for (const x of F) for (const s of x.sh || []) ran.add(x.loom + '|' + x.date + s);
  const lw = P.days.length === 1 ? cqDayWt(L, P.days[0]) || w : w;   // the looms: a day on its own with one shift shut had half the shifts to run in, so a loom that ran the open one is one loom
  return {unit: w > 0 ? P.days.reduce((a, d) => a + (U.get(d) || 0), 0) / w : 0, own: some && w > 0 ? (sum(R) + sum(F)) / w : null, looms: some && w > 0 ? ran.size / 2 / lw : null, w};
}
// The picks a loom made a day, of what savBase counts; no loom, or no pick known: a gap
const savLoomPk = (b) => b && cqNo(b.own) && b.looms > 0 ? b.own / b.looms : null;
// ---- The picks a day behind a page's rows: every one the loom made on the quality, with the plant's figure of a missing reading, over the days a page divides by (a loom's own since a changeover).
// → {loom: Map 'loom|width|quality' → picks a day, qual: Map 'width|quality' → its rows added, short: the picks a day in no row (loom-days under min minutes on a quality the loom ran no other time, for the
// line under the table)}. The rows and short add up to savBase's own.
function pagePicks(L, P, keep = () => true, min = 0) {
  const at = (x) => `${x.loom}|${x.width}|${x.hg}`, made = new Map(), row = new Set(), loom = new Map(), qual = new Map(), F = pagePlant(L, P, keep); let short = 0;
  for (const x of pageRecs(L, P, keep)) { made.set(at(x), (made.get(at(x)) || 0) + savPk(x)); if (x.run >= min) row.add(at(x)); }
  for (const x of F) { made.set(at(x), (made.get(at(x)) || 0) + savPk(x)); row.add(at(x)); }
  for (const [k, v] of made) {
    const i = k.indexOf('|'), w = P.each ? (P.by.get(+k.slice(0, i)) || {}).w : P.w; if (!(w > 0)) continue; const d = v / w;
    if (!row.has(k)) short += d; else { loom.set(k, d); qual.set(k.slice(i + 1), (qual.get(k.slice(i + 1)) || 0) + d); }
  }
  return {loom, qual, short};
}
// The same for a row that is one loom on one quality: over the days it ran it (a first day of one shift is the half day it was, on both sides), so it has no looms to share it. pf: the plant's figures of its
// missing readings, in its picks and its days as in its quality's (MB2), so a quality on one loom reads the same in both tables
function savBaseLoom(L, P, recs, pf = []) {
  const at = new Map([...pf.map((x) => [x.date, 1]), ...recs.map((x) => [x.date, x.only ? 0.5 : 1])]), U = savUnitDays(L), one = !P.each && P.days.length === 1;
  const w = one ? 1 : [...at].reduce((a, [d, f]) => a + (f < 1 ? f : cqDayWt(L, d)), 0);
  return {unit: w > 0 ? [...at].reduce((a, [d, f]) => a + f * (U.get(d) || 0), 0) / w : 0, own: w > 0 ? [...recs, ...pf].reduce((a, x) => a + savPk(x), 0) / w : 0, looms: null, w};
}
// ---- THE SAVINGS RULE: every saving, or loss that could be won back, shows in this order (Divyam, 25 Dec 2026):
// rs = rupees a day for ALL the running looms, large and first (rupee tables sort by it); unit = paise across the unit (÷ every pick the unit made); own = paise on its own picks, none (null) for the whole unit;
// loom = rupees a loom (÷ the looms that ran), none on a row that is one loom. pk, pkLoom: the picks, for all the looms and a loom (the plant's view has no rupees). rs null = no price: every rupee figure is null, a dash.
function savRule(v, b) {
  const R = cqNo(v.rs) ? v.rs : null, K = cqNo(v.pk) ? v.pk : null, p = (n) => R == null || !(n > 0) ? null : 100 * R / n, a = (x) => x == null || !(b.looms > 0) ? null : x / b.looms;
  return {rs: R, unit: p(b.unit), own: b.own < b.unit * (1 - 1e-9) ? p(b.own) : null, loom: a(R), pk: K, pkLoom: a(K)};
}
// ---- A table on the rule. R: one row a loom and quality {l, w, hg, recs (its loom-days, which name the days it ran), pf (the plant's figures of its missing readings), pk (picks lost over them), rs (their rupees; null = no price)}; keep: the width shown.
// → {all, quals, looms}: all = the header; quals = one row a quality, which add up to the header; looms = one row a loom and quality, a day it ran. A gap is worked on each loom and then added, never on
// a quality's average. A row with no price is counted in np (looms with picks lost and no price) and in no rupee; picks lost and no price for any of them = null, never the 0 of a priced loom that lost none.
// cov = the share of the picks lost that the rupees cover (null: none lost), said beside them whenever it is under 1. guess = how much of that price rests on guessed links (Round GL2): {guessed (of the picks
// priced), guess_ld (loom-days)}, from pr, the loom's price on that quality (wfPp: picks, gp, gd).
// pkp (air: MB9): the part of a row's pk that its rs values, when some of its days have no rate; not given = all of it.
// G (MB10): Map row (loom|width|quality) → a group of its own, as the weft yarn: groups = one row a group, which add up to the header as the qualities do; a row not in G is in none.
const pickRs = (pk, pp) => cqNo(pk) && cqNo(pp) ? pk * pp / 100 : null;   // rupees of picks lost (÷ 39.37, as every cost's) at a realisation per woven pick in paise; no price = a gap
function savTable(L, P, R, keep = () => true, G = null) {
  const per = (r) => P.each ? (P.by.get(+r.l) || {}).w || 0 : P.w || 0, add = (X, k) => { const v = X.filter((r) => cqNo(r[k]) && per(r) > 0); return v.length ? v.reduce((a, r) => a + r[k] / per(r), 0) : null; };
  const tot = (X, g) => X.reduce((a, r) => a + g(r), 0), guess = (X) => { const G = X.map((r) => r.pr).filter((q) => q && q.picks > 0), n = tot(G, (q) => q.picks); return {guessed: n > 0 ? tot(G, (q) => q.gp || 0) / n : 0, guess_ld: tot(G, (q) => q.gd || 0)}; };
  const of = (X, f) => {
    const b = savBase(L, P, f), on = X.filter((r) => r.pk > 0 && per(r) > 0), pr = on.filter((r) => cqNo(r.rs)), a = (r) => r.pk / per(r);
    return {rows: X, base: b, np: X.filter((r) => r.pk > 0 && !cqNo(r.rs)).length, cov: on.length ? tot(pr, (r) => (cqNo(r.pkp) ? r.pkp : r.pk) / per(r)) / tot(on, a) : null, guess: guess(pr), ...savRule({rs: on.length && !pr.length ? null : add(X, 'rs'), pk: add(X, 'pk')}, b)};
  };
  const by = new Map(); for (const r of R) { const k = r.w + '|' + r.hg; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  const at = (l, w, hg) => G.get(`${+l}|${w}|${hg}`), grp = G && [...new Set(G.values())].map((k) => ({k, ...of(R.filter((r) => at(r.l, r.w, r.hg) === k), (x) => keep(x) && at(x.loom, x.width, x.hg) === k)}));
  return {all: of(R, keep), groups: grp, quals: [...by.values()].map((X) => ({w: X[0].w, hg: X[0].hg, ...of(X, (x) => String(x.width) === X[0].w && x.hg === X[0].hg)})),
    looms: R.map((r) => { const b = savBaseLoom(L, P, r.recs, r.pf); return {l: r.l, w: r.w, hg: r.hg, row: r, base: b, cov: cqNo(r.pkp) && r.pk > 0 ? (cqNo(r.rs) ? r.pkp : 0) / r.pk : null, guess: guess(cqNo(r.rs) ? [r] : []), ...savRule({rs: cqNo(r.rs) && b.w > 0 ? r.rs / b.w : null, pk: cqNo(r.pk) && b.w > 0 ? r.pk / b.w : null}, b)}; })};
}
// ---- What the four figures that are not breaks lost (Round MB9): one loom-day x against its benchmark b, each on its own, so a good day never hides a bad one (as the picks short of Effective RPM's cards).
// rpm: the picks it would have made more in the minutes it ran; erpm: in its running and stopped minutes; eff (b = the line, %): what the running minutes it was short of the line would have made at its own
// RPM; all in picks ÷ 39.37, double panna in them as in every pick. air: the ft³ it drew over its benchmark (b: ft³ a minute at the RPM it ran). At its benchmark or better: 0, never less.
// null = not known: no benchmark, or a figure missing (a loom that ran with a CFM of 0 has no reading).
// A loom-day's CFM reading: 0 ft³ on a loom that ran is none (as perLoomRows); airPart: with a shift unread, its cfm is over the minutes that have a reading, and its air is those minutes' alone
const airPart = (x) => x.run > 0 && x.air > 0 && x.cfm > 0 && x.air / x.cfm < 0.99 * x.run;
// One loom's own air over days: the days with a reading, one read in part at its cfm over all it ran (as perLoomRows). An average over more looms is the app's one average (agg: air ÷ minutes run), as in the brief
function airRecs(L) { return (L || []).filter((x) => x.run > 0 && x.air > 0).map((x) => airPart(x) ? {...x, air: x.cfm * x.run} : x); }
function offLost(m, x, b) {
  const mp = x.picks || 0, run = x.run || 0, t = run + (x.stop || 0); if (!cqNo(b) || !(b > 0) || !(run > 0)) return null;
  const over = (v) => v > 0.5 ? v : 0;   // half a pick or half a cubic foot is rounding, not a loss
  if (m === 'air') return !cqNo(x.air) || !(x.air > 0) ? null : over(x.air - b * (airPart(x) ? x.air / x.cfm : run));   // no reading: never a loom with none over it; read in part: the minutes read alone
  if (!(mp > 0)) return null; const more = m === 'rpm' ? b * run - mp : m === 'erpm' ? b * t - mp : (b * t / 100 - run) * mp / run;
  return over(more) * (cqNo(x.fpicks) ? x.fpicks : mp) / mp / SAV_IN;
}
// The same for a row (a loom on one quality): its loom-days added. ref(x) → the day's benchmark; rate(x) → the rupees one unit of it is worth that day (air: a ft³; none for picks, whose price is the
// period's own: pickRs), null = no rate for the day. → {pk, pkp (the part the rupees value), rs (null = no rate on any day it lost)}; null when no day of it is known
function offRow(m, recs, ref, rate = null) {
  let pk = 0, pkp = 0, rs = 0, n = 0;
  for (const x of recs) { const v = offLost(m, x, ref(x)); if (v == null) continue; n++; pk += v; const r = rate && v > 0 ? rate(x) : null; if (cqNo(r)) { pkp += v; rs += v * r; } }
  return !n ? null : {pk, pkp: rate ? pkp : null, rs: !rate ? null : pk > 0 && !(pkp > 0) ? null : rs};
}
// Picks lost on one figure over a period, for Ask (Round MB13B), as Floor's tables (frame.js npRows0): each loom on each quality, on the days it ran it at least min_run_min minutes, Running only, each day against
// its quality's benchmark (ref(w, hg)), then added and set over the period's days. m: 'rpm' | 'erpm' | 'eff'. → {v: picks a day, null when no loom can be judged; n: the days in it; looms, left: loom rows in it and not}
function lostOver(L, P, m, ref, keep = () => true) {
  const by = new Map(), days = new Set(); let v = null, looms = 0, left = 0;
  for (const x of pageRecs(L, P, keep)) if (x.run >= MIN_RUN()) { const k = `${x.loom}|${x.width}|${x.hg}`; if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  for (const R of by.values()) {
    const b = R[0].hg && R[0].hg !== 'Unassigned' ? ref(String(R[0].width), R[0].hg) : null, G = cqAgg(L, R, 'run'), r = G.low || !cqNo(b) ? null : offRow(m, G.recs, () => b);
    if (!r) { left++; continue; } looms++; v = (v || 0) + r.pk; for (const x of G.recs) days.add(x.date);
  }
  return {v: v == null || !(P.w > 0) ? null : v / P.w, n: days.size, looms, left};
}
// ---- Floor's second half (Round MB10): what its tables of weft yarn, other stops and beam changes are made of.
// The weft yarn of a row (a loom on one quality; recs and pf, its loom-days): the one most of its picks were woven on, so that the yarns add up to the header. A yarn is told apart by width too, as in What is
// behind it. → {k, name, why (no yarn known: why)}; k 'no' = not known
function yarnOfRow(WL, r) {
  const by = new Map();
  for (const x of [...(r.recs || []), ...(r.pf || [])]) { const y = wfYarn(WL, x), k = y.k ? `${y.k}|${r.w}` : 'no', o = by.get(k) || {k, name: y.k ? y.name : null, why: y.k ? null : y.why, p: 0}; o.p += cqNo(x.picks) ? x.picks : x.fpicks || 0; by.set(k, o); }
  const o = [...by.values()].sort((a, b) => b.p - a.p || (a.k < b.k ? -1 : 1))[0]; return o ? {k: o.k, name: o.name, why: o.why} : {k: 'no', name: null, why: 'no loom-day'};
}
// The hours a day each loom stood on other stops and powered down over a period, out of the same parts as Where the 24 hours went: → [{l, w, hg (the quality it was on last), other, off, all (the two together), n (its days
// with a record)}]. ÷ the period's days, a day with a shift shut a half (since a changeover: ÷ the loom's own); a loom with no record is in no row
function pageLost(L, P, keep = () => true) {
  const by = new Map(), wd = (d, cut) => cut === d ? 0.5 : cqDayWt(L, d), wAll = P.days.length === 1 ? 1 : P.days.reduce((a, d) => a + wd(d), 0);
  for (const r of pageStops(L, P)) {
    const hg = stopQ(L, r) || 'Unassigned'; if (!keep({loom: r.l, width: r.w, hg})) continue;
    const o = by.get(+r.l) || {l: +r.l, w: String(r.w), hg, d: '', other: 0, off: 0, n: 0}; if (r.d > o.d) { o.d = r.d; o.hg = hg; } o.other += r.P.other / 60; o.off += r.P.off / 60; o.n++; by.set(+r.l, o);
  }
  return [...by.values()].map(({d, ...o}) => { const c = P.each ? P.by.get(o.l) : null, w = c ? c.days.reduce((a, x) => a + wd(x, c.cut), 0) : wAll; return w > 0 ? {...o, other: o.other / w, off: o.off / w, all: (o.other + o.off) / w} : null; }).filter(Boolean);
}
// The beams changed in a period (pageChg), the newest first: → {days (with a beam balance file), none (without), rows: [{l, w, hg (the quality on the loom after it), from (the quality before, when it changed too), day, sh (the
// change's last shift), h (hours stood), early, gap (from is null and "the same" cannot be told: 'rows', no shift run before it is held; 'after', none since)}]}. A quality changes with a beam when its last
// shift on the old one and its first on the new one meet the stop
function beamChanges(L, P, keep = () => true) {
  const E = beamEvents(L), H = beamHours(L), has = new Set(H.ok ? H.days : []), days = P.days.filter((d) => has.has(d)), none = P.days.filter((d) => !has.has(d)), inP = pageChg(L, P), rows = [], X = lqIndex((L && L.loomdays) || []), C = cqShifts(L).changes || [], ran = new Map(), B = (L && L.shifts && L.shifts.days) || {};
  for (const d of Object.keys(B).sort()) for (const sh of ['A', 'B']) for (const r of B[d][sh] || []) if (r[2] > 0) { const e = ran.get(+r[0]); if (e) e[1] = d + sh; else ran.set(+r[0], [d + sh, d + sh]); }   // each loom's first and last shift run in the shift rows
  if (E.ok) for (const [n, o] of Object.entries(E.looms)) for (const s of o.stops) {
    if (s.kind !== 'changed' && s.kind !== 'early' || !has.has(s.end.day) || !inP(s.end.day, n, s.end.sh)) continue;
    const a = s.start.day + s.start.sh, z = s.end.day + s.end.sh, c = C.find((q) => +q.loom === +n && q.from !== q.to && q.day0 + q.sh0 <= z && q.day + q.sh >= a), R = (X.get(+n) || []).filter((x) => x.run > 0 && x.date <= s.end.day), last = R.reduce((m, x) => x.date > m ? x.date : m, ''),
      x = R.filter((y) => y.date === last).sort((p, q) => q.run - p.run)[0], w = String(((L.machine || {})[n] || {}).width || (x && x.width) || ''), hg = c ? c.to : x ? x.hg : 'Unassigned', e = ran.get(+n), gap = c ? null : !e || e[0] >= a ? 'rows' : e[1] <= z ? 'after' : null;
    if (keep({loom: +n, width: w, hg})) rows.push({l: +n, w, hg, from: c ? c.from : null, day: s.end.day, sh: s.end.sh, h: cqNo(s.h) ? s.h : null, early: s.kind === 'early', gap});
  }
  return {days, none, rows: rows.sort((p, q) => (q.day + q.sh < p.day + p.sh ? -1 : q.day + q.sh > p.day + p.sh ? 1 : p.l - q.l))};
}
// The compressor over days (X: date → {kwh, rupees}): a day's average over the days with a reading of their own (n of them); a day without one is left out, never 0. Rupees only when each of those days has its rate
function compOver(X, days) {
  const L = (days || []).map((d) => (X || {})[d]).filter((x) => x && cqNo(x.kwh)), n = L.length, avg = (k) => n && L.every((x) => cqNo(x[k])) ? L.reduce((a, x) => a + x[k], 0) / n : null;
  return {n, of: (days || []).length, kwh: avg('kwh'), rs: avg('rupees')};
}
// ---- The smaller figures of the new pages, each one function with a hand-worked test (tests/test_round_mb6.py)
// How much worse than its benchmark a figure is (above 0 is worse): points for efficiency (its line), % of the benchmark for RPM, effective RPM and air, times the benchmark − 1 for weft and warp breaks.
// No figure or no benchmark: null, a gap.
function gapWorse(m, v, b) {
  if (!cqNo(v) || !cqNo(b) || !(b > 0)) return null;
  return m === 'eff' ? b - v : m === 'rpm' || m === 'erpm' ? 100 * (b - v) / b : m === 'weft' || m === 'warp' ? v / b - 1 : 100 * (v - b) / b;
}
const pagePct = (part, all) => cqNo(part) && all > 0 ? 100 * part / all : null;   // % of a whole; no whole = a gap
// The hours a day the looms stood for a beam over a period, a row a loom and quality (a loom that did not run: its last quality). Only the days that have beam balance data, in the hours and in the days they
// are divided by: a day without it is named in none, never counted as 0. → {v (all the looms together; null = no day has the data), days, none, rows: [{l, w, hg, v, of (all its hours a day, 24 with every
// shift read)}]}. The rows of a quality, and of the floor, add up. One day on its own is a whole day, else a day with one shift shut a half, as in every rate of the page.
function pageBeam(L, P, keep = () => true) {
  const H = beamHours(L), has = new Set(H.ok ? H.days : []), days = P.days.filter((d) => has.has(d)), none = P.days.filter((d) => !has.has(d)), one = !P.each && P.days.length === 1;
  const wd = (d, cut) => cut === d ? 0.5 : cqDayWt(L, d), wAll = one ? 1 : days.reduce((a, d) => a + wd(d), 0), by = new Map();
  for (const r of pageStops(L, P)) {
    const hg = stopQ(L, r) || 'Unassigned'; if (!has.has(r.d) || !keep({loom: r.l, width: r.w, hg})) continue;
    const k = `${r.l}|${r.w}|${hg}`, o = by.get(k) || {l: +r.l, w: String(r.w), hg, v: 0, of: 0}; o.v += r.P.beam / 60; o.of += STOP_PARTS.reduce((a, p) => a + r.P[p], 0) / 60; by.set(k, o);
  }
  const rows = [...by.values()].map((o) => { const c = P.each ? P.by.get(o.l) : null, w = c ? c.days.filter((d) => has.has(d)).reduce((a, d) => a + wd(d, c.cut), 0) : wAll; return w > 0 ? {...o, v: o.v / w, of: o.of / w} : null; }).filter(Boolean);
  return {v: days.length && rows.length ? rows.reduce((a, o) => a + o.v, 0) : null, days, none, rows};
}
// The costing days of a period together. at(day) → {v (its folded cost per pick), nf (the picks after folding it is over)} | null. Cost per pick made on the picks made, folded on its own picks, days without a
// figure left out of that figure alone, a day with no picks in the file out of the picks and of the days they are divided by. wt(day): its part of a whole day: over more days a day with one shift shut weighs a
// half in the picks (MB5), money never → {n, half (how many such days), nop (days with no picks in the file), noc and nof (days with no cost, with no folded cost, left out of that figure), cpp, folded, picks (a costing day; null = no day has any)}; no day: null
function pageCost(days, at, wt = () => 1) {
  const mean = (X) => { const w = X.reduce((a, x) => a + x[1], 0); return w > 0 ? X.reduce((a, x) => a + x[0] * x[1], 0) / w : null; }, F = days.map(at).filter((x) => x && cqNo(x.v) && x.nf > 0);
  const K = days.filter((d) => d.picks > 0), M = K.filter((d) => cqNo(d.cpp)), w = K.length === 1 ? 1 : K.reduce((a, d) => a + wt(d.date), 0);
  return !days.length ? null : {n: days.length, nop: days.length - K.length, noc: days.length - M.length, nof: days.length - F.length, half: K.length === 1 ? 0 : K.filter((d) => wt(d.date) < 1).length, cpp: mean(M.map((d) => [d.cpp, d.picks])), folded: mean(F.map((x) => [x.v, x.nf])), picks: w > 0 ? K.reduce((a, d) => a + d.picks, 0) / w : null};
}

// ================================================================ MB chain MB11 (Divyam, 25 Dec 2026; app audit change 12): the qualities
// The looms on each quality on a day: Map 'width|quality' → Set of looms. A loom that wove two that day is on both; one whose reading is missing ran too (the plant's figure: MB2)
function qualLooms(L, d, keep = () => true) {
  const m = new Map(); for (const x of ((L && L.loomdays) || []).filter((r) => r.date === d && r.run > 0).concat(plantFigs(L).rows.filter((r) => r.date === d))) { if (!keep(x)) continue; const k = `${x.width}|${x.hg}`; if (!m.has(k)) m.set(k, new Set()); m.get(k).add(+x.loom); }
  return m;
}
// The same with the looms that have no picks that day (a beam fall, powered down, no reading): one stays on what it wove on its last day with picks, however long ago (loomChange's rule: a day it stood ends no run; one
// that wove two that day is on both), so a loom that only stands never reads as one that left. → {on: Map 'width|quality' → Set of looms, stood: Set of the looms with no picks that day}. One with no picks yet is on none
function qualOn(L, d, keep = () => true) {
  const at = new Map(); for (const x of ((L && L.loomdays) || []).filter((r) => r.date <= d && r.run > 0).concat(plantFigs(L).rows.filter((r) => r.date <= d))) { const o = at.get(+x.loom); if (!o || x.date > o.d) at.set(+x.loom, {d: x.date, X: [x]}); else if (x.date === o.d) o.X.push(x); }
  const on = new Map(), stood = new Set(); for (const [l, o] of at) for (const x of o.X.filter(keep)) { const k = `${x.width}|${x.hg}`; if (!on.has(k)) on.set(k, new Set()); on.get(k).add(l); if (o.d < d) stood.add(l); }
  return {on, stood};
}
// Since when each loom on a quality on a day has been on it (k: 'width|quality'; ds: the plant days held, oldest first; of: qualOn of a day). Back day by day until a day the loom wove others and not this one;
// a day it stood neither ends the stay nor starts it, and is counted. n: the plant days from its first day on it to d, both in
// → {prev (the plant day before), left (its looms that day and not on d), rows: [{l, from, n, first (its first day on it is the first day held: it may have come before), stood (no picks on d)}]}, the newest on it first
function qualStints(L, ds, d, k, of = (x) => qualOn(L, x)) {
  const i = ds.indexOf(d), on = (x) => of(x).on.get(k) || new Set(), prev = i > 0 ? ds[i - 1] : null, T = on(d), open = new Map([...T].map((l) => [l, i]));
  const at = new Map(open); for (let j = i - 1; j >= 0 && open.size; j--) { const {on: m, stood} = of(ds[j]), N = on(ds[j]), any = new Set([...m.values()].flatMap((s) => [...s])); for (const l of [...open.keys()]) { if (stood.has(l)) continue; if (N.has(l)) at.set(l, j); else if (any.has(l)) open.delete(l); } }
  return {prev, left: prev ? [...on(prev)].filter((l) => !T.has(l)).sort((a, b) => a - b) : [], rows: i < 0 ? [] : [...at].map(([l, j]) => ({l, from: ds[j], n: i - j + 1, first: j === 0, stood: of(d).stood.has(l)})).sort((a, b) => a.n - b.n || a.l - b.l)};
}
// Which qualities gained and which lost looms between two days (a: then, b: now; qualOn's looms). A loom that moved is in both rows: gone from one, come to the other.
// → [{k, was, now, ch, came, left (the looms)}], the most gained first; of two alike, the one on more looms now
function loomMoves(a, b) {
  const of = (m, k) => [...(m.get(k) || [])].sort((x, y) => x - y);
  return [...new Set([...b.keys(), ...a.keys()])].map((k) => { const A = of(a, k), B = of(b, k); return {k, was: A.length, now: B.length, ch: B.length - A.length, came: B.filter((l) => !A.includes(l)), left: A.filter((l) => !B.includes(l))}; })
    .sort((x, y) => y.ch - x.ch || y.now - x.now || x.k.localeCompare(y.k));
}
// What part of a sum some rows have, in %: → {part, all, pct, n (their rows with the figure), of (all their rows)}; null where the whole is 0, or where none of theirs has the figure: a gap, never 0%
function partOf(X, f, keep) { const H = X.filter((x) => cqNo(f(x))), K = H.filter(keep), sum = (Y) => Y.reduce((a, x) => a + f(x), 0), all = sum(H), part = sum(K); return all > 0 && K.length ? {part, all, pct: pagePct(part, all), n: K.length, of: X.filter(keep).length} : null; }
// A figure of a loom-day as it adds up over a period: as it is; since a changeover, where looms have more or fewer days, over its loom's own days (its average a day), as savBase and pageBeam have it
const pageADay = (P, f) => !P.each ? f : (x) => { const o = P.by.get(+x.loom), v = f(x); return cqNo(v) && o && o.w > 0 ? v / o.w : null; };
const realShare = (rows, P, keep) => partOf(rows.filter((r) => !r.gap), pageADay(P, (r) => r.real), keep);   // of the realisation of the loom-days with a price
// The metres of one quality in the costing file (of: a day → its row there), of all the metres of the same days
const metreSum = (days, of) => { const L = days.map(of).filter(Boolean), s = (k) => L.reduce((a, h) => a + (h[k] || 0), 0); return L.length ? {n: L.length, tm: s('tm'), dm: s('dm'), nm: s('nm')} : null; };   // its metres over the days it has a row, and those of the day and night shift; null: no such day
const metreShare = (days, is) => partOf(days.flatMap((d) => d.hg || []), (h) => h.tm, is);   // is(row): a row of it, whatever names it has in the file
// A quality's metres of one costing day: the rows under any of its names, added ({tm, dm, nm}; a shift no row has: null); null: no row
function metresOf(d, is) { const R = (d.hg || []).filter(is), s = (k) => { const V = R.map((h) => h[k]).filter(ok); return V.length ? V.reduce((a, v) => a + v, 0) : null; }; return R.length ? {tm: s('tm'), dm: s('dm'), nm: s('nm')} : null; }
// What part of the whole unit one quality had of a period, in %: {ld (loom-days: a loom on two qualities in a day is shared between them; since a changeover the looms, each by the part of its own days it ran), picks, weft, warp (breaks), beam (hours stood for one), air (ft³)},
// each as partOf; null where the whole is 0 or none of its loom-days has the figure: a gap, never 0%. Since a changeover every loom's figures are its average a day (pageADay)
function floorShare(L, P, keep) {
  const R = pageRecs(L, P), F = pagePlant(L, P), n = new Map(), at = (x) => `${x.date}|${x.loom}`; for (const x of [...R, ...F]) n.set(at(x), (n.get(at(x)) || 0) + 1);
  const of = (X, f) => partOf(X, pageADay(P, f), keep), wd = (x) => !P.each ? 1 : P.by.get(+x.loom).cut === x.date ? 0.5 : cqDayWt(L, x.date);
  const B = pageBeam(L, P).rows.map((r) => ({loom: r.l, width: r.w, hg: r.hg, v: r.v}));
  return {ld: of([...R, ...F], (x) => wd(x) / n.get(at(x))), picks: of([...R, ...F], savPk), weft: of(R, (x) => x.weft), warp: of(R, (x) => x.warp), beam: partOf(B, (x) => x.v, keep), air: of(R, (x) => x.air > 0 ? x.air : null)};   // a CFM of 0 is no reading (MB9)
}

// ================================================================ MB chain MB14 (app audit change 38, Divyam, 25 Dec 2026): the faster first load
// The Daily run (db/sync.py, under Node) puts two more parts inside the loom data: `first`, all a page needs to draw its last FIRST_DAYS plant days, with the benchmarks already worked out on every day
// held (cqApply, wfBench), and `older`, the rest. The page draws from the first part, then joins the two into the loom data as it always was (firstJoin) and draws everything from that. Two things are
// proved before the parts are stored: joined, they are the loom data to the last digit; and every figure the first draw shows (firstFigs) is the same worked from the first part as from the whole.
const FIRST_V = 1, FIRST_DAYS = 14, FIRST_OLD = ['trends', 'priority', 'files', 'quality', 'warp_top', 'util7'];   // FIRST_OLD: what no first draw reads
const firstSingle = (L) => (L.benchmarks || []).filter((b) => String(b.width) === '280' && pf(b.width, b.hg) === 1).map((b) => b.hg).sort().join('|');   // the panna switches its air benchmarks stand on
const firstFrom = (L) => { const C = [...new Set([...(L.complete_days || []), L.latest])].filter((d) => d && d <= L.latest).sort().slice(-FIRST_DAYS); return C[0] || null; };
// The last shifts before the first part in which each loom wove, and those it stood in since: a quality changed on the first day of the part is seen as a change (cqShifts)
function firstShifts(L, from) {
  const days = ((L.shifts || {}).days) || {}, slots = Object.keys(days).filter((d) => d < from).sort().reverse().flatMap((d) => ['B', 'A'].filter((s) => days[d][s]).map((s) => [d, s])), left = new Set(slots.flatMap(([d, s]) => days[d][s].map((r) => r[0]))), out = {};
  for (const [d, s] of slots) {
    if (!left.size) break; const R = days[d][s].filter((r) => left.has(r[0])); if (!R.length) continue;
    (out[d] = out[d] || {})[s] = R; for (const r of R) if (r[2] > 0) left.delete(r[0]);
  }
  return out;
}
// L: the loom data as stored. P: the same made ready as the page does it (applyPanna, addErpm: model.js) on a copy, for the benchmarks and the alerts. engine: the stamp of the files that worked them out
function firstSplit(L, P, engine) {
  const from = firstFrom(L); if (!from || !Array.isArray(L.loomdays) || !Array.isArray(L.benchmarks)) return null;
  const now = (x) => x.date >= from, SD = (L.shifts && L.shifts.days) || null, part = (f) => Object.fromEntries(Object.entries(SD || {}).filter(([d]) => f(d))), old = {}, base = {}, stamp = `${L.latest}|${L.generated_at || ''}|${L.loomdays.length}`;
  for (const [k, v] of Object.entries(L)) if (!['loomdays', 'util', 'shifts', 'benchmarks', 'alerts', 'first', 'older'].includes(k)) (FIRST_OLD.includes(k) ? old : base)[k] = v;
  for (const k of ['benchmarks', 'alerts', 'settings', 'power']) if (k in L) old[k] = L[k];
  // the first part is kept on the device: no rupees in it. The settings and the compressor's days without theirs; what the air is worth waits for the older part, as every other rupee
  if (L.settings) base.settings = Object.fromEntries(Object.entries(L.settings).filter(([k]) => !/(^|_)(rs|paise)(_|$)/.test(k)));
  if (L.power && L.power.days) base.power = {...L.power, days: Object.fromEntries(Object.entries(L.power.days).map(([d, p]) => [d, Object.fromEntries(Object.entries(p || {}).filter(([k]) => !/rate|rupees/.test(k)))]))};
  const last = new Map(); for (const x of L.loomdays) if (!now(x) && x.run > 0 && (!last.has(x.loom) || x.date >= last.get(x.loom))) last.set(x.loom, x.date);   // a loom that stands all through the part: the quality it was on
  const list = (cause) => { const B = wfBench(P, P.latest, cause); return {from: B.from, list: B.list}; };
  const bm = P.benchmarks.map((b) => { const o = {...b}; delete o._o; o.runs = Object.fromEntries(Object.entries(b.runs || {}).map(([m, R]) => { const r = {...R, few: true}; delete r.top; delete r.dropped; return [m, r]; })); return o; });
  return {first: {v: FIRST_V, stamp, engine, single: firstSingle(P), from, base, loomdays: L.loomdays.filter(now), lead: L.loomdays.filter((x) => !now(x) && last.get(x.loom) === x.date), util: L.util ? L.util.filter(now) : null, shifts: SD ? {...L.shifts, days: part((d) => d >= from)} : L.shifts || null,
    before: SD ? firstShifts(L, from) : {}, bm, alerts: P.alerts || null, bk: {weft: list('weft'), warp: list('warp')}},
    older: {v: FIRST_V, stamp, rest: old, loomdays: L.loomdays.filter((x) => !now(x)), util: L.util ? L.util.filter((x) => !now(x)) : null, days: part((d) => d < from)}};
}
// The loom data again, from its two parts; null when they are not of one run
function firstJoin(F, O) {
  if (!F || !O || F.v !== FIRST_V || O.v !== FIRST_V || F.stamp !== O.stamp) return null;
  const L = {...F.base, ...O.rest, loomdays: O.loomdays.concat(F.loomdays)};
  if (F.util) L.util = (O.util || []).concat(F.util); if (F.shifts) L.shifts = F.shifts.days ? {...F.shifts, days: {...O.days, ...F.shifts.days}} : F.shifts;
  return L;
}
// The first part as the page's data, until the older days are in. part: what is held; every figure of a day before part.from waits (firstHas)
function firstOpen(F) {
  if (!F || F.v !== FIRST_V || !F.base) return null;
  const L = {...F.base, loomdays: F.lead.concat(F.loomdays), benchmarks: F.bm, _cq: true, part: {from: F.from, bk: F.bk}};
  if (F.alerts) L.alerts = F.alerts; if (F.util) L.util = F.util; if (F.shifts) L.shifts = F.shifts.days ? {...F.shifts, days: {...F.before, ...F.shifts.days}} : F.shifts;
  return L;
}
const firstHas = (L, days) => !L || !L.part || days.every((d) => d >= L.part.from);
// Every figure a first draw stands on, by name: the savings base, the averages, the hours for beams, the looms and their picks, over the last day, 7 and 14 days at each width; the daily figures; each loom-day on
// Running only; each quality's benchmarks; the weft grades; the looms gained. Worked from the whole and from the first part, they must be the same text (firstProof)
function firstFigs(L) {
  const T = L.latest, out = {}, from = firstFrom(L), put = (k, v) => { out[k] = JSON.stringify(v === undefined ? null : v); };
  const ks = {all: () => true, 190: (x) => String(x.width) === '190', 280: (x) => String(x.width) === '280'}, days = pagePer(L, T, '14').days, per = {1: pagePer(L, T, '1'), 7: pagePer(L, T, '7'), 14: pagePer(L, T, '14')};
  const one = (d) => ({k: '1', T: d, days: [d], w: 1, each: false}), fig = (P, f) => [savBase(L, P, f), agg(pageRecs(L, P, f)), pageBeam(L, P, f), pagePlant(L, P, f)].map((x) => x && x.looms instanceof Set ? {...x, looms: x.looms.size} : x);
  for (const [w, f] of Object.entries(ks)) {
    for (const [k, P] of Object.entries(per)) { const M = pagePicks(L, P, f, 60); put(`tiles ${k} ${w}`, fig(P, f)); put(`picks ${k} ${w}`, [[...M.loom], [...M.qual], M.short]); put(`stops ${k} ${w}`, pageStops(L, P, (x) => w === 'all' || String(x) === w).map((r) => [r.l, r.w, r.d, stopQ(L, r), r.P])); }
    for (const d of days) put(`day ${d} ${w}`, fig(one(d), f));
  }
  const S = new Set(days), R = L.loomdays.filter((x) => S.has(x.date) && x.run > 0);
  for (const x of R) put(`loom ${x.loom} ${x.date} ${x.hg}`, [cqRec(L, x), cqOf(cqShifts(L), x)]);
  for (const cause of ['weft', 'warp']) { const B = wfBench(L, T, cause); for (const b of L.benchmarks) put(`${cause} ${b.width} ${b.hg}`, B.of(String(b.width), b.hg)); for (const [k, P] of Object.entries(per)) put(`${cause} lost ${k}`, bkLost(L, T, cqRecs(L, pageRecs(L, P)), cause, P.days).rows); }
  for (const b of L.benchmarks) put(`benchmark ${b.width} ${b.hg}`, Object.entries(b).filter(([k, v]) => k !== '_o' && k !== 'runs' && v !== undefined).sort(([a], [z]) => a < z ? -1 : 1));
  put('grades', wfGrades(L, T).rows.map((r) => [r.l, r.w, r.hg, r.g, r.why])); put('from', from);
  return out;
}
// The two parts, or why there are none: {first, older} | {why}. ready(L): applyPanna and addErpm on it. Read again from their text, as the page will read them
function firstProof(L, engine, ready) {
  const copy = (x) => JSON.parse(JSON.stringify(x)), sort = (x) => Array.isArray(x) ? x.map(sort) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sort(x[k])])) : x, raw = {...L}; delete raw.first; delete raw.older;
  const whole = copy(raw); ready(whole); const X = firstSplit(raw, whole, engine); if (!X) return {why: 'no loom-days or no benchmarks to split'};
  const F = copy(X.first), J = firstJoin(F, copy(X.older)); if (JSON.stringify(sort(J)) !== JSON.stringify(sort(raw))) return {why: 'the two parts do not add up to the loom data'};
  const part = firstOpen(copy(X.first)); ready(part); const a = firstFigs(whole), b = firstFigs(part), off = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]);
  return off.length ? {why: `${off.length} figures of the first part differ: ${off.slice(0, 5).join('; ')}`, off} : {first: X.first, older: X.older, n: Object.keys(a).length};
}
