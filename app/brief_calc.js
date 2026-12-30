// W2 Looms · app/brief_calc.js — The Daily Brief (Round D1, Divyam 29 Nov 2026; design 2026-11-29_daily-brief-design.md).
// Pure functions, no DOM and no page state, loaded by the app (after fabric_calc.js) and under Node by pipeline/brief_pack.py.
// One place works out every figure the brief can state, so the brief pack, the figure check and the screens cannot drift:
//   - the tile glue the screens used to keep to themselves (kpiSet, fxRunning, fxComp, fxFoldBase, fxBreakEven) now calls
//     the bc* helpers here;
//   - bcPack(inp) builds the pack: each figure's day-by-day parts at every level (floor, width, quality, loom), the costing
//     days on Actual, the priced loom-day rows for money over any window, the events, the data checks, the scan's candidates;
//   - bcFig(P, fig, lv, from, to) works one figure over any window the app's way (per-pick figures and ratios Σ ÷ Σ, amounts
//     the mean of the days with a figure, money at each quality's own folding % for that window, as the screens' period rule);
//   - bcStat(P, claim) gives a claim's value; bcCheck(P, brief) re-works every claim of a brief and names each failure.
// Costs on Actual always (the brief has no Plant file · Actual switch). A day with no figure is left out and counted,
// never 0. One of the classic scripts index.html loads in order; they share one scope (no modules, no build step).
'use strict';

const BC_V = 1;                 // the pack's layout version
const BC_MIN_PTS = 3;           // no trend is claimed on fewer than 3 days with a figure
const BC_MIN_SLOPE = 5;         // no slope on fewer than 5
const BC_CANDS = 150;           // candidates kept in the pack
const bcOk = (x) => typeof x === 'number' && isFinite(x);
const bcAdd = (d, k) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); };

// ================================================================ 1. The screens' tile glue, as pure functions
// kpiSet's figures (Actions tiles) from the loom-days of the days asked (already cut to the width shown, run > 0), the
// powered-down minutes of the same days and the number of days: the picks and Total CFM a day, the rest run-weighted (agg).
// pf (MB2): the plant's figures of the same days (calc.js plantFigs): their picks are in the total, and in nothing else.
function bcKpi(L, offMin, n, pf = []) {
  const A = agg(L); if (!A) return null;
  return {picks_l: (A.fpicks + pf.reduce((a, x) => a + (x.fpicks || 0), 0)) / PICK_LAKH / n, eff: A.eff, rpm: A.rpm, apk: A.apk, cfm: A.cfm, floor_cfm: A.air / 1440 / n, air: A.air / n, off_h: offMin / 60 / n,
    weft_rate: A.weftRate, weft_d: brkPd(A.weftRate, A.weftK), weft: ok(A.weft) ? A.weft / n : null, weft_h: L.some((x) => ok(x.weft_min)) ? L.reduce((a, x) => a + (ok(x.weft_min) ? x.weft_min : 0), 0) / 60 / n : null};   // CQ3
}
// The looms that ran each day for the loom cost basis (run minutes > 0, both widths): each loom's air (CFM × run minutes,
// ft³; null with no CFM reading) and picks (fabric picks ÷ 39.37). A day the loom data holds with no loom running is [].
// MB2: pass ldAll(L): a loom whose reading is missing ran too, by the costing file (plant: its picks, and no air known).
function bcRunning(loomdays) {
  const r = {};
  for (const x of loomdays || []) { if (!r[x.date]) r[x.date] = []; if (x.run > 0 || x.plant) r[x.date].push({loom: x.loom, width: String(x.width), hg: x.hg, hg0: x.hg0, air: bcOk(x.cfm) && x.cfm > 0 ? x.cfm * x.run : null, picks: bcOk(x.fpicks) ? x.fpicks / FC_PICKS_PER_INCH : 0, ...(x.plant ? {plant: true} : {})}); }
  return r;
}
// The compressor's rupees on each day that has a reading (power.json), never borrowed.
function bcComp(power) { const P = (power && power.days) || {}, o = {}; for (const [d, p] of Object.entries(P)) if (p && bcOk(p.rupees)) o[d] = p.rupees; return o; }
// The folding figures: foldDays over the costing days (one set on both bases), each day's cut piece picks and floor PICK
// (fold), and the costing picks of each day.
function bcFoldBase(days, bq, early) {
  const reg = (bq && bq.reg) || [], regDays = ((bq && bq.days) || []).filter((d) => d.reg).map((d) => d.date);
  const fd = foldDays(days, reg, regDays, null, early), fold = {}, picks = {};
  for (const x of fd) { const cd = days.find((d) => d.date === x.date); if (!x.why && cd && cd.metres > 0) fold[x.date] = {C: x.C, w: cd.picks * 1e5 / cd.metres}; }
  for (const d of days) if (bcOk(d.picks)) picks[d.date] = d.picks * 1e5;
  return {fd, fold, picks};
}
// Break-even per loom on one day: the loom cost basis's pool (OPEX + cut piece loss; Round E2: net B grade left it) on the costing day given
// ÷ the looms that ran (any run time; MB2: with ldAll's rows, one whose reading is missing too). No costing day = a gap.
function bcBeDay(cd, loomdays, date) {
  const running = new Set((loomdays || []).filter((x) => x.date === date && (x.run > 0 || x.plant)).map((x) => x.loom)).size;
  const C = cd ? fcBeCost(cd) : null, cost = C ? C.total : null;
  return {cd, C, running, cost, be: fcBreakEven(cost, running)};
}
// The saved target rows (0001 targets) as the app's applyState keeps them before the names are shown: CFM / RPM rows by
// width|head group, and the 280 cm head groups switched to single panna. (loader.js hgAliasSaved then shows them by name.)
function bcTgRaw(rows) {
  const TG = {}, single = new Set();
  for (const v of rows || []) {
    if (!v || !v.width || !v.hg) continue;
    const id = String(v.id || '');
    if (id.startsWith('power__') || id.startsWith('compsp__')) continue;
    if (id.startsWith('panna__')) single.add(v.hg); else TG[String(v.width) + '|' + v.hg] = v;
  }
  return {TG, single};
}

// ================================================================ 2. Figures and levels
// Each figure: name (the app's word), unit, dp (shown decimals), side (loom, cost, money), how a window is worked (agg:
// 'ratio' Σ ÷ Σ, 'mean' the mean a day of the days with a figure, 'last' the figure as at the window's last day), good
// (+1 higher is better, −1 lower, 0 neither), add (can be shared or totalled), levels it exists on.
const BC_ALL = ['floor', 'width', 'quality', 'loom'], BC_FW = ['floor', 'width'];
// B chain WT (21 Dec 2026; warp type design section 6): the warp levels, a warp type ('wt|sized', 'wt|unknown' = Not known)
// and a warp yarn ('wy|<yarn key>'), carry the loom-side figures that make sense on a warp; no money figure (Call 3)
const BC_WT = ['warptype', 'warpyarn'];
const BC_LDU = 'a loom a day';
const BC_FIGS = {
  picks: {name: 'Picks', unit: 'lakh a day', dp: 2, side: 'loom', agg: 'mean', good: 1, add: true, lv: BC_ALL.concat(BC_WT)},
  eff: {name: 'Efficiency', unit: '%', dp: 1, side: 'loom', agg: 'ratio', good: 1, lv: BC_ALL.concat(BC_WT)},
  rpm: {name: 'Speed while running', unit: 'RPM', dp: 0, side: 'loom', agg: 'ratio', good: 1, lv: BC_ALL},
  erpm: {name: 'Effective RPM', unit: 'RPM', dp: 0, side: 'loom', agg: 'ratio', good: 1, lv: BC_ALL.concat(BC_WT)},
  erpm_gap_t: {name: 'Effective RPM gap to target', unit: '% of target (− = under)', dp: 1, side: 'loom', agg: 'ratio', good: 1, lv: BC_ALL},
  erpm_gap_b: {name: 'Effective RPM gap to benchmark', unit: '% of benchmark (− = under)', dp: 1, side: 'loom', agg: 'ratio', good: 1, lv: BC_ALL},
  // BM chain BM1 (22 Dec 2026): the reference each gap is measured against, on the gap's own loom-days (er_rm ÷ er_m, bm_rm ÷
  // bm_m), so a gap can be told with both its numbers; noscan: a reference moving is not a finding of the scan
  erpm_t: {name: 'Target effective RPM', unit: 'RPM', dp: 0, side: 'loom', agg: 'ratio', good: 0, noscan: true, lv: BC_ALL},
  erpm_b: {name: 'Benchmark effective RPM', unit: 'RPM', dp: 0, side: 'loom', agg: 'ratio', good: 0, noscan: true, lv: BC_ALL},
  cfm: {name: 'Average CFM per loom', unit: 'CFM', dp: 1, side: 'loom', agg: 'ratio', good: -1, lv: BC_ALL},
  air_cfm: {name: 'Total CFM consumption', unit: 'CFM', dp: 0, side: 'loom', agg: 'mean', good: -1, add: true, notot: true, lv: BC_ALL},
  apk: {name: 'Air per 1,000 picks', unit: 'ft³', dp: 1, side: 'loom', agg: 'ratio', good: -1, lv: BC_ALL},
  main: {name: 'Main pressure', unit: 'kgf/cm²', dp: 2, side: 'loom', agg: 'ratio', good: -1, lv: BC_ALL},
  floor_p: {name: 'Floor pressure', unit: 'kgf/cm²', dp: 2, side: 'loom', agg: 'mean', good: -1, lv: ['floor']},
  warp: {name: 'Warp breaks', unit: 'a day', dp: 0, side: 'loom', agg: 'mean', good: -1, add: true, lv: BC_ALL.concat(BC_WT)},
  warp_rate: {name: 'Warp break rate', unit: 'per 100k machine picks', dp: 2, side: 'loom', agg: 'ratio', good: -1, lv: BC_ALL.concat(BC_WT)},
  // Divyam, 30 Dec 2026 (evening): breaks are told a loom a day (24 hours of a loom, run plus stopped: calc.js brkK), with their number and the rate small behind it. The rate
  // per 100k machine picks stays the figure the scan judges (a fast loom breaks more a day for weaving more), and is never told. noscan: bcScanAll finds on the rate and tells on these
  warp_ld: {name: 'Warp breaks a loom a day', unit: BC_LDU, dp: 1, side: 'loom', agg: 'ratio', good: -1, noscan: true, lv: BC_ALL.concat(BC_WT)},
  warp_ldro: {name: 'Warp breaks a loom a day, Running only', unit: BC_LDU, dp: 1, side: 'loom', agg: 'ratio', good: -1, ro: true, noscan: true, lv: ['quality', 'loom']},
  weft_ld: {name: 'Weft breaks a loom a day', unit: BC_LDU, dp: 1, side: 'loom', agg: 'ratio', good: -1, noscan: true, lv: BC_ALL},
  weft_ldro: {name: 'Weft breaks a loom a day, Running only', unit: BC_LDU, dp: 1, side: 'loom', agg: 'ratio', good: -1, ro: true, noscan: true, lv: ['quality', 'loom']},
  // CQ chain CQ2 (23 Dec 2026; clean quality plan section 2): a quality or a loom on Running only (calc.js cqRec): changeover shifts, the minutes stood for a
  // beam and shifts the plant was shut taken out. No figure under CQ_MIN_H running hours. The scan reads these at the two levels in place of their As run twins (BC_RO)
  eff_ro: {name: 'Efficiency, Running only', unit: '%', dp: 1, side: 'loom', agg: 'ratio', good: 1, ro: true, lv: ['quality', 'loom']},
  rpm_ro: {name: 'Speed, Running only', unit: 'RPM', dp: 0, side: 'loom', agg: 'ratio', good: 1, ro: true, lv: ['quality', 'loom']},
  erpm_ro: {name: 'Effective RPM, Running only', unit: 'RPM', dp: 0, side: 'loom', agg: 'ratio', good: 1, ro: true, lv: ['quality', 'loom']},
  cfm_ro: {name: 'Average CFM per loom, Running only', unit: 'CFM', dp: 1, side: 'loom', agg: 'ratio', good: -1, ro: true, lv: ['quality', 'loom']},
  apk_ro: {name: 'Air per 1,000 picks, Running only', unit: 'ft³', dp: 1, side: 'loom', agg: 'ratio', good: -1, ro: true, lv: ['quality', 'loom']},
  warp_ro: {name: 'Warp break rate, Running only', unit: 'per 100k machine picks', dp: 2, side: 'loom', agg: 'ratio', good: -1, ro: true, lv: ['quality', 'loom']},
  weft_ro: {name: 'Weft break rate, Running only', unit: 'per 100k machine picks', dp: 2, side: 'loom', agg: 'ratio', good: -1, ro: true, lv: ['quality', 'loom']},
  // CQ chain CQ3 (23 Dec 2026; clean quality plan section 4): weft breaks, as warp's; the hours looms stood on them; and the grades (calc.js wfGrades) over the 14 days
  // to the window's last day: times the benchmark, and the picks every loom over it lost (WD2: weft's and warp's each alone; a loom's own a day it ran, a level's over the 14 days). noscan: they have their own rule in bcScan
  weft: {name: 'Weft breaks', unit: 'a day', dp: 0, side: 'loom', agg: 'mean', good: -1, add: true, noscan: true, lv: BC_ALL},
  weft_rate: {name: 'Weft break rate', unit: 'per 100k machine picks', dp: 2, side: 'loom', agg: 'ratio', good: -1, lv: BC_ALL},
  weft_h: {name: 'Hours stopped on weft breaks', unit: 'loom-h a day', dp: 1, side: 'loom', agg: 'mean', good: -1, add: true, lv: BC_ALL},
  weft_x: {name: 'Weft breaks against the benchmark', unit: BK_TB, dp: 2, side: 'loom', agg: 'last', good: -1, noscan: true, wf: true, lv: ['quality', 'loom']},
  weft_gain: {name: 'Picks lost to weft breaks above the benchmark', unit: 'lakh a day', dp: 3, side: 'loom', agg: 'last', good: -1, noscan: true, wf: true, lv: BC_ALL},
  warp_lost: {name: 'Picks lost to warp breaks above the benchmark', unit: 'lakh a day', dp: 3, side: 'loom', agg: 'last', good: -1, noscan: true, wf: true, lv: BC_ALL},
  // CQ chain CQ4 (23 Dec 2026; clean quality plan sections 9, 10 and 13.4): the compressor against what its base load and the floor's air explain (calc.js cpDays), and
  // the pressure the looms saw (linePress). noscan: comp_air rises on a low-air day with nothing wrong; a step of the base load has its own rule in bcScan
  comp_kwh: {name: 'Compressor kWh', unit: 'kWh a day', dp: 0, side: 'cost', agg: 'mean', good: -1, comp: true, lv: ['floor']},
  comp_air: {name: 'Compressor energy per air', unit: 'kWh per 1,000 ft³', dp: 2, side: 'cost', agg: 'ratio', good: -1, comp: true, noscan: true, lv: ['floor']},
  comp_base: {name: 'Compressor base load', unit: 'kWh a day', dp: 0, side: 'cost', agg: 'last', good: -1, comp: true, noscan: true, lv: ['floor']},
  comp_over: {name: 'Compressor kWh over expected', unit: 'kWh a day', dp: 0, side: 'cost', agg: 'mean', good: -1, comp: true, lv: ['floor']},
  comp_over_rs: {name: 'Compressor cost over expected', unit: '₹ a day', dp: 0, side: 'cost', agg: 'mean', good: -1, comp: true, noscan: true, lv: ['floor']},
  comp_rise: {name: 'Compressor kWh over the base load before it rose', unit: 'kWh a day', dp: 0, side: 'cost', agg: 'mean', good: -1, comp: true, noscan: true, add: true, noshare: true, lv: ['floor']},
  comp_rise_rs: {name: 'Cost of the base load\'s rise', unit: '₹ a day', dp: 0, side: 'cost', agg: 'mean', good: -1, comp: true, noscan: true, add: true, noshare: true, lv: ['floor']},
  line_p: {name: 'Highest main pressure, last shift of the day', unit: 'kgf/cm²', dp: 2, side: 'loom', agg: 'last', good: -1, press: true, noscan: true, lv: ['floor']},
  line_n: {name: 'Looms within 0.1 of that pressure', unit: 'looms', dp: 0, side: 'loom', agg: 'last', good: 0, press: true, noscan: true, lv: ['floor']},
  // CQ2: the hours looms stood in the shifts of a quality change (calc.js cqShifts), on the day the change ended; 0 is a true zero
  chg_h: {name: 'Hours standing for changeovers', unit: 'loom-h a day', dp: 1, side: 'loom', agg: 'mean', good: -1, add: true, lv: ['floor', 'width', 'loom']},
  off_h: {name: 'Powered down', unit: 'loom-h a day', dp: 1, side: 'loom', agg: 'mean', good: -1, add: true, lv: ['floor', 'width', 'loom']},
  // WD chain WD3 (24 Dec 2026; claude/2026-12-24_weft-drilldowns-and-loom-dashboard-plan.md section 6): Stops → Trend's hours, a loom a day, in the parts of Where the 24 hours went
  // (calc.js stopTrend). hl: from P.hrs. noscan, and in no series: a loom's or a quality's weft is told by its grade and warp by its rate, and the floor's hours by weft_h and off_h
  weft_hl: {name: 'Hours lost to weft, a loom a day', unit: 'h a loom a day', dp: 1, side: 'loom', agg: 'mean', good: -1, noscan: true, hl: 'weft', lv: ['quality', 'loom']},
  warp_hl: {name: 'Hours lost to warp, a loom a day', unit: 'h a loom a day', dp: 1, side: 'loom', agg: 'mean', good: -1, noscan: true, hl: 'warp', lv: ['quality', 'loom']},
  off_hl: {name: 'Hours powered down, a loom a day', unit: 'h a loom a day', dp: 1, side: 'loom', agg: 'mean', good: -1, noscan: true, hl: 'off', lv: ['quality', 'loom']},
  lost_h: {name: 'Hours lost (stopped + powered down)', unit: 'loom-h a day', dp: 1, side: 'loom', agg: 'mean', good: -1, add: true, lv: ['floor', 'width', 'loom']},
  // BM chain BM2 (22 Dec 2026; beam balance design section 8): the beams, by the screens' own rules (beamHours, beamEvents, beamNow in
  // calc.js). No figure on a day with no beam balance data (never 0); 0 is a true zero. eff_nb is not scanned (eff's own twin) and
  // beam_due is known for the latest day only
  beam_h: {name: 'Hours standing for beam changes', unit: 'loom-h a day', dp: 1, side: 'loom', agg: 'mean', good: -1, add: true, beam: true, lv: ['floor', 'width', 'loom']},
  beam_chg: {name: 'Beam changes', unit: 'changes a day', dp: 1, side: 'loom', agg: 'mean', good: 0, add: true, beam: true, lv: ['floor', 'width', 'loom']},
  beam_open: {name: 'Looms in a beam fall at the close', unit: 'looms', dp: 0, side: 'loom', agg: 'last', good: -1, beam: true, lv: BC_FW},
  beam_due: {name: 'Beams due within a day', unit: 'beams', dp: 0, side: 'loom', agg: 'last', good: 0, noscan: true, beam: true, lv: BC_FW},
  eff_nb: {name: 'Efficiency without beam changes', unit: '%', dp: 1, side: 'loom', agg: 'ratio', good: 1, noscan: true, beam: true, lv: ['floor', 'width', 'loom']},
  // BM chain BM4 (22 Dec 2026; beam balance design 5.7 and 8): the rupees of it, by the Realisation tab's own rule (beamLossRows, fcStandLoss); 0 is a true
  // zero, a day whose stops are not priced has none
  beam_rs: {name: 'Realisation lost to beam stops', unit: '₹ a day', dp: 0, side: 'money', agg: 'mean', good: -1, add: true, beam: true, lv: BC_ALL},
  weft_rs: {name: 'Realisation of the picks lost to weft breaks above the benchmark', unit: '₹ a day', dp: 0, side: 'money', agg: 'last', good: -1, noscan: true, wf: true, lv: BC_ALL},   // CQ3
  looms: {name: 'Looms running', unit: 'looms', dp: 0, side: 'loom', agg: 'mean', good: 0, add: true, lv: BC_FW.concat(['quality'], BC_WT)},
  cpp: {name: 'Cost per pick made', unit: 'paise', dp: 2, side: 'cost', agg: 'ratio', good: -1, lv: ['floor']},
  fcpp: {name: 'Folded cost per pick', unit: 'paise', dp: 2, side: 'cost', agg: 'ratio', good: -1, lv: ['floor']},
  // MB1 (Divyam, 25 Dec 2026; app audit change 4): the Total cost tile of Costing: every line of the statement, its B grade line and the cut piece loss, as in cost per pick
  cost_rs: {name: 'Total cost (with B grade and cut piece loss)', unit: '₹ a day', dp: 0, side: 'cost', agg: 'mean', good: -1, lv: ['floor']},
  bgrade_rs: {name: 'B grade loss', unit: '₹ a day', dp: 0, side: 'cost', agg: 'mean', good: -1, lv: ['floor']},
  cut_rs: {name: 'Cut piece loss', unit: '₹ a day', dp: 0, side: 'cost', agg: 'mean', good: -1, lv: ['floor']},
  prod_m: {name: 'Production', unit: 'metres a day', dp: 0, side: 'cost', agg: 'mean', good: 1, lv: ['floor']},
  // CQF (Divyam, 23 Dec 2026, spec 13.1): one day's own shortage is timing (folding lags the looms): kept for the bot and the screens,
  // never a finding or a cause (noscan; bcCheck refuses it)
  fold_s: {name: 'Folding shortage (the day\'s own)', unit: '%', dp: 1, side: 'cost', agg: 'ratio', good: -1, noscan: true, lv: ['floor']},
  // CQF: how far folding is behind, in days of production (foldBehind, calc.js: its 30 costing days end on the window's last day): its own rule in bcScan
  fold_behind: {name: 'Folding behind', unit: 'days of production', dp: 1, side: 'cost', agg: 'last', good: -1, noscan: true, lv: ['floor']},
  fold_mtd: {name: 'Folding shortage, month to date', unit: '%', dp: 1, side: 'cost', agg: 'last', good: -1, lv: ['floor']},
  // MB3 (Divyam, 25 Dec 2026; rebuild spec 3.F): the plant's folding % over 45 costing days to the held day (fcShortQ), at which realisation and profit take each quality's own; noscan: it is a rule at work, no finding
  fold_used: {name: 'Folding % at the held day (the plant\'s)', unit: '%', dp: 1, side: 'cost', agg: 'last', good: -1, noscan: true, lv: ['floor']},
  sale: {name: 'Sale value at prevailing rate', unit: '₹ a day', dp: 0, side: 'money', agg: 'mean', good: 1, add: true, lv: BC_ALL},
  real: {name: 'Realisation', unit: '₹ a day', dp: 0, side: 'money', agg: 'mean', good: 1, add: true, lv: BC_ALL},
  real_fp: {name: 'Realisation per folded pick', unit: 'paise per folded pick', dp: 2, side: 'money', agg: 'ratio', good: 1, lv: BC_ALL},
  profit: {name: 'Profit (loom cost)', unit: '₹ a day', dp: 0, side: 'money', agg: 'mean', good: 1, add: true, noshare: true, lv: BC_ALL},
  profit_fp: {name: 'Profit (loom cost) per folded pick', unit: 'paise per folded pick', dp: 2, side: 'money', agg: 'ratio', good: 1, lv: BC_ALL},
  cost_fp: {name: 'Cost per folded pick (loom cost)', unit: 'paise per folded pick', dp: 2, side: 'money', agg: 'ratio', good: -1, lv: BC_ALL},
  // WD chain LD (24 Dec 2026; claude/2026-12-24_weft-drilldowns-and-loom-dashboard-plan.md section 8a): every loom-day's loom cost ÷ its A-grade folded picks, priced or not, as Folded cost
  // per pick by quality and the loom dashboard's Cost per pick (fcFoldByQuality, fcLoomFold). noscan: cost_fp, on the priced loom-days, is the one scanned
  cost_lf: {name: 'Loom cost per folded pick, every loom-day', unit: 'paise per folded pick', dp: 2, side: 'money', agg: 'ratio', good: -1, noscan: true, lv: ['quality', 'loom']},
  real_ld: {name: 'Realisation a loom a day', unit: '₹ a loom a day', dp: 0, side: 'money', agg: 'ratio', good: 1, lv: BC_ALL},
  profit_ld: {name: 'Profit (loom cost) a loom a day', unit: '₹ a loom a day', dp: 0, side: 'money', agg: 'ratio', good: 1, lv: BC_ALL},
  // CQ4 (plan sections 2 and 5): the profit a loom a day with every loom-day at its benchmark or target effective RPM (the loom cost held), as the Quality grid's
  // Profit column; and the realisation gap to the benchmark, with its three parts (calc.js gapParts), which add to it
  profit_ld_b: {name: 'Profit (loom cost) a loom a day at the benchmark', unit: '₹ a loom a day', dp: 0, side: 'money', agg: 'ratio', good: 0, noscan: true, lv: ['quality']},
  profit_ld_t: {name: 'Profit (loom cost) a loom a day at the target', unit: '₹ a loom a day', dp: 0, side: 'money', agg: 'ratio', good: 0, noscan: true, lv: ['quality']},
  gap_rs: {name: 'Realisation gap to the benchmark', unit: '₹ a day', dp: 0, side: 'money', agg: 'mean', good: 1, add: true, noshare: true, noscan: true, lv: ['quality']},
  gap_run: {name: 'Realisation gap from running', unit: '₹ a day', dp: 0, side: 'money', agg: 'mean', good: 1, add: true, noshare: true, noscan: true, gs: true, lv: ['quality']},
  gap_beam: {name: 'Realisation gap from beam stops', unit: '₹ a day', dp: 0, side: 'money', agg: 'mean', good: 1, add: true, noshare: true, noscan: true, gs: true, lv: ['quality']},
  gap_chg: {name: 'Realisation gap from changeover shifts', unit: '₹ a day', dp: 0, side: 'money', agg: 'mean', good: 1, add: true, noshare: true, noscan: true, gs: true, lv: ['quality']},
  // MB4 (Divyam, 25 Dec 2026; app audit changes 25, 26 and 32): what a loom-day earns (realisation less the costs that stop with the loom: fcEarns); how far the price now is above the price a quality needs
  // (fcPriceNeed: Price to break even, and Never below), a share of the price now, as no pack and no tool result holds a rate or a price; and the month at this pace (monthPace: the month so far + the last 7
  // plant days' average × the days left; a pace, never a forecast). noscan, and ask: worked when asked, in no series
  earns_ld: {name: 'Earns a loom a day', unit: '₹ a loom a day', dp: 0, side: 'money', agg: 'ratio', good: 1, noscan: true, ask: true, lv: ['quality', 'loom']},
  price_room: {name: 'Price now above the price to break even', unit: '% of the price now (− = short)', dp: 1, side: 'money', agg: 'ratio', good: 1, noscan: true, ask: true, lv: ['quality']},
  price_floor: {name: 'Price now above its Never below price', unit: '% of the price now (− = short)', dp: 1, side: 'money', agg: 'ratio', good: 1, noscan: true, ask: true, lv: ['quality']},
  sale_pace: {name: 'Sale value, the month at this pace', unit: '₹ for the month at this pace', dp: 0, side: 'money', agg: 'last', good: 1, noscan: true, ask: true, pace: 'sale', lv: BC_FW},
  real_pace: {name: 'Realisation, the month at this pace', unit: '₹ for the month at this pace', dp: 0, side: 'money', agg: 'last', good: 1, noscan: true, ask: true, pace: 'real', lv: BC_FW},
  profit_pace: {name: 'Profit (loom cost), the month at this pace', unit: '₹ for the month at this pace', dp: 0, side: 'money', agg: 'last', good: 1, noscan: true, ask: true, pace: 'profit', lv: BC_FW},
  cost_pace: {name: 'Total cost, the month at this pace', unit: '₹ for the month at this pace', dp: 0, side: 'cost', agg: 'last', good: -1, noscan: true, ask: true, pace: 'cost', lv: ['floor']},
  cpp_pace: {name: 'Cost per pick made, the month at this pace', unit: 'paise', dp: 2, side: 'cost', agg: 'last', good: -1, noscan: true, ask: true, pace: 'cpp', lv: ['floor']},
  // MB1 (app audit change 3): the cost Profit (loom cost) takes off, the loom cost not recovered inside it, so on the same days realisation − cost_lc = profit and their
  // changes add up to the rupee. noscan: cost_rs is the one scanned; this one is told beside profit (bcPartsWhy holds a finding to it)
  cost_lc: {name: 'Loom cost', unit: '₹ a day', dp: 0, side: 'money', agg: 'mean', good: -1, noscan: true, lv: BC_ALL},
  unrec: {name: 'Loom cost not recovered', unit: '₹ a day', dp: 0, side: 'money', agg: 'mean', good: -1, lv: BC_FW},
  coverage: {name: 'Coverage (picks priced)', unit: '%', dp: 0, side: 'money', agg: 'ratio', good: 1, lv: BC_ALL},
  be: {name: 'Break-even realisation', unit: '₹ a loom a day', dp: 0, side: 'money', agg: 'ratio', good: -1, lv: ['floor']},
  over_be: {name: 'Over break-even', unit: '₹ a loom a day', dp: 0, side: 'money', agg: 'ratio', good: 1, lv: ['floor']}
};
// CQ2: each As run figure's Running only twin at the quality and loom levels, and back
// Divyam, 30 Dec 2026: one loom on one day is told by its number of breaks; every other break figure as breaks a loom a day, never by the rate. BC_LD: a break rate's breaks a loom a day (BC_LDR: back);
// BC_BRK: the count of either; bcBrkFig: the figure to tell a level's window by; bcSaidKeys: what a claim tells (one of the three tells the others, so a candidate is not told twice)
const BC_LD = {warp_rate: 'warp_ld', warp_ro: 'warp_ldro', weft_rate: 'weft_ld', weft_ro: 'weft_ldro'}, BC_LDR = Object.fromEntries(Object.entries(BC_LD).map(([a, b]) => [b, a]));
const BC_BRK = Object.fromEntries(Object.entries(BC_LD).flat().map((k) => [k, k.slice(0, 4)]));
// The small words behind breaks a loom a day: ' (412 breaks, 3.32 per 100k)', '' with neither (a change has none of its own); bcBrkN: the number of a level's window; bcBrkE: the number and the rate, {} with none;
// bcBrkP: breaks a loom a day in words, from a rate, its number of breaks and the machine picks and minutes behind it (or k, calc.js brkK)
const bcBrkTxt = (n, r) => { const p = [bcOk(n) ? `${fwN(n, 0)} break${Math.round(n) === 1 ? '' : 's'}` : null, bcOk(r) ? `${fwN(r, 2)} per 100k` : null].filter(Boolean); return p.length ? ` (${p.join(', ')})` : ''; };
const bcBrkP = (r, n, k, u = BC_LDU) => bcOk(brkPd(r, k)) ? `${fwN(brkPd(r, k), 1)} ${u}${bcBrkTxt(n, r)}` : bcOk(r) ? `${fwN(r, 2)} per 100k machine picks` : 'not known';
const bcBrkE = (P, fig, lv, from, to) => { const x = BC_BRK[fig] ? bcFig(P, fig, lv, from, to) : null; return x && bcOk(x.v) && bcOk(x.nb) ? {nb: x.nb, ...(bcOk(x.rate) ? {rate: x.rate} : {})} : {}; };
const bcBrkN = (P, fig, lv, from, to) => BC_BRK[fig] ? ((x) => bcOk(x.v) && bcOk(x.nb) ? x.nb : null)(bcFig(P, fig, lv, from, to)) : null;
const bcBrkFig = (fig, lv, from, to) => BC_BRK[fig] && from === to && String(lv).startsWith('l|') ? BC_BRK[fig] : BC_LD[fig] || fig;
const bcBrkOf = (lv, figs) => String(lv).startsWith('l|') ? Object.keys(BC_BRK).filter((k) => figs.includes(BC_BRK[k])) : [];
const bcSaidKeys = (c) => [...new Set([c.fig, BC_LD[c.fig], BC_LDR[c.fig], ...bcBrkOf(c.lv, [c.fig])].filter(Boolean))].map((f) => f + '|' + c.lv);
const BC_RO = {eff: 'eff_ro', rpm: 'rpm_ro', erpm: 'erpm_ro', cfm: 'cfm_ro', apk: 'apk_ro', warp_rate: 'warp_ro', weft_rate: 'weft_ro', warp_ld: 'warp_ldro', weft_ld: 'weft_ldro'};
const BC_ASRUN = Object.fromEntries(Object.entries(BC_RO).map(([a, b]) => [b, a]));
// A cost line in paise per pick (the costing's own line names): 'line:POWER'
const bcLineFig = (n) => ({name: n + ', paise per pick', unit: 'paise per pick', dp: 2, side: 'cost', agg: 'ratio', good: -1, lv: ['floor'], line: n});
function bcFigDef(P, fig) { if (BC_FIGS[fig]) return BC_FIGS[fig]; if (P && P.nb) { const f = nbDef(P, fig); if (f) return f; } if (String(fig).startsWith('line:')) { const n = fig.slice(5); return P && P.lines && P.lines.includes(n) ? bcLineFig(n) : null; } return null; }
// A figure in rupees or paise (money, cost per pick, a cost line): never in the headline, never printed in an Action log
const bcRsFig = (P, fig) => { const f = bcFigDef(P, fig); return !!(f && (f.side === 'money' || /₹|paise/.test(f.unit))); };
// Level ids: 'floor', 'w|190', 'q|280|Salsa Butty', 'l|37'; B chain WT: 'wt|sized' (a warp type), 'wy|y12+40' (a warp yarn)
const bcLvKind = (lv) => lv === 'floor' ? 'floor' : lv.startsWith('w|') ? 'width' : lv.startsWith('q|') ? 'quality' : lv.startsWith('l|') ? 'loom' : lv.startsWith('wt|') ? 'warptype' : lv.startsWith('wy|') ? 'warpyarn' : null;
function bcLvName(lv, P) {   // K chain R3: with the pack, a loom carries its quality in brackets ("loom 37 (Rangila Twill 54)")
  const k = bcLvKind(lv), p = String(lv).split('|'), q = k === 'loom' && P && P.levels && P.levels[lv] ? P.levels[lv].q : '';
  if (k === 'warptype') return P && P.levels && P.levels[lv] && P.levels[lv].name ? P.levels[lv].name : wtName(p[1]);
  if (k === 'warpyarn') return P && P.levels && P.levels[lv] && P.levels[lv].name ? P.levels[lv].name : 'warp yarn ' + p.slice(1).join('|');
  return k === 'floor' ? 'the floor' : k === 'width' ? p[1] + ' cm looms' : k === 'quality' ? p.slice(2).join('|') + ' · ' + p[1] : k === 'loom' ? 'loom ' + p[1] + (q ? ` (${q})` : '') : String(lv);
}
// K chain R3 (plan section 7.1, Divyam 4 Dec 2026): each loom level of the pack carries the quality it ran on the pack's day,
// as the screens print it (loomQuals and loomQStr, calc.js): q = the words in the brackets ('' when none), name = "Loom 37
// (Rangila Twill 54)". The writer names every loom with it (BRIEF_RUNBOOK.md), the headline excepted.
function bcLoomNames(P, L) {
  for (const [lv, o] of Object.entries(P.levels || {})) {
    if (o.kind !== 'loom') continue;
    const n = lv.slice(2), q = P.day ? loomQStr(loomQuals(L.loomdays || [], n, P.day)) : '';
    o.q = q; o.name = `Loom ${n}${q ? ` (${q})` : ''}`;
  }
}
// The same words for a loom on another day (an event's or a check's own day), with the brackets: ' (…)' or ''
const bcLoomQ = (L, loom, d) => { const q = d ? loomQStr(loomQuals(L.loomdays || [], loom, d)) : ''; return q ? ` (${q})` : ''; };

// ================================================================ 3. The pack
// inp = {loom (app_data 'loom'), costing (app_data 'costing'), masters (fm_* rows), targets (0001 rows), tg (TG by shown name,
//        from loader.js hgAliasSaved), single (280 cm head groups on single panna, by shown name), rates ([{fabric_uid, field, eff_from, created_at, mode}], no values), corrections ([{id, created_at, days}]),
//        last ([{day, version, findings}]), made_at}
function bcPack(inp) {
  const P = bcBase(inp);
  P.series = bcSeriesAll(P);
  // the scan runs before P.last is set, as it always has (so a candidate's "said" stays false): the pack is what it was
  const all = bcScanAll(P);
  P.cands = bcScan(P, all);
  P.tabs = tbScan(P, all, inp.tab_last);   // CQ5: the tab briefs' own lists
  P.last = (inp.last || []).slice(0, 7);
  if (typeof nbPack === 'function') nbPack(P, inp);   // MB7: the new brief's part (brief_new.js), under a key of its own
  if (BRIEF_JOBS_ON && typeof dayJobs === 'function') { const j = bcJobs(P, inp, inp.costing || {}); if (j) P.jobs = j; }   // MB8
  return P;
}
// B chain BOT-1 (21 Dec 2026; design 2026-12-21_ask-bot-design.md section 4): the pack's base, split out of bcPack so the ask
// bot's tools (bot_calc.js) work every figure with the brief's own engine: the loom parts, loom names, costing days, money
// rows, figures, events, data checks, places and covers; everything but the series, the scan and its candidates. bcPack adds
// those three, so the pack's content is what it was (its id moved once, by the place erpm-picks in its places list).
function bcBase(inp) {
  const L = inp.loom || {}, C = inp.costing || {}, T = L.latest || null;
  const days = (L.complete_days || []).filter((d) => !T || d <= T);
  const P = {v: BC_V, day: T, made_at: inp.made_at || null, days, basis: 'Actual', settings: L.settings || {}};
  P.shut = ((L.shut_shifts) || []).filter((x) => days.includes(x.date)).map((x) => ({day: x.date, shift: x.shift}));   // CQ2: the shifts the plant was shut
  bcLoomParts(P, L, inp.tg || {});
  bcPlantFigs(P, L);   // MB2
  bcChangeovers(P, L);
  bcWeft(P, L);   // CQ3
  bcCompressor(P, L, inp);   // CQ4
  bcLoomNames(P, L);   // K chain R3
  bcCostDays(P, C, L);
  P.before7 = bcPrior(P, T);   // MB5 (app audit change 34)
  bcMoneyBase(P, inp, L, C);
  bcHours(P, L); bcBeamSince(P, L, inp.tg || {});   // WD3
  bcWarpJobs(P, L);   // MB5
  P.figs = bcFigList(P);
  P.events = bcEvents(P, inp, L, C);
  P.checks = bcChecks(P, inp, L, C);
  bcGuessPack(P, inp);   // Round GL1: guessed links (only while the switch is On: inp.masters.guesses)
  bcDoubts(P, inp, L, C);   // MB5 (18)
  bcBeams(P, L);   // BM chain BM1: the day's beam states and the beams due
  P.places = BRIEF_PLACES;
  P.covers = {loom: !!T, costing: !!(T && P.cost[T]), money: !!(T && P.money && P.money.priced[T])};
  return P;
}
// ---- MB8 (Divyam, 25 Dec 2026; app audit change 41): the day's five jobs in one line for the morning notice, the jobs Today shows on "Do today" (jobs.js, one list for both). Loom numbers with
// their quality, no rupees. On since the new brief went live (MB7b, 30 Dec 2026); off: the pack has no `jobs`. Worked last, on the pack's own loom data (D), saved
// benchmarks (BM), costing and money rows; a day with no loom data: null.
let BRIEF_JOBS_ON = true;
function bcJobs(P, inp, C) {
  if (!P.day || D !== inp.loom) return null; const was = [...BM], pw = (inp.targets || []).map((t) => String((t && t.id) || '').startsWith('power__') ? Number(t.main) : NaN).find((n) => n >= 1 && n <= 30), pct = pw || ((D.power || {}).rule_pct ?? 7);
  try {
    BM.clear(); for (const b of D.benchmarks || []) BM.set(key(b.width, b.hg), b);
    const R = P.money ? bcMoneyAt(P, P.day, P.day) : null, V = new Map(); for (const r of R || []) if (!r.gap && r.picks > 0 && !r.plant) { const k = r.loom + '|' + r.hg, o = V.get(k) || [0, 0]; V.set(k, [o[0] + r.real, o[1] + r.picks]); }   // a loom's own rows of the day together, as fxLd on screen
    const at = new Map([...V].map(([k, [rs, pk]]) => [k, 100 * rs / pk])), cds = (C.days || []).filter((d) => d.date <= P.day), ser = cpSeries(D);
    const src = {cd: cds[cds.length - 1] || null, cc: compDayOf(P.day, (d) => cpFit(ser, d)), saving: (a, b) => pressFrac(a, b, pct), real: (x) => at.get(x.loom + '|' + x.hg) ?? null};
    const beams = dayGate(); return jobsLine(dayJobs({names: dayNames(R), beams, work: priorityList(5, {keep: () => true, all: true, src}).rows}), beams.file) || null;
  } finally { BM.clear(); for (const [k, b] of was) BM.set(k, b); }
}
// ---- BM chain BM1 part B (22 Dec 2026; beam balance design section 8): the beams at the day's close, by the app's own rules
// (beamNow, beamDue in calc.js): each loom's state, metres left (null = not known, never 0), days left and hours standing in an
// open stop, the changes that ended on the day, and the beams due on each of the next 7 days. Carried in the pack for the rounds
// after this one. Left out while no beam file has been read. BM2: bst holds each level's beam figures by day ({m: minutes in a beam stop, s: the
// part of them inside stopped, n: changes that ended, o: open falls at the close}) on the days of the beam data (bdays), for bcBeamFig.
function bcBeams(P, L) {
  if (!L.beams || typeof beamNow !== 'function') return;
  const N = beamNow(L), W = beamDue(L), r = (x, d) => bcOk(x) ? +x.toFixed(d) : null;
  P.beams = {day: N.day, file: N.file,
    looms: N.looms.map((x) => { const o = {loom: x.loom, state: x.state, m: r(x.bal, 0), days: r(x.left, 1)}; if (x.past != null) o.past = r(x.past, 0); if (x.stop && x.stop.open) o.stood_h = r(x.stop.h, 1); return o; }),
    changed: N.looms.filter((x) => x.changed && x.changed.end.day === N.day).map((x) => ({loom: x.loom, kind: x.changed.kind, h: r(x.changed.h, 1), left_m: r(x.changed.fin, 0)})),
    due: W.days.map((d) => ({day: d.day, looms: d.looms, heavy: d.heavy})), unknown: W.unknown};
  P.beams.history = bcBeamHist(L, () => true, null);   // BM3
  const E = beamEvents(L), H = beamHours(L); if (!H.ok) return;
  const mw = (n) => { const m = (L.machine || {})[n], l = (P.levels || {})['l|' + n]; return m ? String(m.width) : l ? l.width : null; }, S = {}, days = H.days.filter((d) => P.days.includes(d));
  for (const [n, o] of Object.entries(E.looms)) {
    const w = mw(n), lvs = ['floor', 'l|' + n].concat(w ? ['w|' + w] : []);
    for (const d of days) {
      const h = (H.looms[n] || {})[d], chg = o.stops.filter((s) => (s.kind === 'changed' || s.kind === 'early') && s.end.day === d).length;
      // open at the close of day d: standing in its last shift in a beam fall, its new beam not on by that close
      const open = o.stops.filter((s) => (s.kind === 'fall' || s.kind === 'changed') && s.start.day <= d && (s.end.day > d || (s.end.day === d && s.end.sh === 'B')) && !(s.jump && s.jump <= d)).length;
      for (const lv of lvs) { const a = S[lv] || (S[lv] = {}), r = a[d] || (a[d] = {m: 0, s: 0, n: 0, o: 0}); if (h) { r.m += h.min; r.s += h.other + h.warp; } r.n += chg; r.o += open; }
    }
  }
  const due = {}; for (const x of N.looms) if (x.state === 'low') for (const lv of ['floor'].concat(mw(x.loom) ? ['w|' + mw(x.loom)] : [])) due[lv] = (due[lv] || 0) + 1;
  P.bst = S; P.bdays = days; if (N.file) P.bdue = due;
  // BM4: each beam stop's standing minutes by day with the RPM, panna factor and loom-day it is valued at (minutes and RPM only: no money here)
  P.bls = beamLossRows(L).filter((x) => days.includes(x.day)).map((x) => { const o = {d: x.day, l: x.loom, w: x.width, m: x.min, id: x.id, f: x.pf}; if (x.why) o.why = x.why; else Object.assign(o, {hg: x.hg, ref: x.ref, rpm: x.rpm}); return o; });
}
// BM4: the beam stops' minutes of a window with the realisation per woven pick of each one's loom-day, at the window's own folding figures (as fxPpAt on
// the Realisation tab); g = the share of that loom-day's priced picks that rests on a guessed link. Cached by window.
function bcBeamLossAt(P, from, to) {
  const c = bcC(P), k = from + '|' + to; if (!c.bl) c.bl = new Map(); if (c.bl.has(k)) return c.bl.get(k);
  const W = (P.bls || []).filter((x) => x.d >= from && x.d <= to), refs = new Set(W.map((x) => x.ref + '|' + x.l)), t = new Map();
  if (P.money && W.length) for (const r of fcAtS(P.money.rows.filter((r) => refs.has(r.date + '|' + r.loom)), bcSAt(P, from, to))) { if (r.gap || !(r.picks > 0) || !bcOk(r.real)) continue;
    const q = r.date + '|' + r.loom + '|' + r.hg, o = t.get(q) || {p: 0, r: 0, g: 0}; o.p += r.picks; o.r += r.real; if (r.guess) o.g += r.picks; t.set(q, o); }
  const out = W.map((x) => { const o = t.get(x.ref + '|' + x.l + '|' + x.hg); return {...x, min: x.m, pf: x.f, realPp: o ? 100 * o.r / o.p : null, g: o ? o.g / o.p : 0}; });
  c.bl.set(k, out); return out;
}
// The realisation lost to beam stops over a window: the mean a day of the days with beam data and a figure (0 on a day with no stop)
function bcBeamRs(P, lv, from, to) {
  const ds = bcWinDays(P, 'money', from, to), D = ds.filter((d) => (P.bdays || []).includes(d)), k = bcLvKind(lv), p = String(lv).split('|'), none = (why) => ({v: null, n: 0, of: ds.length, w: 0, why});
  if (!D.length) return none('no beam balance data on these days');
  const R = bcBeamLossAt(P, from, to).filter((x) => k === 'floor' || (k === 'width' ? x.w === p[1] : k === 'loom' ? String(x.l) === p[1] : x.w === p[1] && x.hg === p.slice(2).join('|')));
  let rs = 0, n = 0, pk = 0, gk = 0;
  for (const d of D) { const L = R.filter((x) => x.d === d), t = fcStandLoss(L); if (t.rs == null) continue; n++; rs += t.rs; for (const x of L) if (bcOk(x.realPp) && bcOk(x.rpm)) { const q = x.min * x.rpm * x.pf; pk += q; gk += q * x.g; } }
  return n ? Object.assign({v: rs / n, n, of: ds.length, w: rs}, gk > 0 ? {guessed: gk / pk} : {}) : none('the looms that stood for a beam are not priced');
}
// ---- MB chain MB5 (app audit change 30): the beams numbered in a row that break together with one still on a loom (beamRunsNow in calc.js), as Work on
// these first and Warp breaks show them. wjobs: [{lv (the cloth), names (the beams), looms (each beam's, in the same order), now (the looms that carry one still), from (the day
// the last of them went on), least (times the cloth's other beams, the least of them), lost: {loom: picks a day above those beams}}]
function bcWarpJobs(P, L) {
  if (!L.beams || typeof beamRunsNow !== 'function') return;
  const R = beamRunsNow(L).runs.filter((r) => (P.levels || {})['q|' + r.width + '|' + r.hg]); if (!R.length) return;
  P.wjobs = R.map((r) => ({lv: `q|${r.width}|${r.hg}`, names: r.beams.map((o) => o.no), looms: r.beams.map((o) => o.b.loom), now: r.now, from: r.beams.map((o) => (o.b.on ? o.b.on.day : P.days[0])).sort().pop(),
    least: +Math.min(...r.beams.map((o) => (o.x == null ? BEAM_RUN_X : o.x))).toFixed(2), lost: Object.fromEntries(r.beams.filter((o) => !o.b.off).map((o) => [o.b.loom, bcOk(o.lost) ? Math.round(o.lost) : null]))}));
}
// ---- BM chain BM3 (22 Dec 2026; beam balance design 5.9 and 8): the Beam history card's four views in words, by the screens' own rules (beamRank,
// beamEnds, beamLength, beamFallsBy in calc.js), over every beam in the data. keep(beam); len: a beam length to try (m), or null. The pack carries it for
// the floor; the ask bot's beams tool gives it for a width, a quality or a loom too. No figure = "not known" or "too few", never 0.
function bcBeamHist(L, keep, len) {
  const R = beamRank(L, keep), E = beamEnds(L, keep), G = beamLength(L, len, keep), F = beamFallsBy(L, keep); if (!R.ok || !R.from) return null;
  const f = (v, d, u) => bcOk(v) ? fwN(v, d) + (u || '') : 'not known', br = (v) => f(v, 1, ' breaks a day'), WT = beamRankWt(L, R);
  const span = ([lo, hi]) => hi === Infinity ? `over ${fwN(lo, 0)} m` : lo === 0 ? `up to ${fwN(hi, 0)} m` : `${fwN(lo, 0)} to ${fwN(hi, 0)} m`;
  const bin = (x) => x.n >= BEAM_MIN_N && x.rate != null ? {stretch_shown: span([x.lo, x.hi]), breaks_a_day_shown: bcBrkP(x.rate, x.warp, x.k, 'a day'), efficiency_shown: f(x.eff, 1, '%'), shifts_shown: `${x.n} shifts`} : {stretch_shown: span([x.lo, x.hi]), why: `fewer than ${BEAM_MIN_N} whole shifts`};
  const fall = (x) => x.med != null ? {median_shown: f(x.med, 1, ' h'), falls_shown: `${x.n} falls`} : {falls_shown: `${x.n} falls`, why: `fewer than ${BEAM_MIN_N} falls`};
  return {from: R.from, to: R.to,
    ranking: {compared_shown: `${R.rows.length} beams`, ...(R.rows.length ? {median_shown: br(R.med_d), one_in_ten_over_shown: br(R.p90_d)} : {why: R.gap ? 'the machine picks of each shift are not in the data yet' : `no beam that went on in these days has woven ${fwN(BEAM_RANK_M, 0)} m`}),
      ...(R.worst != null ? {worst_fifth_shown: `${R.k} beams carry ${fwN(R.worst, 0)}% of the breaks`} : {}),
      worst: R.rows.slice(0, 10).map((r) => ({loom: r.b.loom, beam_shown: r.b.no || 'no number', quality: `${r.b.hg} · ${r.b.width} cm`, on: r.b.on.day, off: r.b.off ? r.b.off.day : null, woven_shown: f(r.b.mr, 0, ' m'), breaks_a_day_shown: bcBrkP(r.b.rate, r.b.warp, r.b.k, 'a day'),
        ...(r.rank ? {quality_median_shown: bcBrkP(r.med, null, r.b.k, 'a day on its picks'), times_shown: r.x != null ? f(r.x, 1, '×') : 'not known', rank_shown: `${r.rank} of ${r.n}`} : {why: `no rank: its quality has fewer than ${BEAM_MIN_N} beams to compare`})})),
      warp_types: WT.map((t) => ({type: wtName(t.type), beams_shown: `${t.n} beams`, ...(t.med != null ? {median_shown: br(t.med_d)} : {why: `fewer than ${BEAM_MIN_N} beams`})}))},
    since_on: E.start.map(bin), left: E.end.map(bin),
    length: {finish_shown: f(G.fin, 0, ' m'), ...(G.len != null ? {tried_shown: f(G.len, 0, ' m')} : {}), qualities: G.rows.slice(0, 15).map((r) => ({quality: `${r.hg} · ${r.width} cm`, beams_shown: `${r.n} beams`,
      ...(r.set == null ? {why: 'its beams\' length was not entered on the day they went on', next: 'Enter the new length on the loom at gating.'} : {length_shown: f(r.set, 0, ' m'), changes_shown: f(r.per, 1, ' changes a lakh metres'), hours_shown: r.hrs != null ? f(r.hrs, 0, ' h a lakh metres') : 'too few changes to average',
        ...(r.per2 != null ? {changes_tried_shown: f(r.per2, 1, ' changes a lakh metres'), hours_tried_shown: r.hrs2 != null ? f(r.hrs2, 0, ' h a lakh metres') : 'too few changes to average', fewer_shown: `${f(r.less, 0, '%')} fewer changes`} : {})})}))},
    falls: {all: fall(F.all), splits: F.groups.map((g) => ({by: g.name, rows: g.rows.map((x) => ({name: x.name, ...fall(x)}))}))}};
}
// A beam figure over a window: over the days with beam data only; beam_open and beam_due as at the window's last day
function bcBeamFig(P, fig, lv, from, to) {
  const ds = P.days.filter((d) => d >= from && d <= to), S = (P.bst || {})[lv], D = S ? (P.bdays || []).filter((d) => d >= from && d <= to && S[d]) : [], n = D.length;
  const none = {v: null, n: 0, of: ds.length, w: 0, why: 'no beam balance data on these days'}, sum = (k) => D.reduce((a, d) => a + S[d][k], 0), last = ds[ds.length - 1];
  if (fig === 'beam_due') return P.bdue && last === P.day ? {v: P.bdue[lv] || 0, n: 1, of: ds.length, w: 1, at: last} : none;
  if (!n) return none;
  if (fig === 'beam_h') return {v: sum('m') / 60 / n, n, of: ds.length, w: sum('m')};
  if (fig === 'beam_chg') return {v: sum('n') / n, n, of: ds.length, w: n};
  if (fig === 'beam_open') return S[last] ? {v: S[last].o, n: 1, of: ds.length, w: 1, at: last} : none;
  const Q = P.parts[lv] || {}, run = D.reduce((a, d) => a + (Q[d] ? Q[d].r : 0), 0), stop = D.reduce((a, d) => a + (Q[d] ? Math.max(0, Q[d].s - S[d].s) : 0), 0);
  return run + stop > 0 ? {v: 100 * run / (run + stop), n: D.filter((d) => Q[d]).length, of: ds.length, w: run + stop} : {...none, why: null};
}
// BM2: a loom's beam stop on a day, for the scan and the writer: {h, event ids} when it stood in one, else null
const BC_BEAMWHY = ['eff', 'erpm', 'erpm_gap_t', 'erpm_gap_b', 'picks', 'off_h', 'lost_h'];
function bcBeamWhy(P, lv, d) {
  const r = lv.startsWith('l|') && P.bst && P.bst[lv] ? P.bst[lv][d] : null; if (!r || !(r.m > 0)) return null;
  return {h: +(r.m / 60).toFixed(1), events: (P.events || []).filter((e) => e.lv === lv && (e.kind === 'beam change' || e.kind === 'beam fall') && e.start <= d && (e.end || d) >= d).map((e) => e.id)};
}
// ---- CQ2: every changeover (calc.js cqShifts): chgs [{l, w, from, to, d (the day it ended), h (null = not told)}] and cdays, the days whose shift rows are
// in the data; with none, chg_h has no figure and no pair is told
function bcChangeovers(P, L) {
  const S = cqShifts(L); if (!S.ok) return;
  P.cdays = P.days.filter((d) => L.shifts.days[d]);
  P.chgs = S.changes.filter((c) => P.days.includes(c.day)).map((c) => ({l: c.loom, w: c.width, from: c.from, to: c.to, d: c.day, h: c.h == null ? null : +c.h.toFixed(4)}));
  for (const c of P.chgs) { P.levels['l|' + c.l] = P.levels['l|' + c.l] || {kind: 'loom', width: c.w}; }
}
// The pairs of a window on a level (floor, width, quality: from or to it, loom), most hours first: [{from, to, width, n, med, tot, untold}]
function bcPairs(P, lv, from, to) {
  const k = bcLvKind(lv), p = String(lv).split('|'), q = p.slice(2).join('|'), by = new Map();
  for (const c of P.chgs || []) {
    if (c.d < from || c.d > to || !(k === 'floor' || (k === 'width' && c.w === p[1]) || (k === 'loom' && String(c.l) === p[1]) || (k === 'quality' && c.w === p[1] && (c.from === q || c.to === q)))) continue;
    const id = [c.from, c.to, c.w].join('|'); if (!by.has(id)) by.set(id, {from: c.from, to: c.to, width: c.w, h: [], n: 0}); const o = by.get(id); o.n++; if (bcOk(c.h)) o.h.push(c.h);
  }
  return [...by.values()].map(({h, ...o}) => ({...o, med: h.length >= CQ_PAIR_N ? beamMed(h) : null, tot: h.length ? h.reduce((a, b) => a + b, 0) : null, untold: o.n - h.length}))
    .sort((a, b) => (b.tot ?? -1) - (a.tot ?? -1) || b.n - a.n || a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
}
// ---- CQ4: the compressor day by day: comp {day: {k (kWh), a (1,000 ft³), r (₹ a unit), e (expected kWh), b (base load as at the day), v (kWh over
// expected; a joined reading: its 2 days' mean), u (kWh over the base load before a rise, on its days)}}, rises (cpFit's, on the pack's day, each with seen: marked Known in Data
// issues, and told: a brief of 3 days or more after its end has it), and line {day: {p (kgf/cm²), n (looms near it), g (1 = what the line gives, else at least)}}
function bcCompressor(P, L, inp) {
  if (!P.day) return;
  const S = cpSeries(L), T = cpDays(S, P.day), f = (v, d) => bcOk(v) ? +v.toFixed(d) : undefined;
  if (T.rows.length) {
    P.comp = {};
    for (const r of T.rows) P.comp[r.d] = {k: f(r.kwh, 3), a: f(r.air / 1000, 3), r: f(r.rate, 4), e: f(r.exp, 3), b: f(cpFit(S, r.d).level, 3), v: f(r.dev, 3)};
    for (const g of T.F.rises) for (const r of T.rows) if (r.d >= g.from && r.d <= g.to) P.comp[r.d].u = f(r.kwh - g.base - T.F.b * r.air / 1000, 3);
    const I = (inp.issues && inp.issues.rows) || [], N = isNotesOf((inp.issues && inp.issues.notes) || []), told = inp.comp_told || null;
    P.rises = T.F.rises.map((g) => { const seen = I.some((r) => r.check === 'C45' && (r.days || []).includes(g.from) && (r.state === 'known' || !!(N.get(r.key) || {}).known));
      return {from: g.from, to: g.to, prev: g.prev, open: g.open, base: f(g.base, 1), kwh: f(g.extra, 1), rs: f(g.rs, 0), days: g.days, pct: f(g.pct, 2), seen: seen || undefined, told: !g.open && told && told >= bcAdd(g.to, 3) ? true : undefined}; });
    P.comp_slope = f(T.F.b, 4); P.comp_est = T.F.used !== 'slope' || undefined; P.comp_miss = f(T.miss.kwh, 0);
  }
  if (P.ro) { P.line = {}; for (const x of linePress(L).shifts) if (!x.none && P.days.includes(x.day)) P.line[x.day] = {p: f(x.top, 3), n: x.near, g: x.pinned ? 1 : undefined}; }
}
function bcCompFig(P, fig, from, to) {
  const ds = bcWinDays(P, 'cost', from, to), D = ds.filter((d) => (P.comp || {})[d]).map((d) => ({d, ...P.comp[d]})), none = (why) => ({v: null, n: 0, of: ds.length, w: 0, why});
  if (!D.length) return none('no compressor reading on these days');
  const mean = (get) => { const v = D.map(get).filter(bcOk); return v.length ? {v: v.reduce((a, b) => a + b, 0) / v.length, n: v.length, of: ds.length, w: v.length} : none(fig.startsWith('comp_rise') ? 'the base load had not risen on these days' : 'too few days before it to expect a figure'); };
  switch (fig) {
    case 'comp_kwh': return mean((x) => x.k);
    case 'comp_air': { const a = D.reduce((t, x) => t + x.a, 0); return {v: D.reduce((t, x) => t + x.k, 0) / a, n: D.length, of: ds.length, w: a}; }
    case 'comp_base': { const x = [...D].reverse().find((y) => bcOk(y.b)); return x ? {v: x.b, n: 1, of: ds.length, w: 1, at: x.d} : none('too few days for a base load'); }
    case 'comp_over': return mean((x) => x.v);
    case 'comp_over_rs': return mean((x) => bcOk(x.v) && bcOk(x.r) ? x.v * x.r : null);
    case 'comp_rise': return mean((x) => x.u);
    case 'comp_rise_rs': return mean((x) => bcOk(x.u) && bcOk(x.r) ? x.u * x.r : null);
  }
  return none(null);
}
function bcLineFig2(P, fig, from, to) {
  const ds = P.days.filter((d) => d >= from && d <= to), at = [...ds].reverse().find((d) => (P.line || {})[d]);
  return at ? {v: fig === 'line_p' ? P.line[at].p : P.line[at].n, n: 1, of: ds.length, w: 1, at, ...(P.line[at].g ? {} : {least: true})} : {v: null, n: 0, of: ds.length, w: 0, why: P.ro ? 'no main pressure reading on these days' : 'the data does not hold each shift\'s rows'};
}
// ---- CQ3: the weft grades of the 14 days to each of the last 30 days (calc.js wfGrades), with the shift rows only: wfg {day: [{l, w, hg, p (machine picks), t (minutes run and stopped), r (rate), b (benchmark),
// e (1 = estimated), g (grade), x, fd (picks lost: fabric picks a day over the 14 days), pk (WD2: picks lost a day it ran), e0, e1 (effective RPM now, at the benchmark), o, of (days over 2 times the
// benchmark, of its last), c (1 = consistent), n (days), z (its last day on it), WD2, warp: wr (rate), wb (benchmark), we (1 = estimated), wd, wk (as fd, pk)}]}; a loom with too little running has no g.
// On the pack's own day also dq, v (average RPM), s (RPM deviation), k and j (weft breaks a day, now and at the benchmark): the table a grade opens. wfb: what set each quality's benchmark
// on that day, and its move since the day before; wfy: the looms on each weft yarn (wfBehind)
const BC_WFDAYS = 30;
function bcWeft(P, L) {
  if (!P.ro || !P.day) return;
  P.wfg = {}; const f = (v, d) => bcOk(v) ? +v.toFixed(d) : undefined;
  for (const d of P.days.slice(-BC_WFDAYS)) P.wfg[d] = wfGrades(L, d).rows.map((r) => { const y = d === P.day ? wfLoomDay(r) : null, c = r.warp;
    return {l: r.l, w: r.w, hg: r.hg, p: r.A.p, t: f(r.A.run + r.A.stop, 1), r: f(r.A.rate, 6), b: f(r.b, 6), e: r.est ? 1 : undefined, n: r.A.days, z: r.last, m: f(r.A.mpb, 4),
      ...(r.ok ? {g: r.g, x: f(r.x, 6), fd: r.gain == null ? undefined : f(r.gain * PICK_LAKH, 2), pk: f(r.lost, 2), e0: r.W ? f(r.W.erpm0, 3) : undefined, e1: r.W ? f(r.W.erpm1, 3) : undefined, o: r.over, of: r.of, c: r.cons ? 1 : undefined} : {}),
      ...(c && c.ok ? {wr: f(c.A.rate, 6), wb: f(c.b, 6), we: c.est ? 1 : undefined, wd: c.gain == null ? undefined : f(c.gain * PICK_LAKH, 2), wk: f(c.lost, 2)} : {}),
      ...(y ? {dq: y.n, v: f(y.rpm, 2), s: f(y.sd, 3), k: f(y.brk, 3), j: f(y.bm, 3)} : {})}; });
  const G = wfGrades(L, P.day), qs = {}; for (const r of G.rows) { const q = `q|${r.w}|${r.hg}`; if (qs[q]) continue; const o = qs[q] = {}; for (const [k, B, cause] of [['weft', r.B, 'weft'], ['warp', r.warp.B, 'warp']]) if (B) { const m = wfMove(L, P.day, r.w, r.hg, cause);
    o[k] = {v: f(B.v, 6), e: B.est ? 1 : undefined, n: B.n, l: B.loom || undefined, a: B.a || undefined, z: B.z || undefined, d: B.days || undefined, m: m ? {from: f(m.from, 6), why: m.why} : undefined}; } }
  P.wfb = {from: G.bench.from, to: G.bench.to, win: [G.from, G.to], q: qs};
  const Y = wfBehind(L, P.day, 'yarn'); P.wfy = Y.rows.map((o) => ({k: o.k, name: o.name, w: o.w, wb: o.wb, p: o.p, t: f(o.t, 1), own: f(o.own, 6), pl: f(o.pl, 5), rows: o.parts.map((r) => ({l: r.l, hg: r.hg, n: r.days, wb: r.A.wb, p: r.A.p, t: f(r.A.run + r.A.stop, 1), b: f(r.b, 6), e: r.est ? 1 : undefined, pk: f(r.lost, 2), m: f(r.A.mpb, 4), g: r.g || undefined}))}));
}
const bcWfRows = (P, lv, d) => ((P.wfg || {})[d] || []).filter((r) => { const k = bcLvKind(lv), p = String(lv).split('|'); return k === 'floor' || (k === 'width' ? r.w === p[1] : k === 'loom' ? String(r.l) === p[1] : r.w === p[1] && r.hg === p.slice(2).join('|')); });
// Each graded loom's realisation per woven pick over the 14 days to d, paise: Map 'loom|width|quality' (Σ ÷ Σ of its priced loom-days, at the window's own folding figures)
function bcWfPp(P, d) {
  const c = bcC(P); if (!c.wp) c.wp = new Map(); if (!c.wp.has(d)) c.wp.set(d, P.money ? wfPp(bcMoneyAt(P, bcAdd(d, 1 - WF.win), d)) : new Map()); return c.wp.get(d);
}
function bcWeftFig(P, fig, lv, from, to) {
  const ds = bcWinDays(P, BC_FIGS[fig].side, from, to), d = ds[ds.length - 1], none = (why) => ({v: null, n: 0, of: ds.length, w: 0, why}), G = d && (P.wfg || {})[d];
  if (!G) return none(P.ro ? `weft grades are kept for the last ${BC_WFDAYS} days` : 'the data does not hold each shift\'s rows');
  let R = bcWfRows(P, lv, d); const at = {n: 1, of: ds.length, at: d}, low = `under ${WF.days} days or ${WF.lakh} lakh machine picks in the 14 days, so no grade`;
  if (!R.length) return none('it did not run in the 14 days');
  if (fig === 'weft_x') {
    if (bcLvKind(lv) === 'loom') { const r = R.slice().sort((a, b) => b.z.localeCompare(a.z) || b.p - a.p)[0]; return bcOk(r.x) ? {v: r.x, w: r.p, ...at} : none(low); }
    const p = R.reduce((a, r) => a + r.p, 0), b = R[0].b; return bcOk(b) && R.some((r) => r.g) ? {v: R.reduce((a, r) => a + r.r * r.p, 0) / p / b, w: p, ...at} : none(low);
  }
  // WD2: a loom's own picks lost a day it ran the quality (of two, the one it ran last); a level's, its looms' over the 14 days
  const one = bcLvKind(lv) === 'loom'; if (one) R = R.slice().sort((a, b) => b.z.localeCompare(a.z) || b.p - a.p).slice(0, 1);
  if (fig === 'warp_lost') { R = R.filter((r) => bcOk(r.wd)); if (!R.length) return none(`under ${WF.days} clean days or ${WF.lakh} lakh machine picks in the 14 days, or no warp minutes in its files`); const v = one ? R[0].wk / 1e5 : R.reduce((a, r) => a + r.wd, 0) / PICK_LAKH; return {v, w: v, ...at}; }
  R = R.filter((r) => bcOk(r.fd)); if (!R.length) return none(low);
  if (fig === 'weft_gain') { const v = one ? R[0].pk / 1e5 : R.reduce((a, r) => a + r.fd, 0) / PICK_LAKH; return {v, w: v, ...at}; }
  const pp = bcWfPp(P, d), K = R.filter((r) => pp.has(`${r.l}|${r.w}|${r.hg}`)); if (!K.length) return none('its loom-days are not priced');
  const v = K.reduce((a, r) => a + (one ? r.pk : r.fd / FC_PICKS_PER_INCH) * pp.get(`${r.l}|${r.w}|${r.hg}`).pp / 100, 0), gp = K.reduce((a, r) => a + pp.get(`${r.l}|${r.w}|${r.hg}`).gp, 0), tp = K.reduce((a, r) => a + pp.get(`${r.l}|${r.w}|${r.hg}`).picks, 0);
  return {v, w: v, ...at, ...(gp > 0 ? {guessed: gp / tp} : {})};
}
// CQ2: half a day. A figure that falls (or a cost that rises) only because one shift was shut: the day's amounts, and every figure that spreads a day's fixed
// cost over its picks. Never compared on such a day by the scan, and never told as a move (bcShutWhy).
const BC_HALF_OK = ['comp_air', 'comp_base', 'comp_over', 'comp_over_rs', 'comp_rise', 'comp_rise_rs', 'line_p', 'line_n', 'real_fp', 'coverage', 'fold_mtd', 'fold_used', 'fold_behind', 'floor_p', 'main', 'weft_x', 'weft_gain', 'warp_lost', 'weft_rs', 'sale_pace', 'real_pace', 'profit_pace', 'cost_pace', 'cpp_pace'];
const bcIsShut = (P, d) => (P.shut || []).some((x) => x.day === d), bcDayWt = (P, d) => bcIsShut(P, d) ? 0.5 : 1;   // bcDayWt: the day's weight in an average a day (calc.js cqDayWt)
const bcHalf = (P, fig) => { const F = bcFigDef(P, fig); return !!F && !BC_HALF_OK.includes(fig) && (F.side !== 'loom' || F.agg !== 'ratio'); };
function bcShutWhy(P, c) {
  if (!(P.shut || []).length || !bcHalf(P, c.fig) || ['value', 'total', 'days', 'share', 'rank'].includes(c.stat)) return null;
  const one = (w) => w && w.from === w.to && bcIsShut(P, w.to), d = one(c) || (['streak', 'slope', 'highest', 'lowest'].includes(c.stat) && bcIsShut(P, c.to)) ? c.to : one(c.vs) ? c.vs.to : null;
  return d ? `the plant was shut for a shift on ${d}, so the day is a half day: its ${bcFigDef(P, c.fig).name} is not compared with other days; give the value on its own and say why it is low or high, or leave it out` : null;
}
// ---- Loom side: one additive record per level per day, from the loom-days that ran (run > 0, as the Actions tiles), plus
// the powered-down minutes (util) and the effective RPM references of the loom-days that ran min_run_min (60) minutes or more (the Quality
// grid's rule): er_* against each loom-day's target effective RPM (erpm_target_pct (93%) of its target RPM), bm_* against its benchmark (P90).
function bcLoomParts(P, L, TG, recs = L.loomdays || [], util = L.util || []) {   // recs, util (WD3): other loom-days than the data's own: the change day cut to one shift (bcBeamSince)
  const parts = {}, levels = {floor: {kind: 'floor'}}, BM = new Map((L.benchmarks || []).map((b) => [String(b.width) + '|' + b.hg, b]));
  const rec = (lv, d) => { const a = parts[lv] || (parts[lv] = {}); return a[d] || (a[d] = {fp: 0, p: 0, r: 0, s: 0, a: 0, wb: 0, mw: 0, mr: 0, ld: 0, looms: [], gm: 0, er_m: 0, er_p: 0, er_rm: 0, bm_m: 0, bm_p: 0, bm_rm: 0, xr: 0, xs: 0, xp: 0, xf: 0, xa: 0, xw: 0, fb: 0, fq: 0, ft: 0, fm: 0, fk: 0, xb: 0, xq: 0, xt: 0}); };
  const inDays = new Set(P.days), WL = Array.isArray(L.warp_links) ? L.warp_links : null;
  for (const x of recs) {
    if (!inDays.has(x.date) || !(x.run > 0)) continue;
    const w = String(x.width), lvs = ['floor', 'w|' + w, 'l|' + x.loom];
    if (x.hg && x.hg !== 'Unassigned') lvs.push('q|' + w + '|' + x.hg);
    // B chain WT: the loom-day's warp type and warp yarn (wtOfL, calc.js: the engine's link precedence); Not known is a level
    // of its own (its share can be told); no warp levels at all before the loom data carries warp_links
    if (WL) {
      const t = wtOfL(WL, x, x.date), tl = 'wt|' + t.type;
      lvs.push(tl); levels[tl] = {kind: 'warptype', type: t.type, name: wtName(t.type)};
      if (t.type !== 'unknown' && t.yarn_key) { const yl = 'wy|' + t.yarn_key, o = levels[yl];
        lvs.push(yl); if (!o || x.date >= o.at) levels[yl] = {kind: 'warpyarn', type: t.type, yarn: t.yarn_name, name: `${t.yarn_name} (${wtName(t.type)})`, at: x.date}; }
    }
    levels['w|' + w] = {kind: 'width', width: w}; levels['l|' + x.loom] = {kind: 'loom', width: w};
    if (x.hg && x.hg !== 'Unassigned') levels['q|' + w + '|' + x.hg] = {kind: 'quality', width: w, hg: x.hg, hg0: x.hg0 || x.hg};
    // CQ2: xc = the loom-day on Running only (null: nothing left); the gaps to target and benchmark are measured on it, as the Quality grid
    const xc = cqRec(L, x), mm = xc ? (xc.run || 0) + (xc.stop || 0) : 0, t = TG[w + '|' + x.hg], tE = t && bcOk(+t.rpm) && t.rpm !== '' && t.rpm != null ? +t.rpm * erpmTgt() : null;
    const b = BM.get(w + '|' + x.hg), bE = b && bcOk(b.erpm) ? b.erpm : null;
    for (const lv of lvs) {
      const o = rec(lv, x.date);
      o.fp += bcOk(x.fpicks) ? x.fpicks : (x.picks || 0); o.p += x.picks || 0; o.r += x.run || 0; o.s += x.stop || 0; o.a += x.air || 0; o.wb += x.warp || 0;
      if (x.main > 0) { o.mw += x.main * x.run; o.mr += x.run; }   // K4: a main pressure of 0 is not a reading (no pressure data)
      // CQ3: weft breaks, the picks of the loom-days that have them, the minutes on weft and the loom-days that have those; and the breaks on Running only
      if (bcOk(x.weft)) { o.fb += x.weft; o.fq += x.picks || 0; o.ft += (x.run || 0) + (x.stop || 0); } if (bcOk(x.weft_min)) { o.fm += x.weft_min; o.fk++; } if (xc && bcOk(xc.weft)) { o.xb += xc.weft; o.xq += xc.picks || 0; o.xt += (xc.run || 0) + (xc.stop || 0); }
      if (xc) { o.xr += xc.run || 0; o.xs += xc.stop || 0; o.xp += xc.picks || 0; o.xf += bcOk(xc.fpicks) ? xc.fpicks : (xc.picks || 0); o.xa += xc.air || 0; o.xw += xc.warp || 0; }
      o.ld += 1; if (!o.looms.includes(x.loom)) o.looms.push(x.loom);
      if (x.run >= MIN_RUN() && x.hg !== 'Unassigned' && mm > 0) {
        o.gm += mm;   // BM1: the minutes a gap could be measured on (with er_m 0: no target saved, never "no reading")
        if (bcOk(tE) && tE > 0) { o.er_m += mm; o.er_p += xc.picks || 0; o.er_rm += tE * mm; }
        if (bcOk(bE) && bE > 0) { o.bm_m += mm; o.bm_p += xc.picks || 0; o.bm_rm += bE * mm; }
      }
    }
  }
  // powered down and stopped from the day's minutes (util: one row per loom-day, a loom powered down all day included) on
  // the floor, its width and the loom, so hours lost add the minutes of the same days
  const ut = {};
  for (const u of util) {
    if (!inDays.has(u.date)) continue;
    levels['l|' + u.loom] = levels['l|' + u.loom] || {kind: 'loom', width: String(u.width)}; levels['w|' + String(u.width)] = levels['w|' + String(u.width)] || {kind: 'width', width: String(u.width)};
    for (const lv of ['floor', 'w|' + String(u.width), 'l|' + u.loom]) { const a = ut[lv] || (ut[lv] = {}), o = a[u.date] || (a[u.date] = {off: 0, stop: 0}); o.off += u.off || 0; o.stop += u.stop || 0; }
  }
  for (const D of Object.values(parts)) for (const o of Object.values(D)) o.looms = o.looms.length;
  for (const o of Object.values(levels)) delete o.at;
  P.parts = parts; P.levels = levels; P.util = ut; P.ro = cqShifts(L).ok;   // ro: Running only can be worked (the data holds each shift's rows)
  P.press = {};
  for (const f of (L.pressure && L.pressure.floor) || []) if (inDays.has(f.date) && bcOk(f.floor) && f.floor > 0) P.press[f.date] = f.floor;   // K4: a floor of 0 is no reading
}
// ---- MB2 (Divyam, 25 Dec 2026; rebuild spec 3.E): the plant's own figures of the loom-shifts whose reading is missing (calc.js plantFigs), beside the parts and never in them, so only
// Picks and Looms running (and, through the money rows, realisation) carry them: P.pf[level][day] = {fp (fabric picks), n (looms not in the parts' looms of that
// level and day: on a quality or a warp, those that did not run it by their own reading, as a loom of two qualities is a loom of both)}; P.plant_figs = each one for the writer and the bot: {d, l, w, q, m (metres), fp, sh (the shifts missing), k (its levels)}. Neither is in a pack with none.
function bcPlantFigs(P, L) {
  const R = plantFigs(L).rows.filter((x) => P.days.includes(x.date)); if (!R.length) return;
  const WL = Array.isArray(L.warp_links) ? L.warp_links : null, days = new Set(R.map((x) => x.date)), ran = new Set(), G = {}; P.plant_figs = [];
  // the levels of a loom-day, as bcLoomParts has them: the floor, its width, the loom, its quality, and its warp type and yarn
  const lvsOf = (x, put) => {
    const w = String(x.width), A = [['floor', null], ['w|' + w, {kind: 'width', width: w}], ['l|' + x.loom, {kind: 'loom', width: w}]];
    if (x.hg && x.hg !== 'Unassigned') A.push([`q|${w}|${x.hg}`, {kind: 'quality', width: w, hg: x.hg, hg0: x.hg0 || x.hg}]);
    if (WL) { const t = wtOfL(WL, x, x.date); A.push(['wt|' + t.type, {kind: 'warptype', type: t.type, name: wtName(t.type)}]);
      if (t.type !== 'unknown' && t.yarn_key) A.push(['wy|' + t.yarn_key, {kind: 'warpyarn', type: t.type, yarn: t.yarn_name, name: `${t.yarn_name} (${wtName(t.type)})`}]); }
    if (put) for (const [lv, o] of A) if (o && !P.levels[lv]) P.levels[lv] = o;
    return A.map((z) => z[0]);
  };
  for (const x of L.loomdays || []) if (x.run > 0 && days.has(x.date)) for (const lv of lvsOf(x)) ran.add(`${lv}#${x.date}|${x.loom}`);
  for (const x of R) {
    const lvs = lvsOf(x, true);
    for (const lv of lvs) { const a = G[lv] || (G[lv] = {}), o = a[x.date] || (a[x.date] = {fp: 0, s: new Set()}); o.fp += x.fpicks; if (!ran.has(`${lv}#${x.date}|${x.loom}`)) o.s.add(x.loom); }
    P.plant_figs.push({d: x.date, l: x.loom, w: x.width, q: x.hg, m: x.metres, fp: x.fpicks, sh: x.sh, k: lvs});
  }
  P.pf = Object.fromEntries(Object.entries(G).map(([lv, a]) => [lv, Object.fromEntries(Object.entries(a).map(([d, o]) => [d, {fp: o.fp, n: o.s.size}]))]));
}
// Those in a figure's window, and in words: "incl. the plant's own figure for loom 1 (Sushi Voile 64), whose reading is missing" ('' with none)
const bcPfIn = (P, lv, from, to) => (P.plant_figs || []).filter((x) => x.d >= from && x.d <= to && x.k.includes(lv));
const bcPfTxt = (R) => !R.length ? '' : `incl. the plant's own figure for ${pfWords(R.map((x) => ({loom: x.l, date: x.d, hg: x.q})))}, whose reading is missing`;
// A costing day's figures that rest on folding: fd = the folding days (foldDays), f = the day's own, nf = its picks made after the normal shortage. bcLeave works them again without a day in doubt (MB5)
function bcFoldPart(fd, f, nf, date) {
  const q = foldHeld(fd, date) ? fcShortQ(fd, [], date) : null;
  return {af: nf, fbd: f ? f.fbd : null, fbm: f ? f.fbm : null, fmtd: f && bcOk(f.mtd) ? f.mtd : null, ...(q && bcOk(q.ps) ? {fu: q.ps, fuh: q.at, fun: q.mdays, ...(foldNow(q.held) ? {fuc: 1} : q.held && q.held.forced ? {fuf: 1} : {})} : {})};
}
// ---- Costing side, on Actual (costing.json `days`): one record per costing day. The folding figures come from the folding
// set (days_entered where the file has it, as foldSrc: picks, afold, metres, cut and B grade are the same in both sets).
function bcCostDays(P, C, L) {
  const days = (C.days || []).filter((d) => !P.day || d.date <= P.day);
  const fsrc = (C.schema >= 2 && Array.isArray(C.days_entered) ? C.days_entered : C.days) || [];
  const FB = bcFoldBase(fsrc.filter((d) => !P.day || d.date <= P.day), C.bq, C.fold_early);   // fold_early: the app's costing, cut at 1 Nov (trimCost)
  const fdOf = new Map(FB.fd.map((x) => [x.date, x]));
  const cost = {}, lines = new Set();
  // CQF (spec 13.1): the folded cost's rupees and its picks (production after the normal folding shortage), and folding behind as at each day
  // MB3 (rebuild spec 3.F): the normal shortage at each day's held day; fu = the plant's folding % at the held day of the day (realisation and profit take each quality's own at it), fuh = its held day, fun = how many costing days it is over (fuc: folding is caught up, nothing is held; fuf: the day nearest to normal, folding off its normal for over 10 costing days)
  const FNm = foldNorm(days, FB.fd);
  for (const d of days) {
    if (!(d.picks > 0)) continue;
    const pk = d.picks * 1e5, f = fdOf.get(d.date), B = bcBeDay(d, ldAll(L), d.date), ln = {}, fnx = FNm.get(d.date) || {}, bg = d.bgrade || {}, fr = (bcOk(bg.loss) ? bg.loss : 0) - (bcOk(bg.rev) ? bg.rev : 0) + (bcOk(d.cut) ? d.cut : 0);
    for (const x of d.lines || []) if (x && x.n && bcOk(x.a)) { ln[x.n] = x.a; lines.add(x.n); }
    // MB1 (change 4): tot = the day's rupees themselves (costTot), the Total cost tile; cost is worked back from the cost per pick, rounded, and stays that figure's base
    cost[d.date] = {pk, cost: bcOk(d.cpp) ? d.cpp * pk / 100 : null, ...(bcOk(costTot(d)) ? {tot: costTot(d)} : {}), fcost: bcOk(fnx.v) ? fnx.rs : null, ...(bcOk(fnx.v) && fr ? {fr} : {}), ...bcFoldPart(FB.fd, f, bcOk(fnx.v) ? fnx.nf : null, d.date),
      bl: d.bgrade && bcOk(d.bgrade.loss) ? d.bgrade.loss : null, cut: bcOk(d.cut) ? d.cut : null, m: bcOk(d.metres) ? d.metres : null, lines: ln,
      fA: f && !f.why ? f.A + f.B + f.C : null, fP: f && !f.why ? f.P : null, fwhy: f && f.why ? f.why : null,
      bec: B.cost, bel: B.running};
  }
  P.cost = cost; P.lines = [...lines].sort();
  // MB5: what the held day and the normal shortage are worked from, so a day in doubt can be left out of them (bcFoldLess): [day, production picks and A-grade folded picks (lakh), metres, 1 = one of the days above]
  const act = new Set(days.map((d) => d.date)), first = fsrc.length ? fsrc.reduce((a, d) => (d.date < a ? d.date : a), fsrc[0].date) : '', raw = (C.fold_early || []).filter((d) => d.date < first).concat(fsrc.filter((d) => !P.day || d.date <= P.day)), had = new Set(raw.map((d) => d.date));
  P.fb = Object.assign({}, FB, {raw: raw.concat(days.filter((d) => !had.has(d.date))).map((d) => [d.date, d.picks ?? null, d.afold ?? null, d.metres ?? null, act.has(d.date) ? 1 : 0]).sort((a, b) => a[0].localeCompare(b[0]))});
}
// The folding figures without those of the days in S (MB5): each day's month to date, how far folding was behind and the normal shortage as at it, then every held day from them → {fd, nf: day → its picks made after the normal shortage}
function bcFoldLess(P, S) {
  const R = P.fb.raw.map(([date, picks, afold, metres, act]) => ({date, picks, afold: S.has(date) ? null : afold, metres, act})), at = new Map(R.map((d, i) => [d.date, i])), N = foldNorm(R), run = {};
  const fd = P.fb.fd.map((x) => { const ym = x.date.slice(0, 7), m = run[ym] || (run[ym] = {f: 0, P: 0, n: 0}), out = S.has(x.date), y = out ? {date: x.date, why: 'left out', s: null} : x; if (!y.why) { m.f += x.A + x.B + x.C; m.P += x.P; m.n += 1; }
    return Object.assign({}, y, {mtd: m.P > 0 ? 1 - m.f / m.P : null, mtdDays: m.n}, foldAsAt(R, at.get(x.date), N)); });
  return {fd, nf: new Map([...foldNorm(R.filter((d) => d.act), fd)].map(([d, x]) => [d, x.nf]))};
}
// ---- Money: the priced loom-day rows at no shrinkage (fcAnalyse, As sold, costs on Actual, the loom cost basis), worked
// again at each window's own folding figures by bcMoneyAt. The loom data's loom-days (as the realisation notice reads
// them) from the 1st of the month before the first costing month (each quality's own last month's figure needs it).
// Round E2: and each row's B grade valuation (its metres, the rupees they give up, its source; no rate a metre is kept)
// Round GL1: and 'guess' (the guessed link a row is priced on; kept only on such a row, so a pack with no guess is as before)
const BC_ROW_KEEP = ['date', 'loom', 'hg', 'hg0', 'width', 'picks', 'gap', 'real0', 'sale0', 'metres', 'afB', 'afC', 'costed', 'lcost', 'bcharge', 'profit_lc', 'lcost_gap', 'lc_gap', 'lrun', 'lc_norun', 'synth', 'lpicks', 'bm', 'bsp', 'bmv', 'bv', 'bg0', 'bsrc', 'bwhy', 'guess', 'noair', 'plant'];
function bcMoneyBase(P, inp, L, C) {
  P.money = null;
  if (!inp.masters) return;
  const cdays = Object.keys(P.cost).sort();
  if (!cdays.length) return;
  const m0 = bcPrevMonth1(cdays[0]);
  const lds = ldAll(L).filter((x) => x.date >= m0 && (!P.day || x.date <= P.day))
    .map((x) => ({date: x.date, loom: x.loom, width: String(x.width || ''), hg: x.hg || 'Unassigned', hg0: x.hg0 || '', fpicks: x.fpicks || 0, styles: x.styles || [], ...(x.plant ? {plant: true, metres: x.metres} : {})}));
  const qld = lds.filter((x) => !x.plant).map((x) => ({date: x.date, loom: x.loom, width: x.width, hg: x.hg, hg0: x.hg0, fpicks: x.fpicks}));
  const M = fcMasters(inp.masters), costing = (C.days || []).filter((d) => !P.day || d.date <= P.day);
  const reg = (C.bq && C.bq.reg) || [], rows = fcAnalyse({M, loomdays: lds, costing, reg, basis: FC_ASSOLD, running: bcRunning(ldAll(L)), comp: bcComp(L.power), fold: P.fb.fold, s: 0});
  // Round E2 (call 1): each B grade metre valued at its quality's folded cost per pick, month to date as at the brief's day, on
  // Actual (C.days), at each quality's own folding % (last month's: as closed or held, MB3), as the screens' fxBfc
  const T = P.day || cdays[cdays.length - 1], Q = fcShortQ(P.fb.fd, qld, T), m1 = fcAddDays(T.slice(0, 7) + '-01', -1), Qp = fcShortQPeriod(P.fb.fd, qld, m1.slice(0, 8) + '01', m1, T, P.fb.picks);
  fcBSet(rows, fcBFold(rows, reg, P.fb.fold, fcSOk(Q) ? Q : null, T, fcSOk(Qp) ? Qp : null));
  const keep = rows.map((r) => { const o = {}; for (const k of BC_ROW_KEEP) if (r[k] !== undefined && r[k] !== null) o[k] = r[k]; return o; });
  const priced = {};
  for (const r of keep) if (!r.gap) priced[r.date] = true;
  // CQ4: each row's loom-day against its benchmark (fb) and target (ft): the picks at the reference ÷ its picks; gb, gc = the parts from beam stops and changeover shifts
  const bmE = new Map((L.benchmarks || []).map((b) => [String(b.width) + '|' + b.hg, b.erpm])), TG = inp.tg || {}, gp = new Map(), f6 = (v) => +v.toPrecision(9);
  for (const x of L.loomdays || []) {
    if (!(x.run > 0) || !x.hg || x.hg === 'Unassigned') continue; const q = String(x.width) + '|' + x.hg, t = TG[q], b = gapParts(L, x, bmE.get(q)), g = t && t.rpm != null && t.rpm !== '' && bcOk(+t.rpm) ? gapParts(L, x, +t.rpm * erpmTgt()) : null, o = {};
    if (b) { o.fb = f6(b.f); if (b.chg != null) { o.gb = f6(b.beam); o.gc = f6(b.chg); } } if (g) o.ft = f6(g.f);
    gp.set(x.date + '|' + x.loom + '|' + x.hg, o);
  }
  for (const r of keep) if (!r.gap && !r.plant) Object.assign(r, gp.get(r.date + '|' + r.loom + '|' + r.hg));
  // MB4: for what a loom-day earns and the price a quality needs: fix (the loom's share of what runs either way, ₹), the record it is valued on, pv0 (the part of its sale value that moves with the
  // price, ₹) and px, its price against that record's last one, only where another: rupees and a ratio, so still no rate a metre is kept
  const lastP = new Map(); for (const r of rows) if (!r.gap && r.price > 0) { const o = lastP.get(r.fabric); if (!o || r.date > o.d) lastP.set(r.fabric, {d: r.date, p: r.price}); }
  rows.forEach((r, i) => { const o = keep[i]; if (r.fix != null && r.profit_lc != null) o.fix = f6(r.fix); if (r.gap || !(r.pv0 > 0)) return; o.fabric = r.fabric; o.pv0 = f6(r.pv0); const x = r.price / lastP.get(r.fabric).p; if (Math.abs(x - 1) > 1e-9) o.px = f6(x); });
  P.money = {rows: keep, qld, priced};
}
// ---- WD3 (section 6): each quality's and loom's hours lost to weft and warp and powered down, by day (calc.js stopTrend): P.hrs[level][day] = [n, wt, off, kw, weft, warp, k]
// (loom-days and their weight, minutes off, the weight of the loom-days whose minutes are told, their weft and warp minutes, how many)
const bcHrsOf = (m) => Object.fromEntries([...m].map(([d, o]) => [d, [o.n, o.wt, o.off, o.kw, o.weft, o.warp, o.k].map((v) => bcOk(v) ? +v.toFixed(2) : null)]));
function bcHours(P, L) {
  const R = stopDays(L, P.days); P.hrs = {}; if (!R.length) return;
  for (const [lv, o] of Object.entries(P.levels)) if (o.kind === 'loom' || o.kind === 'quality') { const m = stopTrend(L, R, o.kind === 'loom' ? {kind: 'loom', loom: +lv.slice(2)} : {kind: 'hg', w: o.width, hg: o.hg}); if (m.size) P.hrs[lv] = bcHrsOf(m); }
}
function bcHoursFig(P, fig, lv, ds) {
  const i = {weft: 4, warp: 5, off: 2}[BC_FIGS[fig].hl], H = (P.hrs || {})[lv] || {}, K = ds.map((d) => H[d]).filter((h) => h && (i === 2 ? h[0] > 0 : h[6] > 0)); if (!K.length) return {v: null, n: 0, of: ds.length, w: 0};
  // one day: that day's own hours, as its point on the Trend; more: the hours ÷ the days, a day with a shut (or cut) shift a half
  const w = K.length === 1 ? K[0][i === 2 ? 0 : 6] : K.reduce((a, h) => a + h[i === 2 ? 1 : 3], 0);
  return {v: K.reduce((a, h) => a + h[i], 0) / 60 / w, n: K.length, of: ds.length, w};
}
// ---- WD3 (section 6a): since a loom's present beam went on (calc.js beamPeriod), the same period as the screens'. P.bsp[loom] = {s (state), on: [day, shift], from, n (days), w (as whole
// days), txt (the words), why, next, and for a change day that counts one shift: cut (the day), part, util, hrs (that day's own records), share (by quality, of its picks)}
function bcBeamSince(P, L, TG) {
  if (!L.beams || typeof beamPeriod !== 'function' || !P.day) return;
  const out = {}, R = [], U = [], save = 'ask the plant to save the monitor\'s sheet as BEAM BALANCE in that day\'s folder';
  for (const lv of Object.keys(P.levels)) {
    if (P.levels[lv].kind !== 'loom') continue; const n = +lv.slice(2), p = beamPeriod(L, n, P.day), o = out[n] = {s: p.state}; if (p.on) o.on = [p.on.day, p.on.sh];
    if (!p.days.length) { Object.assign(o, beamNoWhy(p, save)); continue; }
    Object.assign(o, {from: p.days[0], n: p.days.length, w: p.w, txt: beamSince(p)}); if (!p.cut) continue;
    const C = lqOf(L, n, p.cut.day).map((x) => shiftRec(L, x, p.cut.sh)).filter(Boolean), q = stopShift(L, {loom: n, date: p.cut.day}, p.cut.sh);
    o.cut = p.cut.day; o.share = Object.fromEntries(C.map((x) => [x.hg, x.share])); R.push(...C);
    if (q) U.push({date: p.cut.day, loom: n, width: P.levels[lv].width, off: q.off, stop: STOP_PARTS.reduce((a, k) => a + (k === 'run' || k === 'off' || k === 'miss' ? 0 : q[k]), 0)});
    const h = bcHrsOf(stopTrend(L, stopDaysBeam(L, [p]).filter((r) => r.d === p.cut.day), {kind: 'loom', loom: n}))[p.cut.day]; if (h) o.hrs = h;
  }
  const Q = {days: P.days}; bcLoomParts(Q, L, TG, R, U);
  for (const [n, o] of Object.entries(out)) if (o.cut) { const a = (Q.parts['l|' + n] || {})[o.cut], u = (Q.util['l|' + n] || {})[o.cut]; if (a) o.part = Object.assign(a, {hf: 0.5}); if (u) o.util = Object.assign(u, {hf: 0.5}); }
  P.bsp = out;
}
// The figures that can be read since a beam changeover (the 14-day grades, the beam's own hours and the changeover hours cannot)
const BC_SINCE = ['picks', 'eff', 'rpm', 'erpm', 'erpm_gap_t', 'erpm_gap_b', 'erpm_t', 'erpm_b', 'cfm', 'air_cfm', 'apk', 'main', 'warp', 'warp_rate', 'warp_ld', 'weft', 'weft_rate', 'weft_ld', 'weft_h', 'weft_hl', 'warp_hl', 'off_hl', 'off_h', 'lost_h',
  'eff_ro', 'rpm_ro', 'erpm_ro', 'cfm_ro', 'apk_ro', 'warp_ro', 'weft_ro', 'warp_ldro', 'weft_ldro', 'sale', 'real', 'real_fp', 'profit', 'profit_fp', 'cost_fp', 'cost_lf', 'cost_lc', 'real_ld', 'profit_ld', 'earns_ld', 'coverage'];
// → {P (the pack with that loom's change day cut), from, to, n, txt, half (the change day), why, next}; P null with why when there is no figure yet
function bcSince(P, lv) {
  const none = (why, next) => ({P: null, why, next});
  if (bcLvKind(String(lv || '')) !== 'loom') return none('since beam changeover is a loom\'s own period: a quality, a width or the floor has no one beam', 'ask about a loom, or over dates');
  if (!P.bsp) return none('no beam balance file read yet', 'ask over dates');
  const n = String(lv).slice(2), b = P.bsp[n]; if (!b) return none(`there is no loom ${n} in the data`, 'use find to get its id'); if (!b.from) return none(b.why, b.next);
  const c = bcC(P); if (!c.sb) c.sb = new Map(); if (c.sb.has(lv)) return c.sb.get(lv);
  let Q = P;
  if (b.cut) {
    const set = (o, v) => { const a = Object.assign({}, (P[o] || {})[lv]); if (v) a[b.cut] = v; else delete a[b.cut]; return Object.assign({}, P[o], {[lv]: a}); };
    Q = Object.assign({}, P, {parts: set('parts', b.part), util: set('util', b.util), hrs: set('hrs', b.hrs)});
    if (P.pf) Q.pf = set('pf', null);   // MB2: a day cut to one shift counts what that shift's own rows say
    if (P.money) Q.money = Object.assign({}, P.money, {rows: P.money.rows.map((r) => String(r.loom) !== n || r.date !== b.cut ? r : r.plant ? null : b.share[r.hg] > 0 ? fcShareRow(r, b.share[r.hg]) : null).filter(Boolean)});
  }
  const o = {P: Q, from: b.from, to: P.day, n: b.n, txt: b.txt, half: b.cut || null, state: b.s};
  c.sb.set(lv, o); return o;
}
const bcPrevMonth1 = (d) => { const [y, m] = d.slice(0, 7).split('-').map(Number); return m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, '0')}-01`; };

// ================================================================ 4. A figure over any window
// Caches live off the pack (never written into it), so a pack read back from JSON works the same.
const BC_CACHE = new WeakMap();
const bcC = (P) => { let c = BC_CACHE.get(P); if (!c) BC_CACHE.set(P, c = {m: new Map(), f: new Map()}); return c; };
// The days of a window that hold the side's data (loom days, costing days)
const bcWinDays = (P, side, from, to) => (side === 'cost' || side === 'money' ? Object.keys(P.cost).sort() : P.days).filter((d) => d >= from && d <= to);
// The folding figures a money window is worked at, as the screens' fxSPer: within the brief day's month, each quality's own
// as at the brief day (fcShortQ); otherwise the period's (fcShortQPeriod: one month as at its last day with a figure, across
// months each quality's months weighted by its picks in the period).
function bcSAt(P, from, to) {
  const T = P.day, mo = (d) => String(d).slice(0, 7), fd = P.fb.fd, q = P.money.qld;
  const Q = mo(from) === mo(T) && mo(to) === mo(T) ? fcShortQ(fd, q, T) : fcShortQPeriod(fd, q, from, to, T, P.fb.picks);
  return fcSOk(Q) ? Q : null;
}
// The window's rows at its own folding figures (cached by window)
function bcMoneyAt(P, from, to) {
  const c = bcC(P), k = from + '|' + to;
  if (!c.m.has(k)) {
    const S = bcSAt(P, from, to), R = fcAtS(P.money.rows.filter((r) => r.date >= from && r.date <= to), S);
    c.m.set(k, R);
  }
  return c.m.get(k);
}
const bcLvRow = (lv) => { const k = bcLvKind(lv), p = String(lv).split('|');
  return k === 'floor' ? () => true : k === 'width' ? (r) => String(r.width) === p[1] : k === 'quality' ? (r) => String(r.width) === p[1] && r.hg === p.slice(2).join('|') : (r) => String(r.loom) === p[1]; };
// The window's figure: {v, n (days with a figure), of (days in the window), w (its weight: picks, A-grade folded picks,
// loom-days, as the figure is worked)}; v null with no figure (never 0).
function bcFig(P, fig, lv, from, to) {
  const F = bcFigDef(P, fig), k = bcLvKind(lv);
  if (!F || !k || F.nb || !F.lv.includes(k)) return {v: null, n: 0, of: 0, why: 'not a figure of this level'};
  const c = bcC(P), key = fig + '|' + lv + '|' + from + '|' + to;
  if (c.f.has(key)) return c.f.get(key);
  const out = F.side === 'loom' ? bcLoomFig(P, fig, lv, from, to) : F.side === 'cost' ? bcCostFig(P, F, fig, from, to) : bcMoneyFig(P, fig, lv, from, to);
  c.f.set(key, out);
  return out;
}
function bcLoomFig(P, fig, lv, from, to) {
  if (BC_LDR[fig]) { const x = bcLoomFig(P, BC_LDR[fig], lv, from, to), v = brkPd(x.v, x.k), {k, ...o} = x; return bcOk(v) ? {...o, v, w: x.t, rate: x.v} : {...o, v: null}; }   // breaks a loom a day: the rate on the picks of a loom-day, with the rate and the number beside it
  if (BC_FIGS[fig].beam) return bcBeamFig(P, fig, lv, from, to);
  if (BC_FIGS[fig].press) return bcLineFig2(P, fig, from, to);   // CQ4
  const ds = P.days.filter((d) => d >= from && d <= to), D = P.parts[lv] || {};
  if (fig === 'floor_p') { const v = ds.filter((d) => bcOk(P.press[d])).map((d) => P.press[d]); return {v: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, n: v.length, of: ds.length, w: v.length}; }
  if (fig === 'off_h' || fig === 'lost_h') {
    const U = (P.util || {})[lv] || {}; let off = 0, st = 0, k = 0, kw = 0;
    for (const d of ds) { const u = U[d]; if (!u) continue; off += u.off; st += u.stop; k++; kw += u.hf || 1; }   // hf (WD3): a day cut to the shift after a beam change is a half
    return k ? {v: (fig === 'off_h' ? off : off + st) / 60 / kw, n: k, of: ds.length, w: fig === 'off_h' ? off : off + st} : {v: null, n: 0, of: ds.length, w: 0};
  }
  if (fig === 'chg_h') {
    const C = (P.cdays || []).filter((d) => d >= from && d <= to), p = String(lv).split('|'), k = bcLvKind(lv); if (!C.length) return {v: null, n: 0, of: ds.length, w: 0, why: 'the data does not hold each shift\'s rows'};
    const t = (P.chgs || []).reduce((a, c) => a + (c.d >= from && c.d <= to && bcOk(c.h) && (k === 'floor' || (k === 'width' ? c.w === p[1] : String(c.l) === p[1])) ? c.h : 0), 0);
    return {v: t / C.length, n: C.length, of: ds.length, w: t};
  }
  if (BC_FIGS[fig].wf) return bcWeftFig(P, fig, lv, from, to);   // CQ3
  if (BC_FIGS[fig].hl) return bcHoursFig(P, fig, lv, ds);   // WD3
  if (fig === 'weft' || fig === 'weft_rate' || fig === 'weft_h') {
    const k = fig === 'weft_h' ? 'fk' : 'fq', R = ds.filter((d) => D[d] && D[d][k] > 0).map((d) => D[d]), t = (z) => R.reduce((a, o) => a + o[z], 0), n = R.length, nw = R.reduce((a, o) => a + (o.hf || 1), 0); if (!n) return {v: null, n: 0, of: ds.length, w: 0};
    return fig === 'weft' ? {v: t('fb') / nw, n, of: ds.length, w: t('fb')} : fig === 'weft_h' ? {v: t('fm') / 60 / nw, n, of: ds.length, w: t('fm')} : {v: t('fb') / t('fq') * 1e5, n, of: ds.length, w: t('fq'), nb: t('fb'), t: t('ft'), k: brkK(t('fq'), t('ft'))};
  }
  if (BC_ASRUN[fig]) {
    if (!P.ro) return {v: null, n: 0, of: ds.length, w: 0, why: 'the data does not hold each shift\'s rows'};
    const X = {xr: 0, xs: 0, xp: 0, xf: 0, xa: 0, xw: 0, xb: 0, xq: 0, xt: 0}; let n = 0; for (const d of ds) { const o = D[d]; if (!o || !(o.xr > 0)) continue; n++; for (const k of Object.keys(X)) X[k] += o[k]; }
    if (!(X.xr > 0) || X.xr < CQ_MIN_H * 60) return {v: null, n: 0, of: ds.length, w: 0, low: X.xr / 60, why: `under ${CQ_MIN_H} running hours left in the window (${(X.xr / 60).toFixed(1)} h) once changeovers, beam stops and shut shifts are taken out`};
    const [v, w] = {eff_ro: [100 * X.xr / (X.xr + X.xs), X.xr + X.xs], rpm_ro: [X.xp / X.xr, X.xr], erpm_ro: [X.xp / (X.xr + X.xs), X.xr + X.xs], cfm_ro: [X.xa / X.xr, X.xr], apk_ro: [X.xf > 0 ? 1000 * X.xa / X.xf : null, X.xf], warp_ro: [X.xp > 0 ? X.xw / X.xp * 1e5 : null, X.xp], weft_ro: [X.xq > 0 ? X.xb / X.xq * 1e5 : null, X.xq]}[fig];
    return {v: bcOk(v) ? v : null, n, of: ds.length, w, ...(BC_BRK[fig] && bcOk(v) ? fig === 'warp_ro' ? {nb: X.xw, t: X.xr + X.xs, k: brkK(X.xp, X.xr + X.xs)} : {nb: X.xb, t: X.xt, k: brkK(X.xq, X.xt)} : {})};   // nb: the breaks the rate is worked on
  }
  const F0 = (P.pf || {})[lv];
  if (F0 && (fig === 'picks' || fig === 'looms')) {   // MB2: with the plant's own figures, on every day with either
    let n = 0, nw = 0, fp = 0, l = 0; for (const d of ds) { const o = D[d], q = F0[d]; if (!o && !q) continue; n++; nw += (o && o.hf) || 1; fp += (o ? o.fp : 0) + (q ? q.fp : 0); l += (o ? o.looms : 0) + (q ? q.n : 0); }
    return !n ? {v: null, n: 0, of: ds.length, w: 0} : fig === 'picks' ? {v: fp / PICK_LAKH / nw, n, of: ds.length, w: fp} : {v: l / n, n, of: ds.length, w: l};
  }
  const S = {fp: 0, p: 0, r: 0, s: 0, a: 0, wb: 0, mw: 0, mr: 0, looms: 0, gm: 0, er_m: 0, er_p: 0, er_rm: 0, bm_m: 0, bm_p: 0, bm_rm: 0};
  let n = 0, nw = 0;
  for (const d of ds) { const o = D[d]; if (!o) continue; n++; nw += o.hf || 1; for (const k of Object.keys(S)) if (bcOk(o[k])) S[k] += o[k]; }
  const r = (v, w) => ({v: bcOk(v) ? v : null, n, of: ds.length, w});
  if (!n) return {v: null, n: 0, of: ds.length, w: 0};
  switch (fig) {
    case 'picks': return r(S.fp / PICK_LAKH / nw, S.fp);
    case 'eff': return r(S.r + S.s > 0 ? 100 * S.r / (S.r + S.s) : null, S.r + S.s);
    case 'rpm': return r(S.r > 0 ? S.p / S.r : null, S.r);
    case 'erpm': return r(S.r + S.s > 0 ? S.p / (S.r + S.s) : null, S.r + S.s);
    case 'erpm_gap_t': return S.er_m > 0 ? r((S.er_p / S.er_m - S.er_rm / S.er_m) / (S.er_rm / S.er_m) * 100, S.er_m) : r(null, 0);
    case 'erpm_gap_b': return S.bm_m > 0 ? r((S.bm_p / S.bm_m - S.bm_rm / S.bm_m) / (S.bm_rm / S.bm_m) * 100, S.bm_m) : r(null, 0);
    case 'erpm_t': return S.er_m > 0 ? r(S.er_rm / S.er_m, S.er_m) : r(null, 0);
    case 'erpm_b': return S.bm_m > 0 ? r(S.bm_rm / S.bm_m, S.bm_m) : r(null, 0);
    case 'cfm': return r(S.r > 0 ? S.a / S.r : null, S.r);
    case 'air_cfm': return r(S.a / 1440 / nw, S.a);
    case 'apk': return r(S.fp > 0 ? 1000 * S.a / S.fp : null, S.fp);
    case 'main': { const nm = ds.filter((d) => D[d] && D[d].mr > 0).length;   // K4: over the run minutes and the days with a reading
      return S.mr > 0 ? {v: S.mw / S.mr, n: nm, of: ds.length, w: S.mr} : {v: null, n: 0, of: ds.length, w: 0}; }
    case 'warp': return r(S.wb / nw, S.wb);
    case 'warp_rate': return {...r(S.p > 0 ? S.wb / S.p * 1e5 : null, S.p), nb: S.wb, t: S.r + S.s, k: brkK(S.p, S.r + S.s)};
    case 'looms': return r(S.looms / n, S.looms);
  }
  return r(null, 0);
}
// BM1 (22 Dec 2026): both sides of an effective RPM gap on the gap's own loom-days, so actual, reference and gap tie: {now, ref,
// gap, n (days with one), why}. No gap: why = 'run' (the level did not run), 'min' (only loom-days under min_run_min minutes or with no head
// group) or 'ref' (it ran, and no target or benchmark is there).
function bcGapSides(P, fig, lv, from, to) {
  const k = fig === 'erpm_gap_b' || fig === 'erpm_b' ? 'bm' : 'er', D = P.parts[lv] || {};
  let m = 0, p = 0, rm = 0, gm = 0, n = 0, nf = 0;
  for (const d of P.days) { const o = d >= from && d <= to ? D[d] : null; if (!o) continue; n++; if (o[k + '_m'] > 0) nf++; m += o[k + '_m'] || 0; p += o[k + '_p'] || 0; rm += o[k + '_rm'] || 0; gm += o.gm || 0; }
  if (!(m > 0)) return {now: null, ref: null, gap: null, why: !n ? 'run' : gm > 0 ? 'ref' : 'min'};
  return {now: p / m, ref: rm / m, gap: (p / m - rm / m) / (rm / m) * 100, n: nf, why: null};
}
function bcCostFig(P, F, fig, from, to) {
  if (F.comp) return bcCompFig(P, fig, from, to);   // CQ4
  const ds = bcWinDays(P, 'cost', from, to), C = ds.map((d) => P.cost[d]);
  const ratio = (num, den) => { let a = 0, b = 0, n = 0; for (const c of C) { const x = num(c), y = den(c); if (bcOk(x) && bcOk(y) && y > 0) { a += x; b += y; n++; } } return {v: n && b > 0 ? a / b : null, n, of: ds.length, w: b}; };
  const mean = (get) => { const v = C.map(get).filter(bcOk); return {v: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, n: v.length, of: ds.length, w: v.length}; };
  const x100 = (o) => Object.assign(o, {v: bcOk(o.v) ? o.v * 100 : null});
  if (F.line) return x100(ratio((c) => c.lines[F.line], (c) => bcOk(c.lines[F.line]) ? c.pk : null));
  if (F.pace) return bcCostPace(P, F.pace, to, ds.length);   // MB4
  switch (fig) {
    case 'cpp': return x100(ratio((c) => c.cost, (c) => c.pk));
    case 'fcpp': return x100(ratio((c) => c.fcost, (c) => c.af));
    case 'cost_rs': return mean((c) => c.tot ?? c.cost);
    case 'bgrade_rs': return mean((c) => c.bl);
    case 'cut_rs': return mean((c) => c.cut);
    case 'prod_m': return mean((c) => c.m);
    case 'fold_s': return x100(ratio((c) => bcOk(c.fA) && bcOk(c.fP) ? c.fP - c.fA : null, (c) => c.fP));
    case 'fold_behind': { const last = [...ds].reverse().find((d) => bcOk(P.cost[d].fbd)); return {v: last ? P.cost[last].fbd : null, n: last ? 1 : 0, of: ds.length, w: 1, at: last || null, m: last ? P.cost[last].fbm : null}; }
    case 'fold_used': { const last = [...ds].reverse().find((d) => bcOk(P.cost[d].fu)); return {v: last ? P.cost[last].fu * 100 : null, n: last ? 1 : 0, of: ds.length, w: 1, at: last || null, held: last ? P.cost[last].fuh : null, ...(last && P.cost[last].fuf ? {forced: true} : last && P.cost[last].fuc ? {caught: true} : {})}; }
    case 'fold_mtd': { const last = [...ds].reverse().find((d) => bcOk(P.cost[d].fmtd)); return {v: last ? P.cost[last].fmtd * 100 : null, n: last ? 1 : 0, of: ds.length, w: 1, at: last || null}; }
  }
  return {v: null, n: 0, of: ds.length};
}
// CQ4: a quality's profit at its benchmark or target, and its realisation gap with its parts, over a window's priced rows (at the window's own folding figures)
const BC_GAPF = ['profit_ld_b', 'profit_ld_t', 'gap_rs', 'gap_run', 'gap_beam', 'gap_chg'];
function bcGapFig(P, fig, lv, ds, from, to) {
  const none = (why) => ({v: null, n: 0, of: ds.length, w: 0, why}), R = bcMoneyAt(P, from, to).filter(bcLvRow(lv)).filter((r) => !r.gap && r.picks > 0), g = (o, t) => t.gp > 0 ? Object.assign(o, {guessed: t.guessed}) : o;
  if (!R.length) return none('nothing priced on these days');
  if (fig.startsWith('profit_ld')) {
    const k = fig === 'profit_ld_b' ? 'fb' : 'ft', Q = R.filter((r) => bcOk(r[k])).map((r) => fcScaleRow(r, r[k])), t = Q.length ? fcSum(Q, false) : null;
    return t && t.lc_ld ? g({v: t.profit_lc_ld, n: new Set(Q.filter((r) => r.profit_lc != null).map((r) => r.date)).size, of: ds.length, w: t.lc_run_ld}, t) : none(k === 'ft' ? 'no target RPM saved, or no loom cost' : 'no benchmark, or no loom cost');
  }
  const Q = R.filter((r) => bcOk(r.fb)), S = Q.filter((r) => r.gc != null); if (!Q.length) return none('no benchmark'); if (fig !== 'gap_rs' && !S.length) return none('the data does not hold each shift\'s rows');
  const sum = (A, f) => A.reduce((a, r) => a + r.real * f(r), 0), tot = sum(Q, (r) => 1 - r.fb), beam = sum(S, (r) => r.gb), chg = sum(S, (r) => r.gc), n = new Set(Q.map((r) => r.date)).size, v = {gap_rs: tot, gap_beam: beam, gap_chg: chg, gap_run: tot - beam - chg}[fig];
  return g({v: v / n, n, of: ds.length, w: v}, fcSum(Q, false));
}
// ---- MB4: the month at this pace, as at a window's last day (monthPace, calc.js), with what it is made of: so (the month so far), sd (its days), sto (its last day), avg, a0 and a1 (the 7 plant days),
// left (days), gaps (days of the month with no figure). Costs on Actual; money at the folding figures of that month to date, as its tiles
const bcPaceOut = (p, of) => p.pace == null ? {v: null, n: 0, of, w: 0, why: p.why === 'few' ? `under ${PACE_N} plant days with a figure so far` : 'no figure in that month yet'}
  : {v: p.pace, n: p.n, of, w: 1, pace: {so: p.so, sd: p.n, sto: p.to, avg: p.avg, a0: p.a0, a1: p.a1, halves: p.halves, left: p.left, end: p.end, gaps: p.gaps}};
// The first day a pace rests on: the month's first, or the first of its 7 plant days when that is in the month before
const bcPaceFrom = (o, to) => [to.slice(0, 8) + '01', o.pace && o.pace.a0].filter(Boolean).sort()[0];
function bcCostPace(P, k, to, of) {
  const at = (get) => monthPace(Object.keys(P.cost).map((d) => ({date: d, v: get(P.cost[d]), w: bcDayWt(P, d)})), to), C = at((c) => c.tot ?? c.cost); if (k === 'cost') return bcPaceOut(C, of);
  const K = at((c) => bcOk(c.tot ?? c.cost) ? c.pk : null), r = (a, b) => bcOk(a) && b > 0 ? 100 * a / b : null, o = bcPaceOut(C, of);   // cost per pick made: the two at the same pace, the one ÷ the other
  return o.v == null ? o : Object.assign(o, {v: r(C.pace, K.pace), pace: Object.assign(o.pace, {so: r(C.so, K.so), avg: r(C.avg, K.avg)})});
}
function bcMoneyPace(P, k, lv, to, of) {
  const c = bcC(P), key = lv + '|' + to; if (!c.p) c.p = new Map();
  if (!c.p.has(key)) { const R = fcAtS(P.money.rows.filter((r) => r.date >= paceFrom(to) && r.date <= to), bcSAt(P, to.slice(0, 8) + '01', to)).filter(bcLvRow(lv)); c.p.set(key, {V: fcDayRs(R), R}); }
  const {V, R} = c.p.get(key), o = bcPaceOut(monthPace(Object.keys(V).map((d) => ({date: d, v: V[d][k], w: bcDayWt(P, d), part: !P.days.includes(d)})), to), of), f0 = bcPaceFrom(o, to), gp = o.v != null ? fcSum(R.filter((r) => r.date >= f0)).guessed : 0;   // its guesses: over the month and the 7 days of its average, as on the card
  // what it is of, as the card says: the share of the month's picks that is priced, and the loom cost not recovered inside the profit
  if (o.v != null) { const S = fcSum(R.filter((r) => r.date >= to.slice(0, 8) + '01')); Object.assign(o.pace, {priced: S.coverage}, k === 'profit' && S.unrec > 0 ? {unrec: S.unrec, np_txt: fcNpTxt(S, false)} : {}); }
  return o.v != null && gp > 0 ? Object.assign(o, {guessed: gp}) : o;
}
// LD: Σ loom cost ÷ Σ A-grade folded picks of a quality's or a loom's loom-days, priced or not, at the window's own folding figures; a loom-day with no CFM reading on a day with a
// compressor is left out, as by quality (fcFoldByQuality). A day with no loom cost or no folding figures has none
function bcCostLoom(P, lv, ds, from, to) {
  const A = bcMoneyAt(P, from, to), R = A.filter(bcLvRow(lv)), D = new Set(); let c = 0, a = 0, air = 0;
  for (const r of R) {
    const v = r.lcost ?? r.lcost_gap, s = A.s == null ? null : fcSOf(A.s, r); if (r.noair) { air++; continue; } if (!bcOk(v) || !bcOk(r.afC) || s == null) continue;
    c += v; a += (r.synth ? r.lpicks || 0 : r.picks || 0) * (1 - s) - (r.afB || 0) - r.afC; D.add(r.date);
  }
  return D.size && a > 0 ? {v: 100 * c / a, n: D.size, of: ds.length, w: a} : {v: null, n: 0, of: ds.length, w: 0, why: air ? 'no CFM reading for the loom on these days' : 'no loom cost or no folding figures on these days'};
}
function bcMoneyFig(P, fig, lv, from, to) {
  const ds = bcWinDays(P, 'money', from, to);
  if (!P.money) return {v: null, n: 0, of: ds.length, why: 'no fabric masters'};
  if (fig === 'beam_rs') return bcBeamRs(P, lv, from, to);   // BM4
  if (fig === 'weft_rs') return bcWeftFig(P, fig, lv, from, to);   // CQ3
  if (BC_GAPF.includes(fig)) return bcGapFig(P, fig, lv, ds, from, to);   // CQ4
  if (fig === 'cost_lf') return bcCostLoom(P, lv, ds, from, to);   // LD
  if (BC_FIGS[fig].pace) return bcMoneyPace(P, BC_FIGS[fig].pace, lv, to, ds.length);   // MB4
  const k = bcLvKind(lv), withU = k === 'floor' || k === 'width';
  if (fig === 'be') {
    let c = 0, l = 0, n = 0;
    for (const d of ds) { const x = P.cost[d]; if (!bcOk(x.bec) || !(x.bel > 0)) continue; c += x.bec; l += x.bel; n++; }
    return n && l > 0 ? {v: c / l, n, of: ds.length, w: l} : {v: null, n: 0, of: ds.length, w: 0};
  }
  const c = bcC(P), mk = lv + '|' + from + '|' + to;
  if (!c.s) c.s = new Map();
  if (!c.s.has(mk)) {
    const R = bcMoneyAt(P, from, to).filter(bcLvRow(lv)), ds2 = (pred) => new Set(R.filter(pred).map((r) => r.date)).size;
    const half = (pred) => new Set(R.filter((r) => r.part && pred(r)).map((r) => r.date)).size * 0.5;   // WD3: a day cut to one shift is half a day in an amount a day
    c.s.set(mk, {t: fcSum(R, withU), pd: ds2((r) => !r.gap), ld: ds2((r) => !r.gap && r.profit_lc != null), ph: half((r) => !r.gap), lh: half((r) => !r.gap && r.profit_lc != null), fd: ds2((r) => !r.gap && r.afold != null), ud: ds2((r) => r.lcost_gap != null), ad: ds2(() => true), R});
  }
  const {t, pd, ld, fd, ud, ad, ph, lh} = c.s.get(mk);
  // Round GL1 (guessed links design 6): a money figure whose priced picks include a guessed loom-day carries guessed = that
  // share of its priced picks (0 to 1); none: no key, so every figure with no guess is exactly as before
  const o = (v, n, w) => Object.assign({v: bcOk(v) ? v : null, n: bcOk(v) ? n : 0, of: ds.length, w}, bcOk(v) && t.gp > 0 ? {guessed: t.guessed} : {});
  if (fig === 'price_room' || fig === 'price_floor') {   // MB4: the price needed, as a share of the price now
    const N = fcPriceNeed(c.s.get(mk).R), x = fig === 'price_room' ? N.even : N.never;
    return x == null ? {v: null, n: 0, of: ds.length, w: 0, ...(N.why === 'not priced' ? {why: 'not priced on these days'} : {nolc: true, why: 'its price is known, but no loom-day on its latest fabric record has its loom cost and cost lines yet, so the price it needs cannot be worked out yet'})}
      : Object.assign(o(100 * (N.now - x) / N.now, N.days, N.ld), N.changed ? {price_changed: true} : {}, N.other ? {other_ld: N.other} : {});
  }
  switch (fig) {
    case 'sale': return o(pd ? t.sale / (pd - ph) : null, pd, t.priced);
    case 'real': return o(pd ? t.real / (pd - ph) : null, pd, t.priced);
    case 'real_fp': return o(t.real_fp, fd, t.afold);
    case 'profit': return o(t.profit_lc != null && ld ? t.profit_lc / (ld - lh) : null, ld, t.lc_costed);
    case 'cost_lc': return o(t.profit_lc != null && ld ? (t.lcost + t.unrec) / (ld - lh) : null, ld, t.lc_costed);   // MB1: the same days as profit
    case 'profit_fp': return o(t.profit_lc_pp, ld, t.afold_lc);
    case 'cost_fp': return o(withU ? t.cost_fp_u : t.cost_fp, ld, t.afold_lc);
    case 'real_ld': return o(t.real_ld, pd, t.priced_ld);
    case 'profit_ld': return o(t.profit_lc_ld, ld, t.lc_run_ld);
    case 'earns_ld': return o(t.earns_ld, ld, t.earns_n);   // MB4
    // MB1 (audit change 2): over every loom that ran (fcOverBe), so the gap × the looms is the profit; np = the looms not priced among them, na = those with no CFM reading, left out
    case 'over_be': return Object.assign(o(fcOverBe(t).over, ld, t.lc_run_ld), t.unrec_ld ? {np: t.unrec_ld, np_txt: fcNpTxt(t, from === to)} : {}, t.noair_ld ? {na: t.noair_ld} : {}, {over_txt: fcOverTxt(t, from === to)});
    case 'unrec': return o(ud ? t.unrec / ud : null, ud, t.unrec_ld);
    case 'coverage': return o(t.coverage != null ? t.coverage * 100 : null, ad, t.picks);
  }
  return {v: null, n: 0, of: ds.length};
}
// One value a day over a window: [[date, v], …] (v null on a day with no figure)
function bcDaily(P, fig, lv, from, to) {
  const F = bcFigDef(P, fig); if (!F) return [];
  return bcWinDays(P, F.side, from, to).map((d) => [d, bcFig(P, fig, lv, d, d).v]);
}

// ---- MB5 (Divyam, 26 Dec 2026; app audit change 34): one comparison for every arrow: the average of the 7 plant days before the day, the same days as the
// tiles on Actions, Costing and Realisation (calc.js priorPlant). {from, to, n} or null with no earlier day. A pack made before MB5 has no `before7`, and is
// checked and drawn by the rules it was written under.
function bcPrior(P, day) {
  const c = bcC(P); if (!c.pr) c.pr = new Map(); if (c.pr.has(day)) return c.pr.get(day);
  const B = day ? priorPlant(P.days, Object.entries(P.cost || {}).filter(([, c]) => c.pk > 0).map(([date, c]) => ({date, picks: c.pk})), day) : [];
  const o = B.length ? {from: B[0], to: B[B.length - 1], n: B.length} : null; c.pr.set(day, o); return o;
}
// A figure's average over those days → {v, n (days with a figure)}: a rate from the days' own totals (bcFig); an amount or a figure as at a day from the days' own
// values, a loom-side amount with a shut shift's day counting a half (as Actions counts it) and set against the day's own part of a whole day
const BC_WHOLE = ['looms', 'floor_p'], BC_MADE = ['prod_m'];   // BC_MADE: the costing file's metres are output too, so they go by the half day as its picks do
// of: a level above this one, whose move is told in parts: a day it has a figure for and this level none is a 0 (a quality that did not run), so the parts add up to the move
function bcAvg7(P, fig, lv, day = P.day, of = null) {
  const F = bcFigDef(P, fig), B = bcPrior(P, day); if (!F || !B) return {v: null, n: 0};
  if (F.agg === 'ratio') { const x = bcFig(P, fig, lv, B.from, B.to); return {v: x.v, n: x.n}; }
  const half = (F.side === 'loom' ? F.agg === 'mean' && !BC_WHOLE.includes(fig) : BC_MADE.includes(fig)), wt = (d) => half && bcIsShut(P, d) ? 0.5 : 1;
  const on = of ? new Set(bcDaily(P, fig, of, B.from, B.to).filter((x) => bcOk(x[1])).map((x) => x[0])) : null, r = priorMean(bcDaily(P, fig, lv, B.from, B.to).map(([d, v]) => [on && on.has(d) && !bcOk(v) ? 0 : v, wt(d)]), wt(day));
  return wt(day) < 1 ? Object.assign(r, {half: true}) : r;   // half: the day had one shift shut, so v is half an average day
}
// Is this window the 7 plant days before a one-day claim? (packs of MB5 on)
function bcIs7(P, c) {
  if (!P.before7 || !c || c.from !== c.to || !c.vs) return false;
  const B = bcPrior(P, c.to); return !!B && c.vs.from === B.from && c.vs.to === B.to;
}

// ================================================================ 5. The figures and levels in the pack, and every series
function bcFigList(P) {
  const o = {};
  // CQ2: data made before the shift rows: the figures that need them are not in the pack at all, never listed empty
  for (const [k, f] of Object.entries(BC_FIGS)) if ((P.ro || !(f.ro || f.wf || f.press || f.gs || k === 'chg_h')) && (P.comp || !f.comp)) o[k] = {name: f.name, unit: f.unit, dp: f.dp, side: f.side, agg: f.agg, good: f.good, add: !!f.add, lv: f.lv};
  for (const n of P.lines) { const f = bcLineFig(n); o['line:' + n] = {name: f.name, unit: f.unit, dp: f.dp, side: f.side, agg: f.agg, good: f.good, add: false, lv: f.lv}; }
  return o;
}
function bcLvOf(P, kind) {
  if (kind === 'floor') return ['floor'];
  const c = bcC(P); if (!c.lv) c.lv = {};
  if (!c.lv[kind]) c.lv[kind] = Object.keys(P.levels).filter((lv) => P.levels[lv].kind === kind).sort((a, b) => a.localeCompare(b, 'en', {numeric: true}));
  return c.lv[kind];
}
// Every figure at every level it exists on, one value a day, from the first day of its side to the brief's day. A figure
// with no value at all on a level is left out. {fig: {lv: [[date, v], …]}}
function bcSeriesAll(P) {
  const out = {};
  if (!P.day) return out;
  for (const fig of Object.keys(P.figs)) {
    const F = bcFigDef(P, fig);
    if (F.side === 'money' && !P.money) continue;
    if (F.hl || F.ask) continue;   // WD3, MB4: worked when asked (bcFig), not scanned
    const d0 = (F.side === 'loom' ? P.days : Object.keys(P.cost).sort())[0];
    if (!d0) continue;
    for (const kind of F.lv) for (const lv of bcLvOf(P, kind)) {
      const s = bcDaily(P, fig, lv, d0, P.day);
      if (s.some((x) => bcOk(x[1]))) (out[fig] || (out[fig] = {}))[lv] = s.map((x) => [x[0], bcOk(x[1]) ? +x[1].toPrecision(10) : null]);
    }
  }
  return out;
}

// ================================================================ 6. Statistics a claim can carry
// claim = {fig, lv, from, to, stat, value, vs: {from, to} (change, pct_change, mix, rate), dir ('up' | 'down' | 'above' |
// 'below', streak), line (above / below), order ('desc' | 'asc', rank), of (the parent level, share)}
const BC_STATS = ['value', 'change', 'pct_change', 'slope', 'streak', 'rank', 'highest', 'lowest', 'share', 'mix', 'rate', 'days', 'total'];
// Shown decimals of a stat on a figure (the check compares within half of the last shown digit)
function bcStatDp(P, c) {
  const F = bcFigDef(P, c.fig) || {dp: 2};
  if (['streak', 'rank', 'days'].includes(c.stat)) return 0;
  if (['pct_change', 'share'].includes(c.stat)) return 1;
  if (c.stat === 'slope') return F.dp + 1;
  return F.dp;
}
function bcSlope(pts) {
  const v = pts.filter((x) => bcOk(x[1]));
  if (v.length < BC_MIN_SLOPE) return null;
  const t0 = Date.parse(v[0][0]), xs = v.map((x) => (Date.parse(x[0]) - t0) / 864e5), ys = v.map((x) => x[1]);
  const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  if (!(sxx > 0)) return null;
  const b = sxy / sxx; let se = 0; for (let i = 0; i < n; i++) se += (ys[i] - my - b * (xs[i] - mx)) ** 2;
  const sd = n > 2 ? Math.sqrt(se / (n - 2) / sxx) : null;
  return {b, t: sd > 0 ? b / sd : (b !== 0 ? Infinity : 0), n};
}
function bcStreak(pts, dir, line) {
  const v = pts.filter((x) => bcOk(x[1])).map((x) => x[1]);
  let n = 0;
  for (let i = v.length - 1; i >= 0; i--) {
    const okd = dir === 'up' ? i > 0 && v[i] > v[i - 1] : dir === 'down' ? i > 0 && v[i] < v[i - 1] : dir === 'above' ? v[i] > line : dir === 'below' ? v[i] < line : false;
    if (!okd) break; n++;
  }
  return n;
}
// A claim's value (null when the figure is a gap); {v, why} where why names a reason it cannot be worked
function bcStat(P, c) {
  const F = bcFigDef(P, c && c.fig);
  if (!F) return {v: null, why: `no figure ${c && c.fig}`};
  const k = bcLvKind(c.lv);
  if (!k || !F.lv.includes(k)) return {v: null, why: `${F.name} is not worked on ${bcLvName(c.lv)}`};
  if (k !== 'floor' && !P.levels[c.lv]) return {v: null, why: `no level ${c.lv} in the pack`};
  if (!/^\d{4}-\d\d-\d\d$/.test(c.from || '') || !/^\d{4}-\d\d-\d\d$/.test(c.to || '') || c.from > c.to) return {v: null, why: 'the window needs from ≤ to, as YYYY-MM-DD'};
  if (c.since != null) {   // WD3 (6a): since: 'beam' = the loom's own period since its beam changeover
    if (c.since !== 'beam') return {v: null, why: 'since is beam (since the loom\'s beam changeover) or left out'};
    if (!BC_SINCE.includes(c.fig)) return {v: null, why: `${F.name} is not worked since a beam changeover`};
    if (!['value', 'days'].includes(c.stat)) return {v: null, why: 'since a beam changeover takes the statistic value or days'};
    const S = bcSince(P, c.lv); if (!S.P) return {v: null, why: S.why};
    if (c.from !== S.from || c.to !== S.to) return {v: null, why: `${bcLvName(c.lv)}'s beam changeover: its window is ${S.from} to ${S.to}`};
    P = S.P;
  }
  if (P.day && c.to > P.day) return {v: null, why: 'the window ends after the brief\'s day'};
  if (F.nb) return nbStat(P, c, F);   // MB7: a figure of an item of P.nb
  if ((k === 'loom' || F.side === 'money') && P.days.length && (c.from < P.days[0] || (c.vs && c.vs.from && c.vs.from < P.days[0]))) return {v: null, why: `${F.side === 'money' ? 'money' : 'loom'} figures reach back to ${P.days[0]} only (the loom data's 60 days)`};
  const W = (f, t) => bcFig(P, c.fig, c.lv, f, t);
  const pts = () => bcDaily(P, c.fig, c.lv, c.from, c.to);
  const vs = () => bcIs7(P, c) ? bcAvg7(P, c.fig, c.lv, c.to) : c.vs && c.vs.from && c.vs.to ? W(c.vs.from, c.vs.to) : null;   // MB5: the tiles' own average
  switch (c.stat) {
    case 'value': return {v: W(c.from, c.to).v};
    case 'days': return {v: W(c.from, c.to).n};
    case 'total': { if (!F.add || F.notot) return {v: null, why: `${F.name} cannot be totalled`}; const w = W(c.from, c.to); return {v: bcOk(w.v) ? w.v * w.n : null}; }
    case 'change': case 'pct_change': {
      const a = W(c.from, c.to).v, b0 = vs(); if (!b0) return {v: null, why: 'a change needs vs: {from, to}'};
      const b = b0.v; if (!bcOk(a) || !bcOk(b)) return {v: null};
      return {v: c.stat === 'change' ? a - b : (b !== 0 ? (a - b) / Math.abs(b) * 100 : null)};
    }
    case 'slope': { const s = bcSlope(pts()); return {v: s ? s.b : null, why: s ? null : `a slope needs ${BC_MIN_SLOPE} days with a figure`}; }
    case 'streak': { if (!['up', 'down', 'above', 'below'].includes(c.dir)) return {v: null, why: 'a streak needs dir up, down, above or below'}; if ((c.dir === 'above' || c.dir === 'below') && !bcOk(c.line)) return {v: null, why: 'above / below needs a line'}; return {v: bcStreak(pts(), c.dir, c.line)}; }
    case 'highest': case 'lowest': { const v = pts().map((x) => x[1]).filter(bcOk); return {v: v.length ? (c.stat === 'highest' ? Math.max(...v) : Math.min(...v)) : null}; }
    case 'rank': {
      const me = W(c.from, c.to).v; if (!bcOk(me)) return {v: null};
      const all = bcLvOf(P, k).map((lv) => bcFig(P, c.fig, lv, c.from, c.to).v).filter(bcOk);
      const desc = c.order !== 'asc';
      return {v: 1 + all.filter((x) => desc ? x > me + 1e-12 : x < me - 1e-12).length};
    }
    case 'share': {
      if (!F.add || F.noshare) return {v: null, why: `${F.name} is not a figure that shares out (a share needs picks, air, rupees of sale or realisation, breaks or hours)`};
      const of = c.of || 'floor', mine = (P.levels[c.lv] || {}).width;
      if (!(of === 'floor' || (k !== 'width' && mine && of === 'w|' + mine)) || of === c.lv) return {v: null, why: `a share is of the floor or of the level's own width${mine ? ` (w|${mine})` : ''}`};
      const a = W(c.from, c.to), b = bcFig(P, c.fig, of, c.from, c.to);
      if (!bcOk(a.v) || !bcOk(b.v)) return {v: null};
      const ta = a.v * a.n, tb = b.v * b.n;
      return {v: tb !== 0 ? ta / tb * 100 : null};
    }
    case 'mix': case 'rate': {
      if (!['real_fp', 'profit_fp', 'cost_fp'].includes(c.fig) || !['floor', 'width'].includes(k)) return {v: null, why: 'mix and rate are worked for realisation, profit and folded cost per folded pick on the floor or a width'};
      if (!c.vs) return {v: null, why: 'mix and rate need vs: {from, to}'};
      const m = bcMixRate(P, c.fig, c.lv, c.vs, {from: c.from, to: c.to});
      return {v: m ? m[c.stat] : null};
    }
  }
  return {v: null, why: `no statistic ${c.stat}`};
}
// The move of a per-folded-pick figure between two windows split into the qualities' own rate moves (each at its new share of
// A-grade folded picks) and the rest (mix: the shares moving, qualities in one window only, and on the floor or a width the
// loom cost not recovered): rate = Σ w_new (r_new − r_old) over qualities in both; mix = the change − rate.
function bcMixRate(P, fig, lv, a, b) {
  const tot0 = bcFig(P, fig, lv, a.from, a.to).v, tot1 = bcFig(P, fig, lv, b.from, b.to).v;
  if (!bcOk(tot0) || !bcOk(tot1)) return null;
  const w = lv === 'floor' ? null : lv.split('|')[1];
  const qs = bcLvOf(P, 'quality').filter((q) => !w || q.split('|')[1] === w);
  const rows = (x) => qs.map((q) => ({q, f: bcFig(P, fig, q, x.from, x.to)})).filter((o) => bcOk(o.f.v) && o.f.w > 0);
  const R0 = new Map(rows(a).map((o) => [o.q, o.f])), R1 = rows(b), W1 = R1.reduce((s, o) => s + o.f.w, 0);
  let rate = 0;
  for (const o of R1) { const z = R0.get(o.q); if (z && W1 > 0) rate += o.f.w / W1 * (o.f.v - z.v); }
  return {change: tot1 - tot0, rate, mix: tot1 - tot0 - rate};
}

// ================================================================ 7. The scan: candidates for the brief
// Robust distance of a value from its own history: (v − median) ÷ (1.4826 × MAD); null with under 5 days or no spread.
function bcRobust(hist, v) {
  const h = hist.filter(bcOk); if (h.length < 5 || !bcOk(v)) return null;
  const med = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const m = med(h), mad = med(h.map((x) => Math.abs(x - m)));
  return mad > 0 ? (v - m) / (1.4826 * mad) : null;
}
// Rupees a day a move of a figure is worth, where it converts (money as it is; a cost per pick × the day's picks)
function bcRs(P, fig, lv, dv) {
  const F = bcFigDef(P, fig); if (!F || !bcOk(dv)) return null;
  if (F.side === 'money') {
    if (F.unit.startsWith('₹ a day')) return Math.abs(dv);
    if (F.unit === 'paise per folded pick') { const a = bcFig(P, fig === 'real_fp' ? 'real_fp' : 'profit_fp', lv, P.day, P.day).w; return bcOk(a) ? Math.abs(dv) * a / 100 : null; }
    if (F.unit === '₹ a loom a day' && lv === 'floor') { const l = bcFig(P, 'looms', 'floor', P.day, P.day).v; return bcOk(l) ? Math.abs(dv) * l : null; }
    return null;
  }
  if (F.side === 'cost' && F.unit.startsWith('paise')) { const c = P.cost[P.day]; return c ? Math.abs(dv) * (fig === 'fcpp' ? c.af || 0 : c.pk) / 100 : null; }
  if (F.unit.startsWith('₹')) return Math.abs(dv);
  return null;
}
// Which levels below make up a floor or width day move of a figure that adds up: the top three by their own move.
function bcWho(P, fig, lv, d0, d1) {
  const F = bcFigDef(P, fig); if (!F || !F.add) return null;
  const k = bcLvKind(lv), kids = k === 'floor' ? bcLvOf(P, 'quality') : k === 'width' ? bcLvOf(P, 'quality').filter((q) => q.split('|')[1] === lv.split('|')[1]) : [];
  if (!kids.length) return null;
  const o = kids.map((q) => { const a = bcFig(P, fig, q, d1, d1).v, b = P.before7 && d1 === P.day ? bcAvg7(P, fig, q, d1, lv).v : bcFig(P, fig, q, d0, d0).v;   // MB5: the move is against the 7 plant days before, so who moved it is too
    return {lv: q, d: (bcOk(a) ? a : 0) - (bcOk(b) ? b : 0)}; }).filter((x) => x.d !== 0);
  return o.sort((x, y) => Math.abs(y.d) - Math.abs(x.d)).slice(0, 3);
}
// The events within 2 days of a day that can bear on a level: the level's own (a loom's changeover), or one with no level
// (a rate approval); a floor or width move also counts the loom changeovers near it.
function bcNear(P, lv, d) {
  const E = (P.events || []).filter((e) => Math.abs(Date.parse(e.date) - Date.parse(d)) <= 2 * 864e5);
  const own = E.filter((e) => e.lv ? e.lv === lv : true).map((e) => e.id);
  const k = bcLvKind(lv), co = k === 'floor' || k === 'width' ? E.filter((e) => e.kind === 'changeover' && (k === 'floor' || (P.levels[e.lv] || {}).width === lv.split('|')[1])).length : 0;
  return co ? own.concat([`${co} loom changeover${co === 1 ? '' : 's'}`]) : own;
}
// Every series is scanned for a day move, a value far from its own history, a streak, a drift, a record, a level shift and
// a crossing of a line; each candidate carries its size in rupees a day where it converts, how long it has held, whether a
// recent brief said it and whether a data check touches it. The candidates are a start, not a script.
// CQF (spec 13.1): folding behind counts from half a day's production; the month to date folding shortage from the month's 10th costing day
const BC_BEHIND = 0.5, BC_MTD_DAYS = 10, BC_WFTOP = 8;   // CQ3: BC_WFTOP looms graded D or E are candidates
const bcMtdReady = (P, d) => Object.keys(P.cost || {}).filter((x) => x.slice(0, 7) === String(d).slice(0, 7) && x <= d).length >= BC_MTD_DAYS;
// Why a claim on a folding figure cannot stand (null: it can)
function bcFoldWhy(P, c) {
  if (c.fig === 'fold_s') return 'one day\'s own folding shortage is timing, never a finding or a cause; use Folding behind (fold_behind) or leave it out';
  if (c.fig === 'fold_mtd' && !bcMtdReady(P, c.to)) return `the month to date folding shortage is no finding before the month's ${BC_MTD_DAYS}th costing day`;
  if (c.fig === 'fold_behind') { const v = bcFig(P, 'fold_behind', 'floor', c.to, c.to).v, pr = Object.keys(P.cost).filter((d) => d < c.to && bcOk(P.cost[d].fbd)).sort().slice(-1)[0];
    if (!(v >= BC_BEHIND) && !(pr && P.cost[pr].fbd >= BC_BEHIND)) return 'folding is under half a day\'s production behind, and was the day before: no finding'; }
  return null;
}
// CQ chain CQ5 (24 Dec 2026): every candidate, uncut ({up: the base load's rises, out: the rest}): the main brief keeps its 150 (bcScan), the tab briefs
// take theirs a tab at a time (tbScan, section 12)
function bcScanAll(P) {
  const T = P.day, out = [];
  if (!T) return {up: [], out};
  const said = new Set();
  for (const b of P.last || []) for (const f of b.findings || []) for (const c of f.claims || []) bcSaidKeys(c).forEach((k) => said.add(k));
  // Divyam, 30 Dec 2026 (evening): a break rate's candidates are found on the rate and told a loom a day: a finding is kept where both figures show it, with the told figure's own numbers
  const scan = (fig, by, tell) => {
    const F = bcFigDef(P, fig), out = [];
    if (fig === 'fold_mtd' && !bcMtdReady(P, T)) return out;   // CQF: a month's first costing days move with the timing of folding
    if (F.noscan && !tell) return out;   // BM1: a target or benchmark moving is a setting, not a finding
    for (const [lv, s] of Object.entries(by)) {
      // BM2: a loom's own beam change is an event and the beams list, not a finding: the scan compares the floor's and the widths' beam figures
      if (F.beam && /^[lq]\|/.test(lv)) continue;   // BM4: nor a quality's (beam_rs)
      if (P.ro && BC_RO[fig] && /^[lq]\|/.test(lv)) continue;   // CQ2: a quality or a loom is read on Running only (its twin)
      if (fig === 'chg_h' && lv.startsWith('l|')) continue;   // a loom's own change is an event
      if (fig === 'weft_h' && /^[lq]\|/.test(lv)) continue;   // CQ3: a quality's or a loom's weft is read by its rate, and by its grade below
      // CQ2: a half day (a shift the plant was shut) is no point of a series of amounts, so the scan never compares it with whole days
      const pts = s.filter((x) => bcOk(x[1]) && !(bcIsShut(P, x[0]) && bcHalf(P, fig)));
      if (!pts.length || pts[pts.length - 1][0] !== T || pts.length < BC_MIN_PTS) continue;
      const v = pts[pts.length - 1][1], prev = pts[pts.length - 2], base = {fig, lv, day: T, said: said.has(fig + '|' + lv), doubt: false};   // MB5: the doubt is worked on the candidates kept (bcScan, tbScan)
      if (BC_BEAMWHY.includes(fig)) { const b = bcBeamWhy(P, lv, T); if (b) base.beam = b; }   // BM2: the loom stood in a beam stop that day (its events may back a "because")
      const add = (o) => out.push(Object.assign({}, base, o));
      if (prev) {
        const z = bcRobust(pts.slice(-31, -1).map((x) => x[1]), v);
        // MB5 (app audit change 34): the day's move is against the average of the 7 plant days before, as on every tile
        if (z != null && Math.abs(z) >= 2) { const a = P.before7 ? bcAvg7(P, fig, lv) : {v: null}, w = bcOk(a.v) ? P.before7 : {from: prev[0], to: prev[0]}, dv = v - (bcOk(a.v) ? a.v : prev[1]);
          add({kind: 'day', from: T, to: T, vs: {from: w.from, to: w.to}, change: dv, z, rs: bcRs(P, fig, lv, dv), who: bcWho(P, fig, lv, prev[0], T)}); }
      }
      for (const dir of ['up', 'down']) { const n = bcStreak(pts, dir); if (n >= 3) add({kind: 'streak', dir, n, from: pts[pts.length - 1 - n][0], to: T, rs: bcRs(P, fig, lv, v - pts[pts.length - 1 - n][1])}); }
      // drift: the longest window ending on the day whose slope holds (|t| ≥ 3, at least 5 days)
      let best = null;
      for (let i = pts.length - BC_MIN_SLOPE; i >= 0; i--) { const sl = bcSlope(pts.slice(i)); if (sl && Math.abs(sl.t) >= 3) best = {from: pts[i][0], sl}; else if (best) break; }
      if (best) add({kind: 'drift', from: best.from, to: T, slope: best.sl.b, n: best.sl.n, rs: bcRs(P, fig, lv, best.sl.b * (best.sl.n - 1))});
      // record: the day the highest or lowest of the longest window back (7 days or more)
      for (const hi of [true, false]) {
        let n = 0; for (let i = pts.length - 2; i >= 0; i--) { if (hi ? pts[i][1] < v : pts[i][1] > v) n++; else break; }
        if (n >= 6) add({kind: 'record', hi, n: n + 1, from: pts[pts.length - 1 - n][0], to: T, rs: null});
      }
      // level shift: in the last 21 days, the split with at least 3 days each side whose means differ most in robust units
      const W = pts.slice(-21);
      if (W.length >= 6) {
        let top = null;
        for (let i = 3; i <= W.length - 3; i++) {
          const a = W.slice(0, i).map((x) => x[1]), b = W.slice(i).map((x) => x[1]), ma = a.reduce((p, q) => p + q, 0) / a.length, mb = b.reduce((p, q) => p + q, 0) / b.length;
          const z = bcRobust(a, mb);
          if (z != null && (!top || Math.abs(z) > Math.abs(top.z))) top = {at: W[i][0], ma, mb, z};
        }
        if (top && Math.abs(top.z) >= 3) add({kind: 'shift', from: top.at, to: T, before: top.ma, after: top.mb, z: top.z, rs: bcRs(P, fig, lv, top.mb - top.ma), near: bcNear(P, lv, top.at)});
      }
      // crossing: over or under a line on the day (break-even, the target, the benchmark)
      if (prev && ['over_be', 'erpm_gap_t', 'erpm_gap_b', 'profit', 'profit_fp'].includes(fig) && Math.sign(v) !== Math.sign(prev[1]) && v !== 0) add({kind: 'cross', from: prev[0], to: T, line: 0, up: v > 0, rs: bcRs(P, fig, lv, v - prev[1])});
    }
    return out;
  };
  for (const [fig, by] of Object.entries(P.series)) {
    const A = scan(fig, by), g = BC_LD[fig]; if (!g) { out.push(...A); continue; }
    for (const o of A.length ? scan(g, Object.fromEntries(A.map((a) => [a.lv, (P.series[g] || {})[a.lv] || []])), true) : []) {
      const a = A.find((x) => x.lv === o.lv && x.kind === o.kind && x.dir === o.dir && x.hi === o.hi && (o.kind !== 'day' || x.change * o.change > 0) && (o.kind !== 'drift' || x.slope * o.slope > 0) && (o.kind !== 'shift' || (x.after - x.before) * (o.after - o.before) > 0)); if (a) out.push(bcOk(a.z) ? {...o, z: a.z} : o); }
  }
  // CQF (spec 13.1): folding behind is a finding only at half a day's production or more, or on the day it clears; no rupees, it is timing
  const fbs = ((P.series.fold_behind || {}).floor || []).filter((x) => bcOk(x[1])), fbl = fbs[fbs.length - 1], fbp = fbs[fbs.length - 2];
  if (fbl && fbl[0] === T && (fbl[1] >= BC_BEHIND || (fbp && fbp[1] >= BC_BEHIND))) out.push({fig: 'fold_behind', lv: 'floor', day: T, said: said.has('fold_behind|floor'), doubt: false,
    kind: 'behind', clears: fbl[1] < BC_BEHIND, from: T, to: T, value: fbl[1], metres: P.cost[T] ? P.cost[T].fbm : null, rs: null, z: 4});   // z: its place among the candidates with no rupees
  // CQ3 (plan section 4): the looms graded D or E on weft breaks, most picks lost first: the grade, how many of its last days it was over 2 times the benchmark, and the picks lost a day it ran (WD2)
  const wr = bcWfRows(P, 'floor', T).filter((r) => 'DE'.includes(r.g || '-') && r.fd > 0).map((r) => { const q = bcWfPp(P, T).get(`${r.l}|${r.w}|${r.hg}`); return {r, rs: q ? r.pk * q.pp / 100 : null}; }).sort((a, b) => b.r.pk - a.r.pk || b.r.x - a.r.x).slice(0, BC_WFTOP);
  for (const {r, rs} of wr) out.push({fig: 'weft_x', lv: 'l|' + r.l, day: T, said: said.has('weft_x|l|' + r.l), doubt: false, kind: 'grade', from: T, to: T, grade: r.g, quality: `${r.hg} · ${r.w}`, value: r.x,
    over: r.o, of: r.of, consistent: r.c === 1, lost_lakh: +(r.pk / 1e5).toFixed(3), estimated: r.e === 1 || undefined, rs, z: r.x});
  // CQ4 (plan sections 9 and 10): the base load up: always a candidate and never cut, until the level is back or it is marked Known in Data issues; one that has ended,
  // for 30 days, until a brief written after it has told it. near: what changed within 2 days of its first day (no cause without one)
  const up = (P.rises || []).filter((g) => !g.seen && (g.open || (g.to >= bcAdd(T, -29) && !g.told))).map((g) => ({fig: 'comp_base', lv: 'floor', day: T, said: said.has('comp_base|floor') || said.has('comp_rise|floor'), doubt: false,
    kind: 'rise', open: g.open, from: g.from, to: g.to, days: g.days, pct: g.pct, kwh: g.kwh, kwh_day: +(g.kwh / g.days).toFixed(0), before: g.base, rs: bcOk(g.rs) ? Math.round(g.rs / g.days) : null, rs_total: g.rs, near: bcNear(P, 'floor', g.from), not_told: !g.open || undefined}));
  // MB5 (30): beams numbered in a row that break together, one candidate for the run, never one a loom, and never cut. Its rupees: the picks its looms lose a day above the
  // cloth's other beams at each loom's own realisation per pick; none when a loom of it is not priced
  for (const j of P.wjobs || []) {
    const pp = bcWfPp(P, T), [, w, ...hg] = j.lv.split('|'), V = j.now.map((l) => { const q = pp.get(`${l}|${w}|${hg.join('|')}`), v = j.lost[l]; return v === 0 ? 0 : q && bcOk(v) ? v * q.pp / 100 : null; }), e = (P.events || []).find((x) => x.kind === 'beams in a row' && x.lv === j.lv && x.beams.join() === j.names.join());
    up.push({fig: 'warp_ldro', lv: j.lv, day: T, said: said.has('warp_ro|' + j.lv) || j.now.some((l) => said.has('warp_rate|l|' + l) || said.has('warp_ro|l|' + l)), doubt: false, kind: 'run', from: j.from, to: T, beams: j.names, looms: j.looms, now: j.now, event: e ? e.id : null,
      lost_lakh: +(j.now.reduce((a, l) => a + (j.lost[l] || 0), 0) / 1e5).toFixed(3), rs: V.every(bcOk) ? V.reduce((a, b) => a + b, 0) : null, z: j.least, place: 'warp-runs'});
  }
  return {up, out};
}
function bcScan(P, all) {
  const {up, out} = all || bcScanAll(P);
  // biggest first: rupees a day where they convert (100 kept), then the rest by robust distance or length (50 kept)
  const rs = out.filter((c) => bcOk(c.rs)).sort((a, b) => b.rs - a.rs).slice(0, 100);
  const other = out.filter((c) => !bcOk(c.rs)).sort((a, b) => (Math.abs(b.z || 0) + (b.n || 0) / 3) - (Math.abs(a.z || 0) + (a.n || 0) / 3)).slice(0, BC_CANDS - rs.length);
  return up.concat(rs, other).map((c, i) => Object.assign({id: 'k' + (i + 1)}, bcCandDoubt(P, c)));
}

// ================================================================ 8. Events and the data checks
function bcEvents(P, inp, L, C) {
  const ev = [], first = P.days[0], T = P.day;
  // quality changeovers by loom (the loom's main quality, most picks, against the day before it ran)
  const main = {};
  for (const x of L.loomdays || []) { if (!(x.run > 0) || !P.days.includes(x.date)) continue; const k = x.loom + '|' + x.date, o = main[k]; if (!o || (x.fpicks || 0) > o.fp) main[k] = {fp: x.fpicks || 0, hg: x.hg, w: String(x.width)}; }
  const byLoom = {};
  for (const [k, o] of Object.entries(main)) { const [l, d] = k.split('|'); (byLoom[l] || (byLoom[l] = [])).push([d, o]); }
  for (const [l, a] of Object.entries(byLoom)) { a.sort((x, y) => x[0].localeCompare(y[0])); for (let i = 1; i < a.length; i++) if (a[i][1].hg !== a[i - 1][1].hg) ev.push({kind: 'changeover', date: a[i][0], loom: +l, lv: 'l|' + l, from: a[i - 1][1].hg, to: a[i][1].hg}); }
  // a quality seen for the first time after the first day of the data
  const seen = {};
  for (const lv of bcLvOf(P, 'quality')) { const d = Object.keys(P.parts[lv] || {}).sort()[0]; if (d && d > first) ev.push({kind: 'new quality', date: d, lv}); seen[lv] = d; }
  // CQ4: the looms' top pressure moving to a new level, and the compressor's base load stepping up (what was seen; never a set point, nor who changed it)
  for (const m of lineMoves(linePress(L))) if (P.days.includes(m.at.day)) ev.push({kind: 'top pressure moved', date: m.at.day, lv: 'floor', prev: m.prev.day, what: lineMoveTxt(m, cpSeries(L)).replace(/\.$/, '')});
  for (const g of P.rises || []) if (P.days.includes(g.from)) ev.push({kind: 'compressor base load up', date: g.from, lv: 'floor', what: g.open ? 'still up' : `until ${g.to}`});
  for (const r of inp.rates || []) if (r && r.mode !== 'import' && r.eff_from) ev.push({kind: 'rate approval', date: String(r.eff_from).slice(0, 10), at: String(r.created_at || '').slice(0, 10), fabric: r.fabric_uid, field: r.field});
  for (const r of inp.targets || []) { const id = String(r.id || ''); if (r && r.updated_at && !id.startsWith('power__') && !id.startsWith('panna__')) { const d = String(r.updated_at).slice(0, 10); if (!first || d >= first) ev.push({kind: 'target change', date: d, width: String(r.width || ''), hg: r.hg}); } }
  for (const w of L.loom_overrides || []) if (w && w.eff_from) ev.push({kind: 'loom override', date: w.eff_from, loom: w.loom, lv: 'l|' + w.loom, name: `Loom ${w.loom}${bcLoomQ(L, w.loom, w.eff_from)}`});   // K chain R3: name, its quality that day
  // B chain WT (design 1.3, 3.1): a quality's warp type changes from a day (its main type that day, most picks, against the day
  // before it ran): "warp type of <quality> changed on <date>"
  if (Array.isArray(L.warp_links)) {
    const qt = {};
    for (const x of L.loomdays || []) { if (!(x.run > 0) || !P.days.includes(x.date) || !x.hg || x.hg === 'Unassigned') continue; const lv = 'q|' + String(x.width) + '|' + x.hg, t = wtOfL(L.warp_links, x, x.date).type;
      const a = (qt[lv] || (qt[lv] = {}))[x.date] || (qt[lv][x.date] = {}); a[t] = (a[t] || 0) + (x.picks || 0); }
    for (const [lv, by] of Object.entries(qt)) {
      const ds = Object.keys(by).sort(), main = (d) => Object.entries(by[d]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
      for (let i = 1; i < ds.length; i++) { const a = main(ds[i - 1]), b = main(ds[i]); if (a !== b) { const p = lv.split('|'); ev.push({kind: 'warp type change', date: ds[i], lv, width: p[1], hg: p.slice(2).join('|'), from: wtName(a), to: wtName(b)}); } }
    }
  }
  // BM2: each beam change by the day it ended, and each beam fall still open, on its loom: start and end of the stop, hours stood, metres left on
  // the old beam (null = not known)
  if (L.beams && typeof beamEvents === 'function') {
    const E = beamEvents(L), r0 = (x) => bcOk(x) ? Math.round(x) : null;
    for (const [n, o] of Object.entries(E.looms)) for (const s of o.stops) {
      if (!['changed', 'early', 'fall'].includes(s.kind) || !P.days.includes(s.end.day)) continue;
      ev.push({kind: s.kind === 'fall' ? 'beam fall' : 'beam change', date: s.kind === 'fall' ? s.start.day : s.end.day, loom: +n, lv: 'l|' + n, name: `Loom ${n}${bcLoomQ(L, n, s.end.day)}`, start: s.start.day, end: s.kind === 'fall' ? null : s.end.day,
        h: +s.h.toFixed(1), left_m: r0(s.fin), early: s.kind === 'early' || undefined});
    }
  }
  // MB5 (30): beams warped one after another that break together, on the day the last of them went on (or the first day the data has)
  for (const j of P.wjobs || []) ev.push({kind: 'beams in a row', date: j.from < first ? first : j.from, lv: j.lv, beams: j.names, looms: j.looms, now: j.now, what: `three or more of five beams numbered in a row break over ${BEAM_RUN_X} times this cloth's other beams: one warping job, the beam first, then the loom`});
  // MB5 (33): a job of Work on these first ticked done, on the day it was ticked: its loom from then on, set against the 7 plant days before; other: what else than the job's quality it ran in those days, so the two sides are not one quality.
  // before and after are the windows a claim can stand on; after is whole once 7 plant days have passed
  for (const t of ticksDone(inp.ticks)) if (t.looms.length && P.days.includes(t.t)) { const D = plantDaysOf(L.complete_days, C.days).filter((d) => d <= T), b = D.filter((d) => d < t.t).slice(-TICK_SIDE), a = D.filter((d) => d > t.t).slice(0, TICK_SIDE), at = (l) => ({kind: 'job ticked done', date: t.t, lv: 'l|' + l, loom: l, name: `Loom ${l}${bcLoomQ(L, l, t.t)}`, quality: t.quality, what: t.what.slice(0, 200), days_after: a.length, ...((O) => (O.length ? {other: O} : {}))([...new Set((L.loomdays || []).filter((x) => +x.loom === l && x.run > 0 && x.hg !== t.quality && x.hg0 !== t.quality && (b.includes(x.date) || a.includes(x.date))).map((x) => x.hg))])});
    for (const l of t.looms) if ((P.levels || {})['l|' + l]) ev.push(Object.assign(at(l), b.length ? {before: {from: b[0], to: b[b.length - 1]}} : {}, a.length ? {after: {from: a[0], to: a[a.length - 1]}} : {})); }
  for (const x of P.shut || []) ev.push({kind: 'plant shut', date: x.day, shift: x.shift});   // CQ2: near every level; the day is a half day
  if (inp.folding_rule && T) ev.push({kind: 'folding rule changed', date: T, what: 'each quality\'s folding % is now held at the last day folding was caught up (or the day nearest to normal), so late folding no longer moves realisation or profit; the days before were worked again once'});   // MB3: only in the first brief after it (brief_pack.py gather)
  for (const d of (C.excluded || [])) if (d) ev.push({kind: 'dropped costing day', date: typeof d === 'string' ? d : d.date});
  for (const [d, why] of Object.entries(C.skipped_why || {})) ev.push({kind: 'costing day left out', date: d, why: String(why).slice(0, 140)});
  return ev.filter((e) => e.date && (!T || e.date <= T)).sort((a, b) => a.date.localeCompare(b.date)).map((e, i) => Object.assign({id: 'e' + (i + 1)}, e));
}
// The checks the app already runs, gathered for the brief: each {id, kind, what, days, figs, lvs (null = every level), next}.
// A finding whose claim rests on a figure, level and day a check names carries "data doubt".
const BC_LOOMF = ['weft_hl', 'warp_hl', 'off_hl', 'picks', 'eff', 'rpm', 'erpm', 'erpm_gap_t', 'erpm_gap_b', 'cfm', 'air_cfm', 'apk', 'main', 'warp', 'warp_rate', 'warp_ld', 'weft', 'weft_rate', 'weft_ld', 'weft_h', 'off_h', 'lost_h', 'looms', 'beam_h', 'eff_nb'];
const BC_MONEYF = Object.keys(BC_FIGS).filter((k) => BC_FIGS[k].side === 'money');
const BC_FOLDF = ['fold_s', 'fold_mtd', 'fold_used', 'fold_behind', 'fcpp', 'real_fp', 'profit_fp', 'cost_fp'];
function bcChecks(P, inp, L, C) {
  const out = [], T = P.day, d31 = T ? bcAdd(T, -30) : null;
  // Round D3 (Divyam, 29 Nov 2026; data issues design section 10): with the stored issue list (0021), the doubt follows it and
  // its states (isDoubt: resolved, covered, switched off and Known "not an error" carry none); only the pricing gaps, which
  // need the money engine, are still worked out here. No list (before 0021, or no good sweep yet) = the checks gathered as before.
  if (inp.issues && Array.isArray(inp.issues.rows) && inp.issues.at) {   // only after a good sweep: an empty list is never a clean day
    for (const x of isDoubt(inp.issues.rows, inp.issues.notes, T)) out.push({kind: x.kind, name: x.name, what: x.what, days: x.days, figs: x.figs.filter((f) => BC_FIGS[f] || f.startsWith('line:')), lvs: x.lvs, next: x.next, issue: x.issue, q: x.q});
    if (P.money && T) bcNotPriced(P, T, out);
    return out.map((x, i) => Object.assign({id: 'd' + (i + 1)}, x));
  }
  // a missed reading questions its loom and quality; the floor and its width too on a day 5% or more of the looms running miss one
  const nmiss = {}, nrun = {};
  for (const m of L.missed || []) if (m && m.date) nmiss[m.date] = (nmiss[m.date] || new Set()).add(m.loom);
  for (const d of P.days) nrun[d] = bcOk(bcFig(P, 'looms', 'floor', d, d).v) ? bcFig(P, 'looms', 'floor', d, d).v : 0;
  const wide = (d) => nmiss[d] && nrun[d] > 0 && nmiss[d].size / nrun[d] >= 0.05;
  for (const m of L.missed || []) if (m && m.date && (!d31 || m.date >= d31) && (!T || m.date <= T)) out.push({kind: 'missed loom reading', name: 'loom reading missing', q: {by: 'loom', looms: [m.loom]}, what: `loom ${m.loom}${bcLoomQ(L, m.loom, m.date) || ' (quality not known)'}: ${m.kind === 'shift' ? `missing from shift ${m.shift}'s file${m.plant > 0 ? `; the costing file gives it ${Math.round(m.plant)} m, ${m.np ? 'and no picks per inch, so it is in no total' : 'counted as a plant figure'}` : ''}` : 'run + stopped under the day\'s minutes'}${m.likely ? ' (likely missed)' : ''}`, days: [m.date], figs: BC_LOOMF.concat(BC_MONEYF), lvs: ['l|' + m.loom].concat(m.hg ? ['q|' + String(m.width) + '|' + m.hg] : [], wide(m.date) ? ['floor', 'w|' + String(m.width || '')] : []), next: 'see Missed loom readings on Data health'});
  if (T) {
    const nocfm = (L.loomdays || []).filter((x) => x.date === T && x.run > 0 && !(bcOk(x.cfm) && x.cfm > 0));
    if (nocfm.length) out.push({kind: 'no CFM reading', name: 'no CFM reading', q: {by: 'loom', looms: nocfm.map((x) => x.loom)}, what: `${nocfm.length} loom${nocfm.length === 1 ? '' : 's'} ran with no CFM reading`, days: [T], figs: ['cfm', 'air_cfm', 'apk', 'profit', 'profit_fp', 'cost_fp', 'cost_lc', 'profit_ld', 'over_be'], lvs: nocfm.map((x) => 'l|' + x.loom).concat(['floor', 'w|190', 'w|280']), next: 'see Files per day on Data health'});
    // CQF (spec 13.2): one list, the loom names and the costing file's names still not sure (costNameOld left out), each once
    const un = [...new Set([...(L.unassigned || []), ...(C.unassigned || []).filter((u) => !costNameOld(u, C.as_of || T))].map((u) => String(u.style || u)))];
    if (un.length) out.push({kind: 'needs a head group', name: 'head group missing', what: `${un.length} style${un.length === 1 ? '' : 's'} waiting for a head group`, days: [T], figs: BC_LOOMF.concat(BC_MONEYF), lvs: [], next: 'see Needs a head group on Actions'});
  }
  for (const [d, ck] of Object.entries(C.checks_failed || {})) if (!d31 || d >= d31) out.push({kind: 'costing check failed', name: 'costing check failed', q: {by: 'day'}, what: Array.isArray(ck) ? ck.join(', ').slice(0, 200) : String(ck).slice(0, 200), days: [d], figs: Object.keys(BC_FIGS).filter((k) => BC_FIGS[k].side !== 'loom').concat(P.lines.map((n) => 'line:' + n)), lvs: null, next: 'see Sheet checks on Costing'});
  for (const [d, c] of Object.entries(P.cost)) if (c.fwhy && (!d31 || d >= d31)) out.push({kind: 'folding figure missing', name: 'folding figure missing', q: {by: 'fold'}, what: c.fwhy, days: [d], figs: BC_FOLDF, lvs: null, next: 'see Folding shortage by day on Actions'});
  if (P.money && T) bcNotPriced(P, T, out);
  for (const c of inp.corrections || []) { const ds = (c.days || []).map((x) => x && x.date).filter(Boolean); if (ds.length && (!d31 || ds.some((d) => d >= d31))) out.push({kind: 'realisation corrected', name: 'realisation corrected since', q: {by: 'day', check: 'X4', entry: 'correction ' + c.id}, what: 'the realisation or profit of an announced day moved', days: ds, figs: BC_MONEYF, lvs: null, next: 'see Corrections on Realisation'}); }
  return out.map((x, i) => Object.assign({id: 'd' + (i + 1)}, x));
}
// a gap in pricing is shown as Coverage; it tags an amount of money only where a tenth of the level's picks or more sit in it (bcDue)
function bcNotPriced(P, T, out) {
  const R = bcMoneyAt(P, T, T), cov = fcCoverage(R);
  for (const r of (cov.reasons || []).slice(0, 8)) out.push({kind: 'not priced', name: 'looms not priced', q: {by: 'gap', id: r.reason, soft: r.soft}, what: `${r.reason}${bcOk(r.share) ? `: ${Math.round(r.share * 100)}% of picks` : ''}`, days: [T], figs: BC_MONEYF, lvs: null, next: r.go === 'links' ? 'see Head-group links' : 'see Coverage on Realisation'});
}
// ---- Round GL1 (guessed links design section 6): with the guess store (inp.masters.guesses, given only while link_guesses_on
// is On), each open sure guess is a data check on the money figures of the levels it reaches (the floor, its width, its
// quality, its looms), its next step "Approve or fix on Actions"; a Not sure name is a check on none (it is an unpriced gap,
// in Coverage) whose next step is "Pick its fabric on Actions"; guesses made and decided are events. No store: nothing added.
const bcGuessDay = (iso) => { const t = Date.parse(iso || ''); return isFinite(t) ? new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10) : null; };
function bcGuessPack(P, inp) {
  const G = inp.masters && inp.masters.guesses;
  if (!G || !Array.isArray(G.open)) return;
  const T = P.day, nm = (g) => `${(g.names || []).join(', ') || g.key} on ${g.width} cm`, rows = (P.money && P.money.rows) || [];
  const add = [];
  for (const g of G.open) {
    if (!g || g.state !== 'open') continue;
    const mine = rows.filter((r) => r.guess === g.id && (!T || r.date <= T));
    const days = [...new Set(mine.map((r) => r.date))].sort();
    if (g.outcome === 'sure') {
      const lvs = new Set(['floor', 'w|' + g.width]);
      for (const r of mine) { lvs.add('l|' + r.loom); if (r.hg && r.hg !== 'Unassigned') lvs.add('q|' + r.width + '|' + r.hg); }
      add.push({kind: 'guessed link', name: 'priced on a guess', q: {by: 'guess', id: g.id}, what: `${nm(g)} priced on a guessed fabric since ${g.first_day}`, days: days.length ? days : [g.first_day], figs: BC_MONEYF.slice(), lvs: [...lvs], next: 'Approve or fix on Actions', guess: g.id});
    } else add.push({kind: 'fabric to pick', name: 'fabric not picked', what: `${nm(g)}: its fabric is not sure, so its looms are an unlinked gap`, days: [g.last_day || g.first_day].filter(Boolean), figs: BC_MONEYF.slice(), lvs: [], next: 'Pick its fabric on Actions', guess: g.id});
  }
  const n0 = (P.checks || []).length;
  P.checks = (P.checks || []).concat(add.map((x, i) => Object.assign({id: 'd' + (n0 + i + 1)}, x)));
  const ev = [];
  for (const g of G.open || []) if (g && g.outcome === 'sure' && g.made_at) ev.push({kind: 'guessed link made', date: bcGuessDay(g.made_at), what: nm(g)});
  for (const g of G.decided || []) if (g && g.decided_at && ['approved', 'fixed', 'pinned', 'withdrawn', 'picked'].includes(g.state)) ev.push({kind: 'guessed link ' + g.state, date: bcGuessDay(g.decided_at), what: nm(g)});
  const keep = ev.filter((e) => e.date && (!T || e.date <= T) && (!P.days[0] || e.date >= bcAdd(P.days[0], 0)));
  if (keep.length) {
    const all = (P.events || []).map((e) => { const o = Object.assign({}, e); delete o.id; return o; }).concat(keep).sort((a, b) => a.date.localeCompare(b.date));
    P.events = all.map((e, i) => Object.assign({id: 'e' + (i + 1)}, e));
  }
}
// Round GL1: the share of a money figure's priced picks that rest on a guessed link (0 with none)
function bcGuessedOf(P, fig, lv, from, to) { const F = bcFigDef(P, fig); if (!F || F.side !== 'money') return 0; if (F.nb) return nbGuess(F); const r = bcFig(P, fig, lv, from, to); return r && r.guessed > 0 ? r.guessed : 0; }
// CQ6 (24 Dec 2026): a gap to the target or benchmark is worked on Running only, over the loom-days that have the reference; on the floor and a width the
// effective RPM is As run, so the two and the reference do not tie ("614 against 724, a gap of −12.3%"). ids: the claims told together. → the reasons
function bcGapTieWhy(P, claims, ids) {
  const C = [...new Set(ids)].map((id) => [id, claims[id]]).filter(([, c]) => c && c.stat === 'value'), out = [];
  for (const [g, c] of C) {
    if (c.fig !== 'erpm_gap_t' && c.fig !== 'erpm_gap_b') continue;
    const G = bcGapSides(P, c.fig, c.lv, c.from, c.to); if (!bcOk(G.now)) continue;
    for (const [e, x] of C) if ((x.fig === 'erpm' || x.fig === 'erpm_ro') && x.lv === c.lv && x.from === c.from && x.to === c.to) {
      const v = bcFig(P, x.fig, x.lv, x.from, x.to).v; if (!bcOk(v) || Math.abs(100 * (v / G.ref - 1) - G.gap) <= 0.5) continue;
      out.push(`{${e}} and the gap {${g}} do not tie: the gap is on Running only${x.fig === 'erpm' ? ', this effective RPM is As run' : ' and leaves out the loom-days with no reference'}. ${x.fig === 'erpm' && /^[ql]\|/.test(x.lv) ? 'Use erpm_ro' : 'Give the gap with its reference and leave this effective RPM out'}`);
    }
  }
  return out;
}
// MB1 (Divyam, 25 Dec 2026; app audit change 3): the parts of a change in profit add up. Told together, on one level and the same days, a change in realisation and a change in
// cost beside a profit are its two parts: the cost is the one profit takes off (cost_lc), never the total cost with the B grade line (cost_rs), and the two make the profit's
// own change within the rounding of three rupee figures. The loom cost not recovered is inside that cost and is a day's total, never a third part: it has its own sentence.
// A pack made before MB1 has no cost_lc, so a brief written on one is held to the rules it was written by. text: the words the claims stand in. → the reasons
const BC_PART_TOL = 1.5;
function bcPartsWhy(P, claims, ids, text) {
  const out = []; if (!P.figs || !P.figs.cost_lc) return out;
  const C = [...new Set(ids)].map((id) => [id, claims[id]]).filter(([, c]) => c), at = (c) => [c.lv, c.from, c.to, (c.vs || {}).from, (c.vs || {}).to].join('|');
  const ch = (f) => C.filter(([, c]) => f(c.fig) && c.stat === 'change' && c.vs);
  for (const [r, R] of ch((f) => f === 'real')) for (const [k, K] of ch((f) => f === 'cost_lc' || f === 'cost_rs')) {
    if (at(R) !== at(K) || !C.some(([, c]) => c.fig === 'profit' && c.lv === R.lv && c.to === R.to)) continue;
    if (K.fig === 'cost_rs') { if (!ch((f) => f === 'cost_lc').some(([, c]) => at(c) === at(R))) out.push(`{${r}} and {${k}} are told as the parts of the profit, but {${k}} is ${BC_FIGS[K.fig].name}, which profit does not use: the parts do not add up. Use cost_lc on the same days`); continue; }
    const d = (f) => { const a = bcFig(P, f, R.lv, R.from, R.to).v, b = bcFig(P, f, R.lv, R.vs.from, R.vs.to).v; return bcOk(a) && bcOk(b) ? a - b : null; }, dr = d('real'), dk = d('cost_lc'), dp = d('profit');
    if (![dr, dk, dp].every(bcOk) || Math.abs(dr - dk - dp) > BC_PART_TOL) out.push(`{${r}} and {${k}} do not add up to the change in profit on these days (a loom with no CFM reading, or a day not costed yet, is in one and not the other): give the profit without its parts, or days that have all three`);
    for (const s of String(text || '').split(/(?<=[.;!?])\s+/)) if (s.includes(`{${r}}`) && s.includes(`{${k}}`)) for (const [u, U] of C) if (U.fig === 'unrec' && s.includes(`{${u}}`)) out.push(`{${u}} (loom cost not recovered) is a day's total and is inside {${k}}: it is no third part of the change; give it a sentence of its own`);
  }
  return out;
}
// ================================================================ 8b. When a data check tags a claim (MB5; Divyam, 26 Dec 2026, app audit change 18)
// A check names the entries it questions (issues_calc.js IS_DOUBTS); a claim carries "data doubt" only when leaving those entries out would turn its direction or move its figure by a tenth. The entries:
// loom-days, a cost line's rupees on a day, a guess's rows, or whole days, each left out of a copy of the pack that the claim is worked on again (bcLeave). Where a figure cannot be worked again (a grade of
// 14 days, a beam's hours, the compressor's own, a costing quality's metres) the share left out decides, the same tenth; a check with nothing to single out tags every claim it touches. A pack made before
// MB5 has no `dbt`: it is held to the rule it was written by (any claim on a figure, level and day that a check names).
const BC_DOUBT_BY = 0.1, BC_DOUBT_DAYS = 31;
const bcE = (c) => c.e || {u: 1};   // a check with no entries named: nothing to single out
// What a loom-day earns, the room to the two prices and the month at this pace (MB4) rest on the entries of the figure they are worked from
const BC_DOUBT_AS = {earns_ld: 'profit', price_room: 'profit', price_floor: 'profit', sale_pace: 'sale', real_pace: 'real', profit_pace: 'profit', cost_pace: 'cost_rs', cpp_pace: 'cpp'};
const bcDoubtFig = (fig) => BC_LDR[fig] ? bcDoubtFig(BC_LDR[fig]) : BC_DOUBT_AS[fig] || BC_ASRUN[fig] || (fig.startsWith('comp_') ? 'comp_kwh' : null) || (fig === 'chg_h' ? 'lost_h' : ['weft_x', 'weft_gain', 'weft_rs'].includes(fig) ? 'weft_rate' : fig === 'warp_lost' ? 'warp_rate' : fig);   // CQ2: a doubt on a figure is one on its Running only twin
// The pack's part of it: P.lds = {lv: [level ids], d: {day: [[loom, its share of the loom's picks that day, quality, warp type, warp yarn (places in lv; −1 = none)], …]}}, the loom-days of the last 31 days (a loom missing
// from the file that day: share 0), and on each check `e` (what it questions) and `size` (how much of the floor's picks, or of the day's cost, that is)
function bcDoubts(P, inp, L, C) {
  P.dbt = 1;
  const T = P.day, lo = T ? bcAdd(T, 1 - BC_DOUBT_DAYS) : '', on = new Set(P.days.filter((d) => d >= lo)), ids = new Map(), lv = [], d = {}, g = new Map(), WL = Array.isArray(L.warp_links) ? L.warp_links : null;
  const at = (k) => { if (!P.levels[k]) return -1; if (!ids.has(k)) { ids.set(k, lv.length); lv.push(k); } return ids.get(k); }, put = (day, r) => (d[day] || (d[day] = [])).push(r);
  for (const x of L.loomdays || []) if (x.run > 0 && on.has(x.date)) { const k = x.date + '|' + x.loom; (g.get(k) || g.set(k, []).get(k)).push(x); }
  for (const R of g.values()) {
    const p = R.reduce((a, x) => a + (x.picks || 0), 0);
    for (const x of R) { const w = String(x.width), t = WL ? wtOfL(WL, x, x.date) : null;
      put(x.date, [+x.loom, +(p > 0 ? (x.picks || 0) / p : 1 / R.length).toFixed(4), x.hg && x.hg !== 'Unassigned' ? at(`q|${w}|${x.hg}`) : -1, t ? at('wt|' + t.type) : -1, t && t.type !== 'unknown' && t.yarn_key ? at('wy|' + t.yarn_key) : -1]); }
  }
  for (const m of L.missed || []) if (m && on.has(m.date) && !g.has(m.date + '|' + m.loom)) { g.set(m.date + '|' + m.loom, []); put(m.date, [+m.loom, 0, m.hg && m.hg !== 'Unassigned' ? at(`q|${m.width}|${m.hg}`) : -1, -1, -1]); }
  P.lds = {lv, d};
  const X = {L, C, inp, M: null, on};
  for (const c of P.checks || []) { c.e = bcDoubtSet(P, c, X); delete c.q; c.size = bcDoubtSize(P, c); }
}
// What a check questions, on its own days: {l: [looms]}, {q: [quality levels], x: {day: [looms]}, s: {day: share of the file's metres}}, {n: [cost lines]}, {g: guess id}, {p: why not priced} (soft: priced, not costed yet), {f: 1} (its days' folding and B grade), {all: 1} (the whole days) or {u: 1} (nothing to single out). w: 1 = what is in doubt is which quality it is, so a loom's own readings, its width's and the floor's stand
function bcDoubtSet(P, c, X) {
  const q = c.q || {by: 'none'}, en = String(q.entry || '');
  if (q.check === 'X4') {   // a correction puts in doubt only the days it moved by a tenth or turned; a figure not told before is no move
    const k = ((X.inp.corrections || []).find((x) => 'correction ' + x.id === en) || {}).days || [], mv = (d, f) => { const o = (d.old || {})[f], n = (d.new || {})[f]; return bcOk(o) && bcOk(n) && (Math.sign(o) !== Math.sign(n) || Math.abs(n - o) >= BC_DOUBT_BY * Math.abs(n)); };
    if (k.length && k.every((d) => d && d.old && d.new)) c.days = c.days.filter((day) => k.some((d) => d.date === day && (mv(d, 'real') || mv(d, 'profit_lc'))));
    return {all: 1};
  }
  if (q.by === 'day') return {all: 1};
  if (q.by === 'fold') return {f: 1};
  if (q.by === 'guess') return {g: q.id};
  if (q.by === 'gap') return {p: q.id, ...(q.soft ? {soft: 1} : {})};
  if (q.by === 'loom' || q.by === 'which') return (q.looms || []).length ? {l: q.looms.map(Number), ...(q.by === 'which' ? {w: 1} : {})} : {u: 1};
  if (q.by === 'line') {
    if (q.check === 'C15' || en === 'power_units') return P.lines.includes('POWER') ? {n: ['POWER']} : {all: 1};
    const own = en.startsWith('line ') ? en.slice(5).replace(/ \d{4}-\d\d-\d\d$/, '') : null; if (own != null && P.lines.includes(own)) return {n: [own]};
    let t = String(c.what || ''); const n = []; for (const l of P.lines.slice().sort((a, b) => b.length - a.length)) if (t.includes(l)) { n.push(l); t = t.split(l).join(' '); }
    return n.length ? {n} : {all: 1};
  }
  return q.by === 'name' ? bcDoubtName(P, c, q.check, en, X) : {u: 1};
}
// A quality or a style name as each check writes it → the quality's loom-days, a style's own, and the rows of the costing file under it
function bcDoubtName(P, c, id, entry, X) {
  const roots = new Set(), names = [], e = entry.replace(/ \d{4}-\d\d-\d\d$/, '').replace(/^(quality|root|head group|link|guess|name|spelling|style|fabric) /, ''), prod = (day) => (((X.C.days || []).find((d) => d.date === day) || {}).prod || []).filter((p) => p && p.tm > 0);
  let w = null, m;
  if (id === 'C20' || id === 'F10') {   // F10 (width rule): 'link <head group> · <width>', or 'name <a name linked directly> · <width>'
    m = e.match(/^(.*) · (\d+)$/); if (id === 'F10' && entry.startsWith('name ')) names.push(isBase(m ? m[1] : e)); else roots.add(m ? m[1] : e); w = m ? m[2] : null; }
  else if (id === 'G5') { m = e.match(/^(.*) (\d+)$/); roots.add(m ? m[1] : e); w = m ? m[2] : null; }
  else if (id === 'F1' || id === 'F8') { m = e.match(/^(.*)\|(\d+)$/); const k = m ? m[1] : e; if (id === 'F8' && k.startsWith(FC_NM)) names.push(isBase(k.slice(FC_NM.length))); else roots.add(fcHgName(k)); w = m ? m[2] : null; }
  else if (id === 'F7') { m = e.match(/^(.*) (\d+)$/); names.push(isBase(m ? m[1] : e)); w = m ? m[2] : null; }
  else if (id === 'F3') { const uid = e.split(' ')[0]; if (!X.M && X.inp.masters) X.M = fcMasters(X.inp.masters); for (const [k, es] of Object.entries((X.M || {}).links || {})) if ((es || []).some((x) => x && x.value && (String(x.value.greige) === uid || String(x.value.rfd) === uid))) { const [n] = k.split('|'); if (n.startsWith(FC_NM)) names.push(isBase(n.slice(FC_NM.length))); else roots.add(fcHgName(n)); } }
  else if (['C26', 'F2', 'F9', 'G2', 'X1'].includes(id)) roots.add(e);
  else if (['L13', 'G3', 'C25'].includes(id)) names.push(isBase(e));
  else { names.push(isBase(e)); for (const d of c.days) for (const p of prod(d)) if (p.q === e && p.root) roots.add(p.root); }   // a costing row: its own name, and the quality it is
  if (!roots.size && !names.length) return {u: 1};
  const q = Object.entries(P.levels).filter(([, o]) => o.kind === 'quality' && (roots.has(o.hg0) || roots.has(o.hg)) && (!w || o.width === w)).map(([k]) => k), x = {}, s = {}, days = new Set(c.days);
  if (names.length) for (const r of X.L.loomdays || []) if (r.run > 0 && days.has(r.date) && (!w || String(r.width) === w) && (r.styles || []).some((t) => names.includes(isBase(t)))) { const a = x[r.date] || (x[r.date] = []); if (!a.includes(+r.loom)) a.push(+r.loom); }
  for (const d of days) { const R = prod(d), t = R.reduce((a, p) => a + p.tm, 0), v = R.filter((p) => names.includes(isBase(p.q)) || (!names.length && roots.has(p.root))).reduce((a, p) => a + p.tm, 0); if (v > 0) s[d] = +(v / t).toFixed(4); }
  if (!q.length && !Object.keys(x).length && !Object.keys(s).length && roots.size && !names.length) return {u: 1};
  return {...(q.length ? {q} : {}), ...(Object.keys(x).length ? {x} : {}), s, w: 1};
}
// The entries of a list of checks, laid out by day: {all: days, f: days of folding figures, n: day → lines, s: day → share, g: guess ids, ld: day → loom → which of its rows ('all' or places in lds.d[day]), abs: day → looms with no reading at all}
function bcOut(P, D) {
  const O = {all: new Set(), f: new Set(), n: new Map(), s: new Map(), g: new Set(), ld: new Map(), abs: new Map()}, LD = P.lds || {lv: [], d: {}}, of = (m, d, f) => m.get(d) || m.set(d, f()).get(d);
  for (const c of D) { const e = bcE(c);
    if (e.g) O.g.add(e.g);
    const qi = e.q ? new Set(e.q.map((k) => LD.lv.indexOf(k)).filter((i) => i >= 0)) : null, looms = e.l ? new Set(e.l) : null;
    for (const d of c.days) {
      if (e.all) { O.all.add(d); continue; }
      if (e.f) { O.f.add(d); continue; }
      if (e.n) for (const n of e.n) of(O.n, d, () => new Set()).add(n);
      if (e.s && e.s[d] > 0) O.s.set(d, Math.min(1, Math.max(O.s.get(d) || 0, e.s[d])));
      const xs = e.x && e.x[d] ? new Set(e.x[d]) : null; if (!qi && !looms && !xs) continue;
      const R = LD.d[d] || [], seen = new Set();
      R.forEach((r, i) => { if (!((looms && looms.has(r[0])) || (xs && xs.has(r[0])) || (qi && qi.has(r[2])))) return; seen.add(r[0]); if (r[1] === 0 && !((P.parts['l|' + r[0]] || {})[d])) of(O.abs, d, () => new Set()).add(r[0]); else of(of(O.ld, d, () => new Map()), r[0], () => new Set()).add(i); });
      if (looms) for (const l of looms) if (!seen.has(l) && !((P.parts['l|' + l] || {})[d])) of(O.abs, d, () => new Set()).add(l);
    } }
  return O;
}
// Is a loom's row of the day (or, i null, a loom with no reading) in a level?
function bcInLv(P, lv, d, loom, i) {
  const k = bcLvKind(lv); if (k === 'floor') return true; if (k === 'loom') return lv.slice(2) === String(loom); if (k === 'width') return ((P.levels['l|' + loom] || {}).width || '') === lv.slice(2);
  const j = P.lds.lv.indexOf(lv), R = P.lds.d[d] || [], n = k === 'quality' ? 2 : k === 'warptype' ? 3 : 4; return j >= 0 && (i != null ? R[i][n] === j : R.some((r) => r[0] === loom && r[1] === 0 && r[n] === j));
}
// The part of a level's picks a day that the entries hold. gone: only the looms with no reading at all (what an amount is short by), each at the level's own average loom
function bcOutShare(P, O, lv, d, cost, gone) {
  if (!gone && (O.all.has(d) || (cost && O.f.has(d)))) return 1;
  const a = (P.parts[lv] || {})[d], f = ((P.pf || {})[lv] || {})[d], all = (a ? a.fp : 0) + (f ? f.fp : 0), n = a ? a.looms : 0, none = [...(O.abs.get(d) || [])].filter((l) => bcInLv(P, lv, d, l, null)).length;
  let out = 0; if (!gone) for (const [l, I] of O.ld.get(d) || []) { const p = (P.parts['l|' + l] || {})[d]; if (p) for (const i of I) if (bcInLv(P, lv, d, l, i)) out += p.fp * P.lds.d[d][i][1]; }
  const miss = none * (n ? all / n : 1), t = all + miss, v = t > 0 ? (out + miss) / t : none ? 1 : 0;
  return cost && !gone && O.s.has(d) ? Math.max(O.s.get(d), O.ld.get(d) ? 0 : v) : v;
}
// … over a window, each day by the level's picks (a day the level has none on weighs one average day only when it is all that is left out)
function bcOutWin(P, O, lv, from, to, cost, gone) {
  let a = 0, b = 0; const ds = (cost ? Object.keys(P.cost) : P.days).filter((d) => d >= from && d <= to), w = (d) => { const p = (P.parts[lv] || {})[d], f = ((P.pf || {})[lv] || {})[d]; return (p ? p.fp : 0) + (f ? f.fp : 0) || (cost && P.cost[d] ? P.cost[d].pk : 0); };
  for (const d of ds) { const v = bcOutShare(P, O, lv, d, cost, gone), k = w(d) || (v > 0 ? 1 : 0); a += v * k; b += k; }
  return b > 0 ? a / b : 0;
}
// A copy of the pack without the entries: loom-days taken off every level they are in, a line's rupees off the day's cost (and off each loom's loom cost in the same part), a guess's rows, and whole days emptied
function bcLeave(P, O) {
  const Q = Object.assign({}, P), cow = (k) => { const B = Q[k] = Object.assign({}, P[k]), own = new Set(); return (lv) => { if (!B[lv]) return null; if (!own.has(lv)) { own.add(lv); B[lv] = Object.assign({}, B[lv]); } return B[lv]; }; };
  const parts = cow('parts'), util = cow('util'), hrs = cow('hrs'), pf = P.pf ? cow('pf') : () => null, rowOut = new Set();
  for (const d of O.all) for (const [k, get] of [['parts', parts], ['util', util], ['hrs', hrs]].concat(P.pf ? [['pf', pf]] : [])) for (const lv of Object.keys(P[k] || {})) if (P[k][lv][d]) delete get(lv)[d];
  if (O.all.size) for (const k of ['press', 'comp', 'line']) if (P[k]) { Q[k] = Object.assign({}, P[k]); for (const d of O.all) delete Q[k][d]; }
  const less = (get, lv, d, by, f, gone) => { const D = get(lv), a = D && D[d]; if (!a || !by) return; const o = Array.isArray(a) ? a.map((v, i) => bcOk(v) ? Math.max(0, v - f * (by[i] || 0)) : v) : Object.assign({}, a);
    if (!Array.isArray(o)) for (const k of Object.keys(o)) if (k !== 'looms' && k !== 'hf' && bcOk(o[k])) o[k] = Math.max(0, o[k] - f * (by[k] || 0));
    if (o.looms != null && gone) o.looms -= 1; if (Array.isArray(o) ? !(o[0] > 0.01) : (o.looms != null && o.looms <= 0) || (o.fp != null && gone && lv.startsWith('l|'))) delete D[d]; else D[d] = o; };
  const plant = (d, l) => { for (const x of P.plant_figs || []) if (x.d === d && +x.l === l) for (const lv of x.k) { const D = pf(lv), a = D && D[d]; if (!a) continue; const o = {fp: a.fp - x.fp, n: Math.max(0, a.n - 1)}; if (o.fp > 1) D[d] = o; else delete D[d]; } };
  for (const [d, M] of O.ld) { if (O.all.has(d)) continue; const R = P.lds.d[d];
    for (const [l, I] of M) {
      const mine = R.map((r, i) => i).filter((i) => R[i][0] === l), full = mine.every((i) => I.has(i)), lp = (P.parts['l|' + l] || {})[d], lh = (P.hrs || {})['l|' + l], lu = ((P.util || {})['l|' + l] || {})[d], w = (P.levels['l|' + l] || {}).width, by = new Map(), f = [...I].reduce((a, i) => a + R[i][1], 0);
      for (const lv of ['floor', 'l|' + l].concat(w ? ['w|' + w] : [])) by.set(lv, [full ? 1 : f, full]);
      for (const n of [2, 3, 4]) for (const i of I) { const j = R[i][n]; if (j < 0) continue; const lv = P.lds.lv[j], o = by.get(lv) || by.set(lv, [0, mine.every((z) => R[z][n] !== j || I.has(z))]).get(lv); o[0] += R[i][1]; }
      for (const [lv, [k, gone]] of by) { less(parts, lv, d, lp, k, gone); if (lh && lh[d]) less(hrs, lv, d, lh[d], k, gone); if (full && lu && !/^(q|wt|wy)\|/.test(lv)) { if (lv.startsWith('l|')) delete util(lv)[d]; else less(util, lv, d, lu, 1, true); } }
      if (full) { rowOut.add(d + '|' + l); plant(d, l); } else for (const i of I) rowOut.add(`${d}|${l}|${R[i][2] < 0 ? 'Unassigned' : P.lds.lv[R[i][2]].split('|').slice(2).join('|')}`);
    } }
  for (const [d, S] of O.abs) if (!O.all.has(d)) for (const l of S) { rowOut.add(d + '|' + l); plant(d, l); }
  const cut = new Map();
  // the folding figures of a day (a whole day's are among them): everything that rests on them is worked again from the days left, on that day and every later one: the folding %s (bcSAt), the month to date, how far
  // folding is behind, the held day and its folding %, the normal shortage. The day itself has no shortage and no B grade of its own, and its folded cost is without its B grade and cut pieces.
  const FO = new Set([...O.f, ...O.all]), F0 = [...FO].sort()[0], FL = FO.size && P.fb.fd.some((x) => FO.has(x.date)) ? bcFoldLess(P, FO) : null; if (FL) Q.fb = Object.assign({}, P.fb, {fd: FL.fd});
  if (O.all.size || O.n.size || O.f.size) { Q.cost = Object.assign({}, P.cost);
    if (FL) { const own = new Map(FL.fd.map((x) => [x.date, x])); for (const d of Object.keys(P.cost)) if (d >= F0) { const {fu, fuh, fun, fuc, fuf, ...c} = P.cost[d]; Q.cost[d] = Object.assign(c, bcFoldPart(FL.fd, own.get(d), bcOk(c.fcost) ? FL.nf.get(d) : null, d)); } }
    for (const d of O.f) if (P.cost[d]) { const c = Q.cost[d]; Q.cost[d] = Object.assign({}, c, {bl: null, fA: null, fP: null, ...(bcOk(c.fcost) && c.fr ? {fcost: c.fcost - c.fr, fr: 0} : {})}); }
    for (const d of O.all) if (P.cost[d]) Q.cost[d] = {pk: P.cost[d].pk, cost: null, af: null, fcost: null, fbd: null, fbm: null, bl: null, cut: null, m: null, lines: {}, fA: null, fP: null, fmtd: null, fwhy: null, bec: null, bel: null};
    for (const [d, S] of O.n) { const c = Q.cost[d]; if (!c || O.all.has(d)) continue; const a = [...S].reduce((t, n) => t + (c.lines[n] || 0), 0), t = c.tot ?? c.cost, m = (v) => bcOk(v) ? v - a : v;
      Q.cost[d] = Object.assign({}, c, {cost: m(c.cost), ...(bcOk(c.tot) ? {tot: m(c.tot)} : {}), fcost: m(c.fcost), bec: m(c.bec), lines: Object.fromEntries(Object.entries(c.lines).filter(([n]) => !S.has(n)))}); if (t > 0) cut.set(d, a / t); } }
  if (P.money) Q.money = Object.assign({}, P.money, {rows: P.money.rows.filter((r) => !O.all.has(r.date) && !rowOut.has(r.date + '|' + r.loom) && !rowOut.has(`${r.date}|${r.loom}|${r.hg}`) && !(r.guess && O.g.has(r.guess)))
    .map((r) => { const k = cut.get(r.date); if (!k) return r; const o = Object.assign({}, r); for (const f of ['lcost', 'lcost_gap']) if (bcOk(r[f])) o[f] = r[f] * (1 - k); return o; })});
  return Q;
}
// Of a figure's checks, those whose entries are left out on this level: not the ones on which quality a loom ran, where the loom's own reading is what counts
const bcWhichOk = (F, lv) => F.side === 'loom' && !F.wf && !F.vsref && !BC_VS_REF.includes(F.name) && ['floor', 'width', 'loom'].includes(bcLvKind(lv));
const bcOutKey = (P, D, F, lv) => bcWhichOk(F, lv) ? D.filter((x) => !bcE(x).w) : D;
// Does a check touch the claim's own data: an entry of it on the claim's level and days?
function bcTouch(P, c, F, lv, W) {
  const e = bcE(c), days = c.days.filter((d) => W.some(([a, b]) => d >= a && d <= b)); if (!days.length) return false;
  if ((e.u || e.g || (c.lvs || []).includes('wt|unknown')) && c.lvs && !c.lvs.includes(lv)) return false;
  if (e.u || e.all || e.g) return true; if (e.f) return F.side !== 'loom'; if (e.n) return F.side !== 'loom'; if (e.p) return bcGapPart(P, [c], F, lv, W) > 0;
  if (e.w && bcWhichOk(F, lv)) return false;
  const O = bcOutOf(P, [c]); return days.some((d) => (F.side === 'cost' && O.s.has(d)) || [...(O.ld.get(d) || [])].some(([l, I]) => [...I].some((i) => bcInLv(P, lv, d, l, i))) || [...(O.abs.get(d) || [])].some((l) => bcInLv(P, lv, d, l, null)));
}
// The figures measured against a quality's own target or benchmark: there a wrong quality moves the floor's too
const BC_VS_REF = ['erpm_gap_t', 'erpm_gap_b', 'erpm_t', 'erpm_b'].map((k) => BC_FIGS[k].name);
// The part of a level's picks not priced, for the reasons these checks give, on their days: what an amount of money is short by (a figure a pick or a loom is on the priced ones alone, and Coverage tells the gap itself)
function bcGapPart(P, D, F, lv, W) {
  const E = D.filter((c) => bcE(c).p); if (!E.length || !P.money || F.side !== 'money' || F.agg !== 'mean') return 0; const own = /^(Profit|Loom cost)/.test(F.name);
  return Math.max(...W.map(([a, b]) => { const R = bcMoneyAt(P, a, b).filter(bcLvRow(lv)), t = R.reduce((s, r) => s + r.picks, 0); return t > 0 ? R.filter((r) => E.some((c) => c.days.includes(r.date) && (bcE(c).soft ? own && !r.gap && !r.costed : r.gap === bcE(c).p))).reduce((s, r) => s + r.picks, 0) / t : 0; }));
}
const bcOutOf = (P, D) => { const c = bcC(P), k = D.map((x) => x.id).join(); if (!c.dq) c.dq = new Map(); if (!c.dq.has(k)) c.dq.set(k, {O: bcOut(P, D), Q: null}); return c.dq.get(k).O; };
const bcLeaveOf = (P, D) => { bcOutOf(P, D); const o = bcC(P).dq.get(D.map((x) => x.id).join()); return o.Q || (o.Q = bcLeave(P, o.O)); };
// How much of a claim's picks (or cost) a check's entries hold: what the checks of a tag are ordered by
function bcDoubtPart(P, c, F, lv, W) {
  if (bcE(c).u) return 2; if (bcE(c).p) return bcGapPart(P, [c], F, lv, W);
  return Math.max(...W.map(([a, b]) => { if (!bcE(c).n) return bcOutWin(P, bcOutOf(P, [c]), lv, a, b, F.side === 'cost', false); let x = 0, y = 0; for (const [d, k] of Object.entries(P.cost)) if (d >= a && d <= b) { y += k.tot ?? k.cost ?? 0; if (c.days.includes(d)) x += bcE(c).n.reduce((t, n) => t + (k.lines[n] || 0), 0); } return y > 0 ? x / y : 0; }));
}
// The checks that tag a claim {fig, lv, from, to, stat, vs, …}, the one with most of its data first; [] = none does. own (MB13B): a figure worked beside the pack (Ask's picks lost): {F, as: the figure whose checks it takes, val(O): its
// value, or its change against vs, without the entries O; null: with them all}
function bcDue(P, c) {
  const F = c.own ? c.own.F : bcFigDef(P, c.fig); if (!F || !(P.checks || []).length || !c.from || !c.to) return [];
  if (F.nb) return nbDue(P, F);   // MB7
  const f0 = c.own ? c.own.as : bcDoubtFig(c.fig);
  if (!P.dbt) return P.checks.filter((x) => x.figs.includes(f0) && (!x.lvs || x.lvs.includes(c.lv)) && x.days.some((d) => d >= c.from && d <= c.to));
  const C = bcC(P), key = JSON.stringify([c.fig, c.lv, c.from, c.to, c.stat, c.vs, c.dir, c.line, c.order, c.of, c.since]); if (!C.du) C.du = new Map(); if (C.du.has(key)) return C.du.get(key);
  const put = (v) => { C.du.set(key, v); return v; }, back = (o) => F.wf ? bcAdd(o.to, 1 - WF.win) : F.pace ? [o.to.slice(0, 8) + '01', bcAdd(o.to, 1 - PACE_N)].sort()[0] : o.from, W = [[back(c), c.to]].concat(c.vs && c.vs.from && c.vs.to ? [[back(c.vs), c.vs.to]] : []);   // back: a grade reads its 14 days, a month's pace the month and its last 7 days
  const D = P.checks.filter((x) => x.figs.includes(f0)), hit = D.filter((x) => bcTouch(P, x, F, c.lv, W)); if (!hit.length) return put([]);
  if (!hit.some((x) => bcE(x).u) && !bcMoves(P, c, F, D, W)) return put([]);
  // the one named: of those with most of the claim's data, the first that turns or moves it on its own; else the largest
  const L = hit.map((x) => [x, bcDoubtPart(P, x, F, c.lv, W)]).sort((x, y) => y[1] - x[1]).map((x) => x[0]), i = L.slice(0, 8).findIndex((x) => bcE(x).u || bcMoves(P, c, F, [x], W));
  return put(i > 0 ? [L[i]].concat(L.filter((x, j) => j !== i)) : L);
}
// Would leaving out what these checks question turn the claim or move it by a tenth?
function bcMoves(P, c, F, D, W) {
  if (bcGapPart(P, D, F, c.lv, W) >= BC_DOUBT_BY - 1e-12) return true;
  // the figure is worked again without the entries; one that cannot be (a grade of 14 days, a beam's hours) goes by the share left out, as a cost figure does for loom-days and for metres
  const again = !(F.wf || F.beam || ['chg_h', 'weft_rs', 'beam_rs'].includes(c.fig)), K = bcOutKey(P, D, F, c.lv), O = bcOutOf(P, K), cost = F.side === 'cost', rows = cost && (O.ld.size || O.s.size || O.abs.size) ? Object.assign({}, O, {all: new Set(), f: new Set()}) : null;
  const share = (o, gone) => Math.max(...W.map(([a, b]) => bcOutWin(P, o, c.lv, a, b, cost, gone))) >= BC_DOUBT_BY - 1e-12;
  if (again ? (rows ? share(rows, false) : F.agg === 'mean' && share(O, true)) : share(O, false)) return true;
  if (!again) return false;
  const k = ['days', undefined, null].includes(c.stat) ? Object.assign({}, c, {stat: 'value'}) : c, a = c.own ? c.own.val(null) : bcStat(P, k).v; if (!bcOk(a)) return false;
  const b = c.own ? c.own.val(O) : bcStat(bcLeaveOf(P, K), k).v, dp = c.own ? F.dp : bcStatDp(P, k), r = (v) => +v.toFixed(dp) || 0;
  return !bcOk(b) || (r(a) !== r(b) && (Math.sign(r(a)) !== Math.sign(r(b)) || Math.abs(b - a) >= BC_DOUBT_BY * Math.abs(a) - 1e-12));
}
// The name of the check that tags a claim, kept with its evidence for the finding's tag ({} = none)
const bcDoubtTag = (P, c) => { const D = P.dbt ? bcDue(P, c) : []; return D.length ? {doubt: D[0].name} : {}; };
// A stored finding's: the first of its claims that has one ('' = a brief written before MB5)
const brDoubtOf = (f, E) => { for (const id of (f && f.claims) || []) if (E && E[id] && E[id].doubt) return E[id].doubt; return ''; };
// The checks that tag a figure's own value on a level over a window
const bcDoubtOf = (P, fig, lv, from, to) => bcDue(P, {fig, lv, from, to, stat: 'value'});
// How much a check questions, in words (its newest day in the pack)
function bcDoubtSize(P, c) {
  const e = bcE(c), d = c.days.filter((x) => P.days.includes(x) || P.cost[x]).slice(-1)[0], pc = (v) => v >= 0.01 ? Math.round(100 * v) + '%' : 'under 1%';
  if (e.u) return 'not known'; if (e.p) { const v = d ? bcGapPart(P, [c], {side: 'money', agg: 'mean', name: 'Profit'}, 'floor', [[d, d]]) : 0; return v > 0 ? `${pc(v)} of the day's picks` : 'none of the day\'s picks'; } if (e.f) return c.days.length === 1 ? 'the day\'s folding figures' : `${c.days.length} days' folding figures`; if (e.all) return c.days.length === 1 ? 'the whole day' : c.days.length ? `${c.days.length} whole days` : 'none'; if (!d) return 'none in the data';
  if (e.n) { const k = P.cost[d], t = k && (k.tot ?? k.cost), v = k ? e.n.reduce((a, n) => a + (k.lines[n] || 0), 0) : 0; return t > 0 && v > 0 ? `${pc(v / t)} of the day's cost` : 'none of the day\'s cost'; }
  if (e.g) { const R = ((P.money || {}).rows || []).filter((r) => r.date === d && !r.gap), t = R.reduce((a, r) => a + r.picks, 0), v = R.filter((r) => r.guess === e.g).reduce((a, r) => a + r.picks, 0); return t > 0 && v > 0 ? `${pc(v / t)} of the day's priced picks` : 'none of the day\'s priced picks'; }
  const O = bcOut(P, [c]), v = bcOutShare(P, O, 'floor', d, false, false), s = O.s.get(d); return v > 0 ? `${pc(v)} of the day's picks` : s > 0 ? `${pc(s)} of the day's metres` : 'none of the day\'s picks';
}
// A candidate's doubt, on the claim it will most likely be told as: a day's move with the value itself, anything else its value on the day (a rise: over its days)
function bcCandDoubt(P, c) {
  const at = {fig: c.fig, lv: c.lv, from: c.kind === 'rise' ? c.from : c.day, to: c.kind === 'rise' ? c.to : c.day, stat: 'value'}, D = c.kind === 'day' && c.vs && P.dbt ? bcDue(P, Object.assign({}, at, {stat: 'change', vs: c.vs})) : [], E = D.length ? D : bcDue(P, at);
  c.doubt = E.length > 0; if (c.doubt && E[0].name) c.check = E[0].name; return c;
}

// ================================================================ 9. Places a brief may link to
// Each place: the tab and card it opens and the options a visit may set (Round D1 push 3 makes the visits). width: the
// loom-width row; period: the card's own period (any dates); ref: the reference picked; view: the card's view switch; sort:
// its Sorting basis (any of the bases listed) and direction; hl: what may be outlined (loom, hg, day, line, quality).
const BP_REF = ['Benchmark', 'Best', 'Target'];
const BRIEF_PLACES = [
  {id: 'act-picks', tab: 'actions', card: 'Picks by quality', open: 'picks', width: true, period: true, hl: ['hg']},
  {id: 'act-eff', tab: 'actions', card: 'Efficiency by quality', open: 'eff', width: true, period: true, hl: ['hg']},
  {id: 'act-cfm', tab: 'actions', card: 'Average CFM per loom by quality', open: 'cfm', width: true, period: true, hl: ['hg']},
  {id: 'act-off', tab: 'actions', card: 'Powered down, loom by loom', open: 'off', width: true, hl: ['loom']},
  {id: 'act-floor', tab: 'actions', card: 'Looms at the floor pressure', open: 'floor', hl: ['loom']},
  {id: 'act-real', tab: 'actions', card: 'Realisation per pick by quality', open: 'real', width: true, period: true, view: ['Bars', 'Pie'], hl: ['hg'], money: true},
  {id: 'act-fq', tab: 'actions', card: 'Folded cost per pick by quality', open: 'fq', width: true, period: true, hl: ['hg'], money: true},
  {id: 'act-fold', tab: 'actions', card: 'Folding shortage by day', open: 'fold', period: true, hl: ['day', 'quality']},
  {id: 'act-be', tab: 'actions', card: 'Break-even realisation by day', open: 'be', period: true, hl: ['day'], money: true},
  {id: 'prio', tab: 'actions', card: 'Work on these first', width: true, hl: ['loom']},
  {id: 'saving', tab: 'actions', card: 'Where the saving is', hl: ['line']},
  {id: 'prodchk', tab: 'actions', card: 'Production check: loom readings vs the costing file', hl: ['hg']},
  {id: 'cpp-why', tab: 'costing', card: 'Why cost per pick made moved', hl: ['line']},
  {id: 'cpp', tab: 'costing', card: 'Cost per pick made', period: true, hl: ['day']},
  {id: 'cpp-mtd', tab: 'costing', card: 'Month to date', hl: ['line']},
  {id: 'real-trend', tab: 'realisation', card: 'Trend', period: true, width: true, hl: ['day'], money: true},
  {id: 'real-by', tab: 'realisation', card: 'By loom', alt: ['By head group'], period: true, since: true, width: true, view: ['By loom', 'By head group'], sort: true, hl: ['loom', 'hg'], money: true},
  {id: 'real-width', tab: 'realisation', card: 'By width', period: true, hl: ['width'], money: true},
  {id: 'q-grid', tab: 'quality', card: 'Gap to the reference, by head group', qperiod: true, width: true, ref: BP_REF, hl: ['hg']},
  {id: 'q-cur', tab: 'quality', card: 'Current vs reference', qperiod: true, width: true, ref: BP_REF, sort: true, hl: ['hg']},
  {id: 'chg-pairs', tab: 'quality', card: 'Changeovers by pair', period: true, width: true, sort: true, hl: []},   // CQ chain CQ2
  {id: 'cfm-cmp', tab: 'cfm', card: 'Current vs benchmark, best and target', period: true, since: true, width: true, ref: BP_REF, view: ['Bars', 'Gap'], hl: ['loom', 'hg']},
  {id: 'erpm-cmp', tab: 'erpm', card: 'Current vs benchmark, best and target', period: true, since: true, width: true, ref: BP_REF, hl: ['loom', 'hg']},
  {id: 'press-floor', tab: 'pressure', card: 'Floor by day', period: true, hl: ['day']},
  // CQ chain CQ4 (23 Dec 2026): Air and compressor on one of its three views (Compressor power: against what was expected), its own period
  {id: 'cfm-air', tab: 'cfm', card: 'Air and compressor', period: true, view: ['CFM', 'Air per 1,000 picks', 'Compressor power'], hl: []},
  // CQ chain CQ3 (23 Dec 2026): the Stops tab; util kept its id when the calendar left (Other lost time by loom took its place)
  {id: 'stops-24', tab: 'utilisation', card: 'Where the 24 hours went', period: true, width: true, hl: []},
  {id: 'weft-q', tab: 'utilisation', card: 'Weft by quality', width: true, view: ['Grade A', 'Grade B', 'Grade C', 'Grade D', 'Grade E', 'No grade', 'All looms'], hl: ['hg']},   // WD2: view + hl = that quality's looms at that grade, open under its row
  {id: 'weft-fix', tab: 'utilisation', card: 'Looms to fix first', width: true, hl: ['loom']},
  {id: 'weft-why', tab: 'utilisation', card: 'What is behind it', width: true, view: ['Weft yarn', 'Days since beam change', 'Line and shift', 'Restart time'], hl: ['weftyarn']},   // WD2: hl = the looms behind that yarn, open under the chart
  {id: 'util', tab: 'utilisation', card: 'Other lost time', period: true, since: true, width: true, hl: ['loom']},
  {id: 'warp-q', tab: 'warp', card: 'By quality', width: true, view: ['Picks lost', 'A loom a day', 'In all'], wt: true, hl: ['hg']},
  // B chain WT (design section 6): Warp breaks → By warp type, its period, width and level; wt on warp-q = the Warp type box
  {id: 'warp-type', tab: 'warp', card: 'By warp type', period: true, width: true, view: ['Warp type', 'Warp yarn'], hl: ['warptype', 'warpyarn']},
  {id: 'missed', tab: 'data', card: 'Missed loom readings', hl: ['loom']},
  // B chain BOT-1 (ask bot design section 8): Effective RPM's Picks by day, with its own period and a day outlined
  {id: 'erpm-picks', tab: 'erpm', card: 'Picks by day', period: true, hl: ['day']},
  // B chain GL2 (guessed links design 6): Actions → Guessed links (the Admin approves or fixes there) and Head-group links →
  // Guessed links report, each with a guessed name (or head group) outlined
  {id: 'act-guess', tab: 'actions', card: 'Guessed links', hl: ['name'], money: true},
  {id: 'hgl-report', tab: 'links', card: 'Guessed links report', hl: ['name'], money: true},
  // BM chain BM2 (beam balance design section 8): Actions → Beams (a loom outlined) and Actions → Gating plan (a day picked)
  {id: 'beams', tab: 'actions', card: 'Beams', width: true, hl: ['loom']},
  {id: 'gating', tab: 'actions', card: 'Gating plan', hl: ['day', 'loom']},
  // BM chain BM3 (beam balance design section 8): Warp breaks → Breaks by beam (the tab's period), and Beam history on one of its four views
  {id: 'beam-rate', tab: 'warp', card: 'Breaks by beam', period: true, width: true, hl: ['loom']},
  {id: 'beam-hist', tab: 'warp', card: 'Beam history', width: true, view: ['Ranking', 'Start and end', 'Length', 'Long falls'], hl: ['loom', 'hg']},
  // MB5 (app audit change 30): Warp breaks → Beams in a row that break, every beam in the data
  {id: 'warp-runs', tab: 'warp', card: 'Beams in a row that break', width: true, hl: ['loom', 'hg']},
  // BM chain BM4 (beam balance design 5.7): Realisation → Realisation lost to beam stops, its own period, a loom outlined
  {id: 'beam-loss', tab: 'realisation', card: 'Realisation lost to beam stops', period: true, width: true, hl: ['loom'], money: true},
  // CQ chain CQ5 (24 Dec 2026): the cards the brief and the bot could not open; each opens on the page's own choices (bench: on the figure of its view and
  // the quality outlined)
  {id: 'act-trend', tab: 'actions', card: 'Trend', width: true, hl: []},
  {id: 'q-drift', tab: 'quality', card: 'Drift alerts', width: true, hl: []},
  {id: 'bench', tab: 'benchmarks', card: 'RPM: benchmark', width: true, view: ['RPM', 'Effective RPM', 'Air & CFM', 'Main pressure', 'Warp breaks'], hl: ['hg']},
  {id: 'cfm-ref', tab: 'cfm', card: 'If every loom ran at its reference CFM', width: true, hl: []},
  {id: 'cfm-run', tab: 'cfm', card: 'Reference vs running CFM', width: true, hl: ['loom']},
  {id: 'cfm-trend', tab: 'cfm', card: 'Trend', width: true, hl: []},
  {id: 'cfm-excess', tab: 'cfm', card: 'Excess CFM by day', width: true, hl: []},
  {id: 'erpm-ref', tab: 'erpm', card: 'If every loom ran at its reference effective RPM', width: true, hl: []},
  {id: 'erpm-real', tab: 'erpm', card: 'Realisation now vs benchmark, best and target', width: true, hl: [], money: true},
  {id: 'erpm-run', tab: 'erpm', card: 'Reference vs running effective RPM', width: true, hl: ['loom']},
  {id: 'erpm-trend', tab: 'erpm', card: 'Trend', width: true, hl: []},
  {id: 'press-ref', tab: 'pressure', card: 'If every loom ran at its reference pressure', hl: []},
  {id: 'press-ladder', tab: 'pressure', card: 'Floor ladder', hl: []},
  {id: 'press-cmp', tab: 'pressure', card: 'Current vs benchmark and best', since: true, hl: []},
  {id: 'press-run', tab: 'pressure', card: 'Reference vs running pressure', hl: ['loom']},
  {id: 'press-trend', tab: 'pressure', card: 'Trend', hl: []},
  {id: 'press-hold', tab: 'pressure', card: 'Head groups holding the floor up', hl: ['hg']},
  // WD3 (section 6): on one of its measures, for the loom or quality named (the card is that one's, so nothing is outlined in it)
  {id: 'stops-trend', tab: 'utilisation', card: 'Trend', width: true, since: true, view: ['Efficiency', 'Weft breaks', 'Warp breaks', 'Hours lost to weft', 'Hours lost to warp', 'Hours powered down', 'Hours'], hl: ['loom', 'hg']},
  {id: 'warp-loom', tab: 'warp', card: 'Loom-wise', width: true, since: true, hl: []},
  {id: 'warp-trend', tab: 'warp', card: 'Trend', width: true, hl: []},
  {id: 'warp-flag', tab: 'warp', card: 'Flagged looms', width: true, hl: ['loom']},
  {id: 'warp-over', tab: 'warp', card: 'Qualities breaking at over twice the width median', width: true, hl: []},
  {id: 'cost-fixvar', tab: 'costing', card: 'Fixed against variable cost', hl: []},
  {id: 'cost-real', tab: 'costing', card: 'Realisation against cost per pick folded', hl: [], money: true},
  {id: 'cost-type', tab: 'costing', card: 'Cost per pick made by cost type', hl: []},
  {id: 'cost-picks', tab: 'costing', card: 'Picks per day', hl: []},
  {id: 'cost-absorb', tab: 'costing', card: 'Fixed-cost absorption', hl: []},
  {id: 'cost-line', tab: 'costing', card: 'Any single expense line', hl: []},
  {id: 'cost-power', tab: 'costing', card: 'Power', hl: []},
  {id: 'cost-labour', tab: 'costing', card: 'Labour', hl: []},
  {id: 'cost-prod', tab: 'costing', card: 'Production by quality head group', hl: ['hg']},
  {id: 'cost-metres', tab: 'costing', card: 'Metres per day, one head group', hl: []},
  {id: 'cost-stock', tab: 'costing', card: 'Stock and dispatch', hl: []},
  {id: 'loss', tab: 'costing', card: 'Quality loss', hl: []},
  {id: 'loss-pick', tab: 'costing', card: 'Quality loss per good pick', hl: []},
  {id: 'loss-vol', tab: 'costing', card: 'Quality loss and volume', hl: []},
  {id: 'bg-hg', tab: 'costing', card: 'B grade by head group', hl: ['hg']},
  {id: 'bg-share', tab: 'costing', card: 'B grade share by head group', hl: []},
  {id: 'bg-loom', tab: 'costing', card: 'Loom-wise B grade', hl: ['loom']},
  {id: 'bg-why', tab: 'costing', card: 'B-grade reasons', hl: []},
  {id: 'real-cover', tab: 'realisation', card: 'Coverage', width: true, hl: [], money: true},
  {id: 'real-over', tab: 'realisation', card: 'By loom over time', width: true, hl: [], money: true},
  {id: 'real-steps', tab: 'realisation', card: 'Per folded pick', width: true, hl: [], money: true},
  // MB4: what each quality and loom earns and the price a quality needs (its own period, By quality or By loom, a row outlined); the month at this pace, on Realisation and on Costing
  {id: 'real-earns', tab: 'realisation', card: 'What each quality earns, and the price it needs', alt: ['What each loom earns'], period: true, since: true, width: true, view: ['By quality', 'By loom'], hl: ['hg', 'loom'], money: true},
  {id: 'real-pace', tab: 'realisation', card: 'Where the month will end', width: true, hl: [], money: true},
  {id: 'cost-pace', tab: 'costing', card: 'Where the month will end', hl: []},
  // WD chain LD (24 Dec 2026): the loom dashboard, a full-screen page over whatever tab is open (page: no card, no visit). hl = the loom (needed), view = the measure drawn, day = the day picked on it
  {id: 'loom', tab: 'loom', card: 'Loom dashboard', page: true, view: ['Efficiency', 'RPM', 'Effective RPM', 'CFM', 'Weft breaks', 'Warp breaks', 'Cost per pick folded'], hl: ['loom']}
];
const BP_HL = ['loom', 'hg', 'day', 'line', 'quality', 'width', 'warptype', 'warpyarn', 'weftyarn', 'name'];
const BP_WT = ['tpm', 'nontpm', 'sized', 'mono', 'unknown'];   // warp-q's wt: the Warp type box (WT_ORDER, calc.js)
// A link: {place, width, day, from, to, ref, view, sort: {basis, desc}, hl: {kind, key}} → '' when it is fine, else the reason.
// B chain BOT-1 (ask bot design section 8): day = the date chip's day for the visit, on an Actions or Costing place only, one
// of the loom data's days up to the latest.
// MB1: the loom page's measure was called Cost per pick until 25 Dec 2026: a stored brief's link still opens it
const bpView = (pl, v) => pl && pl.id === 'loom' && v === 'Cost per pick' ? 'Cost per pick folded' : pl && pl.id === 'warp-q' && {Rate: 1, Breaks: 1}[v] ? (v === 'Rate' ? 'A loom a day' : 'In all') : v;
function bcLinkWhy(P, k) {
  const pl = BRIEF_PLACES.find((x) => x.id === (k && k.place));
  if (!pl) return `no place "${k && k.place}"; use an id from the pack's places list`;
  const allowed = new Set(['place', 'width', 'day', 'from', 'to', 'ref', 'view', 'sort', 'hl', 'label', 'wt', 'since']);
  for (const x of Object.keys(k)) if (!allowed.has(x)) return `${pl.id} takes no option "${x}"; allowed: ${[...allowed].join(', ')}`;
  if (k.width != null && (!pl.width || !['190', '280', 'all'].includes(String(k.width)))) return `${pl.id}: width must be 190, 280 or all, on a place with the loom-width row`;
  if (pl.page && !(k.hl && k.hl.kind === 'loom' && (P.levels || {})['l|' + k.hl.key])) return `${pl.id}: name the loom (hl: {kind: loom, key: its number}), one in the data`;   // LD
  if (k.day != null && !(pl.tab === 'actions' || pl.tab === 'costing' || pl.page)) return `${pl.id}: a day is set on an Actions or Costing place only (the date chip)`;
  if (k.day != null && !((P.days || []).includes(k.day) && (!P.day || k.day <= P.day))) return `${pl.id}: the day must be one of the loom data's days, as YYYY-MM-DD, up to the latest`;
  if ((k.from || k.to) && !(pl.period || pl.qperiod)) return `${pl.id} has no period`;
  if ((k.from || k.to) && !(/^\d{4}-\d\d-\d\d$/.test(k.from || '') && /^\d{4}-\d\d-\d\d$/.test(k.to || '') && k.from <= k.to && (!P.day || k.to <= P.day))) return `${pl.id}: the period needs from ≤ to, as YYYY-MM-DD, up to the brief's day`;
  if (k.since != null && !(pl.since && k.since === 'beam')) return `${pl.id}: since is beam (each loom since its own beam changeover), on a place that lists looms or a loom's Trend only`;   // WD3
  if (k.since != null && (k.from || k.to)) return `${pl.id}: since beam is a period of its own: give it or from and to, not both`;
  if (k.since != null && pl.id === 'stops-trend' && !(k.hl && k.hl.kind === 'loom')) return `${pl.id}: since beam needs the loom (hl)`;
  if (k.since != null && ((k.hl && k.hl.kind === 'hg') || k.view === 'By head group' || k.view === 'By quality')) return `${pl.id}: since beam is for looms, not for a head group`;
  if (k.ref != null && !(pl.ref || []).includes(k.ref)) return `${pl.id}: ref must be one of ${(pl.ref || ['none']).join(', ')}`;
  if (k.view != null && !(pl.view || []).includes(bpView(pl, k.view))) return `${pl.id}: view must be one of ${(pl.view || ['none']).join(', ')}`;
  if (k.sort != null && !(pl.sort && typeof k.sort === 'object' && typeof k.sort.basis === 'string' && k.sort.basis.length <= 60)) return `${pl.id}: no Sorting basis to set, or it needs {basis, desc}`;
  if (k.hl != null && !(k.hl && pl.hl.includes(k.hl.kind) && BP_HL.includes(k.hl.kind) && k.hl.key != null && String(k.hl.key).length <= 80)) return `${pl.id}: outline one of ${pl.hl.join(', ')} with a key`;
  if (k.label != null && (typeof k.label !== 'string' || k.label.length > 60)) return `${pl.id}: a label is text of 60 characters at most`;
  if (k.wt != null && !(pl.wt && BP_WT.includes(k.wt))) return `${pl.id}: wt (the Warp type box) is set on warp-q only, one of ${BP_WT.join(', ')}`;
  return '';
}

// ================================================================ 9b. The coverage map (B chain COV, 21 Dec 2026)
// Conventions "Wider tools follow every change": every card the app draws for the Admin with the analysis on, keyed as the
// search index keys a card (navIndex in app/nav.js: 'c:' + tab + '|' + navNorm(heading)), is either the BRIEF_PLACES id
// that opens it or 'no: <reason>'. CQ5 (24 Dec 2026): none is left 'not reachable yet'; a new card gets its place or its reason.
// Pure data: never in the pack. tests/test_headless.py (test_brief_cover) walks every tab on the synthetic run and fails on a
// card with no entry, an entry that matches no card, or a place id that is not in BRIEF_PLACES or does not open that card.
const BCV_ISSUES = 'no: a section of the Data issues view; the issues reach the brief and the bot as data doubts on the figures they touch (bcChecks)';
const BCV_FILE = 'no: a check of the plant\'s costing file; a failed check reaches the brief and the bot as a data doubt on the costing figures ("see Sheet checks on Costing")';
const BCV_SET = 'no: a setting';
const BCV_MASTERS = 'no: the fabric masters (records, switches and their history), not a plant figure';
const BCV_DATA = 'no: data health (files, days and backups); missed readings and the data issues reach the brief and the bot as data doubts on the figures they touch';
const BCV_FABRIC = 'no: the fabric app\'s read (its records and read health), not a plant figure';
const BCV_ACCESS = 'no: Access (who may sign in)';
const BRIEF_COVER = {
  // Daily Brief tab: the Data issues view's sections (the brief's own cards are the brief itself)
  'c:brief|new on this day': BCV_ISSUES, 'c:brief|standing, and it affects this day': BCV_ISSUES, 'c:brief|standing, elsewhere': BCV_ISSUES,
  'c:brief|solution given, waiting for the fix': BCV_ISSUES, 'c:brief|already corrected by the app': BCV_ISSUES, 'c:brief|known': BCV_ISSUES,
  'c:brief|resolved': BCV_ISSUES, 'c:brief|fabric app against the masters': BCV_ISSUES, 'c:brief|fabric app and masters against the plant data': BCV_ISSUES,
  // Actions (the tile cards, act-picks to act-be, open from a tile: the search index does not list them)
  'c:actions|needs a head group': 'no: a form (a new style name named and linked to its fabric)',
  'c:actions|beams': 'beams', 'c:actions|gating plan': 'gating',   // BM chain BM2
  'c:actions|work on these first': 'prio',
  'c:actions|did the fix work?': 'no: the brief and the bot are told of each tick as an event, on its loom or on the floor; the before and after stand on the card',   // MB chain MB5; the brief's follow-up of a fix is Round MB7
  'c:actions|where the saving is': 'saving',
  'c:actions|trend': 'act-trend',
  'c:actions|production check: loom readings vs the costing file': 'prodchk',
  // CQ5: the tab brief itself, at the top of each tab
  ...Object.fromEntries(['quality', 'benchmarks', 'cfm', 'erpm', 'pressure', 'utilisation', 'warp', 'costing', 'realisation'].map((t) => [`c:${t}|today on this tab`, 'no: the tab\'s own brief; the main brief names it in Also on the tabs, and the bot reads it with the tab_brief tool'])),
  // Quality
  'c:quality|gap to the reference, by head group': 'q-grid',
  'c:quality|current vs reference': 'q-cur',
  'c:quality|changeovers by pair': 'chg-pairs',   // CQ chain CQ2
  'c:quality|drift alerts': 'q-drift',
  // Benchmarks (its heading names the figure and reference picked)
  'c:benchmarks|rpm: benchmark': 'bench',
  // CFM
  'c:cfm|if every loom ran at its reference cfm': 'cfm-ref',
  'c:cfm|air and compressor': 'cfm-air',
  'c:cfm|current vs benchmark, best and target, by loom': 'cfm-cmp',
  'c:cfm|reference vs running cfm': 'cfm-run',
  'c:cfm|trend': 'cfm-trend',
  'c:cfm|excess cfm by day': 'cfm-excess',
  // Effective RPM
  'c:erpm|if every loom ran at its reference effective rpm': 'erpm-ref',
  'c:erpm|current vs benchmark, best and target, by loom': 'erpm-cmp',
  'c:erpm|realisation now vs benchmark, best and target, by loom': 'erpm-real',
  'c:erpm|reference vs running effective rpm': 'erpm-run',
  'c:erpm|trend': 'erpm-trend',
  'c:erpm|picks by day': 'erpm-picks',
  // Pressure
  'c:pressure|if every loom ran at its reference pressure': 'press-ref',
  'c:pressure|floor ladder': 'press-ladder',
  'c:pressure|current vs benchmark and best, by loom': 'press-cmp',
  'c:pressure|reference vs running pressure': 'press-run',
  'c:pressure|trend': 'press-trend',
  'c:pressure|floor by day': 'press-floor',
  'c:pressure|head groups holding the floor up': 'press-hold',
  // Stops (CQ chain CQ3; its tab id is still utilisation, so kept links and saved places hold)
  'c:utilisation|where the # hours went': 'stops-24', 'c:utilisation|weft by quality': 'weft-q', 'c:utilisation|looms to fix first': 'weft-fix',
  'c:utilisation|what is behind it': 'weft-why', 'c:utilisation|other lost time': 'util',
  'c:utilisation|trend': 'stops-trend',
  // Warp breaks (the loom-wise card is named after the quality picked)
  'c:warp|by quality': 'warp-q',
  'c:warp|by warp type': 'warp-type',   // B chain WT
  'c:warp|loom-wise: rangila twill, # cm': 'warp-loom',
  'c:warp|breaks by beam': 'beam-rate', 'c:warp|beam history · ranking': 'beam-hist',   // BM chain BM3
  'c:warp|beams in a row that break': 'warp-runs',   // MB chain MB5
  'c:warp|trend': 'warp-trend',
  'c:warp|flagged looms': 'warp-flag',
  'c:warp|qualities breaking at over twice the width median': 'warp-over',
  // Costing
  'c:costing|sheet checks': BCV_FILE,
  'c:costing|plant file vs recomputed': BCV_FILE,
  'c:costing|month to date: file vs correct': BCV_FILE,
  'c:costing|why cost per pick moved': 'cpp-why',
  'c:costing|fixed against variable cost': 'cost-fixvar',
  'c:costing|cost per pick': 'cpp',
  'c:costing|realisation against cost per pick': 'cost-real',
  'c:costing|cost per pick by cost type': 'cost-type',
  'c:costing|picks per day': 'cost-picks',
  'c:costing|fixed-cost absorption': 'cost-absorb',
  'c:costing|any single expense line': 'cost-line',
  'c:costing|power': 'cost-power',
  'c:costing|labour': 'cost-labour',
  'c:costing|production by quality head group': 'cost-prod',
  'c:costing|metres per day, one head group': 'cost-metres',
  'c:costing|stock and dispatch': 'cost-stock',
  'c:costing|b grade and cut pieces': 'no: a section heading; its cards have their own entries',
  'c:costing|quality loss': 'loss',
  'c:costing|quality loss per good pick': 'loss-pick',
  'c:costing|quality loss and volume': 'loss-vol',
  'c:costing|b grade by head group': 'bg-hg',
  'c:costing|b grade share by head group: latest day and the rest of the period': 'bg-share',
  'c:costing|loom-wise b grade': 'bg-loom',
  'c:costing|b-grade reasons': 'bg-why',
  'c:costing|month to date': 'cpp-mtd',
  'c:costing|file health': BCV_FILE,
  // Realisation
  'c:realisation|corrections': 'no: the log of realisation corrections; each reaches the brief and the bot as a data doubt on the money figures ("see Corrections on Realisation")',
  'c:realisation|coverage': 'real-cover',
  'c:realisation|trend': 'real-trend',
  'c:realisation|by loom / by head group': 'real-by',
  'c:realisation|by loom over time': 'real-over',
  'c:realisation|what each quality earns, and the price it needs / what each loom earns': 'real-earns', 'c:realisation|where the month will end: a pace, not a forecast': 'real-pace', 'c:costing|where the month will end: a pace, not a forecast': 'cost-pace',   // MB4
  'c:realisation|per folded pick: sale value to profit': 'real-steps',
  'c:realisation|realisation lost to beam stops': 'beam-loss',   // BM chain BM4
  'c:realisation|by width': 'real-width',
  // Targets, Head-group links, Fabric masters, Data health, Fabric health, Access
  'c:targets|targets by head group': BCV_SET, 'c:targets|compressor power rule': BCV_SET, 'c:targets|realisation targets': BCV_SET,
  'c:links|head-group links': 'no: a setting (which fabric a head group or a name is valued as)',
  'c:links|guessed links report': 'hgl-report', 'c:actions|guessed links: # waiting for you': 'act-guess',   // B chain GL2
  'c:masters|fabrics': BCV_MASTERS, 'c:masters|yarns': BCV_MASTERS, 'c:masters|switches': BCV_MASTERS, 'c:masters|history': BCV_MASTERS,
  'c:data|last # days': BCV_DATA, 'c:data|files per day': BCV_DATA, 'c:data|backup age': BCV_DATA, 'c:data|reload data': 'no: an action (Reload data)',
  'c:data|days': BCV_DATA, 'c:data|files': BCV_DATA, 'c:data|other alerts': BCV_DATA, 'c:data|settings in use': BCV_SET,
  'c:fabric|fabrics': BCV_FABRIC, 'c:fabric|about this read': BCV_FABRIC, 'c:fabric|recent reads': BCV_FABRIC,
  'c:access|requests': BCV_ACCESS, 'c:access|people': BCV_ACCESS, 'c:access|add someone directly': BCV_ACCESS
};

// ================================================================ 10. The figure check of a brief
// brief = {day, version, bottom: [text, …] (3 sentences at most), sections: [{heading, findings: [{id, title, text, claims:
// [ids], chart: {claim, kind: 'line' | 'bars'}, links: [link], doubt}]}], also: [{text, claims, link}], claims: {id: claim}}
// Text points to claims as {c1}; the only digits it may hold are dates, loom numbers, widths and the digits of a name in the
// pack (a quality). The check never judges whether a finding deserved its place.
const BC_LIM = {heading: 90, title: 90, text: 600, also: 140, bottom: 3, bottom_text: 300, findings_text_total: 45000};
const BC_UP = /\b(up|rose|rises|risen|rising|higher|increased?|increasing|gained?|gaining|climbed?|grew|more)\b/i;
const BC_DOWN = /\b(down|fell|falls?|fallen|falling|lower|decreased?|decreasing|dropped?|dropping|lost|slipped?|less|shrank)\b/i;
const BC_LOSTN = /\b(hours?|picks?|minutes?|time|metres?) lost\b|\bpowered down\b/i;
const BC_BETTER = /\b(better|improved?|improving)\b/i, BC_WORSE = /\b(worse|worsened|worsening)\b/i;
const BC_CAUSE = /\bbecause\b/i;
const BC_MON = '(Jan(uary)?|Feb(ruary)?|Mar(ch)?|Apr(il)?|May|June?|July?|Aug(ust)?|Sept?(ember)?|Oct(ober)?|Nov(ember)?|Dec(ember)?)';
// The text left once claims, events, dates, loom numbers, widths and the digits of a quality's name are taken out: it must
// hold no digit (every figure is a claim, so a mistyped number cannot reach the screen)
// MB5: the comparison's own name, "the 7 plant days before" (or after a tick), is no typed figure: the 7, or the days there are before the pack's day
const bcNo7 = (P, t) => !P || !P.before7 ? t : t.replace(/\b(\d+) plant days (before|after)\b/gi, (m, n, w) => +n === PRIOR_N || +n === P.before7.n ? ' '.repeat(n.length) + m.slice(n.length) : m);
function bcDigitsLeft(P, text) {
  let t = String(text).replace(/\{(c\w+|e\d+)\}/g, ' ');
  // K chain R3: "Loom 37 (Rangila Twill 54)" (or a list number with its brackets): the brackets of a loom in the pack, as its
  // level names them, are taken out first, so a quality's "+1" or "last ran 1 Dec" is not a typed number
  t = t.replace(/\b(\d{1,2}) \(([^()]*)\)/g, (m, n, q) => P.levels && P.levels['l|' + n] && P.levels['l|' + n].q && P.levels['l|' + n].q === q ? n : m);
  for (const n of bcQNames(P)) if (/\d/.test(n)) t = t.split(n).join(' ');
  for (const n of (P.wjobs || []).flatMap((j) => j.names).sort((a, b) => b.length - a.length)) if (/\d/.test(n)) t = t.split(n).join(' ');   // MB5: the beams of a warping job, by their numbers
  t = bcNo7(P, t);
  t = t.replace(new RegExp(`\\b\\d{1,2}(st|nd|rd|th)? ${BC_MON}\\b( \\d{4})?`, 'g'), ' ').replace(new RegExp(`\\b${BC_MON} \\d{1,2}\\b`, 'g'), ' ')
    .replace(/\b\d{4}-\d\d-\d\d\b/g, ' ').replace(/\b(190|280) cm\b/g, ' ');
  // loom numbers only for looms in the pack ("loom 37", "looms 12, 14 and 20")
  t = t.replace(/\blooms? (\d+(?:(?:, | and | or )\d+)*)/gi, (m, g) => g.split(/, | and | or /).every((n) => P.levels['l|' + n]) ? ' ' : m);
  if (/\d/.test(t)) return (t.match(/[^\s]*\d[^\s]*/) || [''])[0];
  const w = t.match(BC_NUMWORDS);
  return w ? w[0] : '';
}
const BC_NUMWORDS = /\b(zero|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|half|halved|third|thirds|double|doubled|twice|triple|tripled|quarter|dozen|percent|per cent)\b/i;
const bcQNames = (P) => [...new Set(bcLvOf(P, 'quality').map((q) => q.split('|').slice(2).join('|')).concat(bcLvOf(P, 'warpyarn').map((y) => P.levels[y].yarn).filter(Boolean)))]   // CQ5: a warp yarn's own name too
 .sort((a, b) => b.length - a.length);
// CQF (spec 13.1): a sentence that puts a cost, realisation or profit down to what was folded that day
const bcFoldCause = (s) => /\b(costs?|profits?|realisation|paise|rupees?|₹)/i.test(s) && /\b(because|due to|since|as|after|from|with|caused by|driven by)\b[^.;]*(\b(metres?|picks?|cloth|fabric)\s+(was\s+|were\s+|got\s+)?folded\b(?!\s+pick)|\b(late|early|less|more|slow|little|behind-hand)\s+folding\b|\bfolding\s+(ran|lagged|was|fell|caught)\b)/i.test(s);
// MB5 (app audit change 34): a floor figure with an arrow on a tile is told by the tile's own comparison, so it is never up in a sentence and down on its tile. Against one
// other day only where the sentence says so ("the day before", or its date), and never in the headline (head). A pack made before MB5 has no before7: no rule.
const bcArrowFigs = () => BC_BOARD.map((x) => x[0]).concat(['rpm', 'air_cfm', 'off_h', 'sale', 'real', 'cost_rs']);
function bcArrowWhy(P, c, s, head) {
  if (!P.before7 || !c || !['change', 'pct_change'].includes(c.stat) || c.lv !== 'floor' || c.from !== c.to || !c.vs || c.vs.from !== c.vs.to || bcIs7(P, c) || !bcArrowFigs().includes(c.fig)) return null;
  if (!head && (/\bday before\b/i.test(s) || new RegExp(`\\b${+c.vs.from.slice(8)} ${BC_MON}\\b`).test(s))) return null;
  const B = bcPrior(P, c.to);
  return `sets ${bcFigDef(P, c.fig).name} against one day, and its tile's arrow is against the average of the 7 plant days before: use vs {"from": "${B ? B.from : '…'}", "to": "${B ? B.to : '…'}"}${head ? '' : ', or say "the day before" in the same sentence'}`;
}
function bcTextWhy(P, text, claims, where) {
  const out = [];
  const refs = [...String(text).matchAll(/\{(c\w+|e\d+)\}/g)].map((m) => m[1]);
  for (const r of refs) if (r[0] === 'c' && !claims[r]) out.push(`${where}: {${r}} is not a claim of the brief`);
  for (const r of refs) if (r[0] === 'e' && !(P.events || []).some((e) => e.id === r)) out.push(`${where}: {${r}} is not an event in the pack`);
  const left = bcDigitsLeft(P, text);
  if (left) out.push(`${where}: a typed number ("${left}"): put every figure in a claim`);
  // direction words next to a claim of a change: the sign must agree
  const parts = String(text).split(/(?<=[.;!?])\s+/);
  for (const s of parts) {
    const cs = [...s.matchAll(/\{(c\w+)\}/g)].map((m) => m[1]).filter((r) => claims[r]);
    if (BC_CAUSE.test(s) && !(/\{e\d+\}/.test(s) || cs.some((r) => ['share', 'mix', 'rate'].includes(claims[r].stat) || claims[r].who))) out.push(`${where}: "because" needs an event ({e…}) or a share, mix or rate claim in the same sentence; else say "at the same time as"`);
    if (bcFoldCause(s)) out.push(`${where}: says a cost, realisation or profit moved with the metres folded: folding lags the looms, so that is timing, never a cause; leave it out, or say how far folding is behind on its own`);   // CQF
    for (const r of cs) { const y = bcArrowWhy(P, claims[r], s, where === 'bottom line 1'); if (y) out.push(`${where}: {${r}} ${y}`); }   // MB5
    for (const r of cs) {
      const c = claims[r]; if (!(['change', 'pct_change', 'slope', 'mix', 'rate'].includes(c.stat) || (P.nb && (nbDef(P, c.fig) || {}).signed)) || !bcOk(c.value) || c.value === 0) continue;
      const near = s.slice(Math.max(0, s.indexOf('{' + r + '}') - 60), s.indexOf('{' + r + '}') + r.length + 40);
      // MB7 part C: a figure's own name gives no direction ("Hours lost (stopped + powered down)", "picks lost", "looms powered down"): it is read out of the words first
      const nm = (bcFigDef(P, c.fig) || {}).name, words = (nm ? near.replace(new RegExp(nm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), ' ') : near).replace(nm && BC_LOSTN.test(nm) ? new RegExp(BC_LOSTN.source, 'gi') : /$^/, ' ');   // and its short forms ("hours lost"), for a figure that is itself one of these alone
      const up = BC_UP.test(words), dn = BC_DOWN.test(words);
      if (up && !dn && c.value < 0) out.push(`${where}: {${r}} is a fall but the words say it rose; reword, or point to the right claim`);
      if (dn && !up && c.value > 0) out.push(`${where}: {${r}} is a rise but the words say it fell; reword, or point to the right claim`);
      const F = bcFigDef(P, c.fig), g = F ? F.good : 0;
      if (g && BC_BETTER.test(near) && !BC_WORSE.test(near) && c.value * g < 0) out.push(`${where}: {${r}} moved the bad way for ${F.name} but the words say better`);
      if (g && BC_WORSE.test(near) && !BC_BETTER.test(near) && c.value * g > 0) out.push(`${where}: {${r}} moved the good way for ${F.name} but the words say worse`);
    }
  }
  return out;
}
// → {ok, why: [reasons], claims: {id: {want, got}}}; every claim re-worked, every limit and link checked; nothing is fixed
// tab (CQ5): the brief is one tab's part: its bottom line may hold money, and the shut shift is the main brief's to tell. LIM (MB7): the sizes; the new brief's own are NB_LIM (brief_new.js)
function bcCheck(P, B, tab, LIM = BC_LIM) {
  const why = [], got = {};
  if (!B || typeof B !== 'object') return {ok: false, why: ['the brief is not an object'], claims: {}};
  if (B.day !== P.day) why.push(`the brief is for ${B.day} but the pack is for ${P.day}`);
  const claims = B.claims && typeof B.claims === 'object' ? B.claims : {}, own = LIM === BC_LIM && P.nb;
  for (const [id, c] of Object.entries(claims)) {
    if (!/^c\w{1,12}$/.test(id)) { why.push(`claim id "${id}" must look like c1`); continue; }
    if (own && nbDef(P, c.fig)) { why.push(`{${id}}: no figure ${c.fig}`); continue; }   // MB7: an item of P.nb is the new brief's alone
    if (!BC_STATS.includes(c.stat)) { why.push(`{${id}}: no statistic "${c.stat}"; use one of ${BC_STATS.join(', ')}`); continue; }
    const fy = bcFoldWhy(P, c) || bcShutWhy(P, c); if (fy) { why.push(`{${id}}: ${fy}`); continue; }   // CQF; CQ2: a half day
    const bf = c.since == null ? bcBrkFig(c.fig, c.lv, c.from, c.to) : BC_LD[c.fig] || c.fig;   // Divyam, 30 Dec 2026
    if (bf !== c.fig) { why.push(`{${id}}: ${bf === BC_BRK[c.fig] ? 'one loom on one day is told by its number of breaks, never a rate' : 'breaks are told a loom a day, never by the rate per 100k machine picks'}: use ${bf}, not ${c.fig}`); continue; }
    const r = bcStat(P, c);
    got[id] = {want: c.value, got: r.v};
    if (r.v == null) { why.push(`{${id}}: ${r.why || `${(bcFigDef(P, c.fig) || {}).name || c.fig} on ${bcLvName(c.lv)} has no figure for ${c.from}${c.to !== c.from ? ' to ' + c.to : ''}`}`); continue; }
    if (!bcOk(c.value)) { why.push(`{${id}}: the value is not a number`); continue; }
    const tol = 0.5 * Math.pow(10, -bcStatDp(P, c)) + 1e-9;
    if (Math.abs(r.v - c.value) > tol) why.push(`{${id}}: ${c.stat} of ${(bcFigDef(P, c.fig) || {}).name} on ${bcLvName(c.lv)} is ${r.v.toFixed(bcStatDp(P, c))}, not ${c.value}`);
  }
  const bottom = Array.isArray(B.bottom) ? B.bottom : [];
  if (!bottom.length) why.push('the bottom line is missing');
  // CQ2: a day the plant was shut for a shift says so in its bottom line
  if (!tab && bcIsShut(P, B.day) && !bottom.some((s) => typeof s === 'string' && /\bshut\b/i.test(s))) why.push(`the plant was shut in shift ${P.shut.filter((x) => x.day === B.day).map((x) => x.shift).join(' and ')} on the day: the bottom line must say "shut" and that it is a half day`);
  if (bottom.length > LIM.bottom) why.push(`the bottom line has ${bottom.length} sentences (${LIM.bottom} at most)`);
  bottom.forEach((s, i) => { if (typeof s !== 'string' || s.length > LIM.bottom_text) why.push(`bottom line sentence ${i + 1}: text of ${LIM.bottom_text} characters at most`); else why.push(...bcTextWhy(P, s, claims, `bottom line ${i + 1}`)); });
  // the headline (the first sentence, sent in the notification) holds no money
  if (!tab && typeof bottom[0] === 'string') for (const m of bottom[0].matchAll(/\{(c\w+)\}/g)) { const c = claims[m[1]]; if (c && bcRsFig(P, c.fig)) why.push(`the headline (the bottom line's first sentence) points to {${m[1]}}, a figure in rupees or paise: the notification carries no money; move it to the next sentence`); }
  if (!tab && typeof bottom[0] === 'string' && /₹|\brs\.?\b|rupee|paise|crore/i.test(bottom[0])) why.push('the headline names money: the notification carries no money; move it to the next sentence');
  const secs = Array.isArray(B.sections) ? B.sections : [];
  const ids = new Set(), used = new Set();
  let total = 0;
  secs.forEach((S, i) => {
    const w = `section ${i + 1}`;
    if (typeof S.heading !== 'string' || !S.heading.trim() || S.heading.length > LIM.heading) why.push(`${w}: a heading of 1 to ${LIM.heading} characters`);
    else if (/\{c/.test(S.heading) || bcDigitsLeft(P, S.heading)) why.push(`${w}: a heading holds no figure and no claim`);
    const F = Array.isArray(S.findings) ? S.findings : [];
    if (!F.length) why.push(`${w}: a section with no finding (leave it out instead)`);
    F.forEach((f, j) => {
      const fw = `${w}, finding ${j + 1}`;
      if (!f.id || ids.has(f.id)) why.push(`${fw}: needs its own id`); ids.add(f.id);
      if (typeof f.title !== 'string' || !f.title.trim() || f.title.length > LIM.title) why.push(`${fw}: a title of 1 to ${LIM.title} characters`);
      else why.push(...bcTextWhy(P, f.title, claims, fw + ' title'));
      if (typeof f.text !== 'string' || !f.text.trim() || f.text.length > LIM.text) why.push(`${fw}: a paragraph of 1 to ${LIM.text} characters (a longer point is two findings)`);
      else { why.push(...bcTextWhy(P, f.text, claims, fw)); total += f.text.length; }
      const cs = Array.isArray(f.claims) ? f.claims : [];
      for (const m of String(f.text || '').matchAll(/\{(c\w+)\}/g)) if (!cs.includes(m[1])) why.push(`${fw}: {${m[1]}} is in the text but not in its claims list`);
      for (const c of cs) { used.add(c); if (!claims[c]) why.push(`${fw}: claim ${c} is not in the brief`); }
      why.push(...bcGapTieWhy(P, claims, cs).map((x) => `${fw}: ${x}`));   // CQ6
      why.push(...bcPartsWhy(P, claims, cs, f.text).map((x) => `${fw}: ${x}`));   // MB1
      if (!cs.length) why.push(`${fw}: a finding needs at least one claim`);
      if (f.chart != null && !(f.chart && claims[f.chart.claim] && cs.includes(f.chart.claim) && ['line', 'bars'].includes(f.chart.kind))) why.push(`${fw}: chart needs {claim (one of its own), kind: line or bars}`);
      const L = Array.isArray(f.links) ? f.links : [];
      if (!L.length || L.length > 2) why.push(`${fw}: one or two Open links`);
      L.forEach((k, n) => { const y = bcLinkWhy(P, k); if (y) why.push(`${fw}, link ${n + 1}: ${y}`); });
      // data doubt: a claim that turns, or moves by a tenth, without the entries a data check questions (bcDue); MB5: and no tag where none does
      const dq = cs.filter((c) => claims[c]).flatMap((c) => bcDue(P, claims[c]).map((x) => [c, x]));
      if (dq.length && !f.doubt) why.push(P.dbt ? `${fw}: without the entries a data check questions, {${dq[0][0]}} turns or moves by a tenth or more (${dq[0][1].name}: ${dq[0][1].what}); mark it doubt: true` : `${fw}: rests on a figure a data check questions (${dq[0][1].kind}: ${dq[0][1].what}); mark it doubt: true`);
      if (P.dbt && f.doubt && !dq.length) why.push(`${fw}: doubt: true, but leaving out what the data checks question turns none of its claims and moves none by a tenth: leave doubt out`);
      // Round GL1 (guessed links design 6): a finding on a figure priced partly on a guessed link says "guessed"
      const gs = cs.filter((c) => claims[c]).map((c) => bcGuessedOf(P, claims[c].fig, claims[c].lv, claims[c].from, claims[c].to)).filter((v) => v > 0);
      if (gs.length && !/\bguessed\b/i.test(String(f.title || '') + ' ' + String(f.text || ''))) why.push(`${fw}: rests on a figure priced partly on a guessed link (${Math.round(Math.max(...gs) * 100)}% of its priced picks); say "guessed" and its share`);
    });
  });
  const also = Array.isArray(B.also) ? B.also : [];
  also.forEach((a, i) => {
    const w = `Also noted ${i + 1}`;
    if (typeof a.text !== 'string' || !a.text.trim() || a.text.length > LIM.also) why.push(`${w}: one line of ${LIM.also} characters at most`);
    else why.push(...bcTextWhy(P, a.text, claims, w));
    const ai = [...String(a.text || '').matchAll(/\{(c\w+)\}/g)].map((m) => m[1]); for (const id of ai) used.add(id);
    why.push(...bcGapTieWhy(P, claims, ai).map((x) => `${w}: ${x}`));   // CQ6
    why.push(...bcPartsWhy(P, claims, ai, a.text).map((x) => `${w}: ${x}`));   // MB1
    if (a.link != null) { const y = bcLinkWhy(P, a.link); if (y) why.push(`${w}, link: ${y}`); }
  });
  const bi = bottom.flatMap((s) => [...String(s).matchAll(/\{(c\w+)\}/g)].map((m) => m[1])); for (const id of bi) used.add(id);
  why.push(...bcGapTieWhy(P, claims, bi).map((x) => `bottom line: ${x}`));   // CQ6
  why.push(...bcPartsWhy(P, claims, bi, bottom.join(' ')).map((x) => `bottom line: ${x}`));   // MB1
  for (const id of LIM.used || []) used.add(id);   // MB7: the figures of the new brief's one line a page
  for (const id of Object.keys(claims)) if (!used.has(id)) why.push(`{${id}} is never used; use it in a sentence or delete it`);
  if (total > LIM.findings_text_total) why.push(`the findings run to ${total} characters (${LIM.findings_text_total} at most)`);
  return {ok: !why.length, why, claims: got};
}
// MB3: the note beside Folding shortage, month to date, in the words of the Actions tile (costing.js foldUsedTxt): the day realisation and profit take each quality's own folding % at,
// and the plant's with the costing days it is over (never the month to date's days)
function bcFoldNote(c) {
  const at = `${+c.fuh.slice(8)} ${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[+c.fuh.slice(5, 7) - 1]}`, v = `${(100 * c.fu).toFixed(1)}%`;
  return `realisation and profit use each quality's own folding %${c.fuc ? ` over the ${c.fun} costing days to ${at} (the plant's: ${v})` : `, held at ${at} (the plant's over ${c.fun} costing days: ${v})`}`;
}

// ================================================================ 11. What is stored with a brief
// The scoreboard (eleven tiles drawn by code, the same every day): the day, the average of the 7 plant days before (its arrow, MB5), the day before with a figure, and the month's days.
const BC_BOARD = [['picks', 'floor', 'act-picks'], ['eff', 'floor', 'act-eff'], ['erpm_gap_t', 'floor', 'q-grid'], ['weft_ld', 'floor', 'weft-q'], ['cfm', 'floor', 'act-cfm'], ['cpp', 'floor', 'cpp'],
  ['fcpp', 'floor', 'act-fq'], ['real_fp', 'floor', 'act-real'], ['profit', 'floor', 'real-trend'], ['over_be', 'floor', 'act-be'], ['fold_mtd', 'floor', 'act-fold']];
function bcBoard(P) {
  const T = P.day, m0 = T ? T.slice(0, 8) + '01' : null;
  return BC_BOARD.map(([fig, lv, place]) => {
    const F = bcFigDef(P, fig), all = (P.series[fig] || {})[lv] || [], s = all.filter((x) => x[0] >= m0 && x[0] <= T);
    const v = bcFig(P, fig, lv, T, T).v, pr = all.filter((x) => x[0] < T && bcOk(x[1])).slice(-1)[0];
    // MB1: Over break-even names the looms it counts that have no price
    const x = fig === 'over_be' ? bcFig(P, fig, lv, T, T) : null, hu = fig === 'fold_mtd' && P.cost[T] && bcOk(P.cost[T].fu) ? P.cost[T] : null,
      note = x && bcOk(x.v) ? {note: `over ${x.over_txt}`} : hu ? {note: bcFoldNote(hu)} : {};
    return {fig, lv, place, ...note, name: F.name, unit: F.unit, dp: F.dp, good: F.good, money: F.side === 'money', v, ...bcBrkE(P, fig, lv, T, T), prev: pr ? pr[1] : null, prev_day: pr ? pr[0] : null, ...(P.before7 ? ((a) => ({avg: a.v, avg_n: a.n, ...(a.half ? {avg_half: 1} : {})}))(bcAvg7(P, fig, lv)) : {}), spark: BC_BRK[fig] ? s.map((x) => ((b) => [x[0], x[1], bcOk(b.nb) ? b.nb : null, bcOk(b.rate) ? +b.rate.toPrecision(6) : null])(bcBrkE(P, fig, lv, x[0], x[0]))) : s};
  });
}
// The evidence of each claim: its daily values over its window and the week before it (line), or the five levels of its
// kind ranked on the window figure with its own level marked (bars), so a past brief's charts show the figures it was
// written on.
// The number of breaks and the rate behind a claim on breaks a loom a day (Divyam, 30 Dec 2026): its window's; the highest or lowest day's own. {}: a change, a slope or a rank has neither
function bcClaimE(P0, c) {
  if (!c || !BC_BRK[c.fig]) return {}; const P = c.since === 'beam' ? bcSince(P0, c.lv).P || P0 : P0;
  if (c.stat === 'value') return bcBrkE(P, c.fig, c.lv, c.from, c.to); if (c.stat !== 'highest' && c.stat !== 'lowest') return {};
  const L = bcDaily(P, c.fig, c.lv, c.from, c.to).filter((x) => bcOk(x[1])); if (!L.length) return {};
  const m = L.reduce((a, x) => (c.stat === 'highest' ? x[1] > a[1] : x[1] < a[1]) ? x : a); return bcBrkE(P, c.fig, c.lv, m[0], m[0]);
}
function bcEvidence(P0, B) {
  const out = {};
  for (const [id, c] of Object.entries((B && B.claims) || {})) {
    const F = bcFigDef(P0, c.fig), P = c.since === 'beam' ? bcSince(P0, c.lv).P || P0 : P0; if (!F) continue;   // WD3
    if (F.nb) { out[id] = {fig: c.fig, lv: c.lv, name: F.name, unit: F.unit, dp: F.dp, good: F.good, ...(F.signed ? {signed: true} : {}), from: c.from, to: c.to, line: [], bars: null, base: null, ...bcDoubtTag(P0, c)}; continue; }   // MB7: an item's own figure has no days behind it
    const from = c.vs && c.vs.from && c.vs.from < c.from ? c.vs.from : bcAdd(c.from, -7);
    const k = bcLvKind(c.lv), first = (F.side === 'loom' ? P.days : Object.keys(P.cost).sort())[0] || c.from;
    const cnt = k === 'loom' && BC_BRK[c.fig] ? BC_FIGS[BC_BRK[c.fig]] : null;   // Divyam, 30 Dec 2026: each point of one loom is its number of breaks
    const line = bcDaily(P, cnt ? BC_BRK[c.fig] : c.fig, c.lv, from < first ? first : from, c.to).map((x) => [x[0], bcOk(x[1]) ? +x[1].toPrecision(10) : null].concat(BC_BRK[c.fig] && !cnt ? ((b) => [bcOk(b.nb) ? b.nb : null, bcOk(b.rate) ? +b.rate.toPrecision(6) : null])(bcBrkE(P, c.fig, c.lv, x[0], x[0])) : []));
    const rank = k === 'floor' || c.since ? null : bcLvOf(P, k).map((lv) => ({lv, name: bcLvName(lv), ...(k === 'loom' && (P.levels[lv] || {}).q ? {q: P.levels[lv].q} : {}), v: bcFig(P, c.fig, lv, c.from, c.to).v, ...bcBrkE(P, c.fig, lv, c.from, c.to)})).filter((x) => bcOk(x.v))
      .sort((a, b) => (F.good < 0 ? a.v - b.v : b.v - a.v));
    let bars = null;
    if (rank) { const i = rank.findIndex((x) => x.lv === c.lv); bars = rank.slice(0, 5); if (i >= 5) bars = bars.slice(0, 4).concat([rank[i]]); }
    out[id] = {fig: c.fig, lv: c.lv, name: F.name, unit: F.unit, dp: F.dp, good: F.good, from: c.from, to: c.to, ...(c.since ? {since: (P.bsp[c.lv.slice(2)] || {}).txt} : {}), line, ...(cnt ? {line_name: cnt.name, line_dp: cnt.dp} : {}), bars, base: bcFig(P, c.fig, c.lv, c.from, c.to), ...bcClaimE(P0, c), ...(B.shape != null && c.fig === 'rpm_ro' && P0.nb && P0.nb.bench && bcOk(P0.nb.bench[c.lv]) ? {bench: P0.nb.bench[c.lv]} : {}), ...bcDoubtTag(P0, c)};   // MB7b: a quality's speed, Running only, in a brief of the new shape: its benchmark RPM, the line its chart is read against
  }
  return out;
}
// Not covered in this brief: the scan's largest candidates by rupees a day that no claim touches (the same figure and level)
function bcNotCovered(P, B, n = 8) {
  const said = new Set(Object.values((B && B.claims) || {}).flatMap(bcSaidKeys)), run = (c) => c.kind === 'run' && c.now.some((l) => said.has('warp_rate|l|' + l) || said.has('warp_ro|l|' + l));   // MB5: a warping job is told by its looms too
  return (P.cands || []).filter((c) => bcOk(c.rs) && !said.has(c.fig + '|' + c.lv) && !run(c))
    .filter((c, i, a) => a.findIndex((x) => x.fig === c.fig && x.lv === c.lv) === i).slice(0, n)
    .map((c) => ({id: c.id, kind: c.kind, fig: c.fig, lv: c.lv, name: (bcFigDef(P, c.fig) || {}).name, lvname: bcLvName(c.lv, P), rs: c.rs, from: c.from, to: c.to, place: c.place || bcPlaceOf(c.fig),
      dir: c.dir || null, n: c.n || null, hi: c.hi != null ? c.hi : null, up: c.up != null ? c.up : null, slope: c.slope != null ? c.slope : null, before: c.before != null ? c.before : null, after: c.after != null ? c.after : null}));
}
// The place a figure is best opened at (for the scoreboard and Not covered)
function bcPlaceOf(fig) {
  const F = bcFigDef(null, fig) || {};
  if (String(fig).startsWith('line:')) return 'cpp-mtd';
  return {picks: 'act-picks', eff: 'act-eff', rpm: 'erpm-cmp', erpm: 'erpm-cmp', erpm_gap_t: 'q-grid', erpm_gap_b: 'q-grid', erpm_t: 'erpm-cmp', erpm_b: 'erpm-cmp', eff_ro: 'q-cur', rpm_ro: 'q-cur', erpm_ro: 'q-cur', cfm_ro: 'q-cur', apk_ro: 'q-cur', warp_ro: 'q-cur', warp_ldro: 'q-cur', weft_ldro: 'q-cur', chg_h: 'chg-pairs', cfm: 'act-cfm', air_cfm: 'act-cfm', apk: 'cfm-cmp', main: 'press-floor', floor_p: 'press-floor', line_p: 'press-floor', line_n: 'press-floor', comp_kwh: 'cfm-air', comp_air: 'cfm-air', comp_base: 'cfm-air', comp_over: 'cfm-air', comp_over_rs: 'cfm-air', comp_rise: 'cfm-air', comp_rise_rs: 'cfm-air',
    warp: 'warp-q', warp_rate: 'warp-q', warp_ld: 'warp-q', weft: 'weft-q', weft_rate: 'weft-q', weft_ld: 'weft-q', weft_h: 'stops-24', weft_x: 'weft-fix', weft_gain: 'weft-fix', warp_lost: 'warp-q', weft_rs: 'weft-fix', off_h: 'act-off', weft_hl: 'stops-trend', warp_hl: 'stops-trend', off_hl: 'stops-trend', lost_h: 'util', beam_h: 'beams', beam_chg: 'beams', beam_open: 'beams', beam_due: 'gating', beam_rs: 'beam-loss', eff_nb: 'act-eff', looms: 'act-picks', cpp: 'cpp', fcpp: 'act-fq', cost_rs: 'cpp', bgrade_rs: 'cpp-mtd', cut_rs: 'cpp-mtd', prod_m: 'prodchk',
    fold_s: 'act-fold', fold_behind: 'act-fold', fold_mtd: 'act-fold', fold_used: 'act-fold', sale: 'real-trend', real: 'real-trend', real_fp: 'act-real', profit: 'real-trend', profit_fp: 'act-real', cost_fp: 'act-fq', cost_lf: 'act-fq', cost_lc: 'real-trend', real_ld: 'real-by', profit_ld: 'real-by', earns_ld: 'real-earns', price_room: 'real-earns', price_floor: 'real-earns', sale_pace: 'real-pace', real_pace: 'real-pace', profit_pace: 'real-pace', cost_pace: 'cost-pace', cpp_pace: 'cost-pace', profit_ld_b: 'q-grid', profit_ld_t: 'q-grid', gap_rs: 'q-grid', gap_run: 'q-grid', gap_beam: 'q-grid', gap_chg: 'q-grid',
    unrec: 'real-trend', coverage: 'real-trend', be: 'act-be', over_be: 'act-be'}[fig] || (F.side === 'money' ? 'real-trend' : 'act-picks');
}
// What Brief load stores with a brief that passed: the check, the scoreboard, the evidence and Not covered
function bcStore(P, B) {
  if (typeof nbIs === 'function' && nbIs(B)) return nbStore(P, B);   // MB7: the new brief's shape
  const ck = bcCheck(P, B);
  return {check: ck, board: ck.ok ? bcBoard(P) : null, evidence: ck.ok ? bcEvidence(P, B) : null, not_covered: ck.ok ? bcNotCovered(P, B) : null, covers: P.covers};
}

// ================================================================ 11b. A claim printed in its own format (moved from brief.js, CQ5)
const BR_ORD = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
function brNum(v, unit, dp, signed) {
  if (!bcOk(v)) return '—';
  const s = signed ? (v > 0 ? '+' : v < 0 ? '−' : '±') : (v < 0 ? '−' : ''), a = Math.abs(v);
  if (String(unit).startsWith('₹')) { const r = Math.round(a); return s + '₹' + r.toLocaleString('en-IN') + (unit === '₹ a day' ? '' : unit.slice(1)); }
  const n = a.toLocaleString('en-IN', {minimumFractionDigits: dp, maximumFractionDigits: dp});
  const u = String(unit).split(' (')[0];
  return s + n + (u.startsWith('%') ? '%' : u ? ' ' + u : '');
}
// One day's unit drops "a day"; a window keeps it
const brUnit = (u, c) => u === BC_LDU && String(c.lv || '').startsWith('l|') ? 'a day' : c.from === c.to && !/a loom a day$/.test(u || '') ? String(u || '').replace(/ a day$/, '') : String(u || '');
function brClaim(c, ev) {
  if (!c) return '—';
  const u = brUnit((ev && ev.unit) || '', c), dp = ev && bcOk(ev.dp) ? ev.dp : 2, v = c.value;
  switch (c.stat) {
    case 'value': case 'highest': case 'lowest': case 'total': if (u === BK_TB && v > BK_XMAX) return `over ${BK_XMAX} ${u}`;   // MB5 (29), as on the screens
      return brNum(v, c.stat === 'total' ? u.replace(/ a day$/, '') : u, dp, !!(ev && ev.signed)) + (ev && c.stat !== 'total' ? bcBrkTxt(ev.nb, ev.rate) : '');   // Divyam, 30 Dec 2026: breaks a loom a day with their number and the rate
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

// ================================================================ 12. Tab briefs (CQ chain CQ5, 24 Dec 2026; clean quality plan section 11)
// Nine tabs open with "Today on this tab". Code picks what may be told (tbScan: each tab its own list from the scan's uncut candidates, so none starves),
// Fable words it after the main brief is stored, and bcTabsCheck works every claim again a tab at a time: a part that fails is left out and named, the others
// stand. Each figure has one home tab.
const TB_TABS = ['quality', 'benchmarks', 'cfm', 'erpm', 'pressure', 'utilisation', 'warp', 'costing', 'realisation'];
const TB_NAME = {quality: 'Quality', benchmarks: 'Benchmarks', cfm: 'CFM', erpm: 'Effective RPM', pressure: 'Pressure', utilisation: 'Stops', warp: 'Warp breaks', costing: 'Costing', realisation: 'Realisation'};
const TB_HOME = {
  quality: ['eff', 'eff_ro', 'rpm', 'rpm_ro', 'erpm_gap_t', 'erpm_t', 'chg_h', 'looms', 'profit_ld_b', 'profit_ld_t', 'gap_rs', 'gap_run', 'gap_beam', 'gap_chg'],
  benchmarks: ['erpm_gap_b', 'erpm_b'],
  cfm: ['cfm', 'cfm_ro', 'air_cfm', 'apk', 'apk_ro', 'comp_kwh', 'comp_air', 'comp_base', 'comp_over', 'comp_over_rs', 'comp_rise', 'comp_rise_rs'],
  erpm: ['erpm', 'erpm_ro', 'picks'],
  pressure: ['main', 'floor_p', 'line_p', 'line_n'],
  utilisation: ['weft', 'weft_rate', 'weft_ro', 'weft_ld', 'weft_ldro', 'weft_h', 'weft_x', 'weft_gain', 'weft_rs', 'weft_hl', 'warp_hl', 'off_hl', 'off_h', 'lost_h', 'beam_h', 'beam_chg', 'beam_open', 'beam_due', 'eff_nb'],
  warp: ['warp', 'warp_rate', 'warp_ro', 'warp_ld', 'warp_ldro', 'warp_lost'],
  costing: ['cpp', 'fcpp', 'cost_rs', 'bgrade_rs', 'cut_rs', 'prod_m', 'fold_s', 'fold_behind', 'fold_mtd', 'fold_used', 'cost_pace', 'cpp_pace'],
  realisation: ['sale', 'real', 'real_fp', 'profit', 'profit_fp', 'cost_fp', 'cost_lf', 'cost_lc', 'real_ld', 'profit_ld', 'earns_ld', 'price_room', 'price_floor', 'sale_pace', 'real_pace', 'profit_pace', 'beam_rs', 'unrec', 'coverage', 'be', 'over_be']
};
const tbHome = (fig) => String(fig).startsWith('line:') ? 'costing' : TB_TABS.find((t) => TB_HOME[t].includes(fig)) || null;
// The floor under a tab's list: where a move converts to rupees, worth this share of the day's realisation; where it does not, well outside the figure's
// usual day-to-day range (TB_Z robust distances) and at least TB_REL of its own size (TB_PT points for a figure in %), on a level of TB_MINL looms or more
const TB_SHARE = 0.01, TB_Z = 3, TB_REL = 0.05, TB_PT = 2, TB_MINL = 3, TB_KEEP = 8, TB_LOOMS = 4, TB_FIND = 4;
const TB_LIM = {bottom: 300, title: 90, text: 400};
const TB_WT = {floor: 1.5, width: 1.2, quality: 1, warptype: 1, warpyarn: 1, loom: 0.6};
const TB_SPEED = ['eff', 'eff_ro', 'rpm', 'rpm_ro', 'erpm', 'erpm_ro', 'picks'];   // a share of these gone is about that share of the level's realisation
const TB_CONTEXT = ['looms', 'erpm_t', 'erpm_b', 'coverage', 'line_n', 'beam_chg', 'beam_due', 'sale'];   // how much ran, a reference, a count of work done, or realisation's own twin: beside a finding, never one
const TB_VOLUME = ['picks', 'air_cfm', 'warp', 'weft', 'weft_h'];   // on a quality these move with how many looms run it: its rates tell it
// The move a candidate tells, in its figure's own unit; for a record, its distance from the median of the days it beats
function tbMove(P, c) {
  if (c.kind === 'day') return c.change;
  if (c.kind === 'shift') return c.after - c.before;
  if (c.kind === 'drift') return c.slope * (c.n - 1);
  if (c.kind === 'streak' || c.kind === 'cross') { const a = bcFig(P, c.fig, c.lv, c.to, c.to).v, b = bcFig(P, c.fig, c.lv, c.from, c.from).v; return bcOk(a) && bcOk(b) ? a - b : null; }
  if (c.kind === 'record') { const v = bcDaily(P, c.fig, c.lv, c.from, c.to).map((x) => x[1]).filter(bcOk), now = v.pop(), h = v.sort((a, b) => a - b), m = h.length >> 1; return h.length ? now - (h.length % 2 ? h[m] : (h[m - 1] + h[m]) / 2) : null; }
  return null;
}
// Rupees a day a move is worth: the scan's own, or for a speed figure an estimate, its share of the level's realisation (for the order only, never told)
function tbRs(P, c, dv) {
  if (bcOk(c.rs)) return {rs: Math.abs(c.rs), est: false};
  if (!P.money || !bcOk(dv)) return {rs: null};
  const r = BC_FIGS.real.lv.includes(bcLvKind(c.lv)) ? bcFig(P, 'real', c.lv, P.day, P.day).v : null; if (!bcOk(r) || r <= 0) return {rs: null};
  if (c.fig === 'erpm_gap_t' || c.fig === 'erpm_gap_b') return {rs: Math.abs(dv) / 100 * r, est: true};
  if (!TB_SPEED.includes(c.fig)) return {rs: null};
  const v = bcFig(P, c.fig, c.lv, P.day, P.day).v;
  return bcOk(v) && v !== 0 ? {rs: Math.abs(dv / v) * r, est: true} : {rs: null};
}
// Does it clear the tab's floor? big = its rupees over the least that counts (null: it does not convert)
function tbCounts(P, c, dv, big) {
  if (c.kind === 'rise' || c.kind === 'behind' || c.kind === 'run') return true;
  if (c.kind === 'grade') return !!c.consistent || (big != null && big >= 1);
  if (TB_CONTEXT.includes(c.fig) || (bcLvKind(c.lv) === 'quality' && TB_VOLUME.includes(c.fig))) return false;
  if (/^w[ty]\|/.test(c.lv) && c.fig !== 'warp_ld') return false;   // a warp type or yarn is told by its breaks a loom a day, on Warp breaks
  if (big != null) return big >= 1;
  const k = bcLvKind(c.lv), v = bcFig(P, c.fig, c.lv, P.day, P.day).v, F = bcFigDef(P, c.fig); if (k === 'loom' || !bcOk(dv) || !bcOk(v)) return false;
  if (k !== 'floor' && k !== 'width') { const n = bcFig(P, 'looms', c.lv, P.day, P.day).v; if (!(n >= TB_MINL)) return false; }
  if (F.unit.startsWith('%') ? Math.abs(dv) < TB_PT : Math.abs(dv) < TB_REL * Math.max(Math.abs(v), Math.abs(v - dv))) return false;
  if (c.kind === 'day') return Math.abs(c.z) >= TB_Z;
  if (c.kind === 'shift') return Math.abs(c.z) >= TB_Z + 1;
  return c.kind === 'cross' || c.n >= {streak: 5, drift: 7, record: 14}[c.kind];
}
// {tab: {cands, more (how many cleared the floor and were cut), why ('costing' | 'money': the tab's figures are not in), last (the last day it had a finding)}}
function tbScan(P, all, tabLast) {
  const o = {}, T = P.day, day = (fig) => T ? bcFig(P, fig, 'floor', T, T).v : null, real = P.money ? day('real') : null, least = bcOk(real) && real > 0 ? real * TB_SHARE : null;
  for (const t of TB_TABS) o[t] = {cands: [], more: 0, why: !T ? 'loom' : t === 'costing' && !P.cost[T] ? 'costing' : t === 'realisation' && !P.cost[T] ? 'costing' : t === 'realisation' && !bcOk(real) ? 'money' : null, last: (tabLast || {})[t] || null};
  const by = {};
  for (const c of (all.up || []).concat(all.out || [])) {
    const t = tbHome(c.fig); if (!t || o[t].why) continue;
    const dv = tbMove(P, c), m = tbRs(P, c, dv), big = m.rs != null && least ? m.rs / least : null; if (!tbCounts(P, c, dv, big)) continue;
    const score = c.kind === 'rise' ? 1e9 : big != null ? big : Math.min(Math.abs(c.z || 0) || (c.n || 0) / 2, 8) * (TB_WT[bcLvKind(c.lv)] || 1) / TB_Z;
    ((by[t] || (by[t] = {}))[c.lv] || (by[t][c.lv] = [])).push({c, dv, m, score});
  }
  for (const [t, L] of Object.entries(by)) {
    // one candidate a level: its strongest signal, its other figures beside it, so a loom is one finding, never five
    const G = Object.values(L).map((A) => A.sort((a, b) => b.score - a.score)).sort((a, b) => b[0].score - a[0].score || (a[0].c.lv < b[0].c.lv ? -1 : 1));
    let looms = 0; const keep = G.filter((A) => !A[0].c.lv.startsWith('l|') || ++looms <= TB_LOOMS).slice(0, TB_KEEP);
    o[t].more = G.length - keep.length;
    o[t].cands = keep.map((A, i) => { const {c, dv, m} = A[0], w = [], seen = new Set([c.fig]); bcCandDoubt(P, c);
      for (const x of A.slice(1)) if (!seen.has(x.c.fig) && w.length < 3) { seen.add(x.c.fig); w.push({fig: x.c.fig, kind: x.c.kind, from: x.c.from, move: bcOk(x.dv) ? +x.dv.toPrecision(6) : null}); }
      return Object.assign({id: `${t}-${i + 1}`}, c, {move: bcOk(dv) ? +dv.toPrecision(6) : null, worth: m.rs != null ? Math.round(m.rs) : null, worth_est: m.est || undefined, with: w, name: bcLvName(c.lv, P), place: c.place || bcPlaceOf(c.fig)}, tbHeld(P, c)); });
  }
  return o;
}
// How long it has held: day n (the days with a figure since it began), and for a level that moved in rupees or picks a day, the running total over the level before
function tbHeld(P, c) {
  if (c.kind === 'rise') return {day_n: c.days, so_far: bcOk(c.rs_total) ? Math.round(c.rs_total) : null, so_far_unit: '₹'};
  if (!['shift', 'drift', 'streak'].includes(c.kind)) return {day_n: 1};
  const D = bcDaily(P, c.fig, c.lv, c.from, c.to).filter((x) => bcOk(x[1])), F = bcFigDef(P, c.fig), n = c.kind === 'shift' ? D.length : D.length - 1;   // a drift and a streak start from the day before their first move
  if (c.kind !== 'shift' || !/^(₹|lakh) a day$/.test(F.unit)) return {day_n: n};
  return {day_n: n, so_far: +D.reduce((a, x) => a + x[1] - c.before, 0).toPrecision(8), so_far_unit: F.unit.replace(/ a day$/, '')};
}
// The figures a candidate stands on: its own, those beside it, and each one's As run or Running only twin
// (and, for one loom, a break rate's count)
const tbFigs = (c) => new Set([c.fig].concat((c.with || []).map((x) => x.fig)).flatMap((f) => [f, BC_RO[f], BC_ASRUN[f], ...tbBrk(c, f)].filter(Boolean)));
const tbBrk = (c, f) => BC_BRK[f] && (c.kind === 'run' || String(c.lv).startsWith('l|')) ? [BC_BRK[f]] : [];
// What the main brief already told of a candidate: the finding (its id and title) or the Also noted line with a claim on the candidate's own figure and level; null = not told
function tbTold(B, c) {
  const K = (B && B.claims) || {}, own = new Set([c.fig, BC_RO[c.fig], BC_ASRUN[c.fig], ...(c.kind === 'run' ? [] : tbBrk(c, c.fig))].concat(c.kind === 'rise' ? ['comp_rise', 'comp_rise_rs'] : []).filter(Boolean)), hit = (id) => K[id] && K[id].lv === c.lv && own.has(K[id].fig);
  for (const S of (B && B.sections) || []) for (const f of S.findings || []) if ((f.claims || []).some(hit)) return {id: f.id, title: String(f.title || '')};
  for (const a of (B && B.also) || []) if ([...String(a.text || '').matchAll(/\{(c\w+)\}/g)].some((m) => hit(m[1]))) return {id: 'also', title: String(a.text || '')};
  return null;
}
// What the writer is given: each tab's open candidates (not told in the main brief), those told, and the tabs that need no words
function tbLists(P, B) {
  const o = {};
  for (const t of TB_TABS) { const S = (P.tabs || {})[t] || {cands: [], why: 'loom'}, told = [], open = []; for (const c of S.cands) { const m = tbTold(B, c); if (m) told.push({cand: c.id, id: m.id, title: m.title}); else open.push(c); }
    o[t] = {name: TB_NAME[t], write: open.length > 0, why: S.why || null, last: S.last || null, open, told}; }
  return o;
}
// X = {day, of (the main brief's version), model, written_at, tabs: {tab: {bottom, findings: [{id, cand, title, text, claims, links, doubt}], claims}}} or {day, of, model,
// written_at, none: 'fable'}. → {why (the whole load refused), left: {tab: [reasons]}, store: what goes in the brief's row as `tabs`}
function bcTabsCheck(P, B, X) {
  const why = [], left = {}, tabs = {};
  if (!X || typeof X !== 'object') return {why: ['the tab briefs are not an object'], left, store: null};
  if (!B || X.day !== P.day || B.day !== P.day) why.push(`the tab briefs are for ${X.day}, the main brief for ${B && B.day} and the pack for ${P.day}: all three must be one day`);
  if (B && X.of !== B.version) why.push(`the tab briefs go with version ${X.of}, but the main brief is version ${B.version}`);
  if (X.none != null && X.none !== 'fable') why.push('none must be "fable" (its limit was reached or it was not available)');
  if (X.none == null && !(X.tabs && typeof X.tabs === 'object' && !Array.isArray(X.tabs))) why.push('tabs must be an object of {tab: part}');
  for (const t of Object.keys(X.tabs || {})) if (!TB_TABS.includes(t)) why.push(`"${t}" is no tab with a brief; use one of ${TB_TABS.join(', ')}`);
  if (why.length) return {why, left, store: null};
  const base = {v: 1, of: X.of, model: X.model, written_at: X.written_at};
  if (X.none) return {why, left, store: Object.assign(base, {none: X.none, tabs: {}, left: []})};
  const L = tbLists(P, B);
  for (const t of TB_TABS) {
    const S = L[t], p = X.tabs[t], told = S.told.length ? {told: S.told} : {};
    if (!S.write) {   // nothing to word: the page says so itself
      if (p && (p.findings || []).length) left[t] = ['the list of this tab has nothing open: leave its part out'];
      tabs[t] = Object.assign(S.why ? {wait: S.why} : {quiet: true, last: S.last}, told); continue;
    }
    const y = tbPartWhy(P, t, S, p);
    if (y.length) { left[t] = y; tabs[t] = Object.assign({left: true}, told); continue; }
    const at = (f) => S.open.findIndex((c) => c.id === f.cand), F = p.findings.slice().sort((a, b) => at(a) - at(b)), ev = {};   // biggest first, by code
    for (const [id, c] of Object.entries(p.claims)) { const d = bcFigDef(P, c.fig); ev[id] = {fig: c.fig, lv: c.lv, name: d.name, unit: d.unit, dp: d.dp, ...bcDoubtTag(P, c)}; }
    tabs[t] = Object.assign({bottom: p.bottom, claims: p.claims, ev, findings: F.map((f) => { const c = S.open[at(f)];
      return {id: f.id, cand: f.cand, title: f.title, text: f.text, claims: f.claims, links: f.links, ...(f.doubt ? {doubt: true} : {}), day_n: c.day_n || 1, since: c.from, ...(bcOk(c.so_far) ? {so_far: c.so_far, so_far_unit: c.so_far_unit} : {})}; })}, told);
  }
  return {why, left, store: Object.assign(base, {tabs, left: Object.keys(left)})};
}
// One tab's part: the main brief's own rules (bcCheck: every claim worked again, no typed number, links, doubts, guesses), and the tab's
function tbPartWhy(P, t, S, p) {
  if (!p || typeof p !== 'object') return [`no part was written, and its list has ${S.open.length} open`];
  const F = Array.isArray(p.findings) ? p.findings : [], out = [];
  if (typeof p.bottom !== 'string' || !p.bottom.trim() || p.bottom.length > TB_LIM.bottom) out.push(`bottom: one sentence of 1 to ${TB_LIM.bottom} characters`);
  if (!F.length || F.length > TB_FIND) out.push(`1 to ${TB_FIND} findings (the list has ${S.open.length} open)`);
  const used = new Set();
  F.forEach((f, i) => { const c = S.open.find((x) => x.id === (f && f.cand)), w = `finding ${i + 1}`, q = p.claims && typeof p.claims === 'object' ? p.claims : {};
    if (!f || typeof f !== 'object') { out.push(`${w}: not an object`); return; }
    if (!c) { const m = S.told.find((x) => x.cand === f.cand); out.push(m ? `${w}: the main brief tells ${f.cand} already ("${m.title}"): leave it out, the page links to it` : `${w}: cand must be one of ${S.open.map((x) => x.id).join(', ')}`); return; }
    if (used.has(c.id)) out.push(`${w}: ${c.id} is told twice`); used.add(c.id);
    const own = tbFigs(c); if (c.kind === 'rise') { own.add('comp_rise'); own.add('comp_rise_rs'); } if (c.kind === 'grade') { own.add('weft_gain'); own.add('weft_rs'); own.add('weft_ro'); own.add('weft_ldro'); own.add('weft'); }
    if (!(f.claims || []).some((id) => q[id] && q[id].lv === c.lv && own.has(q[id].fig)) && !(c.kind === 'run' && (f.claims || []).some((id) => q[id] && c.now.some((l) => q[id].lv === 'l|' + l) && own.has(q[id].fig)))) out.push(`${w}: needs a claim on ${c.fig} at ${c.lv}, what ${c.id} is about`);
    if (typeof f.text === 'string' && f.text.length > TB_LIM.text) out.push(`${w}: ${TB_LIM.text} characters at most`);
    if (!(Array.isArray(f.links) && f.links.some((k) => { const pl = BRIEF_PLACES.find((x) => x.id === (k && k.place)); return pl && pl.tab === t; }))) out.push(`${w}: one link must open a card of this tab (${BRIEF_PLACES.filter((x) => x.tab === t).map((x) => x.id).join(', ')})`);
  });
  if (out.length) return out;
  return bcCheck(P, {day: P.day, bottom: [p.bottom], sections: [{heading: 'Tab', findings: F}], claims: p.claims}, true).why.map((w) => w.replace(/^section 1, /, '').replace(/^bottom line 1/, 'bottom'));
}
// The tabs whose brief holds a finding the main brief did not carry: the main brief's line "Also on the tabs" → [{tab, n}]
const tbAlso = (B) => TB_TABS.map((t) => ({tab: t, n: ((((B && B.tabs) || {}).tabs || {})[t] || {findings: []}).findings || []})).map((x) => ({tab: x.tab, n: x.n.length})).filter((x) => x.n > 0);
// A tab brief's sentence with its claims printed, as plain text (the ask bot's tool; the page draws the same with brText)
const tbText = (t, part) => String(t || '').replace(/\{e\d+\}/g, '').replace(/\{(c\w+)\}/g, (m, id) => brClaim((part.claims || {})[id], (part.ev || {})[id])).replace(/\s+/g, ' ').trim();
// "Day 4 · −₹1,20,000 so far", '' on its first day
function tbHeldTxt(f) {
  if (!(f.day_n > 1)) return '';
  return `Day ${f.day_n}${bcOk(f.so_far) ? ` · ${brNum(f.so_far, f.so_far_unit === '₹' ? '₹' : f.so_far_unit === 'lakh' ? 'lakh picks' : f.so_far_unit, f.so_far_unit === '₹' ? 0 : 2, true)} so far` : ''}`;
}
