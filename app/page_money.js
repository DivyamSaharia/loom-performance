// W2 Looms · app/page_money.js — Money, and the plant's Costing: Costing and Realisation on one page (MB chain MB12, Divyam, 25 Dec 2026; app audit changes 13, 21 and 22).
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step). The frame is frame.js's; every name here starts with pm.
// The figures are the old tabs' own: this file draws their cards where the page wants them (costCards in costing.js, fxCards in fabric.js) and four of its own. While Money is the page shown (pmOn), a card's
// period is the page's or its own (npCardPer), its days end on the date chip's day, and the figures of one day are those of the day tapped on the page (CDATE, as on Costing).
'use strict';
// ================================================================ 1. The page's days and each card's period
const pmOn = () => npPage() === 'money';
const PM_KEY = {any: 'm-any', cpp: 'm-cpp', rvc: 'm-rvc', types: 'm-type', fixvar: 'm-fixvar', trends: 'm-picks', line: 'm-lines', power: 'm-power', labour: 'm-labour', prodhg: 'm-production', hg: 'm-metq', stock: 'm-stock', bgrade: 'm-bgrade', fold: 'm-short', be: 'm-be',
  act: 'r-perq', cov: 'r-cov', trend: 'r-trend', by: 'r-loom', ot: 'r-time', earn: 'r-earn', wf: 'r-wf', width: 'r-width', days: 'r-days'};   // a card's period group on its old tab → its row under All analysis
// The periods a card can show: the last day alone where the card says something about one day; the two changeover periods where it lists looms (spec 1.3); B grade also over every day held
const PM_ONE = new Set(['fixvar', 'prodhg', 'act', 'cov', 'by', 'ot', 'earn', 'wf', 'width', 'days']), PM_EACH = {by: () => bv('fx-by') === 'loom', ot: () => bv('fx-ot') === 'loom', earn: () => FXEARNV === 'loom'};
NP_PN.all = 'All days';
const pmOf = (g) => [...PAGE_PER.filter((k) => k === '1' ? PM_ONE.has(g) : k === 'beam' || k === 'quality' ? !!PM_EACH[g] && PM_EACH[g]() : true), ...(g === 'bgrade' ? ['all'] : [])];
const pmDayNm = (g) => C_DAY[g] && pmDay() !== pmEnd() ? `The day picked, ${dfmt(pmDay().date)}` : NP_PN[1];   // the name of one day in a card's period list: on the two cards that can be of one day (C_DAY) it is the day picked
const pmK = (g) => npCardPer(PM_KEY[g], pmOf(g)), pmPer = (g) => ({1: 'day', dates: 'range'}[pmK(g)] || pmK(g)), pmPerCtl = (g) => npCardPerCtl(PM_KEY[g], pmOf(g), pmDayNm(g) === NP_PN[1] ? {} : {1: pmDayNm(g)});   // pmPer: in the old tabs' words
const pmDays = () => COST && typeof cDays === 'function' ? cDays().filter((d) => d.date <= D.latest) : [];
const pmEnd = () => pmDays().slice(-1)[0] || null, pmDay = () => { const L = pmDays(); return L.find((d) => d.date === CDATE) || L[L.length - 1] || null; };   // the last costing day, and the one the day's figures are of
// The days of a period k in a list of day records (a costing day, a B grade day): every card of the page holds the same days for the same period, the header too
function pmIn0(k, L, at = (x) => x.date) {
  const X = L.filter((x) => at(x) <= D.latest); if (k === '1') return X.slice(-1); if (k === 'all') return X; if (k === 'mtd') return X.filter((x) => at(x).slice(0, 7) === D.latest.slice(0, 7));
  const ds = npP(k).days; return ds.length ? X.filter((x) => at(x) >= ds[0] && at(x) <= ds[ds.length - 1]) : [];
}
const pmIn = (g, L, at) => pmIn0(pmK(g), L, at);
// The same as a span of days for the realisation analysis ({from, to, label, beam: each loom's own days}). The last day is the last costing day here too, so cost and profit are never of two days
function pmRange0(k, w = inW) {
  const t = D.latest; if (k === 'beam') { const B = perBeams(w); return {from: B.days[0] || t, to: t, label: 'each loom since its beam changeover', beam: B}; } if (k === 'quality') { const B = pmQuals(w); return {from: B.days[0] || t, to: t, label: 'each loom since its quality changeover', beam: B}; }
  if (k === '1') { const d = (pmEnd() || {}).date || t; return {from: d, to: d, label: dfmt(d)}; } if (k === 'mtd') return {from: t.slice(0, 7) + '-01', to: t, label: 'month to date'};
  const ds = npP(k).days, a = ds[0] || t, b = ds[ds.length - 1] || t; return k === 'dates' ? {from: a, to: b, label: `${dfmt(a)} to ${dfmt(b)}`} : {from: a, to: t, label: `${k} days to ${dfmt(t)}`};
}
const pmRange = (g) => pmRange0(pmK(g), g === 'earn' ? () => true : inW);   // What each quality earns is both widths; the cards of All analysis that follow a width have its buttons
const pmActDays = (all) => pmK('act') === '1' ? pmEnd() ? [pmEnd().date] : [] : pmIn('act', all, (d) => d);   // the days of Realisation and folded cost a pick, by quality (pages-looms.js perOf)
// Each loom since its own quality changeover, in the shape of perBeams: its days on the quality it runs now (loomChange, calc.js). q: only its rows on that quality count (fxBeamRows)
function pmQuals(w = inW) {
  const P = pagePer(D, D.latest, 'quality'), on = [...P.by.values()].filter((o) => w((D.machine[o.loom] || {}).width)).map((o) => ({loom: o.loom, hg: o.hg, days: o.days, w: o.w, cut: null, q: true, state: o.found ? 'on' : 'before', from: o.days[0], on: {day: o.days[0], sh: 'A'}})), n = on.map((o) => o.days.length);
  return {q: true, by: new Map(on.map((o) => [o.loom, o])), on, out: P.out.filter((l) => w((D.machine[l] || {}).width)), days: [...new Set(on.flatMap((o) => o.days))].sort(), span: !n.length ? 'no loom has run in the days held' : `each loom since its own quality changeover · ${Math.min(...n) === Math.max(...n) ? n[0] : `${Math.min(...n)} to ${Math.max(...n)}`} day${Math.max(...n) === 1 ? '' : 's'}`};
}
function pmQualNote(B, keep = () => true) {
  const bf = B.on.filter((o) => o.state === 'before' && keep(o.loom)).length, out = B.out.filter((l) => keep(l));
  return el('p', {class: 'note perbeam', text: `Each loom is counted over the days since it last changed quality, on the quality it runs now, so only averages, rates and amounts a day compare.${bf ? ` ${bf} loom${bf === 1 ? ' has' : 's have'} run one quality on every day held, so ${bf === 1 ? 'it is' : 'they are'} counted from the first.` : ''}${out.length ? ` No figure: ${out.length > 8 ? npUnitN(out.length, 'looms') : `loom${out.length === 1 ? '' : 's'} ${out.map((l) => loomQ(l, D.latest)).join(', ')}`}, which ran on none of them. Next: pick another period.` : ''}`});
}
// A costing day picked: on the Day list, on a point of a chart. From a card under All analysis the page goes to that day's two cards, as a click on Costing went to the top of the tab
const pmTo = (id) => { const e = document.getElementById('s-' + id); if (e) e.scrollIntoView({behavior: navReduced() ? 'auto' : 'smooth', block: 'start'}); };
function pmPick(d, far) { const E = pmEnd(); if (!pmDays().some((x) => x.date === d)) return; CDATE = E && d === E.date ? '' : d; render(); if (far) pmTo('goes'); }
function pmDayCtl() {
  const L = pmDays(), E = pmEnd(), c = pmDay(); if (!c) return null;
  return el('div', {class: 'tools pmday'}, el('label', {class: 'pick'}, el('span', {class: 'ldn', text: 'Day'}), el('select', {class: 'chip', 'data-pmday': '1', 'aria-label': 'Costing day', onchange: (e) => pmPick(e.target.value)}, L.slice().reverse().map((d) => el('option', {value: d.date, text: (d === E ? 'Latest · ' : '') + dfmt(d.date), selected: d === c ? true : null})))),
    c !== E ? el('button', {type: 'button', class: 'link', text: `Back to ${dfmt(E.date)}, the last costing day`, onclick: () => pmPick(E.date)}) : null);
}

// ================================================================ 2. The realisation analysis: the masters, the changes waiting and the corrections, read when the page opens (as Realisation reads them)
let PM_BUSY = false, PM_ERR = null;
function pmLoad(fresh) {
  if (!stMoney() || PM_BUSY || !(fresh ? fxrOld() : (!FX || !FXR_AT) && !PM_ERR)) return; PM_BUSY = true; PM_ERR = null;
  (async () => { try { await null; await fxrLoad(); } catch (e) { PM_ERR = sbErr(e); } PM_BUSY = false; if (pmOn()) render(); })();
}
const pmFx = () => !stMoney() ? 'off' : FX && FXR_AT ? 'on' : PM_ERR ? 'err' : 'wait';
const pmWait = () => pmFx() === 'err' ? el('p', {class: 'err'}, `The fabric masters could not be read (${PM_ERR}). Next: `, el('button', {type: 'button', class: 'link', text: 'try again', onclick: () => { PM_ERR = null; pmLoad(true); render(); }}), '.') : el('p', {class: 'loading', text: 'Loading the fabric masters…'});
// The rows of the analysis over a span, both widths whatever width is picked for Floor: Money is the whole unit. chip: at the folding % of the date chip's day, as Realisation's tiles and its pace, whose span starts before the month
const pmRows = (R, chip = false) => npMemo(`pm|${R.from}|${R.to}|${fxB()}|${FXBASIS}|${(chip ? fxSDay() : fxSPer(R.from, R.to)).key}${chip ? '|chip' : ''}`, () => fxRows(R, true, chip));
const pmNoPr = 'see Coverage, under All analysis below', pmNoM = () => `the fabric masters could not be read. Next: press "try again" under ${FXEARNV === 'q' ? FX_EARNQ : FX_EARNL}`;

// ================================================================ 3. The header and the one line
const pmPp = (v) => `${pn(v, 2)} paise`, pmGone = (...L) => { const X = L.filter(([n]) => n); return X.length ? `${X.map(([n, what]) => `${npUnitN(n, 'days')} with no ${what} in the file left out`).join(' · ')}. Next: ${tcNext()}` : null; }, pmDot = (...a) => a.filter(Boolean).join(' · ');
const pmSpan = (L) => !L.length ? '' : L.length === 1 ? dfmt(L[0].date) : `${dfmt(L[0].date)} to ${dfmt(L[L.length - 1].date)}`;
// What the looms made beside the break-even. A priced loom with no CFM reading has no loom cost profit, so it is in neither figure and is named (fcOverTxt); then the gap is over the other looms' own cost
const pmOver = (DT, O, date) => O && ok(O.over) ? [`they made ${fxMoney(O.real)}: ${fxMoney(Math.abs(O.over))} ${O.over < 0 ? 'short' : 'over'}${!O.na ? '' : O.over < 0 ? ' of their own cost' : ' their own cost'}`, O.na ? fcOverTxt(DT, true) : fcNpTxt(DT, true)]
  : [`no profit to set against it: ${!DT.loomdays ? `${dfmt(date)} is not in the realisation analysis yet. Next: press Check now on Fabric health` : `${DT.priced_ld ? 'no priced loom has its loom cost' : 'nothing priced'} on this day. Next: ${pmNoPr}`}`];
const pmNoC = () => COST ? 'No costing day yet' : COST_ERR ? 'The costing could not be read' : 'Loading the costing';
function pmHead(L, cd) {
  const own = stMoney(), one = L.length === 1, NL = newestL(), C = pageCost(L, fnDay, (d) => NL ? cqDayWt(NL, d) : 1) || {}, k = npPer(), T = costSum(L), fv = C.folded, per = k === '1' ? '' : k === 'dates' ? npSpan(npP(k)) : low(NP_PN[k]);
  const R = own && pmFx() === 'on' ? pmRows(pmRange0(k)) : null, S = R ? fcSum(R) : null, none = `the file has no cost or no picks on ${one ? 'this day' : 'these days'}. Next: ${tcNext()}`;
  // the folding shortage: the normal one the folded cost is worked at, and what the month to date measures, both named (MB1)
  const fl = L.filter((d) => ok(fnV(d))).pop(), ms = cd ? fnMeas(cd.date) : null, sh = cd ? npFact('Folding shortage', ok(ms) ? `${pn(ms * 100, 1)}%` : '—', ok(ms) ? pmDot(`measured ${cd.date.slice(0, 7) === D.latest.slice(0, 7) ? 'this month' : monthName(cd.date)} to date, ${dfmt(cd.date)}`, fl ? `normal folding shortage ${fnNorm(fnDay(fl)).replace(/'$/, '')}` : '') : `not measured yet for ${monthName(cd.date)}. Next: ${tcNext()}`, 'money/m-short') : null;
  const cost = npFact('Cost per pick made', ok(C.cpp) ? pmPp(C.cpp) : '—', ok(C.cpp) ? pmDot(ok(fv) ? `${pmPp(fv)} folded` : '', `${rsLk(T.rs)} ÷ ${pn(T.pk, 2)} lakh picks, cut piece loss in it`, ok(fv) ? pmGone([C.noc, 'cost or picks'], [C.nof, 'folded cost']) : `no folded cost in the file${C.noc ? ` · ${npUnitN(C.noc, 'days')} with no cost or picks in the file left out` : ''}. Next: ${tcNext()}`) : none, () => pmTo('goes'));
  const pk = npFact('Picks a day', ok(C.picks) ? `${pn(C.picks, 2)} lakh` : '—', ok(C.picks) ? pmDot(one ? '' : `${pn(T.pk, 2)} lakh in all`, C.half ? `${npUnitN(C.half, 'days')} with a shift shut counted as ${C.half === 1 ? 'half a day' : 'half days'}` : '', pmGone([C.nop, 'picks'])) : `the file has no picks on ${one ? 'this day' : 'these days'}. Next: ${tcNext()}`, 'money/m-picks');
  const days = L.length ? `${npUnitN(L.length, 'costing days')}, ${pmSpan(L)}` : 'no costing day in this period', base = `costs on ${bPlant() ? 'the plant file' : 'Actual'}`;
  if (!own) return npHead({h: npMoney(), sub: !cd ? pmNoC() : ok(C.cpp) ? pmPp(C.cpp) : 'No cost per pick made', small: !cd ? `Next: ${tcNext()}` : pmDot(ok(C.cpp) ? 'cost per pick made, cut piece loss in it' : 'Next: pick another period', per), hint: isPlant() ? `${npSentence(days)} · from the plant's own costing file` : `${npSentence(days)} · ${base}`,
    facts: L.length ? [npFact('Folded cost per pick', ok(fv) ? pmPp(fv) : '—', ok(fv) ? pmDot('on picks made, after the normal folding shortage', pmGone([C.nof, 'folded cost'])) : `the file has no folded cost or OPEX figure. Next: ${tcNext()}`), sh, pk, npFact('Total cost', T.n ? rsLk(T.rs) : '—', T.n ? pmDot('÷ the picks = the cost per pick made', pmGone([C.noc, 'cost or picks'])) : none, 'money/m-lines')] : null});
  const has = S && S.lc_ld > 0, B = cd && pmFx() === 'on' ? fxBreakEven(cd.date) : null, DT = B && ok(B.be) ? fcSum(pmRows({from: cd.date, to: cd.date})) : null, O = DT ? fcOverBe(DT, B.running) : null;
  return npHead({h: npMoney(), sub: !cd ? pmNoC() : has ? [rsLk(S.profit_lc), fxGuessTag(S)] : pmFx() === 'wait' ? 'Loading' : 'No profit yet', small: !cd ? `Next: ${tcNext()}` : pmDot(has ? 'profit, loom cost method' : pmFx() === 'wait' ? 'the fabric masters' : pmFx() === 'err' ? 'the fabric masters could not be read' : `Next: ${pmNoPr}`, per),
    hint: pmDot(npSentence(days), base),
    facts: [npFact('Realisation', S && S.priced_ld ? rsLk(S.real) : pmFx() === 'wait' ? '…' : '—', S && S.priced_ld ? [pmDot(ok(S.real_fp) ? `${fxPaise(S.real_fp)} paise a folded pick` : '', S.coverage < 1 - 1e-9 ? `priced: ${fxPct(S.coverage)} of the picks` : '', k !== '1' && cd && cd.date < D.latest ? `to ${dfmt(D.latest)}, costs are in to ${dfmt(cd.date)}` : '', ok(S.real_fp) ? '' : `no folded picks yet. Next: ${tcNext()}`), fxGuessTag(S)] : pmFx() === 'wait' ? 'loading the fabric masters' : pmFx() === 'err' ? pmNoM() : `nothing priced in this period. Next: ${pmNoPr}`, S && S.priced_ld && S.coverage > 1 - 1e-9 ? () => pmTo('price') : 'money/r-cov'),
      L.length ? cost : null, L.length ? sh : null,
      B && ok(B.be) ? npFact('Realisation a loom-day needs', fxMoney(B.be), [pmDot(`the break-even on ${dfmt(cd.date)}`, `${npUnitN(B.running, 'looms')} running`, ...pmOver(DT, O, cd.date)), O && ok(O.over) ? fxGuessTag(DT) : null], 'money/m-be') : B ? npFact('Realisation a loom-day needs', '—', `${dfmt(cd.date)}: ${B.C ? 'no loom ran, so there is nothing to share the cost over' : 'its costing has no folded cost or no folded picks'}. Next: ${tcNext()}`, 'money/m-be') : null, L.length ? pk : null]});
}
// Why a quality has no Earns, and the next step: its loom-days are priced but have no loom cost profit or cost lines (fcEarnOf's own reason), or they are not priced (the reason of most of its picks)
const pmNoEarn = (g) => { if (g && g.E.why) return `${g.E.why}): ${fxEarnNext(g.E.why)}`; const w = g ? Object.entries(fcSum(g.rows).gaps).sort((a, b) => b[1] - a[1])[0] : null; return `${g ? `not priced${w ? `, ${w[0]}` : ''}` : 'not in the realisation analysis'}): ${pmNoPr}`; };
const pmMv = (a, b, f) => f(a) === f(b) ? `stayed at ${f(b)}` : `${b < a ? 'fell' : 'rose'} from ${f(a)} to ${f(b)}`;
// In one line: how realisation and cost moved over the period, or the last 14 costing days when the period is a day or two; next: the quality that took on the most looms, or the bridge
function pmLine(L) {
  const X = (L.length > 2 ? L : pmDays().slice(-14)).filter((d) => ok(d.cpp)), why = el('button', {type: 'button', class: 'link', text: 'see why it moved ›', onclick: () => pmTo('why')});
  if (!X.length) return npVerdict('No cost per pick made on the days held.', `${tcNext()}.`);
  if (X.length < 2) return npVerdict(`Cost per pick made was ${pmPp(X[0].cpp)} on ${dfmt(X[0].date)}, the only costing day held.`, 'look again when the next one is in.');
  const on = pmFx() === 'on', R = on ? pmRows({from: X[0].date, to: X[X.length - 1].date}) : null, fp = new Map(); if (R) { const by = new Map(); for (const r of R) { if (!by.has(r.date)) by.set(r.date, []); by.get(r.date).push(r); } for (const [d, Y] of by) { const v = fcSum(Y).real_fp; if (ok(v)) fp.set(d, v); } }
  const Z = on ? X.filter((d) => fp.has(d.date)) : X, two = Z.length > 1, U = two ? Z : X, a = U[0], b = U[U.length - 1], gt = on && two ? fxGuessTag(fcSum(R.filter((r) => r.date === a.date || r.date === b.date))) : null, when = `From ${dfmt(a.date)} to ${dfmt(b.date)}`, c = `ost per pick made ${pmMv(a.cpp, b.cpp, (v) => pn(v, 2))} paise`;
  const say = on && two ? `${when} realisation ${pmMv(fp.get(a.date), fp.get(b.date), fxPaise)} paise a folded pick, and c${c}.` : `C${c} from ${dfmt(a.date)} to ${dfmt(b.date)}.${stMoney() ? pmFx() === 'wait' ? ' Realisation is loading.' : pmFx() === 'err' ? ` Realisation: ${pmNoM()}.` : ` No realisation on ${two ? 'these days' : 'enough of these days'}: ${pmNoPr}.` : ''}`;
  if (on && two) {
    const g = loomsGained(D.loomdays, a.date, b.date)[0];
    if (g && g.n1 - g.n0 > 2) {
      const i = g.k.indexOf('|'), w = g.k.slice(0, i), hg = g.k.slice(i + 1), A = [...fcGroup(R, (r) => r.hg + '|' + r.width)].map((x) => ({k: x.key, rows: x.rows, E: fcEarnOf(x.rows)})), E = A.filter((x) => x.E.ld > 0).sort((x, y) => x.E.earns_ld - y.E.earns_ld), it = A.find((x) => x.k === `${hg}|${w}`), me = it && it.E.ld > 0 ? it : null;
      return npVerdict(say, [el('button', {type: 'button', class: 'link', text: 'see what each quality earns ›', onclick: () => pmTo('price')}), ` ${npQN(hg)} ${w} cm went from ${npUnitN(g.n0, 'looms')} to ${g.n1}${me ? `, and earns ${fxMoney(me.E.earns_ld)} a loom a day in these days${E.length > 1 && E[0] === me ? ', the least of all' : ''}` : `, and what it earns is not known (${pmNoEarn(it)}`}. `, me ? fxGuessTag(fcSum(me.rows)) : null], null, gt);
    }
  }
  return npVerdict(say, [why], null, gt);
}

// ================================================================ 4. What each quality earns, and the price it needs (Realisation's card, on the page's own table)
const pmMark = (ids, name) => { const L = ids.filter(wkAllowed); return L.length ? wkMark(L, name, wkSnap(L), 'card') : null; };
// A section with its = mark beside the title. ids: the Workings (their figures are put by wkPut before this call), or a mark already made
function pmSec(cls, id, title, note, ids, ...kids) { const s = npSec(cls, id, title, note, ...kids), h = s.querySelector('h2'), m = ids && !Array.isArray(ids) ? ids : pmMark(ids || [], title); if (m) h.append(m); return s; }
const pmSeg = (lab, opts, cur, set) => el('div', {class: 'segmented', role: 'group', 'aria-label': lab}, opts.map(([v, t]) => el('button', {type: 'button', 'aria-pressed': cur === v ? 'true' : 'false', text: t, onclick: () => { set(v); render(); const b = [...document.querySelectorAll(`#main [aria-label="${lab}"] button`)].find((x) => x.textContent === t); if (b) b.focus({preventScroll: true}); }})));
const pmDaysBtn = (g, n, name, span) => el('button', {type: 'button', class: 'link', text: `${g.loomdays > n ? `${n} of ${f0(g.loomdays)}` : f0(n)} loom-day${n === 1 && g.loomdays <= n ? '' : 's'}`, 'aria-label': `Open the loom-days of ${name}`, onclick: () => fxDaysPanel(name, `${span} · ${FXBASIS}`, g.rows, false)});
function pmPrice() {
  const q = FXEARNV === 'q', net = FXEARNP === 'net', title = q ? FX_EARNQ : FX_EARNL, segs = [pmSeg('What each earns, by', [['q', 'By quality'], ['loom', 'By loom']], FXEARNV, (v) => { FXEARNV = v; vcSet('w2-fx-earn-view', v); }), q ? pmSeg('Prices', [['bill', 'Prices as billed'], ['net', 'After vatav']], FXEARNP, (v) => { FXEARNP = v; vcSet('w2-fx-earn-price', v); }) : null];
  if (pmFx() !== 'on') return npSec('', 'price', title, null, pmWait());
  const G0 = pmRange('earn'), LB = G0.beam || null, R0 = pmRows(G0), RF = LB ? fxBeamRows(R0, LB) : R0, from = (l) => LB ? LB.by.get(+l).days[0] : G0.from, X = fxEarnRows(RF, q, from, G0.to), {P, T} = X, S = FX_WK.earn, end = D.latest;
  const wk = wkPill(wkBy(pmRows({from: fcAddDays(end, -(2 * WK_N - 1)), to: end}), end, (r) => r.date, (L) => S.fig(fcSum(L)), S.better), {...S, basis: FXBASIS}), tools = el('div', {class: 'tools'}, segs, pmPerCtl('earn'), wk);
  const note = pmDot(npSentence(LB ? LB.span : G0.label) + (LB || pmK('earn') !== 'mtd' ? '' : `, ${G0.from === G0.to ? dfmt(G0.to) : `${dfmt(G0.from)} to ${dfmt(G0.to)}`}`), 'both widths', `₹ a loom a day${q ? `, and ₹ a metre ${net ? 'after vatav' : 'as billed'}` : ''}`, bName() ? `costs on ${bName()}` : ''), sec = (...k) => pmSec('', 'price', title, note, q ? ['K16', 'K17'] : ['K16'], tools, ...k);
  if (LB && !RF.length) return sec(perEmpty(G0), perBeamNote(LB));
  if (!P.length) return sec(el('p', {class: 'empty', text: !T.out ? `Nothing priced in this period. Next: ${pmNoPr}.` : `Nothing to show yet: ${T.why}. Next: ${fxEarnNext(T.why)}.`}));
  const links = Array.isArray(D.warp_links), rows = P.map((g) => {
    const Z = g.rows, z = Z.reduce((a, r) => !a || r.date > a.date || (r.date === a.date && r.picks > a.picks) ? r : a, null), x = links ? lqOf(D, z.loom, z.date).find((y) => y.hg === z.hg) : null, t = x ? wtOf(x, x.date) : null, y = x ? wfYarn(D.warp_links, x) : null;   // z: its last loom-day, for the warp and weft the filters go by
    return {X: g, l: q ? undefined : +g.key, hg: z.hg, w: String(z.width), n: new Set(Z.map((r) => +r.loom)).size, wt: t ? wtName(t.type) : 'Not known', y: y && y.k ? y.name : 'Not known', E: g.E, x: q ? fxPriceAt(g.N, net) : null, p: LB ? LB.by.get(+g.key) : null}; });
  const met = (k) => (r) => ok(r.x[k]) ? fxMet(r.x[k]) : npDash([`${g0(r)}`, FX_NOLC_NEXT + '.']), g0 = (r) => r.X.N.why === 'no loom cost profit' ? 'No loom-day on its latest fabric record has its loom cost and cost lines yet.' : 'Not known in this period.';
  const cols = [{k: q ? 'qual' : 'loom', h: q ? 'Quality' : 'Loom', left: true, v: (r) => q ? npQN(r.hg).toLowerCase() : r.l, t: (r) => [...(q ? npQCell(r) : [loomLinkQ(r.X.key, from(r.X.key), G0.to), el('small', {text: `${r.w} cm${r.p ? ` · ${beamSince(r.p)}` : ''}`})]), r.X.guess_ld ? fxGuessTag(r.X) : null, el('small', {}, pmDaysBtn(r.X, r.E.ld, r.X.name, G0.label))].filter(Boolean)},
    ...(LB ? [{k: 'sd', h: 'Days', s: `since its ${LB.q ? 'quality' : 'beam'} changeover`, hide: true, v: (r) => r.p.days.length, t: (r) => f0(r.p.days.length)}] : []),
    {k: 're', h: 'Realisation', s: '₹ a loom a day, after yarn', hide: true, v: (r) => r.E.real_ld, t: (r) => fxMoney(r.E.real_ld)}, {k: 'ea', h: 'Earns', s: '₹ a loom a day, less what stops with it', v: (r) => r.E.earns_ld, t: (r) => el('b', {text: fxMoney(r.E.earns_ld)}), c: (r) => r.E.earns_ld < 0 ? 'bad' : ''}, {k: 'pf', h: 'Profit', s: '₹ a loom a day, loom cost method', v: (r) => r.E.profit_ld, t: (r) => fxMoney(r.E.profit_ld), c: (r) => r.E.profit_ld < 0 ? 'bad' : ''},
    ...(q ? [{k: 'nw', h: 'Price now', s: '₹ a metre', hide: true, v: (r) => r.x.now, t: met('now')}, {k: 'nv', h: 'Never below', s: '₹ a metre; it earns nothing there', hide: true, v: (r) => r.x.never, t: met('never')}, {k: 'ev', h: 'To break even', s: '₹ a metre; under it, short or spare', v: (r) => r.x.room, t: (r) => ok(r.x.even) ? [fxMet(r.x.even), el('small', {text: fxRoomTxt(r.x.room)})] : met('even')(r), c: (r) => ok(r.x.room) && r.x.room < 0 ? 'bad' : ''}] : [])];
  return sec(fxEarnLead(X, q, net), npTable({key: q ? 'pm-price' : 'pm-loom', rows, unit: q ? 'qualities' : 'looms', find: q ? 'Find a quality' : null, first: q ? 20 : 12, sort: ['ea', 'asc'], group: !q, lose: (r) => r.E.profit_ld < 0, loseT: 'Only what runs at a loss', cols, row: (r) => q ? npGo(npQAddr(r.w, r.hg)) : fxDaysPanel(r.X.name, `${G0.label} · ${FXBASIS}`, r.X.rows, false),
    tot: {[q ? 'qual' : 'loom']: [`All priced ${q ? 'qualities' : 'looms'}`, fxGuessTag({guessed: P.some((g) => g.guess_ld) ? fcSum(P.flatMap((g) => g.rows)).guessed : 0, guess_ld: P.reduce((a, g) => a + (g.guess_ld || 0), 0)}), el('small', {text: npUnitN(T.ld, 'loom-days')})], re: fxMoney(T.real_ld), ea: fxMoney(T.earns_ld), pf: fxMoney(T.profit_ld)}}), ...pmWords([fxEarnNotes(X, RF, q, [q ? null : el('p', {class: 'note', text: 'A loom that ran two qualities has one row, over all of them; the filters go by the quality it ran last.'}), LB ? perBeamNote(LB) : null])].flat(2).filter(Boolean)));
}

// ================================================================ 5. The day tapped: where the paise go, and why it moved
// Bars under each other; mid: either side of a middle line (what pushed it up, what pulled it down). rows: [{n, v, t (in words), col, go, tot}]
function pmBars(rows, mid) {
  const mx = Math.max(...rows.filter((r) => mid || !r.tot).map((r) => Math.abs(r.v)), 1e-9), pc = (v) => (100 * Math.min(1, Math.abs(v) / mx) / (mid ? 2 : 1)).toFixed(1);
  return el('ul', {class: 'pmb' + (mid ? ' mid' : '')}, rows.map((r) => el('li', {class: r.tot ? 'tot' : null}, el('span', {class: 'n'}, r.go ? el('button', {type: 'button', class: 'lk', text: r.n, onclick: r.go}) : r.n), el('span', {class: 'b', 'aria-hidden': 'true'}, r.tot && !mid ? null : el('i', {style: `width:${pc(r.v)}%;background:${r.col};${mid ? (r.v < 0 ? 'right:50%' : 'left:50%') : 'left:0'}`})), el('span', {class: 'v', text: r.t}))));
}
const pmOffTxt = () => `${REST_LINE}: the file's total holds it, none of its lines does. Next: ${isPlant() ? 'check the day\'s file against its total' : 'see File health, under All analysis below'}.`;
let PM_LINES = false;   // every line of the day shown, not the largest alone (for the visit)
const pmToLine = (n) => () => { NPS.pick.money = n === CUT_LINE ? 'cut' : 'l:' + n; npSave(); render(); pmTo('any'); };
function pmGoes(cur, E) {
  const X = costGoes(cur, 11, PM_LINES), title = 'Where the paise go', on = `${dfmt(cur.date)}${cur === E ? '' : ', the day you picked'}`, t2 = (v) => pn(v, 2);
  if (!X) return npSec('ldk', 'goes', title, on, pmDayCtl(), el('p', {class: 'empty', text: `The costing file of ${dfmt(cur.date)} has no ${cur.picks > 0 ? 'expense line' : 'picks'}. Next: ${tcNext()}.`}));
  return pmSec('ldk', 'goes', title, `${on} · paise a pick made${bTxt()} · tap a line for its days`, ['J1', 'J6'], pmDayCtl(),
    pmBars([...X.rows.filter((l) => !l.no).map((l) => ({n: l.n, v: l.p, t: t2(l.p), col: 'color-mix(in srgb,var(--accent) 45%,var(--panel))', go: pmToLine(l.n)})), ...(X.rest ? [{n: `${X.rest.n} smaller lines`, v: X.rest.p, t: t2(X.rest.p), col: 'var(--muted)', go: () => { PM_LINES = true; render(); }}] : []),
      ...X.rows.filter((l) => l.no).map((l) => ({n: l.n, v: l.p, t: t2(l.p), col: 'var(--muted)'})), {n: 'Cost per pick made', v: X.cpp, t: t2(X.cpp), tot: true}]),
    PM_LINES && X.n > 12 ? el('button', {type: 'button', class: 'link', text: 'Show the largest lines alone', onclick: () => { PM_LINES = false; render(); }}) : null,
    X.rows.some((l) => l.no) ? el('p', {class: 'ldn', text: pmOffTxt()}) : null,
    el('p', {class: 'ldn', text: `${rs(costTot(cur))} ÷ ${f0(cur.picks * 1e5)} picks. Cut piece loss is a line of it.${stMoney() ? ' What B grade loses by selling lower is not added here: it is already in realisation.' : ''}`}));
}
function pmWhy(cur, E) {
  const L = cDays(); if (BMODE === 'date' && (!BPICK || BPICK === cur.date || !L.some((d) => d.date === BPICK))) { const i = L.indexOf(cur); BPICK = (L[i - 1] || L[i + 1] || {}).date || ''; }
  const B = bridgeBasis(L, cur.date, BMODE, BPICK), avg = BMODE === 'mtd' || BMODE === 'month', m = B.ref ? cppBridge(B.ref, cur) : null, who = !B.ref ? '' : avg ? `the average of ${shortRange(B.from, B.to)}` : dfmt(B.label), on = `${dfmt(cur.date)}${cur === E ? '' : ', the day you picked'}`;
  const ctl = el('div', {class: 'tools'}, el('label', {class: 'pick'}, el('span', {class: 'ldn', text: 'Against'}), el('select', {class: 'chip', 'data-pmb': '1', 'aria-label': 'Compare with', onchange: (e) => { const v = e.target.value; if (v.startsWith('d:')) { BMODE = 'date'; BPICK = v.slice(2); } else BMODE = v; npRe('[data-pmb]'); }},
    [['mtd', PM_NAMES['V yesterday avg']], ['month', PM_NAMES['V running avg']], ['prev', PM_NAMES['V yesterday']]].map(([v, t]) => el('option', {value: v, text: t, selected: BMODE === v ? true : null})), el('optgroup', {label: 'One day'}, L.filter((d) => d !== cur && d.date <= D.latest).slice().reverse().map((d) => el('option', {value: 'd:' + d.date, text: dfmt(d.date), selected: BMODE === 'date' && BPICK === d.date ? true : null}))))));
  if (!m) return npSec('ldrk', 'why', 'Why it moved', on, ctl, el('p', {class: 'empty', text: `${{first: 'This is the first costing day held, so there is none before it', 'month-first': `${dfmt(cur.date)} is the month's first costing day, so there is no day before it to average`, 'month-only': `${dfmt(cur.date)} is the month's only costing day so far`}[B.why] || 'The day has no cost or no picks to compare'}. Next: ${L.length > 1 ? 'pick another day to compare with above' : tcNext()}.`}));
  const off = bridgeOff(B.ref, cur), no = Math.abs(off) >= 0.005, top = [...m.lines.filter((l) => Math.abs(l.e) >= 0.005).slice(0, 7), ...(no ? [{n: REST_LINE, e: off, no}] : [])], V = balanced([m.volume, ...top.map((l) => l.e), (m.now_cpp - m.prev_cpp) - m.volume - top.reduce((a, l) => a + l.e, 0)]), rest = V[V.length - 1], tot = V.reduce((a, v) => a + v, 0), col = (v) => v > 0 ? 'var(--bad)' : 'var(--good)', vol = m.picks1 < m.picks0 ? 'Fewer picks' : 'More picks';
  wkPut('J7', {ref: who, prev: m.prev_cpp, date: dfmt(cur.date), parts: [{n: 'Volume', e: V[0]}, ...top.map((l, i) => ({n: l.n, e: V[i + 1]})), {n: 'All other', e: rest}]});
  const rows = [{n: vol, v: V[0]}, ...top.map((l, i) => ({n: l.n, v: V[i + 1], go: l.no ? null : pmToLine(l.n)}))].filter((r) => Math.abs(r.v) >= 0.005).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
  return pmSec('ldrk', 'why', 'Why it moved', `${on}, against ${who} · paise`, ['J7'], ctl,
    el('p', {class: 'pmwt'}, el('b', {text: chgNone(Math.abs(tot).toFixed(2)) ? 'No change' : `${Math.abs(tot).toFixed(2)} paise ${tot > 0 ? 'more' : 'less'}`}), ` a pick made: ${pn(m.prev_cpp, 2)} to ${pn(m.now_cpp, 2)}, on ${pn(m.picks1, 2)} lakh picks against ${pn(m.picks0, 2)}.`),
    pmBars([...rows.map((r) => ({...r, t: sg(r.v), col: col(r.v)})), ...(Math.abs(rest) >= 0.005 ? [{n: 'All other lines', v: rest, t: sg(rest), col: 'var(--muted)', go: () => npGo('money/m-why')}] : []), {n: 'Total', v: tot, t: sg(tot), col: 'var(--ink)', tot: true}], true),
    no ? el('p', {class: 'ldn', text: pmOffTxt()}) : null,
    el('p', {class: 'ldn'}, `${vol} (named Volume line by line) = the same cost spread over ${m.picks1 < m.picks0 ? 'fewer' : 'more'} picks. Each line = its change in rupees ÷ the day's picks. `, npLink('Line by line, with the rupees ›', 'money/m-why')));
}

// ================================================================ 6. One cost chart with a line picker (change 22)
const PM_TYPE = [['fixed', 'All fixed lines'], ['attendance', 'All lines that follow attendance'], ['output', 'All lines that follow output'], ['lumpy', 'All lumpy lines']];
// A line of the picker → {t (its name), get (a day's rupees; null: a gap)}: costLineRs, calc.js
const pmLineOf = (k) => ({t: (PM_TYPE.find(([v]) => 't:' + v === k) || [])[1] || (k === 'cut' ? CUT_LINE : k.startsWith('l:') ? k.slice(2) : 'Total cost'), get: (d) => costLineRs(d, k)});
function pmAny(cur, E) {
  const names = [...new Set(pmDays().slice(-60).flatMap((d) => d.lines.map((l) => l.n)))].sort(), K0 = NPS.pick.money, k = K0 === 'cut' || PM_TYPE.some(([v]) => 't:' + v === K0) || (typeof K0 === 'string' && K0.startsWith('l:') && names.includes(K0.slice(2))) ? K0 : 'all', X = pmLineOf(k), pp = NPS.pick.moneyu !== 'r', put = (f, v, sel) => { NPS.pick[f] = v; npSave(); npRe(sel); };
  const P = cPeriod('any'), pre = preOf(cDays(), P), wk = cWeekly('any', P.length), pk = (d) => d.picks > 0 ? d.picks : null, get = pp ? (d) => costPp(d, X.get(d)) : X.get, f = pp ? (v) => pn(v, 2) : (v) => rs(v), vNow = get(cur);
  const opt = (v, t) => el('option', {value: v, text: t, selected: v === k ? true : null}), sel = el('select', {class: 'chip', 'data-pmline': '1', 'aria-label': 'Cost line', onchange: (e) => put('money', e.target.value, '[data-pmline]')}, opt('all', 'Total cost'), el('optgroup', {label: 'By type'}, PM_TYPE.map(([v, t]) => opt('t:' + v, t))), el('optgroup', {label: 'Every line of the sheet'}, names.map((n) => opt('l:' + n, n)), opt('cut', CUT_LINE)));
  const unit = pmSeg('Cost in', [['p', 'Paise a pick'], ['r', 'Rupees a day']], pp ? 'p' : 'r', (v) => { NPS.pick.moneyu = v; npSave(); }), per = periodNote('any');
  const chart = P.length > 1 ? dayChart('any', P, pre, {id: 'pm-any', aria: `${X.t}, ${pp ? 'paise a pick made' : 'rupees a day'}`, fmt: f, h: 280, fit: true, spikes: pp, onPick: (d) => pmPick(d), marks: !wk && P.includes(cur) ? [{date: cur.date, text: 'the day of the two cards above', label: dfmt(cur.date)}] : []}, [pp ? {name: `${X.t}, paise a pick made`, get, agg: 'w', w: pk} : {name: `${X.t}, ₹ a day${wk ? ', average of the week' : ''}`, get}])
    : el('p', {class: 'empty'}, P.length ? `Only one costing day in this period, ${dfmt(P[0].date)}: ${ok(get(P[0])) ? f(get(P[0])) + (pp ? ' paise a pick made' : '') : 'no figure'}. Next: ` : `No costing day in this period. Next: `, el('button', {type: 'button', class: 'link', text: 'show the last 14 days ›', onclick: () => { NPS.card['m-any'] = '14'; npSave(); render(); }}));
  const wkd = k === 'all' ? null : {J11: ok(X.get(cur)) && cur.picks > 0 ? {date: dfmt(cur.date), n: X.t, a: X.get(cur), picks: cur.picks} : null};
  return pmSec('', 'any', 'Any cost line, day by day', pmDot(per, P.length > LONGP && !wk ? 'dashed: the 7-day average' : '', bName() ? `costs on ${bName()}` : ''), wkd ? wkMark(['J11'], X.t, wkd, 'card') : ['J1'], el('div', {class: 'tools'}, el('label', {class: 'pick'}, el('span', {class: 'ldn', text: 'Line'}), sel), unit, pmPerCtl('any'), viewSeg('any', P.length)), chart,
    el('p', {class: 'ldn'}, el('b', {text: `${dfmt(cur.date)}: `}), `${X.t}, ${ok(vNow) ? `${f(vNow)}${pp ? ' paise a pick made' : ' on the day'}` : `no figure in the file of the day. Next: ${tcNext()}`}. `, wk || P.length < 2 ? null : 'Tap a day on the chart, then Open this day, to set the two cards above to it. ', el('button', {type: 'button', class: 'link', text: 'Why it moved that day ›', onclick: () => pmTo('why')})),
    k === 't:fixed' && pp ? el('p', {class: 'ldn', text: 'Fixed lines cost the same whatever is made: on more picks each pick carries less of them. That is the "Fewer picks" or "More picks" line of Why it moved.'}) : null,
    k === 'l:POWER' && cHasFix() && !isPlant() ? el('p', {class: 'ldn', text: bPlant() ? 'POWER as the plant entered it. Pick Actual at the top for it less the POWER correction.' : 'POWER on Actual: the plant\'s units less the POWER correction. Pick Plant file at the top to see it as entered.'}) : null);
}

// ================================================================ 7. The month at this pace (MB4): Realisation's and Costing's own figures under one heading
function pmPace(E) {
  const asOf = D.latest, C = E ? costPaceL({date: asOf}) : [], fx = pmFx() === 'on', rows = fx ? pmRows({from: [paceFrom(asOf), asOf.slice(0, 8) + '01'].filter(Boolean).sort()[0], to: asOf}, true) : [], F = fx ? fxPaces(rows, asOf) : [], N = fx ? fxPaceNotes(rows, asOf, F) : null, L = [...(fx ? fxPaceL(F) : []), ...C];
  if (!L.length) return npSec('', 'pace', 'Where the month will end', 'a pace, not a forecast', stMoney() && !fx ? pmWait() : el('p', {class: 'empty', text: `No costing day yet. Next: ${tcNext()}.`}));
  const say = fx ? ['Profit (loom cost)', 'Realisation', 'Cost per pick made'] : ['Total cost (incl. cut piece loss)', 'Cost per pick made'];
  return pmSec('', 'pace', 'Where the month will end', pmDot('a pace, not a forecast', 'both widths', bName() ? `costs on ${bName()}` : ''), [...(fx ? ['K18'] : []), 'J23'], ...pmWords([...paceBody(L, say, fx ? 'to change where it ends, look for the qualities that earn little, above, and at why the cost moved' : 'see Why it moved, above, for what moves it', N ? N.low : '', stMoney() ? `${pmNoPr} (not priced), or Files per day on Data health (no file)` : tcNext()), ...(N ? N.notes : []), stMoney() && !fx ? pmWait() : null].filter(Boolean)));
}

// ================================================================ 8. The page
function pageMoney() {
  if (stMoney()) pmLoad(RTAB !== 'money'); if (!COST && !COST_LOADING && !COST_ERR) loadCosting();
  PMC = null; PMF = null; const own = FXRC; if (!own) FXRC = new Map();   // the cards of one draw share the rows of the periods they share, as on Realisation
  try {
    const cd = pmEnd(), cur = pmDay(), L = pmIn0(npPer(), pmDays()), lateN = cd ? ageDays(cd.date) : 0, m = stMoney(), K = cur ? pmC() : null, secs = [['line', 'In one line'], ...(m ? [['price', 'What each earns']] : []), ['goes', 'Where the paise go'], ['any', 'Any line, day by day'], ['pace', 'Month at this pace']];
    const line = !COST ? npVerdict(COST_ERR ? `The costing could not be read: ${COST_ERR}` : 'Loading the costing…', COST_ERR ? 'press Refresh (the round arrow).' : 'a moment.') : !cd ? npVerdict('No costing day has been published yet.', `${tcNext()}.`)
      : !L.length ? npVerdict(`No costing day in this period: the costing is in to ${dfmt(cd.date)}.`, [el('button', {type: 'button', class: 'link', text: 'show the last costing day ›', onclick: () => { NPS.per.money = '1'; npSave(); render(); }}), `, or ${tcNext()}.`]) : pmLine(L);
    const cors = m && FXR_AT && Array.isArray(FXCOR) ? FXCOR.filter((c) => c.id > fxCorSeen()).reduce((a, c) => a + (c.days || []).length, 0) : 0;
    const S = m && pmFx() === 'on' && L.length ? fcSum(pmRows(pmRange0(npPer()))) : null;
    const say = [S && S.lc_ld && S.unrec >= 0.5 ? el('p', {}, `The profit is after ${fxMoney(S.unrec)} of loom cost with no realisation beside it (${fcNpTxt(S, false)}), so it reads lower than the plant's real profit. `, npLink('See Coverage ›', 'money/r-cov')) : null, S && S.lc_ld && S.noair_ld ? el('p', {text: `The profit leaves out ${npUnitN(S.noair_ld, 'loom-days')} with no CFM reading: what they cost is not known. Next: ${tcNext()}.`}) : null, cors ? el('p', {}, `The figures of ${npUnitN(cors, 'days')} moved after they were announced. `, npLink('See Corrections ›', 'money/r-corr')) : null, cur && cShutNote(cur, true) ? el('p', {}, cShutNote(cur, true)) : null, cd && cPowerNote() ? el('p', {}, cPowerNote()) : null, lateN > 3 ? el('p', {class: 'err', text: `The last costing day is ${dfmt(cd.date)}, ${lateN} days ago. Next: ${tcNext()}.`}) : null,
      !m && fxIsOwner() && COST ? el('p', {class: 'ldn', text: 'Realisation and profit are switched off, so this page has its cost half alone. Next: Switches, on Fabric masters.'}) : null].filter(Boolean);
    return npPageEl('money', pmHead(L, cd), npBars(secs, false, basisSeg()), line, say.length ? el('section', {class: 'ldc pmsay', 'aria-label': 'Worth knowing'}, say) : null, m ? pmPrice() : null,
      cur ? el('div', {class: 'ldrow b'}, pmGoes(cur, cd), pmWhy(cur, cd)) : null, cur ? pmAny(cur, cd) : null, cd ? pmPace(cd) : null);
  } finally { if (!own) FXRC = null; }
}
NP_PAGES.money = pageMoney;

// ================================================================ 9. All analysis: every card of Costing and Realisation, and the money cards of Actions, in its row (NP_BUILT)
let PMC = null, PMF = null;   // the cards of this draw of the page (costCards also puts the day's figures behind the = marks of the page)
const pmC = () => { const c = pmDay(); if (!c) return null; if (!PMC || PMC.c !== c) PMC = {c, C: costCards(c)}; return PMC.C; };
const pmF = () => (PMF && PMF.w === W ? PMF : (PMF = {w: W, F: fxCards(FXR_PEND || [], render)})).F;   // each width its own: By width is always of both, a row opened after it is of the width picked
// The old tabs' cards say where things are in their own words: here, in this page's. [the words, the words on Money]
const PM_WORDS = [[/see Coverage on (?:this|the Realisation) tab/g, 'see Coverage, under All analysis'], [/Coverage on (?:this|the Realisation) tab/g, 'Coverage, under All analysis'], [/The arrows on the tiles above compare/, 'The arrows on the day\'s own tiles compare'], [/this tab (holds data|starts)/, 'this page $1'],
  [/in no figure on this tab/, 'in no figure on this page'], [/not on this tab yet/, 'not on this page yet'], [/, this tab's profit uses/, ', this page\'s profit uses'], [/the figures above are dimmed/, 'the tiles of the day are dimmed'], [/\(as in the tables below\)/, '(as in By loom)'], [/Tap any row below for/, 'Tap a row of By loom for'], [/each card below has/, 'each card has'],
  [/on the Realisation tab and in the Daily Brief/, 'on the day\'s own tiles and in the Daily Brief'], [/the same figure as the tile and as Break-even realisation on the Realisation tab/, 'the same figure as "Realisation a loom-day needs" at the top of this page'], [/The (tiles?) above stay/, 'The $1 on Actions stay'], [/the Realisation tab's (profit|Profit)/, 'this page\'s $1'],
  [/, on Realisation\./, ', above.'], [/realisation As sold, from the Realisation tab/, 'realisation As sold'], [/(Target cost per pick made tile)(?! on Actions)/g, '$1 on Actions'], [/that the tab's headline cost per pick made adds/, 'that the page\'s cost per pick made adds'], [/is on the Cost per pick made chart above/, 'is in its own row, Cost per pick made and folded'], [/then also picked in By loom over time, below/, 'then also picked in By loom over time'],
  [/^The Realisation per pick tile in full/, 'The Realisation per pick tile on Actions in full'], [/\(the Folded cost per pick tile\)/, '(the Folded cost per pick tile on Actions)'], [/The tile divides by/, 'The tile on Actions divides by'], [/\(solid\) is the tile;/, '(solid) is the tile on Actions;'], [/month to date \(the tile\)/, 'month to date (the tile on Actions)'], [/or another width at the top of the page/, 'or another width above'], [/today's cost per pick made × the extra picks/, 'the day\'s cost per pick made × the extra picks']];
// What a day is compared with, by one name on the page: the list Against and the buttons of its own row (moveCard, on a laptop and on a phone)
const PM_NAMES = {'V yesterday': 'The costing day before', 'V yesterday avg': 'The month\'s average before it', 'V running avg': 'The whole month\'s average', 'Yesterday': 'Day before', 'Avg till yesterday': 'Avg before it'};
const PM_WORDSP = [[/^Realisation, profit and folded cost by quality use /, 'Folded cost by quality uses ']];   // the plant's page has its cost half alone
function pmWords(x) {
  const L = [].concat(x).flat(3).filter(Boolean), V = isPlant() ? [...PM_WORDS, ...PM_WORDSP] : PM_WORDS, put = (t) => PM_NAMES[t] || V.reduce((a, [r, w]) => a.replace(r, w), t);
  for (const n of L) if (n.nodeType) { const W0 = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); for (let t = W0.nextNode(); t; t = W0.nextNode()) { const v = put(t.nodeValue); if (v !== t.nodeValue) t.nodeValue = v; } for (const e of n.querySelectorAll ? [n, ...n.querySelectorAll('[title], [aria-label]')] : []) for (const a of ['title', 'aria-label']) { const t = e.getAttribute(a), v = t && put(t); if (t && v !== t) e.setAttribute(a, v); } }
  return L;
}
// The width of the realisation cards that follow it: the app's own choice, as on Floor
const pmWidth = () => el('div', {class: 'segmented pmwd', role: 'group', 'aria-label': 'Loom width'}, [['190', '190 cm'], ['280', '280 cm'], ['all', 'Both widths']].map(([w, t]) => el('button', {type: 'button', 'data-pmw': w, 'aria-pressed': W === w ? 'true' : 'false', text: t, onclick: (e) => { const id = (e.currentTarget.closest('.anc') || {}).id; W = w; vcSet('w2-width', w); npRe(`${id ? '#' + id + ' ' : ''}[data-pmw="${w}"]`); }})));
const pmNone = (why, next) => el('p', {class: 'empty', text: `${why} Next: ${next}.`});
// A row's body. day: its figures are of one costing day, so it starts with the Day list (a card's name: only while that card is on one day); fx: it needs the masters; wide: it follows the loom width; more than one card: each keeps its title
function pmRow(f, o = {}) {
  return () => {
    if (!COST) return pmNone('The costing is not in yet.', COST_ERR ? 'press Refresh (the round arrow)' : 'a moment'); if (!pmDay()) return pmNone('No costing day has been published yet.', tcNext()); if (o.fx && pmFx() !== 'on') return pmWait();
    const X = [].concat(f(pmDay())).filter(Boolean), body = !X.length ? [pmNone(...(o.none || ['Nothing to show for the day.', 'pick another day with the date chip above']))] : X.length > 1 ? [el('div', {class: 'stack pmset'}, X)] : X;
    return pmWords([o.day && (o.day === true || pmPer(o.day) === 'day') ? pmDayCtl() : null, o.wide ? pmWidth() : null, ...body]);
  };
}
// One card of Sheet checks, by the start of its title (the first card says why, when the day has no checks yet)
const pmPart = (t, none) => pmRow((c) => { const L = sheetCheckCards(c), h = (x) => { const e = x.querySelector('.cardhead > h3'); return e ? e.textContent.trim() : ''; }; return L.find((x) => h(x).startsWith(t)) || (CCHK ? null : L[0]); }, {day: true, none: [none, 'pick another day above']});
// Same day last month, line by line: its tile is gone from the page (change 21), its two days side by side are here
function pmLy(c) {
  const y = c.ly, d = y ? cDays().find((x) => x.date === y.date) : null, title = 'Same day last month'; if (!y || !d || !(d.picks > 0)) return pmNone(y ? `The lines of ${dfmt(y.date)} are not held.` : c.date.slice(0, 7) === COST_FROM.slice(0, 7) ? 'No costing is held for the month before.' : 'That date had no costing day.', 'pick another day above');
  const rows = costTwoDays(d, c);
  return card(title, `${dfmt(d.date)} and ${dfmt(c.date)} · paise a pick made${bTxt()}`, actTable('ly', ['Line', [dfmt(d.date), 'paise a pick'], [dfmt(c.date), 'paise a pick'], ['Change', 'paise']], rows.map((r) => [[r.n, ok(r.a) ? pn(r.a, 2) : '—', ok(r.b) ? pn(r.b, 2) : '—', sg(r.c)], [r.n, r.a, r.b, r.c]]), [1, 2, 3], ['Cost per pick made', pn(d.cpp, 2), pn(c.cpp, 2), sg(c.cpp - d.cpp)]),
    el('p', {class: 'note', text: `The biggest change first. A dash: the line was not in that day's file. Next: tap a line under "Where the paise go", above, for its days.`}));
}
// Loom-days, one by one: the rows behind every realisation figure, with the page's filter bar
function pmLd() {
  const R0 = pmRange('days'), R = pmRows(R0), rows = R.map((r) => ({r, l: +r.loom, hg: r.hg, w: String(r.width)})), n = (k, h, s, f, o = {}) => ({k, h, s, v: (x) => x.r[f], t: (x) => ok(x.r[f]) ? fxMoney(x.r[f]) : npDash([`${npSentence(x.r.gap || (x.r.costed ? x.r.lc_gap || 'not worked out' : 'no costing day'))}.`, 'see the words beside it.']), ...o});
  const why = (r) => { const e = fxGapCell0(r); return e ? pmWords([el('span', {text: e.textContent})])[0].textContent : ''; };   // the Gap column's words: under the loom on a phone, where that column is not drawn
  if (!rows.length) return [el('div', {class: 'tools'}, pmPerCtl('days')), pmNone('No loom-day in this period is in the analysis.', 'pick another period above')];
  return [el('div', {class: 'tools'}, pmPerCtl('days'), el('span', {class: 'ldn', text: `${npSentence(R0.label)} · both widths · As sold${fxBTxt()}`})), npTable({key: 'pm-days', rows, unit: 'loom-days', first: 20, sort: ['pf', 'asc'], group: true, lose: (x) => ok(x.r.profit_lc) && x.r.profit_lc < 0, loseT: 'Only at a loss', cols: [
    {k: 'loom', h: 'Loom', left: true, v: (x) => x.l, t: (x) => [loomLink(x.l, x.r.date, `Loom ${x.l}`, null, {beside: true}), el('small', {text: `${npQN(x.hg)} · ${x.w} cm`}), x.r.plant ? pfTag() : x.r.guess ? fxGuessTag({guessed: 1, guess_ld: 1}) : null, why(x.r) ? el('small', {class: 'pmgap', text: why(x.r)}) : null].filter(Boolean)}, {k: 'd', h: 'Day', v: (x) => x.r.date, t: (x) => dfmt(x.r.date)},
    {k: 'pk', h: 'Picks', s: 'lakh', hide: true, v: (x) => x.r.picks, t: (x) => fxLakh(x.r.picks)}, {k: 'm', h: 'Metres', hide: true, v: (x) => x.r.metres, t: (x) => f0(x.r.metres)}, n('sa', 'Sale', '₹', 'sale', {hide: true}), n('re', 'Realisation', '₹', 'real'), n('lc', 'Loom cost', '₹', 'lcost', {hide: true}), n('pf', 'Profit', 'loom cost method, ₹', 'profit_lc', {c: (x) => x.r.profit_lc < 0 ? 'bad' : ''}),
    {k: 'gap', h: 'Gap', s: 'why, and what is next', hide: true, v: (x) => x.r.gap || null, t: (x) => pmWords([fxGapCell(x.r) || ''].map((y) => typeof y === 'string' ? el('span', {text: y}) : y))}]})];
}
Object.assign(NP_BUILT, {
  'm-tiles': pmRow(() => pmC().tiles(), {day: true}), 'm-cpp': pmRow(() => pmC().cpp()), 'm-rvc': pmRow(() => pmC().rvc(), {fx: true}), 'm-fixvar': pmRow(() => pmC().fixvar(), {day: 'fixvar'}), 'm-why': pmRow(moveCard, {day: true}), 'm-type': pmRow(() => pmC().type()), 'm-lines': pmRow(() => [pmC().line(), pmC().month()], {day: true}),
  'm-line2': pmRow(pmLy, {day: true}), 'm-targets': pmRow(() => tcCard()), 'm-production': pmRow(() => pmC().prodhg(), {day: 'prodhg'}), 'm-picks': pmRow(() => el('div', {class: 'stack pmset'}, perBar('trends'), pmC().picks())), 'm-metq': pmRow(() => pmC().metq()), 'm-short': pmRow(() => tcFoldCard()), 'm-power': pmRow(() => pmC().power(), {day: true}),
  'm-labour': pmRow(() => pmC().labour(), {day: true}), 'm-stock': pmRow(() => pmC().stock(), {day: true}), 'm-bgrade': pmRow(bgradeSection, {day: true}), 'm-checks': pmPart('Sheet checks', 'No checks are held for this day.'), 'm-recalc': pmPart('Plant file vs recomputed', 'The plant\'s file of this day is not held.'), 'm-month': pmPart('Month to date', 'The month of this day\'s file is not held.'), 'm-rules': pmPart('Day rules', 'No day rule and no double pay is on this day.'), 'm-fh': pmRow(() => pmC().fh()),
  'm-be': pmRow(() => fxBeTrendCard(), {fx: true}), 'r-kpi': pmRow(() => [pmF().tiles(), pmF().day(), pmF().bnote(), pmF().masters()], {fx: true, wide: true}), 'r-loom': pmRow(() => pmF().by(), {fx: true, wide: true}), 'r-time': pmRow(() => pmF().ot(), {fx: true, wide: true}), 'r-wf': pmRow(() => pmF().wf(), {fx: true, wide: true}),
  'r-width': pmRow(() => { const w = W; W = 'all'; try { return pmF().width(); } finally { W = w; } }, {fx: true}), 'r-cov': pmRow(() => pmF().cov(), {fx: true, wide: true}), 'r-corr': pmRow(() => { const c = pmF().corr(); setTimeout(() => { if (pmOn() && FXCOR) fxCorrSeen(); }, 0); return c; }, {fx: true}), 'r-trend': pmRow(() => pmF().trend(), {fx: true, wide: true}), 'r-perq': pmRow(() => [fxRealQCard(), fxFoldQCard()], {fx: true, wide: true}), 'r-days': pmRow(pmLd, {fx: true})});
