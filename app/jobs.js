// W2 Looms · app/jobs.js — what to work on first: the looms off their reference ranked by what fixing them is worth (Work on these first), and the day's five jobs of Today.
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step). Nothing here draws: the brief's pack runs it too (pipeline/brief_pack.py), so the
// morning notice and the page name the same jobs.
'use strict';
// ---------------------------------------------------------------- The looms off their reference on the latest day (moved here from pages-looms.js, MB8)
// keep: the looms judged (the 190 · 280 · Both buttons on Actions; every loom for the day's five jobs)
function actionLists(keep = inW) {
  // CQ2: each loom judged on Running only; one with under CQ_MIN_H running hours left after what was taken out is not judged
  const R0 = cqRecs(D, latestRecs(MIN_RUN(), keep)).filter((x) => !x.cq || x.run >= CQ_MIN_H * 60), L = R0.filter((x) => x.hg !== 'Unassigned');
  const out = {rpm: [], eff: [], cfm: [], press: []};
  for (const x of R0) {
    if (!(x.eff < EFF_BAD())) continue;
    const b = bench(x.width, x.hg) || {};
    const lostMin = Math.max(0, EFF_BAD() / 100 * (x.run + x.stop) - x.run);
    const beam = ok(x.warp_rate) && x.warp_rate > Math.max((S().warp_multiple || 2) * (b.warp_med || 0), S().warp_min_rate || 3);
    out.eff.push({x, now: x.eff, gap: EFF_BAD() - x.eff, impact: lostMin * x.rpm * pf(x.width, x.hg) / PICK_LAKH, lostMin, beam});
  }
  const floor = (D.pressure.floor || []).slice(-1)[0];
  for (const x of L) {
    const b = bench(x.width, x.hg), t = tgt(x.width, x.hg) || {};
    if (!b) continue;
    // RPM
    const rB = b.rpm, rT = ok(t.rpm) ? t.rpm : null;
    const offRB = ok(rB) && x.rpm < rB - tolRpm(rB), offRT = ok(rT) && x.rpm < rT - tolRpm(rT);
    if (offRB || offRT) {
      const ref = Math.max(offRB ? rB : 0, offRT ? rT : 0);
      out.rpm.push({x, b, t, now: x.rpm, bm: rB, tg: rT, gap: ref - x.rpm, impact: (ref - x.rpm) * x.run * pf(x.width, x.hg) / PICK_LAKH});
    }
    // CFM: benchmark CFM = benchmark air per 1,000 picks at this loom's own speed
    const cB = cfmOf(b.apk, x.width, x.hg, x.rpm), cT = ok(t.cfm) ? t.cfm : null;
    const offCB = ok(cB) && x.cfm > cB + tolAir(cB), offCT = ok(cT) && x.cfm > cT + tolAir(cT);
    if (offCB || offCT) {
      const ref = Math.min(offCB ? cB : Infinity, offCT ? cT : Infinity);
      out.cfm.push({x, b, t, now: x.cfm, bm: cB, tg: cT, gap: x.cfm - ref, impact: (x.cfm - ref) * x.run});
    }
    // Pressure: highest main pressure the loom ran at in the day vs head group benchmark
    const pB = ok(b.main_max) ? b.main_max : b.main, pT = pBest(x.width, x.hg);   // Round A2: for pressure the target is the best
    const offPB = ok(pB) && x.main_max > pB + LIM('pressure_tol_kgf'), offPT = ok(pT) && x.main_max > pT + LIM('pressure_tol_kgf');
    if (offPB || offPT) {
      const ref = Math.min(offPB ? pB : Infinity, offPT ? pT : Infinity);
      out.press.push({x, b, t, now: x.main_max, bm: pB, tg: pT, gap: x.main_max - ref, atFloor: floor && Math.abs(x.main_max - floor.floor) < 1e-6});
    }
  }
  out.rpm.sort((a, b) => b.impact - a.impact);
  out.eff.sort((a, b) => b.impact - a.impact);
  out.cfm.sort((a, b) => b.gap - a.gap);
  out.press.sort((a, b) => b.now - a.now || b.gap - a.gap);
  return out;
}

// Priority note (10 Nov 2026): the looms to work on first on the day shown, ranked by what fixing them is worth a day.
// Lost picks (RPM below its reference, efficiency below the line) are valued at the day's fixed + attendance-following
// cost per pick: costs that run whether or not the loom weaves, so every pick lost leaves them on fewer picks. Excess air is
// valued at the compressor's rupees per ft³ that day; a loom holding up the floor pressure at its step of the floor ladder
// (to benchmark, or the best where lower: Round A2), mid-point of the energy range. Without a costing day the ranking falls back to
// lost picks, then excess air.
// Round A2 (Divyam, 24 Nov 2026): for pressure the target is really the best. A head group's best main pressure (its best
// loom-day's highest main pressure, the Best reference) stands wherever a pressure target was used (Target cost per pick
// step 2, Work on these first, the Quality grid on Target); typed pressure targets stay saved but are not used or shown.
function pBest(w, hg) { if (!hg || hg === 'Unassigned') return null; const v = bestVal(w, hg, pkey(bench(w, hg))); return ok(v) ? v : null; }
// The compressor's day: the latest reading up to a date, with its kWh and rupees per ft³ (fitOf(day): its energy rate, erDay on the screens)
function compDayOf(date, fitOf) {
  const P = (D.power && D.power.days) || {}, ks = Object.keys(P).filter((k) => k <= date).sort();
  const d = ks.pop(); if (!d) return null;
  const L = (D.loomdays || []).filter((x) => x.date === d && x.run > 0), ft3 = L.reduce((a, x) => a + x.cfm * x.run, 0);
  if (!ft3) return null;
  const p = P[d];
  // Round V, CQ4: sFt3 / sRsFt3, the kWh and rupees per ft³ a CFM saving uses (the energy rate: the slope, never the average;
  // erDay); kwhFt3 / rsFt3 stay the day's own average (Energy per air, the cost of a loom's air)
  const fit = fitOf(d), sFt3 = fit.k;
  return {date: d, exact: d === date, kwh: p.kwh, rate: p.rate, rupees: p.rupees, ft3, kwhFt3: p.kwh / ft3, rsFt3: p.rupees === undefined ? null : p.rupees / ft3, kwhKm3: p.kwh / (ft3 * 0.0283168) * 1000,
    fit, sFt3, sRsFt3: p.kwh > 0 && p.rupees !== undefined ? sFt3 * p.rupees / p.kwh : null};   // MB14: no rupees in the first part of the loom data (calc.js firstSplit): loading, never 0
}
function costDayOn(date) {
  if (typeof cDays !== 'function' || !COST) return null;
  const L = cDays().filter((d) => d.date <= date);
  return L.length ? L[L.length - 1] : null;
}
// o.keep: the looms judged (actionLists); o.all: every loom, whatever head group is picked on the tab; o.money false: no rupees, ranked by picks lost (the plant's view of the new pages);
// o.src: where the day's costs and prices come from ({cd, cc, saving, real}): the screens' own by default, the brief's pack where there is no screen (brief_calc.js bcJobs)
const prioSrc = () => ({cd: costDayOn(D.latest), cc: typeof compDay === 'function' ? compDay(D.latest) : null, saving: typeof saving === 'function' ? saving : () => null,
  // 12 Nov 2026 (Divyam): the quality's realisation is factored in. For the owner with the analysis on, a lost pick on a
  // priced loom-day is valued at that loom-day's realisation per pick (its own quality, the rates in force), so a loom on a
  // dearer cloth ranks higher; a loom-day not priced falls back to the fixed + attendance-following cost per pick (fcPrioValue).
  real: (x) => { if (!(typeof fxOn === 'function' && fxOn()) || typeof fxLd !== 'function') return null; const L = fxLd(D.latest, x.loom, x.hg); return L && L.real_pp != null ? L.real_pp : null; }});
function priorityList(n = 5, o = {}) {
  const keep = o.keep || inW, src = o.src || prioSrc(), hk = o.all ? (rows) => rows : hgfKeep, A = actionLists(keep), by = new Map();
  const get = (x) => { if (!by.has(x.loom)) by.set(x.loom, {x, why: [], lakh: 0, ft3: 0, press: 0, rsAir: 0, rsPress: 0, beam: null}); return by.get(x.loom); };
  const cd = src.cd, ct = cd ? costTypes(cd) : null, ppPick = ct ? ct.fixed + ct.attendance : null;   // paise per pick
  const cc = src.cc;
  for (const r of A.eff) { const o = get(r.x); o.lakh += r.impact; o.why.push({k: 'Efficiency', pk: r.impact * 1e5, t: `${f1(r.now)}%, ${f1(r.gap)} points under the ${f0(EFF_BAD())}% line`}); if (r.beam) o.beam = r.x; }
  for (const r of A.rpm) { const o = get(r.x); o.lakh += r.impact; o.why.push({k: 'Speed', pk: r.impact * 1e5, t: `${f0(r.now)} RPM, ${f0(r.gap)} under its ${ok(r.tg) && r.now + r.gap === r.tg ? 'target' : 'benchmark'}`}); }
  for (const r of A.cfm) { const o = get(r.x); const ft3 = r.gap * r.x.run; o.ft3 += ft3; o.rsAir += cc ? ft3 * cc.sRsFt3 : 0; o.why.push({k: 'Air', t: `${f1(r.now)} CFM, ${f1(r.gap)} over its reference`}); }
  const looms = (D.pressure.looms || []).map((l) => { const b = bench(l.width, l.hg) || {}, bm = ok(b.main_max) ? b.main_max : (ok(b.main) ? b.main : null), tg = pBest(l.width, l.hg);   // Round A2: the best stands in for a pressure target
    return {loom: l.loom, hg: l.hg, width: l.width, main: l.main, ref: ok(bm) && ok(tg) ? Math.min(bm, tg) : ok(tg) ? tg : bm}; });
  const F = floorLadder(looms, o.steps || n);   // steps: the ladder of a longer list stays the day's own (MB14, the shift sheet)
  let prev = 0;
  const done = [];
  for (const [i, st] of (F.steps || []).entries()) {
    const before = done.slice(); done.push(st.loom);
    if (!(st.drop > 1e-9)) continue;
    // Round F: the rule only; CQ4: what the highest pressure drops by, no set point
    const s0 = src.saving(F.now, st.floor), cur = s0 || 0, part = cur - prev; prev = cur;
    const x = latestRecs(MIN_RUN(), keep).find((r) => r.loom === st.loom) || {loom: st.loom, hg: st.hg, width: st.width};
    const o = get(x); o.press += st.drop; o.rsPress = s0 == null || o.rsPress == null ? null : o.rsPress + (cc ? part * cc.kwh * cc.rate : 0);
    o.why.push({k: 'Main pressure', t: `${f2(st.from)} kgf/cm²; bring it to ${f2(st.to)} and the highest main pressure drops ${f2(st.drop)} kgf/cm²`, sub: `step ${i + 1} of the floor ladder${before.length ? `, after loom${before.length === 1 ? '' : 's'} ${before.map((l) => l + loomQTxt(l, D.latest)).join(', ')}` : ''}`});
  }
  // R2 (11 Nov 2026): the same lost picks valued in rupees of realisation (that loom-day's realisation per pick, As sold),
  // beside the cost figure; the ranking is unchanged. null = that loom-day is not priced (a gap, never ₹0).
  const realPp = (o) => src.real(o.x);
  // 13 Nov 2026 (Divyam): a loom whose head group changed in either of the last 2 shifts is left out until it settles
  // (D.changeover from the pipeline, per snapshot). The floor ladder above still counts it: the compressor serves it anyway.
  const co = D.changeover || {};
  const skipped = hk([...by.values()].filter((o) => co[o.x.loom]), (o) => o.x).map((o) => ({loom: o.x.loom, ...co[o.x.loom]}));
  // BM chain BM2 (beam balance design 5.2): a loom in a beam fall, changed in the last 2 shifts or low on its beam is left out too, named
  // under the list with its reason (one already out for its head group is named there only); no file for the day = nobody left out
  const bo = beamOut(D), beams = hk([...by.values()].filter((o) => !co[o.x.loom] && bo.has(o.x.loom)), (o) => o.x).map((o) => ({loom: o.x.loom, ...bo.get(o.x.loom)}));
  const all = [...by.values()].filter((o) => !co[o.x.loom] && !bo.has(o.x.loom)).map((o) => {
    const v = fcPrioValue({picks: o.lakh * 1e5, realPp: realPp(o), costPp: ppPick, rsAir: o.rsAir, rsPress: o.rsPress});
    const rsCost = ok(ppPick) ? o.lakh * 1e5 * ppPick / 100 : 0;
    return {...o, rsPicks: v.rsPicks, rsCost, pickBy: v.by, rs: v.rs, rsReal: v.by === 'realisation' ? v.rsPicks : null};
  });
  const money = o.money !== false && all.some((r) => r.rs > 0);   // ranked in rupees when the day has any (filtered or not)
  // MB5 (app audit change 30): the looms carrying beams of one bad warping run are one job, "beam first, then loom", worth its looms together
  const runs = beamRunsNow(D, (b) => keep(b.width)).runs, jobs = runs.map((r) => prioJob(r, all)).filter((j) => j.looms.length), took = new Set(jobs.flatMap((j) => j.looms));
  const rows = hk([...all.filter((o) => !took.has(o)), ...jobs], (o) => o.x);   // Round L1: the head group filter, before the top n (ranks renumber)
  rows.sort((a, b) => money ? b.rs - a.rs || b.lakh - a.lakh : b.lakh - a.lakh || b.ft3 - a.ft3 || b.press - a.press);
  return {rows: rows.slice(0, n), total: rows.length, looms: rows.reduce((a, o) => a + (o.run ? o.looms.length : 1), 0), runs: hk(runs), money, ppPick, cc, cd, skipped: skipped.sort((a, b) => a.loom - b.loom), beams: beams.sort((a, b) => a.loom - b.loom)};
}

// ---------------------------------------------------------------- MB8 (Divyam, 25 Dec 2026; app audit changes 10 and 41): the day's five jobs
// The looms of the day no figure can be judged or valued on, and that a person can put right: none = no head group, price = a head group and no price ({loom, hg, w (its width), why, go: where it is put right}).
// rows: the day's rows of the realisation analysis (fcAnalyse), null for a role without them: then no price and no rupees. rs = the loom cost those looms ran up with no price beside it (fcOffCost).
function dayNames(rows) {
  const X = (D.loomdays || []).filter((x) => x.date === D.latest && x.run > 0), none = [...new Set(X.filter((x) => x.hg === 'Unassigned').map((x) => +x.loom))].sort((a, b) => a - b), at = new Map();
  for (const r of rows || []) { const go = r.gap && r.picks > 0 && !none.includes(+r.loom) ? FC_GAP_GO(r.gap) : null; if (['links', 'approvals', 'masters'].includes(go) && !at.has(+r.loom)) at.set(+r.loom, {loom: +r.loom, hg: r.hg, w: String(r.width), why: r.gap, go}); }
  const price = [...at.values()].sort((a, b) => a.loom - b.loom), on = new Set([...none, ...at.keys()]);
  return {none, price, rs: fcOffCost((rows || []).filter((r) => on.has(+r.loom)))};
}
// The beams to gate: the looms standing for one and those that need one within a day (the counts of the Beams card), and how many more the day after
function dayGate() {
  const B = beamBoard(D), G = B.file ? beamDue(D, 2) : null;
  return {file: B.file, falls: B.falls.map((x) => x.loom), low: B.low.map((x) => x.loom), next: G ? G.days[1].looms.length : null};
}
// n jobs in the order they are done: the names first (nothing on those looms can be judged until then), then the beams to gate, then Work on these first in its own order (work: priorityList's rows)
function dayJobs(o, n = 5) {
  const J = [], N = o.names, B = o.beams;
  if (N && N.none.length + N.price.length) J.push({k: 'names', ...N});
  if (B && B.falls.length + B.low.length) J.push({k: 'beams', ...B});
  for (const r of o.work || []) J.push({k: r.run ? 'run' : 'loom', r});
  return J.slice(0, n);
}
// What a loom's job is first about: its beam (its warp breaks are out of line), else the reason that loses the most picks (efficiency: by what stopped it longest), else its air or its pressure
const JOB_STOP = {weft: 'weft stops', warp: 'warp stops', beam: 'a beam change', other: 'other stops', off: 'hours powered down'};
function jobAbout(r) {
  if (r.beam) return 'beam';
  const W = r.why.filter((w) => w.pk > 0).sort((a, b) => b.pk - a.pk)[0]; if (!W) return r.ft3 > 0 ? 'air' : 'main pressure';
  if (W.k !== 'Efficiency') return 'speed';
  const S = stopSum(stopDays(D, [D.latest]).filter((x) => +x.l === +r.x.loom)), k = Object.keys(JOB_STOP).sort((a, b) => S[b] - S[a])[0];
  return S[k] > 0 ? JOB_STOP[k] : 'efficiency';
}
// Loom numbers in words: "23, 43 and 60"
const jobNums = (L) => L.length < 2 ? L.join('') : `${L.slice(0, -1).join(', ')} and ${L[L.length - 1]}`, jobLooms = (L) => `loom${L.length === 1 ? '' : 's'} ${jobNums(L)}`;
// The names job in words: the looms themselves up to 4, more than that their number (the job's own lines name them)
const jobFew = (L, f = String) => L.length > 4 ? `${L.length} looms` : `loom${L.length === 1 ? '' : 's'} ${jobNums(L.map(f))}`;
// The jobs in one line for the phone (change 41): no rupees, and a loom always with its quality. file false: the day has no beam balance file, so no beam to gate is a gap, and said
function jobsLine(J, file = true) {
  const q = (l) => loomQStr(loomQuals(D.loomdays || [], l, D.latest)), one = (j) => {
    if (j.k === 'names') return [j.none.length ? `give ${jobFew(j.none)} a head group` : '', j.price.length ? `put right the price of ${jobFew(j.price, (x) => `${x.loom} (${x.hg})`)}` : ''].filter(Boolean).join(', ');
    if (j.k === 'beams') { const n = j.falls.length + j.low.length; return `gate ${n} beam${n === 1 ? '' : 's'}`; }
    if (j.k === 'run') return `ask warping about beams ${beamRunNames(j.r.run)} (${j.r.run.hg})`;
    const a = jobAbout(j.r); return `loom ${j.r.x.loom} (${j.r.x.hg === 'Unassigned' ? 'no head group' : q(j.r.x.loom) || j.r.x.hg}), ${a === 'beam' ? 'its beam first' : a}`; };
  return J.map((j, i) => `${i + 1} ${one(j)}`).join('; ') + (J.length && !file ? '; beams to gate not known, no beam balance file' : '');
}
