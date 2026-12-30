// W2 Looms · app/brief_new.js — The new Daily Brief's engine (MB chain, round MB7, 27 Dec 2026; rebuild spec section 2): what its pack adds, its shape and its check.
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step). Pure functions, no DOM: loaded by the app after brief_calc.js and under Node by
// pipeline/brief_pack.py and the tests. Its page is app/page_brief.js; its writer's text is BRIEF_RUNBOOK_NEW.md.
//
// Today's brief says what moved, one figure at a time. The new one needs patterns, so code finds them here: P.nb = {win, pats, jobs, moved, big, worked, soon, deep}. Every item has an id (p1, j1, m1, b1,
// w1, s1), what it is in words (say, no figure in it), the figures only it has (figs) and claims ready to copy, every one worked by bcStat, so nothing a sentence says is typed.
'use strict';

// ================================================================ 1. The switch
// On since round MB7b (30 Dec 2026): Divyam said yes to the sample of 26 Dec 2026 "after the fixes" (29 Dec 2026), and the fixes are part C. On: Brief load takes a brief of the new shape, a line
// for each page stands in place of the nine tab briefs, and the scheduled task follows BRIEF_RUNBOOK_NEW.md. Off (false, with BRIEF_JOBS_ON in brief_calc.js and the first line of BRIEF_RUNBOOK.md):
// Brief load refuses the new shape and the live brief, its runbook and its check are as they were; stored briefs of either shape stay readable. The pack carries P.nb either way.
const BRIEF_NEW_ON = true;
const NB_SHAPE = 2;
const nbIs = (B) => !!B && typeof B === 'object' && B.shape != null;

// The sections, in the order they are read; each is left out when it has nothing to say. The first (the day in short) is `bottom`, the last (Also noted, Not covered) `also` and code's own list
const NB_SEC = [['todo', 'What to do today'], ['moved', 'What moved, and why'], ['big', 'The bigger picture'], ['deep', 'One deep look'], ['worked', 'Did it work'], ['soon', 'Coming up']];
const NB_LIM = {heading: 90, title: 120, text: 3000, also: 200, bottom: 5, bottom_text: 400, findings_text_total: 90000};
const NB_TEXT = 1200, NB_LINE = 200;   // a finding's paragraph (the deep look has text's 3,000), and the one line on a page

// ================================================================ 2. Items and their figures
const NB_DAYS = 14;          // the window of a job and of most patterns; a deep look is not told again inside it
const NB_LOOMS = 3;          // looms that must move, or share a fault, before it is a pattern
const NB_OPEN = 12;          // jobs, and each kind of pattern's items, kept
const NB_UNPR = 4;           // and jobs with no price yet kept after them, the most picks first, so that a full list of priced ones never hides them
const nbNum = (v, d) => bcOk(v) ? +v.toFixed(d) : null;
// The plant days of a window of n: {n, from, to, days, b (the n before them, or null)}; null while the data has fewer
function nbWin(P, n) {
  const A = P.days.slice(-n), B = P.days.slice(-2 * n, -n); if (A.length < n) return null;
  return {n, from: A[0], to: A[n - 1], days: A, b: B.length === n ? {from: B[0], to: B[n - 1], days: B} : null};
}
const nbQ = (w, hg) => `q|${w}|${hg}`, nbQName = (lv) => { const p = String(lv).split('|'); return p.slice(2).join('|'); };
// A level by the name a sentence may use: 'Loom 37 (Rangila Twill 54)', 'Salsa Butty, 280 cm'
const nbName = (P, lv) => bcLvKind(lv) === 'quality' ? `${nbQName(lv)}, ${lv.split('|')[1]} cm` : ((P.levels || {})[lv] || {}).name || bcLvName(lv);
const nbLoom = (P, l) => ((P.levels || {})['l|' + l] || {}).name || `Loom ${l}`;
// Up to three looms' own rates on one quality, as figures of the item: a loom that ran two qualities in the days is told on this one alone ('Loom 59 (Salsa Anmol) on Pashmina Twill'), never on its mix.
// R: [{l, v}]; f: a BC_FIGS figure; → {l1: …, l2: …, l3: …}
const nbLoomFigs = (P, f, hg, R, u = {}) => Object.fromEntries(R.slice(0, 3).filter((r) => bcOk(r.v)).map((r, i) => { const n = nbLoom(P, r.l), F = BC_FIGS[f];
  return [`l${i + 1}`, {v: r.v, unit: F.unit, dp: F.dp, good: F.good || 0, name: `${F.name}: ${n}${n.endsWith(`(${hg})`) ? '' : ` on ${hg}`}`, ...u}]; }));
const nbList = (L) => L.length < 2 ? L.join('') : `${L.slice(0, -1).join(', ')} and ${L[L.length - 1]}`;
// A figure only an item has: {v, unit, dp, name, side, good}. Its claim is {fig: 'p3.worth', lv, stat: 'value', from, to, value} on the item's own level and window
const NB_IDX = new WeakMap();
function nbItems(P) {
  const N = P && P.nb; if (!N) return new Map(); let m = NB_IDX.get(N); if (m) return m;
  m = new Map(); for (const k of ['pats', 'jobs', 'moved', 'big', 'worked', 'soon']) for (const o of N[k] || []) m.set(o.id, o); NB_IDX.set(N, m); return m;
}
function nbDef(P, fig) {
  const m = /^([pjmbws]\d+)\.(\w+)$/.exec(String(fig)); if (!m || !P || !P.nb) return null;
  const o = nbItems(P).get(m[1]), f = o && (o.figs || {})[m[2]]; if (!f) return null;
  return {name: f.name, unit: f.unit, dp: f.dp, side: f.side || 'loom', agg: 'last', good: f.good || 0, ...(f.signed ? {signed: true} : {}), ...(f.fixed ? {fixed: true} : {}), lv: [bcLvKind(o.lv)], nb: true, v: f.v, item: o};
}
function nbStat(P, c, F) {
  const o = F.item; if (c.stat !== 'value') return {v: null, why: `${c.fig} is a figure of ${o.id} alone: its statistic is value`};
  if (c.lv !== o.lv || c.from !== o.from || c.to !== o.to) return {v: null, why: `${c.fig} is ${o.id}'s own: lv ${o.lv}, from ${o.from}, to ${o.to}`};
  return {v: F.v};
}
// What an item's figure rests on, for the data doubts: what the claims it gives rest on, or those it names for this (due), a money figure on its money claims where it has any; each check once.
// MB7 part C: a figure that no entry can move (fixed: the length of a window in days or weeks) rests on none
function nbDue(P, F) {
  if (F.fixed) return [];
  const C = (F.item.claims || []).filter((x) => !nbDef(P, x.fig)).concat(F.item.due || []), M = C.filter((x) => (bcFigDef(P, x.fig) || {}).side === 'money'), out = [];
  for (const c of F.side === 'money' && M.length ? M : C) for (const x of bcDue(P, c)) if (!out.includes(x)) out.push(x); return out;
}
const nbGuess = (F) => F.side === 'money' && F.item.guessed > 0 ? F.item.guessed : 0;
// A claim with its value as the check wants it; null with no figure (a gap is never a 0)
function nbClaim(P, c) { const r = bcStat(P, c); return r && bcOk(r.v) ? {...c, value: nbNum(r.v, bcStatDp(P, c))} : null; }
const nbVal = (fig, lv, W) => ({fig: bcBrkFig(fig, lv, W.from, W.to), lv, stat: 'value', from: W.from, to: W.to});
// Raw items → items: the largest first, numbered, each with its ready claims (asked: those a sentence will want; then its own figures) and its link where that place takes it
function nbPut(P, key, pre, L, keep = NB_OPEN) {
  P.nb[key] = L.slice(0, keep).map((x, i) => ({id: pre + (i + 1), ...x})); NB_IDX.delete(P.nb);
  for (const o of P.nb[key]) {
    const own = Object.entries(o.figs || {}).filter(([, f]) => bcOk(f.v)).map(([k, f]) => ({fig: `${o.id}.${k}`, lv: o.lv, stat: 'value', from: o.from, to: o.to, value: nbNum(f.v, f.dp)}));
    o.claims = (o.ask || []).map((c) => nbClaim(P, c)).filter(Boolean).concat(own); delete o.ask; if (o.link && bcLinkWhy(P, o.link)) delete o.link;
  }
  return P.nb[key];
}
const nbKeep = (J) => [...J.filter((o) => bcOk(o.rs)).slice(0, NB_OPEN), ...J.filter((o) => !bcOk(o.rs)).slice(0, NB_UNPR)];
const nbRs = (a, b) => (b.rs ?? -1) - (a.rs ?? -1) || (b.size ?? 0) - (a.size ?? 0) || (a.key < b.key ? -1 : 1);

// ================================================================ 3. What to do today: the jobs, ranked by rupees, each with its saving by the savings rule
// ---- The savings rule in words (calc.js savRule: rupees a day for all the running looms, paise across the unit, paise on its own picks, then rupees a loom); each unit said once.
// s: a job's sav. No price: a dash, why and the next step (no: which of NB_NO it is), with the picks in place of the rupees; nothing here is ever ₹0 for want of a price. left: the looms whose own loss is
// not known, so they are in none of it. on: [the days it is worked on, the page's days], when some have no money yet. part: the share of its own picks it is known for (their money, their air reading), when it is not all of them
const NB_NO = {price: 'no price yet for this cloth. Next: see Coverage on Realisation', rate: 'no power rate yet for these days. Next: nothing to do; it comes with the costing', lost: 'the loom files hold no warp minutes for it, so the picks lost are not known. Next: see Files per day on Data health'};
// MB7 part C: why the days left out have no money: the costing is not in (cost), it is in and the cloth has no price (price), or some of each (mixed)
const NB_ON = {cost: 'the money of the rest is not in yet', price: 'on the rest it ran cloth with no price yet. Next: see Coverage on Realisation', mixed: 'the rest have no price or no costing yet. Next: see Coverage on Realisation for the cloth with no price'};
const nbOnWhy = (P, per, D) => { const S = new Set(D.days), out = per.days.filter((d) => !S.has(d)), c = out.filter((d) => (P.cost || {})[d]).length; return !out.length || !c ? undefined : c === out.length ? 'price' : 'mixed'; };
function nbSavTxt(s) {
  if (!s) return '—'; const pk = (v) => Math.round(v).toLocaleString('en-IN'), rs = (v) => '₹' + Math.round(v).toLocaleString('en-IN'), pp = (v) => Math.abs(v) < 0.0005 ? 'under 0.001' : v.toFixed(Math.abs(v) < 0.1 ? 3 : 2);
  const L = s.left || [], left = L.length ? ` (without ${L.length > 3 ? `${L.length} looms` : nbList(L)}: not enough data there to judge)` : '', part = s.part ? ` (worked on ${fcGuessPct(s.part)} of its picks: the rest have no figure)` : '', on = s.on ? ` (priced from ${s.on[0]} of the ${s.on[1]} days: ${NB_ON[s.why] || NB_ON.cost})` : '', bench = s.bench ? ' (every loom on it is under the benchmark, so the benchmark may be set too high: check it before the looms)' : '';
  if (!bcOk(s.rs)) return `— (${NB_NO[s.no] || NB_NO.price})${bcOk(s.pk) ? `; ${pk(s.pk)} picks a day${bcOk(s.pkLoom) ? `, ${pk(s.pkLoom)} a loom` : ''}` : ''}${left}${bench}`;
  return `${rs(s.rs)} a day${s.whole ? ' for the whole unit' : bcOk(s.loom) ? ' for all its running looms' : ''}${bcOk(s.unit) ? `; ${pp(s.unit)} paise a pick across the unit` : ''}${bcOk(s.own) ? `, ${pp(s.own)} on its own picks` : ''}${bcOk(s.loom) ? `; ${rs(s.loom)} a loom` : ''}`
    + `${s.cov != null && s.cov < 1 - 1e-9 ? ` (priced for ${fcGuessPct(s.cov)} of the picks lost)` : ''}${s.guessed > 0 ? ` (${fcGuessPct(s.guessed)} of it priced on a guessed link)` : ''}${part}${on}${left}${bench}`;
}
const nbSav = (s, x = {}) => ({rs: nbNum(s.rs, 2), unit: nbNum(s.unit, 6), own: nbNum(s.own, 6), loom: nbNum(s.loom, 2), pk: nbNum(s.pk, 1), pkLoom: nbNum(s.pkLoom, 1), ...(s.cov != null && s.cov < 1 - 1e-9 ? {cov: nbNum(s.cov, 4)} : {}), ...(x.guessed > 0 ? {guessed: nbNum(x.guessed, 4)} : {}), ...(bcOk(s.rs) ? {} : {no: x.no || 'price'}), ...(x.left && x.left.length ? {left: x.left} : {}), ...(bcOk(s.rs) && x.on && x.on[0] < x.on[1] ? {on: x.on, ...(x.why ? {why: x.why} : {})} : {}), ...(x.bench ? {bench: true} : {}), ...(bcOk(s.rs) && x.part < 0.995 ? {part: nbNum(x.part, 4)} : {})});
// The page's days a job's rupees are worked on, as a period: the picks it is divided by are of the same days (the savings rule). A day the money of has not come in is in neither, never a day that lost nothing
const nbPerOn = (L, per, keep) => { const days = per.days.filter(keep), w = days.length === 1 ? 1 : nbSum(days, (d) => cqDayWt(L, d)); return days.length && days.length < per.days.length ? {...per, days, w} : per; };
// Each loom on each quality over the period: its picks lost and what they are worth, weft and warp exactly as Floor's Worth (frame.js npRows0: looms of min_run_min minutes, Running only, against its quality's benchmark,
// priced at its own realisation a woven pick). cause: 'weft' | 'warp' (bkLost), 'speed' (MB7b: as Floor's RPM page, MB9: the picks it would have made at its benchmark RPM on each day it ran slower, each day's
// own loss added, so a fast day hides no slow one and the job's picks are Floor's; a loom is named and counted only when it is slower over the period by more than the app's allowance: off). A loom whose loss is not known (no
// benchmark, no minutes in the loom files) stays, with pk null
function nbLost(P, L, per, cause, pp) {
  const recs = pageRecs(L, per).filter((x) => x.run >= MIN_RUN() && x.hg && x.hg !== 'Unassigned'), pf = pagePlant(L, per), at = (x) => `${x.loom}|${x.width}|${x.hg}`, by = new Map();
  for (const x of recs) { const k = at(x); if (!by.has(k)) by.set(k, {l: +x.loom, w: String(x.width), hg: x.hg, recs: [], pf: pf.filter((y) => at(y) === k)}); by.get(k).recs.push(x); }
  if (cause !== 'speed') { for (const r of bkLost(L, P.day, cqRecs(L, recs), cause, per.days).rows) { const o = by.get(`${r.l}|${r.w}|${r.hg}`); if (o && r.W) Object.assign(o, {v: r.A.rate, pk: r.W.fp / SAV_IN, x: r.x, b: r.b, est: r.est}); } }
  else for (const o of by.values()) {
    const b = nbBench(L, o.w, o.hg), R = cqRecs(L, o.recs), run = R.reduce((a, x) => a + (x.run || 0), 0), p = R.reduce((a, x) => a + (x.picks || 0), 0); if (!b || !bcOk(b.rpm) || !(run > 0)) continue;
    const G = cqAgg(L, o.recs, 'run'); if (G.low) continue;   // under the hours a loom on a quality needs to be judged (Floor's own floor, cqAgg): no figure, never a loss
    const v = p / run, r = offRow('rpm', G.recs, () => b.rpm); Object.assign(o, {v, b: b.rpm, x: v / b.rpm, off: v < b.rpm - tolRpm(b.rpm), pk: r ? r.pk : null});   // MB7b: each day's own loss, then added, as Floor (offRow); off: slower than the benchmark over the period by more than the allowance
  }
  return [...by.values()].map((o) => { const pr = pp.get(`${o.l}|${o.w}|${o.hg}`) || null; return {...o, pk: bcOk(o.pk) ? o.pk : null, pr, rs: pickRs(o.pk, pr && pr.pp)}; });
}
const NB_BM = new WeakMap();
function nbBench(L, w, hg) { const A = (L && L.benchmarks) || []; let m = NB_BM.get(A); if (!m) { m = new Map(A.map((b) => [`${b.width}|${b.hg}`, b])); NB_BM.set(A, m); } return m.get(`${w}|${hg}`) || null; }
const NB_CAUSE = {weft: {n: 'weft breaks', fig: 'weft_ro', place: 'weft-fix'}, warp: {n: 'warp breaks', fig: 'warp_ro', place: 'warp-q'}, speed: {n: 'running slower than its benchmark', fig: 'rpm_ro', place: 'erpm-cmp'}};
function nbJobs(P, L) {
  const W = nbWin(P, Math.min(NB_DAYS, P.days.length)), per = pagePer(L, P.day, String(NB_DAYS)), out = [], ds = new Set(per.days), M = P.money ? bcMoneyAt(P, W.from, W.to).filter((r) => ds.has(r.date)) : [], pp = wfPp(M);
  const ran = new Map(), runLoom = new Set((P.wjobs || []).flatMap((j) => j.now.map((l) => `${l}|${j.lv}`))), base = (keep, on = per) => savBase(L, on, keep), of = (on) => [on.days.length, per.days.length], lk = (v, left = []) => ({v: bcOk(v) ? v / 1e5 : null, unit: 'lakh picks a day', dp: 3, name: `Picks lost${left.length ? `, without ${left.length > 3 ? `${left.length} looms` : nbList(left)}` : ''}`, good: -1});
  for (const x of pageRecs(L, per)) { const k = nbQ(x.width, x.hg); if (!ran.has(k)) ran.set(k, new Set()); ran.get(k).add(+x.loom); }
  const push = (o) => out.push({from: W.from, to: W.to, size: bcOk(o.sav.pk) ? o.sav.pk : 0, ...o, rs: o.sav.rs});
  // MB7 part C: the cloth each loom was on when it last ran: a speed job names no loom that has left the cloth (its loss stays in the job's picks: it was lost)
  const last = new Map(); for (const x of L.loomdays || []) if (x.run >= MIN_RUN() && x.hg && x.hg !== 'Unassigned' && x.date <= P.day) { const o = last.get(+x.loom);   /* a short run, or a cloth with no head group, says nothing of where it is now */ if (!o || x.date > o.d) last.set(+x.loom, {d: x.date, q: new Set([nbQ(x.width, x.hg)])}); else if (x.date === o.d) o.q.add(nbQ(x.width, x.hg)); }
  const still = (l, lv) => !last.has(l) || last.get(l).q.has(lv);
  for (const cause of ['weft', 'warp', 'speed']) {
    const C = NB_CAUSE[cause], R = nbLost(P, L, per, cause, pp).filter((r) => cause !== 'warp' || !runLoom.has(`${r.l}|${nbQ(r.w, r.hg)}`)), T = savTable(L, per, R);
    for (const q of T.quals) {
      const lv = nbQ(q.w, q.hg), bad = q.rows.filter((r) => r.pk > 0 && (cause !== 'speed' || r.off)).sort((a, b) => b.pk - a.pk || a.l - b.l), left = q.rows.filter((r) => !bcOk(r.pk)).map((r) => nbLoom(P, r.l)); if (!bad.length || !(q.pk > 0) || !P.levels[lv]) continue;
      const s = ran.get(lv).size === 1 ? {...q, loom: null, pkLoom: null} : q, here = cause === 'speed' ? bad.filter((r) => still(r.l, lv)) : bad, top = here.slice(0, 5), gone = bad.filter((r) => !here.includes(r)).map((r) => nbLoom(P, r.l)), f = C.fig;
      const known = q.rows.filter((r) => bcOk(r.pk)).length, bench = cause === 'speed' && bad.length >= NB_LOOMS && bad.length === known && bad.length === ran.get(lv).size; if (!here.length) continue;   // no loom still on it: nothing to do today   // every loom whose loss is known is under the benchmark: the benchmark is in doubt before the looms are
      push({kind: cause, key: `${cause}|${lv}`, lv, name: nbName(P, lv), looms: top.map((r) => r.l), names: top.map((r) => nbLoom(P, r.l)), over: bad.length, of: ran.get(lv).size, left: left.length ? left : undefined, gone: gone.length ? gone : undefined, bench_doubt: bench || undefined, sav: nbSav(s, {guessed: s.guess && s.guess.guessed, left, bench}), guessed: nbNum((s.guess && s.guess.guessed) || 0, 4) || undefined,
        say: `${C.n}, the looms that lose the most first${cause === 'speed' ? '; its picks lost add each slow day and include what looms inside the allowance lost, which are not named: never say the looms named lost all of it' : ''}${gone.length ? '; some looms that ran it have since left this cloth (gone): their loss is in its picks lost, and they are not looms to work on' : ''}${bench ? '; every loom on it is under the benchmark, so say the benchmark is in doubt and have it checked before any loom is touched' : ''}`, est: bad[0].est ? 'its benchmark is an estimate' : undefined,
        figs: {lost: lk(s.pk, left), bench: {v: bad[0].b, unit: BC_FIGS[f].unit, dp: BC_FIGS[f].dp, name: cause === 'speed' ? 'Benchmark RPM' : `Benchmark, ${C.n}`}, over: nbInt(bad.length, 'looms', 'Looms worse than the benchmark'), ...nbLoomFigs(P, f, nbQName(lv), top)},
        ask: [nbVal(f, lv, W)], link: {place: C.place, hl: C.place === 'weft-fix' ? {kind: 'loom', key: String(top[0].l)} : {kind: 'hg', key: nbQName(lv)}}});   // weft-fix: weft alone, where top is never empty
    }
  }
  // the beams of one warping job: its looms together, the beam before the loom
  // Its picks lost are of a day the beam runs (beamLostDay: two whole shifts), so they are set against the picks of such a day: each loom's own since its beam went on, and the unit's on those days
  const beamDays = (l) => { const p = beamPeriod(L, l, P.day), D = p.days.filter((d) => !p.cut || d !== p.cut.day); return D.length ? D : per.days; }, over = (D) => ({...per, days: D, w: D.length === 1 ? 1 : nbSum(D, (d) => cqDayWt(L, d))});
  for (const j of P.wjobs || []) {
    const [, w, ...h] = j.lv.split('|'), hg = h.join('|'), V = j.now.map((l) => ({l, v: j.lost[l], p: pp.get(`${l}|${w}|${hg}`)})), K = V.filter((x) => bcOk(x.v)), left = V.filter((x) => !bcOk(x.v)).map((x) => nbLoom(P, x.l));   // a loom with no warp minutes: its loss is not known, never 0
    const pk = K.length ? nbSum(K, (x) => x.v) : null, rs = K.length && K.every((x) => x.v === 0 || (x.p && bcOk(x.p.pp))) ? nbSum(K, (x) => x.v ? pickRs(x.v, x.p.pp) : 0) : null, on = [...new Set((K.length ? K : V).map((x) => x.l))];
    const e = (P.events || []).find((x) => x.kind === 'beams in a row' && x.lv === j.lv && x.beams.join() === j.names.join()), R = on.map((l) => savLoomPk(savBase(L, over(beamDays(l)), (x) => +x.loom === l && String(x.width) === w && x.hg === hg)));
    const b = {unit: base(() => true, over([...new Set(on.flatMap(beamDays))].sort())).unit, own: R.every(bcOk) ? nbSum(R) : null, looms: on.length > 1 ? on.length : null};
    push({kind: 'run', key: `run|${j.lv}|${j.names[0]}`, lv: j.lv, name: nbName(P, j.lv), looms: j.now, names: j.now.map((l) => nbLoom(P, l)), beams: j.names, event: e ? e.id : undefined, left: left.length ? left : undefined, sav: nbSav(savRule({rs, pk}, b), {no: K.length ? 'price' : 'lost', left: K.length ? left : []}),
      say: `beams ${nbList(j.names)}, numbered in a row, break together: one warping job, the beam first, then the loom; its saving is of a day these looms run`, figs: {lost: lk(pk, K.length ? left : []), beams: nbInt(j.names.length, 'beams', 'Beams of the run that break'), least: {v: j.least, unit: 'times the cloth\'s other beams', dp: 1, name: 'The least of them, against the cloth\'s other beams'}},
      ask: j.now.slice(0, 3).map((l) => nbVal('warp_ro', 'l|' + l, W)), link: {place: 'warp-runs'}});
  }
  // air over the benchmark at the RPM each loom ran, at what a CFM saved is worth (the slope of kWh on air, that day's rate: CQ4)
  if (P.comp && bcOk(P.comp_slope)) {
    const by = new Map(), rate = (d) => (P.comp[d] || {}).r, on = per.days.filter((d) => bcOk(rate(d))), R = pageRecs(L, per).filter((x) => x.run >= MIN_RUN() && x.hg && x.hg !== 'Unassigned');
    for (const x of cqRecs(L, R.filter((x) => x.cfm > 0))) {
      const b = nbBench(L, x.width, x.hg), c = b ? cfmOf(b.apk, x.width, x.hg, x.picks / x.run) : null, lv = nbQ(x.width, x.hg); if (!bcOk(c) || !P.levels[lv]) continue;
      if (!by.has(lv)) by.set(lv, new Map()); const m = by.get(lv), o = m.get(+x.loom) || {l: +x.loom, a: 0, b: 0, run: 0, D: []}; o.a += x.cfm * x.run; o.b += c * x.run; o.run += x.run; o.D.push([x.date, (x.cfm - c) * x.run]); m.set(+x.loom, o);
    }
    for (const [lv, m] of by) {
      const bad = [...m.values()].filter((o) => o.a > o.b + tolAir(o.b)).map((o) => ({...o, ft: o.D.reduce((a, x) => a + x[1], 0), rs: on.length ? o.D.reduce((a, [d, v]) => a + (bcOk(rate(d)) ? v / 1000 * P.comp_slope * rate(d) : 0), 0) : 0})).sort((a, b) => b.ft - a.ft || a.l - b.l); if (!bad.length) continue;
      const [, w, ...h] = lv.split('|'), hg = h.join('|'), left = [...new Set(R.filter((x) => nbQ(x.width, x.hg) === lv && !m.has(+x.loom)).map((x) => +x.loom))].filter((l) => !R.some((x) => +x.loom === l && nbQ(x.width, x.hg) === lv && x.cfm > 0)).sort((a, b) => a - b).map((l) => nbLoom(P, l));   // no CFM reading on any of its days
      const mine = (x) => String(x.width) === w && x.hg === hg, days = new Set([...pageRecs(L, per, mine), ...pagePlant(L, per, mine)].map((x) => x.date)), D = nbPerOn(L, per, (d) => on.includes(d) || !days.has(d)), b0 = base(mine, D);   // a day it ran with no rate is left out; one it did not run took no air
      const DS = new Set(D.days), X = [...pageRecs(L, D, mine), ...pagePlant(L, D, mine)].filter((x) => DS.has(x.date)), tp = nbSum(X, savPk), part = tp > 0 ? nbSum(X.filter((x) => !x.plant && x.cfm > 0), savPk) / tp : 1, b = {unit: b0.unit, own: b0.own == null ? null : b0.own * part, looms: b0.looms == null ? null : b0.looms * part};   // a loom-day with no air reading: what it took over is not known, never nothing
      const all = nbSum(bad, (o) => Math.max(0, o.rs)), rs = all > 0 ? all / D.w : null, top = bad.slice(0, 5), cfm = bad.reduce((a, o) => a + o.ft, 0) / 1440 / per.w;
      push({kind: 'air', size: cfm, key: `air|${lv}`, lv, name: nbName(P, lv), looms: top.map((r) => r.l), names: top.map((r) => nbLoom(P, r.l)), over: bad.length, of: ran.get(lv).size, left: left.length ? left : undefined, sav: nbSav(savRule({rs, pk: null}, ran.get(lv).size === 1 ? {...b, looms: null} : b), {no: 'rate', left, on: of(D), part}),
        say: 'air above the benchmark, the looms that take the most first', figs: {air: {v: cfm, unit: 'CFM', dp: 1, name: 'Air above the benchmark, all its looms', good: -1}, over: nbInt(bad.length, 'looms', 'Looms above the benchmark'), ...nbLoomFigs(P, 'cfm_ro', hg, top.map((o) => ({l: o.l, v: o.a / o.run})))},
        ask: [nbVal('cfm_ro', lv, W)], link: {place: 'cfm-cmp', view: 'Gap', hl: {kind: 'hg', key: hg}}});
    }
  }
  // a loom standing for a beam: what it realises on a day it runs
  for (const x of ((P.beams || {}).looms || []).filter((o) => o.state === 'fall')) {
    const lv = 'l|' + x.loom; if (!P.levels[lv]) continue; const r = P.money ? bcFig(P, 'real_ld', lv, W.from, W.to) : {v: null}, D = bcOk(r.v) ? nbPerOn(L, per, (d) => !nbHole(P, 'real_ld', lv, d)) : per, b = base((y) => +y.loom === x.loom, D), part = bcOk(r.v) ? nbShare(P, 'real', lv, D.days) : 1, e = (P.events || []).find((y) => y.kind === 'beam fall' && y.lv === lv);
    const day = b.own == null ? null : bcOk(r.v) && r.w > 0 ? b.own * D.w * part / r.w : savLoomPk(b);   // the picks of a day it runs: those its realisation is of, over the same loom-days
    push({kind: 'gate', key: `gate|${lv}`, lv, name: nbLoom(P, x.loom), looms: [x.loom], names: [nbLoom(P, x.loom)], event: e ? e.id : undefined, guessed: r.guessed ? nbNum(r.guessed, 4) : undefined, sav: nbSav(savRule({rs: r.v, pk: day}, {unit: b.unit, own: day, looms: null}), {guessed: r.guessed, on: of(D), why: nbOnWhy(P, per, D), part}),
      say: 'the loom stands for a new beam; its saving is the realisation of a day it runs', figs: {stood: {v: x.stood_h, unit: 'h', dp: 1, name: 'Stood for its beam so far', good: -1}}, ask: [nbVal('beam_h', lv, W), nbVal('real_ld', lv, W)], link: {place: 'beams', hl: {kind: 'loom', key: String(x.loom)}}});
  }
  // a quality whose price does not cover its cost: what it is short by
  if (P.money) for (const lv of bcLvOf(P, 'quality')) {
    const room = bcFig(P, 'price_room', lv, W.from, W.to), pr = bcFig(P, 'profit', lv, W.from, W.to); if (!(room.v < 0) || !(pr.v < 0) || !ran.has(lv)) continue;
    const [, w, ...h] = lv.split('|'), hg = h.join('|'), D = nbPerOn(L, per, (d) => !nbHole(P, 'profit', lv, d)), b = base((x) => String(x.width) === w && x.hg === hg, D), fl = bcFig(P, 'price_floor', lv, W.from, W.to), part = nbShare(P, 'profit', lv, D.days), c = {unit: b.unit, own: b.own == null ? null : b.own * part, looms: b.looms == null ? null : b.looms * part};   // the picks and the looms its profit is of
    const tot = nbSum(D.days, (d) => bcFig(P, 'profit', lv, d, d).v) / D.w; if (!(tot < 0)) continue;   // a day it did not run lost nothing; one it ran whose costing is not in is in no day of it
    push({kind: 'price', key: `price|${lv}`, lv, name: nbName(P, lv), looms: [...ran.get(lv)].sort((a, b) => a - b), of: ran.get(lv).size, guessed: pr.guessed ? nbNum(pr.guessed, 4) : undefined, sav: nbSav(savRule({rs: -tot, pk: null}, ran.get(lv).size === 1 ? {...c, looms: null} : c), {guessed: pr.guessed, on: of(D), why: nbOnWhy(P, per, D), part}),
      say: fl.v < 0 ? `the price of ${nbQName(lv)} is under its Never below price: a loom on it earns less than standing` : `the price of ${nbQName(lv)} is under the price to break even: it earns something, less than its full cost`,
      figs: {short: {v: -room.v, unit: '% of the price now', dp: 1, name: 'Price short of break-even', side: 'money', good: -1}}, ask: [nbVal('price_room', lv, W), nbVal('price_floor', lv, W), nbVal('earns_ld', lv, W), nbVal('profit', lv, W)], link: {place: 'real-earns', view: 'By quality', from: W.from, to: W.to, hl: {kind: 'hg', key: hg}}});
  }
  // the compressor's base load up and not back: a whole-unit figure, so across the unit alone
  for (const g of (P.rises || []).filter((g) => g.open && !g.seen && bcOk(g.rs))) { const ds = (L.complete_days || []).filter((d) => d >= g.from && d <= g.to && (!P.comp || P.comp[d])), b = base(() => true, ds.length ? {...per, days: ds, w: ds.length === 1 ? 1 : nbSum(ds, (d) => cqDayWt(L, d))} : per);
    push({kind: 'compressor', key: `compressor|${g.from}`, lv: 'floor', name: 'The compressor', from: g.from, to: g.to, sav: {...nbSav(savRule({rs: g.rs / g.days, pk: null}, {...b, own: null})), whole: true}, say: 'the compressor uses more for the same air since a day, and is not back; no cause is known without an event',
      figs: {more: {v: g.kwh / g.days, unit: 'kWh a day', dp: 0, name: 'More than before it rose', side: 'cost', good: -1}, pct: {v: g.pct, unit: '%', dp: 1, name: 'More for the same air', side: 'cost', good: -1}}, ask: [{fig: 'comp_rise', lv: 'floor', stat: 'total', from: g.from, to: g.to}, nbVal('comp_base', 'floor', {from: g.from, to: g.to})], link: {place: 'cfm-air', view: 'Compressor power'}}); }
  return out.sort(nbRs);
}

// ================================================================ 4. The patterns: what no single figure's own move says
const NB_SHIFT = 1.25;       // one shift this many times the other, on two days in three
const NB_SIDE = 0.03;        // each side of a gain cancelled by a loss is at least this part of the floor's own figure
const NB_NET = 0.25;         // and what is left of them at most this part of the smaller side
const NB_TOP = 0.4;          // and one name carries this part of its side or more: many small ups and downs are every day's noise
const NB_WEEKS = 4;          // weekly blocks a slow drift is read over
const nbSum = (A, f = (x) => x) => A.reduce((a, x) => a + (f(x) || 0), 0);
const nbFig = (P, fig, lv, W) => bcFig(P, fig, lv, W.from, W.to).v;
// What a move is measured against: the figure as it was; a profit against the realisation it is a part of, since a profit near nil makes any move look large (its change is told in rupees, never in %)
const NB_OF = {profit: 'real', profit_ld: 'real_ld', profit_fp: 'real_fp'};
// An amount a day of a quality, a loom or a width over a window is over the days it ran: two windows are only set against each other when it ran on every day of both (a rate, and the floor's own amounts, always are)
const nbEvery = (P, fig, lv, ...W) => lv === 'floor' || (bcFigDef(P, fig) || {}).agg !== 'mean' || W.every((w) => { const x = bcFig(P, fig, lv, w.from, w.to); return x.of == null || x.n >= x.of; });
// A day with one shift shut is half a day (the settled rule: no amount, and no cost spread over a day's picks, is compared on it). Windows of the same length are set against each other only when each holds as many such
// days; the day against the 7 before only when it is whole, and, for the money, whose average counts whole days, when they are too
const nbShutN = (P, W) => new Set((P.shut || []).map((x) => x.day).filter((d) => d >= W.from && d <= W.to)).size, nbEven = (P, fig, ...W) => !bcHalf(P, fig) || W.every((w) => nbShutN(P, w) === nbShutN(P, W[0]));
const nbWhole = (P, fig) => !bcHalf(P, fig) || (!bcIsShut(P, P.day) && (bcFigDef(P, fig).side === 'loom' || !P.before7 || !nbShutN(P, P.before7)));
const nbBase = (P, fig, lv, W, was) => Math.abs(NB_OF[fig] ? nbFig(P, NB_OF[fig], lv, W) || 0 : was || 0), nbPct = (fig) => BC_FIGS[fig].unit === '%' || NB_OF[fig] ? 'change' : 'pct_change';
const nbRan = (P, lv) => lv === 'floor' || lv.startsWith('w|') || (bcFig(P, 'picks', lv, P.day, P.day).v || 0) > 0;   // a quality or a loom that did not run on the day is no news of this kind
const nbRsFig = (v, name) => ({v, unit: '₹ a day', dp: 0, name, side: 'money'});
const nbInt = (v, unit, name, x = {}) => ({v, unit: v === 1 ? unit.replace(/s$/, '') : unit, dp: 0, name, ...x});   // '1 loom', '2 looms'; x: {fixed: true} for the length of a window, which no entry can move
// It ran on the day and the figure is missing: a reading, a price or a costing that is not in. A gap, never a 0 (a loom that ran and took no air has no CFM reading: the files write a 0)
const nbNoFig = (fig, v) => !bcOk(v) || (fig === 'air_cfm' && !(v > 0)), nbHole = (P, fig, lv, d) => nbNoFig(fig, bcFig(P, fig, lv, d, d).v) && (bcFig(P, 'picks', lv, d, d).v || 0) > 0;
// The days a figure's average is over (bcAvg7): the loom side's, or the costed ones
const nbDaysOf = (P, fig, W) => (bcFigDef(P, fig).side === 'loom' ? P.days : Object.keys(P.cost || {}).sort()).filter((d) => d >= W.from && d <= W.to);
// What a figure moved against the 7 plant days before. of: the level whose move is told in parts: a level that did not run on the day is then the whole of its average gone (off), one that ran on none of the
// days before is all new (on). A day it ran with no figure is in no average, and the day itself without one has no move at all
// Q: the pack the level is read from, when it is a part of it (nbOnly: a loom on one quality); the days are always P's
function nbMove(P, fig, lv, of = null, Q = P) {
  const a = bcFig(Q, fig, lv, P.day, P.day).v; if (!of) { const b = bcAvg7(P, fig, lv, P.day).v; return bcOk(a) && bcOk(b) ? {v: a, b, d: a - b, off: false, on: false} : null; }
  if (nbHole(Q, fig, lv, P.day)) return null; const D = P.before7 ? nbDaysOf(P, fig, P.before7) : [], gap = D.filter((d) => nbHole(Q, fig, lv, d)), b = gap.length || Q !== P ? nbAvgLess(P, fig, lv, of, D, gap, Q) : bcAvg7(P, fig, lv, P.day, of).v;
  if (!bcOk(b) && gap.length) return null; return bcOk(a) || bcOk(b) ? {v: a || 0, b: b || 0, d: (a || 0) - (b || 0), off: !bcOk(a), on: !bcOk(b)} : null;
}
// bcAvg7 without the days it ran and has no figure for
function nbAvgLess(P, fig, lv, of, D, gap, Q = P) {
  const F = bcFigDef(P, fig), half = F.side === 'loom' && F.agg === 'mean' && !BC_WHOLE.includes(fig), wt = (d) => half && bcIsShut(P, d) ? 0.5 : 1, at = (X, l, d) => bcFig(X, fig, l, d, d).v;
  return priorMean(D.filter((d) => !gap.includes(d)).map((d) => [bcOk(at(Q, lv, d)) ? at(Q, lv, d) : bcOk(at(P, of, d)) ? 0 : null, wt(d)]), wt(P.day)).v;
}
// The pack with one quality's loom-days alone, from a day on: there a loom's figures are its part of that quality's, so the looms add up to the quality on a day a loom changed cloth too
function nbOnly(P, L, q, from) {
  const X = {days: P.days}, R = (P.plant_figs || []).filter((x) => x.d >= from && nbQ(x.w, x.q) === q), pf = {}; bcLoomParts(X, L, {}, (L.loomdays || []).filter((x) => x.date >= from && x.date <= P.day && nbQ(x.width, x.hg) === q), []);
  for (const x of R) { const D = pf['l|' + x.l] || (pf['l|' + x.l] = {}), o = D[x.d] || (D[x.d] = {fp: 0, n: 0}); o.fp += x.fp; if (!(X.parts['l|' + x.l] || {})[x.d]) o.n = 1; }
  return Object.assign({}, P, {parts: X.parts, pf, money: P.money && Object.assign({}, P.money, {rows: P.money.rows.filter(bcLvRow(q))})});
}
// The part of a level's picks its money is known for, over these days: 1 = all of them (a loom with no CFM reading, or no price, is in its picks and not in its money)
function nbShare(P, fig, lv, days) {
  let a = 0, b = 0; for (const d of days) { const x = bcFig(P, fig, lv, d, d), c = bcFig(P, 'coverage', lv, d, d).w; if (!(c > 0)) continue; a += bcOk(x.v) ? (bcOk(x.w) ? x.w : c) : 0; b += c; } return b > 0 ? Math.min(1, a / b) : 1;
}
const nbVs = (P, fig, lv, stat = 'change') => ({fig, lv, stat, from: P.day, to: P.day, vs: {from: P.before7.from, to: P.before7.to}});
// ---- (b) Looms moved to or off a quality over 7, 14 or 30 plant days (the longest move of them), against what a loom earns on it: worth = the looms moved × (what it earns − what the unit's average loom earns)
function nbMix(P) {
  if (bcIsShut(P, P.day)) return [];   // a loom that would have run in the shut shift alone is not counted: looms are counted on whole days
  const i = P.days.indexOf(P.day), W = nbWin(P, Math.min(NB_DAYS, P.days.length)), Q = bcLvOf(P, 'quality'), E = new Map(Q.map((q) => [q, P.money ? bcFig(P, 'earns_ld', q, W.from, W.to) : {v: null}]));
  const K = [...E.values()].filter((e) => bcOk(e.v) && e.w > 0), w = nbSum(K, (e) => e.w), avg = w > 0 ? nbSum(K, (e) => e.v * e.w) / w : null, out = [], at = (q, d) => bcFig(P, 'looms', q, d, d).v || 0;   // a complete day it did not run: no loom, a true 0
  for (const q of Q) {
    const now = at(q, P.day), M = [7, 14, 30].filter((n) => i - n >= 0 && !bcIsShut(P, P.days[i - n])).map((n) => ({n, day: P.days[i - n], was: at(q, P.days[i - n])})).sort((a, b) => Math.abs(now - b.was) - Math.abs(now - a.was) || a.n - b.n)[0]; if (!M || Math.abs(now - M.was) < NB_LOOMS) continue;
    const d = now - M.was, e = E.get(q), gap = bcOk(e.v) && avg != null ? e.v - avg : null, worth = gap == null ? null : d * gap, nm = nbQName(q);
    out.push({kind: 'mix', key: `mix|${q}`, lv: q, name: nbName(P, q), from: M.day, to: P.day, worse: worth == null ? undefined : worth < 0, rs: worth == null ? null : Math.abs(worth), size: Math.abs(d), guessed: e.guessed ? nbNum(e.guessed, 4) : undefined,
      say: `looms moved ${d > 0 ? 'to' : 'off'} ${nm}${gap == null ? '; what it earns cannot be worked out yet' : `, which earns ${gap < 0 ? 'less' : 'more'} than the unit's average loom`}`,
      figs: {was: nbInt(M.was, 'looms', 'Looms on it then'), now: nbInt(now, 'looms', 'Looms on it now'), days: nbInt(M.n, 'plant days', 'Over', {fixed: true}), ...(gap == null ? {} : {gap: {...nbRsFig(gap, 'It earns, against the unit\'s average loom'), unit: '₹ a loom a day', good: 1, signed: true}, worth: {...nbRsFig(worth, 'What the move is worth'), good: 1, signed: true}})},
      ask: [nbVal('looms', q, {from: M.day, to: M.day}), nbVal('looms', q, {from: P.day, to: P.day}), nbVal('earns_ld', q, W)], link: P.money ? {place: 'real-earns', view: 'By quality', hl: {kind: 'hg', key: nm}} : undefined});
  }
  return out;
}
// ---- (d) The same fault on looms that share a weft yarn, a warp yarn or a line, over the 14 days: a loom's breaks graded D or E (over 3 times its quality's benchmark: wfGrades), on NB_LOOMS of the group or
// more, on 60% of it or more, and at twice the rest's share or more. Its days are the grades' own (14 days of the calendar), for the picks lost too. A group that is all one quality says so: its yarn and its cloth cannot be told apart. Beams in a row are their own pattern (a)
function nbShared(P, L) {
  const G = wfGrades(L, P.day), per = nbPerOn(L, pagePer(L, P.day, '30'), (d) => d >= G.from), W = {from: per.days[0] || P.day, to: P.day}, pp = wfPp(P.money ? bcMoneyAt(P, W.from, W.to) : []), last = new Map(), out = [], id = (r) => `${r.l}|${r.w}|${r.hg}`, runs = new Set((P.wjobs || []).flatMap((j) => j.now.map((l) => `${l}|${j.lv}`)));
  for (const x of L.loomdays || []) if (x.date >= G.from && x.date <= P.day && x.run > 0) { const k = `${x.loom}|${x.width}|${x.hg}`, o = last.get(k); if (!o || x.date > o.date) last.set(k, x); }
  for (const cause of ['weft', 'warp']) {
    const lost = new Map(nbLost(P, L, per, cause, pp).map((r) => [id(r), r])), R = G.rows.map((r) => ({l: r.l, w: r.w, hg: r.hg, q: nbQ(r.w, r.hg), x: cause === 'weft' ? (r.ok ? r.x : null) : r.warp.ok ? r.warp.x : null, rec: last.get(id(r))})).filter((r) => bcOk(r.x) && r.rec && !(cause === 'warp' && runs.has(`${r.l}|${r.q}`)));
    const by = new Map(), put = (k, name, lv, r) => { if (!by.has(k)) by.set(k, {k, name, lv, R: []}); by.get(k).R.push(r); };
    for (const r of R) {
      r.bad = 'DE'.includes(wfGrade(r.x)); put(`line|${Math.floor((r.l - 1) / BEAM_LINE) + 1}`, `line ${Math.floor((r.l - 1) / BEAM_LINE) + 1}`, 'floor', r);
      if (cause === 'weft') { const y = wfYarn(L.warp_links, r.rec); if (y.k) put(`weftyarn|${y.k}`, `weft yarn ${y.name || y.k}`, 'floor', r); }
      else { const t = wtOfL(L.warp_links, r.rec, r.rec.date); if (t.yarn_key) put(`warpyarn|${t.yarn_key}`, `warp yarn ${t.yarn_name || t.yarn_key}`, P.levels['wy|' + t.yarn_key] ? 'wy|' + t.yarn_key : 'floor', r); }
    }
    const n = (X, f = () => true) => new Set(X.filter(f).map((r) => r.l)).size;
    for (const g of by.values()) {
      const rest = R.filter((r) => !g.R.includes(r)), b = n(g.R, (r) => r.bad), of = n(g.R), rb = n(rest, (r) => r.bad), ro = n(rest); if (b < NB_LOOMS || b < 0.6 * of || ro < NB_LOOMS || b / of < 2 * rb / ro) continue;
      const bad = g.R.filter((r) => r.bad).sort((x, y) => y.x - x.x || x.l - y.l), V = bad.map((r) => lost.get(id(r))).filter(Boolean), qs = [...new Set(g.R.map((r) => r.q))], all = V.length === bad.length && V.every((v) => bcOk(v.pk)), rs = all && V.every((v) => v.pk === 0 || bcOk(v.rs)) ? nbSum(V, (v) => v.rs) / per.w : null, pk = all ? nbSum(V, (v) => v.pk) / per.w : null, line = g.k.startsWith('line|');
      out.push({kind: 'shared', key: `shared|${cause}|${g.k}`, lv: g.lv, name: g.name, from: W.from, to: W.to, rs, size: pk || 0, looms: bad.map((r) => r.l), names: bad.map((r) => nbLoom(P, r.l)), qualities: qs.map(nbQName),
        say: `${NB_CAUSE[cause].n} are high on most looms ${line ? `of ${g.name}` : `that share ${g.name}`}, and on few of the others${!line && qs.length === 1 ? `; every one of them runs ${nbQName(qs[0])}, so the yarn and the cloth cannot be told apart` : ''}`,
        figs: {bad: nbInt(b, 'looms', `Looms with ${NB_CAUSE[cause].n} graded D or E`), of: nbInt(of, 'looms', 'Looms that share it'), rest_bad: nbInt(rb, 'looms', 'Looms graded D or E among the others'), rest: nbInt(ro, 'looms', 'The other looms'), ...(pk == null ? {} : {lost: {v: pk / 1e5, unit: 'lakh picks a day', dp: 3, name: 'Picks they lose', good: -1}}), ...(rs == null ? {} : {worth: nbRsFig(rs, 'What those picks are worth')}),
          ...Object.fromEntries(bad.slice(0, 3).map((r, i) => { const n = nbLoom(P, r.l); return [`l${i + 1}`, {v: r.x, unit: 'times its benchmark', dp: 1, good: -1, name: `${NB_CAUSE[cause].n[0].toUpperCase()}${NB_CAUSE[cause].n.slice(1)}: ${n}${n.endsWith(`(${r.hg})`) ? '' : ` on ${r.hg}`}`}]; }))},
        due: bad.slice(0, 3).map((r) => nbVal(NB_CAUSE[cause].fig, 'l|' + r.l, W)), link: cause === 'weft' ? {place: 'weft-why', view: line ? 'Line and shift' : 'Weft yarn'} : line ? {place: 'warp-q', view: 'In all'} : {place: 'warp-type', view: 'Warp yarn', from: W.from, to: W.to}});
    }
  }
  return out;
}
// ---- (d, by shift) One shift worse than the other: breaks per machine pick, or minutes stopped, each against what its own mix of qualities would give at the unit's average (the 14 days, both shifts), so a
// shift is never judged on the cloth it runs. NB_SHIFT times the other over the days, and the worse one on two days in three or more
function nbShift(P, L) {
  const S = cqShifts(L), W = nbWin(P, Math.min(NB_DAYS, P.days.length)), C = [], out = []; if (!S.ok || W.days.length < 6) return out;
  for (const x of L.loomdays || []) { if (x.date < W.from || x.date > W.to || !(x.run > 0) || !x.hg || x.hg === 'Unassigned') continue; const I = cqOf(S, x); if (!I) continue;
    for (const s of I.slots) if (!s.box) { const t = (i) => nbSum(s.rows, (r) => r[i]); C.push({d: x.date, sh: s.k.slice(-1), q: `${x.width}|${x.hg}`, p: t(4), run: t(2), stop: Math.max(0, t(3) - (s.beam ? s.parts.other + s.parts.warp : 0)), weft: t(9), warp: t(8)}); } }
  for (const [k, name, up, dn, link] of [['weft', 'weft breaks', (c) => c.weft, (c) => c.p, {place: 'weft-why', view: 'Line and shift'}], ['warp', 'warp breaks', (c) => c.warp, (c) => c.p, {place: 'warp-q', view: 'In all'}], ['stop', 'minutes stopped', (c) => c.stop, (c) => c.run + c.stop, {place: 'act-eff'}]]) {
    const q = new Map(); for (const c of C) { const o = q.get(c.q) || [0, 0]; o[0] += up(c); o[1] += dn(c); q.set(c.q, o); }
    const x = (X) => { const e = nbSum(X, (c) => { const o = q.get(c.q); return o[1] > 0 ? o[0] / o[1] * dn(c) : 0; }); return e > 0 ? nbSum(X, up) / e : null; }, of = (s, d) => x(C.filter((c) => c.sh === s && (!d || c.d === d)));
    const A = of('A'), B = of('B'); if (!(A > 0) || !(B > 0)) continue; const hi = A >= B ? 'A' : 'B', lo = hi === 'A' ? 'B' : 'A', r = Math.max(A, B) / Math.min(A, B), D = W.days.map((d) => [of(hi, d), of(lo, d)]).filter((v) => v.every(bcOk)), n = D.filter((v) => v[0] > v[1]).length;
    if (r < NB_SHIFT || D.length < 6 || n < 2 / 3 * D.length) continue;
    out.push({kind: 'shift', key: `shift|${k}`, lv: 'floor', name: `Shift ${hi}`, shift: hi, from: W.from, to: W.to, rs: null, size: r, say: `${name} are higher in shift ${hi} than in shift ${lo} on most days, on the same mix of qualities`,
      figs: {times: {v: r, unit: `times shift ${lo}'s`, dp: 2, name: `Shift ${hi}'s ${name}`, good: -1}, days: nbInt(n, 'days', `Days shift ${hi} was the worse`), of: nbInt(D.length, 'days', 'Days with both shifts', {fixed: true})}, ask: [nbVal(k === 'stop' ? 'lost_h' : k === 'weft' ? 'weft_rate' : 'warp_rate', 'floor', W)], link});
  }
  return out;
}
// ---- (e) A gain in one place cancelled by a loss in another: the day against the 7 before, and the 14 days against the 14 before. Two readings: by quality (what the same looms made more or less on each: the
// move of the amount a loom × its looms now; looms moved between qualities are a part of their own), and the hours lost by cause. Each side NB_SIDE of the floor's figure or more, and at most NB_NET of the
// smaller one left of the two
// What a quality gave the floor's day, and the looms that gave it, now and then: {v: [now, then], l: [now, then], every}: its amount and its looms over the floor's own days of the two windows (a day it did not run
// is a 0, as it is in the floor's), a loom that changed cloth in the day in the part its picks were of it. null: some of its picks have no money, so its part is not known. few: too few loom-days to be judged.
// every: it ran on all of those days, so its own change is the same figure
function nbPart(P, fig, q, S) {
  const money = fig !== 'picks', W = [S, S.b], all = [...new Set([...P.days, ...Object.keys(P.cost || {})])].sort();   // a day can be priced before its costing is in: it is in the floor's window, and not in the 7-day average
  const D = W.map((w, k) => (S.day && k ? nbDaysOf(P, fig, w) : all.filter((d) => d >= w.from && d <= w.to)).filter((d) => bcOk(bcFig(P, fig, 'floor', d, d).v))); if (D.some((d) => !d.length)) return null;
  if (money && D.some((d) => d.some((x) => nbHole(P, fig, q, x)) || nbShare(P, fig, q, d) < 0.995)) return null; const LD = P.lds || {lv: [], d: {}}, i = LD.lv.indexOf(q);
  const looms = (d) => LD.d[d] ? nbSum(LD.d[d], (r) => i >= 0 && r[2] === i ? r[1] : 0) + (((((P.pf || {})[q] || {})[d]) || {}).n || 0) : bcFig(P, 'looms', q, d, d).v || 0, l = D.map((d) => nbSum(d, looms) / d.length);
  const m = S.day ? nbMove(P, fig, q, 'floor') : null, v = S.day ? (m ? [m.v, m.b] : [0, 0]) : W.map((w, k) => { const x = bcFig(P, fig, q, w.from, w.to); return bcOk(x.v) ? x.v * x.n / D[k].length : 0; });
  return {v, l, few: !(l[0] * D[0].length >= (S.day ? 1 : NB_LOOMS)) || !(l[1] * D[1].length >= NB_LOOMS), every: D.every((d) => d.every((x) => looms(x) > 0))};
}
function nbCancel(P) {
  const out = [], W14 = nbWin(P, NB_DAYS), spans = [...(P.before7 ? [{from: P.day, to: P.day, b: P.before7, day: true}] : []), ...(W14 && W14.b ? [W14] : [])];
  const at = (fig, lv, S) => S.day ? [bcFig(P, fig, lv, S.from, S.to).v, bcAvg7(P, fig, lv, P.day).v] : [nbFig(P, fig, lv, S), nbFig(P, fig, lv, S.b)], ch = (fig, lv, S, stat = 'change') => ({fig, lv, stat, from: S.from, to: S.to, vs: {from: S.b.from, to: S.b.to}});
  const test = (parts, net, base) => { const up = parts.filter((x) => x.d > 0).sort((a, b) => b.d - a.d), dn = parts.filter((x) => x.d < 0).sort((a, b) => a.d - b.d), u = nbSum(up, (x) => x.d), d = -nbSum(dn, (x) => x.d), m = Math.min(u, d); return m > 0 && m >= NB_SIDE * Math.abs(base) && Math.abs(net) <= NB_NET * m && up[0].d >= NB_TOP * u && -dn[0].d >= NB_TOP * d ? {up, dn, u, d} : null; };
  for (const S of spans) {
    for (const [fig, name] of [['picks', 'picks'], ['real', 'realisation'], ['profit', 'profit (loom cost)']]) {
      if ((fig !== 'picks' && !P.money) || !(S.day ? nbWhole(P, fig) : nbEven(P, fig, S, S.b))) continue; const F = BC_FIGS[fig], f = at(fig, 'floor', S); if (!f.every(bcOk) || (fig !== 'picks' && !((bcFig(P, 'coverage', 'floor', S.from, S.to).v || 0) >= 90 && (bcFig(P, 'coverage', 'floor', S.b.from, S.b.to).v || 0) >= 90))) continue;
      const parts = []; let hole = false; for (const q of bcLvOf(P, 'quality')) { const x = nbPart(P, fig, q, S); if (!x) hole = true; else if (!x.few) parts.push({lv: q, n: nbQName(q), every: x.every, d: (x.v[0] / x.l[0] - x.v[1] / x.l[1]) * x.l[0]}); }   // hole: a quality with picks that have no price or no costing is in what is left over, so that says so
      const net = f[0] - f[1], mix = net - nbSum(parts, (x) => x.d); if (Math.abs(mix) > 1e-9) parts.push({lv: null, n: `looms moved between qualities${hole ? ', and qualities whose money is not all known' : ''}`, d: mix});
      const base = fig === 'picks' ? f[1] : at('real', 'floor', S)[1], t = test(parts, net, base); if (!t) continue; const T = [t.up[0], t.dn[0]], money = fig !== 'picks', U = money ? F.unit : 'lakh picks a day';
      out.push({kind: 'cancel', key: `cancel|${fig}|${S.day ? 'day' : NB_DAYS}`, lv: 'floor', name: F.name, from: S.from, to: S.to, vs: {from: S.b.from, to: S.b.to}, rs: money ? Math.min(t.u, t.d) : null, size: Math.min(t.u, t.d) / Math.abs(base), up: t.up.slice(0, 3).map((x) => x.n), down: t.dn.slice(0, 3).map((x) => x.n),
        say: `the unit's ${name} hardly moved, but not because nothing did: some gained and others lost about as much; ${T[0].n} gained the most and ${T[1].n} lost the most`,
        figs: {gain: {v: t.u, unit: U, dp: F.dp, name: 'What some gained', side: F.side, good: 1}, loss: {v: t.d, unit: U, dp: F.dp, name: 'What others lost', side: F.side, good: -1}, top_gain: {v: T[0].d, unit: U, dp: F.dp, name: `The most gained: ${T[0].n}`, side: F.side, good: 1}, top_loss: {v: -T[1].d, unit: U, dp: F.dp, name: `The most lost: ${T[1].n}`, side: F.side, good: -1}},
        ask: [ch(fig, 'floor', S), ...T.filter((x) => x.lv).flatMap((x) => [...(x.every ? [ch(fig, x.lv, S)] : []), ch('erpm_ro', x.lv, S)])], link: {place: fig === 'picks' ? 'act-picks' : 'real-trend', from: S.from, to: S.to}});
    }
    if (!(S.day ? nbWhole(P, 'lost_h') : nbEven(P, 'lost_h', S, S.b))) continue; const lost = at('lost_h', 'floor', S), parts = [['weft_h', 'weft breaks'], ['beam_h', 'beam changes'], ['chg_h', 'quality changes'], ['off_h', 'looms powered down']].map(([h, n]) => ({h, n, v: at(h, 'floor', S)})).filter((x) => x.v.every(bcOk)).map((x) => ({...x, d: x.v[1] - x.v[0]}));
    const t = lost.every(bcOk) ? test(parts, Math.max(Math.abs(lost[1] - lost[0]), Math.abs(nbSum(parts, (x) => x.d))), lost[1]) : null; if (!t || Math.min(t.u, t.d) < 0.1 * lost[1]) continue;
    out.push({kind: 'cancel', key: `cancel|hours|${S.day ? 'day' : NB_DAYS}`, lv: 'floor', name: 'Hours lost', from: S.from, to: S.to, vs: {from: S.b.from, to: S.b.to}, rs: null, size: Math.min(t.u, t.d) / lost[1], up: t.up.map((x) => x.n), down: t.dn.map((x) => x.n), say: `the hours lost hardly moved: fewer in some places and about as many more in others; the most won back is on ${t.up[0].n}, the most lost on ${t.dn[0].n}`,
      figs: {gain: {v: t.u, unit: 'loom-h a day', dp: 1, name: 'Hours won back', good: 1}, loss: {v: t.d, unit: 'loom-h a day', dp: 1, name: 'Hours lost more', good: -1}}, ask: [ch('lost_h', 'floor', S), ch(t.up[0].h, 'floor', S), ch(t.dn[0].h, 'floor', S)], link: {place: 'stops-24', from: S.from, to: S.to}});
  }
  return out;
}
// ---- (f) Slow drifts: NB_WEEKS blocks of 7 plant days, each past the one before in the same direction, and far enough from the first to the last: 2 points of a figure in %, a fifth of a break rate, a
// twentieth of any other. No one step is most of it (a step is a day's news, not a drift). A loom only while it ran one quality throughout
const NB_DRIFT = {floor: ['eff', 'rpm', 'cfm', 'apk', 'warp_rate', 'weft_rate', 'cpp', 'real_fp', 'profit_ld'], quality: ['eff_ro', 'rpm_ro', 'cfm_ro', 'apk_ro', 'warp_ro', 'weft_ro', 'real_fp'], loom: ['eff_ro', 'rpm_ro', 'cfm_ro', 'warp_ro', 'weft_ro']};
function nbDrift(P, L) {
  const D = P.days.slice(-7 * NB_WEEKS), out = [], one = new Map(); if (D.length < 7 * NB_WEEKS) return out;
  const B = [...Array(NB_WEEKS)].map((_, i) => ({from: D[7 * i], to: D[7 * i + 6]})); for (const x of L.loomdays || []) if (x.date >= D[0] && x.date <= P.day && x.run > 0) { const k = 'l|' + x.loom; if (!one.has(k)) one.set(k, new Set()); one.get(k).add(x.hg); }
  for (const kind of ['floor', 'quality', 'loom']) for (const lv of bcLvOf(P, kind)) { if ((kind === 'loom' && (one.get(lv) || new Set()).size !== 1) || !nbRan(P, lv)) continue;
    for (const fig of NB_DRIFT[kind]) {
      const F = bcFigDef(P, fig); if (!F || !P.figs[fig] || (F.side === 'money' && !P.money) || !nbEven(P, fig, ...B)) continue; const V = B.map((b) => bcFig(P, fig, lv, b.from, b.to)); if (!V.every((v) => bcOk(v.v) && v.n >= 4)) continue;
      const g = BC_LD[fig] || fig, G = BC_FIGS[g] || F;   // breaks: the drift is found on the rate and told a loom a day, where that figure drifts too
      const v = V.map((x) => x.v), s = Math.sign(v[NB_WEEKS - 1] - v[0]), st = v.slice(1).map((x, i) => (x - v[i]) * s), tot = Math.abs(v[NB_WEEKS - 1] - v[0]); if (!s || !st.every((x) => x > 0) || Math.max(...st) > 0.6 * tot) continue;
      const need = F.unit === '%' ? 2 : (/^(warp|weft)_/.test(fig) ? 0.2 : 0.05) * nbBase(P, fig, lv, B[0], v[0]); if (!(tot >= need) || !(need > 0)) continue; if (g !== fig) { const t = B.map((b) => bcFig(P, g, lv, b.from, b.to).v); if (!t.every(bcOk) || !t.slice(1).every((x, i) => (x - t[i]) * s > 0)) continue; }
      out.push({kind: 'drift', key: `drift|${fig}|${lv}`, lv, name: nbName(P, lv), fig: g, from: D[0], to: P.day, worse: F.good ? s * F.good < 0 : undefined, rs: null, size: tot / need, rank: ['floor', 'quality', 'loom'].indexOf(kind), say: `${G.name} ${kind === 'floor' ? 'of the unit' : `of ${kind === 'loom' ? nbLoom(P, lv.slice(2)) : nbQName(lv)}`} has ${s > 0 ? 'risen' : 'fallen'} a little every week, ${NB_WEEKS} weeks in a row`,
        figs: {weeks: nbInt(NB_WEEKS, 'weeks', 'Weeks in a row', {fixed: true})}, ask: [...B.map((b) => nbVal(g, lv, b)), {fig: g, lv, stat: nbPct(g), from: B[NB_WEEKS - 1].from, to: B[NB_WEEKS - 1].to, vs: {from: B[0].from, to: B[0].to}}]});
    } }
  out.sort((a, b) => a.rank - b.rank || (b.worse === true) - (a.worse === true) || b.size - a.size); let n = 0; return out.filter((o) => { delete o.rank; return bcLvKind(o.lv) !== 'loom' || ++n <= 5; });
}
// The patterns together. A run of beams and a price that falls short are jobs too: here they only point at the job, which has their figures
function nbPats(P, L) {
  const J = P.nb.jobs.filter((j) => j.kind === 'run' || j.kind === 'price').map((j) => ({kind: j.kind, key: j.key, lv: j.lv, name: j.name, from: j.from, to: j.to, job: j.id, rs: j.rs, size: 0, say: j.say}));
  const X = [...nbMix(P), ...nbShared(P, L), ...nbShift(P, L), ...nbCancel(P)].sort(nbRs), D = nbDrift(P, L).slice(0, NB_OPEN); return [...J, ...X.slice(0, NB_OPEN), ...D];
}

// ================================================================ 5. What moved and why, the bigger picture, did it work, coming up
// ---- What moved, followed down: the floor, the two qualities that carry most of it, each one's three looms, and for a loom what the data holds: the events on it in the last 3 plant days (a beam, a cloth, a warp), the hours it stood more or less
// (a beam, a quality change, weft, powered down), the shift that carries it, a new quality. steps: the levels in order, each with its part (figs) and its why; nothing here says one caused the other.
// nofig: those that ran on the day and have no figure, so their part is not known
const NB_CHAIN = ['picks', 'profit', 'real', 'lost_h', 'weft_h', 'air_cfm'];
const NB_NEAR = 3;                        // the events of this many plant days, the day itself among them, are told with a loom's step
// The shift that carries four fifths of a loom's move in picks (q: on that quality alone), against the average of the same days before
function nbShiftOf(L, loom, T, B, q, n) {   // n: {A, B}: the days before on which each shift was open
  const S = cqShifts(L); if (!S.ok) return null; const X = (L.loomdays || []).filter((x) => +x.loom === loom && x.run > 0 && (!q || nbQ(x.width, x.hg) === q) && (x.date === T || (x.date >= B.from && x.date <= B.to))), p = {A: 0, B: 0}, b = {A: 0, B: 0};
  for (const x of X) { const I = cqOf(S, x); if (!I) return null; for (const s of I.slots) { const v = nbSum(s.rows, (r) => r[4]), k = s.k.slice(-1); if (x.date === T) p[k] += v; else b[k] += v; } }
  if (!(n.A > 0) || !(n.B > 0) || !(b.A + b.B > 0)) return null; const d = {A: p.A - b.A / n.A, B: p.B - b.B / n.B}, t = d.A + d.B, k = Math.abs(d.A) > Math.abs(d.B) ? 'A' : 'B'; return t && d[k] / t >= 0.8 && Math.abs(d[k]) >= 0.1 * (b[k] / n[k] || 1) ? k : null;
}
function nbMoved(P, L) {
  const T = P.day, B = P.before7, out = []; if (!B) return out;
  const on = new Map(), then = new Map(), cloths = new Map(), D7 = P.days.filter((d) => d >= B.from && d <= B.to), open = (s) => D7.filter((d) => !(P.shut || []).some((x) => x.day === d && x.shift === s)).length, days = {A: open('A'), B: open('B')}, only = new Map();   // cloths: every quality a loom ran on those days, Unassigned among them
  const seen = (l, d, w, hg, run) => { const q = nbQ(w, hg), named = hg && hg !== 'Unassigned'; if (d !== T && !(d >= B.from && d <= B.to)) return; if (!cloths.has(l)) cloths.set(l, new Set()); cloths.get(l).add(q); if (!named) return;
    if (d === T) { if (!on.has(l)) on.set(l, new Set()); on.get(l).add(q); } else { if (!then.has(l)) then.set(l, new Map()); const m = then.get(l); m.set(q, (m.get(q) || 0) + run); } };
  // The share of a level's picks that a figure is known for, on the day and on the days before, when it is not all of them: a loom with no price, no costing or no reading is in the picks and not in the figure, so that gap can be part of a move
  const known = (fig, q, money) => { const g = (D) => { if (money) return nbShare(P, fig, q || 'floor', D); const S = new Set(D), has = {air_cfm: (x) => x.cfm > 0, weft_h: (x) => bcOk(x.weft_min)}[fig]; if (!has) return 1; let a = 0, b = 0;
      for (const x of ldAll(L)) if (S.has(x.date) && (x.plant || x.run > 0) && (!q || nbQ(x.width, x.hg) === q)) { b += savPk(x); if (!x.plant && has(x)) a += savPk(x); } return b > 0 ? a / b : 1; },
    o = Object.fromEntries([['day', g([T])], ['before', g(D7)]].filter((x) => x[1] < 0.995).map(([k, v]) => [k, nbNum(v, 3)])); return Object.keys(o).length ? {known: o} : {}; };
  for (const x of L.loomdays || []) if (x.run > 0) seen(+x.loom, x.date, x.width, x.hg, x.run); for (const x of P.plant_figs || []) seen(+x.l, x.d, x.w, x.q, 720 * (x.sh || [0]).length);   // MB2: a loom whose reading is missing wove too
  const was = (l) => { const m = then.get(l); return m ? [...m].sort((a, b) => b[1] - a[1])[0][0] : null; }, ls = [...new Set([...on.keys(), ...then.keys()])];
  const near = P.days.filter((d) => d <= T).slice(-NB_NEAR)[0] || T;   // a beam or a cloth that went on a day or two ago can carry the day's move as well
  const evOf = (lv) => (P.events || []).filter((e) => { const a = e.start || e.date, z = e.end || (e.kind === 'beam fall' ? T : a); return e.lv === lv && a <= T && z >= near; }).map((e) => e.id);   // a beam fall without an end still stands
  for (const fig of NB_CHAIN) {
    const F = bcFigDef(P, fig), hole = new Set(); if (!P.figs[fig] || (F.side === 'money' && !P.money) || !nbWhole(P, fig)) continue; const m = nbMove(P, fig, 'floor'), of = m && nbBase(P, fig, 'floor', B, m.b); if (!of || Math.abs(m.d) / of < 0.01) continue; const s = Math.sign(m.d), figs = {}, steps = [], ask = [nbVs(P, fig, 'floor'), ...(NB_OF[fig] ? [] : [nbVs(P, fig, 'floor', 'pct_change')]), nbVal(fig, 'floor', {from: T, to: T})];
    const own = (k, x, name) => { figs[k] = {v: x.d, unit: F.unit, dp: F.dp, name, side: F.side, good: F.good, signed: true}; }, kids = F.lv.includes('quality') ? bcLvOf(P, 'quality') : []; for (const q of kids) if (nbHole(P, fig, q, T)) hole.add(nbName(P, q));
    const Q = kids.map((q) => ({q, m: nbMove(P, fig, q, 'floor')})).filter((x) => x.m && x.m.d * s > 0).sort((a, b) => (b.m.d - a.m.d) * s).slice(0, 2).filter((x) => Math.abs(x.m.d) >= 0.2 * Math.abs(m.d));
    const same = (lv, m) => { const c = nbClaim(P, nbVs(P, fig, lv)); return !!c && Math.abs(c.value - m.d) <= Math.pow(10, -F.dp); };   // the level's own change is offered beside its part only where the two are one figure (not when it ran on a few of the days, or on two cloths)
    // of: the move they are part of; a loom under a tenth of it carries nothing. q: the quality they are told under: a loom that ran another cloth on these days counts with its loom-days on q alone
    const loomsOf = (keep, pre, n, of, q = null) => {
      const from = (l) => { if (!q || cloths.get(l).size < 2) return P; if (!only.has(q)) only.set(q, nbOnly(P, L, q, B.from)); return only.get(q); }, nm = (l) => { const t = nbLoom(P, l); return !q || t.endsWith(`(${nbQName(q)})`) ? t : `${t} on ${nbQName(q)}`; };
      for (const l of ls) if (keep(l) && P.levels['l|' + l] && nbHole(from(l), fig, 'l|' + l, T)) hole.add(nbLoom(P, l));
      const R = ls.filter(keep).map((l) => ({l, lv: 'l|' + l})).filter((x) => P.levels[x.lv]).map((x) => ({...x, m: nbMove(P, fig, x.lv, 'floor', from(x.l))})).filter((x) => x.m && x.m.d * s > 0).sort((a, b) => (b.m.d - a.m.d) * s || a.l - b.l).slice(0, n).filter((x) => Math.abs(x.m.d) >= 0.1 * Math.abs(of));
      R.forEach((x, i) => {
        const k = `${pre}l${i + 1}`, w = was(x.l), nq = on.get(x.l), ev = evOf(x.lv), H = ['beam_h', 'chg_h', 'off_h', 'weft_h'].filter((h) => h !== fig && P.figs[h]).map((h) => ({h, m: nbMove(P, h, x.lv)})).filter((o) => o.m && Math.abs(o.m.d) >= 1).sort((a, b) => Math.abs(b.m.d) - Math.abs(a.m.d))[0];
        const sh = fig === 'picks' ? nbShiftOf(L, x.l, T, B, q, days) : null; own(k, x.m, `${F.name}, ${nm(x.l)}`); steps.push({lv: x.lv, name: nbLoom(P, x.l), part: k, ...(ev.length ? {events: ev} : {}), ...(H ? {hours: H.h} : {}), ...(x.m.off && !nbRan(P, x.lv) ? {stood: true} : {}), ...(w && nq && !nq.has(w) ? {new_quality: true, before: nbQName(w)} : {}), ...(sh ? {shift: sh} : {})});
        if (H) ask.push(nbVs(P, H.h, x.lv)); if (same(x.lv, x.m)) ask.push(nbVs(P, fig, x.lv));
      });
    };
    Q.forEach((x, i) => { const k = `q${i + 1}`; own(k, x.m, `${F.name}, ${nbQName(x.q)}`); steps.push({lv: x.q, name: nbName(P, x.q), part: k, ...(evOf(x.q).length ? {events: evOf(x.q)} : {}), ...(x.m.off ? {stopped: true} : x.m.on ? {started: true} : {}), ...known(fig, x.q, F.side === 'money')}); if (same(x.q, x.m)) ask.push(nbVs(P, fig, x.q)); ask.push(nbVs(P, 'looms', x.q)); loomsOf((l) => (cloths.get(l) || new Set()).has(x.q), k, 3, x.m.d, x.q); });
    if (!Q.length) loomsOf(() => true, '', 3, m.d); if (!steps.length) continue;
    out.push({kind: 'chain', key: `moved|${fig}`, lv: 'floor', name: F.name, fig, from: T, to: T, vs: {from: B.from, to: B.to}, up: s > 0, worse: F.good ? s * F.good < 0 : undefined, quiet: Math.abs(m.d) / of < 0.02 || undefined, rs: F.unit === '₹ a day' ? Math.abs(m.d) : null, size: Math.abs(m.d) / of, say: `${F.name} ${s > 0 ? 'above' : 'below'} the 7 plant days before, down to the qualities and looms that carry it`, steps, nofig: hole.size ? [...hole] : undefined, ...known(fig, null, F.side === 'money'), figs, ask});
  }
  return out.sort((a, b) => b.size - a.size || (a.key < b.key ? -1 : 1));
}
// ---- The bigger picture: 7, 14 and 30 plant days against as many before them, even when the day itself is quiet (quiet: the day is within 3% of the 7 before, and the longer window is not)
const NB_BIG = [['picks', 'floor'], ['picks', 'width'], ['eff', 'floor'], ['cfm', 'floor'], ['apk', 'floor'], ['weft_ld', 'floor'], ['warp_ld', 'floor'], ['lost_h', 'floor'], ['cpp', 'floor'], ['fold_mtd', 'floor'], ['real', 'floor'], ['profit', 'floor'], ['profit_ld', 'floor'], ['real_fp', 'floor'], ['comp_air', 'floor']];
function nbBig(P) {
  const out = [];
  for (const [fig, kind] of NB_BIG) for (const lv of bcLvOf(P, kind)) {
    const F = bcFigDef(P, fig); if (!P.figs[fig] || F.agg === 'last' || (F.side === 'money' && !P.money)) continue;
    const V = [7, 14, 30].map((n) => nbWin(P, n)).filter((W) => W && W.b && nbEvery(P, fig, lv, W, W.b) && nbEven(P, fig, W, W.b)).map((W) => ({W, a: nbFig(P, fig, lv, W), b: nbFig(P, fig, lv, W.b)})).filter((x) => bcOk(x.a) && bcOk(x.b)).map((x) => ({...x, of: nbBase(P, fig, lv, x.W.b, x.b)})).filter((x) => x.of > 0), rel = (x) => F.unit === '%' ? Math.abs(x.a - x.b) / 100 * 3 : Math.abs(x.a - x.b) / x.of, top = [...V].sort((x, y) => rel(y) - rel(x))[0];   // a point of a % counts as 3% of an amount
    if (!top || rel(top) < 0.03) continue; const s = Math.sign(top.a - top.b), m = P.before7 && nbWhole(P, fig) ? nbMove(P, fig, lv) : null, quiet = !!m && (F.unit === '%' ? Math.abs(m.d) < 1 : Math.abs(m.d) < 0.03 * nbBase(P, fig, lv, P.before7, m.b)), tot = F.add && !F.notot;
    out.push({kind: 'big', key: `big|${fig}|${lv}`, lv, name: kind === 'floor' ? F.name : `${F.name}, ${bcLvName(lv)}`, fig, from: top.W.from, to: P.day, vs: {from: top.W.b.from, to: top.W.b.to}, worse: F.good ? s * F.good < 0 : undefined, quiet: quiet || undefined, rs: F.unit === '₹ a day' ? Math.abs(top.a - top.b) : null, size: rel(top),
      say: `${F.name}${kind === 'floor' ? '' : ` of the ${bcLvName(lv)}`} over the last weeks against the weeks before${quiet ? ': nothing to see on the day itself' : ''}`, figs: {days: nbInt(top.W.n, 'plant days', 'The window that moved most', {fixed: true})},
      ask: [...V.flatMap(({W}) => [nbVal(fig, lv, W), {fig, lv, stat: nbPct(fig), from: W.from, to: W.to, vs: {from: W.b.from, to: W.b.to}}]), ...(tot ? [{fig, lv, stat: 'total', from: top.W.from, to: P.day}, {fig, lv, stat: 'total', from: top.W.b.from, to: top.W.b.to}] : [])]});
  }
  return out.sort((a, b) => b.size - a.size || (a.key < b.key ? -1 : 1));
}
// ---- Did it work: the jobs ticked done whose 7 plant days after are over within the last 7 (tickEffect: the loom against itself), and what an earlier brief told of a loom or a quality 7 to 9 plant days ago,
// its 7 days before against its 7 after. inp.told: [{day, title, claims: [{fig, lv}]}], the last 14 days' briefs
function nbWorked(P, L, inp) {
  const out = [], D = plantDaysOf(L.complete_days, (inp.costing || {}).days).filter((d) => d <= P.day), end = new Set(D.slice(-7)), rel = (a, b) => b ? (a - b) / Math.abs(b) : 0;
  for (const t of ticksDone(inp.ticks)) {
    const E = tickEffect(L, t, D); if (E.state !== 'ok' || !end.has(E.after[E.after.length - 1])) continue; const f = tickFor(t), lvs = E.rows.map((r) => 'l|' + r.loom).filter((lv) => P.levels[lv]), wB = {from: E.before[0], to: E.before[E.before.length - 1]}, wA = {from: E.after[0], to: E.after[E.after.length - 1]}; if (!lvs.length) continue;
    const kind = f.air && !f.picks ? 'air' : f.press && !f.picks ? 'press' : 'picks', b = kind === 'air' ? E.b.cfm : kind === 'press' ? E.b.main : E.b.pk, a = kind === 'air' ? E.a.cfm : kind === 'press' ? E.a.main : E.a.pk; if (!bcOk(a) || !bcOk(b)) continue; const d = kind === 'picks' ? E.d : a - b, good = kind === 'picks' ? 1 : -1, u = {air: ['CFM', 1, 'Air'], press: ['kgf/cm²', 2, 'Main pressure'], picks: ['picks a loom a day', 0, 'Picks']}[kind];
    const own = [f.kinds.includes('Warp breaks') ? 'warp_ro' : null, f.kinds.includes('Speed') ? 'rpm_ro' : null, f.air ? 'cfm_ro' : null, f.kinds.includes('Efficiency') || !f.kinds.length ? 'eff_ro' : null].filter(Boolean);
    out.push({kind: 'tick', key: `tick|${t.id}`, lv: lvs[0], name: lvs.length === 1 ? P.levels[lvs[0]].name : `${nbQName(nbQ('', t.quality))}, looms ${nbList(E.rows.map((r) => String(r.loom)))}`, job: undefined, ticked: t.t, looms: E.rows.map((r) => r.loom), left: E.left.length ? E.left : undefined, from: wA.from, to: wA.to, vs: wB, better: d * good > 0 && Math.abs(rel(a, b)) >= 0.01, size: Math.abs(rel(a, b)),
      say: `a job ticked done, its loom against itself, the 7 plant days before the tick and the 7 after: ${Math.abs(rel(a, b)) < 0.01 ? 'no clear change' : d * good > 0 ? 'better since' : 'not better since'}`, figs: {before: {v: b, unit: u[0], dp: u[1], name: `${u[2]} before`}, after: {v: a, unit: u[0], dp: u[1], name: `${u[2]} after`, good}, ...(kind === 'picks' ? {more: {v: d, unit: 'picks a day', dp: 0, name: 'Picks more, its looms together', good: 1, signed: true}} : {})},
      ask: lvs.slice(0, 2).flatMap((lv) => own.slice(0, 2).flatMap((fig) => [nbVal(fig, lv, wB), nbVal(fig, lv, wA)])), link: {place: 'prio'}});
  }
  const seen = new Set(), i = P.days.indexOf(P.day);
  for (const b of inp.told || []) {
    const j = P.days.indexOf(b.day); if (j < 7 || i - j < 7 || i - j > 9) continue; const wB = {from: P.days[j - 7], to: P.days[j - 1]}, wA = {from: P.days[j + 1], to: P.days[j + 7]};
    for (const f of b.findings || []) { const c = (f.claims || []).find((x) => x && ['loom', 'quality'].includes(bcLvKind(String(x.lv || ''))) && P.levels[x.lv] && bcFigDef(P, BC_RO[x.fig] || x.fig)); if (!c) continue; const f0 = BC_RO[c.fig] || c.fig, fig = BC_LD[f0] || f0, F = bcFigDef(P, fig), k = `${fig}|${c.lv}`; if (F.nb || !F.good || seen.has(k) || !F.lv.includes(bcLvKind(c.lv))) continue; seen.add(k);
      const v = nbFig(P, fig, c.lv, wA), u = nbFig(P, fig, c.lv, wB); if (!bcOk(v) || !bcOk(u) || !nbEvery(P, fig, c.lv, wA, wB) || !nbEven(P, fig, wA, wB) || !(Math.abs(v - u) >= 0.05 * nbBase(P, fig, c.lv, wB, u)) || v === u) continue;
      // MB7 part C: an amount a day of a quality (breaks, picks, rupees) moves with the looms on it: where they moved by a tenth or more it is neither better nor worse, and says so with the two counts
      const amt = bcLvKind(c.lv) === 'quality' && (F.add || (/ a day$/.test(F.unit || '') && !/a loom a day$/.test(F.unit))), lb = amt ? nbFig(P, 'looms', c.lv, wB) : null, la = amt ? nbFig(P, 'looms', c.lv, wA) : null, mv = bcOk(lb) && bcOk(la) && Math.abs(la - lb) >= 0.1 * Math.max(lb, 1) - 1e-9, good = (v - u) * F.good > 0;
      out.push({kind: 'told', key: `told|${b.day}|${k}`, lv: c.lv, name: nbName(P, c.lv), told: b.day, title: f.title, from: wA.from, to: wA.to, vs: wB, better: mv ? undefined : good, size: Math.abs(v - u) / (nbBase(P, fig, c.lv, wB, u) || 1),
        say: mv ? `the brief of that day told this one: the 7 plant days before it and the 7 after differ, and it ran on ${la < lb ? 'fewer' : 'more'} looms after, so the amount moved with the looms: say that, never better or worse; what was done about it is not in the data` : `the brief of that day told this one: the 7 plant days before it and the 7 after are ${good ? 'better' : 'worse'}; what was done about it is not in the data`,
        figs: {}, ask: [nbVal(fig, c.lv, wB), nbVal(fig, c.lv, wA), {fig, lv: c.lv, stat: 'change', from: wA.from, to: wA.to, vs: wB}, ...(mv ? [nbVal('looms', c.lv, wB), nbVal('looms', c.lv, wA)] : [])]}); }
  }
  return out.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'tick' ? -1 : 1) || b.size - a.size || (a.key < b.key ? -1 : 1));
}
// ---- Coming up, in the next NB_AHEAD days: the beams due by day, and a trend about to cross a line (least squares over the last 14 plant days, twice its own error or more; the line between where it stands and
// where it will be). A trend is what the last days did, never a forecast
const NB_AHEAD = 3;
function nbSoon(P, L) {
  const out = [], T = P.day, dd = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5), D = P.days.slice(-NB_DAYS), W = {from: D[0], to: T};
  for (const x of ((P.beams || {}).due || []).filter((x) => { const n = dd(T, x.day); return n >= 0 && n <= NB_AHEAD && (x.looms || []).length; })) {
    const l = x.looms.map((y) => +(y && y.loom != null ? y.loom : y)); out.push({kind: 'beams', key: `due|${x.day}`, lv: 'floor', name: 'Beams due', due: x.day, looms: l, names: l.map((y) => nbLoom(P, y)), heavy: x.heavy || undefined, from: T, to: T, size: l.length, say: `beams that will run out on ${dfmt(x.day)}`, figs: {n: nbInt(l.length, 'beams', 'Beams due that day')}, ask: [], link: {place: 'gating', hl: {kind: 'day', key: x.day}}});
  }
  const cross = (fig, lv, line, what) => {
    const F = bcFigDef(P, fig); if (!F || (F.side === 'money' && !P.money) || !F.lv.includes(bcLvKind(lv)) || !nbRan(P, lv) || (bcHalf(P, fig) && nbShutN(P, W))) return; const pts = bcDaily(P, fig, lv, W.from, W.to).filter((x) => bcOk(x[1])), s = bcSlope(pts); if (!s || pts.length < 7 || !(Math.abs(s.t) >= 2) || pts[pts.length - 1][0] !== T || !((line - pts[pts.length - 1][1]) * s.b > 0)) return;   // the day itself is still on this side of the line
    const t = (d) => dd(pts[0][0], d), n = pts.length, at = nbSum(pts, (x) => x[1]) / n + s.b * (t(T) - nbSum(pts, (x) => t(x[0])) / n), days = (line - at) / s.b; if (!(days > 0 && days <= NB_AHEAD)) return;
    out.push({kind: 'line', key: `line|${fig}|${lv}`, lv, name: nbName(P, lv), fig, from: W.from, to: T, worse: F.good ? s.b * F.good < 0 : undefined, size: 1 / days, say: `at the pace of the last days ${F.name} ${s.b > 0 ? 'rises over' : 'falls under'} ${what} within ${NB_AHEAD} days`,
      figs: {at: {v: at, unit: F.unit, dp: F.dp, name: 'Where its trend stands', side: F.side}, line: {v: line, unit: F.unit, dp: F.dp, name: what[0].toUpperCase() + what.slice(1), side: F.side}, days: {v: days, unit: 'days', dp: 1, name: 'Days to the line at this pace'}}, ask: [nbVal(fig, lv, {from: T, to: T}), {fig, lv, stat: 'slope', from: W.from, to: T}]});
  };
  cross('over_be', 'floor', 0, 'break-even'); cross('profit', 'floor', 0, 'nil'); cross('eff', 'floor', EFF_BAD(), 'the efficiency line');
  for (const q of bcLvOf(P, 'quality')) { cross('eff_ro', q, EFF_BAD(), 'the efficiency line'); cross('weft_x', q, WF_CUT[2], 'the line of grade D'); if (P.money) cross('profit_ld', q, 0, 'nil'); }
  for (const l of bcLvOf(P, 'loom')) cross('weft_x', l, WF_CUT[2], 'the line of grade D');
  return out.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'beams' ? -1 : 1) || (a.kind === 'beams' ? (a.due < b.due ? -1 : 1) : (b.worse === true) - (a.worse === true) || b.size - a.size || (a.key < b.key ? -1 : 1)));
}
// ---- One deep look a day: the questions open to it. done: those told in the last NB_DAYS plant days (inp.deep: [{day, topic, rs, size}]), each held until its size has moved a quarter or more (NB_AGAIN)
const NB_AGAIN = 0.25;   // a deep look comes back inside its days only when its size has moved by this share
const nbSize = (o) => ({rs: nbNum(o.rs, 2), size: nbNum(o.size || 0, 4)});
// Did its size move by NB_AGAIN? Like with like: rupees where both have them, else its own measure (picks, looms, a share); a price that came or went is no move
const nbMovedOn = (a, b) => { const k = bcOk(a.rs) && bcOk(b.rs) ? 'rs' : 'size', x = a[k], y = b[k]; return bcOk(x) && bcOk(y) && (y ? Math.abs(x / y - 1) >= NB_AGAIN : x > 0); };
// The item a topic is on: a pattern that only points at a job (a run of beams, a price) has the job's key and none of its size
const nbTopic = (P, topic) => [...nbItems(P).values()].find((x) => x.key === topic && !x.job);
function nbDeepWhy(P, topic) {
  const o = nbTopic(P, topic); if (!o) return `no topic "${topic}": use the key of an item of the pack's jobs, patterns, moves or bigger picture`; if (/^[sw]/.test(o.id)) return 'a deep look is on a job, a pattern, a move or the bigger picture';
  const d = P.nb.deep.done.find((x) => x.topic === topic); return d && !nbMovedOn(nbSize(o), d) ? `"${topic}" was the deep look of ${d.day} and its size has not moved by a quarter since` : '';
}
function nbDeep(P, inp) {
  const from = P.days.slice(-NB_DAYS - 1)[0] || P.day, by = new Map(); for (const x of inp.deep || []) if (x.topic && x.day >= from && x.day < P.day && (!by.has(x.topic) || by.get(x.topic).day < x.day)) by.set(x.topic, {day: x.day, topic: String(x.topic), rs: bcOk(x.rs) ? x.rs : null, size: bcOk(x.size) ? x.size : null});
  P.nb.deep = {done: [...by.values()], open: []}; const N = P.nb, all = [...N.jobs, ...N.pats.filter((p) => !p.job), ...N.big, ...N.moved];
  P.nb.deep.open = all.filter((o) => !nbDeepWhy(P, o.key)).slice(0, 40).map((o) => ({id: o.id, topic: o.key})); return P.nb.deep;
}

// ================================================================ 6. The pack's part
const nbNone = () => ({v: 1, win: NB_DAYS, jobs: [], pats: [], moved: [], big: [], worked: [], soon: [], deep: {done: [], open: []}});
// An error in this part never costs the live brief its pack: it is kept in failed (the pack's own line in the log says it), and no brief of the new shape passes on it
function nbPack(P, inp) {
  if (!P.day || !P.days.length || !P.days.includes(P.day)) return;
  try { nbWork(P, inp); } catch (e) { P.nb = {...nbNone(), failed: String((e && e.message) || e)}; } NB_IDX.delete(P.nb); return P.nb;
}
function nbWork(P, inp) {
  const L = inp.loom || {}; P.nb = nbNone();
  nbPut(P, 'jobs', 'j', nbKeep(nbJobs(P, L)), NB_OPEN + NB_UNPR); nbPut(P, 'pats', 'p', nbPats(P, L), 3 * NB_OPEN); nbPut(P, 'moved', 'm', nbMoved(P, L)); nbPut(P, 'big', 'b', nbBig(P)); nbPut(P, 'worked', 'w', nbWorked(P, L, inp)); nbPut(P, 'soon', 's', nbSoon(P, L)); nbDeep(P, inp);
  // MB7b: each quality's benchmark RPM, for the line a speed chart is read against (bcEvidence, brChart); a quality with none has no line
  const bm = {}; for (const b of L.benchmarks || []) { const lv = nbQ(b.width, b.hg); if (P.levels[lv] && bcOk(b.rpm) && b.rpm > 0) bm[lv] = b.rpm; } if (Object.keys(bm).length) P.nb.bench = bm;
}

// ================================================================ 7. The shape and its check
// {shape: 2, day, version, basis, model, written_at, bottom (the day in short), sections: [{kind, heading, findings: [{id, title, text, claims, links, chart, doubt, job (todo), item (worked, soon), topic (deep)}]}],
//  also, lines: {tab: one line}, claims}. Stored beside it by code (nbStore's extra): saves, deep and, MB7 part C, doubts: [{name, what, more, next, findings: [ids]}]. Every rule of today's check holds (bcCheck, with NB_LIM's sizes); on top: the sections, the jobs in rupee order with their savings, the deep look, one line a page,
// each unit said once and no comparison that did not change. The saving of a job is the token {j3}: code prints it in the savings rule's words, so no writer can put them in another order
const NB_JOB = /\{(j\d+)\}/g, NB_TOK = /\{(c\w+)\}/g;
const nbStr = (x) => typeof x === 'string' ? x : '';
// The unit a claim prints, as brClaim prints it: '' for one it has none of; and the claim's words cut in two, the amount and the unit
const nbEv = (P, c) => { const F = bcFigDef(P, c.fig) || {}; return {unit: F.unit || '', dp: bcOk(F.dp) ? F.dp : 2, signed: F.signed, ...bcClaimE(P, c)}; };
// MB7 part C: a claim as the new brief prints it. A change in a figure that is itself a % is in points ("−4.3 points", never "−4.3%", which reads as a share of it); one of a thing is said in the singular ("1 loom")
const NB_ONE = {looms: 'loom', beams: 'beam', days: 'day', weeks: 'week', 'plant days': 'plant day', qualities: 'quality', times: 'time'};
function nbSay(c, ev) {
  if (!c) return '—'; const u = String((ev && ev.unit) || '').split(' (')[0], dp = ev && bcOk(ev.dp) ? ev.dp : 2, diff = ['change', 'mix', 'rate'].includes(c.stat) || (c.stat === 'value' && ev && ev.signed);
  const pc = u.startsWith('%'), t = pc && bcOk(c.value) && diff ? brNum(c.value, 'points', dp, true) : pc && c.stat === 'slope' ? brClaim(c, ev).replace(/% a day$/, ' points a day') : brClaim(c, ev);   // any figure in % ("% of the price now" too): its change is in points
  return t.replace(/^([+−±]?1) (plant days|looms|beams|days|weeks|qualities|times)(?= |$)/, (m, n, w) => `${n} ${NB_ONE[w]}`);
}
// The words a signed change may follow with no sign of its own: "up 72.2", never "up +72.2" (the word gives the direction; where the two disagree the check refuses the sentence, and the sign stays)
const NB_DIR_UP = /\b(up|rose|rises|risen|higher|gained|grew|climbed|increased|a rise of|a gain of)(\s+by)?\s*$/i, NB_DIR_DN = /\b((?<!powered )down|fell|falls|fallen|lower|dropped|slipped|decreased|shrank|a fall of|a drop of)(\s+by)?\s*$/i;
const nbSigned = (c, ev) => ['change', 'pct_change', 'mix', 'rate', 'slope'].includes(c.stat) || !!(ev && ev.signed);
// A long unit in rupees ("for the month at this pace", "a loom a day") said once in a sentence: the amount and what follows it
const nbRsCut = (t) => /^([+−±]?₹[\d,]+)( \D.*)$/.exec(t);
function nbCut(c, ev) { const t = nbSay(c, ev), b = ev ? bcBrkTxt(ev.nb, ev.rate) : '', s = b && t.endsWith(b) ? t.slice(0, -b.length) : t, m = /^([+−±]?₹?[\d,.]+)(%| \D.*)?$/.exec(s), n = s === t ? '' : b; return m && !t.includes('₹') ? [m[1], m[2] || '', n] : [s, '', n]; }   // the third: a break rate's number of breaks, which every figure keeps
// ---- A sentence with its figures printed: [{t: text} | {c: the claim's id, t: what it prints} | {j: the job's id, t}]. A unit is said once: of two figures joined by an arrow, "to", "and", "or" or "against", only
// the last carries it ("17.31 → 16.90 paise"). saves: {j1: words}, stored with the brief
function nbParts(text, claims, ev, saves) {
  const S = nbStr(text).split(/(\{c\w+\}|\{j\d+\}|\{e\d+\})/).filter((x) => x && !/^\{e\d+\}$/.test(x)), out = [], id = (x) => (/^\{(c\w+)\}$/.exec(x || '') || [])[1], cut = (i) => { const c = claims[id(S[i])]; return c ? nbCut(c, ev[id(S[i])]) : null; };
  S.forEach((x, i) => {
    const j = /^\{(j\d+)\}$/.exec(x); if (j) { out.push({j: j[1], t: (saves || {})[j[1]] || '—'}); return; } if (!id(x)) { out.push({t: x}); return; }
    const a = cut(i), b = id(S[i + 2]) && /^\s*(→|to|and|or|against)\s*$/.test(S[i + 1]) ? cut(i + 2) : null, one = (u) => { const w = u.trim(); return Object.keys(NB_ONE).find((k) => NB_ONE[k] === w) || w; }; let t = !a ? '—' : b && a[1] && one(a[1]) === one(b[1]) ? a[0] + a[2] : a.join('');   // 'from 1 to 3 looms'
    const c = claims[id(x)], e = ev[id(x)], before = i && !id(S[i - 1]) && !/^\{/.test(S[i - 1]) ? S[i - 1] : '';
    if (c && nbSigned(c, e) && bcOk(c.value) && ((t[0] === '+' && NB_DIR_UP.test(before)) || (t[0] === '−' && NB_DIR_DN.test(before)))) t = t.slice(1);
    const r = c ? nbRsCut(t) : null; if (r && r[2].trim().split(/\s+/).length >= 3) for (let k = i + 1; k < S.length; k++) { if (!id(S[k])) { if (/[.;:!?]["'”’)\]]*(\s|$)/.test(S[k])) break; continue; } const y = claims[id(S[k])], z = y ? nbRsCut(nbSay(y, ev[id(S[k])])) : null; if (z && z[2] === r[2]) t = r[1]; break; }   // the next figure of the sentence alone: one in another unit between them keeps both
    out.push({c: id(x), t});
  });
  return out;
}
// What a text says twice, or says of a comparison that did not change
const NB_CAUSEW = /\b(due to(?! (run|be|come|arrive|go|start|end|finish)\b)|caused by|driven by|thanks to|owing to|as a result of|led to|leads to|the (cause|reason) is(?! (not|un|still not)))\b/i;   // "due to run out" and "the cause is not known" name none
function nbTextWhy(P, text, claims, where) {
  const out = [], t = nbStr(text), at = [...t.matchAll(NB_TOK)].filter((m) => claims[m[1]]).map((m) => ({id: m[1], c: claims[m[1]], i: m.index, e: m.index + m[0].length}));
  for (const x of at) {
    const ev = nbEv(P, x.c), [, u] = nbCut(x.c, ev), say = nbSay(x.c, ev), after = t.slice(x.e), w = (u.trim().split(/\s+/)[0] || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (/[₹]\s*$|\brs\.?\s*$/i.test(t.slice(0, x.i)) || (say.startsWith('₹') || say.includes('₹') ? /^\s*(rupees?|rs\b|a loom a day)/i.test(after) : (u && new RegExp(`^\\s*${w}${/\w$/.test(w) ? '\\b' : ''}`, 'i').test(after)) || (/ points\b/.test(u) && /^\s*(%|per ?cent\b)/i.test(after)))) out.push(`${where}: {${x.id}} prints its own unit: say a unit once, so take the one typed beside it out`);
    if (['change', 'pct_change', 'slope', 'mix', 'rate'].includes(x.c.stat) && bcOk(x.c.value) && !(Math.abs(x.c.value) >= 0.5 * Math.pow(10, -bcStatDp(P, x.c)))) out.push(`${where}: {${x.id}} prints as no change: a comparison that did not change is not told; leave it out`);
  }
  // MB7 part C: the other words for a cause are held to the rule of "because": an event, or a share, mix or rate claim, in the same sentence
  for (const s of t.split(/(?<=[.;!?])\s+/)) { const m = NB_CAUSEW.exec(s); if (m && !BC_CAUSE.test(s) && !(/\{e\d+\}/.test(s) || at.some((x) => s.includes(`{${x.id}}`) && (['share', 'mix', 'rate'].includes(x.c.stat) || x.c.who)))) out.push(`${where}: "${m[0]}" names a cause, and needs an event ({e…}) or a share, mix or rate claim in the same sentence; else say "at the same time as" or "goes with"`); }
  if (/\bdata doubt\b/i.test(t)) out.push(`${where}: the page says each data doubt once, by code, from doubt: true: take the words "data doubt" and their sentence out of the text`);
  let i = 0; for (const s of t.split(/(?<=[.;!?])\s+/)) { const a = t.indexOf(s, i), X = at.filter((x) => x.i >= a && x.i < a + s.length && x.c.stat === 'value' && !(bcFigDef(P, x.c.fig) || {}).nb); i = a + s.length;
    X.forEach((x, n) => { const y = X.slice(n + 1).find((y) => y.id !== x.id && y.c.fig === x.c.fig && y.c.lv === x.c.lv && (y.c.from !== x.c.from || y.c.to !== x.c.to) && brClaim(y.c, {...nbEv(P, y.c), nb: null, rate: null}) === brClaim(x.c, {...nbEv(P, x.c), nb: null, rate: null})); if (y) out.push(`${where}: {${x.id}} and {${y.id}} print the same: a comparison that did not change is not told; leave it out`); }); }
  return out;
}
// Why a claim cannot be a finding's chart ('' = it can): a line needs two days with a figure, bars a level that has others beside it (brief_calc.js bcEvidence, brief.js brChart)
function nbChartWhy(P, c, kind) {
  const F = bcFigDef(P, c.fig); if (!F || F.nb) return 'is on an item\'s own figure, which has no days behind it: use one of its plain claims';
  if (kind === 'bars') return bcLvKind(c.lv) === 'floor' || c.since ? 'is in bars, and the unit has no other beside it: use kind "line"' : (bcLvOf(P, bcLvKind(c.lv)) || []).filter((lv) => bcOk(bcFig(P, c.fig, lv, c.from, c.to).v)).length < 2 ? 'is in bars, and no other has this figure over these days: use kind "line"' : '';
  if (kind !== 'line') return ''; const from = c.vs && c.vs.from && c.vs.from < c.from ? c.vs.from : bcAdd(c.from, -7);
  return bcDaily(P, c.fig, c.lv, from, c.to).filter((x) => bcOk(x[1])).length < 2 ? 'is a line, and its figure has fewer than two days to draw: use another claim, or bars' : '';
}
// The items a section must hold when the pack has any: the jobs, the deep look, a ticked job whose days are over, the beams due
const nbMust = (P) => { const N = P.nb || {}; return {todo: (N.jobs || []).length > 0, deep: ((N.deep || {}).open || []).length > 0, worked: (N.worked || []).some((o) => o.kind === 'tick'), soon: (N.soon || []).some((o) => o.kind === 'beams')}; };
function nbCheck(P, B) {
  const why = [], add = (x) => why.push(x), claims = B && B.claims && typeof B.claims === 'object' ? B.claims : {}, J = new Map(((P.nb || {}).jobs || []).map((o) => [o.id, o])), I = nbItems(P), secs = Array.isArray(B.sections) ? B.sections : [], lines = B.lines == null ? {} : B.lines, plain = (t) => typeof t === 'string' ? t.replace(NB_JOB, (m, j) => J.has(j) ? 'its saving' : m) : t;
  if (!P.nb) return {ok: false, why: ['this pack was made before the new brief: it has no patterns and no jobs; write from a newer pack'], claims: {}};
  if (P.nb.failed) return {ok: false, why: [`the new brief's part of this pack could not be worked (${P.nb.failed}): report it, and write no new brief from this pack`], claims: {}};
  if (B.shape !== NB_SHAPE) add(`shape must be ${NB_SHAPE}`); if (typeof lines !== 'object' || Array.isArray(lines)) return {ok: false, why: ['lines must be an object of {tab: one line}'], claims: {}};
  // today's rules on the same brief, its savings read as words, and its lines' figures counted as used
  const same = Object.assign({}, B, {bottom: Array.isArray(B.bottom) ? B.bottom.map(plain) : B.bottom, sections: secs.map((S) => Object.assign({}, S, {findings: (Array.isArray(S.findings) ? S.findings : []).map((f) => Object.assign({}, f, {text: plain(f.text)}))})), also: Array.isArray(B.also) ? B.also : []});
  const r = bcCheck(P, same, false, Object.assign({}, NB_LIM, {used: Object.values(lines).flatMap((t) => [...nbStr(t).matchAll(NB_TOK)].map((m) => m[1]))})); why.push(...r.why);
  // the sections: fixed words, fixed order, each once
  const kinds = secs.map((S) => S && S.kind), order = NB_SEC.map((x) => x[0]), must = nbMust(P);
  secs.forEach((S, i) => { const d = NB_SEC.find((x) => x[0] === S.kind); if (!d) add(`section ${i + 1}: kind must be one of ${order.join(', ')}`); else { if (S.heading !== d[1]) add(`section ${i + 1}: its heading is "${d[1]}"`); if (kinds.indexOf(S.kind) !== i) add(`section ${i + 1}: "${d[1]}" is there twice`); } });
  const at = kinds.map((k) => order.indexOf(k)).filter((x) => x >= 0); if (at.some((x, i) => i && x < at[i - 1])) add(`the sections go in this order: ${NB_SEC.map((x) => x[1]).join(', ')}`);
  for (const [k, on] of Object.entries(must)) if (on && !kinds.includes(k)) add(`"${NB_SEC.find((x) => x[0] === k)[1]}" is missing, and the pack has something for it`);
  const texts = [...(Array.isArray(B.bottom) ? B.bottom : []).map((t, i) => [t, `bottom line ${i + 1}`])], seen = new Set();
  secs.forEach((S, i) => (Array.isArray(S.findings) ? S.findings : []).forEach((f, j) => {
    const w = `section ${i + 1}, finding ${j + 1}`, js = [...nbStr(f.text).matchAll(NB_JOB)].map((m) => m[1]), cs = (Array.isArray(f.claims) ? f.claims : []).map((c) => claims[c]).filter(Boolean); texts.push([f.title, w + ' title'], [f.text, w]);
    if (S.kind !== 'deep' && nbStr(f.text).length > NB_TEXT) add(`${w}: a paragraph of ${NB_TEXT} characters at most (only the deep look runs to ${NB_LIM.text})`);
    if (/\{j\d+\}/.test(nbStr(f.title))) add(`${w} title: a saving goes in the text, not in the title`);
    if (S.kind === 'todo') {
      const o = J.get(f.job), want = (P.nb.jobs[j] || {}).id; if (!want) add(`${w}: the pack has ${J.size} jobs and no more`); else if (f.job !== want) add(`${w}: the jobs are told in the pack's order, the most rupees first, none skipped: this one is job "${want}"`);
      if (o && js.filter((x) => x === f.job).length !== 1) add(`${w}: says its saving once, as {${f.job}}`); if (o && !cs.some((c) => c.lv === o.lv || (o.looms || []).some((l) => c.lv === 'l|' + l))) add(`${w}: none of its figures is on ${o.name || 'the job'} or its looms`);
    } else if (f.job != null) add(`${w}: only a finding of "What to do today" has a job`);
    for (const x of js) if (!J.has(x)) add(`${w}: {${x}} is not a job of the pack`);
    if (S.kind === 'big' && !cs.some((c) => (P.days.indexOf(c.to) - P.days.indexOf(c.from) >= 6 && P.days.includes(c.from) && P.days.includes(c.to)) || (bcFigDef(P, c.fig) || {}).nb)) add(`${w}: the bigger picture needs a figure over 7 plant days or more`);
    // MB7 part C: a small chart inside a finding where a trend or a comparison is the point: every finding of the bigger picture and the deep look that has a figure with days behind it; allowed on any other
    const cw = f.chart && claims[f.chart.claim] ? nbChartWhy(P, claims[f.chart.claim], f.chart.kind) : ''; if (cw) add(`${w}: its chart ${cw}`);
    if ((S.kind === 'big' || S.kind === 'deep') && !f.chart && cs.some((c) => !nbChartWhy(P, c, 'line') || !nbChartWhy(P, c, 'bars'))) add(`${w}: a finding of "${S.heading}" carries a small chart: chart: {claim: one of its own with days behind it, kind: "line" for a trend, "bars" for a quality or a loom against the others}`);
    // and three places where a sentence can say more than its figures: all the looms, better or worse in a title of Did it work, an earlier brief's advice
    if (S.kind === 'todo') { const o = J.get(f.job); if (o && bcOk(o.over) && bcOk(o.of) && o.over < o.of && /\b(all|every)\s+(one\s+)?(of\s+)?(its\s+|the\s+|these\s+)?looms?\b/i.test(nbStr(f.title) + ' ' + nbStr(f.text).replace(NB_JOB, ' '))) add(`${w}: says all its looms, and ${o.over} of the ${o.of} that ran it are worse than the benchmark: say how many`); }
    if (S.kind === 'worked' && I.has(f.item)) { const o = I.get(f.item), tt = nbStr(f.title);
      if (BC_BETTER.test(tt) && !BC_WORSE.test(tt) && o.better !== true) add(`${w} title: says better, and ${o.kind === 'told' && o.better == null ? 'its amount moved with the looms on it' : 'the pack does not'}: say what the figures did`);
      if (BC_WORSE.test(tt) && !BC_BETTER.test(tt) && o.better !== false) add(`${w} title: says worse, and ${o.kind === 'told' && o.better == null ? 'its amount moved with the looms on it' : 'the pack does not'}: say what the figures did`);
      if (o.kind === 'told' && !/not in the data/i.test(nbStr(f.text))) add(`${w}: an earlier brief's finding says "what was done about it is not in the data": the figures moved since, and why is not known`); }
    if (S.kind === 'worked' || S.kind === 'soon') { const p = S.kind === 'worked' ? 'w' : 's'; if (!I.has(f.item) || !String(f.item).startsWith(p)) add(`${w}: item must be one of the pack's (${p}1, ${p}2, …)`); else if (seen.has(f.item)) add(`${w}: ${f.item} is told twice`); seen.add(f.item); }
    if (S.kind === 'deep') { const y = nbDeepWhy(P, f.topic); if (y) add(`${w}: ${y}`); if (j) add(`${w}: one deep look a day`); if (cs.length < 4) add(`${w}: a deep look rests on four figures or more`); } else if (f.topic != null) add(`${w}: only the deep look has a topic`);
  }));
  (Array.isArray(B.also) ? B.also : []).forEach((a, i) => texts.push([(a || {}).text, `Also noted ${i + 1}`]));
  if (/\{j\d+\}/.test(nbStr((Array.isArray(B.bottom) ? B.bottom : [])[0]))) add('the headline holds a saving: the notification carries no money; move it to the next sentence');
  for (const [t, w] of texts) for (const m of nbStr(t).matchAll(NB_JOB)) if (!J.has(m[1]) && !/^section/.test(w)) add(`${w}: {${m[1]}} is not a job of the pack`);
  // one line for each page (the tab briefs' names): one figure at least, no saving
  for (const [k, t] of Object.entries(lines)) { const w = `the line of ${TB_NAME[k] || k}`; if (!TB_TABS.includes(k)) { add(`lines: no tab "${k}"; use ${TB_TABS.join(', ')}`); continue; }
    if (typeof t !== 'string' || !t.trim() || t.length > NB_LINE) { add(`${w}: one line of ${NB_LINE} characters at most`); continue; } if (![...t.matchAll(NB_TOK)].length) add(`${w}: needs a figure`); why.push(...bcTextWhy(P, t, claims, w)); texts.push([t, w]); }
  for (const [t, w] of texts) why.push(...nbTextWhy(P, t, claims, w));
  return {ok: !why.length, why, claims: r.claims};
}
// A job or a pattern left out, in the reader's words for Not covered (after its name; `say` is the writer's): a job in what is wrong, a pattern as it stands
const NB_TOLD = {weft: () => 'weft breaks above its benchmark', warp: () => 'warp breaks above its benchmark', speed: () => 'running slower than its benchmark', air: () => 'more air than its benchmark', gate: () => 'standing for a new beam',
  run: (o) => `beams ${nbList(o.beams)}, numbered in a row, break together`, price: (o) => /Never below/.test(o.say) ? 'its price is under its Never below price' : 'its price is under the price to break even', compressor: () => 'more power for the same air than before it rose'};
const nbTold = (o) => NB_TOLD[o.kind] ? NB_TOLD[o.kind](o) : o.say;
// What is stored beside a brief that passed: as today, and the savings in words (saves), the deep look's topic with its size, and the jobs and patterns it left out
function nbStore(P, B) {
  const ck = nbCheck(P, B); if (!ck.ok) return {check: ck, board: null, evidence: null, not_covered: null, covers: P.covers};
  const F = B.sections.flatMap((S) => S.findings.map((f) => ({...f, kind: S.kind}))), told = new Set(F.flatMap((f) => [f.job, f.item]).filter(Boolean)), topic = (F.find((f) => f.kind === 'deep') || {}).topic, deep = nbTopic(P, topic), J = new Set([B.bottom, F.map((f) => f.text)].flat().flatMap((t) => [...nbStr(t).matchAll(NB_JOB)].map((m) => m[1])));
  // MB7 part C: each data doubt once: the check that tags a finding (the first of its claims that has one, as its tag), with what it questions and the findings it touches, in the brief's order
  const doubts = []; for (const f of F.filter((f) => f.doubt)) for (const d of (f.claims || []).map((c) => B.claims[c] && bcDue(P, B.claims[c])[0]).filter(Boolean)) { let o = doubts.find((x) => x.name === d.name); if (!o) doubts.push(o = {name: d.name, what: String(d.what || ''), ...(d.next ? {next: String(d.next)} : {}), findings: [], seen: [d.what]}); else if (!o.seen.includes(d.what)) { o.seen.push(d.what); o.more = (o.more || 0) + 1; } if (!o.findings.includes(f.id)) o.findings.push(f.id); }   // every check that tags one of its claims, not the first alone
  for (const o of doubts) delete o.seen;   // a check that questions several entries (a day each) is one line: its first, and how many more
  // and in Not covered a figure's name once: its largest line, with the other levels it was found on (the sample listed one name seven times)
  const once = []; for (const x of bcNotCovered(P, B, 40)) { const o = once.find((y) => y.fig === x.fig); if (!o) once.push(x); else if ((o.also || (o.also = [])).length < 4) o.also.push(x.lvname); else o.more = (o.more || 0) + 1; }
  const said = new Set(Object.values(B.claims).map((c) => (/^([pjmbws]\d+)\./.exec(c.fig) || [])[1]).filter(Boolean)), left = [...P.nb.jobs.filter((o) => !told.has(o.id)), ...P.nb.pats.filter((o) => !o.job && !said.has(o.id) && o.key !== topic)].map((o) => ({id: o.id, kind: 'nb', name: nbTold(o), lvname: o.name, rs: bcOk(o.rs) ? o.rs : null, ...(bcOk(o.rs) || !((o.sav || {}).pk > 0) ? {} : {pk: o.sav.pk}), from: o.kind === 'gate' ? o.to : o.from, to: o.to, place: (o.link || {}).place || (o.lv === 'floor' ? 'saving' : 'prio')}));
  return {check: ck, board: bcBoard(P), evidence: bcEvidence(P, B), not_covered: [...[...left.filter((o) => o.rs != null), ...once.slice(0, 8)].sort((a, b) => b.rs - a.rs).slice(0, 12), ...left.filter((o) => o.rs == null).slice(0, 6)], covers: P.covers, extra: {saves: Object.fromEntries(P.nb.jobs.filter((o) => J.has(o.id)).map((o) => [o.id, nbSavTxt(o.sav)])), ...(deep ? {deep: {topic, ...nbSize(deep)}} : {}), doubts}};
}
// The number of findings, as the page's title and the notification say it
const nbCount = (B) => nbSum((B && B.sections) || [], (S) => (S.findings || []).length);
