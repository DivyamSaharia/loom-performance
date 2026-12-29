// W2 Looms · app/page_floor.js — Floor, one figure at a time (MB chain MB9 and MB10, Divyam, 25 Dec 2026; app audit changes 11, 20 and 37): where it stands, day by day, by quality, by loom, and what sits behind it.
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step). The frame is frame.js's; every name here starts with fl, bar pageFloor.
'use strict';
// ================================================================ 1. The header and the line
const flK = (P, keep) => npMemo(`k|${P.k}|${npKey(keep)}`, () => npKpi(P, keep));
const flLooms = (n) => npUnitN(Math.round(n), 'running looms');
// The compressor over the period's days that have a reading of their own: kWh and rupees a day (one compressor serves both widths)
const flComp = (P) => compOver((D.power && D.power.days) || {}, P.days);
const flTop = () => pressLooms().filter((l) => ok(l.main) && l.main > 0).sort((a, b) => b.main - a.main || a.loom - b.loom);   // the looms by main pressure on the last day, the highest first: the first holds the floor
// What was lost, the savings rule under it, how many looms are off, the furthest, and what the figure rests on
function flFacts(m, P, keep, R) {
  const none = npWhyNone(R, P), S = R.T && R.T.all, own = npOwn(), air = m === 'air', rows = R.looms.filter((r) => ok(r.v)), b = S ? S.base : npMemo(`b|${P.k}|${npKey(keep)}`, () => savBase(D, P, keep)), lm = ok(b.looms) ? flLooms(b.looms) : 'no loom ran';
  const far = m === 'beam' ? rows.slice().sort((x, y) => y.v - x.v)[0] : rows.filter((r) => r.worse > 0).sort((x, y) => y.worse - x.worse)[0], open = (r) => () => openLoom(r.l, D.latest);
  if (m === 'beam') return [npFact('Stood for a beam', ok(R.beam.v) ? `${f1(R.beam.v)} loom-h a day` : '—', ok(R.beam.v) ? `all looms together, ${npWhen(P)}` : npGap(none)), ...npStand(), far && far.v > 0 ? npFact('Stood longest', `${npHrT(far.v)} h a day`, npLoomQ(far), open(far)) : null];
  const unk = !none && !(S && ok(S.pk)) ? npNoMin(m) : null, n0 = new Set(rows.map((r) => r.l)).size, of = `${npBy(m) ? npBy(m).trim() + ', ' : ''}${npBasis()}, ${rows.length > n0 ? `of ${f0(rows.length)} rows: one for each loom and quality` : `of ${npUnitN(rows.length, 'looms')}`}`, ref = m === 'eff' ? 'the 90% line'.replace('90', f0(EFF_BAD())) : 'each quality\'s benchmark';
  const amt = npFact(air ? 'Air over the benchmark' : 'Picks lost a day', S && ok(S.pk) ? npSvT(m, S.pk) + (air && S.pk > 0 ? ' CFM' : '') : '—', none ? npGap(none) : unk ? npGap(unk) : `${lm}${S.pk > 0 && ok(S.pkLoom) ? `, ${npSvT(m, S.pkLoom)}${air ? ' CFM' : ''} a loom` : ''} · ${air ? 'an average of 24 hours, ' : ''}${m === 'weft' || m === 'warp' ? 'above' : m === 'air' ? 'over' : 'under'} ${ref}, ${npBasis()}`);
  const worth = !R.money ? null : npFact(air ? 'Excess air cost' : 'Worth', none || unk ? '—' : S.pk === 0 ? 'none' : R.wait ? '…' : ok(S.rs) ? `${npRs(S.rs)}${Math.abs(S.rs) < 0.5 ? '' : ' a day'}` : '—', none ? npGap(none) : unk ? npGap(unk) : S.pk === 0 ? (air ? 'no loom is over it, so nothing to price' : 'no picks are lost, so nothing to price') : R.wait ? 'loading the fabric masters'
    : ok(S.rs) ? [npGTag(S), [npCov(S, m), lm, npSavL(S, own).join(', '), `${npRs(S.loom)} a loom`].filter(Boolean).join(' · ')] : air ? npGap(npNoPr(m)) : `no loom that loses picks has a price in the period. ${NP_COV}`, !air && S && S.pk > 0 && !ok(S.rs) && !R.wait ? 'money/r-cov' : null);
  const off = npFact(m === 'eff' ? 'Under the line' : npUp(m) ? 'Under the benchmark' : 'Above the benchmark', none ? '—' : String(rows.filter((r) => r.bad).length), none ? npGap(none) : of);
  const furthest = far ? npFact('Furthest off', npBr(m) ? `${npGapT(m, far.v, far.b)} its benchmark` : npGapT(m, far.v, far.b), `${npBr(m) ? '' : `against ${m === 'eff' ? 'the line' : 'its benchmark'}, `}${npLoomQ(far)}, ${npBasis()}`, open(far)) : null;
  if (npBr(m)) return [amt, worth, off, furthest];
  if (!air) return [amt, worth, off, furthest, npPkF(b, P, keep, `${lm}, ${f0(savLoomPk(b))} a loom`)];
  const C = flComp(P), t = flTop()[0];
  return [R.money ? worth : amt, off, furthest, npFact('Compressor', C.n ? `${f0(C.kwh)} kWh a day` : '—', C.n ? `both widths${C.n < C.of ? `, on the ${C.n} of ${C.of} days with a reading` : ''}` : `no reading on ${C.of === 1 ? 'this day' : 'these days'}. Next: ${tcNext()}`, C.n ? 'floor-air/comp' : null),
    npFact('Main pressure', t ? `${f2(t.main)} kgf/cm²` : '—', t ? `the highest, on loom ${t.loom} (${npQN(t.hg)}), ${dfmt(D.latest)}` : pNoRead(D.latest), t ? 'floor-air/ladder' : null)];
}
// The quality that costs the most on this figure, and the way to its looms; none worse: said, with why when the figures are missing
function flLine(m, P, R) {
  const none = npWhyNone(R, P); if (none) return npVerdict(none[0], none[1]);
  const Q = R.quals.filter((x) => m === 'beam' ? x.v > 0 : x.sav && x.sav.pk > 0).sort((a, b) => m === 'beam' ? b.v - a.v : b.sav.pk - a.sav.pk), q = Q[0], ln = q && npUnitN(q.n, 'looms'), go = q && [npLink('open it for its looms, the worst first ›', npQAddr(q.w, q.hg))], no = m === 'beam' ? [] : R.looms.filter((r) => !r.sav);
  if (!q) return npBr(m) ? npLossV(R, 'tap another figure below.') : npVerdict(m === 'beam' ? 'No loom stood for a beam.' : no.length === R.looms.length ? npDayLeft(m, no) : `No loom${no.length ? ' that could be judged' : ''} was ${npUp(m) ? 'under' : 'over'} ${m === 'eff' ? 'the line' : 'its benchmark'} on ${low(NP_MS[m])} by any amount, on any day, ${npBasis()}.${no.length ? ` ${npDayLeft(m, no)}` : ''}`, no.length ? 'see By loom, further down.' : 'tap another figure below.');
  if (m === 'beam') return npVerdict(`${npQW(q)} stood longest for beams: ${npHrT(q.v)} loom-h a day, its ${ln} together.`, go);
  const what = m === 'air' ? 'draws the most air over its benchmark' : `loses the most picks to ${npBr(m) ? '' : 'low '}${low(NP_MS[m])}`, ref = m === 'eff' ? `the line of ${npFmt(m, q.b)}` : `a benchmark of ${npFmt(m, q.b)}`;
  if (q.worse > 0) return npVerdict(`${npQW(q)} ${what}: ${npFmtU(m, q.v)} against ${ref}, on ${ln}, ${npBasis()}.`, go);
  const k = new Set(q.looms.filter((x) => x.sav && x.sav.pk > 0).map((x) => x.l)).size;   // its average is at the benchmark or better, and some of its looms, on some of the days, are not
  return npVerdict(`${npQW(q)} ${what}, though ${q.n === 1 ? 'its one loom stands' : `together its ${ln} stand`} at ${npFmtU(m, q.v)} against ${ref}: ${q.n === 1 ? 'it was' : k === q.n ? 'each was' : `${k} of them ${k === 1 ? 'was' : 'were'}`} ${npUp(m) ? 'under' : 'over'} it, by any amount, on ${P.days.length === 1 ? 'the day' : 'some of the days'}, ${npBasis()}.`, go);
}

// ================================================================ 2. Day by day, with the day picked beside it
const FL_WK = {eff: ['%', 'points'], rpm: ['RPM'], erpm: ['RPM'], weft: ['per 100k machine picks'], warp: ['per 100k machine picks'], air: ['CFM'], beam: ['loom-h a day']};
// This week against last week on the page's width (checklist row 196): the days of each 7 together, worked as the tiles are
function flWeek(m, keep) {
  const fig = (ds) => { const L = ds.slice().sort(); return npMemo(`wk|${L.join()}|${npKey(keep)}`, () => npKpi({k: 'week', T: L[L.length - 1], days: L, w: L.length === 1 ? 1 : L.reduce((a, d) => a + cqDayWt(D, d), 0), each: false}, keep))[m]; };
  return wkPill(wkBy(days0(), D.latest, (d) => d, fig, npUp(m) ? 'up' : 'down'), {what: `${NP_MS[m]}${W === 'all' ? '' : `, ${npWd()}`}`, fmt: (v) => npFmt(m, v).replace('%', ''), unit: FL_WK[m][0], dunit: FL_WK[m][1]});
}
function flChart(m, P, keep) {
  const ds = npChDays(P), pr = npPrior(P, keep), ref = pr ? npMemo(`k|before ${P.k}|${npKey(keep)}`, () => npKpi(pr, keep))[m] : null, f = (x) => npFmtU(m, x) + (m === 'beam' ? ' loom-h' : m === 'rpm' || m === 'erpm' ? ' RPM' : ''), gap = m === 'beam' ? `${npNoBeam(ds, true)}. Next: ${beamSave()}.` : 'No figure on these days. Next: pick another period above.';
  return npSec('ldg', 'chart', `${NP_MS[m]}, day by day`, `${dfmt(ds[0])} to ${dfmt(ds[ds.length - 1])}, ${npWd()}${ok(ref) ? ` · dashed: ${pr.txt}${P.k === '1' ? ' ' + dfmt(P.T) : ''}, ${f(ref)}` : ''} · tap a day`,
    npChart({name: NP_MS[m], days: ds, v: npDaily({...P, days: ds}, keep, m), f, ax: (x) => npFmt(m, x), ref, half: (d) => cqDayWt(D, d) === 0.5, bad: (x) => m === 'beam' || !ok(ref) ? false : npUp(m) ? x < ref : x > ref, sel: npDaySel(ds, P), pick: (d) => npPickDay(d, P), stops: npStopsOf(ds, keep), none: gap}), flWeek(m, keep));
}

// ================================================================ 3. What sits behind one figure
const flRef = (m, w, hg) => { const t = tgt(w, hg); return {best: bestVal(w, hg, m), tg: m === 'erpm' ? tgtE(w, hg) : t && ok(t.rpm) ? t.rpm : null}; };
// A target over the best any loom has reached in a day says so, wherever a target is read here
const flNo = (tg, best) => ok(tg) && ok(best) && best < tg, flTg = (t, tg, best) => flNo(tg, best) ? [t, el('small', {class: 'bad', text: 'never reached'})] : [t];
const FL_NOB = ['No best yet: none of its looms has run long enough in one day.', 'look again in a few days.'], flBest = (r, m) => ok(r.best) ? bmBtn(npFmt(m, r.best), r.w, r.hg, m, {kind: 'best'}) : npDash(FL_NOB);
const flNoT = () => ['No target set.', isPlant() ? 'ask the owner.' : 'set one on Targets.'];
// RPM and effective RPM: a target no loom has ever reached, in one day, asks for more than the cloth has shown (checklist row 53)
function flTargets(m) {
  const P = npP('14'), R = npRows(m, P, npKeepF()), rows = R.quals.filter((r) => r.hg !== 'Unassigned').map((r) => ({...r, ...flRef(m, r.w, r.hg)})), no = (r) => flNo(r.tg, r.best), n = rows.filter((r) => !ok(r.tg)).length;
  const num = (k, h, s, t, o = {}) => ({k, h, s, v: (r) => ok(r[k]) ? r[k] : null, t, ...o});
  return npSec('', 'extra', 'Targets, and the best reached', `${NP_MS[m]}, ${npWd()} · tap a best for the loom-day behind it`,
    rows.length ? npTable({key: `floor-${m}-tgt`, rows, unit: 'qualities', find: 'Find a quality', sort: ['off', 'desc'], lose: no, loseT: 'Only targets never reached', row: (r) => npGo(npQAddr(r.w, r.hg)), cols: [{k: 'qual', h: 'Quality', left: true, v: (r) => npQN(r.hg).toLowerCase(), t: npQCell}, num('v', 'Now', '14 days', (r) => npValT(m, r)), num('b', 'Benchmark', null, (r) => ok(r.b) ? npFmt(m, r.b) : npDash(npRowWhy(m, r)), {hide: true}),
      num('best', 'Best', 'one loom, one day', (r) => flBest(r, m)), num('tg', 'Target', m === 'erpm' ? `${f0(erpmTgt() * 100)}% of target RPM` : 'set for the quality', (r) => ok(r.tg) ? flTg(npFmt(m, r.tg), r.tg, r.best) : npDash(flNoT())),
      {k: 'off', h: 'Best against target', s: '%', hide: true, v: (r) => gapWorse('rpm', r.best, r.tg), t: (r) => ok(gapWorse('rpm', r.best, r.tg)) ? wkS(-gapWorse('rpm', r.best, r.tg), 1) + '%' : npDash(ok(r.tg) ? FL_NOB : flNoT())}]}) : npEmpty(P, R),
    n ? el('p', {class: 'ldn', text: `${npUnitN(n, 'qualities')} with no target RPM. Next: ${isPlant() ? 'ask the owner to set them' : 'set them on Targets'}.`}) : null, fxIsAdmin() ? npLink('Change a target ›', 'fix/f-tgt') : null);
}
// Air: main pressure, which the highest loom sets for the whole floor, and what the compressor drew (audit change 20)
function flAir(P) {
  const L = flTop(), a = L[0], b = L[1], C = flComp(P), A = flK({...P}, npKeepF()), day = cfmDay(D.latest), fig = (k, v, n) => npFact(k, v, n), money = npRsOk('air');
  const press = npSec('flk', 'extra', 'Main pressure', `kgf/cm², each loom's highest on ${dfmt(D.latest)}, both widths`, !a ? el('p', {class: 'empty', text: pNoRead(D.latest)}) : el('dl', {class: 'ldfacts in'}, fig('Now', f2(a.main), 'the highest loom sets it for the whole floor'), npFact('Held by', npLoomQ({l: a.loom, hg: a.hg}), `${a.width} cm`, () => openLoom(a.loom, D.latest)), b ? fig('Without that loom', f2(b.main), `the next highest: loom ${b.loom} (${npQN(b.hg)})`) : null),
    a ? npRank(L.slice(0, 6).map((l) => ({n: loomLink(l.loom, D.latest, `Loom ${l.loom}`, {looms: L.map((x) => x.loom)}, {beside: true}), s: `${npQN(l.hg)}${ok(l.bm) ? ` · benchmark ${f2(l.bm)}` : ''}`, v: l.main, t: f2(l.main), ref: ok(l.bm) ? l.bm : null, bad: ok(l.bm) && l.main > l.bm + LIM('pressure_tol_kgf')})), ['Loom', 'kgf/cm²']) : null,
    a ? el('p', {class: 'ldn', text: `Upright line: the quality's benchmark. Red: more than ${LIM('pressure_tol_kgf')} over it.`}) : null, npLink('Floor ladder: which loom to bring down first ›', 'floor-air/ladder'));
  const comp = npSec('flc', 'compr', 'Air and compressor', npSpan(P), el('dl', {class: 'ldfacts in'}, fig('Compressor', C.n ? `${f0(C.kwh)} kWh` : '—', C.n ? `a day, both widths${C.n < C.of ? `, on the ${C.n} of ${C.of} days with a reading` : ''}` : `no reading on ${C.of === 1 ? 'this day' : 'these days'}. Next: ${tcNext()}`),
    money && C.n ? fig('Its cost', ok(C.rs) ? npRs(C.rs) : '—', ok(C.rs) ? 'a day, at each day\'s own rate' : `${C.n === 1 ? 'no power rate for this day' : 'not every one of these days has a power rate'} yet. Next: ${tcNext()}`) : null, fig('Air a loom', A && ok(A.air) ? `${npFmt('air', A.air)} CFM` : '—', A && ok(A.air) ? `while running, ${npWd()}` : `no CFM reading, ${npWd()}. Next: ${tcNext()}`), fig('Air on the floor', day && day.now > 0 ? `${f0(day.now)} CFM` : '—', day && day.now > 0 ? `an average of 24 hours, ${npWd()}, ${dfmt(D.latest)}` : `no CFM reading on ${dfmt(D.latest)}, ${npWd()}. Next: ${tcNext()}`)),
    airOffNote((D.loomdays || []).filter((x) => inW(x.width) && (x.date === D.latest || P.days.includes(x.date)))), npLink('Air and compressor, day by day ›', 'floor-air/comp'));
  return el('div', {class: 'ldrow b'}, press, comp);
}

// Weft: which yarn the picks were lost on (each loom goes with the yarn it wove most of, so the yarns add up to the header)
function flYarns(P, keep, R) {
  const G = new Map(), Y = new Map(), say = R.money ? 'most rupees first' : 'most picks lost first', sec = (...x) => npSec('', 'extra', 'By weft yarn', `${npWhen(P)} · ${say}`, ...x), none = npWhyNone(R, P);
  if (none) return sec(el('p', {class: 'empty', text: npGap(none)}));
  if (!Array.isArray(D.warp_links)) return sec(el('p', {class: 'empty', text: 'The weft yarns are not in this day\'s data yet. Next: nothing to do; they come with the next daily run.'}));
  for (const r of R.looms) { const y = yarnOfRow(D.warp_links, r); G.set(`${r.l}|${r.w}|${r.hg}`, y.k); if (!Y.has(y.k)) Y.set(y.k, {...y, w: y.k === 'no' ? null : r.w, R: [], whys: new Map()}); const o = Y.get(y.k); o.R.push(r); if (y.why) o.whys.set(y.why, (o.whys.get(y.why) || 0) + (r.picks || 0)); }
  const T = savTable(D, P, R.looms.filter((o) => ok(o.pk)), keep, G), S = new Map(T.groups.map((g) => [g.k, g]));
  const rows = [...Y.values()].map((y) => { const A = cqAgg(D, y.R.flatMap((r) => r.recs), cqBasis()), s = S.get(y.k); return {hg: y.name || 'Weft yarn not known', w: y.w, y, v: A.A && !A.low ? A.A.weftRate : null, h: A.h, low: A.low, n: new Set(y.R.map((r) => r.l)).size, sav: s && s.rows.length ? s : null, gone: !A.A && !A.low};  });
  const why = (W) => { const G = new Map(); for (const [k] of [...W].sort((a, b) => b[1] - a[1]).slice(0, 3)) { const n = yarnNext(k, !isPlant()); if (!G.has(n.next)) G.set(n.next, []); G.get(n.next).push(n.why); } return [...G].map(([n, L]) => el('small', {text: `${npSentence(L.join('; '))}. Next: ${n}.`})); };   // each reason with its own next step, the one on most picks first
  const name = (r) => { const q = [...new Map(r.y.R.map((x) => [`${x.w}|${x.hg}`, x])).values()].sort((a, b) => (b.picks || 0) - (a.picks || 0)), X = q.slice(0, 3);
    return [el('b', {text: r.hg}), el('small', {}, r.w ? `${r.w} cm · ` : '', X.flatMap((x, i) => [i ? ', ' : null, x.hg === 'Unassigned' ? 'no head group' : el('button', {type: 'button', class: 'lk', text: npQN(x.hg), 'aria-label': `${npQN(x.hg)}, ${x.w} cm: open its page`, onclick: () => npGo(npQAddr(x.w, x.hg))})]).filter(Boolean), q.length > 3 ? ` and ${q.length - 3} more` : ''),
      ...(r.y.k === 'no' ? why(r.y.whys) : [])].filter(Boolean); };
  return sec(npTable({key: 'floor-weft-yarn', rows, unit: 'yarns', find: 'Find a yarn', facets: ['w'], sort: npSort(R), lose: npLose('weft'), tot: npTot(R), cols: [{k: 'qual', h: 'Weft yarn', left: true, v: (r) => r.hg.toLowerCase(), t: name}, {k: 'v', h: 'Weft breaks', s: 'per 100k machine picks', v: (r) => r.v, t: (r) => ok(r.v) ? f2(r.v) : npDash(npRowWhy('weft', r))}, {k: 'n', h: 'Looms', s: 'ran', hide: true, v: (r) => r.n, t: (r) => String(r.n)}, ...npSavCols(R, false, 'its own picks')]}),
    el('p', {class: 'ldn', text: 'Picks lost are against each quality\'s own benchmark. A yarn is woven on few qualities, so many breaks can be the quality as much as the yarn: compare its looms by quality above.'}), npLink('What is behind the weft breaks: yarn, beam, line, restart ›', 'floor-weft/wbehind'));
}
// Warp: beams numbered in a row that break together (one warping job, app audit change 30), and the beams on the looms, the furthest over their beam line first
function flBeams(P) {
  const V = beamLives(D), file = V.ok && V.from, RN = file ? beamRunsNow(D, (b) => inW(b.width)) : {runs: []}, X = RN.runs, line = (b) => beamLine(b.width, b.hg), B = beamsOn(P.days).beams.map((b) => ({b, x: b.rate / line(b)})).sort((p, q) => q.x - p.x), over = B.filter((o) => o.x > 1).length;
  const runs = npSec('flk', 'extra', 'Beams in a row that break', file ? `the beams on the looms, ${npWd()}` : null, ...(!file ? [el('p', {class: 'empty', text: `No beam balance file read yet, so the beams cannot be told apart. Next: ${beamSave()}.`})]
    : !X.length ? [el('p', {class: 'empty', text: RN.gap ? beamGapNote() : 'No run of bad beams is on the looms. Next: for a single bad beam see Break rate by beam.'})]
      : X.slice(0, 2).flatMap((r) => [el('p', {class: 'flbig', text: `Beams ${beamRunNames(r)} on ${r.hg}, ${r.width} cm, are numbered in a row and break together: most likely one warping problem, not ${npUnitN(r.beams.length, 'looms')}.`}), el('p', {class: 'ldn', text: `${runWhy(r)}.`}), beamRunTable(r, 'floor-run-' + r.id)])),
  X.length ? el('p', {class: 'ldn', text: `Next: check the beams first, then the looms.${X.length > 2 ? ` ${npUnitN(X.length - 2, 'more runs')} under All analysis.` : ''}`}) : null, npLink('Every run, with the rule ›', 'floor-warp/wrow'));
  const rate = npSec('flc', 'beams', 'Break rate by beam', 'warp breaks per 100k machine picks, since each went on, over the days held here', !B.length ? el('p', {class: 'empty', text: RN.gap ? beamGapNote() : 'No beam on these looms has a break rate in the period. Next: pick a longer period above.'})
    : npRank(B.slice(0, 8).map(({b, x}) => ({n: `Beam ${b.beam || 'no number'}`, s: [loomLink(b.loom, D.latest, `Loom ${b.loom}`, {looms: B.map((o) => o.b.loom)}, {beside: true}), ` · ${npQN(b.hg)}`], v: b.rate, t: f2(b.rate), ref: line(b), bad: x > 1})), ['Beam', 'Per 100k']),
  B.length ? el('p', {class: 'ldn', text: `Upright line: the beam line, ${S().warp_multiple || 2} times the quality's median and at least ${S().warp_min_rate || 3}. ${over ? `${over} of ${npUnitN(B.length, 'beams')} ${over === 1 ? 'is' : 'are'} past it, in red.` : `None of the ${npUnitN(B.length, 'beams')} is past it.`}`}) : null, npLink('Every beam, over a period of its own ›', 'floor-warp/wbeam'));
  return el('div', {class: 'ldrow b'}, runs, rate);
}
// Beam changes: every one in the period, the newest first, and the changes of quality by pair
function flChanges(P, keep) {
  const C = beamChanges(D, P, keep), Q = cqReady() ? cqPairs(D, pageChg(D, P), inW) : null, span = npSpan(P) + (P.each ? ', that one included' : ''), see = 'see Other lost time, loom by loom, under Efficiency.', told = (k) => ({t: (r) => !ok(r[k]) ? npDash(['Its hours are not told.', see]) : r.nh < r.n ? [f1(r[k]), el('small', {text: `hours known for ${r.nh} of ${r.n}`})] : f1(r[k])}), num = (k, h, s, t, o = {}) => ({k, h, s, v: (r) => r[k], t: (r) => ok(r[k]) ? t(r[k]) : npDash(['Its hours are not told.', see]), ...o});
  const gap = C.none.length ? el('p', {class: 'ldn', text: `${npNoBeam(C.none)}: a beam changed then is not in the list. Next: ${beamSave()}.`}) : null;
  const L = npSec('flk', 'extra', 'Beams changed', `${span} · the newest first`, !C.days.length ? el('p', {class: 'empty', text: `${npNoBeam(P.days, true)}. Next: ${beamSave()}.`}) : !C.rows.length ? el('p', {class: 'empty', text: 'No beam was changed on these looms in the period. Next: pick a longer period above.'})
    : npTable({key: 'floor-beam-chg', rows: C.rows, unit: 'changes', find: 'Find a loom or quality', sort: ['at', 'desc'], row: (r) => openLoom(r.l, r.day), cols: [{k: 'loom', h: 'Loom', left: true, v: (r) => r.l, t: npLCell}, {k: 'at', h: 'Changed', s: 'day, shift', v: (r) => r.day + r.sh, t: (r) => [`${dfmt(r.day)}, ${r.sh}`, r.early ? el('small', {text: 'early'}) : null].filter(Boolean)}, num('h', 'Stood', 'h, the whole stop', f1),
      {k: 'from', h: 'Quality before', hide: true, v: (r) => r.from || '', t: (r) => r.from ? npQN(r.from) : !r.gap ? 'the same' : npDash(r.gap === 'after' ? ['No shift run since the change is in the data yet.', 'look again tomorrow.'] : ['No shift run before the change is in the data.', 'nothing to do; later changes will have it.'])}]}), C.days.length ? gap : null, C.rows.some((r) => r.early) ? el('p', {class: 'ldn', text: 'Early: a new beam went on while the old one still had metres on it.'}) : null, npLink('Gating plan, the next 7 days ›', 'today/gating'));
  const R = npSec('flc', 'pairs', 'Changeovers by pair', span, !Q ? el('p', {class: 'empty', text: 'This day\'s data does not hold each shift\'s rows, so the hours of a change are not known. Next: nothing to do; it comes with the next daily run.'}) : !Q.rows.length ? el('p', {class: 'empty', text: 'No loom changed its quality in the period. Next: pick a longer period above.'})
    : npTable({key: 'floor-beam-pairs', rows: Q.rows.map((r) => ({...r, w: r.width, to: r.to, hg: `${r.from} → ${r.to}`})), unit: 'pairs', find: 'Find a quality', facets: ['w'], sort: ['n', 'desc'], row: (r) => npGo(npQAddr(r.w, r.to)), cols: [{k: 'qual', h: 'From → to', left: true, v: (r) => r.hg.toLowerCase(), t: (r) => [npQN(r.from), ' → ', el('button', {type: 'button', class: 'lk npwrap', text: npQN(r.to), 'aria-label': `${npQN(r.to)}, ${r.w} cm: open its page`, onclick: () => npGo(npQAddr(r.w, r.to))}), el('small', {text: `${r.w} cm`})]}, num('n', 'Times', null, String), num('avg', 'Each', 'h, average', f1, told('avg')), num('tot', 'Together', 'h', f1, {hide: true, ...told('tot')})]}),
  Q && Q.untold ? el('p', {class: 'ldn', text: `${Q.untold} of the ${Q.n} change${Q.n === 1 ? '' : 's'} ${Q.untold === 1 ? 'has' : 'have'} no hours told: the loom stood over ${CQ_IDLE / 2} days before the new quality, so its waiting is not the change's. The hours here leave ${Q.untold === 1 ? 'it' : 'them'} out. Next: ${see}`}) : null,
  npLink('The median and every loom of each pair, over a period of its own ›', 'floor-beam/cpairs'));
  return el('div', {class: 'ldrow b'}, L, R);
}
// Efficiency: the looms that stood most for no weft, warp or beam: other stops, and powered down
function flOther(P, keep, R) {
  const E = new Map(), A0 = pageLost(D, P, keep), rows = A0.filter((r) => r.all >= 0.05), few = A0.length - rows.length, none = npWhyNone(R, P); for (const r of R.looms) { if (!E.has(r.l)) E.set(r.l, []); E.get(r.l).push(...r.recs); }
  for (const r of rows) { const A = E.has(r.l) ? cqAgg(D, E.get(r.l), cqBasis()) : null; r.v = A && A.A && !A.low ? A.A.eff : null; }
  const H = beamHours(D), nb = P.days.filter((d) => !H.ok || !H.days.includes(d));   // a day with no beam balance file: its beam stops cannot be told apart
  const n = rows.length, sum = (k) => [f1(A0.reduce((a, r) => a + r[k], 0)), el('small', {text: 'loom-h'})], h = (k, t, s, o = {}) => ({k, h: t, s, v: (r) => r[k], t: (r) => f1(r[k]), ...o});
  return npSec('', 'extra', 'Other stops and powered down', `${npWhen(P)} · hours a day, the most first`, !A0.length ? el('p', {class: 'empty', text: none ? npGap(none) : 'No loom has a record of its hours in the period. Next: pick another period above.'}) : !n ? el('p', {class: 'empty', text: 'No loom stood on other stops or powered down in the period. Next: nothing to do.'})
    : npTable({key: 'floor-eff-other', rows, unit: 'looms', find: 'Find a loom or quality', sort: ['all', 'desc'], row: (r) => openLoom(r.l, D.latest, npListOf('floor-eff-other')), tot: {loom: 'All of them', other: sum('other'), off: sum('off'), all: sum('all')},
      cols: [{k: 'loom', h: 'Loom', left: true, v: (r) => r.l, t: npLCell}, h('other', 'Other stops', 'h a day'), h('off', 'Powered down', 'h a day'), h('all', 'Together', 'h a day'), {k: 'v', h: 'Efficiency', s: '%', hide: true, v: (r) => r.v, t: (r) => ok(r.v) ? npFmt('eff', r.v) : npDash(['It did not run enough for a figure.', 'pick a longer period.'])}]}),
    el('p', {class: 'ldn', text: 'Other stops: stopped, and not for weft, warp or a beam. Under the quality the loom was on last.' + (few && n ? ` ${npUnitN(few, 'looms')} with under 0.1 h ${few === 1 ? 'is' : 'are'} in the total alone.` : '') + (nb.length ? ` ${npNoBeam(nb, nb.length === P.days.length)}, so the beam stops of ${nb.length === 1 ? 'that day' : 'those days'} are in these hours. Next: ${beamSave()}.` : '')}), npLink('Other lost time, with its causes ›', 'floor-eff/other'), npLink('Where the 24 hours went, day by day ›', 'floor-eff/day24'));
}

// ================================================================ 4. The page
const FL_EXTRA = {eff: 'Other stops', rpm: 'Targets', erpm: 'Targets', weft: 'By weft yarn', warp: 'Beams in a row', air: 'Main pressure', beam: 'Beams changed'};
function pageFloor() {
  if (!npHasPer(npPer())) return npPageEl(TAB, npHead({h: 'Floor', sub: NP_MS[npMeas()], small: NP_PN[npPer()].toLowerCase()}), null, npOlder(NP_MS[npMeas()], 'this period reaches further back than the last 14 days'));
  const m = npMeas(), P = npP(npPer()), keep = npKeepF(), R = npRows(m, P, keep), d = npDaySel(npChDays(P), P);
  return npPageEl(TAB, npHead({h: 'Floor', sub: NP_MS[m], small: npWhen(P), hint: 'Pick a figure below. A quality\'s row opens its page, a loom\'s row the loom\'s own page', facts: flFacts(m, P, keep, R), time: npTime(P, keep)}),
    npBars([['line', 'In one line'], ['tiles', 'Seven figures'], ['chart', 'Day by day'], ['qual', 'By quality'], ['loom', 'By loom'], ['extra', FL_EXTRA[m]], ['t24', '24 hours']], true), flLine(m, P, R),
    npTiles(Object.keys(NP_MS), P, keep, m, (x) => 'floor-' + x, {of: {}, follow: 'The days and the tables follow'}), el('div', {class: 'ldrow'}, flChart(m, P, keep), npDayCard(d, npDayLooms(m, d, keep))), npByQual(m), npByLoom(m),
    npPart() ? npOlder(FL_EXTRA[m]) : m === 'air' ? flAir(P) : m === 'weft' ? flYarns(P, keep, R) : m === 'warp' ? flBeams(P) : m === 'beam' ? flChanges(P, keep) : m === 'eff' ? flOther(P, keep, R) : flTargets(m));
}

// ================================================================ 5. The cards of CFM, Effective RPM, Pressure, and parts of Actions, Benchmarks and Targets, under All analysis
// RPM against its benchmark, best and target, by loom or by quality, on the comparison cards' own period (Benchmarks' RPM and Actions' speed, in one card). The chart's own switch picks the reference, and the table under it follows
let FL_ALL = false;
function flVsRpm() {
  const hg = bv('rpm') === 'hg', P = perOf('erpmcmp', !hg), recs = P.one ? latestRecs() : perRows(P), by = new Map(), o = {step: 50, labelEvery: 100, axis: 'RPM, machine picks a minute while running', axisShort: 'RPM', aria: `RPM ${hg ? 'by quality' : 'per loom'}: current against benchmark, best and target`, dec: 0, exSign: '−', gapId: hg ? 'rpm-hg' : 'rpm-loom', unit: 'RPM'}, key0 = brefKey(o);
  const row = (x, v, more) => { const has = x.hg !== 'Unassigned', b = has ? bench(x.width, x.hg) || {} : {}, r = has ? flRef('rpm', String(x.width), x.hg) : {}, y = {x, w: String(x.width), hg: x.hg, v, bm: ok(b.rpm) ? b.rpm : null, best: r.best, tg: r.tg, ...more}, ref = brefVal(y, key0); return {...y, ref, ex: ok(ref) ? Math.max(0, ref - v) : null}; };
  if (hg) for (const x of recs) { if (x.hg === 'Unassigned') continue; const k = key(x.width, x.hg); if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  const L = (hg ? [...by.values()].map((G) => { const x = G[0], A = agg(G); return row(x, A.rpm, {x: null, n: A.looms, label: `${x.hg} · ${x.width}`, open: () => openHg(x.hg, x.width, D.latest), tip: `${x.hg}, ${x.width} cm · ${npUnitN(A.looms, 'looms')}`}); }) : hgfKeep(recs, (x) => x).map((x) => row(x, x.rpm, {n: 1}))).sort((a, b) => (b.ex ?? -1) - (a.ex ?? -1) || a.v - b.v);
  const cut = !hg && !FL_ALL && L.length > 25, unit = P.one ? 'looms' : 'loom rows', q = (r) => el('span', {}, hgLink(r.hg, r.w, D.latest), el('div', {class: 'note', text: `${r.w} cm`})), c = (v, r, kind) => ok(v) ? bmBtn(f0(v), r.w, r.hg, 'rpm', kind ? {kind} : undefined) : '—', mx = gapMax(L.map((r) => r.ex));
  return card(`Current vs benchmark, best and target, ${hg ? 'by quality' : 'by loom'}`, `RPM while running · ${P.span}`, el('div', {class: 'toolbar'}, bvSeg('rpm'), hgfBar(recs, {hgView: hg})), lPerBar('erpmcmp', P.all, {P, lw: !hg, label: 'Period for the comparison cards', also: 'the same period as the effective RPM comparison cards'}),
    !L.length ? hgf() && !hg ? perHgfEmpty(P) : P.one ? el('p', {class: 'empty', text: 'No loom with a figure on this day. Next: pick another day with the date chip.'}) : perEmpty(P)
      : [refBars(L, {...o, limit: cut ? 25 : 0}), hg || L.length <= 25 ? null : el('button', {class: 'link', type: 'button', text: FL_ALL ? 'Show the first 25' : `Show all ${L.length} ${unit}`, onclick: (e) => { FL_ALL = !FL_ALL; redrawCard(e.currentTarget); }}),
        table([hg ? 'Quality' : 'Loom', hg ? ['Looms', 'ran'] : 'Quality', ['Now', 'RPM'], ['Benchmark', 'RPM'], ['Best', 'one loom, one day'], ['Target', 'RPM'], ['Shortfall', `RPM below the ${BREF_WORD[key0]}`]], L.map((r) => [hg ? q(r) : perLink(r.x), hg ? r.n : q(r), f0(r.v), c(r.bm, r), c(r.best, r, 'best'), ok(r.tg) ? sortAs(el('span', {}, flTg(f0(r.tg), r.tg, r.best)), r.tg) : '—', ok(r.ref) ? gapCell(r.ex > 0.5 ? '−' + f0(r.ex) : '0', r.ex > 0.5 ? r.ex : 0, mx, {one: true, tone: 'bad'}) : sortAs('—', null)]), hg ? [1, 2, 3, 4, 5, 6] : [2, 3, 4, 5, 6])],
    P.one ? null : perRowsNote(P, {add: ''}));
}
// Every target beside what the quality does now, to read (they are set on Fix)
function flTgtAll() {
  const P = npP('14'), R = npRows('erpm', P, npKeepF()), AR = new Map(npRows('air', P, npKeepF()).quals.map((r) => [key(r.w, r.hg), r.v])), rows = R.quals.filter((r) => r.hg !== 'Unassigned' && r.A).map((r) => { const t = tgt(r.w, r.hg) || {}; return {...r, ct: ok(t.cfm) ? t.cfm : null, rt: ok(t.rpm) ? t.rpm : null, et: tgtE(r.w, r.hg), cn: AR.get(key(r.w, r.hg)) ?? null, rn: r.A.rpm, en: r.A.erpm, best: bestVal(r.w, r.hg, 'erpm'), bestR: bestVal(r.w, r.hg, 'rpm')}; });
  const c = (k, h, s, f, hide, best) => ({k, h, s, hide, v: (r) => r[k], t: (r) => ok(r[k]) ? flTg(f(r[k]), best ? r[k] : null, best && r[best]) : npDash(k.endsWith('n') ? ['No figure in its loom files for the 14 days.', 'look again tomorrow.'] : flNoT())});   // …n: what it does now
  return [el('p', {class: 'ldn', text: `The columns with "now" (on a phone: Every column, under the table) are the last 14 days, ${npWd()}, ${npBasis()}. Main pressure is not here: its target is the quality's best, not one that is set.`}), rows.length ? npTable({key: 'floor-tgt-ro', rows, unit: 'qualities', find: 'Find a quality', first: 20, sort: ['qual', 'asc'], lose: (r) => flNo(r.et, r.best) || flNo(r.rt, r.bestR), loseT: 'Only targets never reached', row: (r) => npGo(npQAddr(r.w, r.hg)),
    cols: [{k: 'qual', h: 'Quality', left: true, v: (r) => npQN(r.hg).toLowerCase(), t: npQCell}, c('ct', 'Target CFM', 'while running', f1), c('cn', 'CFM now', '14 days', f1, true), c('rt', 'Target RPM', null, f0, false, 'bestR'), c('rn', 'RPM now', '14 days', f0, true), c('et', 'Target effective RPM', `${f0(erpmTgt() * 100)}% of target RPM`, f0, false, 'best'), c('en', 'Effective RPM now', '14 days', f0, true)]}) : npEmpty(P, R), npAirNote(P, npKeepF()), fxIsAdmin() ? npLink('Change a target ›', 'fix/f-tgt') : null];
}
// What the air of one quality or one loom cost the compressor, day by day (View all trends' own card: checklist row 185), beside the floor's
function flAirOf() {
  const st = TR['floor-comp'] || (TR['floor-comp'] = {subj: null}), top = hgChoices(false)[0]; if (!validSubj(st.subj, false)) st.subj = top ? {kind: 'hg', ...top} : null; if (!st.subj) return el('p', {class: 'empty', text: `No quality with a head group has run on the days held, so no day by day of one. Next: ${npAssign()}, or pick another day with the date chip above.`});
  return el('div', {class: 'flairof'}, el('h3', {text: 'The air of one quality or one loom'}), el('div', {class: 'toolbar'}, trSearch(st.subj, false, (s) => { st.subj = s; npRe('#a-comp .trsearch input'); }), perSeg(st.subj, () => npRe('#a-comp .flairof .seg button[aria-pressed="true"]'))), compTrendBlock(st.subj, trDates(st.subj).dates));
}
// The Power line of the costing (Costing's own card, checklist row 80) under it, for those who see money here
function flPower() {
  if (!stMoney() || npNoRs()) return null;
  if (!COST) { if (!COST_LOADING && !COST_ERR) loadCosting(); return COST_ERR ? el('p', {class: 'err', text: `The costing could not be read: ${COST_ERR.replace(/\.$/, '')}. Next: press Refresh (the round arrow).`}) : el('div', {class: 'loading', text: 'Loading costing data…'}); }
  const d = cDays().filter((x) => x.date <= D.latest && x.power).pop();   // the costing of the page's day, or of the latest day before it, named over its column: never the day picked on Costing
  return d ? powerCard(d, null, dfmt(d.date), d) : el('p', {class: 'empty', text: `No costing on or before ${dfmt(D.latest)}, so no power line. Next: ${tcOwner() ? 'see Files per day on Data health' : 'tell the owner'}.`});
}
const flOf = (cards, k) => () => cards()[k]();
// The CFM cards go by the reference picked on them, As run; the header by the benchmark alone, on the basis picked: two questions, so two figures, said where both can be read
const flAirIs = (day) => el('p', {class: 'ldn', text: `Excess here is against the reference picked ${day ? 'in Now against benchmark, best and target, CFM, above' : 'on the cards'} (now: ${low(REF_NAME[CMODE])}), As run. ${npRsOk('air') ? 'Excess air cost' : 'Air over the benchmark'} in the header is against the benchmark alone, ${cqName()}, each loom each day, so the two can differ.${day || npNoRs() ? '' : ' Worth: what the excess air costs.'}`});
Object.assign(NP_BUILT, {'vs-eff': () => [cardFn(actEffCard)], 'vs-rpm': () => [cardFn(flVsRpm)], 'vs-erpm': () => { const C = erpmCards(); return [C.vs(), C.cmp()]; }, 'vs-air': () => { const C = cfmCards(); return [flAirIs(), C.vs(), C.cmp(), cardFn(actCfmCard)]; }, 'tgt-ro': flTgtAll, 'rule-ro': () => [powerRuleCard()],
  'tr-eff': () => [cardFn(() => trendCard('np-eff', trendSubj0()))], 'tr-erpm': flOf(erpmCards, 'trend'), 'tr-air': flOf(cfmCards, 'trend'), 'tr-mx': flOf(pressCards, 'trend'), picksday: flOf(erpmCards, 'pday'), exday: () => [flAirIs(true), cfmCards().exday()], pday: flOf(pressCards, 'byday'),
  'wif-erpm': flOf(erpmCards, 'wif'), 'wif-air': flOf(cfmCards, 'wif'), 'wif-mx': flOf(pressCards, 'wif'), comp: () => [airCard(), flAirOf(), flPower()], ladder: flOf(pressCards, 'ladder'), 'vs-mx': () => { const C = pressCards(); return [C.vs(), C.cmp(), cardFn(actFloorCard)]; }, phold: flOf(pressCards, 'hold')});
// Stops, Warp breaks, and what belongs to the floor of Quality, Realisation and Effective RPM (MB10). The warp cards of one period share its buttons, as on their tab
const flWarp = (...ks) => () => { const C = warpCards(); return ks.flatMap((k) => C[k]()).filter(Boolean); };
// Every figure of one quality or one loom at once, as View all trends (the compressor and each loom-day are in its panel, which the last line opens)
// own (MB11): the quality of the page it is on; id: its card
function flTrAll(own, id = 'tr-all') {
  const st = own ? {subj: own} : TR['floor-all'] || (TR['floor-all'] = {subj: null}), top = hgChoices(false)[0]; if (!own && !validSubj(st.subj, false)) st.subj = top ? {kind: 'hg', ...top} : null; const s = st.subj;   // its own quality stays, whatever width is picked elsewhere
  if (!s) return el('p', {class: 'empty', text: `Nothing has run ${W === 'all' ? 'on any loom' : 'on this width'} in the last 30 days. Next: ${W === 'all' ? '' : 'pick Both widths above, or '}pick an earlier day with the date chip.`});
  const {dates} = trDates(s), w = Math.max(280, innerWidth >= 1024 ? Math.floor((trWidth('card') - 14) / 2) - 4 : trWidth('card') - 8), loom = s.kind === 'loom';
  const one = (k, t, w1 = w) => { const T = trSeries(s, k, 'bm', dates), big = () => pushView(() => trBigView(s, k, t, {mode: 'bm'})); return el('div', {class: 'fltr'}, el('div', {class: 'cardhead'}, el('h4', {text: t}), el('span', {class: 'note', text: T.M.unit})), drawTrend(T, {compact: true, width: w1, onPoint: big}), el('div', {class: 'trfoot'}, trSummary(T), el('button', {class: 'link', type: 'button', text: 'Full size ›', onclick: big}))); };
  return [el('div', {class: 'toolbar'}, own ? null : trSearch(s, false, (n) => { st.subj = n; npRe('#a-tr-all .trsearch input'); }), perSeg(s, () => npRe(`#a-${id} .seg button[aria-pressed="true"]`))), el('div', {class: 'trgrid'}, DASH_METRICS.map((k) => one(k, TM[k].label)), one(loom ? 'hours' : 'looms', loom ? 'Hours run, stopped, powered down' : 'Looms running', trWidth('card') - 8)),
    el('p', {class: 'note', text: `${subjName(s)}, ${dates.length === 1 ? dfmt(dates[0]) : `${dfmt(dates[0])} to ${dfmt(dates[dates.length - 1])}`}. Points are coloured against the latest benchmark, efficiency against its line. Next: tap a chart for its full size.`}), airOffNote((D.loomdays || []).filter((x) => dates.includes(x.date) && (loom ? x.loom === s.loom : x.hg === s.hg && String(x.width) === String(s.w)))), el('button', {type: 'button', class: 'link', text: 'The same with best and target, the compressor and every loom-day ›', onclick: () => openTrends(s, 'bm')})];
}
// Best quality for each loom width, on the comparison cards' own period
function flBestQ() { const P = perOf('erpmcmp', false); return [lPerBar('erpmcmp', P.all, {P, label: 'Period for the comparison cards', also: 'the same period as the effective RPM comparison cards'}), fxMixNote(P.one ? D.latest : {from: P.days[0], to: P.days[P.days.length - 1], span: P.span})]; }
const flWeft0 = () => { const r = wfGrades(D, D.latest).rows.filter((x) => inW(x.w) && x.gain > 0).sort((a, b) => b.gain - a.gain)[0]; return r ? {kind: 'loom', loom: r.l} : null; };   // as Stops: the loom that loses most to weft
Object.assign(NP_BUILT, {day24: () => [cardFn(stops24Card), cardFn(actOffCard)], other: () => [cardFn(lostCard)], wq: () => [cardFn(weftQCard)], wfix: () => [cardFn(weftFixCard)], wbehind: () => [cardFn(weftWhyCard)], 'tr-weft': () => [cardFn(() => trendCard('np-weft', flWeft0()))],
  'tr-warp': flWarp('trend'), wtype: flWarp('bar', 'type'), wqual: flWarp('kpis', 'bar', 'qual'), wloom: flWarp('bar', 'loom'), wflag: flWarp('flag'), wmed: flWarp('med'), wbeam: flWarp('bar', 'beam'), whist: () => [cardFn(beamHistCard)], wrow: () => [cardFn(beamRunCard)], cpairs: () => [cardFn(changeoverCard)],
  'tr-all': () => flTrAll(), realnow: () => { const C = erpmCards(); return C.real ? [C.real()] : null; }, bestprod: () => [cardFn(() => el('div', {class: 'card'}, flBestQ()))], bloss: () => [fxCardFn(() => fxBeamLossCard(render))]});
