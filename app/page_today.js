// W2 Looms · app/page_today.js — Today, the page that starts the day (MB chain MB8, Divyam, 25 Dec 2026; app audit changes 10 and 41): how the day was, why, and what to do.
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step). The frame is frame.js's; every name here starts with td.
'use strict';
// ================================================================ 1. The figures
const TD_OWN = ['profit', 'real', 'cost', 'erpm', 'weft', 'warp', 'air'], TD_PLANT = ['picks', 'eff', 'rpm', 'erpm', 'weft', 'warp', 'air'];
const tdMs = () => stMoney() ? TD_OWN : TD_PLANT, tdM = () => tdMs().includes(NPS.pick.today) ? NPS.pick.today : tdMs()[0];
const TD_N = {profit: 'Profit', real: 'Realisation', cost: 'Cost per pick made', picks: 'Picks'}, tdN = (m) => TD_N[m] || NP_MS[m];
const tdPp = (v) => `${pn(v, 2)} paise`, tdBig = (v) => [pn(v, 2), el('small', {text: ' paise'})], tdUp = (m) => m === 'profit' || m === 'real' || npUp(m), tdRsA = (v) => fxMoney(Math.abs(v));   // rupees with the sign in the words beside them
const tdOne = (d) => ({k: '1', T: d, days: [d], w: 1, each: false}), tdDays = (P) => P.days.length > 1 ? P.days : npLast14(P);   // the days drawn: the period's, or the 14 up to its one day
// The folding % the money of the page stands at: the last day, the days drawn beside it and the 7 before it at the date chip's, as the tiles on Realisation and Actions (null); a longer period, or one of
// Dates, at its own days' (fxAllAt), as every card with a period there: a period across two months takes each quality's months weighted by its picks. Its days, its line and its cards all follow it
const tdAt = (P) => P.k === '1' || !P.days.length ? null : P.days;
// The rows of the realisation analysis on these days, both widths; null while the masters load
function tdRows(ds, at) { const A = at ? fxAllAt(at[0], at[at.length - 1]) : (fxAll() || {}).rows; if (!A) return null; const S = new Set(ds); return A.filter((r) => S.has(r.date)); }
// The "guessed" tag (Round GL2) of rupees that rest on a guessed link, from the rows behind them (one quality's where the figure is its own); null when none does
const tdG = (rows) => rows && rows.some((r) => r.guess) ? fxGuessTag(fcSum(rows)) : null, tdGOn = (ds, at) => tdG(tdRows(ds, at)), tdGB = (R, B) => { const b = (B || []).some((r) => r.guess); return (R || []).some((r) => r.guess) ? fxGuessTag(fcSum(R), b ? {next: `The figure before it rests on some too. ${fxGuessNext()}`} : null) : b ? fxGuessTag(fcSum(B), {next: `They are in the figure before it. ${fxGuessNext()}`}) : null; }, tdGQ = (rows) => { const m = new Map(); for (const r of rows || []) { const k = `${r.width}|${r.hg}`; if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return (L) => tdG(L.flatMap((q) => m.get(`${q.w}|${q.hg}`) || [])); };
const tdDayM = (d, at) => npMemo(`td|money|${d}|${at ? at[0] + at[at.length - 1] : ''}`, () => { const R = tdRows([d], at); return R ? {...fcDayMoney(R), fp: fcSum(R).real_fp} : null; });
const tdCost = (ds) => { const S = new Set(ds); return typeof cDays === 'function' && COST ? cDays().filter((x) => S.has(x.date)) : []; };
// One money figure over days → {v, n: the days that have it}: profit = the average of those days (a day's rupees), realisation = Σ rupees ÷ Σ A grade folded picks, cost = Σ rupees ÷ Σ picks made
function tdMoney(m, ds, at) {
  if (!ds || !ds.length) return {v: null, n: 0}; if (m === 'cost') { const C = pageCost(tdCost(ds), fnDay); return C ? {v: C.cpp, n: C.n - C.noc} : {v: null, n: 0}; }
  if (m === 'profit') return fcDaysProfit(ds.map((d) => tdDayM(d, at)));
  const R = tdRows(ds, at); return {v: R ? fcSum(R).real_fp : null, n: ds.filter((d) => ok((tdDayM(d, at) || {}).fp)).length};
}
// The days to set the money figures against: the 7 plant days before one day (as every tile: MB5), else the frame's own
const tdPrior = (P, keep) => { const pr = npPrior(P, keep); return P.k === '1' ? plantBefore(D.latest) : pr ? pr.days : null; };
const tdBefore = (m, P, keep) => { const pr = tdPrior(P, keep); return tdMoney(m, pr, tdAt(P) && pr); };   // at those days' own folding %, as any period
// Those days in words; one without the figure is left out, and the words count the rest (MB5)
const tdBeforeT = (n, pr, P) => `${n < pr.length ? `${n} of ` : ''}the ${pr.length} ${P.k === '1' ? 'plant ' : ''}day${pr.length === 1 ? '' : 's'} before`;
// A period's days that have the figure, where that is not all of them; and those with no profit of their own, which count at the loom cost they did not recover (Risk C), in the period (tdOff) and in the days before it (tdOffB)
const tdOf = (A, n, one = 'one') => A.n && A.n - (A.off || 0) < n ? `over the ${A.n - (A.off || 0)} of ${n} days that have ${one}` : null, tdOffB = (B) => B.off ? ` (${B.off} of those days, with no profit of ${B.off === 1 ? 'its' : 'their'} own, at the loom cost not recovered)` : '', tdOff = (A) => A.off ? `${A.off} more, with no profit of ${A.off === 1 ? 'its' : 'their'} own, ${A.off === 1 ? 'counts at the loom cost it' : 'count at the loom cost they'} did not recover` : null;
// Why a money figure of a day is not there, and the next step
function tdWhy(m, d) {
  if (m !== 'cost' && !fxAll()) return ['The fabric masters are loading.', 'if this stays, press Refresh (the round arrow).'];
  const cd = tdCost([d])[0]; if (!cd) return [`The costing for ${dfmt(d)} is not in yet.`, `${tcNext()}.`];
  if (m === 'cost') return [`The costing file has no cost or no picks for ${dfmt(d)}.`, `${tcNext()}.`];
  const x = tdDayM(d), off = m === 'profit' && x && x.off != null ? `; the day's loom cost, ${fxMoney(x.off)}, is not recovered, and any longer period takes it off` : ''; return !x || !x.priced ? [`No loom that ran on ${dfmt(d)} has a price${off}.`, 'see Coverage, under All analysis on Money.'] : [`${x.left && x.left.why ? npSentence(x.left.why) : 'No loom cost is known'} for ${dfmt(d)}${off}.`, 'see Files per day on Data health.'];
}
function tdTileX(P, keep) {
  const ds = P.days, at = tdAt(P), pr = tdPrior(P, keep), fp = npPrior(P, keep), wds = tdDays(P), why = (m) => { const w = tdWhy(m, ds[ds.length - 1] || D.latest); return `${w[0]} Next: ${w[1]}`; }, of = {};
  const big = (v) => { const u = fcLkU(v); return [fxLk(v), u ? el('small', {text: ' ' + u}) : null]; }, wrd = (v) => fxLk(v).replace('−', '−\u2060') + (fcLkU(v) ? ' ' + fcLkU(v) : '');
  // its figure, and the one before it: over how many days, whenever that is not all of the period's, or not the days the line under the tiles names
  const put = (m, o, say = []) => { const A = tdMoney(m, ds, at), B = tdBefore(m, P, keep); of[m] = {...o, v: A.v, b: B.v, bs: ok(B.v) ? (B.n !== (fp ? fp.days.length : 0) ? ` over ${npUnitN(B.n, 'days')}` : '') + tdOffB(B) : '', w: wds.map((d) => tdMoney(m, [d], at).v), why: why(m), tag: m === 'cost' || !ok(A.v) ? null : tdGB(tdRows(ds, at), ok(B.v) ? tdRows(pr, pr) : null), say: [tdOf(A, ds.length), tdOff(A), ...say].filter(Boolean).join(' · ')}; };
  if (!stMoney()) return {of, follow: 'The days and the card of the day follow'};
  const G = tdMoney('profit', ds, at), rec = G.none + G.idle;
  put('profit', {n: ds.length > 1 ? 'Profit a day' : 'Profit', f: wrd, big, u: `after every cost${bTxt()}`, up: true}, [rec >= 0.5 ? `incl. ${wrd(rec)}${ds.length > 1 ? ' a day' : ''} of loom cost not recovered` : null]);
  const cov = fxAll() ? fcSum(tdRows(ds, at)).coverage : null; put('real', {n: 'Realisation', f: tdPp, big: tdBig, u: 'a folded pick', up: true}, [cov != null && cov < 1 - 1e-9 ? `priced: ${fxPct(cov)} of the picks` : null]);
  put('cost', {n: 'Cost per pick made', f: tdPp, big: tdBig, u: `with the cut piece loss${bTxt()}`, up: false});
  return {of, follow: 'The days and the card of the day follow'};
}

const tdMove = (a, b) => { const M = fcDayMove(a, b); if (!M) return null; const [real, cost] = fcWhole([M.real, M.cost], M.profit); return {real, cost, profit: Math.round(M.profit)}; };

// ================================================================ 2. The day in one line
// More or less than the figure before it, both a profit or both a loss; across zero, what it was before
const tdAgainst = (v, b, when) => (v < 0) !== (b < 0) ? `, after a ${b < 0 ? 'loss' : 'profit'} of ${tdRsA(b)} ${when}` : fxMoney(Math.abs(Math.abs(v) - Math.abs(b))) === '₹0' ? `, the same as ${when}` : `, ${tdRsA(Math.abs(v) - Math.abs(b))} ${Math.abs(v) > Math.abs(b) ? 'more' : 'less'} than ${when}`;
const tdWent = (x) => fxMoney(Math.abs(x)) === '₹0' ? 'did not move' : `${x < 0 ? 'fell' : 'rose'} ${tdRsA(x)}`;
const tdDayBefore = (d) => plantBefore(d).slice(-1)[0] || null, tdHalf = (d) => cqShutOn(D, d).length ? ' (one shift shut)' : '', tdOn = (d) => dfmt(d) + tdHalf(d);   // a day with one shift shut is told wherever it is compared
function tdLine(P, keep) {
  const d = P.days[P.days.length - 1], one = P.days.length === 1, at = tdAt(P);
  if (!P.days.length) return ['No day in this period.', 'pick another period above.'];
  if (stMoney()) {
    const w = () => { const y = tdWhy('profit', d); return [`No profit for ${dfmt(d)} yet. ${y[0]}`, y[1]]; };
    if (one) {
      const a = tdDayM(d, at), p = tdDayBefore(d), b = p ? tdDayM(p, at) : null, M = tdMove(a, b); if (!a || !ok(a.profit)) return w();
      const off = [a.none && a.none.profit < 0 ? `${fxMoney(-a.none.profit)} of the cost is on ${npUnitN(a.none.looms, 'looms')} with no price` : null, a.idle ? `${fxMoney(-a.idle.profit)} ${a.none && a.none.profit < 0 ? '' : 'of the cost is '}on ${npUnitN(a.idle.looms, 'looms')} that wove nothing` : null].filter(Boolean), np = off.length ? ` ${off.join(' and ')}.` : '', lead = `The day${tdHalf(d)} ${a.profit < 0 ? 'lost' : 'made'} ${tdRsA(a.profit)}`;
      return [M ? `${lead}${tdAgainst(a.profit, b.profit, (a.profit < 0) !== (b.profit < 0) ? `on ${tdOn(p)}` : tdOn(p))}: realisation ${tdWent(M.real)} and cost ${tdWent(-M.cost)}.${np}` : `${lead}.${np}`, null, tdGOn(M ? [d, p] : [d], at)];
    }
    const A = tdMoney('profit', P.days, at), v = A.v, over = tdOf(A, P.days.length, 'a profit figure'), lost = [[A.none, 'looms with no price'], [A.idle, 'looms that wove nothing']].filter((x) => x[0] >= 0.5).map((x, i) => `${fxMoney(x[0])}${i ? '' : ' a day of the cost is'} on ${x[1]}`).join(' and '), pr = tdPrior(P, keep), B = tdBefore('profit', P, keep), b = B.v; if (!ok(v)) return w();
    return [`From ${npSpan(P)} the unit ${v < 0 ? 'lost' : 'made'} ${tdRsA(v)} a day${over ? `, ${over}` : ''}${ok(b) ? `, against ${b < 0 ? 'a loss' : 'a profit'} of ${tdRsA(b)} a day over ${tdBeforeT(B.n, pr, P)}${tdOffB(B)}` : ''}.${lost ? ` ${lost}.` : ''}${tdOff(A) ? ` ${tdOff(A)}.` : ''}`, null, tdG([...(tdRows(P.days, at) || []), ...(ok(b) ? tdRows(pr, pr) || [] : [])])];
  }
  const K = npMemo(`k|${P.k}|${npKey(keep)}`, () => npKpi(P, keep)), p = one ? tdDayBefore(d) : null, pr = one ? (p ? tdOne(p) : null) : npPrior(P, keep), B = pr ? npMemo(`td|k|${pr.days[0]}|${pr.days.length}`, () => npKpi(pr, keep)) : null, lk = (v) => `${pn(v / 1e5, 2)} lakh`;
  if (!K || !ok(K.picks)) return ['No loom ran in this period.', 'pick another period above.'];
  const c = B && B.picks > 0 ? K.picks - B.picks : null, when = one && p ? tdOn(p) : pr ? pr.txt : '';
  return [`${one ? `The unit${tdHalf(d)} made` : `From ${npSpan(P)} the unit made`} ${lk(K.picks)} picks${one ? '' : ' a day'}${c == null ? '' : chgNone(pn(Math.abs(c) / 1e5, 2)) ? `, the same as ${when}` : `, ${lk(Math.abs(c))} ${c < 0 ? 'fewer' : 'more'} than ${when}`}${ok(K.eff) ? `, at ${f1(K.eff)}% efficiency${B && ok(B.eff) ? ` against ${f1(B.eff)}%` : ''}` : ''}.`];
}

// ================================================================ 3. The five jobs
const tdNamesRs = () => stMoney() ? tdRows([D.latest]) : null;
// Every loom of the unit, whatever width or quality is picked elsewhere; the plant's in picks, with no rupees (spec 1.8), and without the names, which are the owner's to give
const tdJobs = () => { const W = priorityList(5, {keep: () => true, all: true, money: stMoney() ? undefined : false}); const beams = dayGate(); return {W, file: beams.file, J: dayJobs({names: isPlant() ? null : dayNames(tdNamesRs()), beams, work: W.rows})}; };
const tdByQ = (L) => { const m = new Map(); for (const l of L) { const q = loomQStr(loomQuals(D.loomdays || [], l, D.latest)) || 'quality not known'; if (!m.has(q)) m.set(q, []); m.get(q).push(l); } return [...m].map(([q, X]) => `${jobNums(X)} (${q})`).join(', '); };
const TD_GO = {links: ['fix/f-links', 'its link to a fabric'], approvals: ['fix/f-rate', 'its rate'], masters: ['fix/f-fab', 'its fabric record']}, tdFixer = (go) => npSee(NP_BY.get(TD_GO[go][0].slice(4)));   // whose page has it: the Admin's; the Owner asks
// The cost of the looms with no name or price is not there: why, and the next step
function tdNoCost() {
  if (!fxAll()) return 'loading the fabric masters. Next: if this stays, press Refresh (the round arrow)';
  return tdCost([D.latest]).length ? `no loom cost for ${dfmt(D.latest)}. Next: see Files per day on Data health` : `no costing for ${dfmt(D.latest)} yet. Next: ${tcNext()}`;
}
// The savings rule beside a job (spec 1.6): all its looms' rupees a day, paise across the unit, paise on their own picks, rupees a loom when it is more than one; the plant: picks, then picks a loom
// A job with no rupees in a list ranked by them: worth none (its picks sell for no more than their yarn, or under ₹1), or a gap (nothing to value it at) with its next step
function tdNoWorth(r, pk, W) {
  if (pk >= 1 && r.pickBy === 'realisation' && !(r.rsPicks >= 0.5)) return ['none', ['its picks sell for no more than their yarn. Next: see its price on Money']];
  if (pk >= 1 && !r.pickBy) return ['—', [`no costing to value it at. Next: ${tcNext()}`]];
  if (pk < 1 && !W.cc) return ['—', [`no compressor reading to value it at. Next: ${tcNext()}`]];
  return ['none', ['under ₹1 a day']];
}
// The tag of a job whose lost picks are valued at the realisation of a loom-day on a guessed link
function tdJobG(L) {
  const F = L.filter((o) => o.lakh > 0 && o.pickBy === 'realisation').map((o) => fxLd(D.latest, o.x.loom, o.x.hg)).filter((t) => t && t.priced > 0), sum = (k) => F.reduce((a, t) => a + (t[k] || 0), 0);
  return sum('gp') > 0 ? fxGuessTag({guessed: sum('gp') / sum('priced'), guess_ld: F.filter((t) => t.gp > 0).length}) : null;
}
function tdWorth(r, W) {
  const M = W.money, P = tdOne(D.latest), L = r.run ? r.looms.map((x) => x.x) : [r.x], on = new Set(L.map((x) => +x.loom)), b = savBase(D, P, (x) => on.has(+x.loom)), s = savRule({rs: M ? r.rs : null, pk: r.lakh * 1e5}, {...b, looms: on.size > 1 ? on.size : null}), one = on.size < 2;
  if (!M) return s.pk >= 1 ? [`${lostPk(s.pk)}`, ['picks lost a day', one ? null : `${lostPk(s.pkLoom)} a loom`]] : ['none', ['no picks lost: air or pressure']];
  return ok(s.rs) && s.rs >= 0.5 ? [[npRs(s.rs), tdJobG(r.run ? r.looms : [r])], ['a day', ...npSavL(s, one ? 'its own picks' : 'their own picks'), one ? null : `${npRs(s.loom)} a loom`]] : tdNoWorth(r, s.pk, W);
}
function tdJob(j, i, W, T, PD) {
  const M = W.money;
  const li = (t, go, s, w, tick) => el('li', {'data-job': j.k}, tick && tick.b || el('span', {class: 'no', 'aria-hidden': 'true', text: String(i + 1)}), el('span', {class: 't'}, el('button', {type: 'button', class: 'lk', text: t, onclick: go}), ...s.filter(Boolean).map((x) => el('span', {}, ...[].concat(x))), tick ? tick.say : null), el('span', {class: 'w'}, ...[].concat(w[0]), ...w[1].filter(Boolean).flatMap((x) => [' ', el('small', {text: x})])));
  if (j.k === 'names') {
    const G = new Map(); for (const x of j.price) { const t = `${npQN(x.hg)} ${x.w} cm: ${x.why}`, k = t + '|' + x.go; if (!G.has(k)) G.set(k, {t, go: x.go, L: []}); G.get(k).L.push(x.loom); }   // a price is a quality's: a line each, with its looms and the way to it
    return li([j.none.length ? `Give ${jobFew(j.none)} a head group` : '', j.price.length ? `${j.none.length ? 'put' : 'Put'} right the price of ${jobFew(j.price, (x) => x.loom)}` : ''].filter(Boolean).join('; '), () => j.none.length ? npOldGo('actions', 'Needs a head group') : npGo(tdFixer(j.price[0].go) ? TD_GO[j.price[0].go][0] : 'money/r-cov'),
      [j.none.length > 4 ? `${npSentence(jobLooms(j.none))}.` : null, ...[...G.values()].slice(0, 4).map((g) => [`${g.t} (${jobLooms(g.L)}). `, tdFixer(g.go) ? npLink(`Put right ${TD_GO[g.go][1]} ›`, TD_GO[g.go][0]) : `Next: ask the Admin to put right ${TD_GO[g.go][1]}.`]), G.size > 4 ? [`And ${G.size - 4} more. `, npLink('See Coverage on Money ›', 'money/r-cov')] : null, j.none.length && j.price.length ? 'Until then they have no benchmark or no price.' : j.none.length ? 'Until then they have no benchmark and no price.' : 'Until then their cloth counts for nothing in the profit.'], M ? [ok(j.rs) ? npRs(j.rs) : '—', [ok(j.rs) ? `a day of cost with no price beside it${bTxt()}` : tdNoCost()]] : [String(j.none.length + j.price.length), ['looms']]);
  }
  if (j.k === 'beams') { const n = j.falls.length + j.low.length, d = dfmt(addDays(D.latest, 1));
    return li(`Gate ${n} beam${n === 1 ? '' : 's'}`, () => npGo('today/gating'), [j.falls.length ? `Standing for one now: ${jobLooms(j.falls).split(' ')[0]} ${tdByQ(j.falls)}.` : null, j.low.length ? `Due by the end of ${d}: ${jobLooms(j.low).split(' ')[0]} ${tdByQ(j.low)}.` : null], [`${n} beam${n === 1 ? '' : 's'}`, [j.next ? `${j.next} more the day after` : 'none the day after']]); }
  const r = j.r, k = jobKey(r, TICKS.rows), q = r.run ? r.run.hg : r.x.hg, t = T.find((x) => x.job === k && x.quality === q && x.day <= D.latest), n = t ? PD.filter((d) => d > t.t).length : 0, open = t && n < TICK_SIDE, can = canTick() && !tickPast() && q && q !== 'Unassigned';
  const name = r.run ? 'the warping job' : `loom ${r.x.loom} (${q})`, b = can ? el('button', {type: 'button', class: 'no', 'aria-pressed': open ? 'true' : 'false', title: open ? 'Ticked done: tap to untick' : 'Tick when done', 'aria-label': `Job ${i + 1}, ${name}: ${open ? 'done, tap to untick' : 'tick when done'}`, text: open ? '✓' : String(i + 1), onclick: (e) => tickPut(e, open ? tickOff(t) : jobRow(r))}) : open ? el('span', {class: 'no done', title: 'Ticked done', text: '✓'}) : null;
  const tick = {b, say: [t ? el('span', {class: 'tk', text: open ? `Ticked on ${dfmt(t.t)}: ${n} of ${TICK_SIDE} plant days since. Before and after show once all ${TICK_SIDE} are in.` : `Back on the list: last ticked on ${dfmt(t.t)}.`}) : null, TICK_MSG && TICK_MSG.job === k ? el('span', {class: 'err', text: TICK_MSG.t}) : null].filter(Boolean)};
  if (r.run) return li(`Beams ${beamRunNames(r.run)}: ask warping`, () => npGo('floor-warp/wrow'), [`On ${jobLooms(r.run.now)}, ${q} ${r.run.width} cm: ${runWhy(r.run)}.`, 'Beam first, then loom.'], tdWorth(r, W), tick);
  const a = jobAbout(r), wb = r.beam ? `Warp breaks ${f1(r.beam.warp_rate)} per 100k machine picks${r.beam.beam ? ` on beam ${r.beam.beam}` : ''}: the beam before the loom.` : null;
  return li(`Loom ${r.x.loom}, ${q === 'Unassigned' ? 'no head group' : q}: ${a === 'beam' ? 'look at its beam' : a}`, () => openLoom(+r.x.loom, D.latest), [wb, r.why.map((w) => `${w.k} ${w.t}`).join('; ') + '.'], tdWorth(r, W), tick);
}
function tdJobsCard(X) {
  const M = X.W.money, T = ticksDone(TICKS.rows), PD = plantDays(), L = X.J, old = !!VIEW || tickPast(), left = X.W.looms - X.W.rows.slice(0, L.filter((j) => j.r).length).reduce((a, r) => a + (r.run ? r.looms.length : 1), 0);
  const R = T.filter((t) => t.day <= D.latest).map((t) => ({t, e: tickEffect(D, t, PD), w: tickFor(t)})).find((x) => x.e.state === 'ok');
  return npSec('ldk jobc', 'jobs', old ? `The jobs after ${dfmt(D.latest)}` : 'Do today', `from ${dfmt(D.latest)}, ${isPlant() ? 'beams' : 'names and beams'} first, then ${M ? 'most rupees' : 'most picks lost'}`,
    L.length ? el('ol', {class: 'jobs'}, L.map((j, i) => tdJob(j, i, X.W, T, PD))) : el('p', {class: 'empty', text: `${X.file ? 'Nothing waits: no beam to gate and no' : 'No'} loom off its reference on ${dfmt(D.latest)}${X.file ? '' : '; the beams are not known'}. Next: ${isPlant() ? 'open Floor for the figures' : 'open Money for the prices'}.`}),
    el('p', {class: 'ldn'}, left > 0 ? `${f0(left)} more ${left === 1 ? 'loom is off its reference; Floor has its figures' : 'looms are off their reference; Floor has their figures'}. ` : '', X.W.skipped.length + X.W.beams.length ? `${npUnitN(X.W.skipped.length + X.W.beams.length, 'looms')} left out while ${X.W.skipped.length + X.W.beams.length === 1 ? 'its' : 'their'} quality or beam changes. ` : '', npLink('Work on these first: the first five of a width, with every reason ›', 'today/work')),
    X.file ? null : el('p', {class: 'ldn', text: beamNoFile(D.latest)}), M && !fxAll() ? el('p', {class: 'ldn', text: 'Loading the fabric masters: looms with no price join the list once they are in. Next: if this stays, press Refresh (the round arrow).'}) : null,
    TICKS.err ? el('p', {class: 'ldn err', text: TICKS.err}) : null, R ? tdFix(R) : null);
}
// The newest ticked job whose 7 days are over, in one line (MB5: Did the fix work?)
function tdFix({t, e, w}) {
  const v = w.picks ? tickRs(e) : null, one = t.looms.length === 1, br = w.kinds.includes('Warp breaks'), f = (x) => f0(Math.abs(x));
  const say = w.picks ? `${br ? `warp breaks ${f2(e.b.warp)} per 100k machine picks before, ${f2(e.a.warp)} after; ` : ''}${chgNone(f(e.d)) ? 'no change in its picks' : `${f(e.d)} picks a day ${e.d > 0 ? 'more' : 'fewer'}`}${v ? `, ${v.v < 0 ? '−' : '+'}${tdRsA(v.v)} a day` : ''}` : w.air && ok(e.b.cfm) && ok(e.a.cfm) ? `air ${f1(e.b.cfm)} CFM before, ${f1(e.a.cfm)} after` : w.press && ok(e.b.main) && ok(e.a.main) ? `main pressure ${f2(e.b.main)} kgf/cm² before, ${f2(e.a.main)} after` : 'no reading on one side, so it cannot be told. Next: open the loom for its days';
  return el('div', {class: 'didfix'}, el('h3', {text: 'Did the fix work?'}), el('p', {}, el('b', {}, `${one ? 'Loom' : 'Looms'} `, ...t.looms.flatMap((l, i) => [i ? i === t.looms.length - 1 ? ' and ' : ', ' : null, loomLink(l, D.latest, null, null, {beside: true})]).filter(Boolean), ` (${t.quality})`), `, ticked ${dfmt(t.t)}: ${say}`, v ? fxGuessTag(v) : null, '. 7 plant days before against 7 after.'), npLink('Every ticked job ›', 'today/fixed'));
}

// ================================================================ 4. Day by day, and the day picked
// The day whose card is open: the one tapped, for as long as the period and the date chip stay; else the period's last day
let TD_DAY = null;
const tdKey = (P) => `${D.latest}|${P.k}|${P.days.length}|${P.days[0]}`, tdSel = (ds, P) => { const l = P.days[P.days.length - 1]; return TD_DAY && TD_DAY.k === tdKey(P) && ds.includes(TD_DAY.d) ? TD_DAY.d : ds.includes(l) ? l : ds[ds.length - 1]; };
const tdPickDay = (d, P) => { TD_DAY = {k: tdKey(P), d}; npRe(`.ldd[data-d="${d}"]`); };
function tdChart(P, keep) {
  const m = tdM(), ds = tdDays(P), own = TD_N[m] && m !== 'picks', at = tdAt(P), pr = tdPrior(P, keep), fp = npPrior(P, keep), v = own ? ds.map((d) => tdMoney(m, [d], at).v) : npDaily({...P, days: ds}, keep, m), B = own ? tdBefore(m, P, keep) : null;
  const ref = m === 'profit' ? 0 : own ? B.v : fp ? npMemo(`k|before ${P.k}|${npKey(keep)}`, () => npKpi(fp, keep))[m] : null, U = stopDays(D, ds), f = m === 'profit' ? fxMoney : m === 'real' || m === 'cost' ? (x) => `${pn(x, 2)} paise` : m === 'picks' ? (x) => `${pn(x / 1e5, 2)} lakh` : (x) => npFmtU(m, x);
  const half = (d) => cqDayWt(D, d) === 0.5, cut = m === 'picks' && ds.some(half), lk = m === 'profit' && v.some((x) => ok(x) && fcLkBig(x)), unit = {profit: `₹ ${lk ? 'lakh ' : ''}a day${bTxt()} · `, real: 'paise a folded pick · ', cost: `paise a pick made${bTxt()} · `, picks: 'lakh picks a day · '}[m] || (ok(ref) ? '' : `${npUnit(m)} · `);   // a day with one shift shut is held to half the line, as the tile
  const ax = m === 'profit' ? (x) => (x < 0 ? '−' : '') + (lk ? pn(Math.abs(x) / 1e5, 1) : f0(Math.abs(x))) : m === 'picks' ? (x) => pn(x / 1e5, 1) : m === 'real' || m === 'cost' ? (x) => pn(x, 1) : (x) => npFmt(m, x), w = own ? tdWhy(m, ds[ds.length - 1]) : ['No figure on these days.', 'pick another period above.'];
  const go = own ? ['Open Money ›', 'money'] : m === 'picks' ? ['Open Qualities ›', 'qualities'] : [`Open Floor on ${low(NP_MS[m])} ›`, 'floor-' + m];
  return npSec('ldg', 'chart', `${tdN(m)}, day by day`, `${unit}${dfmt(ds[0])} to ${dfmt(ds[ds.length - 1])}${m === 'profit' ? ' · dashed: ₹0' : ok(ref) ? ` · dashed: ${own ? tdBeforeT(B.n, pr, P) : fp.txt}, ${f(ref)}${cut ? '; a day with one shift shut is held to half of it' : ''}` : ''} · tap a day`,
    npChart({name: tdN(m), days: ds, v, f, ax, ref, half, bad: (x, d) => { const r = ok(ref) && m === 'picks' && half(d) ? ref / 2 : ref; return !ok(r) ? false : tdUp(m) ? x < r : x > r; }, sel: tdSel(ds, P), pick: (d) => tdPickDay(d, P), stops: ds.map((d) => { const R = U.filter((r) => r.d === d); return R.length ? stopSum(R) : null; }), none: `${w[0]} Next: ${w[1]}`}), own && m !== 'cost' ? fxGuessLine([...(tdRows(ds, at) || []), ...(m === 'real' && ok(ref) ? (tdRows(pr, pr) || []).filter((r) => !ds.includes(r.date)) : [])]) : null, npLink(...go));
}
const tdCol = (v) => v < 0 ? 'var(--bad)' : 'var(--good)', tdQGo = (q) => () => npGo(npQAddr(q.w, q.hg)), tdQN = (q) => `${npQN(q.hg)} ${q.w} cm`;
// Profit: what the day's change was made of, and where the day's profit sits (against the day before, the audit's own exception)
function tdDayProfit(d, at) {
  const a = tdDayM(d, at), p = tdDayBefore(d), b = p ? tdDayM(p, at) : null; if (!a || !ok(a.profit)) { const w = tdWhy('profit', d); return [el('p', {class: 'empty', text: `${w[0]} Next: ${w[1]}`})]; }
  const M = tdMove(a, b), row = (n, v, col, go, tot) => ({n, v, t: `${v > 0 ? '+' : ''}${fxMoney(v)}`, col: col || tdCol(v), go, tot}), top = a.quals.slice(0, 4), rest = a.quals.slice(4), rl = rest.length, nl = rest.reduce((t, q) => t + q.looms, 0), R = tdRows([d], at), gq = tdGQ(R);
  const sits = [...top.map((q) => [npQN(q.hg), q.profit, null, tdQGo(q), [`${q.w} cm, ${npUnitN(q.looms, 'looms')}`, gq([q])]]), rl ? [`${rl} other ${rl === 1 ? 'quality' : 'qualities'}`, rest.reduce((t, q) => t + q.profit, 0), null, () => npGo('money/r-loom'), [npUnitN(nl, 'looms'), gq(rest)]] : null, ...[['No price', a.none], ['Wove nothing', a.idle]].map(([n, x]) => x ? [n, x.profit, 'var(--u-off)', () => npGo('money/r-cov'), npUnitN(x.looms, 'looms')] : null)].filter(Boolean), sv = fcWhole(sits.map((x) => x[1]), a.profit);
  return [M ? el('span', {class: 'ldn sub'}, `against ${tdOn(p)}, the day before: what each did to profit${bTxt()}`, tdGOn([d, p], at)) : el('span', {class: 'ldn sub', text: p ? ((y) => `No change shown. ${y[0]} Next: ${y[1]}`)(tdWhy('profit', p)) : 'The first day on record: nothing before it to compare with. Next: tap a later day.'}),
    M ? npParts([row(M.real ? `${M.real < 0 ? 'Lower' : 'Higher'} realisation` : 'Realisation, the same', M.real, null, () => npGo('money')), row(M.cost ? `${M.cost < 0 ? 'Higher' : 'Lower'} cost` : 'Cost, the same', M.cost, null, () => npGo('money')), row('Change in profit', M.profit, 'var(--ink)', null, true)]) : null,
    el('h3', {}, `Where ${a.profit < 0 ? 'the loss' : 'the profit'} sits`, tdG(R)),
    npParts([...sits.map(([n, , col, go, s], i) => ({...row(n, sv[i], col, go), s, t: fxMoney(sv[i])})), {...row(`Profit on ${dfmt(d)}`, a.profit, 'var(--ink)', null, true), t: fxMoney(a.profit)}]),
    a.left ? el('span', {class: 'ldn', text: `In neither: ${npUnitN(a.left.looms, 'looms')} with a price and no loom cost (${a.left.why || 'why is not known'}). Next: see Files per day on Data health.`}) : null, npLink('Profit by loom and by quality ›', 'money/r-loom')];
}
const tdNoBefore = (p) => p ? `No change shown: ${dfmt(p)} has no figure. Next: tap another day.` : 'No change shown: no day before it on record. Next: tap a later day.';
function tdDayReal(d, at) {
  const R = tdRows([d], at), p = tdDayBefore(d), t = R ? fcSum(R) : null; if (!t || !t.priced_ld) { const w = tdWhy('real', d); return [el('p', {class: 'empty', text: `${w[0]} Next: ${w[1]}`})]; }
  const b = p ? fcSum(tdRows([p], at)) : null, gq = tdGQ(R), G = fcGroup(R.filter((r) => !r.gap), (r) => r.width + '|' + r.hg).map((g) => ({...g, w: g.key.split('|')[0], hg: g.key.split('|').slice(1).join('|')})).sort((x, y) => y.real - x.real), S = G.slice(0, 8), c = b && b.priced_ld ? t.real - b.real : null;
  return [el('span', {class: 'ldn sub'}, `${fxMoney(t.real)} in the day${c == null ? '' : `, ${tdRsA(c)} ${c < 0 ? 'less' : 'more'} than ${tdOn(p)}`}, most first. ${c == null ? tdNoBefore(p) : ''}`, tdGOn(c == null ? [d] : [d, p], at)),
    npRank(S.map((g) => ({n: el('button', {type: 'button', class: 'lk', text: npQN(g.hg), onclick: tdQGo(g)}), s: [`${g.w} cm, ${npUnitN(g.priced_ld, 'looms')}${ok(g.real_fp) ? ` · ${tdPp(g.real_fp)} a folded pick` : ''}`, gq([g])], v: g.real, t: f0(g.real)})), ['Quality', '₹']),
    G.length > S.length ? el('span', {class: 'ldn'}, `${npUnitN(G.length - S.length, 'qualities').replace(' ', ' more ')}: ${fxMoney(G.slice(S.length).reduce((a, g) => a + g.real, 0))}.`, gq(G.slice(S.length))) : null, ok(t.real_fp) ? null : el('span', {class: 'ldn', text: `No figure a folded pick: ${npGap(tdWhy('real', d))}`}), t.coverage < 1 - 1e-9 ? el('span', {class: 'ldn', text: `Priced: ${fxPct(t.coverage)} of the picks. ${NP_COV}`}) : null, npLink('Realisation and folded cost a pick, by quality ›', 'money/r-perq')];
}
// A cost line's name as the costing file has it, in a sentence's letters; one with a full stop in it (H.K) or in three letters or fewer stays as it is
const tdHead = (n) => /\.\S/.test(n) || n.length < 4 ? n : npSentence(n.toLowerCase());
// Cost per pick made of a day, line by line, against the 7 plant days before
function tdDayCost(d) {
  const A = costLinesPp(tdCost([d])); if (!A) { const w = tdWhy('cost', d); return [el('p', {class: 'empty', text: `${w[0]} Next: ${w[1]}`})]; }
  const pr = plantBefore(d), B = costLinesPp(tdCost(pr)), M = costLinesMove(A, B), fd = fnDay({date: d}), soft = 'color-mix(in srgb,var(--accent) 34%,var(--soft))', chg = (c) => c == null ? '' : chgNone(pn(Math.abs(c), 2)) ? 'no change' : sg(c);
  const row = (n, x, col, s, tot) => ({n, s, v: x.v, t: [pn(x.v, 2), el('small', {text: chg(x.c)})], col, tot}), none = !pr.length ? tdNoBefore(null) : `No change shown: the ${npUnitN(pr.length, 'plant days')} before ${pr.length === 1 ? 'has' : 'have'} no costing. Next: see Files per day on Data health.`;
  return [el('span', {class: 'ldn sub', text: `paise a pick made${bTxt()}${B ? `; the small figure is the change on the ${npUnitN(B.n, 'plant days')} before` : `. ${none}`}`}),
    npParts([...M.rows.map((x) => row(tdHead(x.n), x, soft, x.v ? null : `nothing on ${dfmt(d)}`)), M.rest ? row(`${npUnitN(M.rest.n, 'other lines')}`, M.rest, soft) : null, row('Cost per pick made', M, 'var(--ink)', null, true)].filter(Boolean)),
    fd && ok(fd.v) ? el('span', {class: 'ldn', text: `Folded cost per pick: ${tdPp(fd.v)}, ${fnTxt(fd)}.`}) : null, npLink('Why cost per pick made moved ›', 'money/m-why')];
}
// Picks: the qualities that wove them, with the change on the day before
function tdDayPicks(d, keep) {
  const p = tdDayBefore(d), Q = (x) => { const m = new Map(); for (const r of pageRecs(D, tdOne(x), keep).concat(pagePlant(D, tdOne(x), keep))) { const k = r.width + '|' + r.hg; m.set(k, (m.get(k) || 0) + savPk(r)); } return m; }, A = Q(d), B0 = p ? Q(p) : null, B = B0 && B0.size ? B0 : null; if (!A.size) return [el('p', {class: 'empty', text: `No loom ran on ${dfmt(d)}. Next: tap another day.`})];
  const L = [...A].map(([k, v]) => ({w: k.split('|')[0], hg: k.split('|').slice(1).join('|'), v, c: B ? v - (B.get(k) || 0) : null})).sort((a, b) => b.v - a.v), S = L.slice(0, 8), lk = (v) => pn(v / 1e5, 2);
  return [el('span', {class: 'ldn sub', text: `by quality, lakh picks${B ? `; the small figure is the change on ${tdOn(p)}` : `. ${tdNoBefore(p)}`}`}), npRank(S.map((q) => ({n: q.hg === 'Unassigned' ? el('b', {text: 'No head group'}) : el('button', {type: 'button', class: 'lk', text: npQN(q.hg), onclick: tdQGo(q)}), s: `${q.w} cm${q.c == null ? '' : `, ${chgNone(lk(Math.abs(q.c))) ? 'no change' : `${q.c < 0 ? '−' : '+'}${lk(Math.abs(q.c))}`}`}`, v: q.v, t: lk(q.v)})), ['Quality', 'Lakh']),
    L.length > S.length ? el('span', {class: 'ldn', text: `${npUnitN(L.length - S.length, 'qualities').replace(' ', ' more ')}: ${lk(L.slice(S.length).reduce((a, q) => a + q.v, 0))} lakh.`}) : null, npLink('Open Qualities ›', 'qualities')];
}
// The looms of a day that a floor figure could not be held to its reference on: counted with why, and never read as fine. All of them: the reason in the list's place
const tdNoJudge = (m, r) => r.gone ? 'with no reading' : r.low ? `that ran under ${CQ_MIN_H} hours` : !ok(r.v) ? `with no ${NP_FG[m]} figure in the loom files` : r.hg === 'Unassigned' ? 'with no head group' : !ok(r.b) ? 'with no benchmark yet' : `with no ${m} minutes in the loom files`;
function tdLeft(m, X) {
  const by = new Map(); for (const r of X) { const k = tdNoJudge(m, r); if (!by.has(k)) by.set(k, new Set()); by.get(k).add(r.l); }
  const why = [...by].map(([k, S]) => `${npUnitN(S.size, 'looms')} ${k}`).join(', '); return by.size ? `Not judged: ${why}.` : '';
}
// A floor figure: the looms that lost most to it that day (breaks), or stood furthest from their reference
function tdDayLooms(m, d, keep) {
  const R = npMemo(`td|r|${m}|${d}|${npKey(keep)}|${CQB}`, () => npRows0(m, tdOne(d), keep)), br = npBr(m), S = R.T && R.T.all, M = R.money, L = R.looms.filter((r) => br ? r.sav && r.sav.pk > 0 : r.bad).sort((a, b) => br ? (M ? (b.sav.rs || 0) - (a.sav.rs || 0) : 0) || b.sav.pk - a.sav.pk : b.worse - a.worse), X = L.slice(0, 5), ref = m === 'eff' ? 'line' : 'benchmark';
  // the looms that could be held to it; the rest are counted under the list, with why, and never read as fine
  const no = R.looms.filter((r) => br ? !r.sav : r.bad == null), J = R.looms.length - no.length, np = M && br && S && ok(S.rs) ? new Set(L.filter((r) => !ok(r.sav.rs)).map((r) => r.l)).size : 0;
  const left = [no.length && J ? `${tdLeft(m, no)} Next: open Floor for each.` : null, np ? `${npUnitN(np, 'looms')} lost picks with no price, in no rupee here. ${NP_COV}` : null].filter(Boolean).map((t) => el('span', {class: 'ldn', text: t}));
  const ctx = {looms: L.map((r) => r.l)}, none = !R.looms.length ? `No loom ran on ${dfmt(d)}. Next: tap another day.` : !J ? br && no.every((r) => ok(r.v) && !r.low && !r.gone && ok(r.b)) ? npGap(npNoMin(m)) : `${tdLeft(m, no)} Next: ${no.every((r) => ok(r.v) && !r.low && r.hg !== 'Unassigned' && !ok(r.b)) ? 'look again in a few days, or pick another figure' : 'tap another day or another figure'}.` : `No loom${no.length ? ' that could be judged' : ''} is worse than its ${ref}${npBy(m)} that day. Next: tap another day or another figure.`;
  if (!X.length) return [el('p', {class: 'empty', text: none}), ...left];
  return [br && S && ok(S.pk) ? el('p', {class: 'svl'}, M ? [el('b', {text: ok(S.rs) ? npRs(S.rs) : R.wait ? '…' : '—'}), ...(ok(S.rs) ? [` that day over ${npUnitN(Math.round(S.base.looms), 'running looms')} `, npGTag(S), el('small', {text: [...npSavL(S, 'both widths'), `${npRs(S.loom)} a loom`, npCov(S)].filter(Boolean).join(' · ')})] : [R.wait ? ' the fabric masters are loading. Next: if this stays, press Refresh (the round arrow).' : ` no price for the looms that lost. ${NP_COV}`])] : [el('b', {text: `${lostPk(S.pk)} picks`}), ` lost over ${npUnitN(Math.round(S.base.looms), 'running looms')} `, el('small', {text: `${lostPk(S.pkLoom)} a loom`})]) : null,
    el('span', {class: 'ldn sub', text: br ? `The looms that lost most to ${low(NP_MS[m])}, against the benchmark, ${npBasis()}` : `The looms furthest from their ${ref}, ${npBasis()}`}),
    npRank(X.map((r) => ({n: loomLink(r.l, d, `Loom ${r.l}`, ctx, {beside: true}), s: [`${npQN(r.hg)} · ${npFmt(m, r.v)}${ok(r.b) ? ` against ${npFmt(m, r.b)}` : ''}`, M && br && ok(r.sav.rs) ? npGTag(r.sav) : null], v: br ? (M ? r.sav.rs || 0 : r.sav.pk) : r.worse, t: br ? (M ? (ok(r.sav.rs) ? f0(r.sav.rs) : R.wait ? '…' : 'no price') : lostPk(r.sav.pk)) : npGapT(m, r.v, r.b)})), ['Loom', br ? (M ? '₹ that day' : 'Picks lost') : 'Gap']), ...left,
    npLink(`Open Floor on ${low(NP_MS[m])} ›`, 'floor-' + m)];
}
function tdDayCard(P, keep) {
  const m = tdM(), ds = tdDays(P), d = tdSel(ds, P), wk = new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', {weekday: 'short', timeZone: 'UTC'}), sh = cqShutOn(D, d);
  const body = m === 'profit' ? tdDayProfit(d, tdAt(P)) : m === 'real' ? tdDayReal(d, tdAt(P)) : m === 'cost' ? tdDayCost(d) : m === 'picks' ? tdDayPicks(d, keep) : tdDayLooms(m, d, keep);
  return npSec('ldday', 'day', `${wk} ${dfmt(d)}`, null, sh.length ? el('span', {class: 'ldn', text: `The plant was shut in shift ${sh.join(' and ')}, so this is a half day.`}) : null, ...body);
}

// ================================================================ 5. What a loom-day earns; the plant: its looms by weft grade
function tdEarn() {
  const id = 'today-earn', of = NP_PP.today.of, P = npP(npCardPer(id, of)), span = npSpan(P) + bTxt(), title = 'What a loom-day earns, by quality', R = !P.days.length ? [] : tdRowsPer(P), pc = el('div', {class: 'tools'}, npCardPerCtl(id, of));
  if (!R) return npSec('ldrk', 'earn', title, span, pc, el('p', {class: 'empty', text: 'Loading the fabric masters. Next: if this stays, press Refresh (the round arrow).'}));
  const T = fcEarnOf(R), E = fcGroup(R, (r) => r.width + '|' + r.hg).map((g) => ({w: g.key.split('|')[0], hg: g.key.split('|').slice(1).join('|'), rows: g.rows, E: fcEarnOf(g.rows)})).filter((g) => g.E.ld > 0).sort((a, b) => b.E.earns_ld - a.E.earns_ld);
  if (!E.length) return npSec('ldrk', 'earn', title, span, pc, el('p', {class: 'empty', text: !T.out ? 'Nothing priced in this period. Next: see Coverage, under All analysis on Money.' : `Nothing to show yet: ${T.why}. Next: ${fxEarnNext(T.why)}.`}));
  // the quality that gained the most looms in 14 days (over 2), marked: where the looms are going
  const ds = days0(), d0 = ds[Math.max(0, ds.length - 14)], on = (d) => { const m = new Map(); for (const x of D.loomdays) if (x.date === d && x.run > 0) { const k = x.width + '|' + x.hg; if (!m.has(k)) m.set(k, new Set()); m.get(k).add(x.loom); } return m; }, N1 = on(D.latest), N0 = on(d0), n = (m, g) => (m.get(g.w + '|' + g.hg) || new Set()).size;
  const up = E.map((g) => ({g, by: n(N1, g) - n(N0, g)})).sort((a, b) => b.by - a.by)[0], me = up && up.by > 2 ? up.g : null, cut = E.length > 8, S = cut ? [...E.slice(0, 4), ...E.slice(-4)] : E, fix = T.fix_ld, gone = T.out ? fxEarnNext(T.why) : null;
  return npSec('ldrk', 'earn', title, span, pc,
    el('span', {class: 'ldn sub', text: `₹ a loom a day, after yarn and every cost that stops with the loom. Upright line: ${fxMoney(fix)}, a loom's share of the costs that run either way, on average. Red: at a loss once its own share is taken off.`}),
    npRank(S.map((g) => ({n: el('button', {type: 'button', class: 'lk', text: npQN(g.hg), onclick: tdQGo(g)}), s: [`${g.w} cm · ${n(N1, g) ? npUnitN(n(N1, g), 'looms') : 'no loom'} on ${dfmt(D.latest)}`, tdG(g.rows)], v: g.E.earns_ld, t: f0(g.E.earns_ld), ref: fix, bad: g.E.profit_ld < 0, me: g === me})), ['Quality', '₹']),
    el('span', {class: 'ldn', text: `${cut ? `Best four and last four of ${E.length}. ` : ''}${me ? `${S.includes(me) ? 'Shaded' : 'Gained the most looms, and stands between these'}: ${tdQN(me)}, ${up.by} more looms than on ${dfmt(d0)}. ` : ''}${T.out ? `Left out: ${npUnitN(T.out, 'priced loom-days')} (${T.why}). Next: ${gone}. ` : ''}`}), npLink('All qualities, with the price each needs ›', 'money/r-earn'));
}
// The period's rows at its own folding %, as What each quality earns on Realisation, so a quality reads the same in both
const tdRowsPer = (P) => tdRows(P.days, P.days);
function tdGrades() {
  const R = wfGrades(D, D.latest).rows, G = R.filter((r) => r.g), n = WF_LET.map((g) => G.filter((r) => r.g === g).length), low2 = G.filter((r) => 'DE'.includes(r.g)).sort((a, b) => (b.gain || 0) - (a.gain || 0)).slice(0, 6), title = 'Weft, looms by grade';
  if (!G.length) return npSec('ldrk', 'earn', title, null, el('p', {class: 'empty', text: 'No loom has a weft grade yet: it needs a few days on one quality. Next: look again in a few days.'}));
  return npSec('ldrk', 'earn', title, `14 days to ${dfmt(D.latest)}, both widths`, el('span', {class: 'ldn sub', text: `A is ${WF_WORD.A} its benchmark, E is ${WF_WORD.E} it. A loom on two qualities has a grade on each.`}),
    npRank(WF_LET.map((g, i) => ({n: el('b', {text: `Grade ${g}`}), v: n[i], t: String(n[i]), bad: i > 2 && n[i] > 0})), ['Grade', 'Looms']),
    low2.length ? el('span', {class: 'ldn sub', text: 'The D and E looms that lose most picks a day'}) : null, low2.length ? npRank(low2.map((r) => ({n: loomLink(r.l, D.latest, `Loom ${r.l}`, null, {beside: true}), s: `${r.hg} · grade ${r.g}`, v: r.gain || 0, t: ok(r.gain) ? lostPk(r.gain * 1e5) : 'not known'})), ['Loom', 'Picks a day']) : null, low2.some((r) => !ok(r.gain)) ? el('span', {class: 'ldn', text: `Not known: ${npGap(npNoMin('weft')).replace(/^No/, 'no')}`}) : null, npLink('Open Floor on weft breaks ›', 'floor-weft'));
}

// ================================================================ 6. The page (its first line, from the Daily Brief, is every new page's: nbLineEl)
function pageToday() {
  const P = npP(npPer()), keep = npKeepF(), day = new Date(D.latest + 'T00:00:00Z').toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC'}), ran = new Set(npOnDay().map((x) => +x.loom)).size, all = Object.values(D.machine || {}).filter((x) => x.active !== false).length, K = npMemo(`k|${P.k}|${npKey(keep)}`, () => npKpi(P, keep)), money = stMoney();
  const un = dayNames(money ? tdNamesRs() : null), X = tdJobs(), L = tdLine(P, keep), one = P.k === '1', wait = X.J.length ? [`job 1, ${jobsLine(X.J.slice(0, 1)).slice(2)}${X.J.length > 1 ? ', then job 2' : ''}.`] : [X.file ? 'nothing waits: open Floor for the figures.' : 'the beams are not known: see why under Do today.'];
  const jump = () => { const e = document.getElementById('s-jobs'); if (e) e.scrollIntoView({behavior: navReduced() ? 'auto' : 'smooth', block: 'start'}); };
  return npPageEl('today', npHead({h: day, sub: `${ran} of ${all} looms ran${one ? '' : ` on ${dfmt(D.latest)}`}`, small: one ? '' : `figures ${npWhen(P)}`, hint: 'A tile changes the days and the card of the day; a job opens its loom, or the page it is done on', time: npTime(P, keep),
    facts: [...npStand(), npFact('Looms with no head group', String(un.none.length), `${un.none.length ? 'no benchmark to hold them to' : 'every loom has one'}, ${dfmt(D.latest)}`, un.none.length ? () => npOldGo('actions', 'Needs a head group') : null),
      money ? npFact('Looms with no price', fxAll() ? String(tdNoPrice()) : '…', fxAll() ? `${tdNoPrice() ? 'their cost counts, their cloth does not' : 'every loom is priced'}, ${dfmt(D.latest)}` : 'loading the fabric masters', fxAll() && tdNoPrice() ? 'money/r-cov' : null) : null, npPkF(K.base, P, keep, `${pn(K.looms, 1)} running looms`)]}),
    npBars([['line', 'In one line'], ['jobs', 'Do today'], ['tiles', 'The figures'], ['chart', 'Day by day'], ['earn', money ? 'What a loom-day earns' : 'Weft, looms by grade'], ['t24', '24 hours']], false, money ? basisSeg() : null),
    npVerdict(L[0], L[1] || [el('button', {type: 'button', class: 'link', text: wait[0], onclick: jump})], money && bName() ? ` Costs on ${bName()}.` : '', L[2]),
    npTiles(tdMs(), P, keep, tdM(), (m) => () => { NPS.pick.today = m; npSave(); npRe(`.ldtile[data-m="${m}"]`); }, tdTileX(P, keep)),
    el('div', {class: 'ldrow'}, tdChart(P, keep), tdDayCard(P, keep)), el('div', {class: 'ldrow b'}, tdJobsCard(X), money ? tdEarn() : tdGrades()));
}
// The looms that ran with no price on the last day: the header's count, the same looms as "No price" in where the profit sits
const tdNoPrice = () => new Set((tdRows([D.latest]) || []).filter(fcNoPrice).map((r) => +r.loom)).size;

// ================================================================ 7. The cards of Actions that this page takes over, under All analysis
// The loom width they follow: Today itself is the whole unit, so each of them has the buttons
const tdWidth = () => el('div', {class: 'segmented', role: 'group', 'aria-label': 'Loom width'}, [['190', '190 cm'], ['280', '280 cm'], ['all', 'Both widths']].map(([w, t]) => el('button', {type: 'button', 'data-tw': w, 'aria-pressed': W === w ? 'true' : 'false', text: t, onclick: (e) => { const s = e.currentTarget.closest('.anc'); W = w; vcSet('w2-width', w); npRe(`#${s.id} [data-tw="${w}"]`); }})));
const tdNone = (w, next) => el('p', {class: 'empty', text: `${w} Next: ${next}`}), tdData = () => tabAllowed('data') ? 'see Other alerts on Data health for the rest.' : 'look again after the next hourly run.';
const tdFlags = () => flagsCard() || tdNone(`No critical flag in the data or on the floor on ${dfmt(D.latest)}.`, tdData());
const tdAllFig = () => { const t = actTiles(stMoney()); return kpiSet([D.latest]) ? t : [tdNone(`No loom of ${wLabel()} ran on ${dfmt(D.latest)}.`, 'pick another width, or another day at the top.')]; };
Object.assign(NP_BUILT, {beams: () => [tdWidth(), beamsCard()], gating: () => [cardFn(gatingCard)], work: () => [tdWidth(), priorityCard(stMoney())], fixed: () => [tdWidth(), cardFn(tickCard)], flags: () => [tdFlags()], allfig: () => [tdWidth(), ...tdAllFig()], 't-trend': () => [tdWidth(), cardFn(() => trendCard('actions', trendSubj0()))]});
