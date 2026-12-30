// W2 Looms · app/pages-looms.js — The loom pages: KPIs, Actions, Quality, Pressure, CFM, Effective RPM, Utilisation, Warp breaks.
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step).
'use strict';
// ---------------------------------------------------------------- KPIs
// Round D1: the arithmetic is brief_calc.js bcKpi, so the Daily Brief's pack works the tiles' figures the same way
// ---- CQ chain CQ2 (Divyam, 23 Dec 2026): the basis of the quality comparisons (calc.js cqRec, cqAgg). Running only (the default) takes out the shifts
// the quality changed in, the minutes stood for a beam and the shifts the plant was shut; As run is every shift. One choice for Quality,
// the head group panel, Benchmarks, the Efficiency and Average CFM views on Actions and Warp breaks → By quality; tiles, picks and money are always As run.
let CQB = 'run';
vcOne('w2-q-basis', ['run', 'asis'], (v) => { CQB = v; });
const cqReady = () => cqShifts(D).ok, cqBasis = () => CQB === 'run' && cqReady() ? 'run' : 'asis';
const cqName = () => cqBasis() === 'run' ? 'Running only' : 'As run';
function cqSeg() {
  if (!cqReady()) return el('span', {class: 'note', text: 'As run: this day\'s data does not hold each shift\'s rows, so Running only cannot be worked. Next: nothing to do; it comes with the next daily run.'});
  const b = (v, t, tip) => el('button', {type: 'button', 'aria-pressed': CQB === v ? 'true' : 'false', text: t, title: tip, onclick: () => { CQB = v; vcSet('w2-q-basis', v); render(); }});
  return el('div', {class: 'seg cqseg', role: 'group', 'aria-label': 'Hours counted for a quality'}, b('run', 'Running only', 'Without changeover shifts, the minutes stood for a beam, and shifts the plant was shut'), b('asis', 'As run', 'Every shift, as the tiles count'));
}
const cqLowTxt = (h) => `${f1(h)} h running, under ${CQ_MIN_H} h`;
// A day or period with a shift the plant was shut, in words ('' with none)
function shutTxt(days) {
  const L = (days || []).flatMap((d) => { const s = cqShutOn(D, d); return s.length ? [`${dfmt(d)}, ${s.length > 1 ? 'both shifts' : 'shift ' + s[0]}`] : []; });
  return L.length ? `Plant shut on ${L.join('; ')}: counted as ${L.length === 1 ? 'a half day' : 'half days'}` : '';
}
function kpiSet(dates) {
  const L = (D.loomdays || []).filter((x) => dates.includes(x.date) && inW(x.width) && x.run > 0);
  const off = (D.util || []).filter((u) => dates.includes(u.date) && inW(u.width)).reduce((s, u) => s + u.off, 0);
  const K = bcKpi(L, off, dates.length > 1 ? dates.reduce((a, d) => a + cqDayWt(D, d), 0) : dates.length, pfOn(dates));   // CQ2: a day with one shift shut counts as half a day in an average
  if (K && npIs() && !L.some((x) => x.air > 0)) Object.assign(K, {cfm: null, apk: null, floor_cfm: null, air: null});   // MB9: on the new pages, no loom with a CFM reading is a gap, never 0
  return K;
}

// ---------------------------------------------------------------- Actions (latest day only)
function loomCell(x) { return el('div', {}, el('div', {}, loomLink(x.loom, x.date, 'Loom ' + x.loom, null, {beside: true})), el('div', {class: 'note'}, hgLink(x.hg, x.width, x.date), ` · ${x.width} cm ${x.type}`)); }
function priorityCard(M = true) {   // M false (MB8): the plant's list on Today, in picks, with no rupees (spec 1.8)
  const P = priorityList(5, M ? {} : {money: false});
  if (M && typeof wkPut === 'function') {   // Round J: the top loom, for its Working (cost valuation; owner: realisation)
    const o = P.rows.find((r) => !r.run), real = o && o.pickBy === 'realisation';
    wkPut('B6', o ? {loom: o.x.loom, q: loomQTxt(o.x.loom), by: o.pickBy, picks: o.lakh * 1e5, pp: o.lakh > 0 ? 100 * o.rsPicks / (o.lakh * 1e5) : null, rsPicks: o.pickBy ? o.rsPicks : null, ft3: o.ft3, rsFt3: P.cc ? P.cc.sRsFt3 : null, rsAir: P.cc ? o.rsAir : null, press: o.press, rsPress: P.cc ? o.rsPress : null} : null);
    wkPut('K12', real ? {loom: o.x.loom, q: loomQTxt(o.x.loom), picks: o.lakh * 1e5, pp: 100 * o.rsPicks / (o.lakh * 1e5)} : null);
  }
  // Round A1 (Divyam, 24 Nov 2026): the day of the quality change, for a loom left out and for each loom listed
  const sk = P.skipped.length ? el('p', {class: 'note co-skip', text: `${P.skipped.length} loom${P.skipped.length === 1 ? '' : 's'} left out: head group changed in the last 2 shifts (${P.skipped.map((c) => `loom ${c.loom}${loomQTxt(c.loom, c.date)}, changed on ${dfmt(c.date)} in shift ${c.shift}${c.to && c.to.length ? ` to ${c.to.join(', ')}` : ''}`).join('; ')}). ${P.skipped.length === 1 ? 'It comes' : 'They come'} back once 2 shifts pass on the new head group.`}) : null;
  const bk = prioBeams(P);   // BM2: the looms left out for their beam
  const hb = el('div', {class: 'toolbar'}, hgfBar(actDayL()));   // Round L1: the head group filter
  if (!P.rows.length) return card('Work on these first', dfmt(D.latest), hb, hgf() ? el('p', {class: 'empty', text: `No loom on ${hgfName(hgf())} is off its reference on ${dfmt(D.latest)}. Next: clear the filter (✕) or pick another day with the date chip.`}) : el('p', {class: 'empty', text: `No ${P.skipped.length || P.beams.length ? 'other ' : ''}loom is off its reference today. Next: ${P.skipped.length || P.beams.length || P.runs.length ? 'see the lines below' : 'nothing to do'}.`}), sk, ...bk, ...prioRunLeft(P));
  // 12 Nov 2026 (Divyam): why as short points, impact as a total in rupees with its breakdown.
  const T = ticksDone(TICKS.rows), PD = plantDays();   // MB5 (33): the jobs ticked done
  const rl = (o) => M && P.money ? prioRule([o.x.loom], o.rs) : [];
  const li = P.rows.map((o) => {
    if (o.run) return prioRunLi(o, P, T, PD);
    const why = o.why.slice();
    if (o.beam) why.push({k: 'Warp breaks', t: `${beamBrk(o.beam)}${((r) => r && r.lost > 0 ? `, ${lostTxt(r.lost)} above its benchmark` : '')(bkLost(D, D.latest, [o.beam], 'warp', [D.latest]).rows[0])}: check the beam before the loom`});
    const pricedOff = typeof fxOn === 'function' && fxOn() && typeof fxAll === 'function' && fxAll();
    const imp = [];   // [what, how worked out, ₹ or null]
    if (o.lakh > 0.0005) imp.push(['Lost picks', `${Math.round(o.lakh * 1e5).toLocaleString('en-IN')} picks × ${o.pickBy === 'realisation' ? `${f2(100 * o.rsPicks / (o.lakh * 1e5))} paise per pick of realisation on ${o.x.hg}` : o.pickBy === 'cost' ? `${f2(P.ppPick)} paise fixed + attendance cost per pick made${pricedOff ? ' (this loom-day is not priced)' : ''}` : 'not valued: no costing for the day'}`, o.pickBy ? o.rsPicks : null]);
    if (o.ft3 > 0) imp.push(['Extra air', `${f0(o.ft3)} ft³ at the compressor's ₹ per ft³`, P.cc ? o.rsAir : null]);
    if (o.press > 0) imp.push(['Floor pressure', `down ${f2(o.press)} kgf/cm², if the compressor is turned down by the same amount`, P.cc ? o.rsPress : null]);
    const any = M && imp.some((r) => ok(r[2]));
    if (!M) for (const r of imp) r[1] = r[0] === 'Lost picks' ? `${lostPk(o.lakh * 1e5)} a day` : r[0] === 'Extra air' ? `${f0(o.ft3)} ft³ a day` : r[1];
    const tb = el('table', {class: 'impt nosort'}, el('tbody', {}, ...imp.map((r) => el('tr', {}, el('td', {text: r[0]}), el('td', {class: 'note', text: r[1]}), M ? el('td', {class: 'num', text: ok(r[2]) ? rs(r[2]) : '—'}) : null)),
      any && imp.length > 1 ? el('tr', {class: 'tot'}, el('td', {}, el('b', {text: 'Total'})), el('td', {class: 'note', text: 'a day'}), el('td', {class: 'num'}, el('b', {text: rs(o.rs)}))) : null));
    return el('li', {},
      el('div', {class: 'prio-head'}, loomLink(o.x.loom, D.latest, 'Loom ' + o.x.loom, null, {beside: true}), el('span', {class: 'note', text: ` · ${o.x.hg || '—'}${o.x.width ? `, ${o.x.width} cm` : ''}`}), wfOf(+o.x.loom, o.x.hg),   // CQ3: its weft grade
        P.money ? el('b', {class: 'prio-rs', text: `${rs(o.rs)} a day`}) : null), prioRuleP(rl(o)),
      prioChange(o.x.loom),
      el('div', {class: 'prio-sec'}, el('b', {text: 'Why'}), el('ul', {class: 'why'}, why.map((w) => el('li', {}, el('b', {text: w.k + ': '}), w.t, w.sub ? el('span', {class: 'note', text: ` (${w.sub})`}) : null)))),
      el('div', {class: 'prio-sec'}, el('b', {text: 'Impact'}), el('div', {class: 'tablebox'}, tb),
        M && o.rsReal != null && o.rsCost > 0 ? el('p', {class: 'note', text: `Also ${rs(o.rsCost)} of fixed and staff cost left on fewer picks; not added to the total, which values the lost picks at realisation.`}) : null),
      prioTick(o, T, PD));
  });
  // MB1 (app audit change 7): the note starts with the value the list on the screen uses; the other one follows where a loom of the list has it
  const real = P.rows.some((o) => o.rsReal != null), cost = P.rows.some((o) => o.pickBy === 'cost' && o.lakh > 0.0005);
  const costT = ok(P.ppPick) ? `${f2(P.ppPick)} paise each, the fixed and attendance-following cost per pick made on ${dfmt(P.cd.date)} (these costs run whether or not the loom weaves)` : '';
  const basis = (P.money ? `Ranked by rupees a day. ${real ? `Lost picks are valued at the loom's own realisation per pick that day (sale value at prevailing rate less standard yarn cost, As sold, its own quality), so a loom on a dearer cloth ranks higher.${cost && costT ? ` A loom-day the Realisation tab cannot price is valued at cost instead and says so: ${costT}.` : ''}`
      : costT ? `Lost picks are valued at ${costT}.` : 'Lost picks carry no rupee value here: the costing for this day is not in yet.'}${P.cc ? ` Air and pressure use the compressor's rupees on ${dfmt(P.cc.date)}.` : ''} Air and pressure savings overlap a little, as on the CFM and Pressure tabs.`
    : M ? 'Ranked by lost picks, then extra air: the costing for this day is not in yet, so there are no rupee figures.' : 'Ranked by lost picks, then extra air.')
    + (cqReady() ? ` Each loom is judged on Running only: changeover shifts and minutes stood for a beam are taken out (Beams above and Changeovers by pair on Quality show them).` : '');
  const nl = `${P.looms} loom${P.looms === 1 ? '' : 's'} off their reference`;
  return card('Work on these first', `${dfmt(D.latest)} · top ${P.rows.length} of ${P.looms === P.total ? nl : `${P.total} job${P.total === 1 ? '' : 's'} (${nl})`}${hgf() ? ` on ${hgfName(hgf())}` : ''}`,
    hb, ...prioChart(P, M), el('ol', {class: 'prio'}, li), sk, ...bk, ...prioRunLeft(P), canTick() && tickPast() ? el('p', {class: 'note tickpast', text: `${dfmt(D.latest)} is an earlier day, so no job is ticked done here. Next: pick the latest day with the date chip.`}) : null, el('p', {class: 'note', text: basis}));
}
// MB15A: on a new page the savings rule's lines of a job, as on Today's own list (page_today.js tdWorth)
function prioRule(looms, v) { const on = new Set(looms.map((l) => +l)); return npRuleL(v, [D.latest], (x) => on.has(+x.loom), {one: on.size < 2, n: on.size, own: on.size < 2 ? 'its own picks' : 'their own picks'}); }
const prioRuleP = (L) => L.length ? el('p', {class: 'note prio-rl', text: L.join(' · ')}) : null;
// MB5 (app audit change 30): one warping job in place of one job a loom. The beam first (warped one after another, so one conversation with warping), then
// each loom's own reasons, since a loom can break more than others on any beam. Its rupees are its looms' together, each worked as above.
const runWhy = (r) => { const B = r.beams, v = B.map((o) => `${brkF(o.b.rate, o.b.k)} (${brkSm(o.b.rate, o.b.warp).replace(' · ', ', ')})`); return `${v.slice(0, -1).join(', ')} and ${v[v.length - 1]} breaks a day, against a median of ${brkF(r.med, brkKQ(D, r.width, r.hg, D.latest))} (${f2(r.med)} per 100k machine picks) on the ${r.others} other beams on this cloth`; };
function beamRunTable(r, id, noSort) {
  return actTable(id, ['Beam', 'Loom', ['Warp breaks', 'a day'], ['Times', 'the other beams'], ['Picks lost', 'a day above them'], 'On the loom'],
    r.beams.map((o) => { const d = o.b.off ? o.b.off.day : D.latest; return [[o.no, loomLinkQ(o.b.loom, d), brkDayC(o.b.rate, o.b.warp, o.b.k), o.x == null ? '—' : bkTimes(o.x), sortAs(lostPk(o.lost), o.lost), `${o.b.on ? `since ${dfmt(o.b.on.day)}` : 'before the beam data starts'}${o.b.off ? `, off ${dfmt(o.b.off.day)}` : ''}`],
      [o.num, o.b.loom, brkPd(o.b.rate, o.b.k), o.x, o.lost, o.b.on ? o.b.on.day : '']]; }), [2, 3, 4], null, noSort);
}
function prioRunLi(o, P, T, PD) {
  const r = o.run, off = r.now.filter((l) => !o.looms.some((x) => +x.x.loom === l)), off2 = typeof fxOn === 'function' && fxOn() && typeof fxAll === 'function' && fxAll();
  return el('li', {class: 'prio-run'},
    el('div', {class: 'prio-head'}, el('b', {text: 'Warping job'}), el('span', {class: 'note', text: ` · beams ${beamRunNames(r)} · ${r.hg}, ${r.width} cm`}), P.money ? el('b', {class: 'prio-rs', text: `${rs(o.rs)} a day`}) : null), prioRuleP(P.money ? prioRule(o.looms.map((x) => x.x.loom), o.rs) : []),
    el('div', {class: 'prio-sec'}, el('b', {text: 'Why'}), el('ul', {class: 'why'}, el('li', {}, el('b', {text: 'Beams in a row that break: '}), `${runWhy(r)}: most likely one warping run, not ${r.beams.length} loom faults`))),
    el('div', {class: 'prio-sec'}, el('b', {text: 'Beam first, then loom'}), beamRunTable(r, 'prio-run-' + r.id, true),
      el('ul', {class: 'why'}, o.looms.map((x) => el('li', {}, loomLink(x.x.loom, D.latest, `Loom ${x.x.loom}`), P.money ? `, ${[`${rs(x.rs)} a day`, ...prioRule([x.x.loom], x.rs)].join(' · ')}${off2 && x.pickBy === 'cost' && x.lakh > 0.0005 ? ' (this loom-day is not priced: its lost picks at cost)' : ''}` : '', ': ', x.why.map((w) => `${w.k.toLowerCase()} ${w.t}`).join('; ') || 'off its reference')))),
    el('p', {class: 'note', text: `${off.length ? `Loom${off.length === 1 ? '' : 's'} ${off.map((l) => l + loomQTxt(l, D.latest)).join(', ')} also carr${off.length === 1 ? 'ies' : 'y'} one of these beams, with nothing added: within reference, or left out below. ` : ''}The value is the looms' together. Next: ask warping what these beams shared (the warp lot, the tension, the sizing), then set each loom.`}),
    prioTick(o, T, PD));
}
// MB5 (app audit change 33): a job ticked done, under it on the list. Only the Admin has the button; every role sees the tick. While its 7 plant days are running
// the job stays ticked though it comes back on the list; after them it can be ticked again.
let TICK_MSG = null;
const canTick = () => typeof fxIsAdmin === 'function' ? fxIsAdmin() : isAdmin();   // as the table's own rule (fm_is_owner(), 0008)
function jobRow(o) {   // what is stored: the job as the list says it, with no money
  const run = o.run, looms = run ? run.now : [+o.x.loom], q = run ? run.hg : o.x.hg, w = run ? 'beam first, then loom' : [...new Set(o.why.map((x) => x.k))].map((k) => { const x = o.why.find((y) => y.k === k); return `${k} ${x.t}`; }).concat(o.beam ? ['Warp breaks: beam first'] : []).join('; ');
  return {day: D.latest, job: jobKey(o, TICKS.rows), what: (run ? `Beams ${beamRunNames(run)} on ${q}, looms ${looms.join(', ')}: ${w}` : `Loom ${o.x.loom} on ${q}: ${w}`).slice(0, 300), looms, quality: q};
}
// A job is ticked on the newest day only: the tick is stamped with today's date, which an earlier day of the date chip is not
const tickPast = () => newestL().latest !== D.latest;
const tickPut = async (e, row) => { const b = e.currentTarget; b.disabled = true; TICK_MSG = null;
  try { await addTick(row); } catch (x) { TICK_MSG = {job: row.job, t: saveFail(x, 'save the tick', '')}; } render(); };
const tickOff = (t) => ({day: t.day, job: t.job, what: t.what, looms: t.looms, quality: t.quality, done: false});
function prioTick(o, T, PD) {
  const q = o.run ? o.run.hg : o.x.hg, k = jobKey(o, TICKS.rows), t = T.find((x) => x.job === k && x.quality === q && x.day <= D.latest), n = t ? PD.filter((d) => d > t.t).length : 0, open = t && n < TICK_SIDE;
  const bad = TICK_MSG && TICK_MSG.job === k ? el('p', {class: 'note err', text: TICK_MSG.t}) : null;
  if (!canTick() && !t) return null;
  const btn = (text, row, cls) => el('button', {class: cls, type: 'button', text, 'aria-label': `${text}: ${o.run ? 'the warping job' : `loom ${o.x.loom} (${q})`}`, onclick: (e) => tickPut(e, row)});
  const said = !t ? null : open ? `ticked on ${dfmt(t.t)}: ${n} of ${TICK_SIDE} plant days since. Before and after show under Did the fix work? once all ${TICK_SIDE} are in.` : `last ticked on ${dfmt(t.t)}; its before and after are under Did the fix work?`;
  return el('div', {class: 'prio-tick'}, open ? el('span', {class: 'pill good', text: 'Done'}) : null, said ? el('span', {class: 'note', text: (open ? '' : 'Back on the list, ') + said}) : null,
    !canTick() || tickPast() ? null : !q || q === 'Unassigned' ? el('span', {class: 'note', text: 'It cannot be ticked done: this loom\'s style has no head group yet. Next: give it one under Needs a head group, ' + (npIs() ? 'on Actions.' : 'at the top of this tab.')}) : open ? btn('Untick', tickOff(t), 'link') : btn('Tick as done', jobRow(o), 'ghost'), bad);
}
// Did the fix work? Each ticked job's loom against itself (calc.js tickEffect). Picks for every role; rupees only where the money figures are on, at the loom's own
// realisation per pick over both sides, so a price change is not taken for a better loom. A job is judged by what it was ticked for (calc.js tickFor): air in CFM, main
// pressure in kgf/cm², everything else in picks; only picks carry rupees.
const tickRs = (e) => typeof fxOn === 'function' && fxOn() && typeof fxLd === 'function' ? fcTickRs(e.rows, fxLd) : null;
function tickCard() {
  const title = 'Did the fix work?', f = hgf(), LD = D.complete_days || [], wOf = (n) => String(((D.machine || {})[n] || {}).width || ''), money = typeof fxOn === 'function' && fxOn();
  const all = ticksDone(TICKS.rows).filter((t) => t.t <= D.latest || t.day <= D.latest), T = all.filter((t) => (!t.looms.length || t.looms.some((n) => inW(wOf(n)))) && (!f || (t.quality === f.hg && t.looms.some((n) => wOf(n) === String(f.w)))));
  const bar = el('div', {class: 'toolbar'}, hgfBar(actDayL())), sub = `${wLabel()} · before → after: a loom's 7 plant days before the tick and the 7 after`;
  const err = TICKS.err ? el('p', {class: 'note err', text: TICKS.err}) : null, off = canTick() && !tickPast();   // off: a tick can be taken back here too, once its job has left the list
  if (!T.length && err) return card(title, sub, bar, err);
  if (!T.length) return card(title, sub, bar, f && all.length ? hgfEmpty((n) => `No job on ${n} has been ticked done`, {period: false}) : all.length ? el('p', {class: 'empty', text: `No job on the ${wLabel()} looms has been ticked done; the other width has ${all.length}. Next: pick Both widths.`}) : el('p', {class: 'empty', text: `No job is ticked done yet. Next: ${canTick() ? 'tap Tick as done under a job on Work on these first, on the day it is done' : 'the Admin ticks a job on Work on these first on the day it is done'}; after 7 plant days its loom shows here, before and after.`}));
  const PD = plantDays(), num = (v, g) => ok(v) ? g(v) : '—', pair = (b, a, g) => `${num(b, g)} → ${num(a, g)}`, sg = (v, g) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${g(Math.abs(v))}`;
  const R = T.map((t) => ({t, e: tickEffect(D, t, PD), w: tickFor(t), old: LD.filter((d) => d < t.t).length < TICK_MIN})), show = R.slice(0, 15), go = (r) => `Next: tap ${r.t.looms.length === 1 ? 'the loom' : 'a loom'} for its own days.`;
  const why = (r) => r.e.state === 'none' ? 'No loom is kept with this tick, so there is nothing to compare. Next: tick the job again on Work on these first when it comes back.'
    : r.old ? `No figure: the loom data starts on ${dfmt(LD[0])}, under ${TICK_MIN} days before the tick. ${go(r)}`
    : r.e.state === 'wait' ? `${r.e.n} of ${TICK_SIDE} plant days since. Next: nothing to do; it fills in once all ${TICK_SIDE} are in.`
    : `No figure: under ${TICK_MIN} days on ${r.t.quality} before the tick or after it (another quality, or under ${CQ_MIN_H} running hours a day). ${go(r)}`;
  // one figure the job was for: how it changed, and (for air and pressure, which have no column) its two sides
  const got = (b, a, g, u, up, both, x = ok(b) && ok(a) ? a - b : null) => x == null ? el('div', {class: 'note', text: `${both}: under ${TICK_MIN} days with a reading on one side. Next: tap the loom to see which.`})
    : el('div', {}, el('span', {class: 'delta ' + (chgNone(g(Math.abs(x))) ? 'flat' : x > 0 === up ? 'up-good' : 'up-bad'), text: chgNone(g(Math.abs(x))) ? 'no change' : `${sg(x, g)} ${u}`}), both ? el('div', {class: 'note', text: `${both} ${pair(b, a, g)}`}) : null);
  const rows = show.map((r) => { const e = r.e, w = r.w, good = e.state === 'ok', v = good && w.picks ? tickRs(e) : null, many = e.rows.length > 1 ? `, its ${e.rows.length} looms together` : '';
    const gq = r.t.quality ? `${r.t.quality} · ${wOf(r.t.looms[0])}` : null;   // Group by quality: the job's own, whatever its loom runs now
    const name = el('span', {'data-gq': gq}, r.t.job.startsWith('beams|') ? el('b', {text: 'Warping job '}) : null, ...r.t.looms.flatMap((n, i) => [i ? ', ' : '', loomLink(n, r.t.day, `Loom ${n}`, null, {beside: true})]), el('div', {class: 'note', text: r.t.quality || r.t.what}), r.t.quality && w.kinds.length ? el('div', {class: 'note', text: `Ticked for: ${w.kinds.join(', ').toLowerCase()}`}) : null,
      off ? el('button', {type: 'button', class: 'link', text: 'Untick', 'aria-label': `Untick: ${r.t.job.startsWith('beams|') ? 'the warping job' : `loom ${r.t.looms[0]}`} (${r.t.quality || r.t.what})`, onclick: (e) => tickPut(e, tickOff(r.t))}) : null, TICK_MSG && TICK_MSG.job === r.t.job ? el('div', {class: 'note err', text: TICK_MSG.t}) : null);
    return [[name, el('span', {'data-sort': r.t.t}, dfmt(r.t.t)), good ? pair(e.b.eff, e.a.eff, f1) : '—', good ? el('span', {}, pair(e.b.warp_d, e.a.warp_d, f1), el('small', {class: 'bn'}, el('span', {text: `${pair(e.b.warp_n, e.a.warp_n, f0)} breaks`}), ' · ', el('span', {text: `${pair(e.b.warp, e.a.warp, f2)} per 100k`}))) : '—', good ? pair(e.b.pk, e.a.pk, f0) : '—', good ? sortAs(el('span', {class: 'ticksay'}, w.picks ? got(0, e.d, f0, `picks a day${many}`, true, '') : null, w.picks && money ? el('div', {class: 'note', text: v == null ? 'not priced' : `${sg(v.v, rs)} a day `}, v == null ? null : fxGuessTag(v)) : null,
        w.air ? got(e.b.cfm, e.a.cfm, f1, 'CFM', false, 'Air') : null, w.press ? got(e.b.main, e.a.main, f2, 'kgf/cm²', false, 'Main pressure') : null, e.left.length ? el('div', {class: 'note', text: `without loom${e.left.length === 1 ? '' : 's'} ${e.left.join(', ')} (${r.t.quality}): under ${TICK_MIN} days a side`}) : null), w.picks ? e.d : null) : sortAs(el('span', {class: 'note ticksay', text: why(r)}), null)],
      [r.t.looms[0] || 0, r.t.t, good ? e.a.eff - e.b.eff : null, good ? e.a.warp_d - e.b.warp_d : null, good ? e.a.pk - e.b.pk : null, good && w.picks ? e.d : null], {gq}]; });
  const done = R.filter((r) => r.e.state === 'ok');
  if (typeof wkPut === 'function') { const r = done[0], x = r && r.e.rows[0], k = !r || r.w.picks ? null : r.w.air ? 'air' : 'press', g = {air: 'cfm', press: 'main'}[k] || 'pk'; wkPut('B8', x ? {loom: x.loom, q: r.t.quality, k, b: x.b[g], a: x.a[g], nb: x.b.n, na: x.a.n} : null);
    const v = x && !k && money ? tickRs(r.e) : null; wkPut('K19', v ? {loom: x.loom, q: r.t.quality, d: x.d, pp: v.pp[0]} : null); }
  return card(title, sub, bar, err,
    actTable('ticks', ['Job', 'Ticked on', ['Efficiency', '%'], ['Warp breaks', 'a loom a day'], ['Picks', 'a loom, a whole day'], ['What it brought', 'after less before']], rows, [2, 3, 4, 5], null, false, null, 'job'),
    R.length > show.length ? el('p', {class: 'note', text: `The newest ${show.length} of ${R.length} ticked jobs.`}) : null,
    el('p', {class: 'note', text: `Running only, on the job's own quality, days of ${CQ_MIN_H} running hours or more, ${TICK_MIN} at least on each side; the day of the tick is in neither, so a job is ticked on the day it is done. Picks a whole day = its picks over its minutes × 24 hours, so a short day counts fairly. A job is judged by what it was ticked for: air in CFM and main pressure in kgf/cm² (less is better), everything else in picks.${money ? ' Rupees = those picks at the loom\'s own realisation per pick over the priced days of both sides; "not priced": see Coverage on the Realisation tab for what to link or price. A job for air or pressure alone has no rupees here.' : ''} A new beam or a new yarn lot in these days can move them too. Next: do more of the jobs that worked; look again at one that did not.`}));
}
// A warping job whose looms are all below the list, or none of them off its reference, is still named
function prioRunLeft(P) {
  const R = P.runs.filter((r) => !P.rows.some((o) => o.run === r)); if (!R.length) return [];
  return [el('p', {class: 'note prio-runs', text: `Also ${R.length === 1 ? 'a warping job, not listed: its looms are' : `${R.length} warping jobs, not listed: their looms are`} within reference, left out${P.rows.length ? ', or worth less than the jobs above' : ''}. ${R.map((r) => `Beams ${beamRunNames(r)} on ${r.hg}, ${r.width} cm (loom${r.now.length === 1 ? '' : 's'} ${r.now.join(', ')})`).join('; ')}. Next: see Beams in a row that break, on Warp breaks.`})];
}
// Round C2b (Divyam, 28 Nov 2026, audit #37): the listed looms as ranked bars above the list, the rupees a day in their parts
// (coloured by why: lost picks, extra air, floor pressure; calc.js prioParts), the same figures and audience as the list (the
// owner's lost picks at realisation where priced, everyone else's at cost). With no rupees (no costing for the day), lost picks
// in lakh. Loom by loom only: the list is the day's top looms, so there is no head group view.
// slots 1, 3 and 4 (validated as neighbours in both themes); CC lives in pages-config.js, loaded after this file
const prioSeg = () => ({picks: {name: 'Lost picks', color: CC[0]}, air: {name: 'Extra air', color: CC[2]}, press: {name: 'Floor pressure', color: CC[3]}});
function prioChart(P, M = true) {
  if (!P.rows.length) return [];
  const PRIO_SEG = prioSeg();
  const lab = (o) => `${o.run ? 'Warping job' : `Loom ${o.x.loom}`} · ${o.x.hg || '—'}${o.x.width ? ` · ${o.x.width}` : ''}`, who = (o) => o.run ? `Warping job, beams ${beamRunNames(o.run)} on ${o.run.hg}, ${o.run.width} cm (loom${o.looms.length === 1 ? '' : 's'} ${o.looms.map((x) => x.x.loom).join(', ')}; a tap opens loom ${o.looms[0].x.loom})` : `Loom ${o.x.loom} (${o.x.hg || 'quality not known'})`;
  const go = (o) => () => openLoom(+(o.run ? o.looms[0] : o).x.loom, D.latest);
  const gq = (o) => o.run ? `${o.x.hg} · ${o.x.width}` : null, gqOf = P.rows.some((o) => o.run) ? 'job' : 'loom';   // Group by quality: a warping job goes under its own quality, and the count is then of jobs
  if (!P.money) return [hbars(P.rows.map((o) => ({label: lab(o), loom: o.x.loom, gq: gq(o), v: o.lakh, text: `${pn(o.lakh, 3)} lakh`, ft3: o.ft3, onClick: go(o), title: `${who(o)}: ${pn(o.lakh, 3)} lakh lost picks, ${f0(o.ft3)} ft³ extra air${M ? ' (no rupees: the costing for the day is not in yet)' : ''}`})),
    {aria: 'Work on these first: lost picks by loom', fmt: (v) => pn(v, 3), axis: 'Lost picks, lakh', labelW: 170, nameLabel: 'Loom', sortLabel: 'Lost picks', sortId: 'prio-bars', gqOf, sortBases: [{v: 'ft3', label: 'Extra air', get: (r) => r.ft3}]})];
  // the parts drawn only when they add up to the total (a lost-picks figure below ₹0, e.g. yarn above the sale value, draws one bar)
  const rows = P.rows.map((o) => { const parts = prioParts(o), whole = Math.abs(parts.reduce((a, p) => a + p.v, 0) - o.rs) < 0.5;
    return {label: lab(o), loom: o.x.loom, gq: gq(o), v: o.rs, text: `${rs(o.rs)} a day`, segs: whole ? parts.map((p) => ({v: p.v, name: PRIO_SEG[p.k].name, color: PRIO_SEG[p.k].color})) : null, lakh: o.lakh, onClick: go(o),
      title: `${who(o)}: ${rs(o.rs)} a day = ${whole ? parts.map((p) => `${PRIO_SEG[p.k].name.toLowerCase()} ${rs(p.v)}`).join(' + ') || 'nothing valued' : 'one bar: its lost picks are valued below ₹0 (yarn above the sale value), so its parts do not add up to it'}`}; });
  const used = new Set(P.rows.flatMap((o) => prioParts(o).map((p) => p.k)));
  return [hbars(rows, {aria: 'Work on these first: rupees a day by loom, in parts', fmt: rs, axis: '₹ a day', labelW: 170, wideText: true, nameLabel: 'Loom', sortLabel: 'Rupees a day', sortId: 'prio-bars', gqOf,
      sortBases: [{v: 'lakh', label: 'Lost picks', get: (r) => r.lakh}]}),
    el('div', {class: 'legend'}, Object.entries(PRIO_SEG).filter(([k]) => used.has(k)).map(([, x]) => el('span', {class: 'lg'}, el('span', {class: 'sq', style: `background:${x.color}`}), x.name)))];
}
// ---- BM chain BM2 part B (Divyam, 22 Dec 2026; beam balance design 5.1 to 5.3): beams on Actions. Every state, metre and day is
// calc.js's (beamNow, beamBoard, beamOut, beamDue); metres, hours and counts, so every role. "Not known" is never 0.
const beamShift = (x) => `${dfmt(x.day)}, shift ${x.sh}`;
const beamW = (loom) => { const m = (D.machine || {})[loom]; return !m || inW(m.width); };
const beamSave = () => isPlant() ? 'save the monitor\'s sheet as BEAM BALANCE in that day\'s folder' : 'ask the plant to save the monitor\'s sheet as BEAM BALANCE in that day\'s folder';
const beamNoFile = (d) => `No beam balance file for ${dfmt(d)}, so the beams' state is not known. Next: ${beamSave()}; the next hourly run reads it.`;
function prioBeams(P) {
  const N = beamNow(D);
  if (!N.file) return [el('p', {class: 'note beam-skip', text: `No beam balance file for ${dfmt(D.latest)}, so no loom is left out for its beam. Next: ${beamSave()}.`})];
  const why = {fall: (x) => `in a beam fall since ${beamShift(x.stop.start)}`, changed: (x) => `beam changed on ${beamShift(x.changed.end)}`, low: (x) => `beam low, ${f0(x.bal)} m left, due within a day`};
  const n = P.beams.length, nk = P.rows.flatMap((o) => o.run ? o.looms : [o]).filter((o) => { const x = N.looms.find((y) => y.loom === o.x.loom); return x && (x.state === 'unknown' || x.state === 'standing_unknown'); }), out = [];
  if (n) out.push(el('p', {class: 'note beam-skip', text: `${n} loom${n === 1 ? '' : 's'} left out for ${n === 1 ? 'its beam' : 'their beams'}: ${P.beams.map((b) => `${loomQ(b.loom, D.latest).replace(/^L/, 'l')} ${why[b.why](b.x)}`).join('; ')}. ${n === 1 ? 'It comes' : 'They come'} back 2 shifts after the new beam goes on. Next: see Beams above.`}));
  if (nk.length) out.push(el('p', {class: 'note beam-skip', text: `Listed though ${nk.length === 1 ? 'its' : 'their'} beam balance is not known (past zero, the new length not entered): ${nk.map((o) => loomQ(o.x.loom, D.latest).replace(/^L/, 'l')).join(', ')}. Next: enter the new beam's length on the loom.`}));
  return out;
}
// The Beams card: open falls first (longest first), then the looms whose change ended in the day, then the low beams (soonest first)
const beamCounts = (B) => `${B.falls.length} in a beam fall · ${B.changed.length} changed · ${B.low.length} more due within a day`;
function beamsCard() {
  const B = beamBoard(D, beamW), sub = `${dfmt(D.latest)} · ${wLabel()}`, title = 'Beams';
  if (!B.file) return card(title, sub, el('p', {class: 'empty', text: beamNoFile(D.latest)}));
  const pill = (c, t) => el('span', {class: 'pill ' + c, text: t}), m = (v) => ok(v) ? f0(v) : 'not known';
  const num = (st) => st.same ? `Enter the new beam number (still ${st.beam0}).` : 'Nothing to do.';
  const rows = [
    ...B.falls.map((x) => ({x, k: 0, st: pill('bad', 'Beam fall'), beam: x.beam, left: x.bal, h: x.stop.h, when: `since ${beamShift(x.stop.start)}`, next: 'Gate the new beam, then enter its length and number.'})),
    ...B.changed.map((x) => { const c = x.changed, early = c.kind === 'early';
      return {x, k: 1, st: el('span', {}, pill('good', early ? 'Changed early' : 'Changed'), early && ok(c.fin) ? el('div', {class: 'note', text: `${f0(c.fin)} m left on the old beam`}) : null), beam: x.beam, left: x.bal, h: c.h,
        when: c.start.day + c.start.sh === c.end.day + c.end.sh ? beamShift(c.end) : `${beamShift(c.start)} to ${beamShift(c.end)}`, next: x.bal == null ? 'Enter the new beam\'s length on the loom.' : num(c)}; }),
    ...B.low.map((x) => ({x, k: 2, st: pill('warn', 'Low'), beam: x.beam, left: x.bal, h: null, when: x.left > 0 ? `about ${f1(x.left)} days to the end` : 'at the level where beams finish', next: 'Have the next beam ready.'}))];
  const lag = ((D.beams || {}).lag || {})[D.latest], un = B.unknown.filter((x) => !(x.changed && x.changed.end.day === B.day));
  return card(title, `${sub} · ${beamCounts(B)}`,
    rows.length ? actTable('beams', ['Loom', 'State', 'Beam', ['Left', 'm at the close'], ['Standing', 'h'], 'When', 'Next'],
      rows.map((r) => [[loomLinkQ(r.x.loom, D.latest), r.st, r.beam || '—', m(r.left), ok(r.h) ? f1(r.h) : '—', r.when, r.next], [r.x.loom, r.k, r.beam || '', ok(r.left) ? r.left : null, ok(r.h) ? r.h : null, r.when, r.next]]), [3, 4])
      : el('p', {class: 'empty', text: `No loom was in a beam fall, changed its beam or came within a day of its beam's end on ${dfmt(D.latest)}. Next: see the Gating plan below for the days ahead.`}),
    ...beamRunsNow(D, (b) => beamW(b.loom)).runs.map((r) => el('p', {class: 'note', text: `Warping job: beams ${beamRunNames(r)} on ${r.hg}, ${r.width} cm break together (loom${r.now.length === 1 ? '' : 's'} ${r.now.join(', ')}). Next: beam first, then loom; see Beams in a row that break, on Warp breaks.`})),
    un.length ? el('p', {class: 'note', text: `Balance not known for ${un.length} more loom${un.length === 1 ? '' : 's'} (the counter ran past zero, so the new beam's length was not entered at gating): ${un.map((x) => loomQ(x.loom, D.latest).replace(/^L/, 'l')).join(', ')}. Next: enter the new length on ${un.length === 1 ? 'that loom' : 'each loom'}.`}) : null,
    ok(lag) && lag ? el('p', {class: 'note', text: `The file ran about ${f0(Math.abs(lag))} m behind the looms, so every balance here is moved by that much. Next: ${isPlant() ? 'refresh' : 'ask the plant to refresh'} the monitor before saving.`}) : null,
    el('p', {class: 'note', text: `A beam fall runs from the stop until the new beam weaves: a stop of ${beamLim(D, 'beam_stop_min')} minutes or more in a shift with ${f0(beamLim(D, 'beam_low_m'))} m or less left, or of ${beamLim(D, 'beam_far_h')} h or more with up to ${f0(beamLim(D, 'beam_far_m'))} m. Until a new beam shows it is provisional. Changed = the change ended in this day's shifts. Low = a day or less to ${f0(beamLim(D, 'beam_finish_m'))} m, where beams finish, at the loom's own pace.`}));
}
// The Gating plan: beams due on each of the next 7 days, both widths (a heavy day is the whole shed's); tap a day for its looms
let GPDAY = null;
function gatingCard() {
  const G = beamDue(D, 7), N = beamNow(D), title = 'Gating plan', at = new Map(N.looms.map((x) => [x.loom, x]));
  if (!G.file) return card(title, 'both widths · the next 7 days', el('p', {class: 'empty', text: beamNoFile(D.latest)}));
  const tot = G.days.reduce((a, d) => a + d.looms.length, 0), top = Math.max(1, ...G.days.map((d) => d.looms.length)), hv = beamLim(D, 'beam_heavy_day');
  const cur = G.days.find((d) => d.day === GPDAY) || G.days.find((d) => d.looms.length) || G.days[0], wd = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', {weekday: 'short', timeZone: 'UTC'});
  const falls = N.looms.filter((x) => x.state === 'fall').length, un = G.unknown, list = cur.looms.map((l) => at.get(l)).sort((a, b) => a.left - b.left || a.loom - b.loom);
  return card(title, `${dfmt(G.days[0].day)} – ${dfmt(G.days[6].day)} · both widths · ${tot} beam${tot === 1 ? '' : 's'} due in 7 days${G.days.some((d) => d.heavy) ? ` · heavy (${hv} or more): ${G.days.filter((d) => d.heavy).map((d) => dfmt(d.day)).join(', ')}` : ''}`,
    el('div', {class: 'gplan', role: 'group', 'aria-label': 'Beams due by day'}, G.days.map((d) => el('button', {type: 'button', class: 'gpday' + (d.heavy ? ' heavy' : ''), 'data-day': d.day, 'aria-pressed': d.day === cur.day ? 'true' : 'false',
      'aria-label': `${dfmt(d.day)}: ${d.looms.length} beam${d.looms.length === 1 ? '' : 's'} due${d.heavy ? ', a heavy day' : ''}`, onclick: (e) => { GPDAY = d.day; redrawCard(e.currentTarget); }},
      el('span', {class: 'gpbar', 'aria-hidden': 'true'}, el('i', {style: `height:${Math.round(100 * d.looms.length / top)}%`})), el('b', {text: String(d.looms.length)}), el('span', {text: dfmt(d.day)}), el('span', {class: 'note', text: d.heavy ? 'heavy' : wd(d.day)})))),
    list.length ? actTable('gating', [`Due ${dfmt(cur.day)}`, ['Left', 'm at the close'], ['Pace', 'm a day'], ['To the end', 'days'], 'Beam'],
      list.map((x) => [[loomLinkQ(x.loom, D.latest), f0(x.bal), f0(x.pace), f1(Math.max(0, x.left)), x.beam || '—'], [x.loom, x.bal, x.pace, x.left, x.beam || '']]), [1, 2, 3]) : el('p', {class: 'empty', text: `No beam is due on ${dfmt(cur.day)}. Next: tap another day.`}),
    falls ? el('p', {class: 'note', text: `${falls} loom${falls === 1 ? ' is' : 's are'} in a beam fall now and not counted here. Next: see Beams above.`}) : null,
    un.length ? el('p', {class: 'note', text: `Not counted, balance not known (${un.length}): ${un.map((l) => loomQ(l, D.latest).replace(/^L/, 'l')).join(', ')}. Next: enter the new length on ${un.length === 1 ? 'that loom' : 'each loom'}.`}) : null,
    el('p', {class: 'note', text: `Days to the end = (metres left at the close of ${dfmt(D.latest)} − ${f0(beamLim(D, 'beam_finish_m'))} m, where beams finish) ÷ the loom's median metres a day over its last 3 days, rounded up to a day. The monitor's own forecast is not used: it counts down to 0 and runs about a day late.`}));
}
// Round A1: the loom's last quality change in the loom data (the last 60 complete days), under its name in the list
function prioChange(loom) {
  const c = lastChange(D.loomdays, loom, D.latest);
  if (!c.first) return null;
  return el('div', {class: 'note prio-co', text: c.change ? `Quality changed on ${dfmt(c.change.date)}${c.change.from.length ? ` from ${c.change.from.join(', ')}` : ''} to ${c.change.to.join(', ')}`
    : `No quality change since ${dfmt(c.first)}, the first day in the loom data`});
}

// BM2 (beam balance design 5.5): the Efficiency tile's note, the same day with the beam stops taken out; the tile's own figure stays
const effNb = () => { const e = beamEff(D, (D.loomdays || []).filter((x) => x.date === D.latest && inW(x.width) && x.run > 0)); return e ? `${f1(e.eff)}% without beam changes` : null; };
// The day's figures as tiles, and under them the view of the open one (Round A1). MB8: on their own, so All analysis on Today has the same cards; no loom ran in the width: no tiles
function actTiles(M = true) {   // M false: no paise and no rupees, for the plant on Today (spec 1.8)
  // MB5 (app audit change 34): the days before on which a loom of the picked width ran; one without is left out of the average, and each tile's own count (dn) says so
  const PDs = priorDates().filter((d) => kpiSet([d])), day = kpiSet([D.latest]), pr = PDs.length ? kpiSet(PDs) : null;
  const wt = cqDayWt(D, D.latest), half = wt < 1; if (pr && half) for (const k of ['picks_l', 'floor_cfm', 'air', 'off_h']) if (ok(pr[k])) pr[k] *= wt;   // CQ2: a half day against half an average day
  const PK = PDs.map((d) => kpiSet([d])), dn = (k) => PK.filter((r) => ok(r[k])).length;
  const kp = el('div', {class: 'kpis act'});
  // each tile ends with a 7-day trend line (the last 7 complete days up to the day shown; the last point is that day)
  const kpi = (label, val, unit, d, sub, sp) => el('div', {class: 'card kpi'}, el('div', {class: 'label', text: label}), el('div', {class: 'val'}, val, unit ? el('small', {text: unit}) : null), sub ? el('div', {class: 'note', text: sub}) : null, d, sp || null);
  const last7 = (D.complete_days || []).filter((d) => d <= D.latest).slice(-7), K7 = last7.map((d) => ({d, k: kpiSet([d])}));
  const spk = (vals, fmt, label) => last7.length > 1 ? el('div', {}, spark(vals, {aria: `${label}, last ${last7.length} days`, title: `${label}: ` + last7.map((d, i) => `${dfmt(d)} ${fmt(vals[i])}`).join(' · ')}),
    el('div', {class: 'spk'}, el('span', {text: dfmt(last7[0])}), el('span', {text: `${last7.length} days`}), el('span', {text: dfmt(last7.at(-1))}))) : null;
  const sp = (k, fmt, label) => spk(K7.map((r) => r.k ? r.k[k] : null), fmt, label);
  if (day && typeof wkPut === 'function') {   // Round J: the figures the tiles are drawn with, for their Working
    const L0 = (D.loomdays || []).filter((x) => x.date === D.latest && inW(x.width) && x.run > 0), A0 = agg(L0);
    if (A0) { wkPut('A1', {fpicks: A0.fpicks + pfOn([D.latest]).reduce((a, x) => a + x.fpicks, 0), days: 1}); wkPut('A2:eff', {run: A0.run, tot: A0.run + A0.stop}); wkPut('A2:rpm', {picks: A0.picks, run: A0.run});
      const no = (npIs() || NP_MENU) && !(A0.air > 0);   // MB14: no CFM reading that day is a gap for the Working too, as on the page
      wkPut('B1:cfm', no ? null : {air: A0.air, run: A0.run}); wkPut('B1:total', no ? null : {air: A0.air}); }
    wkPut('B1:off', {min: (D.util || []).filter((u) => u.date === D.latest && inW(u.width)).reduce((a, u) => a + u.off, 0)});
    if (A0) wkPut('B1:weft', ok(A0.weft) ? {wb: A0.weft, picks: L0.reduce((a, x) => a + (ok(x.weft) ? x.picks || 0 : 0), 0), t: recMin(L0.filter((x) => ok(x.weft)))} : null);
    wkPut('A6', pr ? {now: day.picks_l, prev: pr.picks_l, n: PDs.length, dp: 2, unit: 'lakh', half} : null);
  }
  if (day) {
    kp.append(
      actTap(kpi('Picks', f2(day.picks_l), 'lakh', delta(day.picks_l, pr && pr.picks_l, true, (x) => x.toFixed(2), ' lakh', dn('picks_l'), half), pfNote([D.latest]) || null, sp('picks_l', f2, 'Picks, lakh')), 'picks'),
      actTap(kpi('Efficiency', f1(day.eff), '%', delta(day.eff, pr && pr.eff, true, (x) => x.toFixed(1), ' pts', dn('eff')), effNb(), sp('eff', f1, 'Efficiency, %')), 'eff'),
      kpi('Speed while running', f0(day.rpm), 'RPM', delta(day.rpm, pr && pr.rpm, true, (x) => x.toFixed(0), ' RPM', dn('rpm')), null, sp('rpm', f0, 'RPM')),
      kpi('Average CFM per loom', f1(day.cfm), 'CFM', delta(day.cfm, pr && pr.cfm, false, (x) => x.toFixed(1), ' CFM', dn('cfm')), 'ft³/min while running, run-weighted', sp('cfm', f1, 'Average CFM per loom')),
      actTap(kpi('Total CFM consumption', f0(day.floor_cfm), 'CFM', delta(day.floor_cfm, pr && pr.floor_cfm, false, (x) => x.toFixed(0), ' CFM', dn('floor_cfm'), half), `24-h average draw of all looms · average ${f1(day.cfm)} CFM per loom while running`, sp('floor_cfm', f0, 'Total CFM')), 'cfm'),
      actTap(kpi('Powered down', f1(day.off_h), 'loom-h', delta(day.off_h, pr && pr.off_h, false, (x) => x.toFixed(1), ' h', dn('off_h'), half), null, sp('off_h', f1, 'Powered down, loom-h')), 'off'),
      stopsTap(kpi('Weft breaks', f1(day.weft_d), ok(day.weft_d) ? BRK_U : '', delta(day.weft_d, pr && pr.weft_d, false, (x) => x.toFixed(1), '', dn('weft_d')), ok(day.weft_d) ? `${brkSm(day.weft_rate, day.weft)}${ok(day.weft_h) ? ` · ${f1(day.weft_h)} loom-h stopped` : ''}${wfTileLost()}` : 'no weft breaks in the day\'s loom files. Next: see Files per day on Data health', sp('weft_d', f1, 'Weft breaks a loom a day'))));   // CQ3
    const fl = (D.pressure.floor || []).slice(-1)[0];
    const fm = new Map((D.pressure.floor || []).map((f) => [f.date, f.floor]));
    if (fl && typeof wkPut === 'function') wkPut('B1:floor', ok(fl.floor) ? {floor: fl.floor, loom: fl.loom, hg: fl.hg} : null);
    // K4: a day with no main pressure reading is a gap with its next step, never 0.00 kgf/cm²
    if (fl) kp.append(actTap(kpi('Floor pressure', f2(fl.floor), ok(fl.floor) ? 'kgf/cm²' : '', el('span', {class: 'delta flat', text: ok(fl.floor) ? `both widths · loom ${fl.loom}, ${fl.hg}` : 'no main pressure reading on this day'}), ok(fl.floor) ? null : 'Next: open this tile for what to check', spk(last7.map((d) => fm.has(d) ? fm.get(d) : null), f2, 'Floor pressure, kgf/cm²')), 'floor'));
    if (M && typeof fxActionTiles === 'function') kp.append(...fxActionTiles(kpi, last7, spk));   // 12 Nov 2026: realisation per pick (owner) and cost per pick
    if (typeof tcActionTiles === 'function') kp.append(...tcActionTiles(kpi, M));   // Round F: target cost per pick, folding shortage (+ owner: target profit; Round A1: no target realisation tile)
    if (M && typeof fxBeActTile === 'function') { const t = fxBeActTile(kpi, last7, spk); if (t) kp.append(t); }   // Round A1: Break-even realisation (owner)
  }
  return [kp, day ? actView() : null].filter(Boolean);
}
// The critical flags of the day's data and floor; none: null (MB8: Today's All analysis shows the same card)
function flagsCard() {
  const al = (D.alerts || []).filter((a) => a.level === 'Critical');
  return al.length ? card('Data and floor flags', null, el('ul', {class: 'alerts'}, al.slice(0, 8).map((a) => el('li', {}, el('span', {class: 'pill bad', text: a.scope}), el('span', {}, linkify(a.msg, null, true)))))) : null;   // K chain R2: each loom named with its quality
}
function pageActions() {
  const s = el('section', {class: 'page', id: 'actions'});
  const day = kpiSet([D.latest]);
  s.append(el('div', {}, el('h2', {text: `${wLabel()} on ${dfmt(D.latest)}`}),
    el('p', {class: 'lead', text: 'Day totals across shifts A and B for the day shown. Every arrow is against the average of the 7 plant days before it. Everything on this page uses the latest day only.'}),
    shutTxt([D.latest]) ? el('p', {class: 'note shutnote', text: `${shutTxt([D.latest])}. Picks, Total CFM and Powered down are compared with half the average of the 7 plant days before it; the drop is the closed shift, not the looms.`}) : null));
  // Round GL2 (B chain, 22 Dec 2026; guessed links design 3.1): Guessed links first, while any guess is open (switch On)
  const gcard = typeof fxGuessCard === 'function' ? fxGuessCard() : null;
  if (gcard) s.append(gcard);
  // Round A1 (Divyam, 24 Nov 2026): Needs a head group at the top of the tab, folded unless a style is waiting for one
  // CQF (spec 13.2): the costing file's names still not sure sit on it too, under the loom names
  s.append(assignCard([...(D.unassigned || []), ...(typeof costNames === 'function' ? costNames() : [])], {pending: true}));
  s.append(...actTiles());
  if (day) { s.append(beamsCard()); s.append(priorityCard()); s.append(cardFn(tickCard)); s.append(cardFn(gatingCard)); }   // BM2: Beams above Work on these first, the Gating plan under it
  if (day && typeof tcCard === 'function') { const c = tcCard(); if (c) s.append(c); }   // Round F: Where the saving is (opens from the Target cost per pick tile)
  s.append(cardFn(() => trendCard('actions', trendSubj0())));   // K chain R2: its period and line boxes redraw this card alone   // Round A2 (Divyam, 24 Nov 2026): the Trend card, moved here from Quality

  if (day && typeof prodCheckActions === 'function') s.append(prodCheckActions());   // Round A9 (Divyam, 26 Nov 2026): every role, metres only
  const al = flagsCard(); if (al) s.append(al);
  return s;
}

// ---------------------------------------------------------------- Round A1 (Divyam, 24 Nov 2026): tiles that open a view
// Seven Actions tiles open a view under the tiles (one at a time; tapping the tile again, or Close, shuts it; not kept across
// loads): Picks, Efficiency and Total CFM consumption by quality, Powered down loom by loom, the looms at the floor pressure,
// (fabric.js) Realisation per pick by quality and Break-even realisation by day, (costing.js) Folding shortage by day. Owner
// only for now (Divyam: who sees what is a later round). Every tile that opens something carries a note on pointing at it
// (data-tip, drawn by style.css) and, where nothing can point (a phone), the same words under the tile (.taphint).
let ACTOPEN = null;
const actOwn = () => typeof fxIsOwner === 'function' && fxIsOwner() && !isPlant();
const ACTV = {picks: ['Picks by quality', 'picks by quality'], eff: ['Efficiency by quality', 'efficiency by quality'], cfm: ['Average CFM per loom by quality', 'average CFM per loom by quality'],
  off: ['Powered down, loom by loom', 'which looms were powered down, their quality and for how long'], floor: ['Looms at the floor pressure', 'which looms ran at this pressure'],
  real: ['Realisation per pick by quality', 'realisation per pick by quality'], fold: ['Folding shortage by day', 'how the folding shortage moved over the month'],
  be: ['Break-even realisation by day', 'break-even realisation day by day, month to date'],
  fq: ['Folded cost per pick by quality', 'the folded cost per pick of each quality, on the loom cost method']};   // Round A3 (item 8)
function tapTip(k, tip, hint) { if (!k) return k; k.dataset.tip = tip; if (hint !== false) k.append(el('div', {class: 'note taphint', text: tip})); return k; }
function actTap(k, id) {
  if (!k || !actOwn() || !ACTV[id]) return k;
  const [title, what] = ACTV[id], on = ACTOPEN === id, lb = k.querySelector('.label'), label = lb ? lb.textContent : title;
  k.classList.add('tap'); if (on) k.classList.add('sel');
  k.dataset.act = id; k.setAttribute('role', 'button'); k.setAttribute('tabindex', '0'); k.setAttribute('aria-pressed', on ? 'true' : 'false');
  k.setAttribute('aria-label', `${label}: ${on ? 'close' : 'open'} ${title}`);
  tapTip(k, on ? `Tap again to close ${title}` : `Tap to see ${what}`);
  const go = () => {
    ACTOPEN = on ? null : id; render();
    requestAnimationFrame(() => { const t = document.querySelector(`#main .kpi[data-act="${id}"]`); if (t) t.focus({preventScroll: true});
      const c = document.getElementById('actview'); if (c && ACTOPEN) c.scrollIntoView({block: 'nearest', behavior: 'smooth'}); });
  };
  k.addEventListener('click', (e) => { if (e.target.closest('.wkb, a, button, input, select')) return; go(); });
  k.addEventListener('keydown', (e) => { if (e.target !== k) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  return k;
}
// CQ3: the Weft breaks tile opens the Stops tab, for every role; WD2: with what the breaks above the benchmark lose, the 14 days' own figure of Weft by quality
function wfTileLost() { const v = wfGrades(D, D.latest).rows.filter((r) => inW(r.w) && ok(r.gain)); return v.length ? ` · last 14 days: ${lostLk(v.reduce((a, r) => a + r.gain, 0))} lakh picks lost a day above the benchmark` : ''; }
function stopsTap(k) {
  k.classList.add('tap'); k.setAttribute('role', 'button'); k.setAttribute('tabindex', '0'); k.setAttribute('aria-label', 'Weft breaks: open Stops'); tapTip(k, 'Tap for the qualities and looms behind it, on Stops');
  k.addEventListener('click', (e) => { if (!e.target.closest('.wkb, a, button, input, select')) npTab('utilisation'); });
  k.addEventListener('keydown', (e) => { if (e.target === k && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); npTab('utilisation'); } });
  return k;
}
function actView() {
  if (!ACTOPEN || !actOwn()) return null;
  return cardFn(actView0);   // K chain R2: a control inside the open view that only changes the view redraws it alone
}
function actView0() {
  if (!ACTOPEN || !actOwn()) return null;
  const f = {picks: actPicksCard, eff: actEffCard, cfm: actCfmCard, off: actOffCard, floor: actFloorCard,
    real: typeof fxRealQCard === 'function' ? fxRealQCard : null, fold: typeof tcFoldCard === 'function' ? tcFoldCard : null, be: typeof fxBeTrendCard === 'function' ? fxBeTrendCard : null, fq: typeof fxFoldQCard === 'function' ? fxFoldQCard : null}[ACTOPEN];
  const c = f ? f() : null;
  if (!c) return null;
  c.id = 'actview'; c.classList.add('actview');
  const h = c.querySelector('.cardhead');
  if (h) h.append(el('button', {class: 'link actclose', type: 'button', text: 'Close', 'aria-label': `Close ${ACTV[ACTOPEN][0]}`, onclick: (e) => { e.stopPropagation(); ACTOPEN = null; render(); }}));
  return c;
}
const actDayL = () => (D.loomdays || []).filter((x) => x.date === D.latest && inW(x.width) && x.run > 0);
const actPct = (x) => ok(x) ? (100 * x).toFixed(1) + '%' : '—';
const actHgCell = (o) => hgLink(o.hg, o.width, D.latest, `${o.hg} · ${o.width}`);
const actSub = () => `${dfmt(D.latest)} · ${wLabel()}`;
// A view's table; on a phone (560 px and narrower) one block per row, each figure named, sortable on the same columns, the
// Total under them (a wide table would scroll sideways inside the card). rows: [[cells], [sort values], loom?]; tot: the Total's cells.
// MB4: with a row's loom as its third part the blocks follow Group by quality, as the table does on a laptop; def = the default Sorting basis on a phone ({b: 'c' + column, d}).
const phoneW = () => window.matchMedia('(max-width: 560px)').matches, actPhone = () => !NP_MENU && phoneW();   // MB14: with the new menu a phone has the table itself, as two-line rows (npPhRows, frame.js); the blocks stay with the old tabs
// Round A10 (the wording list): a long note on a laptop, its short twin (280 characters or fewer, the detail in the Guide) on a phone
const notePh = (long, short) => [el('p', {class: 'note offph', text: long}), el('p', {class: 'note onph', text: short})];
const noteMax = (long, short) => long.length > 280 ? notePh(long, short) : [el('p', {class: 'note', text: long})];   // MB4: a note that lists names: its short twin only when the list makes it long
// Round C2b (Divyam, 28 Nov 2026, audit #28): a tile's note kept within 3 lines on a laptop (.cap3; the short text, as on a
// phone), its full text on pointing at it (title) and at the top of the view the tile opens, or in the Guide when it opens none
const kpiCap = (k, full) => { const n = k && k.querySelector(':scope > .note'); if (n) { n.classList.add('cap3'); if (full) n.title = full; } return k; };
// fix: rows of figures, or a few rows in a fixed order inside a list: not a list to sort (MB4, MB5: no Sorting basis, laptop or phone)
// A row's third part is its loom, or {gq} the quality it goes under when that is not its loom's of the day (a ticked job's own); of: what a row is, for the count beside the quality's name
function actTable(id, heads, rows, num, tot, fix, def, of = 'loom') {
  if (!actPhone()) { const t = table(heads, [...rows.map((r) => r[0]), ...(tot ? [tot] : [])], num); t.querySelector('table').dataset.gbof = of; return fix ? el('div', {class: 'nosort'}, t) : t; }
  const nm = (h) => Array.isArray(h) ? (h[1] === 'ran' || h[1] === 'running' ? `${h[0]} ${h[1]}` : h[1] === 'which' ? h[0] : `${h[0]} (${h[1]})`) : h;   // "Looms ran: 3", not "Looms, ran: 3"
  const blk = (cells, t) => el('div', {class: 'actblk' + (t ? ' tot' : '')}, el('div', {class: 'actblk-h'}, cells[0]),
    el('div', {class: 'actblk-b'}, ...cells.slice(1).map((c, i) => c === '' ? null : el('span', {}, el('span', {class: 'note', text: nm(heads[i + 1]) + ': '}), c))));
  const bases = heads.map((h, i) => ({v: 'c' + i, label: Array.isArray(h) ? h[0] : h, get: (r) => r[1][i], d: i ? 'd' : 'a'}));
  const all = (R) => {
    if (fix || !gbq() || R.length < 2 || !R.every((r) => r[2] != null)) return el('div', {}, R.map((r) => blk(r[0])));
    const st = sortGet('c:act-' + id) || def, c = st && st.b && st.b !== 'none' ? +st.b.slice(1) : -1, val = (r) => c >= 0 && ok(r[1][c]) ? r[1][c] : null, cap = c > 0 ? bases[c].label : '';
    return el('div', {}, gbqGroups(R, (r) => 'gq' in Object(r[2]) ? r[2].gq : gbqQualOf(D.loomdays, r[2], D.latest), val, 'avg', c >= 0 ? (st.d === 'a' ? 'a' : 'd') : null).flatMap((g) =>
      [el('div', {class: 'gbqblk', text: `${g.name} · ${g.n} ${of}${g.n === 1 ? '' : 's'}${g.fig == null || !cap ? '' : ` · ${cap}, average ${gbqFig(g.fig, g.rows.map((r) => r[0][c] && r[0][c].nodeType ? r[0][c].textContent : r[0][c] ?? ''))}`}`}), ...g.rows.map((r) => blk(r[0]))]));
  };
  return el('div', {class: 'actblks'}, fix ? all(rows) : sortableChart('act-' + id, rows, bases, all, def || null), tot ? blk(tot, true) : null);
}
function actQBars(R, o) {
  return hbars(R.map((q) => ({label: `${q.hg} · ${q.width}`, v: o.v(q), text: o.text(q), color: o.color ? o.color(q) : null, onClick: () => openHg(q.hg, q.width, D.latest),
    title: `${q.hg}, ${q.width} cm: ${o.title(q)} · ${q.n} loom${q.n === 1 ? '' : 's'}`})), {aria: o.aria, axis: o.axis, labelW: 150, limit: 15, more: 'qualities', nameLabel: 'Head group', sortLabel: o.sortLabel, ref: o.ref || null});
}
// BM chain BM2: the three quality views follow one period bar (LPG.act; Last day to begin with, when every word and figure is the
// tile's day's). Over a period: Σ ÷ Σ over its loom-days; picks are the period's total with the average a day beside it.
const actPerSub = (P) => P.one ? actSub() : `${P.span} · ${P.n} day${P.n === 1 ? '' : 's'} · ${wLabel()}`;
const actPerBar = (P) => lPerBar('act', P.all, {P, label: 'Period for the quality views', also: npIs() ? 'the same period on the other cards of this page by quality' : cMon() ? null : typeof fxOn === 'function' && fxOn() ? 'the same period on the five quality views' : 'the same period on Picks, Efficiency and Average CFM'});   // BM4: Realisation per pick and Folded cost follow it too
const actNone = (P) => P.one ? el('p', {class: 'empty', text: 'No loom ran on this day. Pick another day with the date chip at the top of the page.'}) : perEmpty(P);
// CQ2: the rows of a quality view on the basis picked: Running only's own minutes, efficiency and CFM per loom beside the As run picks, air and looms
function actOnBasis(recs) {
  const Q = actByQuality(recs), run = cqBasis() === 'run'; if (!run) return {R: Q.rows, T: Q.total, out: null};
  const C = new Map(actByQuality(cqRecs(D, recs)).rows.map((r) => [r.key, r]));
  const R = Q.rows.map((r) => { const c = C.get(r.key) || {run: 0, stop: 0}, low = c.run < CQ_MIN_H * 60; return Object.assign({}, r, {run: c.run, stop: c.stop, eff: low ? null : c.eff, cfm: low ? null : c.cfm, low}); });
  return {R, T: Q.total, out: cqOut(D, recs)};
}
const actLowNote = (R) => { const L = R.filter((r) => r.low); return L.length ? el('p', {class: 'note', text: `No figure, under ${CQ_MIN_H} running hours left: ${L.map((r) => `${r.hg} · ${r.width} (${f1(r.run / 60)} h)`).join(', ')}. Next: pick a longer period, or As run.`}) : null; };
const actOutNote = (o, unit) => !o ? null : el('p', {class: 'note', text: `The rows are Running only; the Total is As run, as the tile. Between them: ${unit(o)}${cqOutTxt(o) ? ` (${cqOutTxt(o)})` : ''}.${cqNcTxt(o) ? ` ${cqNcTxt(o).replace(/^n/, 'N')}, so ${o.nobeam + o.unk + o.odd === 1 ? 'it stays' : 'they stay'} As run.` : ''}`});
function actPicksCard() {
  const P = perOf('act'), PF = pfOn(P.set), Q = actByQuality(perRecs(P, 0).concat(PF)), R = Q.rows, T = Q.total, lk = (q) => q.fpicks / PICK_LAKH, wd = P.one ? 'day' : 'period';
  if (!R.length) return card(ACTV.picks[0], actPerSub(P), actPerBar(P), actNone(P));
  const av = (q) => P.one ? [] : [f2(lk(q) / P.n)];
  return card(ACTV.picks[0], `${actPerSub(P)} · each quality's picks and its share of the ${wd}'s`, actPerBar(P),
    actQBars(R, {v: lk, text: (q) => `${f2(lk(q))} · ${actPct(q.share)}`, title: (q) => `${f2(lk(q))} lakh picks${P.one ? '' : ` (${f2(lk(q) / P.n)} a day)`}, ${actPct(q.share)} of the ${wd}'s picks`, aria: 'Picks by quality', axis: P.one ? 'Picks, lakh' : 'Picks in the period, lakh', sortLabel: 'Picks'}),
    actTable('picks', ['Head group', ['Looms', 'ran'], ['Picks', P.one ? 'lakh' : 'lakh in the period'], ...(P.one ? [] : [['Average', 'lakh a day']]), ['Share', `of the ${wd}'s picks`]],
      R.map((q) => [[q.pf.size ? el('span', {}, actHgCell(q), ' ', pfTag(`plant figure, ${q.pf.size} loom${q.pf.size === 1 ? '' : 's'}`)) : actHgCell(q), q.n, f2(lk(q)), ...av(q), actPct(q.share)], [q.hg, q.n, q.fpicks, ...(P.one ? [] : [q.fpicks / P.n]), q.share]]), P.one ? [1, 2, 3] : [1, 2, 3, 4], [el('b', {text: 'Total'}), T.n, el('b', {text: f2(lk(T))}), ...av(T), '100.0%']),
    el('p', {class: 'note', text: P.one ? 'Picks = fabric picks ÷ 39.37, in lakh, as on the tile; a loom that changed quality that day counts once in each quality it ran, so the Looms column can add up to more than the Total. Shown as bars rather than a pie: with this many qualities the slices of a pie would be too thin to compare.'
      : `Picks = fabric picks ÷ 39.37, in lakh, added over the ${P.n} days; Average = that ÷ ${P.n}, every day of the period counted. A loom that ran two qualities counts once in each, so the Looms column can add up to more than the Total. The tile above stays on ${dfmt(D.latest)}.`}),
    PF.length ? el('p', {class: 'note', text: `Plant figure: ${pfWords(PF)} sent no reading, so the costing file's own picks are counted here and in the Total; no efficiency, RPM or CFM has them. Next: ${isPlant() ? 'tell the owner' : 'see Missed loom readings on Data health'}.`}) : null);
}
function actEffCard() {
  const P = perOf('act'), {R, T, out} = actOnBasis(perRecs(P, 0)), line = EFF_BAD();
  if (!R.length) return card(ACTV.eff[0], actPerSub(P), actPerBar(P), actNone(P));
  return card(ACTV.eff[0], `${actPerSub(P)} · minutes run ÷ minutes run and stopped, quality by quality · ${cqName()}`, actPerBar(P), el('div', {class: 'toolbar'}, cqSeg()),
    actQBars(R.filter((q) => ok(q.eff)), {v: (q) => q.eff, text: (q) => f1(q.eff) + '%', color: (q) => ok(q.eff) && q.eff < line ? 'var(--bad)' : 'var(--bar)', title: (q) => `${f1(q.eff)}% efficiency (${f1(q.run / 60)} h run, ${f1(q.stop / 60)} h stopped)`,
      aria: 'Efficiency by quality', axis: 'Efficiency, %', sortLabel: 'Efficiency', ref: {v: line, label: `${f0(line)}% line`}}),
    el('div', {class: 'legend'}, el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--bad)'}), `below the ${f0(line)}% line`), el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--bar)'}), 'at or above it'), el('span', {class: 'lg'}, legendShape('dash'), `the ${f0(line)}% line`)),
    actTable('eff', ['Head group', ['Looms', 'ran'], ['Efficiency', '%'], ['Run', P.one ? 'h' : 'h in the period'], ['Stopped', P.one ? 'h' : 'h in the period']],
      R.map((q) => [[actHgCell(q), q.n, effCell(q.eff), f1(q.run / 60), f1(q.stop / 60)], [q.hg, q.n, q.eff, q.run, q.stop]]), [1, 2, 3, 4], [el('b', {text: out ? 'Total, As run' : 'Total'}), T.n, el('b', {text: f1(T.eff)}), f1(T.run / 60), f1(T.stop / 60)]),
    actOutNote(out, (o) => `${f1(o.run / 60)} h run and ${f1(o.stop / 60)} h stopped taken out`), actLowNote(R),
    el('p', {class: 'note', text: P.one ? `Efficiency = minutes run ÷ (minutes run + minutes stopped), as on the tile; the line is the ${f0(line)}% below which a loom counts as bad, whatever the quality. Run and stopped are added over the looms, in h.`
      : `Efficiency = all the minutes run ÷ all the minutes run and stopped over the ${P.n} days, not an average of daily figures; the line is the ${f0(line)}% below which a loom counts as bad, whatever the quality. The tile above stays on ${dfmt(D.latest)}.`}));
}
function actCfmCard() {
  const P = perOf('act'), X = perRecs(P, 0), {R: R0, T, out} = actOnBasis(X), R = npIs() ? R0.filter((q) => q.floor_cfm > 0) : R0, fl = (q) => q.floor_cfm / P.n, off = airOffNote(X);   // MB9: on Floor a quality with no loom read is no bar and no row, never 0
  if (!R.length) return card(ACTV.cfm[0], actPerSub(P), actPerBar(P), off || actNone(P));
  return card(ACTV.cfm[0], `${actPerSub(P)} · air ÷ minutes run, quality by quality · ${cqName()}`, actPerBar(P), el('div', {class: 'toolbar'}, cqSeg()),
    actQBars(R.filter((q) => ok(q.cfm)), {v: (q) => q.cfm, text: (q) => f1(q.cfm), title: (q) => `${f1(q.cfm)} CFM per loom while running, ${f0(fl(q))} CFM over 24 h, ${actPct(q.airShare)} of the floor's air`,
      aria: 'Average CFM per loom by quality', axis: 'Average CFM per loom while running', sortLabel: 'Average CFM per loom', ref: {v: T.cfm, label: `Floor ${f1(T.cfm)}`}}),
    el('div', {class: 'legend'}, el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--bar)'}), 'the quality'), el('span', {class: 'lg'}, legendShape('dash'), 'the floor\'s average CFM per loom')),
    actTable('cfm', ['Head group', ['Looms', 'ran'], ['Average CFM per loom', 'CFM while running'], ['Total CFM', 'CFM, 24-h average'], ['Share of air', '%']],
      R.map((q) => [[actHgCell(q), q.n, f1(q.cfm), f0(fl(q)), actPct(q.airShare)], [q.hg, q.n, q.cfm, q.floor_cfm, q.airShare]]), [1, 2, 3, 4], [el('b', {text: 'Total'}), T.n, el('b', {text: f1(T.cfm)}), el('b', {text: f0(fl(T))}), '100.0%']),
    out ? el('p', {class: 'note', text: `Average CFM per loom is on Running only; Total CFM and Share of air are As run, as the tiles${cqOutTxt(out) ? ` (taken out of the average: ${cqOutTxt(out)})` : ''}.`}) : null, actLowNote(R), off,
    el('p', {class: 'note', text: P.one ? 'Average CFM per loom = the quality\'s air (ft³) ÷ the minutes its looms ran: the average weighted by run time, as the Average CFM per loom tile. Total CFM = its air ÷ 1,440 minutes; the rows add up to the Total CFM consumption tile.'
      : `Average CFM per loom = the quality's air (ft³) over the ${P.n} days ÷ the minutes its looms ran. Total CFM = its air ÷ (${P.n} days × 1,440 minutes), an average day's draw; the rows add up to the Total. The tiles above stay on ${dfmt(D.latest)}.`}));
}
function actOffCard() {
  const U = (D.util || []).filter((u) => u.date === D.latest && inW(u.width));
  const O = offLooms(U, (D.loomdays || []).filter((x) => x.date === D.latest), D.loom_hg || {}), R0 = O.rows, hg = bv('a-off') === 'hg';
  // Round L1: the head group filter, Loom-wise only (rule 8): a loom is in when one of the qualities it ran that day (or its last) is the one picked
  const f = hgf(), R = f && !hg ? R0.filter((r) => r.width === f.w && r.hgs.includes(f.hg)) : R0, hx = R0.flatMap((r) => r.hgs.map((h) => ({hg: h, width: r.width})));
  const PF = pfOn([D.latest]), pfT = PF.length ? el('p', {class: 'note', text: `Not powered down: ${pfWords(PF)}. ${PF.length === 1 ? 'Its reading is' : 'Their readings are'} missing, and the costing file gives ${PF.length === 1 ? 'it' : 'them'} metres. Next: ${isPlant() ? 'tell the owner' : 'see Missed loom readings on Data health'}.`}) : null;   // MB2
  if (!R0.length) return card(ACTV.off[0], actSub(), el('p', {class: 'empty', text: `No loom was powered down on this day: ${PF.length ? 'every loom with a reading' : 'every loom'} ran or stood with power on all day. Next: nothing to do.`}), pfT);
  const qText = (r) => r.hgs.length ? `${r.hgs.join(', ')} · ${r.width} cm${r.last ? ' (did not run that day: its last quality)' : ''}` : `${r.width} cm · no quality in the loom data`;
  let body;
  if (!hg && !R.length) body = [hgfEmpty()];
  else if (!hg) {
    body = [hbars(R.map((r) => ({label: 'Loom ' + r.loom, loom: r.loom, v: r.off / 60, text: f1(r.off / 60), color: 'var(--bad)', onClick: () => openLoom(r.loom, D.latest),
      title: `Loom ${r.loom} (${qText(r)}): powered down ${f1(r.off / 60)} h, ran ${f1(r.run / 60)} h, stopped ${f1(r.stop / 60)} h`})), {aria: 'Powered down by loom', axis: 'Powered down, h', labelW: 90, limit: 15, more: 'looms', nameLabel: 'Loom', sortLabel: 'Powered down'}),
      actTable('off', ['Loom', 'Quality', ['Powered down', 'h'], ['Ran', 'h'], ['Stopped', 'h']],
        R.map((r) => [[loomLink(r.loom, D.latest, 'Loom ' + r.loom, null, {beside: true}), el('span', {class: 'note', text: qText(r)}), f1(r.off / 60), f1(r.run / 60), f1(r.stop / 60)], [r.loom, r.hgs.join(', '), r.off, r.run, r.stop]]), [2, 3, 4],
        [el('b', {text: hgfTot()}), `${R.length} loom${R.length === 1 ? '' : 's'}`, el('b', {text: f1(R.reduce((a, r) => a + r.off, 0) / 60)}), f1(R.reduce((a, r) => a + r.run, 0) / 60), f1(R.reduce((a, r) => a + r.stop, 0) / 60)])];
  } else {
    const by = new Map();
    for (const r of R) { const k = (r.hgs.join(', ') || 'no quality in the loom data') + '|' + r.width; if (!by.has(k)) by.set(k, {k, hg: r.hgs.join(', ') || 'no quality in the loom data', width: r.width, off: 0, looms: []}); const g = by.get(k); g.off += r.off; g.looms.push(r.loom); }
    const G = [...by.values()].sort((a, b) => b.off - a.off);
    body = [hbars(G.map((g) => ({label: `${g.hg} · ${g.width}`, v: g.off / 60, text: f1(g.off / 60), color: 'var(--bad)', title: `${g.hg}, ${g.width} cm: ${f1(g.off / 60)} h powered down over loom${g.looms.length === 1 ? '' : 's'} ${g.looms.join(', ')}`})),
      {aria: 'Powered down by head group', axis: 'Powered down, h', labelW: 150, limit: 15, more: 'head groups', nameLabel: 'Head group', sortLabel: 'Powered down'}),
      actTable('off-hg', ['Head group', ['Looms', 'which'], ['Powered down', 'h']], G.map((g) => [[`${g.hg} · ${g.width}`, g.looms.join(', '), f1(g.off / 60)], [g.hg, g.looms.length, g.off]]), [2], [el('b', {text: 'Total'}), `${R.length} loom${R.length === 1 ? '' : 's'}`, el('b', {text: f1(O.total / 60)})])];
  }
  return card(ACTV.off[0], `${actSub()} · ${R.length} loom${R.length === 1 ? '' : 's'} powered down for part or all of the day`, el('div', {class: 'toolbar'}, bvSeg('a-off'), hgfBar(hx, {hgView: hg})), ...body, pfT,
    el('p', {class: 'note', text: `Powered down = ${cqDayWt(D, D.latest) < 1 ? 'the 720 minutes the plant was open' : '1,440 minutes'} − minutes run − minutes stopped, loom by loom (under ${LIM('off_ignore_min')} minutes counts as 0); a loom missing from a shift file counts as powered down for that shift, unless the costing file gives it metres (then its reading is missing). A loom that did not run that day shows the last quality it ran. The rows add up to the Powered down tile.`}));
}
function actFloorCard() {
  const fl = (D.pressure.floor || []).slice(-1)[0];
  if (!fl || !ok(fl.floor)) return card(ACTV.floor[0], dfmt(D.latest), el('p', {class: 'empty', text: pNoRead(D.latest)}));   // K4
  const F = floorLooms(D.pressure.looms, fl.floor), at = hgfKeep(F.at);   // Round L1: the head group filter on the table's rows; the floor stays the whole floor's
  const toLadder = el('button', {class: 'link', type: 'button', text: npIs() ? 'Floor ladder ›' : 'Floor ladder on Pressure ›', onclick: () => npIs() ? npGo('floor-air/ladder') : navGoCard('pressure', 'Floor ladder')});
  const row = (l) => [loomLink(l.loom, D.latest, 'Loom ' + l.loom, null, {beside: true}), l.hg ? hgLink(l.hg, l.width, D.latest, `${l.hg} · ${l.width}`) : '—', l.width ? `${l.width} cm${l.type ? ' ' + l.type : ''}` : '—', f2(l.main)];
  return card(ACTV.floor[0], `${dfmt(fl.date || D.latest)} · both widths: one compressor serves the whole floor`,
    el('div', {class: 'toolbar'}, hgfBar(D.pressure.looms)),
    el('p', {class: 'note', text: `${F.at.length} of ${F.of} loom${F.of === 1 ? '' : 's'} with a main pressure reading ran at ${f2(fl.floor)} kgf/cm², the floor pressure (the highest main pressure of the day). The compressor has to supply at least that.`}),
    at.length ? actTable('floor', ['Loom', 'Quality', 'Width', ['Main pressure', 'kgf/cm², day max']], at.map((l) => [row(l), [l.loom, l.hg, l.width, l.main]]), [3]) : F.at.length && hgf() ? el('p', {class: 'empty', text: `No loom on ${hgfName(hgf())} ran at the floor pressure on ${dfmt(fl.date || D.latest)}. Next: clear the filter (✕) to see the looms that did.`}) : el('p', {class: 'empty', text: 'No loom reading matches the floor on this day. Next: see the Floor ladder on Pressure.'}),
    el('p', {class: 'note', text: ok(F.next) ? `Next level down: ${f2(F.next)} kgf/cm², on loom${F.nextLooms.length === 1 ? '' : 's'} ${F.nextLooms.map((l) => l.loom + loomQTxt(l.loom, D.latest)).join(', ')}. Bring every loom at the floor down to it and the floor drops ${f2(fl.floor - F.next)} kgf/cm²; the Floor ladder shows each step and what it saves.` : 'Every loom ran at the floor pressure: there is no lower level to step down to.'}),
    el('div', {}, toLadder));
}
// Round WD1 (Divyam, 24 Dec 2026; spec 2026-12-24_weft-drilldowns-and-loom-dashboard-plan.md sections 1 and 3): a name with an answer leaves the open
// rows and waits in one folded block, with Change; every head group or fabric named for a costing-file name carries its loom width.
const AS_CHG = new Set();   // names with an answer, opened again with Change
let AS_SVOPEN = false;   // the folded block, opened
const asSaved = (u) => !!assigned[u.style] && !AS_CHG.has(u.style);
// The loom widths a head group is on: "190", "280" or "190 + 280" ('' = not known): the loom data's, else its links'. by: 'root' (its Style-map name) or
// 'hg' (the name on screen)
function hgWidths(name, by) {
  const W = new Set();
  for (const x of (D && D.loomdays) || []) if ((by === 'hg' ? x.hg : x.hg0 || x.hg) === name) W.add(String(x.width));
  if (!W.size) for (const n of (D && D.hg_names) || []) if ((by === 'hg' ? n.name : n.root) === name) W.add(String(n.width));
  if (!W.size && by !== 'hg' && typeof FX !== 'undefined' && FX) for (const w of ['190', '280']) if (fcInForce(FX.M.links[FC_HG + name + '|' + w], fxToday())) W.add(w);
  return [...W].filter((w) => w === '190' || w === '280').sort().join(' + ');
}
const withW = (t, ws) => ws ? `${t} · ${ws}` : t;
// ---- MB2 (Divyam, 25 Dec 2026; rebuild spec 3.C): the costing file's READING sheet names the quality on every loom, shift by shift (calc.js rdIdx), so the card suggests from it
// The widths a name ran on: a loom name's looms; a costing name's looms in the sheet ([] = not known)
const asWidths = (u) => u.costing ? (RD_QUAL ? (rdName(D, u.style) || {}).w || [] : []) : [...new Set((u.looms || []).map((l) => String(((D.machine || {})[l] || {}).width || '')).filter(Boolean))].sort();
const asWTxt = (u) => { const w = asWidths(u); return w.length ? w.join(' + ') : u.costing && RD_QUAL ? 'width not known' : ''; };   // Round RQ: a costing name has no width beside it, as before MB2
// Does a head group run on the name's width? null = one of the two is not known. The warning before a Save that does not fit, in words ('' = none)
const asOnW = (u, root) => { const w = asWidths(u), h = hgWidths(root).split(' + ').filter(Boolean); return !w.length || !h.length ? null : w.every((x) => h.includes(x)); };
function asWarn(u, root, name) {
  if (!root || asOnW(u, root) !== false) return '';
  return `${name || root} runs on ${hgWidths(root)} cm, and ${u.style} ran on ${asWTxt(u)} cm${u.costing ? ' in the costing file' : ''}. Check it is the same quality before you save.`;
}
// What the sheet says of a name with no head group: {root, hg (null: its costing name has no head group yet either), why, sure}, or null
function asReading(u) {
  if (!RD_QUAL) return null;   // Round RQ (Divyam, 29 Dec 2026): nothing is suggested from the sheet
  const f = (L) => L.length > 6 ? `${L.slice(0, 6).join(', ')} and ${L.length - 6} more` : L.length > 1 ? `${L.slice(0, -1).join(', ')} and ${L[L.length - 1]}` : String(L[0]), n = (k, of) => `${k} of ${of} shift${of === 1 ? '' : 's'}`;
  if (u.costing) { const g = rdCostGuess(D, u.style); if (!g) return null; const b = g.rows[0], of = [...new Set(g.rows.flatMap((r) => r.looms))].sort((x, y) => x - y);
    if (!g.sure) return {root: null, sure: false, why: `The costing file has it on loom${of.length === 1 ? '' : 's'} ${f(of)}, which ran more than one quality by ${of.length === 1 ? 'its' : 'their'} own loom file${of.length === 1 ? '' : 's'} (${b.hg} the most, ${n(b.n, g.of)}), so nothing is suggested from it`};
    return {root: b.root, hg: b.hg, w: b.w, sure: g.sure, why: `The costing file has it on loom${b.looms.length === 1 ? '' : 's'} ${f(b.looms)}, which ran ${b.hg} by ${b.looms.length === 1 ? 'its' : 'their'} own loom file${b.looms.length === 1 ? '' : 's'} on ${n(b.n, g.of)}`}; }
  const g = rdLoomGuess(D, u.style); if (!g) return null;
  return {root: g.root, hg: g.hg, w: g.w, sure: !!g.root, why: `The costing file calls ${g.looms.length === 1 ? 'this loom' : 'these looms'} ${g.name} on ${n(g.n, g.of)}${g.root ? '' : ', and that name has no head group yet either. Next: give both the same one'}`};
}
// What a saved name went to: the fabric its head group is linked to on the name's own widths ("Glass 63 · 190"), not the Style-map name; with no link
// (or before the masters load) the head group's name on screen
function asSavedAs(u) {
  const a = assigned[u.style]; if (!a) return '';
  const own = [...new Set((u.looms || []).map((l) => String(((D.machine || {})[l] || {}).width || '')).filter(Boolean))].sort();
  const at = (w) => { const e = typeof FX !== 'undefined' && FX ? fcInForce(FX.M.links[FC_HG + a.head_group + '|' + w], '9999-12-31') : null; return (e && fcLinkShown(FX.M, e.value, fxToday())) || null; };
  const ws = own.length ? own : ['190', '280'].filter((w) => at(w)), by = new Map();
  for (const w of ws.length ? ws : hgWidths(a.head_group).split(' + ').filter(Boolean)) { const n = at(w) || hgNameOf(w, a.head_group); by.set(n, (by.get(n) || []).concat(w)); }
  return by.size ? [...by].map(([n, w]) => `${n} · ${w.join(' + ')}`).join(', ') : a.head_group;
}
const AS_NOHG = 'no head group yet';
const asLooms = (u) => u.costing ? `costing file${asWTxt(u) ? ', ' + asWTxt(u) : ''}${asWidths(u).length ? ' cm' : ''}` : `loom${(u.looms || []).length === 1 ? '' : 's'} ${(u.looms || []).join(', ')} (${AS_NOHG})`;
// "3 saved, waiting for the daily run": one line a name, folded; Change opens its row again
function assignSaved(list, redraw) {
  if (!list.length) return null;
  const d = el('details', {class: 'oldnames assaved', open: AS_SVOPEN ? true : null}, el('summary', {text: `${list.length} saved, waiting for the daily run`}),
    el('div', {class: 'aslist'}, list.map((u) => el('div', {class: 'asline'}, el('span', {}, el('span', {class: 'name', text: u.style || '(blank)'}), el('span', {class: 'meta', text: ` · ${asLooms(u)} · `}), el('b', {text: '→ ' + asSavedAs(u)})),
      db && canEdit() ? el('button', {type: 'button', class: 'link', text: 'Change', 'aria-label': `Change ${u.style}`, onclick: () => { AS_CHG.add(u.style); asPrefill(u); redraw(); }}) : null))));
  d.addEventListener('toggle', () => { AS_SVOPEN = d.open; });
  return d;
}
// Change: the row's picks as they were saved: the fabric its head group is linked to on each width, or, with no link, the head group list
function asPrefill(u) {
  const a = assigned[u.style]; if (!a || typeof FX === 'undefined' || !FX || typeof FXOS_DRAFT === 'undefined') return;
  const have = FXOS_DRAFT.get(u.style); if (have && Object.keys(have.pick || {}).length) return;
  const own = [...new Set((u.looms || []).map((l) => String(((D.machine || {})[l] || {}).width || '')).filter(Boolean))].sort(), at = (w) => { const e = fcInForce(FX.M.links[FC_HG + a.head_group + '|' + w], '9999-12-31'), v = e && e.value; return v ? (v.greige != null ? v.greige : v.rfd) : null; };
  const pick = {}, noTwin = {};
  if (u.costing) { const v = [...asWidths(u), '190', '280'].map(at).find((x) => x != null); if (v != null) pick[''] = v; }   // MB2: the fabric on the width the name ran on
  else for (const w of own) { const v = at(w); if (v != null) { pick[w] = v; const e = fcInForce(FX.M.links[FC_HG + a.head_group + '|' + w], '9999-12-31').value; if (e.greige == null || e.rfd == null) noTwin[w] = true; } }
  if (Object.keys(pick).length) FXOS_DRAFT.set(u.style, {pick, noTwin, from: null, newq: false}); else FXOS_OLD.add(u.style);
}
// Folds a row back after Save or Cancel
function asDone(u, o, cancel) { AS_CHG.delete(u.style); if (cancel) { if (typeof FXOS_DRAFT !== 'undefined') FXOS_DRAFT.delete(u.style); DRAFT.delete('as:' + u.style); DRAFT.delete('as:' + u.style + '-new'); } if (o && o.redraw) o.redraw(); }
const asCancel = (u, o) => AS_CHG.has(u.style) ? el('button', {type: 'button', class: 'ghost', text: 'Cancel', 'aria-label': `Cancel the change of ${u.style}`, onclick: () => asDone(u, o, true)}) : null;
// Why a costing-file name cannot join a head group: it holds two qualities (fcMixed), and the file has no loom width to tell them apart. null = it can.
function asMixed(root) {
  if (typeof FX === 'undefined' || !FX) return null;
  const m = fcMixed(FX.M, fxToday(), fcLdDays((D && D.loomdays) || [])).find((x) => x.root === root);
  return m ? `${root} holds two qualities, ${fcSidesTxt(m)}. Next: split ${root} on Head-group links first.` : null;
}
// ---- MB2 (rebuild spec 3.C.2): a loom whose own name (its panel) and the costing file disagree on the quality, even when the name has an answer (calc.js rdDiffers). The Admin puts it on the
// costing file's quality from its first such day with one press: a loom quality override (0019), as the form on Data health, which ends by itself when the panel shows another name. OVRW: the
// override rows as the database has them, so one already saved is not asked again before the daily run has worked it in.
let OVRW = null, OVRWP = null;
function ovrOpen() {
  const L = rdqDiffers(D); if (!L.length) return [];   // Round RQ (29 Dec 2026): none, the sheet's quality loom by loom is not used
  if (db && !OVRW && !OVRWP) OVRWP = loadOvrRows().then((r) => { OVRW = r; if (typeof TAB !== 'undefined' && (TAB === 'actions' || TAB === 'fix') && !busyEditing('.assign')) render(); }, () => { OVRW = []; });
  const has = (x) => (OVRW || []).some((o) => +o.loom === +x.loom && o.root === x.to.root && String(o.eff_from).slice(0, 10) <= x.first);
  return L.map((x) => ({...x, saved: has(x)}));
}
// Puts the loom on the costing file's quality from its first such day: a loom quality override. → what to say. MB13A: its own function, so Fix saves the same way
const ovrSay = (x) => `Loom ${x.loom} on ${x.to.hg} from ${dfmt(x.first)}`;
async function ovrUse(x) { await addOvrRow({loom: +x.loom, eff_from: x.first, root: x.to.root, styles: x.styles}); OVRW = await loadOvrRows(); return `${ovrSay(x)}: saved. The next daily run works its days again; it ends by itself when the panel shows another name.`; }
function ovrDiffs(L, redraw) {
  const adm = db && isAdmin(), box = el('div', {class: 'asdif'}, el('h4', {class: 'trh', text: 'The panel and the costing file disagree'}), el('p', {class: 'note', style: 'margin:0', text: 'The loom weaves one quality by the name on its panel and another by the costing file\'s READING sheet. ' + (isPlant() ? 'Its benchmark and its quality on every tab follow the panel until this is settled.' : 'Its realisation, benchmark and folding follow the panel until this is settled.')}));
  for (const x of L) {
    const msg = el('div', {class: 'meta'}), day = x.first === x.last ? dfmt(x.first) : `${dfmt(x.first)} – ${dfmt(x.last)}`, say = ovrSay(x);
    const b = x.saved ? el('span', {class: 'saved', text: 'Saved. The next daily run works its days again.'}) : !adm ? el('span', {class: 'note', text: isPlant() ? 'Next: tell the owner.' : 'Next: nothing to do; Divyam settles it here.'})
      : el('button', {type: 'button', class: 'primary', text: `Use ${x.to.hg} from ${dfmt(x.first)}`, 'aria-label': say, onclick: async () => {
        b.disabled = true; msg.className = 'meta'; msg.textContent = 'Saving…';
        try { flashSet('as-last', 'saved', await ovrUse(x)); redraw(); }
        catch (e) { msg.className = 'err'; msg.textContent = saveFail(e, 'save the loom\'s quality', `Use ${x.to.hg}`); b.disabled = false; } }});
    box.append(el('div', {class: 'row'}, el('div', {}, el('div', {class: 'name'}, loomLink(x.loom, x.last, 'Loom ' + x.loom, null, {beside: true}), el('span', {class: 'asw', text: ` · ${x.w} cm · ${day}`})),
      el('div', {class: 'meta', text: `Its panel: ${x.styles.join(', ') || 'no name'} (${x.hg}). The costing file: ${x.to.name} (${x.to.hg}), on ${x.n} shift${x.n === 1 ? '' : 's'}.`})),
      el('div', {class: 'note', text: adm && !x.saved ? 'If the panel is right, ask the plant to correct the name in the costing file; the row goes when the two agree.' : ''}), el('div', {class: 'os-act'}, b), msg));
  }
  return box;
}
function assignCard(un, o) {
  const dif = o && o.pending ? ovrOpen() : [];   // MB2: the looms whose panel and costing file disagree, on Actions alone
  if (!un.length && !dif.length) return el('details', {class: 'card collapsible'}, el('summary', {}, el('h3', {text: 'Needs a head group'}), el('span', {class: 'note', text: 'Nothing to assign: every style on the looms and in the costing file has a head group'})),
    el('p', {class: 'note', style: 'margin:0', text: `A style found on the looms or the costing sheet without a head group shows here, and the card opens by itself until ${canEdit() ? 'you assign it' : 'the owner assigns it'}.`}));
  const box = el('div', {class: 'assign'});
  const savers = [];
  // Round LNK (B chain, 21 Dec 2026): the Admin links a name to its fabric in one step (fxOneStepRow, fabric.js) once the masters
  // are loaded; until then, and for every other role, today's head group picker. The card redraws itself when they load.
  let c = null;
  const redraw = () => { if (c && c.isConnected) c.replaceWith(assignCard(un, o)); };
  const admin = db && typeof fxIsAdmin === 'function' && fxIsAdmin() && typeof fxOneStepRow === 'function';
  if (admin && !fxOneStepReady()) fxOneStepLoad().then(redraw, () => {});
  // CQF (spec 13.2): the loom names, then "From the costing file"; a costing name not seen for a month, or on one day only, is folded
  const todo = un.filter((u) => !asSaved(u)), done = un.filter(asSaved);   // WD1: a name with an answer is folded away at the end
  const cost = todo.filter((u) => u.costing), fresh = (u) => !(u.costing && u.old), old = cost.filter((u) => u.old), nn = (n) => `${n} name${n === 1 ? '' : 's'}`;
  const addRow = (to) => (u) => { const R = assignRow(u, {redraw}); savers.push(R.save); to.append(R.node); };
  if (dif.length) box.append(ovrDiffs(dif, redraw));
  todo.filter((u) => !u.costing).forEach(addRow(box));
  if (cost.length) {
    box.append(el('h4', {class: 'trh', text: 'From the costing file'}), el('p', {class: 'note', style: 'margin:0', text: 'Names the plant types in its costing file. The app matches most to a head group itself; these it could not be sure of. Their metres count in the totals and wait under Unassigned on Costing. ' + (RD_QUAL ? 'The width beside a name is the looms\' that ran it, from the file\'s READING sheet; the width beside a head group is where that head group runs.' : 'The width beside a head group is where that head group runs.')}));   // Round RQ (29 Dec 2026)
    cost.filter(fresh).forEach(addRow(box));
    if (old.length) { const o1 = el('div', {class: 'assign'}); old.forEach(addRow(o1)); box.append(el('details', {class: 'oldnames'}, el('summary', {text: `${nn(old.length)} not in the file for ${COST_OLD} days, or on one day only`}), o1)); }
  }
  // Save all (17 Nov 2026): saves every style with a pick that differs from what is saved, then reloads and redraws once.
  const allMsg = flashShow('as-all', el('span', {class: 'meta'}));
  const allBtn = el('button', {class: 'primary', type: 'button', text: 'Save all', disabled: !db, onclick: async () => {
    allBtn.disabled = true; allMsg.className = 'meta'; allMsg.textContent = 'Saving…';
    const n = {saved: 0, same: 0, none: 0, bad: 0, err: 0};
    await holdState(async () => {
      for (const f of savers) n[await f(true)] += 1;
      flashSet('as-all', n.err || n.bad ? 'err' : 'saved', !n.saved && !n.err && !n.bad ? 'Nothing new to save: pick a head group for a style first.'
        : [`${n.saved} style${n.saved === 1 ? '' : 's'} saved`, n.bad ? `${n.bad} not saved: what it needs is on its row` : null, n.err ? `${n.err} could not be saved: the reason is on each row` : null].filter(Boolean).join(' · ') + (n.saved ? '. They apply on the next daily run, or press Reload data.' : ''));
      allBtn.disabled = !db; flashShow('as-all', allMsg);
    });
    if (n.saved) redraw();
  }});
  const now = un.filter(fresh), saved = now.filter((u) => assigned[u.style]).length, open0 = dif.filter((x) => !x.saved).length, left = now.length - saved + open0;   // CQF: the folded old names are not counted as waiting
  const ak = un.some((u) => !u.costing) || dif.length ? 'loom' : 'cost';
  if (!todo.some(fresh) && done.length) box.append(el('p', {class: 'note asall', text: 'All saved. They apply on the next daily run, or press Reload data.'}));
  const last = flashShow('as-last', el('div', {class: 'meta', role: 'status'})), sv = assignSaved(done, redraw);
  if (last.textContent) box.append(last);
  if (sv) box.append(sv);
  const open = ASSIGN_OPEN[ak] == null ? left > 0 && (ak === 'loom' || !!(o && o.pending)) : ASSIGN_OPEN[ak];   // Round A1: on Actions, open while anything is pending
  c = el('details', {class: 'card collapsible' + (left ? ' attn' : ''), open: open ? true : null},
    el('summary', {}, el('h3', {text: 'Needs a head group'}),
      el('span', {class: 'note', text: !now.length && !dif.length ? `Nothing new to assign · ${nn(old.length)} from the costing file, old or seen once` : left ? `${left - open0 > 0 || now.length ? `${left - open0} of ${now.length} to assign` : ''}${open0 ? `${now.length ? ' · ' : ''}${open0} loom${open0 === 1 ? '' : 's'} on another quality in the costing file` : ''}${saved ? ` · ${saved} saved` : ''}${open ? '' : canEdit() ? ' · open to assign' : ' · open to see them'}` : `${now.length ? `All ${now.length} saved` : 'Saved'} · applied on the next daily run`})),
    el('p', {class: 'note', style: 'margin:0 0 6px', text: 'Until assigned, a loom\'s style name counts in totals and pressure but not in benchmarks or actions.'}),
    db && (todo.length || allMsg.textContent) ? el('div', {class: 'toolbar'}, todo.length ? allBtn : null, allMsg) : null, box,
    admin && fxOneStepReady() && !FX.imp ? el('p', {class: 'note', text: 'Link to a fabric opens once the first import is accepted on Fabric masters.'}) : null, db ? reloadBox() : null);
  c.addEventListener('toggle', () => { ASSIGN_OPEN[ak] = c.open; });
  if (!db) c.append(el('p', {class: 'note', text: 'Saving is not connected yet (the app has no backend address). You can assign these in the Style map tab of the Config Sheet.'}));
  return c;
}

// The head groups suggested for a name, the best first (MB2: first the quality the costing file's READING sheet gives its looms, then the guesses of cost_names.py; those that run on the name's own width before the others). [{root, hg, rd (from the sheet), far, on (runs on its width)}]
function asGuesses(u, rd) {
  const R0 = rd && rd.root && rd.sure ? [{root: rd.root, hg: rd.hg, rd: true}] : [];
  return R0.concat((u.costing ? u.guess || [] : []).filter((g) => !R0.some((x) => x.root === g.root))).map((g, i) => ({...g, i, on: asOnW(u, g.root)})).sort((a, b) => (a.on === false) - (b.on === false) || a.i - b.i);
}
// Saves a name under a head group suggested for it. → what to say. MB13A: its own function, so Fix saves the same way
async function asUse(u, root) {
  const A = {style: u.style, head_group: root, is_new: false, status: 'pending', at: new Date().toISOString()};
  await db.collection('assignments').doc(u.style.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 120) || 'blank').set(A);
  assigned[u.style] = A; return `Saved ${u.style} as ${asSavedAs(u)}. Applies on the next daily run, or press Reload data.`;
}
// One row of Needs a head group (also the rows of Names waiting for a fabric on Head-group links): the name, its looms and
// dates, and either the one-step fabric row (the Admin, masters loaded and the first import accepted, unless the name was
// switched to "No fabric yet") or today's head group picker. Returns {node, save}; save(onlyChanged) answers Save all
// with 'saved' | 'same' | 'none' | 'bad' | 'err'.
function assignRow(u, o) {
  const wt = asWTxt(u), head = el('div', {}, el('div', {class: 'name'}, u.style || '(blank)', wt ? el('span', {class: 'asw', text: ` · ${wt}${/\d$/.test(wt) ? ' cm' : ''}`}) : null),
    el('div', {class: 'meta'}, u.costing ? `Costing file, ${dfmt(u.first)}${u.last !== u.first ? '–' + dfmt(u.last) : ''}${u.days ? ` · ${u.days} costing day${u.days === 1 ? '' : 's'}` : ''}${ok(u.m) ? ` · ${f0(u.m)} m` : ''}${u.why ? ` · not sure: ${u.why}` : ''}` : [`Loom${(u.looms || []).length === 1 ? '' : 's'} `, ...(u.looms || []).flatMap((l, i) => [i ? ', ' : '', loomLink(l, u.last, null, null, {beside: true})]), ` (${AS_NOHG}) · ${dfmt(u.first)}${u.last !== u.first ? '–' + dfmt(u.last) : ''} · ${f1(u.run_h)} h run`]));
  const one = db && typeof fxOneStepOn === 'function' && fxOneStepOn();
  // Round GL2 (design 3.4): a name priced on an open sure guess says so ("<fabric> (guessed)"), with where to approve it
  const gs = one && typeof fxGuessOfSlot === 'function' && !u.costing ? [...new Set((u.looms || []).map((l) => String(((D.machine || {})[l] || {}).width || '')).filter(Boolean))].map((w) => fxGuessOfSlot(FC_NM + fcStyleKey(u.style), w)).filter(Boolean) : [];
  if (gs.length) head.append(el('div', {class: 'note'}, `Valued for now as ${gs.map((g) => `${fxGuessFab(g)} on ${g.width} cm`).join(', ')} `, el('span', {class: 'gtag', text: 'guessed'}), '. Next: approve or fix it in Guessed links above, or pick its fabric here.'));
  // CQF (spec 13.2): a costing name's likely head groups, the best first; one tap saves it as the picker does
  // WD1: each with its loom width; one known only by other codes (g.far, cost_names.py) is never "best"; one holding two qualities cannot be approved
  // MB2: first the quality the costing file's READING sheet gives its looms, then the guesses above; those that run on the name's own width before the others, and a Save on another width warns first
  const rd = !assigned[u.style] ? asReading(u) : null;
  if (rd) head.append(el('p', {class: 'note asrd', text: rd.why + '.'}));
  const GS = asGuesses(u, rd);
  if (GS.length && !assigned[u.style] && db && canEdit()) {
    const held = GS.map((g) => [g, asMixed(g.root)]).filter((x) => x[1]), G = GS.filter((g) => !held.some((x) => x[0] === g)), sure = G.some((g) => !g.far && g.on !== false);
    const gm = el('span', {class: 'meta'}), gb = G.map((g, i) => el('button', {type: 'button', class: i || !sure ? 'ghost' : 'primary', text: `${i ? '' : 'Approve '}${withW(g.hg, hgWidths(g.root))}`, 'aria-label': `Approve ${withW(g.hg, hgWidths(g.root))} for ${u.style}`, onclick: async (ev) => {
      const w = asWarn(u, g.root, g.hg); if (w && ev.currentTarget.dataset.sure !== '1') { ev.currentTarget.dataset.sure = '1'; ev.currentTarget.textContent = `Save ${withW(g.hg, hgWidths(g.root))} anyway`; gm.className = 'err'; gm.textContent = w; return; }
      gb.forEach((b) => { b.disabled = true; }); gm.className = 'meta'; gm.textContent = 'Saving…';
      try {
        const t = await asUse(u, g.root); gm.className = 'saved'; gm.textContent = t;
        flashSet('as-last', 'saved', gm.textContent);
        asDone(u, o);
      } catch (e) { gm.className = 'err'; gm.textContent = saveFail(e, 'save', 'a head group button'); gb.forEach((b) => { b.disabled = false; }); }
    }}));
    if (gb.length) head.append(el('div', {class: 'toolbar cnguess'}, el('span', {class: 'note', text: !sure ? (G.every((g) => g.on === false) ? 'Runs on another width:' : 'Same words, but known by another code:') : gb.length > 1 ? 'Best guess first:' : 'Best guess:'}), ...gb, gm));
    for (const [, why] of held) head.append(el('p', {class: 'note', style: 'margin:4px 0 0', text: why}));
  }
  if (one && !FXOS_OLD.has(u.style)) {
    const R = fxOneStepRow(u, {redraw: o && o.redraw, toOld: () => { FXOS_OLD.add(u.style); if (o && o.redraw) o.redraw(); }, done: () => asDone(u, o), cancel: asCancel(u, o)});
    return {node: el('div', {class: 'row os'}, head, R.ctl, R.act, R.msg), save: R.save};
  }
  // MB2: the head groups that run on the name's width first; the saved answer (kept under its Style-map name) picked by the name the list shows
  const ws0 = asWidths(u), groups0 = D.head_groups || [], onW = (g) => { const h = hgWidths(g, 'hg').split(' + ').filter(Boolean); return !ws0.length || !h.length || ws0.every((w) => h.includes(w)); }, groups = groups0.filter(onW).concat(groups0.filter((g) => !onW(g)));
  const shownHg = (root) => [...ws0, '190', '280'].map((w) => hgNameOf(w, root)).find((n) => groups0.includes(n)) || root;
  const id = 'as-' + u.style.replace(/[^A-Za-z0-9]/g, '_').slice(0, 60);
  const dk = 'as:' + u.style;   // Fix F-4: unsaved picks and messages by the exact name (two names can clean to one element id)
  const sel = el('select', {id, 'aria-label': 'Head group for ' + u.style},
    el('option', {value: '', text: 'Choose head group…'}), groups.map((g) => el('option', {value: g, text: withW(g, hgWidths(g, 'hg'))})), el('option', {value: '__new', text: 'New head group…'}));
  const nw = el('input', {type: 'text', id: id + '-new', placeholder: 'New head group name', hidden: true});
  const btn = el('button', {class: 'primary', type: 'button', text: 'Save', disabled: true});
  const msg = el('div', {class: 'meta'});
  const prev = assigned[u.style];
  const savedSel = prev ? (prev.is_new ? '__new' : shownHg(prev.head_group)) : '', savedNew = prev && prev.is_new ? prev.head_group : '';
  if (prev) { msg.className = 'saved'; msg.textContent = `Saved as ${asSavedAs(u)}. Applies on the next daily run, or press Reload data.`; }
  // 17 Nov 2026: a pick not yet saved survives a redraw (another style's save), kept by box id until it is saved
  if (savedSel && savedSel !== '__new' && !groups0.includes(savedSel)) sel.insertBefore(el('option', {value: savedSel, text: savedSel}), sel.children[1]);   // MB2: a saved head group the list does not hold yet
  sel.value = draftOf(dk, savedSel); nw.value = draftOf(dk + '-new', savedNew); nw.hidden = sel.value !== '__new';
  flashShow(dk, msg);
  const changed = () => !!sel.value && (sel.value !== '__new' || !!nw.value.trim()) && !(sel.value === savedSel && (sel.value !== '__new' || nw.value.trim() === savedNew));
  // a head group picked by its fabric name is saved under its Style-map name, on the widths this name's looms have
  const rootNow = () => !sel.value || sel.value === '__new' ? null : hgRootAny(sel.value, ws0), warnNow = () => asWarn(u, rootNow(), sel.value);
  const ready = () => { btn.disabled = !db || !(sel.value && (sel.value !== '__new' || nw.value.trim())); const w = changed() ? warnNow() : ''; btn.textContent = w ? 'Save anyway' : 'Save'; if (w) { msg.className = 'err'; msg.textContent = w; } else if (msg.className === 'err') { msg.className = 'meta'; msg.textContent = ''; } };
  sel.addEventListener('change', () => { nw.hidden = sel.value !== '__new'; draftKeep(dk, sel.value, savedSel); FLASH.delete(dk); ready(); });
  nw.addEventListener('input', () => { draftKeep(dk + '-new', nw.value, savedNew); FLASH.delete(dk); ready(); });
  ready();
  const save = async (onlyChanged) => {
    if (!sel.value) return 'none';
    if (sel.value === '__new' && !nw.value.trim()) { msg.className = 'err'; msg.textContent = 'Type the new head group name, or pick one.'; return 'bad'; }
    if (onlyChanged && !changed()) return 'same';
    if (onlyChanged && warnNow()) { msg.className = 'err'; msg.textContent = warnNow() + ' Not saved with the others: press Save anyway on this row.'; return 'bad'; }
    const isNew = sel.value === '__new';
    const hg = isNew ? nw.value.trim() : rootNow(), mx = u.costing && !isNew ? asMixed(hg) : null;
    if (mx) { msg.className = 'err'; msg.textContent = 'Not saved: ' + mx; return 'bad'; }
    btn.disabled = true; msg.className = 'meta'; msg.textContent = 'Saving…';
    let res = 'saved';
    try {
      await db.collection('assignments').doc(u.style.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 120) || 'blank').set(
        {style: u.style, head_group: hg, is_new: isNew, status: 'pending', at: new Date().toISOString()});
      DRAFT.delete(dk); DRAFT.delete(dk + '-new');
      assigned[u.style] = {style: u.style, head_group: hg, is_new: isNew, status: 'pending'};
      msg.className = 'saved'; msg.textContent = `Saved ${u.style} as ${asSavedAs(u)}. Applies on the next daily run, or press Reload data.`;
    } catch (e) { msg.className = 'err'; msg.textContent = saveFail(e, 'save', 'Save') + ' You can also assign it in the Config Sheet.'; res = 'err'; ready(); }
    flashSet(res === 'saved' ? 'as-last' : dk, msg.className, msg.textContent);
    if (res === 'saved') AS_CHG.delete(u.style);
    return res;
  };
  btn.addEventListener('click', async () => { if (await save(false) === 'saved') asDone(u, o); });
  // Round LNK: "No fabric yet" swapped this row to today's picker; the Admin can swap it back
  const back = one ? el('button', {type: 'button', class: 'ghost', text: 'Link to a fabric', title: 'Pick the name\'s fabric instead: the app then picks its head group', onclick: () => { FXOS_OLD.delete(u.style); if (o && o.redraw) o.redraw(); }}) : null;
  return {node: el('div', {class: 'row'}, head, el('div', {style: 'display:grid;gap:6px;grid-template-columns:minmax(0,1fr)'}, sel, nw), el('div', {class: 'os-act'}, btn, back, asCancel(u, o)), msg), save};
}

// ---------------------------------------------------------------- Quality
// Round C3 (audit #22): o.range (the head group panel's Looms running): each metric cell is the loom's figure with the Targets
// tab's small range bar under it (now, benchmark tick, best dot, target diamond; their figures on pointing) in place of the
// "bm · best · tgt" lines. The ▼ / ▲ mark is as before.
function rcell(now, bm, best, tg, fmt, hi, tolBm, tolTg, what) {
  const missB = ok(now) && ok(bm) && (hi ? now < bm - tolBm(bm) : now > bm + tolBm(bm));
  const missT = ok(now) && ok(tg) && (hi ? now < tg - (tolTg ? tolTg(tg) : 0) : now > tg + (tolTg ? tolTg(tg) : 0));
  const mk = missB || missT ? el('span', {class: 'mk', 'aria-label': hi ? 'below reference' : 'above reference', text: hi ? '▼' : '▲'}) : null;
  const t = [['now', now], ['benchmark', bm], ['best', best], ['target', tg]].filter((p) => ok(p[1])).map((p) => `${p[0]} ${fmt(p[1])}`).join(' · ');
  return el('div', {class: 'mv'}, el('div', {class: 'v'}, fmt(now), mk), rangeBar({now, bm, best, tg, fmt, w: 84, aria: `${what}: ${t || 'no figure'}`, title: `${what}: ${t || 'no figure'}`}));
}
// Divyam, 30 Dec 2026: one loom on one day is told by its number of breaks. The count is the whole day's, as its own page shows it (a job is judged on Running only, x)
const beamBrk = (x, full) => { const r = (D.loomdays || []).find((y) => y.loom === x.loom && y.date === x.date && y.hg === x.hg && String(y.width) === String(x.width)) || x; return `${f0(r.warp)}${full ? ` warp break${r.warp === 1 ? '' : 's'}` : ''}${x.beam ? ` on beam ${x.beam}` : ''}`; };
// A loom's breaks in its row: a day's number alone; looms pooled over a period (x.P) keep the rate under it
const brkCell = (x, k) => ok(x[k]) ? sortAs(el('span', {}, f0(x[k]), x.P && x.picks > 0 ? el('div', {class: 'note', text: f1(x[k === 'warp' ? 'warp_rate' : 'weft_rate']) + ' /100k'}) : null), x[k]) : sortAs(el('span', {text: '—'}), null);
function loomTable(recs, o = {}) {
  const money = typeof fxOn === 'function' && fxOn();   // 12 Nov 2026: each loom's own realisation (owner, analysis on)
  const rows = recs.slice().sort((a, b) => a.loom - b.loom).map((x) => {
    const b = bench(x.width, x.hg) || {}, t = tgt(x.width, x.hg) || {};
    const cB = cfmOf(b.apk, x.width, x.hg, x.rpm), has = x.hg !== 'Unassigned', bv0 = (m) => has ? bestVal(x.width, x.hg, m) : null;
    const pm = ok(b.main_max) ? b.main_max : b.main;
    if (o.range) return [el('span', {}, loomLink(x.loom, x.date, null, o.ctx), el('div', {class: 'note', text: x.type})),
      rcell(x.rpm, b.rpm, bv0('rpm'), t.rpm, f0, true, tolRpm, tolRpm, 'RPM'), effCell(x.eff),
      rcell(x.erpm, b.erpm, bv0('erpm'), tgtE(x.width, x.hg), f0, true, tolRpm, tolRpm, 'Effective RPM'),
      rcell(x.cfm, cB, cfmOf(bv0('apk'), x.width, x.hg, x.rpm), t.cfm, f1, false, tolAir, tolAir, 'CFM at its RPM'), rcell(x.apk, b.apk, bv0('apk'), null, f1, false, tolAir, null, 'Air per 1,000 picks'),
      rcell(x.main_max, pm, bv0(pkey(b)), null, f2, false, tolP, tolP, 'Main pressure'),
      brkCell(x, 'warp'), brkCell(x, 'weft'), x.beam || '—', f1(x.run / 60),
      ...(money ? [x.P && typeof fxLoomRealPer === 'function' ? fxLoomRealPer(x.P, x) : fxLoomRealCell(x)] : [])];
    return [el('span', {}, loomLink(x.loom, x.date, null, o.ctx), el('div', {class: 'note', text: x.type})),
      mcell(x.rpm, b.rpm, t.rpm, f0, true, tolRpm, tolRpm, {w: x.width, hg: x.hg, m: 'rpm'}), effCell(x.eff),
      mcell(x.erpm, b.erpm, tgtE(x.width, x.hg), f0, true, tolRpm, tolRpm, {w: x.width, hg: x.hg, m: 'erpm'}),
      mcell(x.cfm, cB, t.cfm, f1, false, tolAir, tolAir, {w: x.width, hg: x.hg, m: 'apk', view: 'cfm', rpm: x.rpm}), mcell(x.apk, b.apk, null, f1, false, tolAir, null, {w: x.width, hg: x.hg, m: 'apk'}),
      mcell(x.main_max, pm, null, f2, false, tolP, tolP, {w: x.width, hg: x.hg, m: pkey(b)}),   // Round A2: no pressure target
      brkCell(x, 'warp'), brkCell(x, 'weft'), x.beam || '—', f1(x.run / 60),
      ...(money ? [x.P && typeof fxLoomRealPer === 'function' ? fxLoomRealPer(x.P, x) : fxLoomRealCell(x)] : [])];   // Round A8: x.P, a loom pooled over the Quality bar's period
  });
  return table(['Loom', ['RPM', 'machine picks/min'], ['Eff', '%'], ['Eff. RPM', 'RPM × eff'], ['CFM', 'ft³/min'], ['Air', 'ft³/1,000 picks'], ['Main', 'kgf/cm², max'], ['Warp', 'breaks'], ['Weft', 'breaks'], 'Beam', ['Run', 'h'],
    ...(money ? [['Realisation', recs.length && recs[0].P ? '₹ in the period · paise per folded pick' : '₹ in the day · paise per folded pick']] : [])], rows, money ? [1, 2, 3, 4, 5, 6, 7, 8, 10, 11] : [1, 2, 3, 4, 5, 6, 7, 8, 10]);
}
// The Trend card's first head group (Round A2: on Actions, as it was on Quality): the day's biggest by picks, width by width.
function trendSubj0() {
  const by = new Map();
  for (const x of latestRecs()) { if (x.hg === 'Unassigned') continue; const k = key(x.width, x.hg); if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  const g = [...by.values()].map((r) => ({w: r[0].width, hg: r[0].hg, A: agg(r)})).filter((x) => x.A).sort((a, b) => String(a.w).localeCompare(String(b.w)) || b.A.picks - a.A.picks)[0];
  return g ? {kind: 'hg', w: String(g.w), hg: g.hg} : null;
}
// Round B2: the Quality cards' money cells (owner) are on the costing basis chosen at the top; their subtitles name it
const qMoneyB = () => typeof fxOn === 'function' && fxOn() && typeof bTxt === 'function' ? bTxt() : '';
// ---- Round A8 (Divyam, 25 Nov 2026): the Quality period bar. One bar for "Gap to the reference, by head group" and "Current
// vs reference": Last day (the default here, an exception to the app's Month to date), 7, 14, 30 days, Month to date or
// Dates, ending on the date chip's day; kept per email (user_prefs q_period); it stays at the top while either card is on
// screen. A period pools the loom-days that ran min_run_min (60) minutes or more, run-weighted (agg).
const QP_OK = ['day', '7', '14', '30', 'mtd', 'range'];
const qPer = () => { if (typeof VISIT !== 'undefined' && VISIT && VISIT.qp) return VISIT.qp;   // Round D1: a brief's link sets the period for its visit only
  const v = typeof prefGet === 'function' ? prefGet('q_period') : null; return QP_OK.includes(v) ? v : 'day'; };
const qDays = () => [...new Set((D.complete_days || []).concat(D.latest ? [D.latest] : []))].sort();
function qRange() {
  const t = D.latest, p = qPer(), m0 = t.slice(0, 7) + '-01';
  if (p === 'range') { const r = rngOf(qDays()); if (r.from && r.to) return {from: r.from, to: r.to, label: r.from === r.to ? dfmt(r.from) : `${dfmt(r.from)} to ${dfmt(r.to)}`}; }
  if (p === 'day') return {from: t, to: t, label: dfmt(t)};
  if (p === 'range') return {from: m0, to: t, label: `pick both dates; showing month to date, ${dfmt(m0)} to ${dfmt(t)}`};
  if (p === 'mtd') return {from: m0, to: t, label: `month to date, ${dfmt(m0)} to ${dfmt(t)}`};
  const n = +p; return {from: addDays(t, -(n - 1)), to: t, label: `${n} days, ${dfmt(addDays(t, -(n - 1)))} to ${dfmt(t)}`};
}
const qRecs = (P) => (D.loomdays || []).filter((x) => x.date >= P.from && x.date <= P.to && x.run >= MIN_RUN() && inW(x.width));
// A head group's looms pooled over the period, one row a loom (its drill-down): the loom's loom-days run-weighted; x.P carries the period.
function qPoolLooms(recs, P) {
  const by = new Map();
  for (const x of recs) { if (!by.has(x.loom)) by.set(x.loom, []); by.get(x.loom).push(x); }
  return [...by.values()].map((L) => { const A = agg(L), x0 = L.reduce((a, x) => x.date > a.date ? x : a);
    return A ? Object.assign({}, x0, {rpm: A.rpm, eff: A.eff, erpm: A.erpm, cfm: A.cfm, apk: A.apk, main_max: A.main_max, warp: A.warp, warp_rate: A.warpRate, weft: A.weft, weft_rate: A.weftRate, picks: A.picks, run: A.run, P, nld: L.length}) : null; }).filter(Boolean);
}
// The bar's This week vs last week line (answer 4 a, with b on pointing): the floor's effective RPM gap to the grid's
// reference (erpmGapPool), the 7 days to the date chip's day against the 7 before; pointing shows how many head groups were
// worse than the reference in each week, and on a phone that count shows under the line. No money: every role sees it.
function qWk() {
  const end = D.latest, from = addDays(end, -(2 * WK_N - 1)), nm = HEAT_REF[QHM];
  const ref = (x) => { const R = heatRef({w: x.width, hg: x.hg, A: null}, 'erpm', QHM); return R.none ? null : R.v; };
  const L0 = (D.loomdays || []).filter((x) => x.date >= from && x.date <= end && x.run >= MIN_RUN() && inW(x.width) && x.hg !== 'Unassigned'), L = (cqBasis() === 'run' ? cqRecs(D, L0) : L0)
    .map((x) => ({date: x.date, k: key(x.width, x.hg), picks: x.picks, run: x.run, stop: x.stop, ref: ref(x)}));
  const c = wkBy(L, end, (x) => x.date, (R) => { const g = erpmGapPool(R); return g ? g.p : null; }, 'up');
  // Round A10 (catalogue A8 M3): the line's "=" also opens C7, this week's pooled figure
  const sp = wkSpans(end).cur, g7 = erpmGapPool(L.filter((x) => x.date >= sp.from && x.date <= sp.to));
  const p = wkPill(c, {what: `Floor effective RPM gap to the ${nm}`, fmt: (v) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(1), unit: '%', dunit: 'points',
    wk: {ids: ['C7'], data: {C7: g7 ? {nm, now: g7.now, ref: g7.ref, n: g7.n} : null}}});
  if (!p || !c.dir) return p;
  const S = wkSpans(end), side = (sp) => erpmWorse(L.filter((x) => x.date >= sp.from && x.date <= sp.to), (x) => x.k), a = side(S.cur), b = side(S.prev);
  const t = `Head groups worse than the ${nm} effective RPM: this week ${a.worse} of ${a.of}, last week ${b.worse} of ${b.of}.`;
  p.title += '\n' + t; p.setAttribute('data-worse', `${a.worse}|${b.worse}`);
  p.append(el('div', {class: 'note onph', text: t}));
  return p;
}
function qBar(P) {
  const cur = qPer(), n = qDays().filter((d) => d >= P.from && d <= P.to).length;
  const opts = [['day', 'Last day', 'Day'], ['7', '7 days', '7d'], ['14', '14 days', '14d'], ['30', '30 days', '30d'], ['mtd', 'Month to date', 'MTD'], ['range', 'Dates', 'Dates']];
  const sg = el('div', {class: 'seg', role: 'group', 'aria-label': 'Period for both Quality cards'}, opts.map(([v, t, sh]) => el('button', {type: 'button', 'aria-pressed': cur === v ? 'true' : 'false', 'aria-label': t,
    onclick: () => { prefSet('q_period', v); render(); }}, el('span', {class: 'lgl', text: t}), el('span', {class: 'sml', text: sh}))));
  return el('div', {class: 'toolbar perbar stickper', 'data-qper': cur}, sg, cur === 'range' ? rngCtl(qDays(), render) : null,
    el('span', {class: 'note', text: `${P.label}${cur === 'mtd' || cur === 'range' ? ` · ${n} day${n === 1 ? '' : 's'}` : ''} · for both cards below; the week line is always the 7 days to the date chip's day against the 7 before${shutTxt(qDays().filter((d) => d >= P.from && d <= P.to)) ? ' · ' + shutTxt(qDays().filter((d) => d >= P.from && d <= P.to)) : ''}`}), qWk());
}
// Quality's cards, each a function, for its tab and for Qualities (MB11)
function qualCards() {
  const P = qRange(), one = P.from === P.to;
  const L = qRecs(P);   // Round A8: the period's loom-days (Last day: latestRecs())
  const by = new Map();
  for (const x of L) { const k = key(x.width, x.hg); if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  // R2 (11 Nov 2026): for the owner with the analysis on, two money columns beside the running figures and a sort by profit
  const money = typeof fxOn === 'function' && fxOn();
  const groups = [...by.entries()].map(([k, recs]) => ({k, w: recs[0].width, hg: recs[0].hg, recs, ld: recs.length, A0: agg(recs)})).filter((g) => g.A0)
    .sort((a, b) => (a.hg === 'Unassigned') - (b.hg === 'Unassigned') || a.w.localeCompare(b.w) || b.A0.picks - a.A0.picks);
  // CQ2: A = the figures compared (the basis picked; null with under CQ_MIN_H running hours), A0 = As run (looms, picks, money), recs0 / recs = the loom-days of each
  for (const g of groups) { const G = cqAgg(D, g.recs, cqBasis()); Object.assign(g, {A: G.A, h: G.h, low: G.low, out: G.out, recs0: g.recs, recs: G.recs}); }
  const C = {P, bar: () => qBar(P), heat: () => cardFn(() => qualityHeat(groups.filter((g) => g.hg !== 'Unassigned'), P))};   // K chain R3: its reference and phone column redraw it alone
  // K chain R3: Current vs reference is one build function; its reference and each Looms ▸ redraw this card alone
  C.cvr = () => cardFn(() => {
    MREF = QREF;   // 12 Nov 2026: one reference at a time in this card (reset below)
    if (typeof wkPut === 'function') { wkPut('C2', null); wkPut('C3', null); }   // Round J: filled by the first head group drawn; MB13B: emptied by the card itself, so that no other card of Qualities empties them
    { const g = groups.find((x) => x.hg !== 'Unassigned' && x.A), b = g && bench(g.w, g.hg), t = g && (tgt(g.w, g.hg) || {});   // Round J: A5, the first head group's RPM
      let rv = !g ? null : QREF === 'tgt' ? t.rpm : QREF === 'best' ? bestVal(g.w, g.hg, 'rpm') : b && b.rpm, nm = REF_NAME[QREF];
      if (g && !ok(rv) && b && ok(b.rpm)) { rv = b.rpm; nm = 'benchmark'; }
      if (typeof wkPut === 'function') wkPut('A5', g && ok(rv) ? {hg: g.hg, what: 'RPM', now: g.A.rpm, ref: rv, name: nm, tol: S().tol_rpm_pct || 3, hi: true, dp: 0} : null);
      // Round A10 (catalogue A8 M1, M2): the first head group's pooled RPM over the period, with its loom-days
      if (typeof wkPut === 'function') wkPut('C6', g ? {hg: g.hg, w: g.w, picks: g.recs.reduce((a, x) => a + (x.picks || 0), 0), run: g.recs.reduce((a, x) => a + (x.run || 0), 0), ld: g.recs.length, basis: cqName()} : null); }
    const t = el('table');
    // 13 Nov 2026 (Divyam): the money columns sit right after Looms ran, with Total loom realisation (looms ran × ₹ per loom).
    const hdr = ['Head group', ['Looms', 'ran'], ...(money ? [['Realisation', 'paise per folded pick · ₹/loom/day'], one ? ['Total loom realisation', '₹ in the day · looms × ₹/loom'] : ['Total loom realisation', '₹ in the period · loom-days × ₹/loom-day'], ['Profit (loom cost)', 'paise per folded pick · ₹/loom/day', 'Profit'], ['Earns', '₹/loom/day', 'Earns']] : []),   // MB4: Earns
      ['RPM', 'machine picks/min'], ['Efficiency', '%'], ['Eff. RPM', 'RPM × eff'], ['CFM', 'ft³/min running'], ['Air', 'ft³/1,000 picks'], ['Main pressure', 'kgf/cm², highest'], ['Warp breaks', 'a loom a day'], ['Weft breaks', 'a loom a day'], 'Benchmark basis', ''];
    t.append(el('thead', {}, el('tr', {}, hdr.map((h, i) => Array.isArray(h) ? th(h[0], h[1], i > 0 && i < hdr.length - 2, h[2]) : th(h, null, false)))));
    const tb = el('tbody');
    const beamRs = money ? qBeamRs(P) : null;
    for (const g of groups) {
      const b = bench(g.w, g.hg) || {}, tg = tgt(g.w, g.hg) || {}, A = g.A || {}, no = !g.A, lowC = () => el('td', {class: 'num', 'data-sort': ''}, el('span', {class: 'pill muted', title: `${cqLowTxt(g.h)}: no figure. Next: pick a longer period, or As run.`, text: `under ${CQ_MIN_H} h`}));
      const cell = (f) => no ? lowC() : el('td', {class: 'mvc'}, f());
      const cB = cfmOf(b.apk, g.w, g.hg, A.rpm);
      const open = OPEN.has(g.k);
      const btn = el('button', {class: 'drill', type: 'button', 'aria-expanded': open ? 'true' : 'false', text: open ? 'Hide looms' : 'Looms ▸',
        onclick: (e) => { open ? OPEN.delete(g.k) : OPEN.add(g.k); redrawCard(e.currentTarget); }});
      tb.append(el('tr', {},
        el('td', {}, hgLink(g.hg, g.w, P.to), el('div', {class: 'note', text: g.w + ' cm · ' + [...new Set(g.recs.map((x) => x.type))].join(', ')}), String(g.w) === '280' && g.hg !== 'Unassigned' ? el('div', {class: 'note', text: pf(g.w, g.hg) === 2 ? 'double panna' : 'single panna'}) : null, qOutLine(g, beamRs)),
        el('td', {class: 'num', 'data-sort': String(g.A0.looms)}, String(g.A0.looms), one ? gonePlus(g.w, g.hg) : null, one ? null : el('div', {class: 'note', text: `${g.ld} loom-day${g.ld === 1 ? '' : 's'}`})),
        ...(money ? (() => { const c = fxHgCells(P, g.w, g.hg, QREF) || []; return [c[0], fxHgTotalCell(P, g.w, g.hg, one ? g.A0.looms : g.ld, QREF), c[1], c[2]]; })() : []),
        cell(() => mcell(A.rpm, b.rpm, tg.rpm, f0, true, tolRpm, tolRpm, {w: g.w, hg: g.hg, m: 'rpm'})),
        cell(() => effCell(A.eff)),
        cell(() => mcell(A.erpm, b.erpm, tgtE(g.w, g.hg), f0, true, tolRpm, tolRpm, {w: g.w, hg: g.hg, m: 'erpm'})),
        cell(() => mcell(A.cfm, cB, tg.cfm, f1, false, tolAir, tolAir, {w: g.w, hg: g.hg, m: 'apk', view: 'cfm', rpm: A.rpm})),
        cell(() => mcell(A.apk, b.apk, null, f1, false, tolAir, null, {w: g.w, hg: g.hg, m: 'apk'})),
        cell(() => mcell(A.main_max, ok(b.main_max) ? b.main_max : b.main, MREF === 'tgt' ? pBest(g.w, g.hg) : null, f2, false, tolP, tolP, {w: g.w, hg: g.hg, m: pkey(b)})),   // Round A2: Target = the best for pressure
        no ? lowC() : el('td', {class: 'num', 'data-sort': String(brkPd(A.warpRate, A.warpK) ?? '')}, brkDayC(A.warpRate, A.warp, A.warpK), qLost(g, 'warp', P)),
        no ? lowC() : el('td', {class: 'num', 'data-sort': String(brkPd(A.weftRate, A.weftK) ?? '')}, brkDayC(A.weftRate, A.weft, A.weftK), qLost(g, 'weft', P)),   // CQ3
        el('td', {}, g.hg === 'Unassigned' ? el('span', {class: 'pill muted', text: 'assign a head group'}) : benchTag(bench(g.w, g.hg))),
        el('td', {}, btn)));
      if (open) tb.append(el('tr', {class: 'drillrow'}, el('td', {colspan: hdr.length}, el('div', {class: 'note', style: 'margin-bottom:6px', text: `${g.hg}, ${g.w} cm: each loom against the head group benchmark and target${one ? '' : `, pooled over its loom-days in the period (${P.label})`}`}), loomTable(one ? g.recs : qPoolLooms(g.recs, P), {ctx: {hg: g.hg, w: g.w}}))));
    }
    t.append(tb);
    // 18 Nov 2026: the By picks / By profit per pick switch is gone; Sorting basis above the table does it (Profit, lowest first, by default)
    const sortSeg = money ? notePh(`Realisation and profit are ${one ? 'the day\'s' : 'the period\'s, pooled over its loom-days, at each quality\'s own folding % for the period (the grid\'s Folded cost per pick re-works each day at that day\'s own, so it can differ slightly)'}, As sold, from the Realisation tab; profit is on the loom cost basis and the pill is the margin over loom cost. Point at a profit for the head group\'s profit at the reference above; on a phone, By head group on the Realisation tab gives the same figure at Benchmark, Best or Target. Earns = realisation less the costs that stop when the loom stops; under it, how far the price now is over (spare) or under (short) the price to break even, ₹ a metre as billed.`, `Realisation and profit${one ? '' : ', pooled over the period at each quality\'s own folding %'}, As sold, from the Realisation tab, on the loom cost basis; the pill is the margin over loom cost. By head group on the Realisation tab gives it at the reference. Under Earns: the price now against the price to break even. More in the Guide, under Quality.`) : null;
    MREF = null;
    const nTq = groups.filter((g) => { const x = tgt(g.w, g.hg); return x && (ok(x.rpm) || ok(x.cfm)); }).length;   // Round A2: pressure targets are not counted
    const qb = (v, text) => el('button', {type: 'button', 'aria-pressed': QREF === v ? 'true' : 'false', text, onclick: (e) => { QREF = v; vcSet('w2-q-ref', v); redrawCard(e.currentTarget); }});
    return card('Current vs reference', `Against the ${HEAT_REF[QREF]} · ${P.label}${qMoneyB()} · ${cqName()} · CFM references are air per 1,000 picks at the RPM actually run`,
      el('div', {class: 'toolbar'}, el('div', {class: 'seg', role: 'group', 'aria-label': 'Reference'}, qb('bm', 'Benchmark'), qb('best', 'Best'), qb('tgt', `Target (${nTq} set)`))),
      sortSeg, el('div', {class: 'tablebox'}, t));
  });   // Round A2 (Divyam, 24 Nov 2026): no key note under this table
  // Round A2 (Divyam, 24 Nov 2026): the Trend card moved to Actions (trendSubj0 gives it the same first head group)
  C.drift = () => { const dr = (D.alerts || []).filter((a) => a.scope === 'Quality' && (W === 'all' || a.msg.includes(W + ' cm')));
    return card('Drift alerts', `Latest day vs the 7 days before, and week on week once 14 days exist${cqReady() ? ' · Running only' : ''}`, dr.length ? el('ul', {class: 'alerts'}, dr.map((a) => el('li', {}, el('span', {class: 'pill warn', text: a.level}), el('span', {}, linkify(a.msg, null, true))))) : el('div', {class: 'empty', text: 'No drift on this width. Next: nothing to do.'})); };
  return C;
}
function pageQuality() {
  const s = el('section', {class: 'page', id: 'quality'}), C = qualCards(), P = C.P;
  s.append(el('div', {}, el('h2', {text: `Head groups on ${wLabel()} looms, ${P.label}`}),
    el('p', {class: 'lead', text: `Running conditions over the period picked in the bar below (Last day to begin with; looms that ran at least ${MIN_RUN()} min, run-weighted over a longer period), against each head group's benchmark and your target where set. ${cqBasis() === 'run' ? 'Running only: the shifts a quality changed in, the minutes stood for a beam and shifts the plant was shut are taken out and shown beside the quality; picks and money stay As run.' : 'As run: every shift counts, changeovers and beam stops too.'} Benchmarks are always Running only; they become final after ${S().benchmark_min_loom_days} loom-days on ${S().benchmark_min_dates} dates from ${S().benchmark_min_looms} looms. Open a head group to see its looms.`})));
  s.append(el('div', {class: 'toolbar cqrow'}, cqSeg()), el('div', {class: 'qper'}, C.bar(), C.heat(), C.cvr()));   // CQ2: the basis above the sticky bar, so the bar keeps its height on a phone; Round A8: one bar over both cards
  s.append(cardFn(changeoverCard), C.drift());   // CQ2: the hours of each change, from quality to quality
  return s;
}

// ---- CQ2: what was taken out of a quality, beside its name (hours to every role; the owner's rupees of its beam stops, as Realisation lost to beam stops)
function qBeamRs(P) {
  const B = typeof fxBeamLoss === 'function' ? fxBeamLoss({from: P.from, to: P.to}) : null; if (!B || !B.ok) return null;
  const by = new Map(); for (const r of B.rows) { const k = key(r.width, r.hg); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  // days: of each quality the ones with a figure of its own stops, a day without a stop being one (all of them when its stops are priced); n: the period's days
  const M = new Map([...by].map(([k, R]) => [k, fcStandLoss(R).rs])); M.days = new Map([...by].map(([k, R]) => [k, B.days.filter((d) => ok(fcStandLoss(R.filter((r) => r.day === d)).rs))])); M.n = B.days.length + B.out.length; return M;
}
function qOutLine(g, rsBy) {
  const o = cqOut(D, g.recs0), t = cqOutTxt(o), n = cqNcTxt(o); if (!cqReady() || !(t || n)) return null;
  const v = rsBy && rsBy.get(g.k), dd = rsBy && rsBy.days.get(g.k) || [], L = ok(v) && v > 0 && dd.length ? npRuleL(v / dd.length, dd, (x) => String(x.width) === String(g.w) && x.hg === g.hg, {w: dd.length}) : [];   // MB15A: the savings rule on a new page
  return el('div', {class: 'note cqout', text: [t ? `${cqBasis() === 'run' ? 'Taken out' : 'In it'}: ${t}` : '', ok(v) && v > 0 ? `${rs(v)} of realisation lost to beam stops (powered down included${L.length ? `; ${[rsBy.n > 1 ? `${npRs(v / dd.length)} a day${dd.length < rsBy.n ? ` over the ${dd.length} day${dd.length === 1 ? '' : 's'} with a figure` : ''}` : '', ...L].filter(Boolean).join(', ')}` : ''})` : '',n].filter(Boolean).join(' · ')});
}
// ---- CQ2: Changeovers by pair (calc.js cqPairs), its own period; hours and counts, every role
function changeoverCard() {
  const title = 'Changeovers by pair', all = qDays().filter((d) => d <= D.latest), days = lDays('chgpair', all), S0 = new Set(days), bar = lPerBar('chgpair', all);
  if (typeof wkPut === 'function') wkPut('C8', null);   // MB14: no change in the days picked: no figures, never those of the days picked before
  if (!cqReady()) return card(title, wLabel(), el('p', {class: 'empty', text: 'This day\'s data does not hold each shift\'s rows, so the hours of a change are not known. Next: nothing to do; it comes with the next daily run.'}));
  const Q = cqPairs(D, (d) => S0.has(d), inW), nm = (r) => `${r.from} → ${r.to}`, list = (r) => r.list.map((c) => `loom ${c.loom} on ${dfmt(c.day)}${c.h == null ? '' : ` ${f1(c.h)} h`}`).join(', ');
  const sub = `hours from the old quality to the new, by loom width · ${wLabel()}`;
  if (!Q.n) return card(title, sub, bar, el('p', {class: 'empty', text: 'No loom changed its quality in these days. Next: pick a longer period above.'}));
  const known = Q.rows.filter((r) => ok(r.tot));
  if (typeof wkPut === 'function') { const r = known.find((x) => ok(x.med)) || null; wkPut('C8', r ? {name: nm(r), w: r.width, hs: r.list.map((c) => c.h).filter(ok), med: r.med, tot: r.tot} : null); }
  return card(title, sub, bar, el('p', {class: 'fxlead'}, el('b', {text: `${f0(Q.tot)} loom-hours`}), ` stood in ${Q.n} changeover${Q.n === 1 ? '' : 's'}, ${Q.rows.length} different pair${Q.rows.length === 1 ? '' : 's'}.`),
    known.length && !phoneW() ? hbars(known.map((r) => ({label: `${nm(r)} · ${r.width}`,   // a phone cuts a bar's name after the first quality: its rows below say both
       v: r.tot, n: r.n, text: `${f1(r.tot)} h · ${r.n}×`, title: `${nm(r)}, ${r.width} cm: ${list(r)}`})),
      {aria: 'Changeover hours by pair of qualities', axis: 'Hours stood in the period', fmt: f1, labelW: 250, limit: 15, more: 'pairs', wideText: true, nameLabel: 'From → to', sortLabel: 'Total hours', sortId: 'chg-pairs', sortBases: [{v: 'n', label: 'Changes', get: (r) => r.n}]}) : null,
    actTable('chgpairs', ['From', 'To', ['Width', 'cm'], ['Changes', 'count'], ['Median', 'h a change'], ['Total', 'h']],
      Q.rows.map((r) => [[r.from, r.to, r.width, el('span', {title: list(r)}, String(r.n)), r.med != null ? f1(r.med) : el('span', {class: 'note', text: `under ${CQ_PAIR_N} changes`}), r.tot != null ? f1(r.tot) : '—'], [r.from, r.to, r.width, r.n, r.med, r.tot]]), [2, 3, 4, 5]),
    Q.untold ? el('p', {class: 'note', text: `${Q.untold} change${Q.untold === 1 ? '' : 's'} with no hours: the loom stood over ${CQ_IDLE / 2} days before the new quality, so its waiting is not the change's. Next: see Other lost time on Stops.`}) : null,
    ...notePh(`A changeover = the shift a loom went from one quality to another. Hours = the minutes it stood (stopped less warp and weft minutes, plus powered down) in that shift, in whole shifts it stood just before, and in the shift before the first one on the new quality when the long stop was there (the loom file books a whole shift to one quality, sometimes the wrong one). Waiting for a beam is in it. A median needs ${CQ_PAIR_N} changes of a pair. Next: plan the pairs with the longest hours less often, or have their beam ready.`,
      `Hours the loom stood in the shifts of a change. A median needs ${CQ_PAIR_N} changes. More in the Guide, under Quality.`));
}

// Heat grid at the top of Quality: head groups × metrics, each cell the day's % gap from the chosen reference.
// Benchmark / Best / Target switch kept with the email (w2-heat-ref, D2). Efficiency is always against the line, warp breaks
// has a benchmark (its median) only; a cell with no reference is grey and says why. Follows the width and the date chip.
let QREF = 'tgt';   // Quality: Current vs reference (12 Nov 2026)
vcOne('w2-q-ref', ['bm', 'best', 'tgt'], (v) => { QREF = v; });
let QHM = 'bm';
vcOne('w2-heat-ref', ['bm', 'best', 'tgt'], (v) => { QHM = v; });
const HEAT_M = [['rpm', 'RPM', 'machine picks/min', true, f0], ['eff', 'Efficiency', '%', true, f1], ['erpm', 'Eff. RPM', 'RPM × eff', true, f0], ['cfm', 'CFM', 'ft³/min', false, f1],
  ['apk', 'Air', 'ft³/1,000 picks', false, f1], ['main', 'Pressure', 'kgf/cm², max', false, f2], ['warp', 'Warp', 'breaks a loom a day', false, f1], ['weft', 'Weft', 'breaks a loom a day', false, f1]];
const heatBr = (m) => m === 'warp' || m === 'weft';   // told as breaks a loom a day, the reference on the same picks: the gap in % is the rate's own
const HEAT_REF = {bm: 'benchmark', best: 'best', tgt: 'target'};
// WD2 (spec 6b): a quality's warp or weft against its benchmark over the card's period: {b, est, x (times), v (picks lost, lakh a day), why}; null with no head group. g.recs: the loom-days on the basis picked
function qBk(g, cause, P) {
  if (!g.A || g.hg === 'Unassigned') return null;
  const b = wfBench(D, D.latest, cause).of(g.w, g.hg), rate = cause === 'warp' ? g.A.warpRate : g.A.weftRate, ds = (D.complete_days || []).filter((d) => d >= P.from && d <= P.to), L = bkLost(D, D.latest, g.recs, cause, ds);
  return {b: b ? b.v : null, est: !!(b && b.est), x: b && b.v > 0 && ok(rate) ? rate / b.v : null, v: b ? L.v : null, why: b ? L.why : 'no benchmark yet'};
}
function qLost(g, cause, P) {
  const r = qBk(g, cause, P); if (!r) return null; if (!ok(r.b)) return el('div', {class: 'note', text: 'no benchmark yet'});
  return [el('div', {class: 'note', text: `${ok(r.x) ? `${bkTimes(r.x, 2)} ` : ''}bm ${brkF(r.b, g.A[cause + 'K'])} (${f2(r.b)} per 100k)${r.est ? ' est.' : ''}`}), el('div', {class: 'note', title: `${LOST_WHAT}. ${ok(r.v) ? 'Lakh a day over the period, a loom below its benchmark counted as none.' : r.why}`, text: ok(r.v) ? (r.v > 0 ? `${lostLk(r.v)} lakh lost a day` : 'no picks lost') : 'picks lost: —'})];
}
function heatRef(g, m, mode) {
  const {w, hg, A} = g, b = bench(w, hg), t = tgt(w, hg) || {};
  if (m === 'eff') return {v: EFF_BAD(), name: `the ${f0(EFF_BAD())}% line`};
  if (m === 'warp') return mode !== 'bm' ? {none: mode === 'best' ? 'no best' : 'no target'} : ((x) => x && x.v > 0 ? {v: brkPd(x.v, A && A.warpK), name: `warp benchmark${x.est ? ' (estimated)' : ''}`} : {none: 'no benchmark'})(wpBench(D, D.latest).of(w, hg));   // WD2: the best quarter of looms
  if (m === 'weft') { const x = mode === 'bm' ? wfBench(D, D.latest).of(w, hg) : null; return x ? {v: brkPd(x.v, A && A.weftK), name: `weft benchmark${x.est ? ' (estimated)' : ''}`} : {none: mode === 'best' ? 'no best' : mode === 'tgt' ? 'no target' : 'no benchmark'}; }   // CQ3: the Stops tab's
  if (mode === 'tgt') {
    const v = m === 'rpm' ? t.rpm : m === 'erpm' ? tgtE(w, hg) : m === 'cfm' ? t.cfm : m === 'main' ? pBest(w, hg) : null;   // Round A2: the pressure target is the best
    return m === 'apk' ? {none: 'no target'} : ok(v) ? {v, name: m === 'erpm' ? `target (${f0(erpmTgt() * 100)}% of target RPM)` : m === 'main' ? 'best (the pressure target)' : 'target'} : {none: m === 'main' ? 'no best yet' : 'no target'};
  }
  if (!b) return {none: mode === 'best' ? 'no best yet' : 'no benchmark'};
  const mk = m === 'main' ? pkey(b) : m === 'cfm' ? 'apk' : m;
  let v = mode === 'best' ? bestVal(w, hg, mk) : m === 'main' ? (ok(b.main_max) ? b.main_max : b.main) : m === 'cfm' ? b.apk : b[m];
  if (m === 'cfm') v = cfmOf(v, w, hg, A.rpm);
  return ok(v) ? {v, name: m === 'cfm' ? `${HEAT_REF[mode]} at this RPM` : HEAT_REF[mode]} : {none: mode === 'best' ? 'no best yet' : 'no benchmark'};
}
function qualityHeat(groups, P) {
  P = P || {from: D.latest, to: D.latest, label: dfmt(D.latest)};
  if (typeof wkPut === 'function') { wkPut('C4', null); wkPut('C5', null); wkPut('C9', null); }   // Round J: filled by the first head group drawn, at the reference picked; MB13B: emptied by the card itself
  const one = P.from === P.to;   // Round A8: the Quality bar's period
  const nowOf = (A, m) => m === 'main' ? (A.main_max > 0 ? A.main_max : null) : heatBr(m) ? brkPd(A[m + 'Rate'], A[m + 'K']) : A[m];
  const money = typeof fxOn === 'function' && fxOn();   // 12 Nov 2026: loom realisation per loom and in total, first (owner)
  const rows = groups.map((g) => ({hg: g.hg, label: el('div', {}, hgLink(g.hg, g.w, P.to), el('div', {class: 'note', text: `${g.w} cm · ${g.A0.looms} loom${g.A0.looms === 1 ? '' : 's'}${one ? '' : ` · ${g.ld} loom-days`}`})),
    cells: [...(money ? ((X) => npIs() ? X.reverse() : X)(fxHeatReal(P, g.w, g.hg, QHM === 'tgt' ? 'tg' : QHM)) : []), ...(money ? [fxHeatProfit(P, g.w, g.hg, QHM === 'tgt' ? 'tg' : QHM)] : []), ...(money ? [fxHeatFold(P, g.w, g.hg, QHM === 'tgt' ? 'tg' : QHM)] : []), ...HEAT_M.map(([m, label, unit, hi, fmt]) => {
      if (!g.A) return {none: `under ${CQ_MIN_H} h`, tip: `${g.hg}, ${g.w} cm · ${label}\n${cqLowTxt(g.h)}: no figure on Running only.\nNext: pick a longer period, or As run above.`};
      const now = nowOf(g.A, m), R = heatRef(g, m, QHM);
      // Round A2 (Divyam, 24 Nov 2026): pointing at any cell shows the head group's figure and the reference's
      const head = `${g.hg}, ${g.w} cm · ${label}`, cur = `Current: ${ok(now) ? `${fmt(now)} ${unit}${heatBr(m) ? ` (${brkSm(g.A[m + 'Rate'], g.A[m]).replace(' · ', ', ')})` : ''}` : `no figure ${one ? 'on this day' : 'in this period'}`}`, cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
      if (R.none) return {none: R.none, tip: `${head}\n${cur}\n${cap(HEAT_REF[QHM])}: none (${R.none})`};
      const G = gapPct(now, R.v, hi);
      if (!G) return {none: 'no figure', tip: `${head}\n${cur}\n${cap(R.name)}: ${fmt(R.v)} ${unit}`};
      const txt = `${gapNone(G.p) ? '±' : G.p > 0 ? '+' : '−'}${Math.abs(G.p).toFixed(1)}%`;
      return {text: txt, v: G.p, level: heatLevel(G.p), tone: gapNone(G.p) ? 'none' : G.worse ? 'bad' : 'good',
        tip: `${head}\n${cur}\n${cap(R.name)}: ${fmt(R.v)} ${unit} (${txt})${m === 'warp' || m === 'weft' ? ((r) => r && ok(r.v) ? `\nPicks lost: ${r.v > 0 ? `${lostLk(r.v)} lakh a day` : 'none'}` : '')(qBk(g, m, P)) : ''}\nClick to open the head group.`,
        onClick: () => openHg(g.hg, g.w, P.to)};
    })]}));
  if (typeof wkPut === 'function') {   // Round J: C1, the first cell of the grid that has a reference
    let c1 = null;
    for (const g of groups) { if (!g.A) continue; for (const [m, label, , hi] of HEAT_M) { const now = nowOf(g.A, m), R = heatRef(g, m, QHM); if (!R.none && ok(now) && ok(R.v)) { c1 = {hg: g.hg, what: label, now, ref: R.v, name: R.name, dp: m === 'main' ? 2 : m === 'rpm' || m === 'erpm' ? 0 : 1}; break; } } if (c1) break; }
    wkPut('C1', c1);
  }
  const nT = groups.filter((g) => { const t = tgt(g.w, g.hg); return t && (ok(t.rpm) || ok(t.cfm)); }).length;
  const hCols = [...(money ? [...((X) => npIs() ? X.reverse() : X)([{label: 'Loom realisation gap', unit: '₹ per loom per day', k: 'rld', hi: true}, {label: 'Loom realisation gap', unit: one ? '₹ total in the day' : '₹ total in the period', k: 'rtot', hi: true}]), {label: 'Profit (loom cost)', unit: `₹ per loom per day · at the ${HEAT_REF[QHM]}`, sm: 'Profit', k: 'prof', hi: true}, {label: 'Folded cost per pick', unit: '% of the reference', sm: 'Folded cost', k: 'fold', hi: false}] : []),
    ...HEAT_M.map(([k, label, unit, hi]) => ({label, unit, k, hi}))];
  const b = (v, text) => el('button', {type: 'button', 'aria-pressed': QHM === v ? 'true' : 'false', text, onclick: (e) => { QHM = v; vcSet('w2-heat-ref', v); redrawCard(e.currentTarget); }});
  return card('Gap to the reference, by head group', `% of the ${HEAT_REF[QHM]} · ${P.label} · ${wLabel()} · ${cqName()}${qMoneyB()}`,
    el('div', {class: 'toolbar'}, el('div', {class: 'seg', role: 'group', 'aria-label': 'Reference for the heat grid'}, b('bm', 'Benchmark'), b('best', 'Best'), b('tgt', `Target (${nT} set)`))),
    rows.length ? el('div', {class: 'offph'}, heatTable(hCols, rows, {first: 'Head group'})) : el('div', {class: 'empty', text: one ? 'No head group ran on this width on this day.' : 'No head group ran on this width in this period. Pick a longer period or another width.'}),
    rows.length ? qPhoneBars(hCols, rows, groups, P) : null,
    heatKey(null, false, null, true),
    ...notePh(`Each cell is the head group's figure ${one ? `for the day (looms that ran at least ${MIN_RUN()} min)` : `over the period (its loom-days that ran at least ${MIN_RUN()} min, run-weighted: picks ÷ minutes, air ÷ minutes run)`} against its ${HEAT_REF[QHM]}, as a % of it: + above, − below. Efficiency is always against the ${f0(EFF_BAD())}% line, and weft and warp breaks against their own benchmarks (weft the best loom of the quality, warp its best quarter of looms, over the last 60 days; no best or target, so switch to Benchmark for them). CFM is compared at the RPM the head group ran. Point at a cell for the head group's figure and the reference's; click it to open the head group.${money ? ` Loom realisation gap (As sold) is the rupees above (+, green) or below (−, red) the same loom-days re-worked at the ${HEAT_REF[QHM]} effective RPM; point at it for both figures, and at the total for its split into running, beam stops and changeover shifts. Profit (loom cost) is the figure itself, a loom a day, with the profit at the ${HEAT_REF[QHM]} under it; red below 0. Folded cost per pick (loom cost method, the Actions view Folded cost per pick by quality) is the head group's paise against the same loom-days at the ${HEAT_REF[QHM]} effective RPM, their loom cost held and B grade scaled with the picks${one ? '' : '; over a period Σ the days\' cost ÷ Σ their A-grade folded picks, each day at that day\'s own quality figures, so it can differ a little from the Realisation tab, which uses one figure per quality for the period'}: − below (green, cheaper now), + above (red); point at it for both figures.${one ? '' : ' Loom realisation gap over a period: ₹ per loom per day is its priced loom-days\' average, ₹ total is that × the priced loom-days, at each quality\'s own folding % for the period.'} A grey word in a Folded cost per pick cell ("no shortage", "no figure" and so on) has its next step in the Guide, under Quality; a phone cannot point.` : ''}`, `Each cell: the head group's figure ${one ? 'for the day' : 'over the period, run-weighted'} against its ${HEAT_REF[QHM]}, as a % of it, + above, − below. Tap a cell to open the head group. A grey word has its next step in the Guide, under Quality, with the money columns' detail.`));
}

// Round C3 (Divyam, 28 Nov 2026, audit #21): below 560 px the grid is one column at a time: a metric picker (kept with the
// email), then the head groups as ranked bars either side of 0 of that column's gap (the cell's own figure and colour: red
// worse, green better, grey level), worst first; a cell with no figure is named, not drawn. The money columns only where
// the grid has them (the owner). The laptop grid is unchanged.
let QPM = null;
vcReg('w2-q-phone-m', (v) => { QPM = v; });
function qPhoneBars(cols, rows, groups, P) {
  const i0 = cols.findIndex((c) => c.k === QPM), i = i0 >= 0 ? i0 : cols.findIndex((c) => c.k === 'erpm'), c = cols[i];
  const sel = el('select', {'aria-label': 'Column of the grid', id: 'q-phone-m'}, cols.map((x, j) => el('option', {value: x.k, text: `${x.label} (${x.unit})`, selected: j === i ? true : null})));
  sel.addEventListener('change', () => { QPM = sel.value; vcSet('w2-q-phone-m', QPM); redrawCard(sel); });   // K chain R3: the heat card alone
  const R = [], none = [];
  rows.forEach((r, j) => {
    const g = groups[j], x = r.cells[i], nm = `${g.hg} · ${g.w}`;
    if (!x || x.none || !ok(x.v)) { none.push(`${nm} (${x && x.none ? x.none : 'no figure'})`); return; }
    R.push({label: nm, v: x.v, text: x.text, color: x.tone === 'bad' ? 'var(--bad)' : x.tone === 'good' ? 'var(--good)' : 'var(--muted-2)', onClick: x.onClick || (() => openHg(g.hg, g.w, P.to)), title: x.tip || nm});
  });
  return el('div', {class: 'onph qphone'}, el('div', {class: 'toolbar'}, el('label', {for: 'q-phone-m', text: 'Column'}), sel),
    R.length ? signedBars(R, {aria: c.k === 'prof' ? `${c.label} by head group` : `${c.label}, gap to the ${HEAT_REF[QHM]} by head group`, fmt: (v) => pn(v, 1), axis: c.k === 'prof' ? 'Profit (loom cost), ₹ a loom a day' : c.k === 'rld' || c.k === 'rtot' ? `Gap to the ${HEAT_REF[QHM]}, ₹` : `Gap to the ${HEAT_REF[QHM]}, % of it`, labelW: 150,
      sortId: 'q-phone:' + c.k, nameLabel: 'Head group', sortLabel: c.k === 'prof' ? 'Profit' : 'Gap', sortDir: c.hi ? 'a' : 'd'}) : el('p', {class: 'empty', text: 'No head group has a figure in this column. Next: pick another column, or another reference above.'}),
    none.length ? el('p', {class: 'note', text: `No bar: ${none.slice(0, 8).join(', ')}${none.length > 8 ? ` and ${none.length - 8} more` : ''}. Next: pick another column, or another reference above (the reason is in the brackets).`}) : null);
}

// ---------------------------------------------------------------- Pressure
// CQ chain CQ4 (Divyam, 23 Dec 2026): no set point is asked for or used. A pressure saving is the rule's POWER_PCT % per kgf/cm² of how far the
// highest main pressure comes down, if the compressor is turned down by the same amount (pressFrac in calc.js): saving(fNow, fNew) is that share of
// the compressor's energy; null when a floor is missing, 0 when nothing comes down.
// Round C3 (Divyam, 28 Nov 2026; audit #35, #36): a day card's own period on the loom tabs (Pressure's Floor by day, Effective
// RPM's Picks by day): 7, 14 (as before), 30 days, Month to date or Dates, kept with the email; the chart and the table under
// it follow it. all: the card's days, oldest first.
const LPG = {};
vcReg('w2-loom-periods', (raw) => vcObj(LPG, raw));
const LPER_OK = ['7', '14', '30', 'mtd', 'range'];
// Round U-V: a card may start on the date chip's day alone ('1', its bar's first button "Day"): LPER_DAY names those cards
const LPER_DAY = {st24: true, act: true, cfmcmp: true, erpmcmp: true, presscmp: true};
// BM chain BM2 (Divyam, 22 Dec 2026: "There needs to be more periodisation options"): the cards that were the date chip's day only.
// act = the Actions quality views (Picks, Efficiency, Average CFM; BM4: Realisation per pick and Folded cost too), cfmcmp = CFM's two
// comparison cards, erpmcmp = Effective RPM's (BM4: and Realisation now vs benchmark, best and target), presscmp = Pressure's; each group shares one choice, Last day to begin with, and a
// group on two cards redraws the page (LPER_ALL). exday = Excess CFM by day and ucal = Stops' Other lost time (no Last day, 14 days to begin with);
// st24 = Stops' Where the 24 hours went (CQ3).
const LPER_ALL = {cfmcmp: true, erpmcmp: true};
// WD chain WD3 (Divyam, 24 Dec 2026, 11:56; spec 6a): "Since beam changeover" on a card that lists looms, each loom from its own start (beamPeriod, calc.js). lw: the card is
// Loom-wise now; on head groups the option is not drawn and the card goes back to the period used before it (LPG['<card>:was'], kept with the email like the rest)
const LPER_BEAM = {cfmcmp: true, erpmcmp: true, presscmp: true, ucal: true};
const lPer = (g, lw) => { if (g === 'act' && cMon()) return pmPer(g) === 'day' ? '1' : pmPer(g); const v = LPG[g] === 'beam' ? (lw && LPER_BEAM[g] ? 'beam' : LPG[g + ':was']) : LPG[g]; return v === 'beam' || LPER_OK.includes(v) || (LPER_DAY[g] && v === '1') ? v : LPER_DAY[g] ? '1' : '14'; };
// Each loom's own period: {by: Map loom → beamPeriod, on (those with a day), out (those with none), span, days (every day in use)}
function perBeams(w = inW, is = () => true) {   // is(loom, its period): the looms counted (one quality's: fxErpmRealCard)
  const by = new Map(Object.entries(D.machine || {}).filter(([, m]) => m.active !== false && w(m.width)).map(([l]) => [+l, beamPeriod(D, +l, D.latest)]).filter(([l, p]) => is(l, p))), all = [...by.values()], on = all.filter((p) => p.days.length), n = on.map((p) => p.days.length), S0 = new Set(on.flatMap((p) => p.days));
  return {by, on, out: all.filter((p) => !p.days.length), days: [...S0].sort(), span: !n.length ? 'no loom has a day since its beam changeover' : `each loom since its own beam changeover · ${Math.min(...n) === Math.max(...n) ? n[0] : `${Math.min(...n)} to ${Math.max(...n)}`} day${Math.max(...n) === 1 ? '' : 's'}`};
}
// The looms with no figure since their beam, why and the next step: a gap, never another period instead. ran: only the looms of the card (a head group filter)
function perBeamNote(B, keep = () => true) {
  if (B.q) return pmQualNote(B, keep);   // MB12: since each loom's own quality changeover, on Money
  const say = beamSave(), R = B.out.filter((p) => keep(p.loom)).map((p) => ({p, ...beamNoWhy(p, say)})), next = [...new Set(R.map((r) => r.next))];
  const cut = B.on.filter((p) => p.cut && keep(p.loom)).length, bf = B.on.filter((p) => p.state === 'before' && keep(p.loom)).length;
  const t = [`Each loom is counted from the first shift after its present beam went on, the hours of the change left out, so only averages, rates and amounts a day compare.${cut ? ` ${cut} loom${cut === 1 ? '' : 's'} changed in shift A: that day counts shift B alone, half a day.` : ''}${bf ? ` ${bf} loom${bf === 1 ? '\'s beam was' : 's\' beams were'} on before the beam files start, so ${bf === 1 ? 'it is' : 'they are'} counted from the files' first day.` : ''}`,
    R.length ? `No figure yet: ${R.slice(0, 8).map((r) => `${loomQ(r.p.loom, D.latest)}: ${r.why}`).join('; ')}${R.length > 8 ? ` and ${R.length - 8} more` : ''}. Next: ${next.join('; ')}.` : ''].filter(Boolean);
  return el('p', {class: 'note perbeam', text: t.join(' ')});
}
// A row's own period in words, on a chart and under its loom: "since 19 Dec, 5 days"
// The days a loom and quality row's amounts are of: the days it ran that quality in its own period, as whole days (keep: only its loom-days that are priced or have a reading)
const bpWt = (bp, d) => bp.cut && d === bp.cut.day ? 0.5 : cqDayWt(D, d);
const bpDays = (bp, recs, keep = () => true) => [...new Set(recs.filter(keep).map((y) => y.date))].reduce((a, d) => a + bpWt(bp, d), 0);
const bpRan = (x) => `${beamSince(x.bp)}${x.n < x.bp.days.length ? `, ran it on ${x.n}` : ''}`;
// The same on a bar chart's row (since, sdays: visuals.js barLab), and its Sorting basis
const bpRow = (p) => ({since: beamSince(p), sdays: p.days.length});
const bpSort = {v: 'bdays', label: 'Days since beam changeover', get: (r) => r.sdays};
// A list inside a card, or a card on the tab's period, with its own switch: that period, or since each loom's own beam changeover (kept with the email)
const bpSeg = (id, what, name) => { const on = LPG[id] === 'beam', b = (v, t, sh) => el('button', {type: 'button', 'aria-pressed': (v === 'beam') === on ? 'true' : 'false', 'aria-label': t, onclick: (e) => { LPG[id] = v; lsSet('w2-loom-periods', LPG); redrawCard(e.currentTarget); }}, el('span', {class: 'lgl', text: t}), el('span', {class: 'sml', text: sh}));
  return el('div', {class: 'seg', role: 'group', 'aria-label': `Days of the looms: ${what}, or since each one's beam changeover`}, b('card', name, name), b('beam', 'Since beam changeover', 'Beam')); };
const bpBasis = (rows) => rows.some((r) => (r.x || r).bp) ? [{v: 'bdays', label: 'Days since beam changeover', get: (r) => ((r.x || r).bp || {days: []}).days.length}] : [];
function lDays(g, all) {
  if (g === 'act' && cMon()) return pmActDays(all || []);   // MB12: the page's days; its last day is the last costing day
  const per = lPer(g), up = (all || []).filter((d) => d <= D.latest);
  if (per === 'mtd') return up.filter((d) => d.slice(0, 7) === D.latest.slice(0, 7));
  if (per === 'range') { const S0 = new Set(rngDays(all)); return all.filter((d) => S0.has(d)); }
  return up.slice(-(+per));
}
// A comparison card's period: its days (Last day = the date chip's day itself), one = that day alone, when the card is drawn exactly as
// before the round; span and the words its texts use
function perOf(g, lw, w, is) {
  if (lPer(g, lw) === 'beam') { const B = perBeams(w, is); return {g, all: qDays().filter((d) => d <= D.latest), days: B.days, n: B.days.length, one: false, span: B.span, set: new Set(B.days), beam: B}; }   // WD3
  const all = qDays().filter((d) => d <= D.latest), mon = g === 'act' && cMon(), days = lPer(g) === '1' && !mon ? (D.latest ? [D.latest] : []) : lDays(g, all), n = days.length, one = (lPer(g) === '1' && !mon) || (n === 1 && days[0] === D.latest);
  const span = !n ? 'no day' : n === 1 ? dfmt(days[0]) : `${dfmt(days[0])} – ${dfmt(days[n - 1])}`;
  return {g, all, days, n, one, span, set: new Set(days)};
}
// The loom-days of a period on the width shown (min: the least run minutes; 0 = any run)
const perRecs = (P, min, w = inW) => P.beam ? P.beam.on.flatMap((p) => beamRecs(D, p)).filter((x) => x.run >= min && w(x.width)) : (D.loomdays || []).filter((x) => P.set.has(x.date) && x.run > 0 && x.run >= min && w(x.width));
// The rows of a loom card over its period (perLoomRows, calc.js); on Since beam changeover each with its own (bp)
const perRows = (P, w) => { const R = perLoomRows(perRecs(P, MIN_RUN(), w), P.beam ? (l) => P.beam.by.get(l).days.length : P.n); return P.beam ? R.map((x) => ({...x, bp: P.beam.by.get(x.loom)})) : R; };
const perEmpty = (P) => P.beam ? el('p', {class: 'empty', text: P.beam.q ? 'No loom has a figure since its quality changeover. Next: pick another period above.' : 'No loom has a figure since its beam changeover. Next: pick another period above, or see Beams on Actions.'}) : el('p', {class: 'empty', text: `No loom ran on the days picked (${P.span}). Next: pick another period above, or another width at the top of the page.`});
// A head-group-filtered card with no loom left, over the card's own period (Last day: as before)
const perHgfEmpty = (P) => P.one ? hgfEmpty() : hgfEmpty((n) => `No loom ran ${n} between ${P.span}`, {period: true});
// Loom rows of a period pooled again (a head group): agg, with CFM and air per 1,000 picks over the minutes and picks that have a CFM reading
function perAgg(R) {
  const A = agg(R); if (!A) return A;
  const C = R.filter((x) => ok(x.cfm)), m = C.reduce((a, x) => a + x.cfm_run, 0), air = C.reduce((a, x) => a + x.air, 0), fp = C.reduce((a, x) => a + (ok(x.apk) && x.apk > 0 ? 1000 * x.air / x.apk : 0), 0);
  return {...A, cfm: m > 0 ? air / m : null, apk: fp > 0 ? 1000 * air / fp : null};
}
// A loom row's first cell: over a period with the days it ran that quality under the number (and its quality, for Group by quality)
const perLink = (x) => { const a = loomLink(x.loom, x.date, null, null, {beside: true});   // its rows have a Quality column
  if (!x.per) return a; a.dataset.gq = `${x.hg} · ${x.width}`; return el('span', {}, a, el('div', {class: 'note', style: x.bp ? 'white-space:normal;width:150px' : 'white-space:nowrap', text: x.bp ? bpRan(x) : perDaysTxt(x.n, x.of)})); };
const perDaysTxt = (n, of) => `${n} of ${of} day${of === 1 ? '' : 's'}`;
// A loom row's name on a chart: over a period with the days it ran that quality ("12 · 5/7 · Rangila Twill 54 · 190"; on a phone without
// the width, so the quality still shows), and the room its name takes (px)
// WD1: a label too long for its column cuts the quality in the middle, so the name keeps its end
const loomLabFit = (x, narrow, n) => { if (x.bp && !narrow) { const e = ` · ${beamSince(x.bp).replace(/on (?:it )?since before/, 'before')}`, pre = `${x.loom} · `; return pre + clipMid(x.hg, Math.max(5, n - pre.length - e.length)) + e; } const t = loomLab(x, narrow); if (t.length <= n || !narrow) return clip(t, n); const pre = t.slice(0, t.lastIndexOf(String(x.hg))); return pre + clipMid(x.hg, Math.max(5, n - pre.length)); };   // MB9: the name starts where it starts, not a width's length from the end ("9 · CeramiCe… Satin")
const loomLab = (x, narrow) => x.bp ? (narrow ? `${x.loom} · ${x.bp.days.length} d · ${x.hg}` : `${x.loom} · ${x.hg} · ${beamSince(x.bp)}`) : x.per ? `${x.loom} · ${x.n}/${x.of} · ${x.hg}${narrow ? '' : ` · ${x.width}`}` : `${x.loom} · ${x.hg} · ${x.width}`;
const labL = (rows, narrow) => { if (!narrow && rows.length && !rows[0].label && (rows[0].x || rows[0]).bp) return 330; const r = rows[0], per = r && !r.label && (r.x || r).per; return narrow ? (per ? 146 : 122) : per ? 236 : 210; };
function lPerBar(g, all, o = {}) {
  const cur = lPer(g, o.lw), B = cur === 'beam' ? (o.P && o.P.beam) || perBeams() : null, P = B ? B.days : o.P ? o.P.days : lDays(g, all);
  const b = (v, t, sh) => el('button', {type: 'button', 'aria-pressed': cur === v ? 'true' : 'false', 'aria-label': t, onclick: (e) => { if (v === 'beam' && LPG[g] !== 'beam') LPG[g + ':was'] = lPer(g); LPG[g] = v; lsSet('w2-loom-periods', LPG); if (LPER_ALL[g]) render(); else redrawCard(e.currentTarget); }},   // K chain R3: the card alone
    el('span', {class: 'lgl', text: t}), el('span', {class: 'sml', text: sh || t}));
  return el('div', {class: 'toolbar perbar stickper'}, g === 'act' && cMon() ? pmPerCtl(g) : el('div', {class: o.lw && LPER_BEAM[g] ? 'seg seg7' : 'seg', role: 'group', 'aria-label': o.label || 'Period'}, LPER_DAY[g] ? b('1', 'Last day', 'Day') : null, b('7', '7 days', '7d'), b('14', '14 days', '14d'), b('30', '30 days', '30d'), b('mtd', 'Month to date', 'MTD'), o.lw && LPER_BEAM[g] ? b('beam', 'Since beam changeover', 'Beam') : null, b('range', 'Dates')),
    cur === 'range' && !(g === 'act' && cMon()) ? rngCtl(all, render) : null, B ? el('span', {class: 'note', text: B.span + (o.beamAlso ? ` · ${o.beamAlso}` : '')}) : P.length ? el('span', {class: 'note', text: P.length === 1 ? `${dfmt(P[0])} · 1 day` : `${dfmt(P[0])} – ${dfmt(P[P.length - 1])} · ${P.length} days`}, o.also ? ` · ${o.also}` : null, shutTxt(P) ? ` · ${shutTxt(P)}` : null) : null);
}
// K4 (K chain R1, audit B2): the words for a day with no main pressure reading (pressRead in calc.js turns a 0 into a gap)
const pNoRead = (d) => `No main pressure reading on ${dfmt(d)}: every loom's main pressure is 0 or blank in the day's loom files, so there is no floor pressure for the day. Next: ${typeof isPlant === 'function' && isPlant() ? 'tell the owner the loom files have no pressure for the day' : 'check the day\'s loom files in Files per day, on Data health'}, or pick another day with the date chip.`;
// a few looms with no reading among others: named, and left out of the floor and every pressure figure
function pNoReadNote(looms, P) {
  if (!looms.length) return el('p', {class: 'empty', text: pNoRead(D.latest)});
  const n = (P.noread || []).length; if (!n) return null;
  return el('p', {class: 'note', text: `${n} loom${n === 1 ? '' : 's'} ran with no main pressure reading (0 or blank) on ${dfmt(D.latest)}: loom${n === 1 ? '' : 's'} ${P.noread.slice(0, 8).join(', ')}${n > 8 ? ` and ${n - 8} more` : ''}, left out of the floor and every figure here. Next: check ${n === 1 ? 'that loom\'s' : 'their'} pressure readings in the day's loom files.`});
}
// #35 Floor by day as lines: the floor (the day's highest main pressure) and each shift's highest, with today's floor after
// the work as a dashed reference. Main pressure has no period average (section 5). A day with no figure is a gap.
function floorDayChart(F, floorNew) {
  if (F.length < 2) return el('p', {class: 'note', text: `${F.length ? 'One day' : 'No day'} in this period: pick a longer period to see a line.`});
  const v = (f, k) => ok(f[k]) && f[k] > 0 ? f[k] : null;
  return lineChart({id: 'pfloor', dates: F.map((f) => f.date), aria: 'Floor pressure by day: the floor and each shift\'s highest main pressure, kgf/cm²', fmt: f2, breaks: true,
    refs: ok(floorNew) ? [{v: floorNew, label: `After the work ${f2(floorNew)}`}] : [],
    series: [{key: 'f', name: 'Floor', vals: F.map((f) => v(f, 'floor')), color: CC[0]}, {key: 'a', name: 'Shift A', vals: F.map((f) => v(f, 'A')), color: CC[1]}, {key: 'b', name: 'Shift B', vals: F.map((f) => v(f, 'B')), color: CC[2]}]});
}
const saving = (fNow, fNew) => pressFrac(fNow, fNew, POWER_PCT);
const pLoomsNote = () => el('p', {class: 'note', text: (npNoRs() ? 'Energy saved' : 'Energy saved and Worth') + ': what the highest main pressure drops by, if the compressor is turned down by the same amount.'});
// Why the Pressure tab's Worth columns show "—", with the next step (null when nothing is missing)
function pGapNote() {
  const own = typeof fxIsOwner === 'function' && fxIsOwner();
  if (!npNoRs() && !compDay(D.latest)) return el('p', {class: 'note', text: `Worth shows "—" until the day's Power (Compressor) reading is in the costing: ${own ? 'see Files per day on Data health' : 'tell the owner'}.`});
  return null;
}
// CQ4 (plan section 10): the line pressure the looms saw in the day's last shift with a reading (calc.js linePress), and its last move. Before the data
// holds each shift's rows: the day's highest, as "at least".
function linePressDay(date) {
  const S = linePress(D), T = S.shifts.filter((x) => x.day === date), x = T.filter((y) => !y.none).at(-1) || null;
  if (x) return {v: x.top, pinned: x.pinned, x};
  if (T.length) return {v: null, none: true};
  const f = ((D.pressure || {}).floor || []).find((y) => y.date === date); return f && f.floor > 0 ? {v: f.floor, pinned: false, x: null} : {v: null, none: !!f};
}
function linePressTile() {
  const p = linePressDay(D.latest), M = lineMoves(linePress(D)).filter((m) => m.at.day >= addDays(D.latest, -29)).at(-1), x = p.x;
  const note = !ok(p.v) ? `no main pressure reading on ${dfmt(D.latest)}. Next: ${tcNext()}.`
    : (x ? `shift ${x.sh}: ${x.near} loom${x.near === 1 ? '' : 's'} within ${LP.near} of the highest${p.pinned ? `, ${LP.n} or more for ${LP.hold} shifts, so this is what the line gives` : ', too few to say what the line gives'}` : 'the highest of any loom; what the line gives is told once each shift\'s rows are in (the next daily run)')
      + (M ? ` · last move ${dfmt(M.at.day)}: see Floor by day` : '');
  if (typeof wkPut === 'function') wkPut('G2', x ? {date: dfmt(x.day), sh: x.sh, top: x.top, near: x.near, pinned: p.pinned} : null);
  return el('div', {}, el('div', {class: 'kpi'}, el('div', {class: 'label', text: 'Line pressure seen by the looms'}), el('div', {class: 'big'}, ok(p.v) && !p.pinned ? el('small', {text: 'at least '}) : null, ok(p.v) ? f2(p.v) : '—', ok(p.v) ? el('small', {text: 'kgf/cm²'}) : null), el('div', {class: 'note', text: note})));
}
// Its cell and its moves on Floor by day
function lineCell(date) { const p = linePressDay(date), t = !ok(p.v) ? 'no reading' : p.x ? `${p.pinned ? '' : 'at least '}${f2(p.v)} · ${p.x.near} loom${p.x.near === 1 ? '' : 's'}` : `at least ${f2(p.v)}`; return el('span', {style: 'white-space:nowrap', text: t}); }
function pressLooms() {
  // every loom that ran ≥min_run_min (60) minutes in a shift on the latest day, both widths (one compressor)
  return (D.pressure.looms || []).map((l) => {
    const b = bench(l.width, l.hg) || {};
    const bm = ok(b.main_max) ? b.main_max : (ok(b.main) ? b.main : null);
    const best = pBest(l.width, l.hg);
    // Round A2 (Divyam, 24 Nov 2026): no pressure target on this tab (the switch is Benchmark / Best); tg stays empty
    return {...l, bm, best, tg: null, ref: refOf(PMODE === 'tgt' ? 'best' : PMODE, bm, best, null)};
  });
}
// Reference for the "if every loom ran at…" figures: benchmark, best loom-day or target (falling back to the benchmark where unset).
function refOf(mode, bm, best, tg) { return mode === 'tgt' ? (ok(tg) ? tg : bm) : mode === 'best' ? (ok(best) ? best : bm) : bm; }
const REF_NOTE = {bm: 'Head group benchmark', best: 'Best loom-day where there is one, benchmark otherwise', tgt: 'Target where you set one, benchmark otherwise'};
function modeSeg(cur, set, nT, label, short, noT) {   // noT (Round A2, Pressure): Benchmark and Best only
  const b = (v, text) => el('button', {type: 'button', 'aria-pressed': cur === v ? 'true' : 'false', text, onclick: () => { set(v); render(); }});
  return el('div', {class: 'seg', role: 'group', 'aria-label': label}, b('bm', short ? 'Benchmark' : 'Bring looms to benchmark'), b('best', short ? 'Best' : 'To best'), noT ? null : b('tgt', `${short ? 'Target' : 'To target'} (${nT} set)`));
}
// Best marker in the bar charts: a filled circle (benchmark is a tick, target a hollow diamond).
function bestDot(svg, cx, cy) { svg.append(svgEl('circle', {cx, cy, r: 5.5, fill: css('--good'), stroke: css('--panel'), 'stroke-width': 1.5})); }
const lowered = (l) => ok(l.ref) ? Math.min(l.main, l.ref) : l.main;
// Drawn at the width it is shown at (fitCharts redraws it), with a narrower label column on a phone.
function pressureChart(rows, floorNow, floorNew, Wd0) {
  const Wd = Math.max(300, Wd0 || estW()), narrow = Wd < 520, rowH = 24, m = {l: labL(rows, narrow), r: narrow ? 44 : 60, t: 34, b: 40};
  const H = m.t + m.b + rows.length * rowH;
  const xmax = Math.ceil(Math.max(5, ...rows.map((r) => Math.max(r.main, r.bm || 0, r.best || 0, r.tg || 0))) * 2) / 2 + 0.25;
  const x = (v) => m.l + (Wd - m.l - m.r) * v / xmax;
  const svg = svgEl('svg', {viewBox: `0 0 ${Wd} ${H}`, width: Wd, height: H, style: 'display:block;max-width:none', role: 'img', 'aria-label': 'Main pressure per loom: current against benchmark, best and target'});
  svg.__w = Wd; svg.__min = 300; svg.__redraw = (w) => pressureChart(rows, floorNow, floorNew, w);
  const lchars = Math.floor((m.l - 14) / 6.6);
  const muted = css('--muted'), line = css('--line'), ink = css('--barline'), bar = css('--bar'), bad = css('--bad');
  for (let v = 0; v <= xmax + 1e-9; v += 0.5) {
    svg.append(svgEl('line', {x1: x(v), x2: x(v), y1: m.t - 6, y2: H - m.b, stroke: line}));
    if (Math.abs(v - Math.round(v)) < 1e-9) { const t = svgEl('text', {x: x(v), y: H - m.b + 16, 'text-anchor': 'middle', 'font-size': 11.5, fill: muted}); t.textContent = v.toFixed(0); svg.append(t); }
  }
  const ax = svgEl('text', {x: m.l + (Wd - m.l - m.r) / 2, y: H - 6, 'text-anchor': 'middle', 'font-size': 12, fill: muted}); ax.textContent = rows.length && rows[0].per ? (narrow ? 'Main pressure, kgf/cm², days\' highest' : 'Main nozzle pressure, kgf/cm² (each day\'s highest, averaged over the run minutes)') : narrow ? 'Main pressure, kgf/cm², day max' : 'Main nozzle pressure, kgf/cm² (highest the loom ran at in the day)'; svg.append(ax);
  rows.forEach((r, i) => {
    const y = m.t + i * rowH;
    // a row is a loom or, with r.label / r.open / r.tip, a head group (12 Nov 2026)
    const lt = svgEl('text', {x: m.l - 10, y: y + 15, 'text-anchor': 'end', 'font-size': 12, fill: ink, class: 'lkt', 'data-loom': r.label ? null : r.loom}); lt.textContent = r.label ? clip(r.label, lchars) : loomLabFit(r, narrow, lchars); lt.addEventListener('click', r.open || (() => openLoom(r.loom, D.latest))); tip(lt, r.tip || `Loom ${r.loom} · ${r.hg} · ${r.width} cm`); svg.append(lt);
    svg.append(svgEl('rect', {x: x(0), y: y + 5, width: Math.max(1, x(r.main) - x(0)), height: 13, rx: 2, fill: bar}));
    if (ok(r.bm)) svg.append(svgEl('rect', {x: x(r.bm) - 1.5, y: y + 1, width: 3, height: 21, fill: ink}));
    if (ok(r.best)) bestDot(svg, x(r.best), y + 11.5);
    if (ok(r.tg)) { const cx = x(r.tg), cy = y + 11.5; svg.append(svgEl('path', {d: `M${cx} ${cy - 7}L${cx + 7} ${cy}L${cx} ${cy + 7}L${cx - 7} ${cy}Z`, fill: css('--panel'), stroke: ink, 'stroke-width': 2})); }
    const vt = svgEl('text', {x: x(Math.max(r.main, r.bm || 0, r.best || 0, r.tg || 0)) + 10, y: y + 15, 'font-size': 11.5, fill: ink, 'font-family': 'IBM Plex Mono, monospace'}); vt.textContent = r.main.toFixed(2); svg.append(vt);
  });
  const vline = (v, label, dash, color, row) => {
    if (!ok(v)) return;
    svg.append(svgEl('line', {x1: x(v), x2: x(v), y1: m.t - 6, y2: H - m.b, stroke: color, 'stroke-width': 1.6, 'stroke-dasharray': dash}));
    const t = svgEl('text', {x: x(v), y: row, 'text-anchor': v > xmax * 0.75 ? 'end' : 'start', 'font-size': 11.5, 'font-weight': 600, fill: color}); t.textContent = label; svg.append(t);
  };
  vline(floorNow, ` Floor now ${f2(floorNow)} `, '2 3', bad, 12);
  if (ok(floorNew) && floorNew < floorNow - 1e-9) vline(floorNew, ` Floor after the work ${f2(floorNew)} `, '7 4', ink, 26);
  return svg;
}
function legendShape(kind) {
  const s = svgEl('svg', {width: 22, height: 14, viewBox: '0 0 22 14', 'aria-hidden': 'true'});
  const ink = css('--barline');
  if (kind === 'bar') s.append(svgEl('rect', {x: 1, y: 3, width: 20, height: 8, rx: 2, fill: css('--bar')}));
  if (kind === 'tick') s.append(svgEl('rect', {x: 9.5, y: 0, width: 3, height: 14, fill: ink}));
  if (kind === 'circle') s.append(svgEl('circle', {cx: 11, cy: 7, r: 5.5, fill: css('--good'), stroke: css('--panel'), 'stroke-width': 1.5}));
  if (kind === 'diamond') s.append(svgEl('path', {d: 'M11 1L17 7L11 13L5 7Z', fill: css('--panel'), stroke: ink, 'stroke-width': 2}));
  if (kind === 'dash') s.append(svgEl('line', {x1: 11, x2: 11, y1: 0, y2: 14, stroke: ink, 'stroke-width': 1.6, 'stroke-dasharray': '7 4'}));
  if (kind === 'dot') s.append(svgEl('line', {x1: 11, x2: 11, y1: 0, y2: 14, stroke: css('--bad'), 'stroke-width': 1.6, 'stroke-dasharray': '2 3'}));
  return s;
}
// Width switch for the two by-loom cards on the Pressure tab. It only picks which looms are listed; the floor, the savings
// and every other card on the page always cover all 72 looms.
function pressWidthSeg() {
  const b = (v, t) => el('button', {type: 'button', 'aria-pressed': PW === v ? 'true' : 'false', text: t, onclick: () => { PW = v; vcSet('w2-press-width', v); render(); }});
  return el('div', {class: 'seg', role: 'group', 'aria-label': 'Looms shown by width'}, b('190', '190'), b('280', '280'), b('all', 'All'));
}
function pagePressure() {
  const s = el('section', {class: 'page', id: 'pressure'}), C = pressCards();
  // Round A2 (Divyam, 24 Nov 2026): no lead note; no pressure target (Benchmark / Best); the reference and what it is worth in one card
  s.append(el('div', {}, el('h2', {text: `Main pressure, all 72 looms, ${dfmt(D.latest)}`})), C.wif(), C.ladder(), C.vs(), C.cmp(), C.trend(), el('div', {class: 'split'}, C.byday(), C.hold()));
  return s;
}
// The tab's cards, each a function that draws it (MB9: Floor draws them one by one, under All analysis on Air)
function pressCards() {
  const C = {}, P = D.pressure; const fl = (P.floor || []).slice(-1)[0];
  const looms = pressLooms();
  const floorNow = looms.length ? Math.max(...looms.map((l) => l.main)) : null;
  const floorNew = looms.length ? Math.max(...looms.map(lowered)) : null;
  const holders = looms.filter((l) => Math.abs(lowered(l) - floorNew) < 1e-9);
  const why = (l) => !ok(l.ref) ? 'has no benchmark yet' : l.main <= l.ref + 1e-9 ? 'is already at or below its reference' : 'is at its reference';
  const holdNote = holders.length ? 'Held by ' + holders.slice(0, 3).map((l) => `loom ${l.loom} (${l.hg}), which ${why(l)}`).join('; ') + (holders.length > 3 ? ` and ${holders.length - 3} more` : '') : '';
  if (PMODE === 'tgt') PMODE = 'best';
  const mode = modeSeg(PMODE, (v) => { PMODE = v; vcSet('w2-press-ref', v); }, 0, 'Reference pressure', false, true);
  if (typeof wkPut === 'function') {   // Round J: the four tiles, for their Working
    { const l0 = fl ? fl.loom : (looms.find((l) => l.main === floorNow) || {}).loom; wkPut('G1:now', looms.length ? {floor: floorNow, loom: l0, q: loomQTxt(l0)} : null); }
    wkPut('G1:after', looms.length ? {floor: floorNew, held: holders.length ? holders[0].loom : null, hq: holders.length ? loomQTxt(holders[0].loom) : ''} : null);
    wkPut('G3', looms.length ? {now: floorNow, after: floorNew, rule: POWER_PCT} : null);
  }
  const worth = pressWorth(looms.length ? saving(floorNow, floorNew) : null);
  const kp = (label, big, unit, note) => el('div', {}, el('div', {class: 'kpi'}, el('div', {class: 'label', text: label}), el('div', {class: 'big'}, ...big, el('small', {text: unit})), note ? el('div', {class: 'note', text: note}) : null));
  const sumBox = el('div', {class: 'kpis'},
    kp('Floor now', [f2(floorNow)], 'kgf/cm²', fl && fl.loom ? `loom ${fl.loom}, ${fl.hg}` : ''),
    kp('Floor after the work', [f2(floorNew)], 'kgf/cm²', holdNote),
    linePressTile(),
    ...worth.tiles);
  C.wif = () => card('If every loom ran at its reference pressure', (PMODE === 'bm' ? 'Head group benchmark (10th percentile)' : REF_NOTE.best) + ' · what lowering the pressure ' + (npNoRs() ? 'saves' : 'is worth'), el('div', {class: 'toolbar'}, mode), pNoReadNote(looms, P), sumBox, worth.gap, pressFitLink());
  C.ladder = () => floorLadderCard(looms, floorNew);

  // chart: current vs benchmark and target, looms sorted by current pressure
  const inPW = (w) => PW === 'all' || String(w) === PW, pwNote = PW === 'all' ? '' : ` · ${PW} cm only, floor lines still cover all ${looms.length}`;
  const sorted0 = looms.filter((l) => inPW(l.width)).sort((a, b) => b.main - a.main || a.loom - b.loom);
  // BM2: Current vs benchmark and best has its own period; over a period a row is a loom × quality at each day's highest main pressure
  // averaged over the run minutes of the days with a reading (0 is no reading), and the floor lines, a day's own, are not drawn
  const sorted = hgfKeep(sorted0);   // Round L1: the head group filter on the loom rows (the floor lines still cover every loom)
  // 12 Nov 2026: Head-group-wise = each head group's highest main pressure now against its benchmark, best and target
  const phg = bv('pressure') === 'hg';
  const pPer = (P) => perRows(P, inPW).map((x) => { const b = bench(x.width, x.hg) || {}, bm = ok(b.main_max) ? b.main_max : (ok(b.main) ? b.main : null), best = pBest(x.width, x.hg);
    return {...x, n: x.main_n, bm, best, tg: null, ref: refOf(PMODE, bm, best, null), tip: ok(x.main) ? `Loom ${x.loom} · ${x.hg} · ${x.width} cm · ${x.bp ? `${beamSince(x.bp)}, ${x.main_n} with a reading` : `${perDaysTxt(x.main_n, P.n)} with a reading`}` : null}; });
  const pHg = (rows0) => { const by = new Map(); for (const l of rows0) { const k = key(l.width, l.hg); if (!by.has(k)) by.set(k, []); by.get(k).push(l); }
    return [...by.values()].map((L) => { const l0 = L.reduce((a, b) => b.main > a.main ? b : a); return {...l0, label: `${l0.hg} · ${l0.width}`, open: () => openHg(l0.hg, l0.width, D.latest), tip: `${l0.hg}, ${l0.width} cm: highest ${f2(l0.main)} kgf/cm² on loom ${l0.loom} · ${L.length} loom${L.length === 1 ? '' : 's'}`}; })
      .sort((a, b) => b.main - a.main || a.label.localeCompare(b.label)); };
  C.vs = () => cardFn(() => {   // 18 Nov 2026: the basis ranks every loom, the first 25 are drawn; K chain R3: Show all (and BM2: its period) redraws this card alone
    const P1 = perOf('presscmp', !phg, inPW), per = P1.one ? null : pPer(P1), pr = per ? per.filter((x) => ok(x.main)).sort((a, b) => b.main - a.main || a.loom - b.loom) : null, none = per ? per.filter((x) => !ok(x.main)) : [];
    const base = pr || sorted0, shown = pr ? hgfKeep(pr) : sorted, pRows = phg ? pHg(base) : shown, pLim = phg || PALL ? 0 : 25, lw = pr ? 'loom rows' : 'looms';
    return card(`Current vs benchmark and best, ${phg ? 'by head group' : 'by loom'}`, (phg ? `${pRows.length} head groups` : PALL || shown.length <= 25 ? `All ${shown.length} ${lw}` : `First 25 of ${shown.length} ${lw}`) + ' in the Sorting basis order' + (pr ? ` · ${P1.span}${PW === 'all' ? '' : ` · ${PW} cm only`}` : pwNote),
      el('div', {class: 'toolbar'}, bvSeg('pressure'), pressWidthSeg(), hgfBar(pr || looms, {hgView: phg})), lPerBar('presscmp', P1.all, {P: P1, lw: !phg}),
      !pr && !looms.length ? el('p', {class: 'empty', text: pNoRead(D.latest)}) : !phg && !pRows.length && hgf() ? perHgfEmpty(P1) : pr && !pr.length ? el('p', {class: 'empty', text: `No loom has a main pressure reading on ${P1.span}${PW === 'all' ? '' : ` on ${PW} cm`}. Next: pick another period, or check those days' loom files.`})
        : sortableChart('pressure', pRows, [{v: 'name', label: phg ? 'Head group' : 'Loom', get: (r) => r.label || r.loom}, {v: 'now', label: pr ? 'Period average' : 'Now', get: (r) => r.main}, {v: 'ref', label: 'Reference', get: (r) => ok(r.ref) ? r.ref : null}, {v: 'gap', label: 'Excess', sub: 'over reference', get: (r) => ok(r.ref) ? r.main - r.ref : null}, ...bpBasis(pRows)],
          (R) => el('div', {class: 'tablebox'}, pressureChart(pLim ? R.slice(0, pLim) : R, pr ? null : floorNow, pr ? null : floorNew)), {b: 'gap', d: 'd'}),
      el('div', {class: 'legend'}, el('span', {class: 'lg'}, legendShape('bar'), 'Current'), el('span', {class: 'lg'}, legendShape('tick'), 'Benchmark'),
        el('span', {class: 'lg'}, legendShape('circle'), 'Best'), pr ? null : el('span', {class: 'lg'}, legendShape('dot'), 'Floor now'), pr ? null : el('span', {class: 'lg'}, legendShape('dash'), 'Floor after the work')),
      phg || shown.length <= 25 ? null : el('button', {class: 'link', type: 'button', text: PALL ? 'Show the first 25' : `Show all ${shown.length} ${lw}`, onclick: (e) => { PALL = !PALL; redrawCard(e.currentTarget); }}),
      pr ? perRowsNote(P1, {none, what: 'No main pressure reading', add: ' Current is each day\'s highest main pressure averaged over the run minutes; days with no reading are left out. The floor lines belong to one day, so they show on Last day only.'}) : null, P1.beam ? perBeamNote(P1.beam, (l) => inPW(((D.machine || {})[l] || {}).width)) : null); });

  // loom-wise / quality-wise comparison
  C.cmp = () => {
  const view = el('div', {class: 'seg', role: 'group', 'aria-label': 'View'},
    el('button', {type: 'button', 'aria-pressed': PVIEW === 'loom' ? 'true' : 'false', text: 'Loom-wise', onclick: () => { PVIEW = 'loom'; vcSet('w2-press-view', 'loom'); render(); }}),
    el('button', {type: 'button', 'aria-pressed': PVIEW === 'quality' ? 'true' : 'false', text: 'Quality-wise', onclick: () => { PVIEW = 'quality'; vcSet('w2-press-view', 'quality'); render(); }}));
  let body;
  if (PVIEW === 'loom') {
    const pxMax = gapMax(sorted.map((l) => ok(l.ref) ? l.main - l.ref : null));   // Round C3 (audit #43): signed
    body = table(['Loom', 'Head group', ['Now', 'kgf/cm²'], ['Reference', `kgf/cm², ${REF_NAME[PMODE]}`], ['Excess', 'kgf/cm² over reference'], 'Status'],
      sorted.map((l) => {
        const ex = ok(l.ref) ? l.main - l.ref : null;
        return [loomLink(l.loom, D.latest, null, null, {beside: true}), el('span', {}, hgLink(l.hg, l.width, D.latest), el('div', {class: 'note', text: `${l.width} cm ${l.type}`})), f2(l.main), refCell(PMODE, l.bm, l.best, l.tg, f2, () => bmBtn(f2(l.bm), l.width, l.hg, pkey(bench(l.width, l.hg))), () => bmBtn(f2(l.best), l.width, l.hg, pkey(bench(l.width, l.hg)), {kind: 'best'})), ok(ex) ? gapCell((ex > 0 ? '+' : '') + f2(ex), ex, pxMax, {tone: ex > LIM('pressure_tol_kgf') ? 'bad' : ex < -LIM('pressure_tol_kgf') ? 'good' : null}) : '—',
          Math.abs(l.main - floorNow) < 1e-9 ? el('span', {class: 'pill bad', text: 'sets floor'}) : ok(ex) && ex > LIM('pressure_tol_kgf') ? el('span', {class: 'pill warn', text: 'above reference'}) : ''];
      }), [2, 3, 4]);
  } else {
    const by = new Map();
    for (const l of looms) { const k = key(l.width, l.hg); if (!by.has(k)) by.set(k, []); by.get(k).push(l); }
    const rows = [...by.values()].filter((L) => inPW(L[0].width)).map((L) => {
      const l0 = L[0]; const hi = Math.max(...L.map((l) => l.main)); const avg = L.reduce((a, l) => a + l.main, 0) / L.length;
      const k = key(l0.width, l0.hg);
      const only = Math.max(...looms.map((l) => key(l.width, l.hg) === k ? lowered(l) : l.main));
      const r1 = saving(floorNow, only);
      return {l0, L, hi, avg, only, r1};
    }).sort((a, b) => b.hi - a.hi);
    if (typeof wkPut === 'function') wkPut('G5', rows[0] ? {hg: rows[0].l0.hg, floor: rows[0].only} : null);   // Round J
    body = table(['Head group', ['Looms', 'ran'], ['Highest now', 'kgf/cm²'], ['Average now', 'kgf/cm²'], ['Reference', `kgf/cm², ${REF_NAME[PMODE]}`], ['Floor if only this quality is fixed', 'kgf/cm²'], ['Energy saved', '% of compressor, from the looms'], ...(npNoRs() ? [] : [['Worth', '₹ a day · paise per pick, from the looms']])],
      rows.map((r) => [el('span', {}, hgLink(r.l0.hg, r.l0.width, D.latest), el('div', {class: 'note', text: r.l0.width + ' cm'})), r.L.length, f2(r.hi), f2(r.avg), refCell(PMODE, r.l0.bm, r.l0.best, r.l0.tg, f2, () => bmBtn(f2(r.l0.bm), r.l0.width, r.l0.hg, pkey(bench(r.l0.width, r.l0.hg))), () => bmBtn(f2(r.l0.best), r.l0.width, r.l0.hg, pkey(bench(r.l0.width, r.l0.hg)), {kind: 'best'})),
        r.only < floorNow - 1e-9 ? el('b', {text: f2(r.only)}) : f2(r.only), !ok(r.r1) ? '—' : r.r1 > 0 ? f1(r.r1 * 100) : '0', ...(npNoRs() ? [] : [!ok(r.r1) ? '—' : r.r1 > 0 ? moneyOne(r.r1) : '0'])]), [1, 2, 3, 4, 5, 6, 7]);
  }
  return card('Reference vs running pressure', (PVIEW === 'quality' ? 'The floor only drops when every quality at the top comes down, so most single-quality rows show no saving on their own.' : 'Highest pressure each loom ran at in the day') + pwNote,
    el('div', {class: 'toolbar'}, view, pressWidthSeg(), modeSeg(PMODE, (v) => { PMODE = v; vcSet('w2-press-ref', v); }, 0, 'Reference pressure', true, true), hgfBar(looms, {hgView: PVIEW === 'quality' && 'Quality-wise'})), PVIEW === 'loom' && !sorted.length && hgf() ? hgfEmpty() : body, PVIEW === 'quality' ? pLoomsNote() : null, PVIEW === 'quality' ? pGapNote() : null);
  };

  const ps = looms.slice().sort((a, b) => b.main - a.main || a.loom - b.loom)[0];
  C.trend = () => cardFn(() => trendCard('pressure', ps ? (PVIEW === 'loom' ? {kind: 'loom', loom: ps.loom} : {kind: 'hg', w: String(ps.width), hg: ps.hg}) : null));   // K chain R3: its period and line boxes redraw this card alone
  C.byday = () => cardFn(() => { const all = (P.floor || []).map((f) => f.date).sort(), inP = new Set(lDays('pfloor', all))   /* K chain R3: its period redraws it alone */, F = (P.floor || []).filter((f) => inP.has(f.date)).sort((a, b) => a.date.localeCompare(b.date)), mv = lineMoves(linePress(D)).filter((m) => inP.has(m.at.day));
      return card('Floor by day', 'Highest main pressure per day and shift, kgf/cm²', lPerBar('pfloor', all), floorDayChart(F, floorNew),
        el('p', {class: 'note', text: `The floor is the day's highest main pressure on any loom, the compressor has to reach it; Shift A and Shift B are each shift's highest. The dashed line is today's floor after the work (each loom at its ${REF_NAME[PMODE]}, as in If every loom ran at its reference pressure): a day above it had a loom running higher than its reference needs. Point at or tap a day for its figures. Next: see which loom set it in the table.`}),
        table(['Date', ['Floor', 'kgf/cm²'], ['Shift A', 'kgf/cm²'], ['Shift B', 'kgf/cm²'], ['The line gives', 'kgf/cm² · looms near the highest'], 'Set by'], F.slice().reverse().map((f) => [dfmt(f.date), f2(f.floor), f2(f.A), f2(f.B), lineCell(f.date), f.loom ? el('span', {style: 'display:inline-block;min-width:130px'}, loomLink(f.loom, f.date, 'Loom ' + f.loom, null, {beside: true}), ' · ', hgLink(f.hg, (D.machine[f.loom] || {}).width, f.date)) : 'no reading']), [1, 2, 3, 4]),
        el('p', {class: 'note', text: `The line gives: the highest pressure any loom saw in the day's last shift. With ${LP.n} looms or more within ${LP.near} of it for ${LP.hold} shifts running it is what the line gives; with fewer the line gives at least that.${mv.length ? ` Moves in these days: ${mv.map((m) => lineMoveTxt(m, erSer())).join(' ')}` : linePress(D).ok ? ' No move to a new level in these days.' : ''}`})); });   // K4: a day with no reading names no loom
  C.hold = () => card('Head groups holding the floor up', 'At the top on at least half of the last 14 days. Drop decisions are yours.',
      (P.setters || []).length ? table(['Head group', 'Days at top', ['Floor → without it', 'kgf/cm²'], ['Saving', '% of compressor, from the looms'], ...(npNoRs() ? [] : [['Worth', '₹ a day · paise per pick, from the looms']]), ['Share of picks', '%'], 'Recommendation'],
        P.setters.map((x) => [el('span', {}, hgLink(x.hg, null, D.latest), el('div', {class: 'note'}, 'Looms ', (x.looms || []).flatMap((l, i) => [i ? ', ' : '', loomLink(l.loom, D.latest, null, null, {beside: true})]))), `${x.days}/${x.of}`, `${f2(x.floor)} → ${f2(x.without)}`, setPct(x), ...(npNoRs() ? [] : [setRs(x)]), f1(x.share),
          el('div', {}, el('span', {class: 'pill warn', text: x.rec}), el('p', {class: 'why', text: x.why}))]), npNoRs() ? [3, 4] : [3, 4, 5])
        : el('div', {class: 'empty', text: 'None yet: no head group was at the top on half of the last 14 days. Next: nothing to do.'}), (P.setters || []).length ? pLoomsNote() : null, (P.setters || []).length ? pGapNote() : null);
  return C;
}

// The floor ladder: the loom setting the floor is brought down to its reference, then the next one, five times over,
// showing how far the floor (the highest main pressure) drops at each step. Uses the reference switched above.
function floorLadderCard(looms, floorNew) {
  const F = floorLadder(looms.map((l) => ({loom: l.loom, hg: l.hg, width: l.width, main: l.main, ref: l.ref})), 5);
  if (typeof wkPut === 'function') { const st = F.steps && F.steps[0]; wkPut('G4', st ? {loom: st.loom, q: loomQTxt(st.loom), from: st.from, to: st.to, before: st.before, floor: st.floor, drop: st.drop} : null); }   // Round J
  if (!ok(F.now)) return card('Floor ladder', null, el('div', {class: 'empty', text: pNoRead(D.latest)}));   // K4
  const items = [{label: 'Now', v: F.now, total: true, tip: `Floor now ${f2(F.now)} kgf/cm²`},
    ...F.steps.map((st, i) => ({label: `${i + 1}. Loom ${st.loom}`, q: st.hg, v: -st.drop, tip: `Step ${i + 1}: loom ${st.loom} (${st.hg}) from ${f2(st.from)} to ${f2(st.to)}; floor ${f2(st.before)} → ${f2(st.floor)}`})),
    {label: F.steps.length ? `After ${F.steps.length}` : 'Now', v: F.after, total: true, tip: `Floor after ${F.steps.length} step${F.steps.length === 1 ? '' : 's'}: ${f2(F.after)} kgf/cm²`}];
  const why = F.held ? `Loom ${F.held.loom} (${F.held.hg}) holds the floor at ${f2(F.held.main)}: it has ${F.held.why === 'no reference' ? 'no reference yet' : 'come down to its reference already, or runs below it'}.` : '';
  const rows = F.steps.map((st, i) => { const a = saving(F.now, st.floor);
    return [el('span', {}, `${i + 1}. `, loomLink(st.loom, D.latest, 'Loom ' + st.loom, null, {beside: true})), el('span', {}, hgLink(st.hg, st.width, D.latest), el('div', {class: 'note', text: st.width + ' cm'})), `${f2(st.from)} → ${f2(st.to)}`, f2(st.floor), st.drop > 1e-9 ? '−' + f2(st.drop) : '0', !ok(a) ? '—' : a > 0 ? f1(a * 100) : '0', ...(npNoRs() ? [] : [!ok(a) ? '—' : a > 0 ? moneyOne(a) : '0'])]; });
  return card('Floor ladder', `The ${F.steps.length || 'no'} loom${F.steps.length === 1 ? '' : 's'} to fix first, in order · ${PMODE === 'bm' ? 'to benchmark' : 'to best'} · kgf/cm²`,
    F.steps.length ? waterfall(items, 'Floor pressure after each loom is brought down to its reference', null, {unit: 'kgf/cm²', dec: 2}) : el('p', {class: 'empty', text: `${why || 'The floor cannot come down.'} Next: ${F.held && F.held.why === 'no reference' ? 'its reference comes once it has complete days of running' : 'nothing to do on pressure today'}.`}),
    F.steps.length ? el('div', {class: 'legend'}, el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--muted-2);opacity:.75'}), 'floor'), el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--good)'}), 'drop from fixing that loom')) : null,
    F.steps.length ? el('div', {class: 'nosort'}, table(['Step and loom', 'Head group', ['Loom pressure', 'now → reference'], ['Floor after', 'kgf/cm²'], ['Drop', 'kgf/cm²'], ['Energy saved so far', '% of compressor, from the looms'], ...(npNoRs() ? [] : [['Worth so far', '₹ a day · paise per pick, from the looms']])], rows, [2, 3, 4, 5, 6])) : null,   // steps build on each other: not sortable
    F.steps.length ? pLoomsNote() : null,
    F.steps.length ? pGapNote() : null,
    el('p', {class: 'note', text: `Each step brings the loom that sets the floor down to its reference and works the floor out again; a step that drops 0 means another loom sat at the same pressure. ${why} With every loom at its reference the floor would be ${f2(floorNew)}. The reference is the one picked in If every loom ran at its reference pressure.`}));
}

// ---------------------------------------------------------------- CFM
// Total air is the sum over looms, so every loom brought down to its reference cuts demand directly (no floor, unlike pressure).
// Reference CFM for a loom-day = head group benchmark air per 1,000 picks × that loom's RPM ÷ 1,000, or your target CFM in target mode.
function cfmRefs(x) {
  const b = bench(x.width, x.hg) || {}, t = tgt(x.width, x.hg) || {};
  const bm = x.hg !== 'Unassigned' ? cfmOf(b.apk, x.width, x.hg, x.rpm) : null;
  const tg = x.hg !== 'Unassigned' && ok(t.cfm) ? t.cfm : null;
  const best = x.hg !== 'Unassigned' ? cfmOf(bestVal(x.width, x.hg, 'apk'), x.width, x.hg, x.rpm) : null;
  const ref = refOf(CMODE, bm, best, tg);
  const after = ok(ref) ? Math.min(x.cfm, ref) : x.cfm;
  return {bm, best, tg, ref, after, ex: x.cfm - after};
}
// ---- BM2: the two comparison cards over a period (perOf('cfmcmp')): one row a loom × quality (perLoomRows) against today's benchmark, best
// and target at the row's own average RPM; excess air and worth add each day's own excess (each loom-day against its own reference),
// worth ÷ the period's days with a compressor reading. → {rows, C: {n, miss, fp}, none (rows with no CFM reading)}
function cfmPer(P) {
  const all = perRows(P), rate = new Map(), on = [];
  for (const d of P.days) { const c = compDay(d); if (c && c.exact) { rate.set(d, c.sRsFt3); on.push(d); } }
  const rows = all.filter((x) => ok(x.cfm)).map((x) => {
    const it = x.recs.filter((y) => y.cfm > 0).map((y) => { const e = cfmRefs(y).ex; return {date: y.date, q: e > 0.05 ? e * y.run : 0}; }), A = perAdd(it, (d) => rate.get(d), on.length);
    if (x.bp) {   // WD3: an amount is a day it ran the quality in the loom's own period (a cut day a half); its rupees over those with a compressor reading
      const R = x.recs.filter((y) => y.cfm > 0), K = [...new Set(R.map((y) => y.date))].filter((d) => rate.has(d)), cw = bpDays(x.bp, R, (y) => rate.has(y.date)), fp = K.reduce((a, d) => a + floorPicks(d) * bpWt(x.bp, d), 0);
      const o = {...x, n: x.cfm_n}; return {x: o, ...cfmRefs(x), exAir: A.q / bpDays(x.bp, R), rs: A.rs, rsDay: cw > 0 ? A.rs / cw : null, pp: cw > 0 && fp > 0 ? A.rs * 100 / fp : null, tip: `Loom ${x.loom} · ${x.hg} · ${x.width} cm · ${bpRan(o)}`};
    }
    return {x: {...x, n: x.cfm_n}, ...cfmRefs(x), exAir: A.q, rs: A.rs, rsDay: A.rs_day, tip: `Loom ${x.loom} · ${x.hg} · ${x.width} cm · ${perDaysTxt(x.cfm_n, P.n)}`};
  });
  return {rows, none: all.filter((x) => !ok(x.cfm)), C: {n: on.length, miss: P.days.filter((d) => !rate.has(d)), fp: on.reduce((a, d) => a + floorPicks(d), 0)}};
}
// The lines under a period card: what a row is, the references and what is left out, each gap with its next step
function perRowsNote(P, o) {
  const nx = typeof tcNext === 'function' ? tcNext() : 'see Files per day on Data health';
  return el('p', {class: 'note pernote', text: `${P.beam ? 'One row a loom and quality (a loom that ran two on its present beam has two rows)' : `Over ${P.span}: one row a loom and quality (a loom that ran two has two rows), with the days it ran it (3/${P.n} = 3 of the ${P.n} days)`}; loom-days under ${MIN_RUN()} minutes are left out. Benchmarks, best and targets are today's for every day${o.ref || ''}.${o.add || ''}${o.miss && o.miss.length ? ` No compressor reading on ${o.miss.map(dfmt).join(', ')}, so ${o.miss.length === 1 ? 'that day is' : 'those days are'} not in the rupees. Next: ${nx}.` : ''}${o.none && o.none.length ? ` ${o.what} for ${o.none.slice(0, 6).map((x) => `loom ${x.loom} (${x.hg})`).join(', ')}${o.none.length > 6 ? ` and ${o.none.length - 6} more` : ''}: not listed, never 0. Next: check those looms' readings in the days' loom files.` : ''}`});
}
function cfmDay(date) {
  // every loom-day record with run time (same base as the Actions tab's total CFM), current benchmarks
  const L = (D.loomdays || []).filter((x) => x.date === date && inW(x.width) && x.run > 0), A = npIs() ? L.filter((x) => x.cfm > 0) : L, off = new Set(L.map((x) => +x.loom)).size - new Set(A.map((x) => +x.loom)).size;   // off: looms that ran with no CFM reading (the new pages)
  let now = 0, after = 0;
  for (const x of A) { const r = cfmRefs(x); now += x.cfm * x.run; after += r.after * x.run; }
  const ran = new Set(L.map((x) => +x.loom)), G = new Set(pfOn([date]).map((x) => +x.loom).filter((l) => !ran.has(l)));   // MB2: ran by the costing file alone
  return A.length ? {now: now / 1440, after: after / 1440, air: now, n: ran.size + G.size, gone: G.size + off, cpk: cPicks(L)} : null;
}
// Horizontal bar per loom: current value, benchmark tick, best dot, target diamond. rows: {x (loom-day), v, bm, best, tg, ex}
// o: {step, labelEvery, axis, aria, dec, exSign, fmt, tick}
function refChart(rows0, o, Wd0) {
  const G = gbqLay(rows0, {...o, gqId: o.sortId || o.aria, gqDef: {b: 'gap', d: 'd'}, fmt: o.fmt || ((v) => v.toFixed(o.dec))}), rows = G.rows;   // Round V1: Group by quality
  const Wd = Math.max(300, Wd0 || estW()), narrow = Wd < 520, rowH = 24, m = {l: labL(rows, narrow), r: narrow ? 64 : 70, t: 14, b: 40};
  const H = m.t + m.b + (rows.length + G.bands.length) * rowH;
  const top = Math.max(o.step * 2, ...rows.map((r) => Math.max(r.v || 0, r.bm || 0, r.best || 0, r.tg || 0)));
  const xmax = Math.ceil(top / o.labelEvery) * o.labelEvery + o.step;
  const x = (v) => m.l + (Wd - m.l - m.r) * v / xmax;
  const svg = svgEl('svg', {viewBox: `0 0 ${Wd} ${H}`, width: Wd, height: H, style: 'display:block;max-width:none', role: 'img', 'aria-label': o.aria});
  svg.__w = Wd; svg.__min = 300; svg.__redraw = (w) => refChart(rows0, o, w);
  const lchars = Math.floor((m.l - 14) / 6.6);
  const muted = css('--muted'), line = css('--line'), ink = css('--barline'), bar = css('--bar');
  const skip = Math.max(1, Math.ceil(36 / ((Wd - m.l - m.r) * o.labelEvery / xmax)));   // labels at least 36 px apart
  for (let v = 0; v <= xmax + 1e-9; v += o.step) {
    if (gridAt(v, o, (Wd - m.l - m.r) / xmax, skip)) svg.append(svgEl('line', {x1: x(v), x2: x(v), y1: m.t - 6, y2: H - m.b, stroke: line, class: 'bgrid'}));
    if (Math.abs(v / o.labelEvery - Math.round(v / o.labelEvery)) < 1e-9 && Math.round(v / o.labelEvery) % skip === 0) { const t = svgEl('text', {x: x(v), y: H - m.b + 16, 'text-anchor': 'middle', 'font-size': 11.5, fill: muted}); t.textContent = o.tick ? o.tick(v) : v; svg.append(t); }
  }
  const ax = svgEl('text', {x: m.l + (Wd - m.l - m.r) / 2, y: H - 6, 'text-anchor': 'middle', 'font-size': 12, fill: muted}); ax.textContent = narrow && o.axisShort ? o.axisShort : o.axis; svg.append(ax);
  for (const bd of G.bands) gbqBand(svg, bd, m.t + bd.slot * rowH, 8, Wd - m.r);
  rows.forEach((r, i) => {
    const y = m.t + G.slot[i] * rowH;
    // a row is a loom (r.x) or, with r.label / r.open / r.tip, anything else (a head group on the CFM tab)
    const open = r.open || (() => openLoom(r.x.loom, r.x.date)), tipT = r.tip || `Loom ${r.x.loom} · ${r.x.hg} · ${r.x.width} cm`;
    const lt = svgEl('text', {x: m.l - 10, y: y + 15, 'text-anchor': 'end', 'font-size': 12, fill: ink, class: 'lkt', 'data-loom': r.x ? r.x.loom : null}); lt.textContent = r.label ? clip(r.label, lchars) : loomLabFit(r.x, narrow, lchars); lt.addEventListener('click', open); tip(lt, tipT); svg.append(lt);
    const br = svgEl('rect', {x: x(0), y: y + 5, width: Math.max(1, x(r.v || 0) - x(0)), height: 13, rx: 2, fill: bar, style: r.open ? 'cursor:pointer' : null});
    if (r.open) { br.addEventListener('click', open); tip(br, tipT); }
    svg.append(br);
    if (ok(r.bm)) svg.append(svgEl('rect', {x: x(r.bm) - 1.5, y: y + 1, width: 3, height: 21, fill: ink}));
    if (ok(r.best)) bestDot(svg, x(r.best), y + 11.5);
    if (ok(r.tg)) { const cx = x(r.tg), cy = y + 11.5; svg.append(svgEl('path', {d: `M${cx} ${cy - 7}L${cx + 7} ${cy}L${cx} ${cy + 7}L${cx - 7} ${cy}Z`, fill: css('--panel'), stroke: ink, 'stroke-width': 2})); }
    const vt = svgEl('text', {x: x(Math.max(r.v || 0, r.bm || 0, r.best || 0, r.tg || 0)) + 10, y: y + 15, 'font-size': 11.5, fill: ink, 'font-family': 'IBM Plex Mono, monospace'});
    const nf = o.fmt || ((v) => v.toFixed(o.dec));   // o.fmt / o.tick: optional formatters (rupees on the Effective RPM tab, 12 Nov 2026)
    vt.textContent = nf(r.v || 0) + (r.ex > 0.05 ? `  ${o.exSign}${nf(r.ex)}` : ''); svg.append(vt);
  });
  return svg;
}
// "Reference vs running" tables (12 Nov 2026): one Reference column that follows the tab's Benchmark / Best / Target switch,
// with the benchmark standing in (and saying so) where there is no best or no target. bmEl / bestEl: clickable versions.
function refCell(mode, bm, best, tg, fmt, bmEl, bestEl, up) {   // up: more is better, so a target over the best is one no loom has reached; said on the new pages (MB9)
  if (mode === 'tgt' && ok(tg)) return up && npIs() ? sortAs(el('span', {}, flTg(fmt(tg), tg, best)), tg) : fmt(tg);
  if (mode === 'best' && ok(best)) return bestEl ? bestEl() : fmt(best);
  if (!ok(bm)) return '—';
  const v = bmEl ? bmEl() : fmt(bm);
  return mode === 'bm' ? v : el('span', {}, v, el('div', {class: 'note', text: mode === 'tgt' ? 'no target: benchmark' : 'no best: benchmark'}));
}
const REF_NAME = {bm: 'benchmark', best: 'best', tgt: 'target'};
// refChart with a sort bar (12 Nov 2026): name, now, reference, and the gap to it. 18 Nov 2026 (Divyam): where less is
// worse (effective RPM, realisation; o.exSign '−') the gap is "Shortfall" (below reference) = reference − now, else "Excess
// over reference" = now − reference; signed, so a loom on the good side ranks after every loom on the bad side (the gap
// used to stop at 0, so every loom past its reference tied). Default: the gap, largest first. o.limit: rows drawn.
// Round C3 (Divyam, 28 Nov 2026, audit #10): a Bars · Gap switch above it (Bars the default, kept with the email per chart,
// o.gapId). Gap draws each row's gap to the reference picked at the top of the tab, now − reference, as bars either side of 0:
// red on the worse side, green on the better; worst first; a row with no reference is named under it, not drawn. o.legend:
// the marks' legend (Bars only); o.refName, o.unit for the Gap view's words.
const GAPV = {};
vcReg('w2-gap-view', (raw) => vcObj(GAPV, raw));
// Round V1 (Divyam, 30 Nov 2026): every shortfall chart (o.exSign '−': Effective RPM and Realisation now vs benchmark, best and
// target, by loom and by head group) is a bullet chart: a light grey track from 0 to the picked reference, a thinner bar in the
// current-value colour from 0 to now inside it; the empty part of the track is the shortfall, "−n" at the track's end; past it
// the bar runs on and says "+n". One reference at a time (BREF, per chart, kept with the email): this replaces the marks of
// every reference on every row and the Bars · Gap switch. A row with no reference or no figure is named, never drawn as 0.
const BREF = {};
vcReg('w2-bref-view', (raw) => vcObj(BREF, raw));
const BREF_KEYS = [['bm', 'Benchmark'], ['best', 'Best'], ['tg', 'Target']];
const BREF_WORD = {bm: 'benchmark', best: 'best', tg: 'target'};
const brefKey = (o) => { const k = BREF[o.gapId || o.aria]; return BREF_WORD[k] ? k : (BREF_WORD[o.refDefault] ? o.refDefault : 'bm'); };
// the rows' figure at the picked reference, never a stand-in: null where the row has none
const brefVal = (r, key) => ok(r[key]) ? r[key] : null;
function bulletChart(rows0, o, key, Wd0) {
  const nf = o.fmt || ((v) => v.toFixed(o.dec)), G = gbqLay(rows0, {...o, gqId: o.sortId || o.aria, gqDef: {b: 'gap', d: 'd'}, gqRule: o.unit === 'rupees' ? 'sum' : 'avg', fmt: nf}), rows = G.rows;   // Round V1: Group by quality
  const Wd = Math.max(300, Wd0 || estW()), narrow = Wd < 520, rowH = 26, m = {l: labL(rows, narrow), r: narrow ? 92 : 118, t: 14, b: 40};
  const H = m.t + m.b + (rows.length + G.bands.length) * rowH;
  const top = Math.max(o.step * 2, ...rows.map((r) => Math.max(ok(r.v) ? r.v : 0, brefVal(r, key) || 0)));
  const xmax = Math.ceil(top / o.labelEvery) * o.labelEvery + o.step;
  const x = (v) => m.l + (Wd - m.l - m.r) * v / xmax;
  const svg = svgEl('svg', {viewBox: `0 0 ${Wd} ${H}`, width: Wd, height: H, style: 'display:block;max-width:none', role: 'img', 'aria-label': `${o.aria} (bullet chart against the ${BREF_WORD[key]})`});
  svg.__w = Wd; svg.__min = 300; svg.__redraw = (w) => bulletChart(rows0, o, key, w);
  const lchars = Math.floor((m.l - 14) / 6.6);
  const muted = css('--muted'), line = css('--line'), ink = css('--barline'), bar = css('--bar');
  const skip = Math.max(1, Math.ceil(36 / ((Wd - m.l - m.r) * o.labelEvery / xmax)));
  const tk = o.tick || nf;
  for (let v = 0; v <= xmax + 1e-9; v += o.step) {
    if (gridAt(v, o, (Wd - m.l - m.r) / xmax, skip)) svg.append(svgEl('line', {x1: x(v), x2: x(v), y1: m.t - 6, y2: H - m.b, stroke: line, class: 'bgrid'}));
    if (Math.abs(v / o.labelEvery - Math.round(v / o.labelEvery)) < 1e-9 && Math.round(v / o.labelEvery) % skip === 0) { const t = svgEl('text', {x: x(v), y: H - m.b + 16, 'text-anchor': 'middle', 'font-size': 11.5, fill: muted}); t.textContent = tk(v); svg.append(t); }
  }
  const ax = svgEl('text', {x: m.l + (Wd - m.l - m.r) / 2, y: H - 6, 'text-anchor': 'middle', 'font-size': 12, fill: muted}); ax.textContent = narrow && o.axisShort ? o.axisShort : o.axis; svg.append(ax);
  for (const bd of G.bands) gbqBand(svg, bd, m.t + bd.slot * rowH, 8, Wd - m.r);
  rows.forEach((r, i) => {
    const y = m.t + G.slot[i] * rowH, open = r.open || (() => openLoom(r.x.loom, r.x.date)), tipT = r.tip || `Loom ${r.x.loom} · ${r.x.hg} · ${r.x.width} cm`;
    const lab = r.label || loomLab(r.x, narrow);
    const lt = svgEl('text', {x: m.l - 10, y: y + 16, 'text-anchor': 'end', 'font-size': 12, fill: ink, class: 'lkt', 'data-loom': r.x ? r.x.loom : null}); lt.textContent = r.label ? clip(lab, lchars) : loomLabFit(r.x, narrow, lchars); svg.append(lt);
    const R = brefVal(r, key), hasV = ok(r.v);
    let words, tipLine;
    if (!hasV) { words = 'no figure'; tipLine = `${tipT}: no figure on this day`; }
    else if (R == null) { words = `${nf(r.v)}  no ${BREF_WORD[key]}`; tipLine = `${tipT}: ${nf(r.v)} now, no ${BREF_WORD[key]} to compare with`; }
    else {
      const d = R - r.v, eps = 0.5 * Math.pow(10, -(o.dec || 0));
      words = `${nf(r.v)}  ${d > eps ? '−' + nf(d) : d < -eps ? '+' + nf(-d) : ''}`.trimEnd();
      tipLine = `${tipT}: ${nf(r.v)} now against ${nf(R)} (${BREF_WORD[key]}), ${d > eps ? `short of it by ${nf(d)}` : d < -eps ? `above it by ${nf(-d)}` : 'at it'}${o.unit && o.unit !== 'rupees' ? ' ' + o.unit : ''}`;
    }
    if (R != null) { const tr = svgEl('rect', {x: x(0), y: y + 3, width: Math.max(1, x(R) - x(0)), height: 18, rx: 2, fill: line, class: 'bttrack'}); tip(tr, tipLine); svg.append(tr); }
    if (hasV) { const br = svgEl('rect', {x: x(0), y: y + 8, width: Math.max(1, x(r.v) - x(0)), height: 8, rx: 2, fill: bar, class: 'btbar', style: 'cursor:pointer'}); br.addEventListener('click', open); tip(br, tipLine); svg.append(br); }
    const vt = svgEl('text', {x: x(Math.max(hasV ? r.v : 0, R || 0)) + 10, y: y + 16, 'font-size': 11.5, fill: ink, 'font-family': 'IBM Plex Mono, monospace', class: 'btval', style: 'paint-order:stroke;stroke:var(--panel);stroke-width:3px'}); vt.textContent = words; svg.append(vt);   // audit 20 Dec 2026: the halo (btval), so a gridline behind the figure does not cut through it
  });
  return svg;
}
function bulletBars(rows, o) {
  const key = brefKey(o), gid = o.gapId || o.aria, nm = BREF_WORD[key], Nm = nm.charAt(0).toUpperCase() + nm.slice(1);
  const has = BREF_KEYS.filter(([k]) => k === key || rows.some((r) => ok(r[k])));
  const sw = el('div', {class: 'seg gapsw refsw', role: 'group', 'aria-label': 'Reference the chart is drawn against'},
    ...has.map(([v, t]) => el('button', {type: 'button', 'aria-pressed': v === key ? 'true' : 'false', text: t,
      onclick: (e) => { BREF[gid] = v; lsSet('w2-bref-view', BREF); redrawCard(e.currentTarget); }})));   // K chain R3: the chart's card alone
  const name = (r) => r.label || (r.x ? r.x.loom : '');
  const short = (r) => ok(brefVal(r, key)) && ok(r.v) ? brefVal(r, key) - r.v : null;
  const none = rows.filter((r) => !ok(brefVal(r, key))).map((r) => r.label || (r.x ? `loom ${r.x.loom}${loomQTxt(r.x.loom, r.x.date)}` : ''));   // K chain R3: the quality in brackets
  const lg = (bg, t) => el('span', {class: 'lg'}, el('span', {class: 'sq', style: `background:${bg}`}), t);
  return el('div', {class: 'stack'}, sw, sortableChart(o.sortId || o.aria, rows, [{v: 'name', label: r0(rows) ? 'Head group' : 'Loom', get: name, d: 'a'}, {v: 'now', label: 'Now', get: (r) => ok(r.v) ? r.v : null},
    {v: 'ref', label: Nm, get: (r) => brefVal(r, key)}, {v: 'gap', label: 'Shortfall', sub: `below the ${nm}`, get: short}, ...bpBasis(rows)],
    (R) => el('div', {class: 'tablebox'}, bulletChart(o.limit ? R.slice(0, o.limit) : R, o, key)), {b: 'gap', d: 'd'}),
    el('div', {class: 'legend'}, lg('var(--line)', `grey = ${nm}`), lg('var(--bar)', 'bar = current'), el('span', {text: `−n = short of it, +n = above it${o.unit ? ` (${o.unit})` : ''}`})),
    none.length ? el('p', {class: 'note', text: `No ${nm} (or no figure) for ${none.slice(0, 8).join(', ')}${none.length > 8 ? ` and ${none.length - 8} more` : ''}: shown as "no ${nm}", never as 0. Next: pick another reference above the chart${key === 'tg' ? ', or set a target on Targets' : ''}.`}) : null);
}
function refBars(rows, o) {
  if (o.exSign === '−') return bulletBars(rows, o);
  const name = (r) => r.label || (r.x ? r.x.loom : '');
  const ref = (r) => ok(r.ref) ? r.ref : ok(r.tg) ? r.tg : ok(r.best) ? r.best : ok(r.bm) ? r.bm : null;
  const short = o.exSign === '−', gid = o.gapId || o.aria, gap = GAPV[gid] === 'gap';
  const sw = el('div', {class: 'seg gapsw', role: 'group', 'aria-label': 'Bars or the gap to the reference'},
    ...[['bars', 'Bars'], ['gap', 'Gap']].map(([v, t]) => el('button', {type: 'button', 'aria-pressed': (v === 'gap') === gap ? 'true' : 'false', text: t,
      onclick: (e) => { GAPV[gid] = v; lsSet('w2-gap-view', GAPV); redrawCard(e.currentTarget); }})));   // K chain R3: Bars · Gap redraws its card alone
  if (gap) {
    const nf = o.fmt || ((v) => v.toFixed(o.dec)), lab = (r) => r.label || loomLab(r.x);
    const G = refGapRows(rows.map((r) => ({...r, ref: ref(r)})), short, lab);
    const sg = (v) => (Math.abs(v) < 0.5 * Math.pow(10, -(o.dec || 0)) ? '±' : v > 0 ? '+' : '−') + (o.unit === 'rupees' ? '₹' : '') + nf(Math.abs(v));
    const bp = rows.some((r) => r.x && r.x.bp), R = G.rows.map((r) => ({label: lab(r), v: r.gap, ...(bp && r.x && r.x.bp ? {label: `Loom ${r.x.loom} · ${r.x.hg}`, loom: r.x.loom, ...bpRow(r.x.bp)} : {}), color: r.worse ? 'var(--bad)' : 'var(--good)', text: sg(r.gap), onClick: r.open || (() => openLoom(r.x.loom, r.x.date)),
      title: `${r.tip || `Loom ${r.x.loom} · ${r.x.hg} · ${r.x.width} cm`}: ${nf(r.v)} now against ${nf(r.ref)} (${o.refName || 'reference'}), a gap of ${sg(r.gap)}${o.unit && o.unit !== 'rupees' ? ' ' + o.unit : ''}`}));
    return el('div', {class: 'stack'}, sw,
      R.length ? signedBars(R, {aria: `${o.aria}: the gap to the ${o.refName || 'reference'}`, fmt: sg, axis: `Now minus the ${o.refName || 'reference'}${o.unit ? ', ' + o.unit : ''}`, labelW: 170, limit: o.limit, ...(bp ? {sortBases: [bpSort]} : {}),
        sortId: (o.sortId || o.aria) + ':gap', nameLabel: r0(rows) ? 'Head group' : 'Loom', sortLabel: `Gap to the ${o.refName || 'reference'}`, sortDir: short ? 'a' : 'd'}) : el('div', {class: 'empty', text: 'No row has a reference to compare with. Next: switch to Bars for the figures, or set a target on Targets.'}),
      el('div', {class: 'legend'}, el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--bad)'}), short ? 'below the reference (worse)' : 'above the reference (worse)'),
        el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--good)'}), short ? 'above it (better)' : 'below it (better)')),
      G.none.length ? el('p', {class: 'note', text: `Not drawn, no ${o.refName || 'reference'} or no figure: ${G.none.slice(0, 8).join(', ')}${G.none.length > 8 ? ` and ${G.none.length - 8} more` : ''}. Next: switch to Bars for their figures, or set a target on Targets.`}) : null);
  }
  return el('div', {class: 'stack'}, sw, sortableChart(o.sortId || o.aria, rows, [{v: 'name', label: r0(rows) ? 'Head group' : 'Loom', get: name, d: 'a'}, {v: 'now', label: 'Now', get: (r) => ok(r.v) ? r.v : null},
    {v: 'ref', label: 'Reference', get: ref}, {v: 'gap', label: short ? 'Shortfall' : 'Excess', sub: short ? 'below reference' : 'over reference', get: (r) => ok(ref(r)) && ok(r.v) ? (short ? ref(r) - r.v : r.v - ref(r)) : null}, ...bpBasis(rows)],
    (R) => el('div', {class: 'tablebox'}, refChart(o.limit ? R.slice(0, o.limit) : R, o)), {b: 'gap', d: 'd'}), o.legend || null);
}
const r0 = (rows) => rows.length && !rows[0].x;
const chartLegend = (what, exText) => el('div', {class: 'legend'}, el('span', {class: 'lg'}, legendShape('bar'), `Current ${what}`), el('span', {class: 'lg'}, legendShape('tick'), `Benchmark ${what}`),
  el('span', {class: 'lg'}, legendShape('circle'), `Best ${what}`), el('span', {class: 'lg'}, legendShape('diamond'), `Target ${what}`), el('span', {text: exText}));
function pageCfm() {
  const s = el('section', {class: 'page', id: 'cfm'}), C = cfmCards();
  // Round A2 (Divyam, 24 Nov 2026): no lead note; "If every loom ran at its reference CFM" and "What the CFM saving is worth"
  // are one card, first on the tab; its Air saved, Compressor energy saved, Energy saved and Money saved tiles are notes now
  s.append(el('div', {}, el('h2', {text: `CFM, ${wLabel()} looms, ${dfmt(D.latest)}`})), C.wif(), airCard(), C.vs(), C.cmp(), C.trend(), C.exday());   // Round T (Divyam, 20 Nov 2026): the air and compressor card (second since Round A2)
  return s;
}
// The tab's own cards, each a function that draws it (MB9, as pressCards)
function cfmCards() {
  const C = {}, lat = latestRecs(), noAir = () => el('div', {class: 'empty', text: lat.length ? `No loom has a CFM reading on ${dfmt(D.latest)}. Next: pick another day or period, and check the day's loom files.` : `No loom ran on ${dfmt(D.latest)}. Next: pick another day or period.`});   // MB9: noAir: the day has not one
  const recsQ = airAny(lat).map((x) => ({x, ...cfmRefs(x)})), recs = npIs() ? recsQ.filter((r) => r.x.cfm > 0) : recsQ;   // MB9: on Floor a loom with no reading is no bar and no row; a quality's average is over all its looms, as on the tab (recsQ)
  const day = cfmDay(D.latest);
  const nT = Object.keys(TG).filter((k) => ok(TG[k].cfm)).length;
  const mode = modeSeg(CMODE, (v) => { CMODE = v; vcSet('w2-cfm-ref', v); }, nT, 'Reference CFM');
  const above = recs.filter((r) => ok(r.ref) && r.x.cfm > r.ref + tolAir(r.ref));
  const noRef = recs.filter((r) => !ok(r.ref)).length;
  const saved = day ? day.now - day.after : null, pct = day && day.now ? 100 * saved / day.now : null;
  if (typeof wkPut === 'function') { const w = day ? {air: day.air, after: day.after * 1440, date: dfmt(D.latest)} : null;   // Round J
    for (const k of ['E1:now', 'E1:after', 'E1:saved', 'E1:pct', 'E5']) wkPut(k, w); }
  const kp = (label, big, unit, note) => el('div', {}, el('div', {class: 'kpi'}, el('div', {class: 'label', text: label}), el('div', {class: 'big'}, ...big, el('small', {text: unit})), note ? el('div', {class: 'note', text: note}) : null));
  const worth = cfmWorth(day, D.latest);
  C.wif = () => card('If every loom ran at its reference CFM', (CMODE === 'bm' ? 'Head group benchmark' : REF_NOTE[CMODE]) + ' at each loom\'s own RPM · what the air saved ' + (npNoRs() ? 'comes to' : 'is worth'),
    el('div', {class: 'toolbar'}, mode),
    el('div', {class: 'kpis'},
      kp('Total CFM now', [f0(day && day.now)], 'CFM', `24-h average draw of ${day ? day.n : 0} looms${goneTxt(day, 'its air is not in it')} · ${f0(day && day.air)} ft³ in the day`),
      kp('Total CFM after the work', [f0(day && day.after)], 'CFM', ok(saved) ? `air saved ${f0(saved)} CFM · ${f0(saved * 1440)} ft³ a day · ${f1(pct)}% of the floor's air` : null),
      ...worth.tiles),
    worth.gap,
    el('p', {class: 'note', text: `Each loom above its reference is brought down to it; looms already below stay where they are. ${above.length} loom${above.length === 1 ? ' is' : 's are'} above reference by more than ${S().tol_air_pct}%.${noRef ? ` ${noRef} loom${noRef === 1 ? ' has' : 's have'} no head group or benchmark and stay as they are.` : ''} ${npIs() ? 'What a lower pressure saves is in the card If every loom ran at its reference pressure and is' : 'Pressure savings are on the Pressure tab and are'} not added here.`}));
  const cc = compDay(D.latest);

  // 12 Nov 2026: one card, Loom-wise / Head-group-wise (the head-group bars were their own card before)
  const sorted = recs.slice().sort((a, b) => b.ex - a.ex || b.x.cfm - a.x.cfm || a.x.loom - b.x.loom);
  // BM2: this card and Reference vs running CFM share one period (Last day to begin with = the day's records, as before)
  // WD3: each card on its own view: on Since beam changeover a Head-group-wise one stays on the period used before it
  const chg = bv('cfm') === 'hg', P2 = perOf('cfmcmp', CVIEW === 'loom'), CP2 = P2.one ? null : cfmPer(P2), PC = perOf('cfmcmp', !chg), CP = PC.one ? null : cfmPer(PC), cRecs = CP ? CP.rows : recs, cSorted = CP ? cRecs.slice().sort((a, b) => b.ex - a.ex || b.x.cfm - a.x.cfm || a.x.loom - b.x.loom) : sorted;
  const cBar = (P = PC, on = !chg) => lPerBar('cfmcmp', P.all, {P, lw: on, label: 'Period for both comparison cards', also: 'this card and the other comparison card here', beamAlso: 'the other comparison card too, on its Loom-wise view'}), lw = CP ? 'loom rows' : 'looms';
  const cNote = (add, P = PC, Q = CP, q = chg) => !Q ? airOffNote(lat, !q) : Q ? el('div', {}, perRowsNote(P, {ref: '; the CFM reference is at the row\'s own average RPM', add, miss: add && !npNoRs() ? Q.C.miss : null, none: npIs() ? null : Q.none, what: 'No CFM reading'}), airOffNote(perRecs(P, MIN_RUN()), true), P.beam ? perBeamNote(P.beam) : null) : null;
  const fs = hgfKeep(cSorted, (r) => r.x), hx = cRecs.map((r) => r.x);   // Round L1: the head group filter (loom-wise only, rule 8)
  const H = chg ? cfmHgRows(CP ? cRecs : recsQ) : null;
  C.vs = () => cardFn(() => card(`Current vs benchmark, best and target, ${chg ? 'by head group' : 'by loom'}`,   /* K chain R3: Show all and Bars · Gap redraw this card alone */ chg ? `At each head group's own RPM · against the ${({bm: 'benchmark', best: 'best', tgt: 'target'})[CMODE]} · in the Sorting basis order` : CALL || fs.length <= 25 ? `All ${fs.length} ${lw}, in the Sorting basis order` : `First 25 of ${fs.length} ${lw}, in the Sorting basis order`,
    el('div', {class: 'toolbar'}, bvSeg('cfm'), hgfBar(hx, {hgView: chg})), cBar(),
    chg ? (H.rows.length ? refBars(H.rows, {step: 5, labelEvery: 10, axis: 'CFM, ft³/min while running', axisShort: 'CFM while running', aria: 'CFM by head group: current against benchmark, best and target', dec: 1, exSign: '+', gapId: 'cfm-hg', refName: REF_NAME[CMODE], unit: 'CFM',
        legend: chartLegend('CFM', '+n after the value = excess CFM over the reference picked at the top')}) : el('div', {class: 'empty', text: CP ? `No head group with a reference ran on these days (${PC.span}). Next: pick another period.` : 'No head group with a reference ran on this day. Next: pick another day or period.'}))
      : !fs.length && hgf() ? perHgfEmpty(PC) : CP && !fs.length ? perEmpty(PC) : npIs() && !fs.length ? noAir() : refBars(fs.map((r) => ({...r, v: r.x.cfm})), {limit: CALL ? 0 : 25, step: 5, labelEvery: 10, axis: 'CFM, ft³/min while running', axisShort: 'CFM while running', aria: 'CFM per loom while running: current against benchmark, best and target', dec: 1, exSign: '+', gapId: 'cfm-loom', refName: REF_NAME[CMODE], unit: 'CFM',
        legend: chartLegend('CFM', '+n after the value = excess CFM over the reference')}),
    chg ? el('p', {class: 'note', text: `Run-weighted CFM of the looms that ran at least ${MIN_RUN()} min. Benchmark and best are the head group's air per 1,000 picks at its own RPM.${H.none.length ? ` No reference: ${H.none.join(', ')}.` : ''} Click a row to open the head group.`})
      : fs.length > 25 ? el('button', {class: 'link', type: 'button', text: CALL ? 'Show the first 25' : `Show all ${fs.length} ${lw}`, onclick: (e) => { CALL = !CALL; redrawCard(e.currentTarget); }}) : null, cNote(null)));

  C.cmp = () => {   // WD3: this card on its own view's period
  const PC = P2, CP = CP2, cRecs = CP ? CP.rows : CVIEW === 'quality' ? recsQ : recs, cSorted = CP || CVIEW === 'quality' ? cRecs.slice().sort((a, b) => b.ex - a.ex || b.x.cfm - a.x.cfm || a.x.loom - b.x.loom) : sorted, fs = hgfKeep(cSorted, (r) => r.x), hx = cRecs.map((r) => r.x), bp = !!PC.beam;
  const view = el('div', {class: 'seg', role: 'group', 'aria-label': 'View'},
    el('button', {type: 'button', 'aria-pressed': CVIEW === 'loom' ? 'true' : 'false', text: 'Loom-wise', onclick: () => { CVIEW = 'loom'; vcSet('w2-cfm-view', 'loom'); render(); }}),
    el('button', {type: 'button', 'aria-pressed': CVIEW === 'quality' ? 'true' : 'false', text: 'Quality-wise', onclick: () => { CVIEW = 'quality'; vcSet('w2-cfm-view', 'quality'); render(); }}));
  // BM2: a row's excess air (ft³) and rupees a day: the day's own (Last day), or each day's added and ÷ the days with a compressor reading
  const cmp0 = CP ? CP.C.n > 0 : !!cc, nr = npNoRs(), has = cmp0 && !nr, exA = (r) => CP ? r.exAir : r.ex > 0.05 ? r.ex * r.x.run : 0, rsD = (r) => CP ? r.rsDay : exA(r) * cc.sRsFt3;
  const per1 = (money, rupees, fp, tot) => CP ? withPP(money, tot, CP.C.fp) : withPP(money, rupees, fp);   // paise a pick: over a period the period's rupees ÷ its floor picks
  // MB15A: on a new page the savings rule's lines under each saving (frame.js npRuleL): over a period the days with a compressor reading, the ones its rupees are divided by
  const rDays = CP ? PC.days.filter((d) => !CP.C.miss.includes(d)) : [D.latest], rule = npIs() && has && !bp, ruleC = (v, keep, o) => npRuleCell(v, rs(v), npRuleL(v, rDays, keep, {...o, w: rDays.length}));
  let body, cfmSaveBars = null;
  if (CVIEW === 'loom') {
    const fp = floorPicks(D.latest);   // 12 Nov 2026: paise per pick on the whole floor's picks, so the rows add up to the plant's saving
    if (typeof wkPut === 'function') { const r = cSorted.find((y) => ok(y.bm)), b = r && (bench(r.x.width, r.x.hg) || {});   // Round J: benchmark CFM of the first loom
      wkPut('A3:bm', r ? {loom: r.x.loom, hg: r.x.hg, apk: b.apk, pf: pf(r.x.width, r.x.hg), rpm: r.x.rpm} : null); }
    const totRs = has ? fs.reduce((a, r) => a + rsD(r), 0) : null, totAll = CP && has ? fs.reduce((a, r) => a + r.rs, 0) : null;
    const exMax = gapMax(fs.map((r) => r.ex > 0.05 ? r.ex : 0));   // Round C3 (audit #43): a small bar in the gap cell
    body = table(['Loom', 'Head group', ['RPM', 'machine picks/min'], ['Now', 'CFM'], ['Reference', `CFM, ${REF_NAME[CMODE]}`], ['Excess', 'CFM over reference'], ['Air', 'ft³/1,000 picks'], ['Excess air', bp ? 'ft³ a day it ran' : CP ? 'ft³ in the period' : 'ft³ in the day'], ...(nr ? [] : [['Worth', `₹ a day${bp ? ' it ran' : ''} · paise per pick of plant cost`]]), 'Status'],
      [...fs.map((r) => {
        const st = ok(r.ref) && r.x.cfm > r.ref + tolAir(r.ref) ? el('span', {class: 'pill warn', text: 'above reference'}) : !ok(r.ref) ? el('span', {class: 'pill muted', text: 'no reference'}) : '';
        return [perLink(r.x), el('span', {}, hgLink(r.x.hg, r.x.width, r.x.date), el('div', {class: 'note', text: `${r.x.width} cm ${r.x.type}`})), f0(r.x.rpm), f1(r.x.cfm),
          refCell(CMODE, r.bm, r.best, r.tg, f1, () => bmBtn(f1(r.bm), r.x.width, r.x.hg, 'apk', {view: 'cfm', rpm: r.x.rpm}), () => bmBtn(f1(r.best), r.x.width, r.x.hg, 'apk', {kind: 'best', view: 'cfm', rpm: r.x.rpm})),
          ok(r.ref) ? gapCell(r.ex > 0.05 ? '+' + f1(r.ex) : '0', r.ex > 0.05 ? r.ex : 0, exMax, {one: true, tone: 'bad'}) : '0', f1(r.x.apk), exA(r) > 0 ? f0(exA(r)) : '0', ...(nr ? [] : [bp && !ok(r.rsDay) ? '—' : exA(r) > 0 && has ? rule ? ruleC(rsD(r), (x) => +x.loom === +r.x.loom && x.width === r.x.width && x.hg === r.x.hg, {one: true}) : bp && npIs() ? npRuleCell(rsD(r), rs(rsD(r)), npRuleOwn(rsD(r), r.x.recs.filter((y) => y.cfm > 0 && !CP.C.miss.includes(y.date)))) : sortAs(bp ? withPP(rs(rsD(r)), r.pp, 100) : per1(rs(rsD(r)), rsD(r), fp, r.rs), rsD(r)) : (has ? '₹0' : '—')]), st];
      }), ...((has || nr) && !bp ? [el('tr', {class: 'tot'}, el('td', {}, el('b', {text: hgfTot()})), el('td', {colspan: 6, class: 'note', text: hgf() ? `each loom shown brought to its reference${nr ? '' : '; paise per pick of the whole floor'}` : 'every loom brought to its reference'}), el('td', {class: 'num', text: f0(fs.reduce((a, r) => a + exA(r), 0))}), nr ? null : el('td', {class: 'num'}, el('b', {}, rule ? ruleC(totRs, (x) => inW(x.width) && (!hgf() || hgfIn(x, hgf())), {own: hgf() ? 'their own picks' : npOwn()}) : per1(rs(totRs), totRs, fp, totAll))), el('td', {}))] : [])], nr ? [2, 3, 4, 5, 6, 7] : [2, 3, 4, 5, 6, 7, 8]);
  } else {
    const by = new Map();
    for (const r of cRecs) { const k = key(r.x.width, r.x.hg); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
    const eA = (r) => CP ? r.exAir : r.ex * r.x.run, dn = CP ? PC.n : 1, tot = cRecs.reduce((a, r) => a + eA(r), 0);   // dn: the 24-h draw is an average day's
    const rows = [...by.values()].map((R) => {
      const x0 = R[0].x, A = CP ? perAgg(R.map((r) => r.x)) : agg(R.map((r) => r.x)), b = bench(x0.width, x0.hg) || {}, t = tgt(x0.width, x0.hg) || {};
      const exAir = R.reduce((a, r) => a + eA(r), 0), rsTot = CP && has ? R.reduce((a, r) => a + r.rs, 0) : null, rsDay = CP ? (has ? rsTot / CP.C.n : null) : cc ? exAir * cc.sRsFt3 : null;
      const ba = x0.hg !== 'Unassigned' ? bestVal(x0.width, x0.hg, 'apk') : null;
      return {x0, R, A, b, t, ba, bm: x0.hg !== 'Unassigned' ? cfmOf(b.apk, x0.width, x0.hg, A.rpm) : null, best: cfmOf(ba, x0.width, x0.hg, A.rpm), exAir, rsTot, rsDay, over: R.filter((r) => ok(r.ref) && r.x.cfm > r.ref + tolAir(r.ref)).length};
    }).sort((a, b) => b.exAir - a.exAir);
    const fp = floorPicks(D.latest), totRs = !has ? null : CP ? rows.reduce((a, r) => a + r.rsDay, 0) : tot * cc.sRsFt3, totAll = CP && has ? rows.reduce((a, r) => a + r.rsTot, 0) : null;
    // Round C3 (Divyam, 28 Nov 2026, audit #34): above the table, the head groups' saving if fixed as ranked bars, ₹ a day
    // (the Worth column) or, with no compressor reading on the day, CFM saved; a head group already at its reference is
    // named, not drawn. The same figures and roles as the table.
    const sv = rows.filter((r) => r.exAir > 0.05 * 1440 * dn && r.x0.hg !== 'Unassigned'), none = rows.filter((r) => !(r.exAir > 0.05 * 1440 * dn) && r.x0.hg !== 'Unassigned');
    cfmSaveBars = el('div', {class: 'stack'}, sv.length ? hbars(sv.map((r) => {
      const v = has ? r.rsDay : r.exAir / 1440 / dn;
      return {label: `${r.x0.hg} · ${r.x0.width}`, v, cfm: r.exAir / 1440 / dn, text: has ? rs(v) : f1(v) + ' CFM', onClick: () => openHg(r.x0.hg, r.x0.width, D.latest),
        title: `${r.x0.hg}, ${r.x0.width} cm: ${f1(r.exAir / 1440 / dn)} CFM saved if every loom came to its ${REF_NAME[CMODE]}${has ? `, ${rs(r.rsDay)} a day` : ''} · ${r.over} loom${r.over === 1 ? '' : 's'} above reference`}; }),
      {aria: `Saving if fixed by head group, ${has ? '₹ a day' : 'CFM'}`, axis: has ? 'Saving if fixed, ₹ a day' : 'Saving if fixed, CFM (24-h draw)', fmt: has ? (v) => rs(v) : f1, labelW: 170, nameLabel: 'Head group', sortLabel: has ? 'Saving, ₹ a day' : 'Saving, CFM',
        sortId: 'cfm-save', sortBases: [{v: 'cfm', label: 'CFM saved', get: (r) => r.cfm}]}) : el('p', {class: 'note', text: CP ? 'No head group ran above its reference on these days, so there is no saving to draw. Next: pick another period, or another reference.' : 'No head group runs above its reference on this day, so there is no saving to draw. Next: pick another day with the date chip, or another reference.'}),
      el('p', {class: 'note', text: `${CP && has ? 'Each bar is the Worth column: each day\'s CFM over the reference at that day\'s compressor cost of air, added up and divided by the days with a compressor reading.' : has ? 'Each bar is the Worth column: the CFM saved if every loom of the head group came down to its reference, at the day\'s compressor cost of air.' : nr ? `The bars are the CFM saved if every loom came down to its reference${CP ? ', an average day' : ''}.` : CP ? 'No compressor reading on any of these days, so the bars are the CFM saved, an average day (no rupees). Next: see Files per day on Data health.' : 'No compressor reading for this day, so the bars are the CFM saved (no rupees). Next: see Files per day on Data health.'}${none.length ? ` At or below the reference already, so not drawn: ${none.map((r) => `${r.x0.hg} · ${r.x0.width}`).slice(0, 6).join(', ')}${none.length > 6 ? ` and ${none.length - 6} more` : ''}.` : ''} Click a bar to open the head group.`}));
    const airRef = (r) => CMODE === 'best' && ok(r.ba) ? bmBtn(f1(r.ba), r.x0.width, r.x0.hg, 'apk', {kind: 'best'}) : ok(r.b.apk) && r.x0.hg !== 'Unassigned' ? bmBtn(f1(r.b.apk), r.x0.width, r.x0.hg, 'apk') : '—';
    body = table(['Head group', ['Looms', 'ran'], ['RPM', 'machine picks/min'], ['CFM now', 'ft³/min running'], ['Reference', `CFM, ${REF_NAME[CMODE]}`], ['Air now', 'ft³/1,000 picks'], ['Air reference', CMODE === 'best' ? 'ft³/1,000 picks, best' : 'ft³/1,000 picks, benchmark'], ['Looms above', 'reference'], ['Saved if fixed', CP ? 'CFM, 24-h draw, an average day' : 'CFM, 24-h draw'], ...(nr ? [] : [['Worth', '₹ a day · paise per pick of plant cost']]), ['Share of saving', '%']],
      [...rows.map((r) => [el('span', {}, hgLink(r.x0.hg, r.x0.width, D.latest), el('div', {class: 'note', text: r.x0.width + ' cm'})), r.A.looms, f0(r.A.rpm), f1(r.A.cfm),
        refCell(CMODE, r.bm, r.best, r.t.cfm, f1, () => bmBtn(f1(r.bm), r.x0.width, r.x0.hg, 'apk', {view: 'cfm', rpm: r.A.rpm}), () => bmBtn(f1(r.best), r.x0.width, r.x0.hg, 'apk', {kind: 'best', view: 'cfm', rpm: r.A.rpm})),
        f1(r.A.apk), airRef(r), r.over, f1(r.exAir / 1440 / dn), ...(nr ? [] : [!has ? '—' : rule ? ruleC(r.rsDay, (x) => x.width === r.x0.width && x.hg === r.x0.hg) : sortAs(per1(rs(r.rsDay), r.rsDay, fp, r.rsTot), r.rsDay)]), tot > 0 ? f0(100 * r.exAir / tot) : '0']),
      ...(has || nr ? [el('tr', {class: 'tot'}, el('td', {}, el('b', {text: 'Total'})), el('td', {colspan: 7, class: 'note', text: 'every head group brought to its reference'}), el('td', {class: 'num', text: f1(tot / 1440 / dn)}), nr ? null : el('td', {class: 'num'}, el('b', {}, rule ? ruleC(totRs, (x) => inW(x.width), {own: npOwn()}) : per1(rs(totRs), totRs, fp, totAll))), el('td', {class: 'num', text: tot > 0 ? '100' : '0'}))] : [])], [1, 2, 3, 4, 5, 6, 7, 8, 9, ...(nr ? [] : [10])]);
  }
  return card('Reference vs running CFM', (CVIEW === 'quality' ? 'Unlike pressure, fixing one quality saves its own share straight away' : bp ? 'CFM while running, each loom since its own beam changeover; references at each row\'s own average RPM' : CP ? `CFM while running, ${PC.span}; references at each row's own average RPM` : 'CFM while running on the latest day; references at each loom\'s own RPM') + (nr ? '' : rule ? ' · paise across the unit add up to the total; the others are on the row\'s own picks' : npIs() ? '' : ' · paise per pick are on the whole floor\'s picks' + (bp ? '' : ', so they add up to the total')),
    el('div', {class: 'toolbar'}, view, modeSeg(CMODE, (v) => { CMODE = v; vcSet('w2-cfm-ref', v); }, nT, 'Reference CFM', true), hgfBar(hx, {hgView: CVIEW === 'quality' && 'Quality-wise'})), cBar(PC, CVIEW === 'loom'), CVIEW === 'quality' && !(npIs() && !cRecs.length) ? cfmSaveBars : null, CVIEW === 'loom' && !fs.length && hgf() ? perHgfEmpty(PC) : CP && !cRecs.length ? perEmpty(PC) : npIs() && !cRecs.length ? noAir() : body,
    cNote(nr ? ` Excess is the row's average CFM less its reference; Excess air ${bp ? 'is a day it ran: each day\'s own excess added, ÷ the days it ran that quality since its beam changeover. No total: each loom\'s days are its own.' : 'adds each day\'s own excess, so a loom over its reference on some days only can show it with little or no Excess.'}` : bp ? ` Excess is the row's average CFM less its reference; Excess air and Worth are a day it ran: each day's own excess added, ÷ the days it ran that quality since its beam changeover (Worth: ÷ those with a compressor reading). No total: each loom's days are its own.` : ` Excess is the row's average CFM less its reference; Excess air and Worth add each day's own excess, so a loom over its reference on some days only can show them with little or no Excess. ${CP && CP.C.n ? `Worth = those rupees ÷ the ${CP.C.n} day${CP.C.n === 1 ? '' : 's'} with a compressor reading.` : 'No day of the period has a compressor reading, so Worth is not known.'}`, PC, CP, CVIEW === 'quality'));
  };

  C.trend = () => cardFn(() => trendCard('cfm', trDefault(recs.map((r) => ({x: r.x, w: r.ex * r.x.run})), CVIEW, sorted[0] && sorted[0].x)));   // K chain R3: its period and line boxes redraw this card alone
  C.exday = () => cardFn(() => {   // BM2: its own period (14 days to begin with, as before; day by day, so no Last day); it redraws the card alone
    const xAll = (D.complete_days || []).filter((d) => d <= D.latest).slice().sort(), days = lDays('exday', xAll), hist = days.slice().reverse().map((d) => ({d, c: cfmDay(d)})).filter((h) => h.c);
    return card('Excess CFM by day', 'Both shifts, 24-h average draw above the reference; the reference uses today\'s benchmarks, best and targets for every day', lPerBar('exday', xAll),   // Round T: the excess only
      hist.length ? table(['Date', ['Excess', 'CFM over reference'], ['Excess air', 'ft³ in the day'], ['Share', '% of the floor\'s air']],
        hist.map((h) => [dfmt(h.d), f0(h.c.now - h.c.after), f0((h.c.now - h.c.after) * 1440), h.c.now > 0 ? f1(100 * (h.c.now - h.c.after) / h.c.now) : '—']), [1, 2, 3]) : el('p', {class: 'empty', text: npIs() ? 'No loom has a CFM reading on these days on the width shown. Next: pick another period above, or another width at the top of the page.' : 'No loom ran on these days on the width shown. Next: pick another period above, or another width at the top of the page.'}), airOffNote((D.loomdays || []).filter((x) => days.includes(x.date) && inW(x.width)))); });
  return C;
}

// Now against the reference, one row per head group, for the CFM card's Head-group-wise view: bar = CFM now, tick =
// benchmark, dot = best, diamond = target, each at the head group's own RPM. Most excess over the switched reference first.
function cfmHgRows(recs) {
  const by = new Map();
  for (const r of recs) { if (r.x.hg === 'Unassigned') continue; const k = key(r.x.width, r.x.hg); if (!by.has(k)) by.set(k, []); by.get(k).push(r.x); }
  const rows = [], none = [];
  for (const L of by.values()) {
    const x0 = L[0], A = x0.per ? perAgg(L) : agg(L), b = bench(x0.width, x0.hg) || {}, t = tgt(x0.width, x0.hg) || {};
    const bm = cfmOf(b.apk, x0.width, x0.hg, A.rpm), best = cfmOf(bestVal(x0.width, x0.hg, 'apk'), x0.width, x0.hg, A.rpm), tg = ok(t.cfm) ? t.cfm : null;
    const ref = refOf(CMODE, bm, best, tg);
    if (!ok(ref)) { none.push(x0.hg); continue; }
    rows.push({label: `${x0.hg} · ${x0.width}`, v: A.cfm, bm, best, tg, ref, ex: A.cfm - ref, open: () => openHg(x0.hg, x0.width, D.latest),
      tip: `${x0.hg}, ${x0.width} cm: ${f1(A.cfm)} CFM now · benchmark ${f1(bm)}${ok(best) ? ` · best ${f1(best)}` : ''}${ok(tg) ? ` · target ${f1(tg)}` : ''} at its RPM (${f0(A.rpm)}) · ${A.looms} looms`});
  }
  rows.sort((a, b) => b.ex - a.ex || a.label.localeCompare(b.label));
  return {rows, none};
}
// ---------------------------------------------------------------- Effective RPM
// Same layout as the CFM tab. Every loom brought up to its reference effective RPM adds picks directly.
// Reference = head group benchmark (90th percentile), best loom-day, or target (the Settings tab's erpm_target_pct of target RPM); benchmark where unset.
function erpmRefs(x) {
  const b = bench(x.width, x.hg) || {}, has = x.hg !== 'Unassigned';
  const bm = has && ok(b.erpm) ? b.erpm : null, best = has ? bestVal(x.width, x.hg, 'erpm') : null, tg = has ? tgtE(x.width, x.hg) : null;
  const ref = refOf(EMODE, bm, best, tg);
  const after = ok(ref) ? Math.max(x.erpm, ref) : x.erpm;
  const gap = after - x.erpm;
  return {bm, best, tg, ref, after, ex: gap, gain: gap * (x.run + x.stop) * pf(x.width, x.hg)};   // gain in fabric picks
}
// BM2: Effective RPM's comparison cards over a period (perOf('erpmcmp')): a loom × quality row at Σ picks ÷ Σ (run + stop) minutes against
// today's benchmark, best and target; picks short = each day's own shortfall added (gains: the loom-days short, for their realisation)
function erpmPer(P) {
  return perRows(P).map((x) => {
    // WD3: on Since beam changeover the picks short are a day it ran the quality in the loom's own period
    const gains = x.recs.map((y) => { const e = erpmRefs(y); return {x: y, gain: e.ex > 0.5 ? e.gain : 0}; }), dn = x.bp ? bpDays(x.bp, x.recs) : 1;
    return {x, ...erpmRefs(x), gain: gains.reduce((a, g) => a + g.gain, 0) / dn, gains, dn, tip: `Loom ${x.loom} · ${x.hg} · ${x.width} cm · ${x.bp ? bpRan(x) : perDaysTxt(x.n, P.n)}`};
  });
}
// MB2: looms that ran by the costing file alone: counted, and in no efficiency, RPM or CFM
// beside a quality's looms: those it has by the plant's figure alone ('+1 plant figure'), which its RPM, efficiency and breaks do not have
function gonePlus(w, hg) {
  const G = new Set(pfOn([D.latest], (x) => String(x) === String(w)).filter((x) => x.hg === hg && !(D.loomdays || []).some((y) => y.date === D.latest && +y.loom === +x.loom && y.hg === hg && y.run > 0)).map((x) => x.loom));
  return G.size ? el('div', {class: 'note', title: PF_TIP, text: `+${G.size} plant figure`}) : null;
}
const goneTxt = (day, what) => day && day.gone ? ` (${day.gone} of them with no reading, so ${what})` : '';
function erpmDay(date) {
  const L = (D.loomdays || []).filter((x) => x.date === date && inW(x.width) && x.run > 0);
  const F = pfOn([date]); let now = F.reduce((a, x) => a + x.fpicks, 0), gain = 0;   // MB2: the picks have the plant's figures; the effective RPM and the gain do not
  for (const x of L) { now += ok(x.fpicks) ? x.fpicks : x.picks; gain += erpmRefs(x).gain; }
  const A = agg(L);
  return L.length ? {now, after: now + gain, gain, erpm: A && A.erpm, n: new Set(L.concat(F).map((x) => x.loom)).size, gone: new Set(F.map((x) => x.loom).filter((l) => !L.some((x) => x.loom === l))).size, pf: F.length ? pfNote([date]) : ''} : null;
}
function pageErpm() {
  const s = el('section', {class: 'page', id: 'erpm'}), C = erpmCards();
  s.append(el('div', {}, el('h2', {text: `Effective RPM, ${wLabel()} looms, ${dfmt(D.latest)}`}),
    el('p', {class: 'lead', text: `Effective RPM = RPM × efficiency ÷ 100: the picks a loom actually makes per minute of run plus stop time, so it counts speed and stoppages together. Benchmark is the 90th percentile of each head group's loom-days (Running only: no changeover shifts, no beam stops), best is its highest loom-day, and the target is ${f0(erpmTgt() * 100)}% of your target RPM. Every loom brought up to its reference adds picks directly. Picks count double panna on 280 cm. Click any benchmark or best figure to see the loom runs behind it.`})));
  s.append(...['wif', 'vs', 'real', 'cmp', 'trend', 'pday'].map((k) => C[k] && C[k]()).filter(Boolean));
  return s;
}
// The tab's cards, each a function that draws it (MB9, as pressCards); real: only for the people who see realisation
function erpmCards() {
  const C = {};
  const recs = latestRecs().map((x) => ({x, ...erpmRefs(x)}));
  const day = erpmDay(D.latest);
  const money = typeof fxOn === 'function' && fxOn();
  const nT = Object.keys(TG).filter((k) => ok(TG[k].rpm)).length;
  const mode = modeSeg(EMODE, (v) => { EMODE = v; vcSet('w2-erpm-ref', v); }, nT, 'Reference effective RPM');
  const below = recs.filter((r) => ok(r.ref) && r.x.erpm < r.ref - tolRpm(r.ref));
  const noRef = recs.filter((r) => !ok(r.ref)).length;
  const lk = (p) => f2(p / PICK_LAKH);
  if (typeof wkPut === 'function') {   // Round J: the tiles and the reference table, for their Working
    const L0 = (D.loomdays || []).filter((x) => x.date === D.latest && inW(x.width) && x.run > 0), A0 = agg(L0);
    const T = L0.map((x) => ({x, r: erpmRefs(x)})).filter((o) => o.r.gain > 0).sort((a, b) => b.r.gain - a.r.gain)
      .map((o) => ({loom: o.x.loom, q: loomQTxt(o.x.loom, o.x.date), ref: o.r.after, now: o.x.erpm, min: o.x.run + o.x.stop, pf: pf(o.x.width, o.x.hg)}));
    wkPut('A2:erpm', A0 ? {picks: A0.picks, tot: A0.run + A0.stop} : null);
    wkPut('F1:now', day ? {now: day.now} : null); wkPut('F1:after', day ? {now: day.now, gain: day.gain} : null); wkPut('F1:gain', day ? {gain: day.gain, terms: T} : null);
    const r0 = recs.slice().sort((a, b) => b.ex - a.ex || a.x.erpm - b.x.erpm || a.x.loom - b.x.loom).find((r) => ok(r.ref));
    wkPut('F2', r0 ? {loom: r0.x.loom, q: loomQTxt(r0.x.loom, r0.x.date), ref: r0.ref, now: r0.x.erpm, min: r0.x.run + r0.x.stop, pf: pf(r0.x.width, r0.x.hg)} : null);
    const o = r0 && money && typeof fxLd === 'function' ? fxLd(r0.x.date, r0.x.loom, r0.x.hg) : null;
    wkPut('F2m', o && o.real_pp != null && r0.ex > 0.5 ? {loom: r0.x.loom, q: loomQTxt(r0.x.loom, r0.x.date), picks: r0.gain / 39.37, pp: o.real_pp} : null);
  }
  const kp = (label, big, unit, note) => el('div', {}, el('div', {class: 'kpi'}, el('div', {class: 'label', text: label}), el('div', {class: 'big'}, ...big, el('small', {text: unit})), note ? el('div', {class: 'note', text: note}) : null));
  C.wif = () => card('If every loom ran at its reference effective RPM', EMODE === 'bm' ? 'Head group benchmark (90th percentile)' : EMODE === 'tgt' ? `Target (${f0(erpmTgt() * 100)}% of target RPM) where you set one, benchmark otherwise` : REF_NOTE[EMODE],
    el('div', {class: 'toolbar'}, mode),
    el('div', {class: 'kpis'},
      kp('Effective RPM now', [f0(day && day.erpm)], 'RPM', `all ${day ? day.n : 0} looms that ran${goneTxt(day, 'not in this RPM')}, picks ÷ (run + stop) minutes`),
      kp('Picks now', [lk(day && day.now)], 'lakh', (day && day.pf) || 'in the day'),
      kp('Picks after the work', [lk(day && day.after)], 'lakh', 'each loom at or above its reference'),
      kp('Picks gained', [lk(day && day.gain)], 'lakh', day && day.now ? `${f1(100 * day.gain / day.now)}% more output` : null),
      ...(money && typeof fxErpmRealTiles === 'function' ? fxErpmRealTiles(recs, kp) : [])),   // 12 Nov 2026: realisation now and after the work (owner)
    el('p', {class: 'note', text: `Each loom below its reference is brought up to it; looms already above stay where they are. ${below.length} loom${below.length === 1 ? ' is' : 's are'} below reference by more than ${S().tol_rpm_pct}%.${noRef ? ` ${noRef} loom${noRef === 1 ? ' has' : 's have'} no head group or benchmark and stay as they are.` : ''}`}),
    typeof fxMixNote === 'function' ? fxMixNote(D.latest) : null);   // R2: best loom type × product mix (owner, analysis on)

  const sorted = recs.slice().sort((a, b) => b.ex - a.ex || a.x.erpm - b.x.erpm || a.x.loom - b.x.loom);
  // BM2: this card and Reference vs running effective RPM share one period (Last day to begin with = the day's records, as before)
  const ehg = bv('erpm') === 'hg';   // 12 Nov 2026: loom-wise or head-group-wise
  const PV = perOf('erpmcmp', EVIEW === 'loom'), PE = perOf('erpmcmp', !ehg), EP = !PE.one, eRecs = EP ? erpmPer(PE) : recs, eSorted = EP ? eRecs.slice().sort((a, b) => b.ex - a.ex || a.x.erpm - b.x.erpm || a.x.loom - b.x.loom) : sorted, lw = EP ? 'loom rows' : 'looms';
  const eBar = (P = PE, on = !ehg) => lPerBar('erpmcmp', P.all, {P, lw: on, beamAlso: 'the other comparison cards too, on their Loom-wise view', label: money ? 'Period for the comparison cards' : 'Period for both comparison cards', also: money ? 'the three comparison cards here' : 'this card and the other comparison card here'});
  const eNote = (add, P = PE) => !P.one ? el('div', {}, perRowsNote(P, {add}), P.beam ? perBeamNote(P.beam) : null) : null;
  const eHgRows = () => {
    const by = new Map();
    for (const r of eRecs) { if (r.x.hg === 'Unassigned') continue; const k = key(r.x.width, r.x.hg); if (!by.has(k)) by.set(k, []); by.get(k).push(r.x); }
    return [...by.values()].map((L) => {
      const x0 = L[0], A = agg(L), b = bench(x0.width, x0.hg) || {};
      const bm = ok(b.erpm) ? b.erpm : null, best = bestVal(x0.width, x0.hg, 'erpm'), tg = tgtE(x0.width, x0.hg), ref = refOf(EMODE, bm, best, tg);
      return {label: `${x0.hg} · ${x0.width}`, v: A.erpm, bm, best, tg, ref, ex: ok(ref) ? Math.max(0, ref - A.erpm) : 0, open: () => openHg(x0.hg, x0.width, D.latest),
        tip: `${x0.hg}, ${x0.width} cm: ${f0(A.erpm)} effective RPM now · benchmark ${f0(bm)}${ok(best) ? ` · best ${f0(best)}` : ''}${ok(tg) ? ` · target ${f0(tg)}` : ''} · ${A.looms} looms`};
    }).sort((a, b) => b.ex - a.ex || a.label.localeCompare(b.label));
  };
  const fs = hgfKeep(eSorted, (r) => r.x), hx = eRecs.map((r) => r.x);   // Round L1: the head group filter (loom-wise only, rule 8)
  const eRows = ehg ? eHgRows() : fs.map((r) => ({...r, v: r.x.erpm}));
  C.vs = () => cardFn(() => card(`Current vs benchmark, best and target, ${ehg ? 'by head group' : 'by loom'}`,   /* K chain R3: Show all and the bullet reference redraw this card alone */ ehg ? `${eRows.length} head groups, in the Sorting basis order` : EALL || fs.length <= 25 ? `All ${fs.length} ${lw}, in the Sorting basis order` : `First 25 of ${fs.length} ${lw}, in the Sorting basis order`,
    el('div', {class: 'toolbar'}, bvSeg('erpm'), hgfBar(hx, {hgView: ehg})), eBar(),
    !ehg && !eRows.length && hgf() ? perHgfEmpty(PE) : EP && !eRows.length ? perEmpty(PE) : eRows.length ? refBars(eRows, {limit: ehg || EALL ? 0 : 25, step: 50, labelEvery: 100, axis: 'Effective RPM, picks per minute of run + stop time', axisShort: 'Effective RPM', aria: `Effective RPM ${ehg ? 'by head group' : 'per loom'}: current against benchmark, best and target`, dec: 0, exSign: '−',
      gapId: ehg ? 'erpm-hg' : 'erpm-loom', refDefault: EMODE === 'tgt' ? 'tg' : EMODE, refName: REF_NAME[EMODE], unit: 'effective RPM', legend: chartLegend('effective RPM', '−n after the value = effective RPM short of the reference')}) : el('div', {class: 'empty', text: 'No loom with a head group ran on this day. Next: pick another day or period.'}),
    ehg || fs.length <= 25 ? null : el('button', {class: 'link', type: 'button', text: EALL ? 'Show the first 25' : `Show all ${fs.length} ${lw}`, onclick: (e) => { EALL = !EALL; redrawCard(e.currentTarget); }}), eNote('')));
  if (money && typeof fxErpmRealCard === 'function') C.real = () => fxErpmRealCard(recs);   // 12 Nov 2026: realisation against benchmark, best and target (owner)

  C.cmp = () => {   // WD3: this card on its own view's period
  const PE = PV, EP = !PE.one, eRecs = EP ? erpmPer(PE) : recs, eSorted = EP ? eRecs.slice().sort((a, b) => b.ex - a.ex || a.x.erpm - b.x.erpm || a.x.loom - b.x.loom) : sorted, fs = hgfKeep(eSorted, (r) => r.x), hx = eRecs.map((r) => r.x), bp = !!PE.beam;
  const view = el('div', {class: 'seg', role: 'group', 'aria-label': 'View'},
    el('button', {type: 'button', 'aria-pressed': EVIEW === 'loom' ? 'true' : 'false', text: 'Loom-wise', onclick: () => { EVIEW = 'loom'; vcSet('w2-erpm-view', 'loom'); render(); }}),
    el('button', {type: 'button', 'aria-pressed': EVIEW === 'quality' ? 'true' : 'false', text: 'Quality-wise', onclick: () => { EVIEW = 'quality'; vcSet('w2-erpm-view', 'quality'); render(); }}));
  const inW1 = bp ? 'a day it ran' : EP ? 'in the period' : 'in the day', eP = {from: PE.days[0], to: PE.days[PE.n - 1]};   // BM2
  // MB15A: on a new page the same rupees a day, by the savings rule, under each and in all
  const ruleA = (v, keep, o) => { const a = v / npDaysP(PE.days).w, L = bp ? [] : npRuleL(a, PE.days, keep, o); return L.length ? [EP && PE.n > 1 ? `${npRs(a)} a day${o && o.one ? ' of the period' : ''}` : null, ...L].filter(Boolean) : []; };
  const ruleE = (q, one) => (v) => ruleA(v, (x) => x.width === q.width && x.hg === q.hg && (!one || +x.loom === +q.loom), {one});
  const eAll = !money || !npIs() || bp ? null : fxErpmRs(EP ? (EVIEW === 'loom' ? fs : eRecs).flatMap((r) => r.gains) : EVIEW === 'loom' ? fs : eRecs, EP ? eP : null), eAllL = eAll && eAll.n ? ruleA(eAll.rs, (x) => inW(x.width) && (EVIEW !== 'loom' || !hgf() || hgfIn(x, hgf())), {own: EVIEW === 'loom' && hgf() ? 'their own picks' : npOwn()}) : [];
  let body;
  if (EVIEW === 'loom') {
    const shMax = gapMax(fs.map((r) => ok(r.ref) && r.ex > 0.5 ? r.ex : 0));   // Round C3 (audit #43)
    body = table(['Loom', 'Head group', ['RPM', 'machine picks/min'], ['Eff', '%'], ['Now', 'effective RPM'], ['Reference', EMODE === 'tgt' ? `target, ${f0(erpmTgt() * 100)}% of target RPM` : `effective RPM, ${REF_NAME[EMODE]}`], ['Shortfall', 'effective RPM below reference'], ['Picks short', `lakh ${inW1}`], ...(money ? [['Lost realisation', `₹ ${inW1}`]] : []), 'Status'],
      fs.map((r) => {
        const st = ok(r.ref) && r.x.erpm < r.ref - tolRpm(r.ref) ? el('span', {class: 'pill warn', text: 'below reference'}) : !ok(r.ref) ? el('span', {class: 'pill muted', text: 'no reference'}) : '';
        return [perLink(r.x), el('span', {style: 'white-space:nowrap;display:block'}, hgLink(r.x.hg, r.x.width, r.x.date), el('div', {class: 'note', text: `${r.x.width} cm ${r.x.type}`})), f0(r.x.rpm), f1(r.x.eff), f0(r.x.erpm),
          refCell(EMODE, r.bm, r.best, r.tg, f0, () => bmBtn(f0(r.bm), r.x.width, r.x.hg, 'erpm'), () => bmBtn(f0(r.best), r.x.width, r.x.hg, 'erpm', {kind: 'best'}), true),
          ok(r.ref) ? gapCell(r.ex > 0.5 ? '−' + f0(r.ex) : '0', r.ex > 0.5 ? r.ex : 0, shMax, {one: true, tone: 'bad'}) : sortAs('0', null), (EP ? r.gain > 0 : r.ex > 0.5) ? lk(r.gain) : '0', ...(money ? [EP ? fxErpmHgCell(r.gains, eP, bp ? r.x.bp : null, bp ? (v) => npRuleOwn(v, r.x.recs.filter((y) => fxPerPp(eP).has(`${y.date}|${y.loom}|${y.hg}`))) : ruleE(r.x, true)) : npIs() ? fxErpmHgCell(r.ex > 0.5 ? [r] : [], null, null, ruleE(r.x, true)) : fxErpmCell(r.x, r.ex > 0.5 ? r.gain : 0)] : []), st];
      }), money ? [2, 3, 4, 5, 6, 7, 8] : [2, 3, 4, 5, 6, 7]);
  } else {
    const by = new Map();
    for (const r of eRecs) { const k = key(r.x.width, r.x.hg); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
    const tot = eRecs.reduce((a, r) => a + r.gain, 0);
    const rows = [...by.values()].map((R) => {
      const x0 = R[0].x, A = agg(R.map((r) => r.x)), b = bench(x0.width, x0.hg) || {}, has = x0.hg !== 'Unassigned';
      return {x0, R, A, bm: has && ok(b.erpm) ? b.erpm : null, best: has ? bestVal(x0.width, x0.hg, 'erpm') : null, tg: has ? tgtE(x0.width, x0.hg) : null,
        gain: R.reduce((a, r) => a + r.gain, 0), under: R.filter((r) => ok(r.ref) && r.x.erpm < r.ref - tolRpm(r.ref)).length};
    }).sort((a, b) => b.gain - a.gain);
    body = table(['Head group', ['Looms', 'ran'], ['RPM', 'machine picks/min'], ['Eff', '%'], ['Now', 'effective RPM'], ['Reference', EMODE === 'tgt' ? `target, ${f0(erpmTgt() * 100)}% of target RPM` : `effective RPM, ${REF_NAME[EMODE]}`], ['Looms below', 'reference'], ['Gained if fixed', EP ? 'lakh picks in the period' : 'lakh picks'], ...(money ? [['Lost realisation', `₹ ${inW1}`]] : []), ['Share of gain', '%']],
      rows.map((r) => [el('span', {}, hgLink(r.x0.hg, r.x0.width, D.latest), el('div', {class: 'note', text: r.x0.width + ' cm'})), r.A.looms, f0(r.A.rpm), f1(r.A.eff), f0(r.A.erpm),
        refCell(EMODE, r.bm, r.best, r.tg, f0, () => bmBtn(f0(r.bm), r.x0.width, r.x0.hg, 'erpm'), () => bmBtn(f0(r.best), r.x0.width, r.x0.hg, 'erpm', {kind: 'best'}), true),
        r.under, lk(r.gain), ...(money ? [EP ? fxErpmHgCell(r.R.flatMap((y) => y.gains), eP, null, ruleE(r.x0)) : fxErpmHgCell(r.R, null, null, ruleE(r.x0))] : []), tot > 0 ? f0(100 * r.gain / tot) : '0']), money ? [1, 2, 3, 4, 5, 6, 7, 8, 9] : [1, 2, 3, 4, 5, 6, 7, 8]);
  }
  return card('Reference vs running effective RPM', EVIEW === 'quality' ? 'Fixing one quality adds its own share of picks straight away' : bp ? 'Each loom since its own beam changeover; picks short = a day it ran: each day\'s shortfall × (run + stop) minutes added, ÷ the days it ran that quality, double panna on 280 cm' : EP ? `${PE.span}; picks short = each day's shortfall × (run + stop) minutes, added, double panna on 280 cm` : 'Latest day; picks short = shortfall × (run + stop) minutes, double panna on 280 cm',
    el('div', {class: 'toolbar'}, view, modeSeg(EMODE, (v) => { EMODE = v; vcSet('w2-erpm-ref', v); }, nT, 'Reference effective RPM', true), hgfBar(hx, {hgView: EVIEW === 'quality' && 'Quality-wise'})), eBar(PE, EVIEW === 'loom'), EVIEW === 'loom' && !fs.length && hgf() ? perHgfEmpty(PE) : EP && !eRecs.length ? perEmpty(PE) : body,
    eNote(' Shortfall is the reference less the row\'s own average; Picks short adds each day\'s own shortfall, so a loom short on some days only can show picks short with little or no Shortfall.', PE), eAllL.length ? el('p', {class: 'note svall'}, 'Lost realisation in all: ', el('b', {text: fxMoney(eAll.rs)}), ` ${inW1} · ${eAllL.join(' · ')}${eAll.n < eAll.m ? ` · ${eAll.n} of ${eAll.m} ${EP ? 'loom-days' : 'looms'} priced` : ''}`) : null, money ? el('p', {class: 'note', text: 'Lost realisation = the picks short × that loom-day\'s realisation per pick (sale value at prevailing rate less standard yarn cost, As sold, from the Realisation tab); a loom-day it cannot price says so.'}) : null);
  };

  C.trend = () => cardFn(() => trendCard('erpm', trDefault(recs.map((r) => ({x: r.x, w: r.gain})), EVIEW, sorted[0] && sorted[0].x)));   // K chain R3
  C.pday = () => cardFn(() => {   // K chain R3: Picks by day's own period redraws it alone
    const pAll = (D.complete_days || []).slice().sort(), hist = lDays('erpmday', pAll).slice().reverse().map((d) => ({d, c: erpmDay(d)})).filter((h) => h.c);
    // Round C3 (audit #36): above the table, each day's picks now with the picks gained at the reference stacked on top
    const hc = hist.slice().reverse();
    return card('Picks by day', 'Both shifts; "at reference" uses today\'s benchmarks, best and targets for every day', lPerBar('erpmday', pAll),
      hc.length ? hlStack({dates: hc.map((h) => h.d), fmt: (v) => f2(v), aria: 'Picks by day: picks now and the picks gained at the reference, lakh', onPick: (d) => openDayAny(d),
        layers: [{name: 'Picks now', color: 'var(--bar)', vals: hc.map((h) => h.c.now / PICK_LAKH)}, {name: `Gained at the ${REF_NAME[EMODE]}`, color: CC[0], vals: hc.map((h) => h.c.gain / PICK_LAKH)}]}, 'erpmday') : null,
      !hc.length ? el('p', {class: 'note', text: 'No complete day in this period. Next: pick a longer period.'}) : null,
      hc.length ? el('p', {class: 'note', text: 'Each bar is the day\'s picks now (lime) with the picks every loom would add at its reference on top; the total is the picks at the reference. Tap a bar to open that day. Next: switch the reference ' + (!npIs() ? 'at the top of the tab.' : `on If every loom ran at its reference effective RPM, under All analysis on ${npMeas() === 'rpm' || npMeas() === 'erpm' ? 'this page' : 'Floor, Effective RPM'}.`)}) : null,
      table(['Date', ['Effective RPM', 'all looms'], ['Picks now', 'lakh'], ['At reference', 'lakh'], ['Gained', 'lakh'], ['Gain', '% of picks']],
        hist.map((h) => [dfmt(h.d), f0(h.c.erpm), lk(h.c.now), lk(h.c.after), lk(h.c.gain), f1(100 * h.c.gain / h.c.now)]), [1, 2, 3, 4, 5]));
  });
  return C;
}

// ---------------------------------------------------------------- Stops (CQ chain CQ3, Divyam 23 Dec 2026; plan 2026-12-23_clean-quality-and-weft-plan.md
// sections 4 and 8). The tab that was Utilisation (its id is still utilisation, so kept links hold): weft first, because it is the stop the floor can do most
// about. Bars and small columns, one colour for weft and greys for the rest; a grade is a letter with its colour. Minutes, breaks and picks to every role,
// rupees to the people who see realisation. Every figure is calc.js's (stopParts, wfGrades, wfQuals, wfBehind).
const ST_NAME = {run: 'Running', weft: 'Weft stops', warp: 'Warp stops', beam: 'Beam stops', other: 'Other stops', off: 'Powered down', ns: 'Stopped, cause not told', miss: 'Reading missing'};
const ST_COL = {run: 'var(--st-run)', weft: 'var(--u-weft)', warp: 'var(--st-warp)', beam: 'var(--st-beam)', other: 'var(--st-other)', off: 'var(--st-off)', ns: 'var(--st-ns)', miss: 'var(--st-miss)'};
const ST_LOST = ['warp', 'beam', 'other', 'off', 'ns'];   // Other lost time: everything but weft, which has its own cards
let STSEL = 'weft', STLOOM = null, WFVIEW = 'yarn', WFALL = false;
vcReg('w2-weft-why', (v) => { if (['yarn', 'beam', 'line', 'restart'].includes(v)) WFVIEW = v; });
const stMoney = () => typeof fxOn === 'function' && (fxOn() || npPart() && fxAnalysisOn());   // MB14: in the first draw the rupees show as loading
const stDays = () => (D.complete_days || []).filter((d) => d <= D.latest).slice().sort();
const stSpan = (d) => !d.length ? 'no day' : d.length === 1 ? dfmt(d[0]) : `${dfmt(d[0])} – ${dfmt(d[d.length - 1])}`;
const wfBadge = (g, title) => el('span', {class: 'gr g' + g, title: title || `Grade ${g}: ${WF_WORD[g]}`, 'aria-label': `Grade ${g}, ${WF_WORD[g]}`, text: g});
const wfKeep = (r) => { const f = hgf(); return inW(r.w) && (!f || (f.hg === r.hg && f.w === String(r.w))); };
const wfRun = (c) => c ? `Running only, without the first ${CQ_START} shifts after a new beam` : 'as run: this day\'s data does not hold each shift\'s rows';
const wfEst = (r) => r.est ? ' (estimated)' : '';
// WD2 (spec 6b): picks lost in words: a loom or a day in whole picks, a quality, yarn, width or the floor in lakh; at or below the benchmark "none"; not known "—"
const lostPk = (v) => !ok(v) ? '—' : !(v > 0) ? 'none' : v < 0.5 ? 'under 1' : fwN(v);
const lostLk = (v) => !ok(v) ? '—' : !(v > 0) ? 'none' : v < 0.0005 ? 'under 0.001' : pn(v, 3);
const lostTxt = (v) => !ok(v) ? 'picks lost not known' : !(v > 0) ? 'no picks lost' : `${lostPk(v)} picks lost a day`;
const LOST_WHAT = 'Picks lost = what the loom would have woven, at its own RPM, in the time its breaks above the benchmark took';
// The rows of the 14 days with the owner's rupees: the picks lost × the loom's own realisation per woven pick on that quality over the same days (null = not priced); rs a day it
// ran, beside the loom's own picks lost; rsg over the 14 days, which add up to a quality's
function wfRows() {
  const G = wfGrades(D, D.latest), A = stMoney() && typeof fxAllAt === 'function' ? fxAllAt(G.from, G.to) : null, pp = A ? wfPp(A.filter((r) => r.date >= G.from && r.date <= G.to)) : null;
  for (const r of G.rows) { const q = pp && pp.get(`${r.l}|${r.w}|${r.hg}`); r.pp = q ? q.pp : null; r.rs = q && ok(r.lost) ? r.lost * q.pp / 100 : null; r.rsg = q && ok(r.gain) ? r.gain * 1e5 * q.pp / 100 : null; r.gp = q ? q.gp / q.picks : 0; }
  return {G, money: !!pp};
}
const wfRs = (R) => { const v = R.map((r) => r.rsg).filter(ok); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
const wfRsCell = (v) => ok(v) ? sortAs(el('span', {text: fxMoney(v)}), v) : sortAs(el('span', {class: 'pill muted', text: 'not priced', title: 'No priced loom-day in the 14 days. Next: see Coverage on the Realisation tab.'}), null);
const wfPast = () => typeof latestDay === 'function' && D.latest < latestDay() ? ' An earlier day is picked, so the benchmark reads only the days still held up to it and can differ from what it was then.' : '';
const wfBenchTxt = (B) => `The benchmark is the lowest ${WF.win}-day average any one loom of the quality reached in the last ${WF.hold} days (${stSpan([B.from, B.to])}), worked again every day. A loom needs ${WF.days} clean days and ${WF.lakh} lakh machine picks in those ${WF.win} days, for a benchmark and for a grade. With under ${WF.looms} such looms it is estimated: the best tenth of all looms at that width, or its own best loom if lower.${wfPast()}`;
// Which loom and days set a benchmark (B: wfBench.of): beside its quality, or in a sentence with it (q)
const wfSetTxt = (B, hg) => !B ? '' : B.loom == null ? '' : `Loom ${B.loom}${hg ? ` (${hg})` : ''}, ${B.a === B.z ? dfmt(B.a) : `${B.a.slice(0, 7) === B.z.slice(0, 7) ? +B.a.slice(8) : dfmt(B.a)} – ${dfmt(B.z)}`}${B.days < WF.few ? `, on ${B.days} days` : ''}`;
const wfMoveTxt = (w, hg, cause) => { const m = wfMove(D, D.latest, w, hg, cause); return m ? `${f2(m.from)} → ${f2(m.to)} on ${dfmt(D.latest)}: ${m.why}` : ''; };
// 14 daily rates as small columns, the benchmark a line; a day over 2 times it in full colour; a day with under 2 lakh picks a gap
function wfCols(r) {
  const at = new Map(r.R.map((x) => [x.d, x])), lostOn = (d) => { const W = r.b ? wfGain(wfSum([at.get(d)]), r.b) : null; return W ? `, ${W.fp > 0 ? `${lostPk(W.fp / 39.37)} picks lost` : 'no picks lost'}` : ''; };
  // Divyam, 30 Dec 2026: a day of one loom is its number of breaks (of the shifts its grade counts); the dashed line, what the benchmark allows on that day's picks
  const cnt = r.day.map(([d, x]) => ok(x) ? at.get(d).wb : null), al = r.day.map(([d, x]) => ok(x) ? brkAllowed(r.b, at.get(d).p) : null), W0 = 7, H = 26, top = Math.max(...cnt.filter(ok), ...al.filter(ok).map((x) => x * 1.2), 1e-9), s = svgEl('svg', {class: 'wfcols', width: r.day.length * W0, height: H, viewBox: `0 0 ${r.day.length * W0} ${H}`, role: 'img',
    'aria-label': `Weft breaks by day: ${r.day.map(([d], i) => `${dfmt(d)} ${ok(cnt[i]) ? f0(cnt[i]) : 'no figure'}`).join(', ')}`});
  r.day.forEach(([d, x], i) => { const h = ok(x) ? Math.max(1, (H - 2) * cnt[i] / top) : 0;
    s.append(tip(svgEl('rect', ok(x) ? {x: i * W0 + 1, y: H - h, width: W0 - 2, height: h, style: `fill:var(--u-weft);opacity:${r.b && x > WF.often * r.b ? 1 : 0.42}`} : {x: i * W0 + 2, y: H - 2, width: W0 - 4, height: 1.5, style: 'fill:var(--muted-2)'}), `${dfmt(d)}: ${ok(x) ? `${f0(cnt[i])} weft break${cnt[i] === 1 ? '' : 's'}${ok(al[i]) ? `, the benchmark allows ${f1(al[i])}` : ''}${lostOn(d)}` : 'under 2 lakh machine picks on this quality'}`)); });
  al.forEach((x, i) => { if (ok(x)) s.append(svgEl('line', {x1: i * W0, x2: (i + 1) * W0, y1: H - (H - 2) * x / top, y2: H - (H - 2) * x / top, style: 'stroke:var(--ink);stroke-width:1;stroke-dasharray:3 2'})); });
  return s;
}
// What to look at first on a loom over its benchmark: most of the quality's looms over it points to the yarn, a slow restart to the loom's own weft gear, else its settings
function wfNext(r, Q) {
  const g = Q.rows.filter((x) => x.g), bad = g.filter((x) => 'DE'.includes(x.g)).length, slow = r.A.mpb != null && Q.mpb != null && r.A.mpb > 1.25 * Q.mpb;
  const t = g.length >= 3 && bad >= g.length / 2 ? `${bad} of the ${g.length} looms graded on ${r.hg} are D or E: check the weft yarn first, then the loom` : g.length >= 2 ? `${g.length - bad} of the ${g.length} looms graded on ${r.hg} are better than D: check this loom's weft settings against theirs` : 'no other loom graded on this quality: check the weft yarn and this loom\'s settings';
  return t + (slow ? `. Each stop takes ${f1(r.A.mpb)} min, against ${f1(Q.mpb)} on the quality: see why it restarts slowly` : '');
}
const wfTip = (r) => `${loomQ(r.l, D.latest)}: ${brkF(r.A.rate, r.A.k)} weft breaks a day on ${r.hg}: ${f0(r.A.wb)} in all ÷ ${f2(r.A.p / 1e5)} lakh machine picks = ${f2(r.A.rate)} per 100k machine picks${r.b ? `, ${bkTimesW(r.A.rate / r.b)} its benchmark of ${f2(r.b)}, or ${brkF(r.b, r.A.k)} a day${wfEst(r)}` : ''}`;

function stops24Card() {
  const all = stDays(), days = lDays('st24', all), rows = stopDays(D, days, inW), title = 'Where the 24 hours went', bar = lPerBar('st24', all), money = stMoney();
  const sub = `${stSpan(days)} · ${wLabel()} · every loom's 1,440 minutes a day, by what it was doing`;
  if (!rows.length) return card(title, sub, bar, el('p', {class: 'empty', text: 'No loom record on these days. Next: pick another period above.'}));
  const pace = stopPace(D), F = money && typeof fxPace === 'function' ? fxPace() : null, val = new Map(STOP_PARTS.map((k) => [k, {p: 0, rs: 0, gap: 0, by: new Map()}]));
  for (const r of rows) { const c = pace(r.l, r.d); for (const k of STOP_PARTS) { const m = r.P[k]; if (!(m > 0)) continue; const v = val.get(k), o = v.by.get(r.l) || {m: 0, p: 0, rs: null}; o.m += m;
    if (k === 'miss') { v.by.set(r.l, o); continue; }   // MB2: it wove in those hours, so nothing was lost
    if (c) { const p = m * c.ppm; v.p += p; o.p += p; const pp = F ? F(r.l, c.hg, r.d) : null; if (pp != null) { const x = p / FC_PICKS_PER_INCH * pp / 100; v.rs += x; o.rs = (o.rs || 0) + x; v.priced = true; } else v.gap += m; } else v.gap += m; v.by.set(r.l, o); } }
  const T = stopSum(rows), tot = STOP_PARTS.reduce((a, k) => a + T[k], 0), ws = ['190', '280'].filter((w) => rows.some((r) => r.w === w)), used = STOP_PARTS.filter((k) => T[k] > 0.5), sel = used.includes(STSEL) && STSEL !== 'run' ? STSEL : null;
  const pick = (k) => k === 'run' ? null : (e) => { STSEL = STSEL === k ? null : k; redrawCard(e.currentTarget); };
  if (typeof wkPut === 'function') { wkPut('H1', {span: stSpan(days), parts: used.map((k) => ({n: ST_NAME[k], m: T[k]})), tot});
    const o = rows.filter((r) => r.P.off > 0).sort((a, b) => b.P.off - a.P.off)[0], c = o && pace(o.l, o.d), pp = c && F ? F(o.l, c.hg, o.d) : null; wkPut('H2', pp != null ? {loom: o.l, q: loomQTxt(o.l, o.d), off: o.P.off, rpm: c.ppm / pf(c.w, c.hg), pf: pf(c.w, c.hg), pp} : null); }
  const bars = ws.map((w) => { const t = stopSum(rows.filter((r) => r.w === w)), s = STOP_PARTS.reduce((a, k) => a + t[k], 0), n = new Set(rows.filter((r) => r.w === w).map((r) => r.l)).size;
    return el('div', {class: 'stw'}, el('div', {class: 'note', text: `${w} cm · ${n} looms · ${f0(s / 60)} loom-hours`}),
      segBar(used.map((k) => ({label: ST_NAME[k], v: t[k], color: ST_COL[k], text: `${f1(100 * t[k] / s)}%`, on: k === sel, onClick: pick(k)})), {aria: `Where the 24 hours went, ${w} cm`, nokey: true})); });
  const btn = (k) => k === 'run' ? el('span', {}, el('span', {class: 'sq', style: `background:${ST_COL[k]}`}), ' ' + ST_NAME[k]) : el('button', {type: 'button', class: 'link stpick', 'aria-pressed': k === sel ? 'true' : 'false', onclick: pick(k)}, el('span', {class: 'sq', style: `background:${ST_COL[k]}`}), ' ' + ST_NAME[k]);
  // MB15A: on a new page the same rupees a day, by the savings rule
  const rule24 = (v) => { const a = v / npDaysP(days).w, L = npRuleL(a, days, (x) => inW(x.width), {own: npOwn()}); return L.length ? [days.length > 1 ? `${npRs(a)} a day` : null, ...L].filter(Boolean).map((x) => el('div', {class: 'note', text: x})) : null; };
  const t = actTable('st24', ['What', ['Hours', 'loom-h'], ['Share', '% of the 24 h'], ['Picks not woven', 'lakh'], ...(money ? [['Realisation not made', '₹']] : [])],
    used.map((k) => { const v = val.get(k); return [[btn(k), fwN(T[k] / 60, 1), f1(100 * T[k] / tot), k === 'run' || k === 'miss' ? '—' : f2(v.p / PICK_LAKH), ...(money ? [k === 'run' || k === 'miss' ? '—' : v.priced ? el('span', {}, fxMoney(v.rs), rule24(v.rs)) : 'not priced'] : [])], [ST_NAME[k], T[k], T[k], k === 'run' || k === 'miss' ? null : v.p, k === 'run' || k === 'miss' ? null : v.rs]]; }), money ? [1, 2, 3, 4] : [1, 2, 3],
    [el('b', {text: 'Total'}), el('b', {text: fwN(tot / 60, 1)}), el('b', {text: '100.0'}), '', ...(money ? [''] : [])]);
  // WD3 (spec 6a): the loom list alone can be since each loom's own beam changeover (hours and picks a day of its own period); the bars and the table stay on the card's period
  const lb = LPG['st24-looms'] === 'beam', LB = sel && lb ? perBeams() : null, wO = LB ? new Map() : null;
  if (LB) for (const r of stopDaysBeam(D, LB.on, inW)) { const m = r.P[sel]; if (!(m > 0)) continue; const o = wO.get(r.l) || {m: 0, p: 0, rs: null}, c = pace(r.l, r.d); o.m += m; if (c) { const p = m * c.ppm; o.p += p; const pp = F ? F(r.l, c.hg, r.d) : null; if (pp != null) o.rs = (o.rs || 0) + p / FC_PICKS_PER_INCH * pp / 100; } wO.set(r.l, o); }
  if (LB) for (const [l, o] of wO) { const p = LB.by.get(l); o.m /= p.w; o.p /= p.w; if (ok(o.rs)) o.rs /= p.w; o.bp = p; }
  const by = sel ? [...(LB ? wO : val.get(sel).by)].map(([l, o]) => ({l, ...o})).sort((a, b) => b.m - a.m || a.l - b.l) : [], ad = LB ? ' a day' : '', gaps = used.filter((k) => k !== 'run' && k !== 'miss' && val.get(k).gap > 1), H = beamHours(D), nb = days.filter((d) => !H.ok || !H.days.includes(d));
  return card(title, sub, bar, ...bars, t,
    sel ? el('div', {class: 'stby'}, el('p', {class: 'note'}, el('b', {text: ST_NAME[sel]}), `: the looms behind it, most hours first. Tap a bar for the loom; tap ${ST_NAME[sel]} again to close.`),
      el('div', {class: 'toolbar'}, bpSeg('st24-looms', 'the card\'s period', 'Card\'s period'), LB ? el('span', {class: 'note', text: LB.span}) : null),
      by.length ? hbars(by.map((o) => ({label: `Loom ${o.l}`, loom: o.l, v: o.m / 60, color: ST_COL[sel], text: `${f1(o.m / 60)} h`, ...(o.bp ? bpRow(o.bp) : {}), onClick: () => openLoom(o.l, days[days.length - 1]), title: `Loom ${o.l}${o.bp ? `, ${beamSince(o.bp)}` : ''}: ${f1(o.m / 60)} h${ad} of ${ST_NAME[sel].toLowerCase()}${sel === 'miss' ? '' : ` · ${LB ? `${lostPk(o.p / FC_PICKS_PER_INCH)}` : `${f2(o.p / PICK_LAKH)} lakh`} picks not woven${ad}${ok(o.rs) ? ` · ${fxMoney(o.rs)}${ad}` : ''}`}`})),
        {aria: `${ST_NAME[sel]} by loom, hours${ad}`, axis: LB ? 'Hours a day since its beam changeover' : 'Hours in the period', fmt: f1, labelW: 90, limit: 15, more: 'looms', nameLabel: 'Loom', sortLabel: `Hours${ad}`, sortId: 'st24-looms', ...(LB ? {sortBases: [bpSort]} : {})})
        : el('p', {class: 'empty', text: `${sel === 'beam' ? 'A beam stop ends with the next beam, so there are none since a beam changeover' : `No loom has ${ST_NAME[sel].toLowerCase()} since its beam changeover`}. Next: pick the card's period.`}),
      LB ? perBeamNote(LB) : null)
      : el('p', {class: 'note', text: 'Tap a part of a bar, or its name in the table, for the looms behind it.'}),
    T.miss > 0.5 ? el('p', {class: 'note', text: `${ST_NAME.miss}: ${f1(T.miss / 60)} h, ${pfNote(days).replace(/^incl\. /, '')}. The loom sent no reading for the shift, and the costing file gives it metres, so it was not powered down; how it ran is not known. Next: ${isPlant() ? 'tell the owner' : 'see Missed loom readings on Data health'}.`}) : null,
    T.ns > 0.5 ? el('p', {class: 'note', text: `${ST_NAME.ns}: ${f1(T.ns / 60)} h stopped on loom-days whose file has no warp or weft minutes, or more of them than it stopped. Next: check those looms' shift files on Data health.`}) : null,
    nb.length ? el('p', {class: 'note', text: `No beam balance file for ${nb.length > 4 ? `${nb.length} of these days` : nb.map(dfmt).join(', ')}, so a beam stop on ${nb.length === 1 ? 'that day' : 'those days'} sits inside warp, other stops and powered down. Next: ${beamSave()}.`}) : null,
    money && gaps.length ? el('p', {class: 'note', text: `Not in the rupees: ${gaps.map((k) => `${ST_NAME[k].toLowerCase()} ${f1(val.get(k).gap / 60)} h`).join(', ')}, on looms with no priced loom-day. Next: see Coverage on the Realisation tab.`}) : null,
    ...notePh(`The parts add up to each loom's run, stopped and powered-down minutes. A beam stop (a fall or a change) is taken out of warp stops, other stops and powered down and shown on its own, so Powered down here is less than the tile on Actions when a loom was off for its beam. Picks not woven = the minutes × the picks a minute the loom wove that day (its latest day before, when it did not run).${money ? ' Realisation not made = those picks at the loom\'s realisation per woven pick on that quality (the day\'s own, else its latest priced day), As sold: it is not a cost saved, and never add it to Realisation lost to beam stops, which counts the same hours.' : ''}`,
      'The parts add up to every loom\'s 24 h. A beam stop is out of the other parts. Picks not woven = the minutes at the loom\'s own picks a minute. More in the Guide, under Stops.'));
}
// A quality's looms by grade as one bar, a part a grade, each with its letter and count; WD2 (spec 4): a part opens that grade's looms under the row, again closes them
let WFO = null;   // {k: 'width|quality', g: 'A'…'E', 'no' or 'all'}: one quality and one grade open at a time
const wfTap = (k, g) => (e) => { WFO = WFO && WFO.k === k && WFO.g === g ? null : {k, g}; redrawCard(e.currentTarget); };
// A grade with no looms on the day shown is not open (MB13B: a link, or a day changed, left it open on none, and the page stopped)
const wfHas = (q, g) => g === 'all' || (g === 'no' ? q.no : q.n[WF_LET.indexOf(g)]) > 0, wfOpen = (q) => WFO && WFO.k === `${q.w}|${q.hg}` && wfHas(q, WFO.g) ? WFO.g : null;
function wfMix(q) {
  const k = `${q.w}|${q.hg}`, on = wfOpen(q), part = (g, n, cls, txt, say) => n ? el('button', {type: 'button', class: `gr ${cls}${on === g ? ' on' : ''}`, style: `flex:${n} 1 0`, 'aria-expanded': on === g ? 'true' : 'false', title: say, 'aria-label': `${say}, ${q.hg}, ${q.w} cm: ${on === g ? 'hide them' : 'show them'}`, text: `${txt} ${n}`, onclick: wfTap(k, g)}) : null, s1 = (n) => `${n} loom${n === 1 ? '' : 's'}`;
  return el('span', {class: 'grbar', role: 'group', 'aria-label': 'Looms by grade'}, WF_LET.map((g, i) => part(g, q.n[i], 'g' + g, g, `${s1(q.n[i])} at grade ${g} (${WF_WORD[g]})`)), part('no', q.no, 'gn', '–', `${s1(q.no)} with no grade`));
}
// The looms of a quality at one grade (or 'all', or 'no' = without one), a row a loom: its RPM, and its weft breaks a day and per 100k picks beside the benchmark's (calc.js wfLoomDay)
function wfGradeTable(q, g) {
  const R = q.rows.filter((r) => g === 'all' || (g === 'no' ? !r.g : r.g === g)).sort((a, b) => (b.lost ?? -1) - (a.lost ?? -1) || (b.x ?? -1) - (a.x ?? -1) || b.A.rate - a.A.rate), all = g === 'all', no = g === 'no', n = `${R.length} loom${R.length === 1 ? '' : 's'}`;
  const hd = ['Loom', ...(all ? ['Grade'] : []), ['Average RPM', 'machine picks/min'], ['RPM deviation', 'day to day'], ['Weft breaks', 'a day'], ['Benchmark', 'a day'], ['Picks lost', 'a day it ran'], ...(no ? ['Why no grade'] : [])];
  const num = hd.map((h, i) => i).filter((i) => Array.isArray(hd[i])), gone = (why) => el('span', {title: why, text: '—'}), sum = wfLoomDay(R), known = R.filter((r) => ok(r.gain));
  const rows = R.map((r) => { const d = wfLoomDay(r);
    return [[el('span', {title: wfTip(r)}, loomLink(r.l, r.last, 'Loom ' + r.l), el('div', {class: 'note', text: `${fwN(d.n, d.n % 1 ? 1 : 0)} day${d.n === 1 ? '' : 's'}`})), ...(all ? [r.g ? wfBadge(r.g) : el('span', {}, el('span', {class: 'gr gn', text: '–'}), el('div', {class: 'note wfwhy', text: r.why}))] : []), f0(d.rpm), ok(d.sd) ? f1(d.sd) : gone(`${d.sdn} day${d.sdn === 1 ? '' : 's'} of over ${WF.sd} run minutes: a deviation needs ${WF.sdn}`),
      el('span', {}, brkDayC(r.A.rate, r.A.wb, r.A.k), r.x != null ? el('div', {class: 'note', text: bkTimes(r.x, 2)}) : null), ok(d.bm) ? el('span', {}, brkDayC(r.b, null, r.A.k), r.est ? el('div', {class: 'note', text: 'estimated'}) : null) : gone(r.why || 'no benchmark yet'), ok(r.lost) ? sortAs(lostPk(r.lost), r.lost) : gone(r.why), ...(no ? [el('div', {class: 'note wfwhy', text: r.why})] : [])],
    [r.l, ...(all ? [r.g || 'Z'] : []), d.rpm, d.sd, d.brk, d.bm, r.lost, ...(no ? [r.why] : [])]]; });
  const tot = R.length > 1 ? [el('b', {text: `${n} together`}), ...(all ? [''] : []), f0(sum.rpm), '—', ((n, p) => brkDayC(n / p * 1e5, n, brkK(p, R.reduce((a, r) => a + r.A.run + r.A.stop, 0))))(R.reduce((a, r) => a + r.A.wb, 0), R.reduce((a, r) => a + r.A.p, 0)), ok(sum.bm) ? f1(sum.bm) : '—', known.length ? el('span', {}, `${lostLk(known.reduce((a, r) => a + r.gain, 0))}`, el('div', {class: 'note', text: 'lakh a day, over the 14 days'})) : '—', ...(no ? [''] : [])] : null;
  return el('div', {class: 'wfg'}, el('p', {class: 'note'}, el('b', {text: all ? `All ${n}` : no ? `${n} with no grade` : `${n} at grade ${g}, ${WF_WORD[g]}`}), ` · ${q.hg} · ${q.w} cm · most picks lost first`),
    actTable('weftgrade', hd, rows, num, tot),
    el('p', {class: 'note', text: `Breaks a day are for 24 hours of the loom, run plus stopped, so a part day counts as its part; the loom's and the benchmark's are on the same picks, so the times are the rate's own. Picks lost are for a day the loom ran this quality, a day with one shift shut a half. RPM deviation = how far its daily RPM swings around its own average.${tot ? ' Together: breaks for an average loom-day; the picks lost are over all 14 days, so they are not the sum of the rows when a loom ran only part of them.' : ''}`}));
}
const wfNone = (title, sub, bar) => card(title, sub, bar || null, el('p', {class: 'empty', text: hgf() ? `No loom ran ${hgfName(hgf())} in the 14 days on this width. Next: clear the filter (✕) or change the width at the top of the page.` : 'No loom has weft breaks in its files for these 14 days. Next: see Files per day on Data health.'}));
function weftQCard() {
  const {G, money} = wfRows(), Q = wfQuals(G, (r) => inW(r.w)), title = 'Weft by quality', sub = `${stSpan(G.days)} · 14 days · ${wLabel()} · most picks lost first`; if (!Q.length) return wfNone(title, sub);
  if (typeof wkPut === 'function') { const q = Q.find((x) => x.b); wkPut('H3', q ? {name: `${q.hg}, ${q.w} cm, all its looms`, wb: q.rows.reduce((a, r) => a + r.A.wb, 0), p: q.rows.reduce((a, r) => a + r.A.p, 0), t: q.rows.reduce((a, r) => a + r.A.run + r.A.stop, 0), b: q.b, est: q.est} : null); }
  const hd = ['Quality', 'Looms by grade', ['Weft breaks', 'a loom a day'], ['Benchmark', 'a loom a day'], ['Picks lost', 'lakh a day'], ...(money ? [['Realisation', '₹ a day lost']] : []), ''], t = el('table'), tb = el('tbody');
  t.append(el('thead', {}, el('tr', {}, hd.map((h, i) => Array.isArray(h) ? th(h[0], h[1], i > 1) : th(h, null, false)))));
  const rsC = (q, v) => npIs() && ok(v) ? npRuleCell(v, fxMoney(v), npRuleL(v, G.days, (x) => +x.width === +q.w && x.hg === q.hg)) : wfRsCell(v);   // MB15A: the savings rule's lines on a new page
  const more = (q) => { const k = `${q.w}|${q.hg}`, open = wfOpen(q) === 'all'; return el('button', {class: 'drill', type: 'button', 'aria-expanded': open ? 'true' : 'false', text: open ? 'Hide ▾' : 'Looms ▸', onclick: wfTap(k, 'all')}); };
  const nq = (q) => el('div', {class: 'note', text: `${q.w} cm · ${q.rows.length} loom${q.rows.length === 1 ? '' : 's'}`});
  // what stands under a benchmark: estimated or the loom and days that set it, and a move since the day before
  const set = (q) => [q.est ? el('div', {class: 'note', text: 'estimated'}) : null, q.B && q.B.loom != null ? el('div', {class: 'note wfset', text: `set by ${wfSetTxt(q.B)}`}) : null, ((m) => m ? el('div', {class: 'note wfset', text: m}) : null)(wfMoveTxt(q.w, q.hg))];
  // a phone: a block a quality, as the app's other wide tables, its looms inside it
  const ph = actPhone() ? actTable('weftq', [...hd.slice(0, -1), 'Its looms'], Q.map((q) => { const open = wfOpen(q), rs = wfRs(q.rows);
    return [[el('span', {}, hgLink(q.hg, q.w, D.latest), nq(q)), wfMix(q), el('span', {}, brkDayC(q.rate, q.wb, q.k), q.b ? el('div', {class: 'note', text: bkTimes(q.rate / q.b, 2)}) : null), ok(q.b) ? el('span', {}, brkDayC(q.b, null, q.k), ...set(q)) : '—', lostLk(q.gain), ...(money ? [rsC(q, rs)] : []), el('span', {}, more(q), open ? wfGradeTable(q, open) : null)],
      [q.hg, q.n[3] + q.n[4], brkPd(q.rate, q.k), brkPd(q.b, q.k), q.gain, ...(money ? [rs] : []), q.rows.length]]; })) : null;
  if (!ph) for (const q of Q) {
    const open = wfOpen(q), rs = wfRs(q.rows);
    tb.append(el('tr', {'data-wfq': `${q.w}|${q.hg}`}, el('td', {}, hgLink(q.hg, q.w, D.latest), nq(q)), el('td', {'data-sort': String(q.n[3] + q.n[4])}, wfMix(q)), el('td', {class: 'num', 'data-sort': String(brkPd(q.rate, q.k))}, brkDayC(q.rate, q.wb, q.k), q.b ? el('div', {class: 'note', text: bkTimes(q.rate / q.b, 2)}) : null),
      el('td', {class: 'num', 'data-sort': ok(q.b) ? String(brkPd(q.b, q.k)) : ''}, ok(q.b) ? brkDayC(q.b, null, q.k) : '—', ...set(q)), el('td', {class: 'num', 'data-sort': ok(q.gain) ? String(q.gain) : ''}, lostLk(q.gain)), money ? el('td', {class: 'num'}, rsC(q, rs)) : null,
      el('td', {}, more(q))));
    if (open) tb.append(el('tr', {class: 'drillrow'}, el('td', {colspan: hd.length}, wfGradeTable(q, open))));
  }
  t.append(tb);
  const n = WF_LET.map((g, i) => Q.reduce((a, q) => a + q.n[i], 0)), gn = Q.map((q) => q.gain).filter(ok).reduce((a, b) => a + b, 0), all = wfRs(Q.flatMap((q) => q.rows)), np = money ? Q.flatMap((q) => q.rows).filter((r) => r.gain > 0 && !ok(r.rsg)).length : 0;
  return card(title, sub, el('p', {class: 'fxlead'}, el('b', {text: `${pn(gn, 3)} lakh picks lost a day`}), money && ok(all) ? ` (${[`${fxMoney(all)} of realisation`, ...npRuleL(all, G.days, (x) => inW(x.width), {own: npOwn()})].join(', ')}${np ? `, ${np} loom${np === 1 ? '' : 's'} not priced left out` : ''})` : '', ` to weft breaks above each quality's benchmark. Looms by grade: `, WF_LET.map((g, i) => [wfBadge(g), ` ${n[i]} `]).flat()),
    ph || el('div', {class: 'tablebox'}, t), wfKey(),
    ...notePh(`Weft breaks a loom a day = the breaks ÷ the looms' hours (run plus stopped, 24 to a day) over the ${WF.win} days to ${dfmt(G.to)} (${wfRun(G.clean)}); the benchmark is a rate per 100k machine picks, shown as the breaks it allows on the same picks. ${wfBenchTxt(G.bench)} ${LOST_WHAT}, over the ${WF.win} days a day; a loom at or below it counts none. The first quality is where the time pays most. Next: tap a grade for its looms, then What is behind it.`,
      `Breaks a loom a day over the ${WF.win} days to ${dfmt(G.to)} against the quality's best loom of the last ${WF.hold} days.${wfPast()} Next: tap a row, then a grade, for its looms. More in the Guide, under Stops.`));
}
const wfKey = () => el('div', {class: 'legend'}, WF_LET.map((g) => el('span', {class: 'lg'}, wfBadge(g), ' ' + WF_WORD[g] + (g === 'A' ? ' the benchmark' : ''))));
function weftFixCard() {
  const {G, money} = wfRows(), title = 'Looms to fix first', sub = `grades D and E, most picks lost first · ${stSpan(G.days)} · ${wLabel()}`, K = G.rows.filter(wfKeep), Q = new Map(wfQuals(G).map((q) => [`${q.w}|${q.hg}`, q]));
  const bar = el('div', {class: 'toolbar'}, hgfBar(G.rows.filter((r) => inW(r.w)).map((r) => ({hg: r.hg, width: r.w})))); if (!K.length) return wfNone(title, sub, bar);
  const L = K.filter((r) => r.g && 'DE'.includes(r.g)).sort((a, b) => (b.lost ?? -1) - (a.lost ?? -1) || b.x - a.x), C = L.filter((r) => r.cons).length, R = typeof stopsCost === 'function' && stMoney() ? stopsCost(typeof bDays === 'function' ? bDays() : null) : null;
  if (typeof wkPut === 'function') { const r = L.find((x) => x.W); wkPut('H4', r ? {loom: r.l, q: ` (${r.hg})`, run: r.A.run, stop: r.A.stop, p: r.A.p, rate: r.A.rate, b: r.b, mpb: r.A.mpb, pf: r.A.fp / r.A.p, nd: r.dq} : null); wkPut('H5', R && R.ok ? {date: dfmt(R.date), now: R.now, P: R.P, E: R.E, add: R.add, cut: R.cut} : null); }
  const cost = R && R.ok ? el('p', {class: 'note stcost'}, 'If every loom over its benchmark reached it, on the costing day of ', dfmt(R.date), ': cost per pick made ', el('b', {text: `${f2(R.now)} → ${f2(R.then)} paise`}), `${typeof bTxt === 'function' ? bTxt() : ''}. The day's fixed and attendance lines are held; compressor power, warping, transport, packing and cut pieces grow with the extra picks.${R.gaps.length ? ' A line with no rate or reading that day is left out, so the cost is a little low.' : ''}`) : null;
  if (!L.length) return card(title, sub, bar, el('p', {class: 'empty', text: `No loom is over ${WF_CUT[2]} times its weft benchmark. Next: nothing to do here; the C looms in Weft by quality are next in line.`}), cost);
  const rlC = (r) => { const S = new Set(r.R.map((x) => x.d)); return npIs() && ok(r.rs) ? npRuleCell(r.rs, fxMoney(r.rs), npRuleOwn(r.rs, (D.loomdays || []).filter((x) => +x.loom === r.l && String(x.width) === r.w && x.hg === r.hg && S.has(x.date)))) : wfRsCell(r.rs); };   // MB15A
  const hd = ['Loom', 'Grade', ['Weft breaks', 'a day'], ['Its 14 days', 'breaks by day'], ['Effective RPM', 'now → at the benchmark'], ['Picks lost', 'a day it ran'], ...(money ? [['Realisation', '₹ a day it ran']] : []), 'Next step'];
  const rows = L.map((r) => [[el('span', {}, loomLink(r.l, r.last, 'Loom ' + r.l, null, {beside: true}), el('div', {class: 'note', text: `${r.hg} · ${r.w} cm`})), el('span', {class: 'nowrap'}, wfBadge(r.g), r.cons ? el('span', {class: 'pill bad', title: `Over ${WF.often} times the benchmark on ${r.over} of its last ${r.of} days with 2 lakh machine picks or more`, text: 'consistent'}) : null),
    el('span', {title: wfTip(r)}, brkDayC(r.A.rate, r.A.wb, r.A.k), el('div', {class: 'note', text: `${bkTimes(r.x, 2)} of ${brkF(r.b, r.A.k)}${r.est ? ' estimated' : ''}`})), wfCols(r), r.W ? `${f0(r.W.erpm0)} → ${f0(r.W.erpm1)}` : '—', sortAs(lostPk(r.lost), r.lost), ...(money ? [rlC(r)] : []), el('span', {class: 'note', text: wfNext(r, Q.get(`${r.w}|${r.hg}`))})],
    [r.l, r.x, brkPd(r.A.rate, r.A.k), r.over, r.W ? r.W.erpm1 - r.W.erpm0 : null, r.lost, ...(money ? [r.rs] : []), '']]);
  const ph = actPhone() && rows.length > 8, cut = ph && !WFALL ? rows.slice(0, 8) : rows;   // a laptop's table folds past 8 rows by itself
  return card(`${title} · ${L.length} loom${L.length === 1 ? '' : 's'}`, sub, bar, el('p', {class: 'note', text: `${L.length} loom${L.length === 1 ? '' : 's'} over ${WF_CUT[2]} times the benchmark, ${C ? `${C} of them` : 'none of them yet'} consistently (over ${WF.often} times it on ${WF.need} of the last ${WF.of} days with 2 lakh machine picks or more): start with ${C ? 'those' : 'the top of the list'}.`}), cost,
    actTable('weftfix', hd, cut, money ? [2, 4, 5, 6] : [2, 4, 5]),
    ph ? el('button', {type: 'button', class: 'link', text: WFALL ? 'Show the first 8' : `Show all ${rows.length} looms`, onclick: (e) => { WFALL = !WFALL; redrawCard(e.currentTarget); }}) : null,
    ...notePh(`Its 14 days: a column a day, the dashed line its benchmark, full colour over ${WF.often} times it; a flat mark is a day with under 2 lakh machine picks on this quality. Effective RPM at the benchmark = the same hours with the weft stops above the benchmark woven instead, at the loom's own RPM and minutes a stop: a what-if, not a forecast. ${LOST_WHAT}, for a day it ran this quality.${money ? ' Realisation = those picks at the loom\'s own realisation per woven pick over the same days, As sold; more picks also cost a little more to make (the line above).' : ''} A loom on two qualities in the 14 days is judged on each.`,
      `A column a day, the dashed line its benchmark. Effective RPM at the benchmark is a what-if at the loom's own speed. More in the Guide, under Stops.`));
}
const WF_VIEWS = [['yarn', 'Weft yarn', 'Yarn'], ['beam', 'Days since beam change', 'Beam'], ['line', 'Line and shift', 'Line'], ['restart', 'Restart time', 'Restart']];
const WF_WHY0 = {shifts: 'This day\'s data does not hold each shift\'s rows. Next: nothing to do; they come with the next daily run.', beam: () => `No beam balance file read yet. Next: ${beamSave()}.`};
// WD2 (spec 5): a bar opens the looms behind it: a line a quality, then a row a loom and quality; the rows add up to the bar
let WFB = null;   // {v: the view, k: the bar}
function wfBehindTable(o, yarn) {
  const P = o.parts, ck = `wfb|${WFVIEW}|${o.k}`, long = actPhone() && P.length > 8, cut = long && !OPEN.has(ck),   // a laptop's table folds past 8 rows by itself
    by = new Map(); for (const r of P) { const a = by.get(r.q) || {hg: r.hg, w: r.w, n: 0, wb: 0, p: 0, t: 0, b: r.b, est: r.est}; a.n++; a.wb += r.A.wb; a.p += r.A.p; a.t += r.A.run + r.A.stop; by.set(r.q, a); }
  const hd = ['Loom', 'Quality', ['Days', yarn ? 'on the yarn' : 'in it'], ['Weft breaks', 'a day'], ['Machine picks', 'lakh'], ['Benchmark', 'a day, and times'], ['Picks lost', 'a day it ran'], ['Minutes', 'a stop'], 'Grade'];
  return el('div', {class: 'stby wfb', 'data-wy': yarn ? o.name : null}, el('p', {class: 'note'}, el('b', {text: `${o.name}${yarn ? `, ${o.w} cm` : ''}`}), `: ${o.looms} loom${o.looms === 1 ? '' : 's'}, ${brkF(o.rate, o.pk)} weft breaks a loom a day (${f0(o.wb)} in all on ${f2(o.p / 1e5)} lakh machine picks, ${f2(o.rate)} per 100k). Tap the bar again to close.`),
    el('ul', {class: 'wfql'}, [...by.values()].sort((a, b) => b.wb / b.p - a.wb / a.p).map((a) => el('li', {}, el('b', {text: `${a.hg} · ${a.w} cm`}), ` ${a.n} loom${a.n === 1 ? '' : 's'} · ${((k) => `${brkF(a.wb / a.p * 1e5, k)} a loom a day${a.b ? ` against a benchmark of ${brkF(a.b, k)}${wfEst(a)}` : ''}`)(brkK(a.p, a.t))} · ${brkSm(a.wb / a.p * 1e5, a.wb)}`))),
    actTable('weftbehind', hd, (cut ? P.slice(0, 8) : P).map((r) => [[loomLink(r.l, D.latest, 'Loom ' + r.l, null, {beside: true}), `${r.hg} · ${r.w} cm`, r.days, brkDayC(r.A.rate, r.A.wb, r.A.k), f2(r.A.p / 1e5), r.b != null ? el('span', {}, brkF(r.b, r.A.k), el('div', {class: 'note', text: `${r.x != null ? bkTimes(r.x, 2) : '—'}${r.est ? ' estimated' : ''}`})) : '—', sortAs(lostPk(r.lost), r.lost), ok(r.A.mpb) ? f2(r.A.mpb) : '—', r.g ? wfBadge(r.g) : el('span', {class: 'gr gn', text: '–', title: 'Not enough running on this quality in the 14 days for a grade'})],
      [r.l, r.hg, r.days, brkPd(r.A.rate, r.A.k), r.A.p, brkPd(r.b, r.A.k), r.lost, r.A.mpb, r.g || 'Z']]), [2, 3, 4, 5, 6, 7]),
    long ? el('button', {type: 'button', class: 'link', text: cut ? `Show all ${P.length} rows` : 'Show the first 8', onclick: (e) => { cut ? OPEN.add(ck) : OPEN.delete(ck); redrawCard(e.currentTarget); }}) : null,
    el('p', {class: 'note', text: `Most breaks above ${yarn ? 'the width\'s average' : 'its quality\'s average'} first. The first ${CQ_START} shifts after a new beam are in here, so a loom's figure can differ a little from its grade's in Weft by quality. Picks lost here are against the quality's own benchmark; the bar's, against its tick. Next: ${by.size > 1 ? `if one quality is far above the others, look at that quality; if all are high, look at ${yarn ? 'the yarn' : 'what they share'}.` : `compare its looms: one far above the rest points to that loom, all of them to ${yarn ? 'the yarn' : 'the quality'}.`}`}));
}
function weftWhyCard() {
  const V = wfBehind(D, D.latest, WFVIEW, (r) => inW(r.w)), title = 'What is behind it', from = addDays(D.latest, 1 - WF.win), vn = WF_VIEWS.find((x) => x[0] === WFVIEW)[1], restart = WFVIEW === 'restart', yarn = WFVIEW === 'yarn';
  const seg = el('div', {class: 'toolbar'}, el('div', {class: 'seg', role: 'group', 'aria-label': 'What is behind it: view'}, WF_VIEWS.map(([v, t, sh]) => el('button', {type: 'button', 'aria-pressed': v === WFVIEW ? 'true' : 'false', 'aria-label': t, onclick: (e) => { WFVIEW = v; vcSet('w2-weft-why', v); redrawCard(e.currentTarget); }}, el('span', {class: 'lgl', text: t}), el('span', {class: 'sml', text: sh})))));
  const sub = `${vn} · ${stSpan(stDays().filter((d) => d >= from))} · 14 days · ${wLabel()}`, why = Object.entries((V.left || {}).why || {}).sort((a, b) => b[1] - a[1]), coming = why.length && why[0][0] === 'coming';
  if (!V.rows.length) return card(title, sub, seg, el('p', {class: 'empty', text: WF_WHY0[V.why] ? (typeof WF_WHY0[V.why] === 'function' ? WF_WHY0[V.why]() : WF_WHY0[V.why]) : yarn && (coming || !Array.isArray(D.warp_links)) ? 'The weft yarns are not in this day\'s data yet. Next: nothing to do; they come with the next daily run.' : yarn ? `No weft yarn is known for these looms: ${why.map((x) => x[0]).slice(0, 2).join('; ')}. Next: ${yarnNext(why.length ? why[0][0] : 'no fabric link', typeof fxIsOwner === 'function' && fxIsOwner()).next}.`
    : WFVIEW === 'beam' ? 'No loom in view has had a new beam since the beam files start. Next: pick another view.' : 'Too few weft stops with minutes in the 14 days. Next: pick another view.'}));
  const txt = (o) => restart ? `${f2(o.mpb)} min` : `${brkF(o.rate, o.pk)} · ${brkCt(o.wb)}`, own = yarn ? 'the width\'s average' : 'its qualities\' average', open = !restart && WFB && WFB.v === WFVIEW ? V.rows.find((r) => r.k === WFB.k) : null;
  const pick = (k) => { WFB = WFB && WFB.v === WFVIEW && WFB.k === k ? null : {v: WFVIEW, k}; const h3 = [...document.querySelectorAll('#main .card h3')].find((x) => x.textContent.trim().startsWith(title)); redrawCard(h3); };
  const ranked = V.rows.map((o) => ({label: yarn ? `${o.name} · ${o.w}` : o.name, loom: o.l || undefined, v: restart ? o.mpb : brkPd(o.rate, o.pk), tick: restart ? o.ownm : brkPd(o.own, o.pk), color: 'var(--u-weft)', text: txt(o), x: o.x, lost: o.lost, n: o.p, pl: o.pl, ...(o.l ? {onClick: () => openLoom(o.l, D.latest)} : {sel: !!(WFB && WFB.v === WFVIEW && WFB.k === o.k), say: `${o.name}${yarn ? `, ${o.w} cm` : ''}: its looms`, onClick: () => pick(o.k)}),
    title: restart ? `Loom ${o.l}: ${f0(o.m)} minutes on ${f0(o.mb)} weft stops = ${f2(o.mpb)} min a stop, against ${f2(o.ownm)} on the qualities it ran; ${o.lost > 0 ? `${f1(o.lost)} h more` : `${f1(-o.lost)} h less`} in the 14 days`
      : `${o.name}${yarn ? `, ${o.w} cm` : ''}: ${brkF(o.rate, o.pk)} weft breaks a loom a day (${f0(o.wb)} in all ÷ ${f2(o.p / 1e5)} lakh machine picks = ${f2(o.rate)} per 100k machine picks), ${f2(o.x)} times ${own} of ${brkF(o.own, o.pk)}; ${o.looms} loom${o.looms === 1 ? '' : 's'}, ${o.qs.length} qualit${o.qs.length === 1 ? 'y' : 'ies'}${ok(o.pl) ? `; ${o.pl > 0 ? `${lostLk(o.pl)} lakh picks lost a day` : 'no picks lost'} above ${own}` : ''}`}));
  const o = {aria: `${vn}: ${restart ? 'minutes a weft stop' : 'weft breaks a loom a day'}`, axis: restart ? 'Minutes a weft stop' : 'Weft breaks a loom a day', fmt: restart ? f2 : f1, labelW: yarn ? 230 : 130, wideText: !restart, limit: 15, more: restart ? 'looms' : yarn ? 'yarns' : 'groups', nameLabel: restart ? 'Loom' : 'Name', sortLabel: restart ? 'Minutes a stop' : 'Breaks a loom a day', sortId: 'weft-why-' + WFVIEW};
  const worst = (yarn || WFVIEW === 'line' ? V.rows : []).filter((r) => r.p >= 20e5).sort((a, b) => b.x - a.x)[0], lost = restart ? V.rows.filter((r) => r.lost > 0).reduce((a, r) => a + r.lost, 0) : 0;
  const say = restart ? `Slow restarts cost ${f1(lost)} loom-hours in the 14 days above each quality's own average. Next: watch the first looms on the list restart after a weft stop.`
    : WFVIEW === 'beam' ? (V.rows.length > 1 ? `The first day on a new beam runs at ${f2(V.rows[0].x)} times its qualities' average, ${V.rows[V.rows.length - 1].name.toLowerCase()} at ${f2(V.rows[V.rows.length - 1].x)}. ${V.rows[0].x > 1.1 ? 'Next: look at how the looms are set after gating.' : 'Next: the beam change is not the cause; try another view.'}` : 'Only one stretch has figures yet. Next: ask again once more beams have changed.')
      : worst && worst.x >= 1.1 ? `${yarn ? `${worst.name} on ${worst.w} cm` : worst.name} breaks ${f1(worst.x)} times as often as ${yarn ? 'the average at its width' : 'the same qualities on average'}. Next: ${yarn ? 'check that yarn\'s lots, and compare its looms in Weft by quality.' : 'compare how that line and shift set and restart their looms.'}` : `No ${yarn ? 'yarn' : 'line or shift'} with 20 lakh machine picks or more stands out (none is 1.1 times ${own} or more). Next: try another view.`;
  return card(title, sub, seg, el('p', {class: 'fxlead', text: say}), WFVIEW === 'beam' || WFVIEW === 'line' ? hbars0(ranked, o) : hbars(ranked, {...o, sortBases: restart ? [{v: 'lost', label: 'Hours above the average', get: (r) => r.lost}] : [{v: 'x', label: 'Against the width\'s average', get: (r) => r.x}, {v: 'pl', label: 'Picks lost', get: (r) => r.pl}, {v: 'n', label: 'Picks', get: (r) => r.n}]}),
    el('div', {class: 'legend'}, el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--u-weft)'}), restart ? 'the loom\'s minutes a weft stop' : 'weft breaks a loom a day'), el('span', {class: 'lg'}, legendShape('tick'), restart ? 'the average on the qualities it ran' : own)),
    open ? wfBehindTable(open, yarn) : restart ? null : el('p', {class: 'note', text: `Tap a bar for the looms behind it.`}),
    V.share > 0.005 && !coming ? el('p', {class: 'note', text: `Left out, ${f0(100 * V.share)}% of the picks: ${why.slice(0, 3).map((x) => x[0]).join('; ')}.${yarn ? ` Next: ${typeof fxIsOwner === 'function' && fxIsOwner() ? 'link them on Head-group links' : 'tell the owner'}.` : ''}`}) : null,
    ...notePh(yarn ? 'Each loom-day takes the weft yarn of the fabric its quality is linked to, as the warp yarn on Warp breaks does. A yarn is woven on few qualities, so a high bar can be the quality as much as the yarn: compare its qualities in Weft by quality.'
      : restart ? 'Minutes a weft stop = the minutes a loom stood on weft ÷ its weft breaks, from the loom files, for looms with 50 weft breaks or more. The tick is what the same breaks would have taken at each quality\'s average, so a loom is not blamed for its quality.'
        : `Each group's breaks a loom a day beside what its own mix of qualities averages on the same picks (the tick), so a group is not judged on the qualities it ran. ${WFVIEW === 'beam' ? 'Two shifts make a day here: only shifts the loom ran are counted, from the end of the beam change.' : V.clean ? 'Lines are looms 1–18, 19–36, 37–54 and 55–72.' : 'Lines are looms 1–18, 19–36, 37–54 and 55–72; the shifts come with the next daily run.'}`,
    restart ? 'Minutes on weft ÷ weft breaks, for looms with 50 breaks or more. The tick is its qualities\' average.' : `The tick is ${own}. More in the Guide, under Stops.`));
}
// A loom's low-efficiency days, by the rule the tab has kept: under the line on low_eff_days of its last low_eff_window running days, a day with a beam stop not counted
function stLow(l, BH) {
  const by = new Map(); for (const x of D.loomdays || []) if (x.loom === l && x.date <= D.latest && x.run >= MIN_RUN()) { if (!by.has(x.date)) by.set(x.date, []); by.get(x.date).push(x); }
  const W0 = [...by.keys()].sort().slice(-LIM('low_eff_window')), low = W0.filter((d) => agg(by.get(d)).eff < EFF_BAD() && !(beamMin(BH, l, d) > 0));
  return {n: low.length, of: W0.length, on: low.length >= LIM('low_eff_days')};
}
function lostCard() {
  // WD3: since each loom's own beam changeover (LB): hours a day of its own period
  const all = stDays(), LB = lPer('ucal', true) === 'beam' ? perBeams() : null, days = LB ? LB.days : lDays('ucal', all), f = hgf(), pr = LB ? LB.on.flatMap((p) => beamRecs(D, p)) : (D.loomdays || []).filter((x) => days.includes(x.date) && inW(x.width)), fl = f ? hgfLooms(pr, f) : null, rows = (LB ? stopDaysBeam(D, LB.on, inW) : stopDays(D, days, inW)).filter((r) => !fl || fl.has(r.l));
  const title = 'Other lost time', sub = `everything but weft, loom by loom · ${LB ? 'since each loom\'s beam changeover, hours a day' : stSpan(days)} · ${wLabel()}`, bar = [el('div', {class: 'toolbar'}, hgfBar(pr)), lPerBar('ucal', all, {lw: true, P: LB ? {days, beam: LB} : null})];
  if (!rows.length) return card(title, sub, ...bar, f ? hgfEmpty((n) => `No loom ran ${n} on these days`, {period: true}) : LB ? perEmpty({beam: LB}) : el('p', {class: 'empty', text: 'No loom record on these days. Next: pick another period above.'}), LB ? perBeamNote(LB) : null);
  const by = new Map(), BH = beamHours(D), long = LIM('off_long_min'); for (const r of rows) { if (!by.has(r.l)) by.set(r.l, []); by.get(r.l).push(r); }
  const L = [...by].map(([l, R]) => { const T = stopSum(R), bp = LB ? LB.by.get(l) : null; if (bp) for (const k of STOP_PARTS) T[k] /= bp.w; return {l, R, T, bp, tot: ST_LOST.reduce((a, k) => a + T[k], 0), off: R.filter((r) => r.P.off >= long).length, low: stLow(l, BH)}; }).filter((x) => x.tot > 0.5).sort((a, b) => b.tot - a.tot || a.l - b.l);
  const used = ST_LOST.filter((k) => L.some((x) => x.T[k] > 0.5)), h = (m) => f1(m / 60), mark = (x) => [x.off ? el('span', {class: 'pill warn', text: `off ${long / 60} h+ on ${x.off} day${x.off === 1 ? '' : 's'}`}) : null, x.low.on ? el('span', {class: 'pill bad', title: `Under ${f0(EFF_BAD())}% efficiency on ${x.low.n} of its last ${x.low.of} running days, days with a beam stop not counted`, text: `low ${x.low.n}/${x.low.of}`}) : null].filter(Boolean);
  const open = STLOOM != null ? L.find((x) => x.l === STLOOM) : null, lowN = L.filter((x) => x.low.on).length, offN = L.filter((x) => x.off).length;
  const pick = (l) => { STLOOM = STLOOM === l ? null : l; const h3 = [...document.querySelectorAll('#main .card h3')].find((x) => x.textContent.trim().startsWith(title)); redrawCard(h3); };
  return card(title, sub, ...bar,
    hbars(L.map((x) => ({label: `Loom ${x.l}`, loom: x.l, v: x.tot / 60, text: `${h(x.tot)} h`, ...(x.bp ? bpRow(x.bp) : {}), segs: used.map((k) => ({v: x.T[k] / 60, name: ST_NAME[k], color: ST_COL[k]})), ...Object.fromEntries(used.map((k) => [k, x.T[k]])), onClick: () => pick(x.l), title: `Loom ${x.l}${x.bp ? `, ${beamSince(x.bp)}, a day` : ''}: ${used.filter((k) => x.T[k] > 0.5).map((k) => `${ST_NAME[k].toLowerCase()} ${h(x.T[k])} h`).join(' · ')}`})),
      {aria: 'Hours lost to anything but weft, by loom and cause', axis: LB ? 'Hours a day since its beam changeover' : 'Hours in the period', fmt: f1, labelW: 90, limit: 15, more: 'looms', nameLabel: 'Loom', sortLabel: 'All hours', sortId: 'st-lost', sortBases: [...(LB ? [bpSort] : []), ...used.map((k) => ({v: k, label: ST_NAME[k], get: (r) => r[k]}))]}),
    el('div', {class: 'legend'}, used.map((k) => el('span', {class: 'lg'}, el('span', {class: 'sq', style: `background:${ST_COL[k]}`}), ST_NAME[k]))),
    open ? el('div', {class: 'stby'}, el('p', {class: 'note'}, loomLinkQ(open.l, days[0], days[days.length - 1]), ': its hours lost day by day, weft left out. Tap a day for the loom on that day; tap its bar again to close.'),
      stackBars({dates: open.R.map((r) => r.d).sort(), layers: used.map((k) => ({name: ST_NAME[k], color: ST_COL[k], vals: open.R.slice().sort((a, b) => a.d.localeCompare(b.d)).map((r) => r.P[k] / 60)})), fmt: f1, aria: `${loomQ(open.l, days[0], days[days.length - 1])}: hours lost by day and cause`, onPick: (d) => openLoom(open.l, d), h: 190})) : el('p', {class: 'note', text: 'Tap a loom\'s bar for its days.'}),
    actTable('lost', ['Loom', ['All', LB ? 'h a day' : 'h'], ...used.map((k) => [ST_NAME[k], LB ? 'h a day' : 'h']), 'Marks'], L.map((x) => [[x.bp ? el('span', {}, loomLinkQ(x.l, x.bp.days[0], D.latest), el('div', {class: 'note', text: beamSince(x.bp)})) : loomLinkQ(x.l, days[0], days[days.length - 1]), h(x.tot), ...used.map((k) => h(x.T[k])), el('span', {}, mark(x).length ? mark(x) : '—')], [x.l, x.tot, ...used.map((k) => x.T[k]), (x.low.on ? 100 : 0) + x.off]]), [1, ...used.map((k, i) => i + 2)]),
    el('p', {class: 'note', text: `${lowN} loom${lowN === 1 ? ' is' : 's are'} low on efficiency (under ${f0(EFF_BAD())}% on at least ${LIM('low_eff_days')} of the last ${LIM('low_eff_window')} running days to ${dfmt(D.latest)}, a day with a beam stop not counted); ${offN} ${offN === 1 ? 'was' : 'were'} off ${long / 60} h or more on a day of ${LB ? 'its own period' : 'the period'}.${BH.ok ? '' : ' No beam balance file read yet, so beam stops are inside the other parts.'} A loom missing from a shift file counts as powered down for that shift. Next: ${lowN ? 'open the looms marked low first' : offN ? 'ask why the looms marked off were off' : 'nothing stands out; see Looms to fix first'}.`}), LB ? perBeamNote(LB) : null);
}
function pageUtil() {
  const s = el('section', {class: 'page', id: 'utilisation'}), all = stDays();
  s.append(el('div', {}, el('h2', {text: `Stops, ${wLabel()}`}), el('p', {class: 'lead', text: 'Where the looms\' time goes, weft first: it is the stop the floor can do most about. Which qualities and looms break weft most against their own best, what fixing them would give, and the rest of the time lost.'})));
  s.append(cardFn(stops24Card), cardFn(weftQCard), cardFn(weftFixCard), cardFn(weftWhyCard), cardFn(lostCard));
  const w0 = wfGrades(D, D.latest).rows.filter((r) => inW(r.w) && r.gain > 0).sort((a, b) => b.gain - a.gain)[0];
  s.append(cardFn(() => trendCard('utilisation', w0 ? {kind: 'loom', loom: w0.l} : null)));   // K chain R3: its period and line boxes redraw this card alone
  return s;
}
// The loom dashboard's weft card, in its sheet Benchmark, best and target (WD2: with its warp breaks against their benchmark), and the grade beside a loom in Work on these first
function loomWeft(loom, date) {
  const R = wfGrades(D, date).rows.filter((r) => r.l === loom).sort((a, b) => b.last.localeCompare(a.last) || b.A.p - a.A.p), title = 'Weft breaks on this loom', G = wfGrades(D, date); if (!R.length) return null;
  const Q = new Map(wfQuals(G).map((q) => [`${q.w}|${q.hg}`, q]));
  const warp = (r) => { const c = r.warp; return !c ? null : el('p', {class: 'note'}, el('b', {text: 'Warp: '}), c.ok ? `${brkSay(c.A.rate, c.A.wb, c.A.k, 'breaks a day')}, benchmark ${brkF(c.b, c.A.k)}${wfEst(c)}${c.x != null ? ` · ${bkTimes(c.x)} it` : ''} · ${lostTxt(c.lost)}.` : `not held to a benchmark: ${c.why}.`); };
  return card(title, `the 14 days to ${dfmt(date)}`, ...R.map((r) => el('div', {class: 'wfp'}, el('div', {}, r.g ? wfBadge(r.g) : null, el('b', {text: ` ${r.hg}`}), el('span', {class: 'note', text: ` · ${brkSay(r.A.rate, r.A.wb, r.A.k, 'breaks a day')}${r.b ? `, benchmark ${brkF(r.b, r.A.k)}${wfEst(r)}` : ''}${r.g ? ` · ${bkTimesW(r.x)}, grade ${r.g}${r.cons ? ' · consistent' : ''} · ${lostTxt(r.lost)}` : ''}`})), wfCols(r),
    el('p', {class: 'note', text: r.g ? `${r.lost > 0 && r.W ? `At the benchmark: ${f0(r.W.erpm0)} → ${f0(r.W.erpm1)} effective RPM. Next: ${wfNext(r, Q.get(`${r.w}|${r.hg}`))}.` : r.x > 1 ? `No weft minutes in its files, so its picks lost are not worked out. Next: ${wfNext(r, Q.get(`${r.w}|${r.hg}`))}.` : 'At or under the benchmark. Next: nothing to do.'}` : `No grade: ${r.why}. Next: look again in a few days.`}), warp(r))),
    el('p', {class: 'note', text: `${LOST_WHAT}, for a day it ran the quality. Weft and warp are each worked alone.`}));
}
function wfOf(loom, hg) { const r = wfLoom(D, D.latest, loom, ((D.machine || {})[loom] || {}).width, hg); return r && r.g ? el('span', {class: 'wfmini', title: `Weft breaks, 14 days: ${brkSay(r.A.rate, r.A.wb, r.A.k, 'a day')}, ${bkTimes(r.x)} the benchmark; ${lostTxt(r.lost)}`}, ' weft ', wfBadge(r.g), r.lost > 0 ? ` ${lostTxt(r.lost)}` : null) : null; }

// ---------------------------------------------------------------- Warp
// Beams: the break rate of each beam still on its loom (a changed-out beam is not actionable, 10 Nov 2026), over its whole
// time on the loom (loom-days kept on the page), ranked; the tick is the head group's beam line (multiple × median, at least
// the floor rate).
let WBALL = false, WQV = 'pl', WLV = 'pl';   // Round C3 (#13): By quality's bars, Picks lost ('pl', MB5), Breaks ('n') or Rate; WLV: Loom-wise's, Picks lost or Rate
vcOne('w2-warp-loom-bars', ['pl', 'rate'], (v) => { WLV = v; });   // MB5: kept with the email (By quality's opens on Picks lost each visit)
const beamLine = (w, hg) => { const b = bench(w, hg); return Math.max((S().warp_multiple || 2) * ((b && b.warp_med) || 0), S().warp_min_rate || 3); };
// WD2: a warp benchmark in words, for beside the figure
const wpTxt = (B) => !B ? '' : B.loom != null ? `estimated, its own best loom` : B.est ? 'estimated from all looms at its width' : `the best quarter of ${B.n} looms`;
// A beam's or a head group's picks lost above the beam line, a day its looms ran: null = no warp minutes
function beamLost(recs) { const R = bkLost(D, D.latest, recs, 'warp', null, beamLine).rows.filter((r) => r.W), n = R.reduce((a, r) => a + r.dq, 0); return n > 0 ? R.reduce((a, r) => a + r.W.fp, 0) / 39.37 / n : null; }
// The beams still on their looms that ran on these days, and the loom-days they are worked from
function beamsOn(dates) {
  const recs = (D.loomdays || []).filter((x) => inW(x.width) && x.run >= MIN_RUN() && x.date <= D.latest);
  // BM3 (beam balance design 5.6): a beam is the loom and the day it went on (beamOfRec), not its number, on the days the beam balance files cover
  const inP = new Set(dates), idOf = (x) => beamOfRec(D, x), cur = currentBeams(recs, idOf);
  return {recs, beams: beamStats(recs, idOf).filter((b) => ok(b.rate) && cur.get(b.loom) === b.id && b.dates.some((d) => inP.has(d)))};
}
function warpBeamCards(dates) {
  const {recs, beams: beams0} = beamsOn(dates);
  const beams = bv('warp') === 'hg' ? beams0 : hgfKeep(beams0);   // Round L1: the head group filter (a beam is in when its loom is on the picked quality now)
  const over = beams.filter((b) => b.rate > beamLine(b.width, b.hg)).length;
  if (typeof wkPut === 'function') { const b = beams.slice().sort((a, c) => c.rate - a.rate)[0];   // Round J: the beam breaking most
    wkPut('I2', b ? {beam: b.beam, loom: b.loom, q: loomQTxt(b.loom, b.first, b.last), warp: b.warp, picks: b.picks, t: recMin(b.recs), days: b.days, line: beamLine(b.width, b.hg)} : null); }
  if (bv('warp') === 'hg') return [warpHgCard(recs, dates, beams)];   // 12 Nov 2026: head-group-wise
  const bx = beams0.map((b) => ({hg: b.hg, width: b.width}));
  // B chain WT (design 2.1): each beam's warp type and yarn from its loom-days (a type change during its run is named in the
  // tooltip; its rate stays the whole beam's)
  const bWarp = (b) => { const R = b.recs.slice().sort((a, c) => a.date.localeCompare(c.date)), T = R.map((x) => wtOf(x, x.date));
    const last = T[T.length - 1] || wtOf({}, D.latest), ch = T.findIndex((t) => t.type !== (T[0] || {}).type);
    return {t: last, short: Array.isArray(D.warp_links) ? ' · ' + wtShort(last.type) : '', tip: !Array.isArray(D.warp_links) ? '' : `; warp: ${last.type === 'unknown' ? 'not known (' + wtWhy(last.why) + ')' : `${last.yarn_name} · ${wtName(last.type)}`}${ch > 0 ? `; warp type changed on ${dfmt(R[ch].date)}` : ''}`}; };
  const c1 = cardFn(() => card('Breaks by beam',   /* K chain R3: Show all redraws this card alone */ `${beams.length} beam${beams.length === 1 ? '' : 's'} still on the loom · breaks a day over each beam's whole run · in the Sorting basis order`,
    el('div', {class: 'toolbar'}, bvSeg('warp'), hgfBar(bx)),
    beams.length ? hbars(beams.map((b) => { const ln = beamLine(b.width, b.hg), bw = bWarp(b), pl = beamLost(b.recs); return {pl, label: `${b.beam || 'no number'} · loom ${b.loom} · ${b.hg}${bw.short}`, loom: b.loom, v: brkPd(b.rate, b.k), tol: brkPd(ln, b.k), color: 'var(--bad)', text: `${brkF(b.rate, b.k)} · ${brkCt(b.warp)}`, onClick: () => openLoom(b.loom, b.last),
      title: `Beam ${b.beam || '(no number)'} on loom ${b.loom} (${b.hg}, ${b.width} cm)${b.life && b.life.on ? `, on since ${dfmt(b.life.on.day)}${b.life.same ? ', its number not changed on the loom' : ''}` : ''}: ${brkF(b.rate, b.k)} breaks a day, ${f0(b.warp)} in all over ${f2(b.picks / 1e5)} lakh machine picks on ${b.days} day${b.days === 1 ? '' : 's'} (${dfmt(b.first)}–${dfmt(b.last)}) = ${f2(b.rate)} per 100k machine picks; beam line ${brkF(ln, b.k)} a day on its picks (${f2(ln)} per 100k); ${lostTxt(pl)}${pl > 0 ? ' above the beam line' : ''}${bw.tip}`}; }),
      {aria: 'Warp breaks a day by beam', axis: 'Warp breaks a day on the loom', fmt: f1, labelW: 170, wideText: true, limit: WBALL ? 0 : 15, nameLabel: 'Beam', sortLabel: 'Warp breaks a day', sortBases: [{v: 'pl', label: 'Picks lost above the beam line', get: (r) => r.pl}]}) : hgf() && beams0.length ? hgfEmpty((n) => `No beam still on a loom of ${n} ran in this period`, {period: WPER !== 'day'}) : el('div', {class: 'empty', text: 'No beam still on a loom ran in this period. Next: pick another period above.'}),
    beams.length ? el('div', {class: 'legend'}, el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--bad);opacity:.35'}), 'up to the beam line'), el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--bad)'}), 'past it'), el('span', {class: 'lg'}, legendShape('tick'), 'beam line of its head group')) : null,
    beams.length > 15 ? el('button', {class: 'link', type: 'button', text: WBALL ? 'Show the first 15' : `Show all ${beams.length} beams`, onclick: (e) => { WBALL = !WBALL; redrawCard(e.currentTarget); }}) : null,
    el('p', {class: 'note', text: `${over} of ${beams.length} beam${beams.length === 1 ? ' is' : 's are'} past the beam line (${S().warp_multiple || 2}× the head group's median rate, at least ${S().warp_min_rate || 3} per 100k machine picks), drawn as the breaks a day it allows on the beam's own picks. Only the beam each loom carries now is listed: a beam already changed out cannot be acted on.${beamEvents(D).ok ? ' A beam starts on the day it went on the loom, even when its number was not changed.' : ''} Point at a bar for its picks lost a day above the beam line (the beam line, not the warp benchmark). A beam that breaks well past its head group points to warping or sizing, not the loom. Click a bar to open the loom.`}),
    beams.length && typeof fxBeamTable === 'function' ? fxBeamTable(beams, recs) : null));   // R2: what each beam's stops cost in realisation (owner, analysis on)
  return [c1];
}
// ---- BM chain BM3 (Divyam, 22 Dec 2026; beam balance design 5.9): Beam history, four views of every beam since the beam balance files start,
// whatever the tab's period (a beam runs for weeks). Every figure is calc.js's (beamRank, beamEnds, beamLength, beamFallsBy); breaks, metres and
// hours, every role, no money. It follows the loom width and the tab's head group filter. The view and the length typed are kept with the email.
const BH_VIEWS = [['rank', 'Ranking', 'Rank'], ['ends', 'Start and end', 'Start/end'], ['len', 'Length', 'Length'], ['falls', 'Long falls', 'Falls']];
let BHV = 'rank', BHLEN = 8000;
vcReg('w2-beam-view', (v) => { if (BH_VIEWS.some((x) => x[0] === v)) BHV = v; });
vcReg('w2-beam-len', (v) => { if (v && +v > 0) BHLEN = +v; });
const beamNo = (b) => b.no || 'no number';
const beamGapNote = () => 'The machine picks of each shift are not in this data yet, so the break rate a beam is judged by here, over its whole shifts, cannot be worked. Next: they come with the next daily run (every hour, 10:40 to 16:40 IST).';
function beamHistCard() {
  const V = beamLives(D), seg = el('div', {class: 'seg', role: 'group', 'aria-label': 'View'}, BH_VIEWS.map(([v, t, sh]) => el('button', {type: 'button', 'aria-pressed': BHV === v ? 'true' : 'false', 'aria-label': t,
    onclick: (e) => { BHV = v; vcSet('w2-beam-view', v); redrawCard(e.currentTarget); }}, el('span', {class: 'lgl', text: t}), el('span', {class: 'sml', text: sh}))));
  const title = `Beam history · ${BH_VIEWS.find((x) => x[0] === BHV)[1]}`, f = hgf(), keep = (b) => inW(b.width) && (!f || hgfIn(b, f));
  if (!V.ok || !V.from) return card(title, wLabel(), el('div', {class: 'toolbar'}, seg), el('p', {class: 'empty', text: `No beam balance file read yet, so the beams cannot be told apart. Next: ${beamSave()}.`}));
  const bar = el('div', {class: 'toolbar'}, seg, hgfBar(V.beams.filter((b) => inW(b.width) && b.hg && b.hg !== 'Unassigned'), {noGbq: true}));
  return card(title, `${dfmt(V.from)} – ${dfmt(V.to)} · every beam in these days, whatever the period above · ${wLabel()}`, bar, ...{rank: bhRank, ends: bhEnds, len: bhLen, falls: bhFalls}[BHV](V, keep));
}
// MB5 (app audit change 30): beams numbered in a row that break together (beamRuns, calc.js): most likely one warping run. Every beam in the data, as Beam history
function beamRunCard() {
  const V = beamLives(D), f = hgf(), keep = (b) => inW(b.width) && (!f || hgfIn(b, f)), title = 'Beams in a row that break';
  if (!V.ok || !V.from) return card(title, wLabel(), el('p', {class: 'empty', text: `No beam balance file read yet, so the beams cannot be told apart. Next: ${beamSave()}.`}));
  const BR = beamRuns(D, keep), R = BR.runs.slice().sort((a, b) => (b.now.length ? 1 : 0) - (a.now.length ? 1 : 0)), on = R.filter((r) => r.now.length).length;
  if (typeof wkPut === 'function') { const r = R[0], o = r && r.beams.reduce((a, x) => (x.x || 0) > (a.x || 0) ? x : a); wkPut('I4', o ? {beam: o.no, loom: o.b.loom, q: ` (${r.hg})`, rate: o.b.rate, k: o.b.k, med: r.med, n: r.others} : null); }
  const rule = `The rule: ${BEAM_RUN_N} or more of ${BEAM_RUN_OF} beams numbered in a row, on one quality and width, break over ${BEAM_RUN_X} times the median of its other beams, and over ${S().warp_min_rate || 3} per 100k machine picks. A beam counts after ${BEAM_RUN_SH} whole shifts. A beam whose number was not changed when it went on is left out, since it still shows the old beam's.`;
  return card(title, `${dfmt(V.from)} – ${dfmt(V.to)} · every beam in these days, whatever the period above · ${wLabel()}`,
    el('div', {class: 'toolbar'}, hgfBar(V.beams.filter((b) => inW(b.width) && b.hg && b.hg !== 'Unassigned'), {noGbq: true})),
    ...(R.length ? [el('p', {class: 'note', text: `${on ? `${on} run${on === 1 ? '' : 's'} with a beam still on a loom` : 'No run still on a loom'}${R.length > on ? ` · ${R.length - on} already off the looms` : ''}. One bad warping run is one job: the beam first, then the loom.`}),
      ...R.flatMap((r) => [el('h4', {class: 'trh', text: `Beams ${beamRunNames(r)} · ${r.hg}, ${r.width} cm${r.now.length ? '' : ' · off the looms now'}`}), el('p', {class: 'note', text: `${runWhy(r)}${r.between.length ? `. ${r.between.join(', ')} ${r.between.length === 1 ? 'is' : 'are'} in the same run and not over the limit` : ''}.`}), beamRunTable(r, 'runs-' + r.id)]),
      el('p', {class: 'note', text: `${rule} Next: ask warping what these beams shared (the warp lot, the tension, the sizing) before setting the looms.`})]
      : [BR.gap ? el('p', {class: 'empty', text: beamGapNote()}) : f ? hgfEmpty((n) => `No beams in a row break on ${n}`, {period: false}) : el('p', {class: 'empty', text: 'No beams in a row break on these looms. Next: for a single bad beam see Breaks by beam above.'}), el('p', {class: 'note', text: rule})]));
}
// Ranking: each beam's break rate as a multiple of the median of its own quality's beams
function bhRank(V, keep) {
  const R = beamRank(D, keep), top = R.rows.filter((r) => r.x != null), WLok = Array.isArray(D.warp_links), mult = S().warp_multiple || 2, m = (v) => v == null ? '—' : f0(v);
  if (!R.rows.length && R.gap) return [el('p', {class: 'empty', text: beamGapNote()})];
  const left = [[R.cut, `already on when the data starts (${dfmt(V.from)})`], [R.short, `under ${f0(BEAM_RANK_M)} m woven yet`], [R.noq, 'on no head group'], [R.gap, 'with a shift\'s metres or picks not read']].filter(([n]) => n).map(([n, t]) => `${n} ${t}`);
  const out = left.length ? `Left out: ${left.join(', ')}.` : '';
  if (!R.rows.length) return [hgf() ? hgfEmpty((n) => `No beam of ${n} has woven ${f0(BEAM_RANK_M)} m since it went on`, {period: false}) : el('p', {class: 'empty', text: `No beam that went on in these days has woven ${f0(BEAM_RANK_M)} m yet. Next: the ranking fills as beams run.`}), el('p', {class: 'note', text: out})];
  const tip = (r) => `Beam ${beamNo(r.b)} on loom ${r.b.loom} (${r.b.hg}, ${r.b.width} cm), on since ${dfmt(r.b.on.day)}: ${brkF(r.b.rate, r.b.k)} breaks a day, ${f0(r.b.warp)} in all over ${f2(r.b.picks / 1e5)} lakh machine picks = ${f2(r.b.rate)} per 100k machine picks${r.med != null ? `; at the median of its quality's ${r.n} beams it would have ${brkF(r.med, r.b.k)} a day (${f2(r.med)} per 100k); ${lostTxt(r.lost)}${r.lost > 0 ? ' above that median' : ''}` : ''}`;
  const T = beamRankWt(D, R);
  return [el('p', {class: 'note bhlead', text: `${R.rows.length} beam${R.rows.length === 1 ? '' : 's'} compared · median ${f1(R.med_d)} breaks a day (${f2(R.med)} per 100k machine picks) · one in ten over ${f1(R.p90_d)} a day${R.worst != null ? ` · the worst fifth (${R.k}) carr${R.k === 1 ? 'ies' : 'y'} ${f0(R.worst)}% of their breaks` : ''}`}),
    top.length ? hbars(top.map((r) => ({label: `${beamNo(r.b)} · loom ${r.b.loom} · ${r.b.hg}`, loom: r.b.loom, v: r.x, tol: mult, notol: true, past: 'var(--bad)', text: `${f1(r.x)}× · ${brkF(r.b.rate, r.b.k)} a day · ${f0(r.b.warp)}`, onClick: () => openLoom(r.b.loom, r.b.off ? r.b.off.day : D.latest), title: tip(r)})),
      {aria: 'Beams against the median of their own quality', axis: '× the median rate of its own quality\'s beams', fmt: f1, labelW: 170, limit: 15, more: 'beams', wideText: true, ref: {v: 1, label: 'the median'}, nameLabel: 'Beam', sortLabel: '× its quality\'s median', sortId: 'beam-rank'})
      : el('p', {class: 'empty', text: `No quality has ${BEAM_MIN_N} beams or more to compare yet, so no beam is ranked. Next: the ranking fills as beams run; the rates so far are below.`}),
    top.length ? el('div', {class: 'legend'}, el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--bad)'}), `past ${mult}× the median`)) : null,
    actTable('beamrank', ['Beam', 'Quality', ...(WLok ? ['Warp type'] : []), ['Woven', 'm'], ['Warp breaks', 'a day'], ['Quality median', 'a day, on its picks'], ['Times', 'the median'], ['Picks lost', 'a day, above the median'], 'Rank'],
      R.rows.map((r) => { const t = WLok ? beamWt(D, r.b) : null, more = r.b.hgs.length > 1;
        return [[el('span', {}, `${beamNo(r.b)} · `, loomLink(r.b.loom, r.b.off ? r.b.off.day : D.latest, 'loom ' + r.b.loom, null, {beside: true}), el('div', {class: 'note', text: `${dfmt(r.b.on.day)} – ${r.b.off ? dfmt(r.b.off.day) : 'on now'}`})), el('span', {}, `${r.b.hg} · ${r.b.width} cm`, more ? el('div', {class: 'note', text: `also wove ${r.b.hgs.slice(1).join(', ')}`}) : null),
          ...(WLok ? [wtShort(t)] : []), f0(r.b.mr), brkDayC(r.b.rate, r.b.warp, r.b.k), r.med != null ? brkDayC(r.med, null, r.b.k) : '—', r.x != null ? f1(r.x) + '×' : '—', sortAs(lostPk(r.lost), r.lost), r.rank ? `${r.rank} of ${r.n}` : sortAs(el('span', {class: 'note', text: `${r.n} beam${r.n === 1 ? '' : 's'}, no rank`}), null)],
        [r.b.loom, r.b.hg, ...(WLok ? [wtShort(t)] : []), r.b.mr, brkPd(r.b.rate, r.b.k), brkPd(r.med, r.b.k), r.x, r.lost, r.rank]]; }), (WLok ? [3, 4, 5, 6, 7] : [2, 3, 4, 5, 6])),
    T.length ? el('p', {class: 'note', text: `By warp type (median breaks a day): ${T.map((t) => `${wtName(t.type)} ${t.med_d != null ? f1(t.med_d) : 'too few'} (${t.n} beam${t.n === 1 ? '' : 's'})`).join(' · ')}.`}) : null,
    el('p', {class: 'note', text: `A beam is compared only with beams of its own quality and width; a quality with fewer than ${BEAM_MIN_N} shows no rank. Counted: a beam's whole shifts of ${MIN_RUN()} minutes or more between its changes, ${f0(BEAM_RANK_M)} m or more. ${out} Next: a beam well past its quality points to its warping or sizing; tap it to open its loom.`})];
}
// Start and end of a beam
const bhM = (lo, hi, w) => lo === 0 ? `${w[0]} ${f0(hi)} m` : hi === Infinity ? `${w[1]} ${f0(lo)} m${w[2]}` : `${f0(lo)} to ${f0(hi)} m`;
function bhEnds(V, keep) {
  const E = beamEnds(D, keep), A = E.start.map((x) => ({...x, name: bhM(x.lo, x.hi, ['First', 'After', ''])})), Z = E.end.map((x) => ({...x, name: bhM(x.lo, x.hi, ['Last', 'Over', ' left']) + (x.lo && x.hi !== Infinity ? ' left' : '')}));
  if (![...A, ...Z].some((x) => x.n)) return [E.gap ? el('p', {class: 'empty', text: beamGapNote()}) : hgf() ? hgfEmpty((n) => `No whole shift of ${n} in these days`, {period: false}) : el('p', {class: 'empty', text: 'No whole shift to count yet. Next: this fills as beams run.'})];
  const has = (x) => x.n >= BEAM_MIN_N && x.rate != null, bars = (R, aria) => hbars(R.filter(has).map((x) => ({label: x.name, v: brkPd(x.rate, x.k), color: 'var(--bar)', text: `${brkF(x.rate, x.k)} · ${f1(x.eff)}%`, title: `${x.name}: ${brkSay(x.rate, x.warp, x.k)}, efficiency ${f1(x.eff)}%, over ${f0(x.n)} shifts on ${x.beams} beams`})),
    {aria, axis: 'Warp breaks a loom a day', fmt: f1, labelW: 150, wideText: true, nosort: true});
  const row = (x, w) => [[x.name, w, has(x) ? brkDayC(x.rate, x.warp, x.k) : '—', has(x) ? f1(x.eff) : '—', f0(x.n), x.beams], [x.name, w, has(x) ? brkPd(x.rate, x.k) : null, has(x) ? x.eff : null, x.n, x.beams]];
  return [el('h4', {class: 'trh', text: 'By metres woven since the beam went on'}), A.some(has) ? bars(A, 'Warp breaks a loom a day by metres since the beam went on') : el('p', {class: 'empty', text: 'No beam that went on in these days has enough whole shifts yet. Next: this fills as beams run.'}),
    el('h4', {class: 'trh', text: 'By metres left on the beam'}), Z.some(has) ? bars(Z, 'Warp breaks a loom a day by metres left on the beam') : el('p', {class: 'empty', text: 'No shift with a known balance yet. Next: this fills with the beam balance files.'}),
    actTable('beamends', ['Stretch', 'Counted by', ['Warp breaks', 'a loom a day'], ['Efficiency', '%'], 'Shifts', 'Beams'], [...A.map((x) => row(x, 'since it went on')), ...Z.map((x) => row(x, 'left'))], [2, 3, 4, 5]),
    el('p', {class: 'note', text: `Each bar: warp breaks a loom a day · efficiency. Whole shifts only, those with a long stop left out; the shift is put where it began (since it went on) or by its middle (left), so the steps are approximate. A shift whose balance is not known is in the first part only. Fewer than ${BEAM_MIN_N} shifts = no figure. Next: expect more breaks in a beam's first and last metres before blaming the loom.`})];
}
// Beam length: changes and beam-stop hours a lakh metres, at the quality's own length and at the length typed
function bhLen(V, keep) {
  const G = beamLength(D, BHLEN, keep), n0 = (v) => v == null ? '—' : f0(v), n1 = (v) => v == null ? '—' : f1(v);
  const inp = el('input', {type: 'number', min: '1000', max: '20000', step: '100', value: String(BHLEN), inputmode: 'numeric', 'aria-label': 'Beam length to try, metres', style: 'width:92px;box-sizing:border-box',
    onchange: (e) => { const v = Math.round(+e.currentTarget.value); if (v > 0) { BHLEN = v; vcSet('w2-beam-len', v); } redrawCard(e.currentTarget); }});
  const ctl = el('div', {class: 'toolbar'}, el('label', {class: 'note'}, 'Length to try ', inp, ' m'));
  if (!G.rows.length) return [ctl, hgf() ? hgfEmpty((n) => `No beam of ${n} went on in these days`, {period: false}) : el('p', {class: 'empty', text: 'No beam went on in these days. Next: this fills as beams are changed.'})];
  const none = G.rows.filter((r) => r.set == null), at = G.len != null ? `at ${f0(G.len)} m` : 'at that length';
  return [ctl, G.len == null ? el('p', {class: 'note', text: `Type a length above ${f0(G.fin)} m, where beams finish, to compare. Next: change Length to try.`}) : null,
    actTable('beamlen', ['Quality', ['Beams', 'went on'], ['Own length', 'm'], ['Changes', 'a lakh m'], ['Hours', 'a lakh m'], ['Changes', at], ['Hours', at], ['Fewer', '% changes']],
      G.rows.map((r) => [[el('span', {}, `${r.hg} · ${r.width} cm`, r.hc != null ? el('div', {class: 'note', text: `${f1(r.hc)} h a change${r.own ? '' : `, average of ${r.width} cm`}`}) : null), r.n,
        r.set == null ? el('span', {class: 'note', text: 'not known'}) : el('span', {}, f0(r.set), el('div', {class: 'note', text: `from ${r.k} beam${r.k === 1 ? '' : 's'}`})), n1(r.per), n0(r.hrs), n1(r.per2), n0(r.hrs2), n0(r.less)],
      [r.hg, r.n, r.set, r.per, r.hrs, r.per2, r.hrs2, r.less]]), [1, 2, 3, 4, 5, 6, 7]),
    none.length ? el('p', {class: 'note', text: `Length not known for ${none.length} qualit${none.length === 1 ? 'y' : 'ies'}: no beam of ${none.length === 1 ? 'it' : 'them'} had its length entered on the day it went on. Next: enter the new length on the loom at gating.`}) : null,
    el('p', {class: 'note', text: `Own length = the median set length of the quality's beams, worked out from the first balance after the change plus the metres woven on it by then${G.late ? `; ${G.late} beam${G.late === 1 ? '' : 's'} whose length was entered late or not at all ${G.late === 1 ? 'is' : 'are'} left out` : ''}. Changes a lakh metres = 1,00,000 ÷ (length − ${f0(G.fin)} m, where beams finish). Hours = beam-stop hours a lakh metres: those changes × the average hours a change (the quality's own with ${BEAM_MIN_N} or more, else its width's). A minus = more changes. The most metres a beam can physically hold is not known to the app. Next: check it with warping before planning a longer beam.`})];
}
// What makes a fall long
function bhFalls(V, keep) {
  const F = beamFallsBy(D, keep), all = [{name: 'All falls', g: '', ...F.all}, ...F.groups.flatMap((g) => g.rows.map((r) => ({...r, g: g.name})))], has = all.filter((r) => r.med != null);
  if (!F.all.n) return [hgf() ? hgfEmpty((n) => `No beam fall of ${n} ended in these days`, {period: false}) : el('p', {class: 'empty', text: 'No beam fall has ended in these days. Next: this fills as beams are changed.'})];
  return [has.length ? hbars(has.map((r) => ({label: r.name, v: r.med, color: r.g ? 'var(--bar)' : 'var(--muted-2)', text: `${f1(r.med)} h`, title: `${r.g ? r.g + ', ' : ''}${r.name}: median ${f1(r.med)} h over ${r.n} falls`})), {aria: 'Median hours of a beam fall', axis: 'Median hours, stop to weaving', fmt: f1, labelW: 150, nosort: true}) : el('p', {class: 'empty', text: `Only ${F.all.n} fall${F.all.n === 1 ? '' : 's'} so far; a median needs ${BEAM_MIN_N}. Next: this fills as beams are changed.`}),
    actTable('beamfalls', ['Which falls', 'Split by', ['Median', 'h'], ['Falls', 'counted']], all.map((r) => [[r.name, r.g || '—', r.med != null ? f1(r.med) : '—', r.n], [r.name, r.g, r.med, r.n]]), [2, 3]),
    el('p', {class: 'note', text: `A beam fall that ended in a new beam, from the stop until the loom wove again: waiting, gating and restarting together. Looms standing for a beam then = both widths, in the shift the fall began. Fewer than ${BEAM_MIN_N} falls = no figure.${F.noq ? ` ${F.noq} fall${F.noq === 1 ? '' : 's'} not in the Quality split: the old or new quality is not known.` : ''} Each split is on its own: a longer median in one can come from another. Next: see the Gating plan on Actions for the days when many beams fall together.`})];
}
// Warp breaks head-group-wise (12 Nov 2026): each head group's break rate over the period (its looms' breaks ÷ machine picks
// × 100k, looms that ran at least min_run_min (60) minutes), against its beam line, highest first. The beams behind it are in its panel.
function warpHgCard(recs, dates, beams) {
  const inP = new Set(dates), by = new Map();
  for (const x of recs) { if (!inP.has(x.date) || x.hg === 'Unassigned' || !ok(x.warp)) continue; const k = key(x.width, x.hg); const o = by.get(k) || {w: x.width, hg: x.hg, warp: 0, picks: 0, min: 0, looms: new Set()}; o.warp += x.warp; o.picks += x.picks || 0; o.min += recMin([x]); o.looms.add(x.loom); by.set(k, o); }
  const G = [...by.values()].filter((o) => o.picks > 0).map((o) => ({...o, rate: o.warp / o.picks * 1e5, k: brkK(o.picks, o.min), line: beamLine(o.w, o.hg), over: beams.filter((b) => b.hg === o.hg && String(b.width) === String(o.w) && b.rate > beamLine(b.width, b.hg)).length})).sort((a, b) => b.rate - a.rate);
  // B chain WT (design 2.1): each head group's warp type over the period (two types: "two warp types", each with its loom-days)
  const WLok = Array.isArray(D.warp_links), wtg = (o) => wtOfRecs(recs.filter((x) => inP.has(x.date) && x.hg === o.hg && String(x.width) === String(o.w)), D.warp_links);
  for (const o of G) o.wt = WLok ? wtg(o) : null;
  const wtTip = (o) => !o.wt ? '' : o.wt.type === 'mixed' ? `; two warp types: ${Object.entries(o.wt.by).map(([t, n]) => `${wtName(t)} ${n} loom-day${n === 1 ? '' : 's'}`).join(', ')}` : `; warp type ${wtName(o.wt.type)}`;
  const wtC = (o) => !o.wt || o.wt.type === 'mixed' ? 'var(--muted-2)' : wtColor(o.wt.type);
  const used = WLok ? WT_ORDER.filter((t) => G.some((o) => o.wt && o.wt.type === t)) : [];
  return card('Breaks by head group', `${G.length} head group${G.length === 1 ? '' : 's'} · warp breaks a loom a day over the period · in the Sorting basis order`,
    el('div', {class: 'toolbar'}, bvSeg('warp'), hgfBar(recs, {hgView: true})),
    G.length ? hbars(G.map((o) => ({label: `${o.hg} · ${o.w}`, v: brkPd(o.rate, o.k), tol: brkPd(o.line, o.k), color: WLok ? wtC(o) : 'var(--bad)', hollow: WLok && o.wt && wtHollow(o.wt.type), text: `${brkF(o.rate, o.k)} · ${brkCt(o.warp)}`, onClick: () => openHg(o.hg, o.w, D.latest),
      title: `${o.hg}, ${o.w} cm: ${brkF(o.rate, o.k)} breaks a loom a day, ${f0(o.warp)} in all over ${f2(o.picks / 1e5)} lakh machine picks on ${o.looms.size} loom${o.looms.size === 1 ? '' : 's'} = ${f2(o.rate)} per 100k machine picks; beam line ${brkF(o.line, o.k)} a loom a day (${f2(o.line)} per 100k); ${o.over} current beam${o.over === 1 ? '' : 's'} past it; ${((v) => `${lostTxt(v)}${v > 0 ? ' a loom above the beam line' : ''}`)(beamLost(recs.filter((x) => inP.has(x.date) && x.hg === o.hg && String(x.width) === String(o.w))))}${wtTip(o)}`})),
      {aria: 'Warp breaks a loom a day by head group', axis: 'Warp breaks a loom a day', fmt: f1, labelW: 150, wideText: true, nameLabel: 'Head group', sortLabel: 'Warp breaks a loom a day'}) : el('div', {class: 'empty', text: 'No head group ran in this period. Next: pick another period above.'}),
    G.length && WLok ? el('div', {class: 'legend'}, used.map((t) => el('span', {class: 'lg'}, wtSq(t), wtName(t))), G.some((o) => o.wt && o.wt.type === 'mixed') ? el('span', {class: 'lg'}, wtSq('unknown'), 'two warp types') : null,
      el('span', {class: 'lg'}, 'faint up to the beam line, solid past it'), el('span', {class: 'lg'}, legendShape('tick'), 'beam line')) : null,
    G.length && !WLok ? el('div', {class: 'legend'}, el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--bad);opacity:.35'}), 'up to the beam line'), el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--bad)'}), 'past it'), el('span', {class: 'lg'}, legendShape('tick'), 'beam line')) : null,
    el('p', {class: 'note', text: `The beam line is ${S().warp_multiple || 2}× the head group's median rate, at least ${S().warp_min_rate || 3} per 100k machine picks, drawn as the breaks a loom a day it allows. A head group past it on most of its looms points to the yarn or the warping of that quality rather than one beam. Switch to Loom-wise for the beam each loom carries now. Click a bar to open the head group.`}));
}
// ---- B chain WT (21 Dec 2026; design 2026-12-21_warp-type-analysis-design.md section 2.1): By warp type. The tab's loom-days
// (its period and width, min_run_min (60) minutes or more) grouped by warp type or by warp yarn (wtGroups, calc.js): the
// tab's own breaks and machine picks one level up, nothing new worked. Each bar's tick is the floor's rate for the same
// period and width (not a benchmark: Call 4). A whole-floor view: the head group filter is greyed (L1). Level (WTL) is a
// view choice kept with the email (core.js); the opened type and yarn are kept while the app is open; Not known is its own
// row with its share of the period's picks, never spread into the types (Call 5).
let WTOPEN = '', WTYOPEN = '', WTF = null;
const wtf = () => WTF && WTF.tab === TAB ? WTF.t : '';
const wtSq = (t) => el('span', {class: 'sq', style: wtHollow(t) ? `background:transparent;border:2px solid ${wtColor(t)};box-sizing:border-box` : `background:${wtColor(t)}`});
function warpTypeCard(L, dates, pick) {
  const WL = D.warp_links, ph = window.matchMedia('(max-width: 560px)').matches;
  const span = WPER === 'range' ? rngNote(days0()) : wSpan(dates);
  const lv = el('div', {class: 'seg', role: 'group', 'aria-label': 'Level'}, [['type', 'Warp type'], ['yarn', 'Warp yarn']].map(([v, t]) => el('button', {type: 'button', 'aria-pressed': WTL === v ? 'true' : 'false', text: t,
    onclick: (e) => { WTL = v; vcSet('w2-warp-level', v); redrawCard(e.currentTarget); }})));
  const bar = el('div', {class: 'toolbar'}, lv, hgfBar(L, {hgView: 'By warp type'}));
  if (!Array.isArray(WL)) return card('By warp type', span, bar, el('div', {class: 'empty', text: 'Warp types are not in this data yet. Next: they come with the next daily run (every hour, 10:40 to 16:40 IST).'}));
  const G = wtGroups(L, WTL === 'yarn' ? 'yarn' : 'type', WL), T = wtGroups(L, 'type', WL), unk = T.rows.find((r) => r.type === 'unknown');
  if (!G.rows.length) return card('By warp type', span, bar, el('div', {class: 'empty', text: `No loom ran ${MIN_RUN()} min or more ${WPER === 'day' ? 'on ' + dfmt(D.latest) : 'in this period'}. Next: pick another period.`}));
  const own = typeof fxWarpLoss === 'function' && typeof fxOn === 'function' && fxOn() && !isPlant();
  const loss = (r) => { if (!own) return null; if (!('ls' in r)) r.ls = fxWarpLoss(r.recs); return r.ls; };
  const lossC = (r) => { const x = loss(r); return !x ? el('span', {class: 'note', text: 'loading…'}) : x.rs != null ? sortAs(el('span', {}, el('b', {text: fxMoney(x.rs)}), wtRule(r, x)), x.rs) : el('span', {class: 'pill muted', text: x.timed ? 'not priced' : 'no warp minutes yet'}); };
  // MB15A: on a new page the savings rule's lines (the rupees are the period's: what they are a day first), on a phone as well
  const phR = ph && own && npIs();
  const wtRule = (r, l) => { if (!npIs()) return []; const K = new Set(r.recs.map((x) => `${x.date}|${x.loom}|${x.width}|${x.hg}`)); const L = npRulePer(l.rs, dates, (x) => K.has(`${x.date}|${x.loom}|${x.width}|${x.hg}`)); return npRuleN(L.length && l.cov < 1 - 1e-9 ? [...L, `priced for ${fcGuessPct(l.cov)} of the picks lost`] : L); };
  const fl = G.tot.rate, tip0 = (r) => `${r.name}${WTL === 'yarn' && r.type !== 'unknown' ? ` (${wtName(r.type)})` : ''}: ${brkF(r.rate, r.pk)} breaks a loom a day, ${f0(r.warp)} in all over ${f2(r.picks / 1e5)} lakh machine picks = ${f2(r.rate)} per 100k machine picks; ${ok(r.share) ? f1(100 * r.share) + '%' : '—'} of the period's breaks; ${r.looms.size} loom${r.looms.size === 1 ? '' : 's'}, ${r.qs.size} qualit${r.qs.size === 1 ? 'y' : 'ies'}; at the floor's rate ${brkF(fl, r.pk)} a loom a day (${f2(fl)} per 100k)`;
  // on a phone a warp yarn's label starts with its type's short name, so the type stays in view when a long name is cut
  // WD2: the picks lost of each row's looms above their own quality's benchmark (never against the tick here, the floor's rate)
  const plOf = (r) => { if (!('pl' in r)) r.pl = bkLost(D, D.latest, r.recs, 'warp', dates).v; return r.pl; };
  const bars = G.rows.filter((r) => ok(r.rate)).map((r) => ({label: WTL === 'yarn' && r.type !== 'unknown' && ph ? `${wtShort(r.type)} · ${r.name}` : r.name, v: brkPd(r.rate, r.pk), tick: brkPd(fl, r.pk), color: wtColor(r.type), hollow: wtHollow(r.type),
    text: `${brkF(r.rate, r.pk)} · ${f0(r.warp)} (${ok(r.share) ? f0(100 * r.share) + '%' : '—'})`, title: `${tip0(r)}; ${ok(plOf(r)) ? (plOf(r) > 0 ? `${lostLk(plOf(r))} lakh picks lost a day above its qualities' benchmarks` : 'no picks lost above its qualities\' benchmarks') : 'picks lost not known'}`, share: r.share, warp: r.warp, picks: r.picks, pl: plOf(r)}));
  const chart = WTL === 'yarn'
    ? hbars(bars, {aria: 'Warp breaks a loom a day by warp yarn', axis: 'Warp breaks a loom a day', fmt: f1, labelW: 190, wideText: true, nameLabel: 'Warp yarn', sortLabel: 'Breaks a loom a day', sortId: 'warp-yarn-rate',
        sortBases: [{v: 'warp', label: 'Breaks in all', get: (r) => r.warp}, {v: 'share', label: 'Share of breaks', get: (r) => r.share}, {v: 'pl', label: 'Picks lost', get: (r) => r.pl}, {v: 'picks', label: 'Picks', get: (r) => r.picks}]})
    : hbars(bars, {aria: 'Warp breaks a loom a day by warp type', axis: 'Warp breaks a loom a day', fmt: f1, labelW: 150, wideText: true, nosort: true});
  const used = new Set(T.rows.map((r) => r.type)), gone = WT_ORDER.filter((t) => t !== 'unknown' && !used.has(t));
  const legend = el('div', {class: 'legend'}, WT_ORDER.filter((t) => used.has(t)).map((t) => el('span', {class: 'lg'}, wtSq(t), wtName(t))), ok(fl) ? el('span', {class: 'lg'}, legendShape('tick'), 'the floor\'s rate, on the same picks') : null);
  // the table: a type opens its warp yarns beneath it, a yarn its qualities, each with Open › to its Loom-wise card
  const cols = ph ? [WTL === 'yarn' ? 'Warp yarn' : 'Warp type', ...(phR ? [['Realisation lost', '₹ on warp stops']] : []), ['Warp breaks', 'a loom a day']]
    : [WTL === 'yarn' ? 'Warp yarn' : 'Warp type', ...(WTL === 'yarn' ? ['Type'] : []), 'Qualities', 'Looms', ['Machine picks', 'lakh'], ['Warp breaks', 'a loom a day'], ['Share', '% of breaks'], ['Picks lost', 'lakh a day'], ...(own ? [['Realisation lost', '₹ on warp stops']] : [])];
  const numC = ph ? [1, 2, 3] : cols.map((c, i) => i).filter((i) => i >= (WTL === 'yarn' ? 2 : 1));
  const cells = (r, name) => ph ? [name, ...(phR ? [lossC(r)] : []), brkDayC(r.rate, r.warp, r.pk, el('div', {class: 'note', text: ok(plOf(r)) ? (plOf(r) > 0 ? `${lostLk(plOf(r))} lakh lost` : 'none lost') : 'lost: —'}))] : [name, ...(WTL === 'yarn' ? [r.type === 'unknown' ? '—' : wtShort(r.type)] : []), r.qs.size, r.looms.size, f2(r.picks / 1e5), brkDayC(r.rate, r.warp, r.pk), ok(r.share) ? f1(100 * r.share) + '%' : '—', sortAs(lostLk(plOf(r)), plOf(r)), ...(own ? [lossC(r)] : [])];
  const tr = (r, name, o) => { const t = el('tr', {class: o.cls || null, tabindex: o.click ? '0' : null, title: ph ? tip0(r) : null, 'data-wt': r.name, 'data-wtk': r.k, onclick: o.click || null, onkeydown: o.click ? (e) => { if (e.key === 'Enter') o.click(e); } : null});
    cells(r, name).forEach((c, i) => t.append(el('td', {class: numC.includes(i) ? 'num' : null, 'data-sort': c && c.dataset && c.dataset.sort != null ? c.dataset.sort : null}, c))); return t; };
  // Round GL2 (guessed links design 3.5): a row whose type rests partly on an open guessed link carries the tag (every role)
  const gTag = (r) => typeof fxGuessTag === 'function' ? fxGuessTag(r, {warp: true}) : null;
  const nameEl = (r, open, sub) => el('span', {}, wtSq(r.type), ' ', open != null ? el('button', {type: 'button', class: 'link', 'aria-expanded': open ? 'true' : 'false', text: `${open ? '▾' : '▸'} ${r.name}`}) : r.name, gTag(r), sub ? el('div', {class: 'note', text: sub}) : null);
  // CQF (Divyam, 23 Dec 2026, spec 13.3): each quality is a row of the same columns (wtQRows, calc.js); its share is of the row it sits under
  const lastD = dates.length > 1 ? dates[dates.length - 1] : null;
  const qRows = (r) => wtQRows(r.recs, lastD), looms = (n) => `${n} loom${n === 1 ? '' : 's'}`;
  const qNow = (q) => lastD ? `${q.now || 'none'} on ${dfmt(lastD)}` : null;
  const qTr = (q) => {
    const nm = q.hg === 'Unassigned' ? 'no head group' : q.hg;
    const name = el('div', {class: 'wtq'}, el('span', {text: `${nm} · ${q.w} cm `}),
      q.hg !== 'Unassigned' ? el('button', {type: 'button', class: 'link', text: 'Open ›', 'aria-label': `Open ${q.hg}, ${q.w} cm on the Loom-wise card`, onclick: (e) => { e.stopPropagation(); pick(q.k); }}) : null,
      ph ? el('div', {class: 'note', text: looms(q.looms.size) + (lastD ? `, ${qNow(q)}` : '')}) : null);
    const lm = lastD ? el('div', {}, String(q.looms.size), el('div', {class: 'note', text: qNow(q)})) : q.looms.size;
    const row = ph ? [name, ...(phR ? [lossC(q)] : []), brkDayC(q.rate, q.warp, q.pk, el('div', {class: 'note', text: ok(plOf(q)) ? (plOf(q) > 0 ? `${lostLk(plOf(q))} lakh lost` : 'none lost') : 'lost: —'}))]
      : [name, ...(WTL === 'yarn' ? [''] : []), '', lm, f2(q.picks / 1e5), brkDayC(q.rate, q.warp, q.pk), ok(q.share) ? f1(100 * q.share) + '%' : '—', lostLk(plOf(q)), ...(own ? [lossC(q)] : [])];
    const t = el('tr', {class: 'sub2', 'data-wtq': q.k});
    row.forEach((c, i) => t.append(el('td', {class: numC.includes(i) ? 'num' : null}, c)));
    return t;
  };
  const tb = el('tbody');
  for (const r of G.rows) {
    if (WTL === 'yarn' || r.type === 'unknown') {
      const open = WTYOPEN === r.k;
      tb.append(tr(r, nameEl(r, open, r.type === 'unknown' ? wtUnkNote(r) : null), {click: (e) => { WTYOPEN = open ? '' : r.k; redrawCard(e.currentTarget); }}));
      if (open) for (const q of qRows(r)) tb.append(qTr(q));
      continue;
    }
    const open = WTOPEN === r.type;
    tb.append(tr(r, nameEl(r, open), {click: (e) => { WTOPEN = open ? '' : r.type; WTYOPEN = ''; redrawCard(e.currentTarget); }}));
    if (!open) continue;
    for (const y of wtGroups(r.recs, 'yarn', WL).rows) {
      const yo = WTYOPEN === y.k;
      tb.append(tr(y, el('span', {style: 'padding-left:18px;display:inline-block'}, nameEl(y, yo)), {cls: 'sub', click: (e) => { e.stopPropagation(); WTYOPEN = yo ? '' : y.k; redrawCard(e.currentTarget); }}));
      if (yo) for (const q of qRows(y)) tb.append(qTr(q));
    }
  }
  const t = el('table');
  t.append(el('thead', {}, el('tr', {}, cols.map((h, i) => Array.isArray(h) ? th(h[0], h[1], numC.includes(i)) : th(h, null, numC.includes(i))))), tb);
  const stale = D.warp_links_at && D.latest && D.warp_links_at < D.latest ? `Warp types as of ${dfmt(D.warp_links_at)} (the masters could not be read since; Next: the next daily run reads them again). ` : '';
  return card('By warp type', `${span} · ${brkF(G.tot.rate, G.tot.k)} warp breaks a loom a day on the floor (${brkSm(G.tot.rate, G.tot.warp)})`, bar, chart, legend,
    el('p', {class: 'note', text: `${stale}Warp type and warp yarn come from each quality's fabric in the fabric masters. Not known = loom-days with no fabric link (Next: Head-group links), a trial, or a fabric whose warp is unclear (Next: Data issues).${unk && ok(unk.pshare) ? ` Not known: ${f0(100 * unk.pshare)}% of the period's picks.` : ''}${gone.length ? ` No loom-day on ${gone.map(wtName).join(', ')} in this period.` : ''} The tick on each bar is what the floor's rate for the same period and width comes to on the row's own picks, not a benchmark; Picks lost (lakh a day) are each loom's above its own quality's warp benchmark. Click a ${WTL === 'yarn' ? 'warp yarn' : 'warp type'} in the table to open ${WTL === 'yarn' ? 'its qualities' : 'its warp yarns'}. Under a warp yarn, each quality's looms are the ones that ran it in the period (a loom that changed quality counts in both, so they can add up to more than the yarn's)${ph ? '' : ' and its share is of that yarn\'s breaks'}.`}),
    el('div', {class: 'tablebox'}, t));
}
const wtUnkNote = (r) => Object.entries(r.why || {}).sort((a, b) => b[1] - a[1]).map(([w, p]) => `${wtWhy(w)}${ok(r.picks) && r.picks > 0 ? ` (${f0(100 * p / r.picks)}%)` : ''}`).join('; ');
// Audit D1 (Divyam, 21 Dec 2026): Warp's period bar reads as every other: Last day, 7, 14, 30 days, Month to date, Dates (the
// date the day button used to carry is in the span beside the bar). WPER: 'day', '7', '14', '30', 'mtd' or 'range'; the page opens on 'day'.
const W_PERS = [['day', 'Last day', 'Day'], ['7', '7 days', '7d'], ['14', '14 days', '14d'], ['30', '30 days', '30d'], ['mtd', 'Month to date', 'MTD'], ['range', 'Dates', 'Dates']];
function wDates() {
  const cd = D.complete_days || [];
  if (WPER === 'day') return [D.latest];
  if (WPER === 'range') return rngDays(days0());
  if (WPER === 'mtd') return cd.filter((d) => d <= D.latest && d.slice(0, 7) === D.latest.slice(0, 7));
  return cd.slice(-(+WPER || 7));
}
// what the Loom-wise cards and the bar say of the period
const wSpan = (dates) => !dates.length ? '' : `${dates.length === 1 ? dfmt(dates[0]) : `${dfmt(dates[0])} – ${dfmt(dates[dates.length - 1])}`} · ${dates.length} day${dates.length === 1 ? '' : 's'}`;
function pageWarp() {
  const C = warpCards(), s = el('section', {class: 'page', id: 'warp'});
  s.append(el('div', {}, el('h2', {text: `Warp breaks, ${wLabel()}`}),
    el('p', {class: 'lead', text: 'Warp stops point to warping and beam quality rather than loom settings. The main figure is breaks a loom a day; the total and the rate per 100,000 machine picks stand small beside it.'})));
  s.append(C.kpis(), el('div', {class: 'stack pergrp'}, ...[C.bar(), C.type(), C.qual(), C.loom(), ...C.beam()].filter(Boolean)), cardFn(beamRunCard), cardFn(beamHistCard), C.trend(), el('div', {class: 'split'}, C.flag(), C.med()));   // MB5 (30), BM3: the two outside the period group read every beam in the data
  return s;
}
// The tab's cards, each on its own (MB10: Floor's warp breaks draws them one at a time)
function warpCards() {
  const dates = wDates();
  const L = (D.loomdays || []).filter((x) => dates.includes(x.date) && inW(x.width) && x.run >= MIN_RUN());
  const A = agg(L);
  const day = agg(latestRecs()), wk = agg((D.loomdays || []).filter((x) => (D.complete_days || []).slice(-7).includes(x.date) && inW(x.width) && x.run >= MIN_RUN()));
  if (typeof wkPut === 'function') { wkPut('I1:day', day ? {what: `every loom on ${dfmt(D.latest)}`, warp: day.warp, picks: day.picks, t: recMin(latestRecs())} : null); wkPut('I1:week', wk ? {what: 'the last 7 days', warp: wk.warp, picks: wk.picks, t: wk.picks / 1e5 * 1440 / wk.warpK} : null); }   // Round J
  const per = () => el('div', {class: 'seg', role: 'group', 'aria-label': 'Period'}, W_PERS.map(([v, t, sh]) => el('button', {type: 'button', 'aria-pressed': WPER === v ? 'true' : 'false', 'aria-label': t, onclick: () => { WPER = v; vcSet('w2-warp-period', v); render(); }},
    el('span', {class: 'lgl', text: t}), el('span', {class: 'sml', text: sh}))));
  const by = new Map();
  for (const x of L) { const k = key(x.width, x.hg); if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  const qs0 = [...by.entries()].map(([k, recs]) => ({k, w: recs[0].width, hg: recs[0].hg, recs, A: agg(recs)})).filter((q) => q.A);
  // CQ2: the rate and the efficiency on the basis picked (C; null with under CQ_MIN_H running hours); the breaks and the looms are As run, the plant's own count
  for (const q of qs0) { const G = cqAgg(D, q.recs, cqBasis()); q.C = G.A; q.h = G.h; q.B = wpBench(D, D.latest).of(q.w, q.hg); q.bm = q.B ? q.B.v : null; q.pl = q.C && q.B ? bkLost(D, D.latest, G.recs, 'warp', dates).v : null; }   // WD2: its warp benchmark, and the picks lost above it
  // MB5 (app audit change 29): most picks lost first, everywhere on the tab; those with no benchmark after them, most breaks first
  const plFirst = (a, b) => (ok(b.pl) ? b.pl : -1) - (ok(a.pl) ? a.pl : -1) || b.A.warp - a.A.warp;
  qs0.sort(plFirst);
  const cR = (q) => q.C ? q.C.warpRate : null, cK = (q) => q.C ? brkPd(q.C.warpRate, q.C.warpK) : null, cLow = (q) => el('span', {class: 'pill muted', title: `${cqLowTxt(q.h)}: no figure. Next: pick a longer period, or As run.`, text: `under ${CQ_MIN_H} h`});
  // B chain WT (design 2.1): each quality's warp type (two types: 'mixed', on pointing each with its loom-days); the Warp type
  // box keeps the qualities of one type (a quality with two types counts under each), for the tab's visit only
  const WLok0 = Array.isArray(D.warp_links), WTF0 = WLok0 ? wtf() : '';
  for (const q of qs0) q.wt = WLok0 ? wtOfRecs(q.recs, D.warp_links) : null;
  const qs = WTF0 ? qs0.filter((q) => q.wt && (q.wt.type === WTF0 || (q.wt.type === 'mixed' && q.wt.by[WTF0]))) : qs0;
  // Round L1 (design 4.3): the head group filter IS the Loom-wise card's quality (one control): a filter on picks it; picking a
  // quality there sets the filter for the tab; a quality picked in By quality moves a filter that is on
  const wf = hgf();
  if (wf && by.has(key(wf.w, wf.hg))) WQ = key(wf.w, wf.hg);
  if (!WQ || !by.has(WQ)) WQ = qs.length ? qs[0].k : qs0.length ? qs0[0].k : '';
  const wPick = (k) => { const q0 = qs0.find((x) => x.k === k), f = hgf() && q0; WQ = k; if (f) hgfSet(q0.hg, q0.w); if (npIs()) npGo('floor-warp/wloom'); else if (!f) render(); };
  const t = el('table');
  t.append(el('thead', {}, el('tr', {}, ['Head group', ...(WLok0 ? ['Warp type'] : []), ['Picks lost', 'lakh a day'], ['Looms', 'ran'], ['Warp breaks', 'a loom a day'], ['Benchmark', 'a loom a day'], ['Efficiency', '%']].map((h, i) => Array.isArray(h) ? th(h[0], h[1], true) : th(h, null, false)))));
  const wtCell = (q) => !q.wt ? null : el('td', {title: q.wt.type === 'mixed' ? 'Two warp types: ' + Object.entries(q.wt.by).map(([t, n]) => `${wtName(t)} ${n} loom-day${n === 1 ? '' : 's'}`).join(', ') : wtName(q.wt.type)},
    q.wt.type === 'mixed' ? 'Two types' : el('span', {}, wtSq(q.wt.type), ' ', wtShort(q.wt.type)), typeof fxGuessTag === 'function' ? fxGuessTag(q.wt, {warp: true}) : null);   // Round GL2: a type from a guessed link
  const tb = el('tbody');
  for (const q of qs) {
    tb.append(el('tr', {class: 'pick' + (q.k === WQ ? ' sel' : ''), tabindex: '0', onclick: () => wPick(q.k), onkeydown: (e) => { if (e.key === 'Enter') wPick(q.k); }},
      el('td', {}, hgLink(q.hg, q.w, D.latest), el('div', {class: 'note', text: q.w + ' cm'})), wtCell(q), el('td', {class: 'num', 'data-sort': ok(q.pl) ? String(q.pl) : ''}, el('b', {text: lostLk(q.pl)})), el('td', {class: 'num'}, String(q.A.looms), gonePlus(q.w, q.hg)),
      el('td', {class: 'num', 'data-sort': q.C ? String(brkPd(q.C.warpRate, q.C.warpK) ?? '') : ''}, q.C ? brkDayC(q.C.warpRate, q.C.warp, q.C.warpK) : cLow(q), q.bm > 0 && q.C ? el('div', {class: 'note', text: `${bkTimes(q.C.warpRate / q.bm, 2)} the benchmark`}) : null), el('td', {class: 'num', 'data-sort': ok(q.bm) && q.C ? String(brkPd(q.bm, q.C.warpK) ?? '') : ''}, ok(q.bm) ? q.C ? brkDayC(q.bm, null, q.C.warpK) : `${f2(q.bm)} per 100k` : '—', ok(q.bm) ? el('div', {class: 'note', text: wpTxt(q.B)}) : null), el('td', {class: 'num'}, q.C ? f1(q.C.eff) : cLow(q))));
  }
  t.append(tb);
  // The period switch governs By quality, Loom-wise and Breaks by beam: it sits above them and stays in view while
  // you scroll through them (sticky, 10 Nov 2026).
  const bar = () => el('div', {class: 'toolbar stickper'}, el('span', {class: 'note', text: 'Period'}), per(), WPER === 'range' ? rngCtl(days0(), render) : null, el('span', {class: 'note', text: WPER === 'range' ? rngNote(days0()) : wSpan(dates)}),
    // Round D: the floor's break rate (Σ breaks ÷ Σ picks × 100k, loom-days of min_run_min (60) minutes or more, this width), this week vs last week
    wkPill(wkBy((D.loomdays || []).filter((x) => inW(x.width) && x.run >= MIN_RUN()), D.latest, (x) => x.date, (L) => { const a = agg(L); return a ? brkPd(a.warpRate, a.warpK) : null; }, 'down'),
      {what: 'Warp breaks', fmt: f1, unit: BRK_U, n: (s) => { const a = agg((D.loomdays || []).filter((x) => inW(x.width) && x.run >= MIN_RUN() && x.date >= s.from && x.date <= s.to)); return a ? a.warp : null; }}));
  // Round C3 (audit #13): above the table, the qualities as ranked bars: Picks lost (MB5, the one it opens on; the times it is over its
  // benchmark small beside it), Breaks (each with its share of the period's breaks) or Rate (breaks per 100k picks, lime up to the
  // benchmark rate's tick, red past it); the switch is kept while the app is open
  const QS = shareOf(qs, (q) => q.A.warp), wb = (v, t) => el('button', {type: 'button', 'aria-pressed': WQV === v ? 'true' : 'false', text: t, onclick: () => { WQV = v; render(); }});
  const qLoss = QS.filter((q) => ok(q.pl) && q.pl > 0), noPl = QS.filter((q) => !ok(q.pl)).length, nil = QS.length - qLoss.length - noPl;   // nil: at or below the benchmark, named under the bars
  const qBars = !QS.length ? null : WQV === 'pl'
    ? qLoss.length ? hbars(qLoss.map((q) => { const x = q.bm > 0 && q.C ? bkTimes(cR(q) / q.bm, 2) : ''; return {label: `${q.hg} · ${q.w}`, v: q.pl, color: 'var(--bad)', rate: cK(q), n: q.A.warp, text: `${lostLk(q.pl)}${x ? ` · ${x}` : ''}`, onClick: () => wPick(q.k),
        title: `${q.hg}, ${q.w} cm: ${lostLk(q.pl)} lakh picks lost a day ${q.C ? ` · ${brkSay(cR(q), q.C.warp, q.C.warpK)}` : ''}${x ? `, ${x} its benchmark of ${brkF(q.bm, q.C.warpK)}` : ''}`}; }),
      {aria: 'Picks lost to warp breaks by quality, lakh a day', axis: 'Picks lost to warp breaks above the benchmark, lakh a day', fmt: (v) => pn(v, 3), labelW: 160, wideText: true, nameLabel: 'Quality', sortLabel: 'Picks lost', sortId: 'warp-q-pl', sortBases: [{v: 'rate', label: 'Breaks a loom a day', get: (r) => r.rate}, {v: 'n', label: 'Breaks in all', get: (r) => r.n}]})
      : el('p', {class: 'empty', text: noPl === QS.length ? 'Picks lost cannot be worked for any quality here yet: no warp benchmark, too few running hours, or no warp minutes in the files. Next: pick A loom a day or In all.' : 'No quality lost picks to warp breaks above its benchmark in this period. Next: pick A loom a day or In all, or a longer period.'})
    : WQV === 'rate'
    ? hbars(QS.filter((q) => ok(cR(q))).map((q) => { const m = q.bm; return {label: `${q.hg} · ${q.w}`, pl: q.pl, v: cK(q), tol: m > 0 ? brkPd(m, q.C.warpK) : null, past: 'var(--bad)', text: `${f1(cK(q))} · ${brkCt(q.C.warp)}`, onClick: () => wPick(q.k),
        title: `${q.hg}, ${q.w} cm: ${brkSay(cR(q), q.C.warp, q.C.warpK)}${ok(m) ? ` · benchmark ${brkRef(m, q.C.warpK)}, ${wpTxt(q.B)}${m > 0 ? ` · ${bkTimes(cR(q) / m, 2)} it` : ''} · ${ok(q.pl) ? (q.pl > 0 ? `${lostLk(q.pl)} lakh picks lost a day` : 'no picks lost') : 'picks lost not known'}` : ' · no benchmark rate yet'}`}; }),
      {aria: 'Warp breaks a loom a day by quality against its benchmark', axis: 'Warp breaks a loom a day', fmt: f1, labelW: 160, wideText: true, nameLabel: 'Quality', sortLabel: 'Breaks a loom a day', sortId: 'warp-q-rate', sortBases: [{v: 'pl', label: 'Picks lost', get: (r) => r.pl}]})
    : hbars(QS.filter((q) => ok(q.A.warp)).map((q) => ({label: `${q.hg} · ${q.w}`, v: q.A.warp, share: q.share, text: `${f0(q.A.warp)} · ${ok(q.share) ? f0(100 * q.share) + '%' : '—'}`, onClick: () => wPick(q.k),
        title: `${q.hg}, ${q.w} cm: ${f0(q.A.warp)} breaks, ${ok(q.share) ? f1(100 * q.share) + '%' : '—'} of the period's ${f0(A && A.warp)}`})),
      {aria: 'Warp breaks by quality with each one\'s share', axis: 'Warp breaks in the period', fmt: f0, labelW: 160, wideText: true, nameLabel: 'Quality', sortLabel: 'Breaks in all', sortId: 'warp-q-n', sortBases: [{v: 'share', label: 'Share of breaks', get: (r) => r.share}]});
  const noMed = qs.filter((q) => !(ok(q.bm) && q.bm > 0)).length;
  // B chain WT: By warp type first; its Open › picks the quality on the Loom-wise card and goes to it
  const wOpen = (k) => { wPick(k); setTimeout(() => { const h = [...document.querySelectorAll('#main .card h3')].find((x) => x.textContent.startsWith('Loom-wise')); if (h) h.scrollIntoView({block: 'start'}); }, 0); };
  const type = () => cardFn(() => warpTypeCard(L, dates, wOpen));
  const wtBox = WLok0 ? pickSelect({label: 'Warp type', aria: 'Warp type filter', placeholder: 'Search a warp type', value: WTF0, items: [{v: '', label: 'All warp types'}, ...WT_ORDER.map((t) => ({v: t, label: wtName(t)}))],
    onPick: (v) => { WTF = v ? {tab: TAB, t: v} : null; render(); }}) : null;
  const wtChip = WTF0 ? el('button', {type: 'button', class: 'hgfchip', 'aria-label': `Clear the warp type filter, ${wtName(WTF0)}: show every warp type`, title: 'Clear the warp type filter', onclick: () => { WTF = null; render(); }},
    el('span', {class: 'offph', text: `Only ${wtName(WTF0)}`}), el('span', {class: 'onph', text: `Only ${wtShort(WTF0)}`}), el('span', {'aria-hidden': 'true', text: ' ✕'})) : null;
  const qual = () => card('By quality', WTF0 ? `${f0(qs.reduce((a, q) => a + q.A.warp, 0))} breaks in total, ${wtName(WTF0)} only · select a quality to see its looms` : `${f0(A && A.warp)} breaks in total for this period · picks lost, breaks a loom a day and efficiency ${cqName()} · select a quality to see its looms`,
    QS.length || WTF0 ? el('div', {class: 'toolbar'}, QS.length ? el('div', {class: 'seg', role: 'group', 'aria-label': 'Picks lost, breaks a loom a day or breaks in all'}, wb('pl', 'Picks lost'), wb('rate', 'A loom a day'), wb('n', 'In all')) : null, cqSeg(), wtBox, wtChip) : null, qBars,
    !QS.length && WTF0 ? el('div', {class: 'empty', text: `No quality on ${wtName(WTF0)} ran in this period. Next: clear the warp type filter (✕) or pick another period.`}) : null,
    ...(!QS.length ? [] : WQV === 'pl' ? notePh(`${LOST_WHAT}, added over the quality's looms, a day over the period; the small figure is its rate against that benchmark.${noPl ? ` ${noPl} qualit${noPl === 1 ? 'y has' : 'ies have'} no figure yet and no bar: no benchmark, or too few running hours. The table below says which.` : ''}${nil && qLoss.length ? ` ${nil} more lost none (at or below ${nil === 1 ? 'its' : 'their'} benchmark), so no bar.` : ''} Tap or click a bar to pick the quality below. Next: Loom-wise shows its looms.`,
      `Picks lost = what the breaks above the benchmark cost, a day; beside it, the rate against that benchmark.${noPl ? ` ${noPl} with no figure yet: the table says why.` : ''}${nil && qLoss.length ? ` ${nil} more lost none, so no bar.` : ''} Next: tap a bar, then see Loom-wise.`) : [el('p', {class: 'note', text: WQV === 'rate' ? `Lime up to the tick (the quality's warp benchmark: what the best quarter of its looms reached over 14 days in the last 60), red past it. Picks lost are the looms' above it, a day over the period.${noMed ? ` ${noMed} qualit${noMed === 1 ? 'y has' : 'ies have'} no benchmark rate yet, so ${noMed === 1 ? 'its bar is' : 'their bars are'} lime with no tick.` : ''} Tap or click a bar to pick the quality below. Next: Loom-wise shows its looms.` : 'Each bar is the quality\'s breaks in the period, with its share of all the breaks. Tap or click a bar to pick the quality below. Next: Rate compares each with its benchmark rate.'})]),
    el('div', {class: 'tablebox'}, t));

  // B chain WT: the Loom-wise card follows the quality picked, whatever the Warp type box keeps
  const q = qs0.find((x) => x.k === WQ);
  const loom = () => {
  if (wf && !by.has(key(wf.w, wf.hg))) return card(`Loom-wise: ${wf.hg}, ${wf.w} cm`, WPER === 'range' ? rngNote(days0()) : wSpan(dates),
    el('div', {class: 'toolbar'}, hgfBar(L, {noAll: true})), hgfEmpty((n) => `No loom ran ${n} for ${MIN_RUN()} min or more ${WPER === 'day' ? 'on ' + dfmt(D.latest) : 'in this period'}`, {period: WPER !== 'day'}));
  return !q ? npIs() ? el('p', {class: 'empty', text: 'No quality ran in this period. Next: pick another period above.'}) : null : cardFn(() => {
    // WD3 (spec 6a): its looms on the tab's period, or each since its own beam changeover (the loom-days of this quality in it)
    const LB = LPG['warp-looms'] === 'beam' ? perBeams() : null, byL = new Map();
    for (const x of LB ? LB.on.flatMap((p) => beamRecs(D, p)).filter((y) => y.hg === q.hg && String(y.width) === String(q.w) && y.run >= MIN_RUN()) : q.recs) { if (!byL.has(x.loom)) byL.set(x.loom, []); byL.get(x.loom).push(x); }
    const rows = [...byL.entries()].map(([loom, recs]) => ({loom, recs, A: agg(recs), bp: LB ? LB.by.get(loom) : null, beams: [...new Set(recs.map((x) => x.beam).filter(Boolean))]})).filter((r) => r.A);
    const med = (bench(q.w, q.hg) || {}).warp_med;
    const bm = q.bm, okB = ok(bm) && bm > 0; for (const r of rows) { r.lost = bkLost(D, D.latest, r.recs, 'warp', null).rows[0]; r.pl = r.lost && ok(r.lost.lost) ? r.lost.lost : null; r.x = okB && ok(r.A.warpRate) ? bkTimes(r.A.warpRate / bm) : ''; }   // WD2: against the warp benchmark; the flag line stays on the median
    const one = !LB && dates.length === 1, al = (r, y) => brkAllowed(y, r.A.picks);   // Divyam, 30 Dec 2026: one day of each loom: its number of breaks, against what the benchmark allows on its picks
    const rt = one ? 'Breaks' : 'Breaks a day', pd = (r) => one ? r.A.warp : brkPd(r.A.warpRate, r.A.warpK), alD = (r, y) => one ? al(r, y) : brkPd(y, r.A.warpK); rows.sort(plFirst);   // MB5
    if (typeof wkPut === 'function') wkPut('I1', rows[0] ? {one, what: loomQ(rows[0].loom, rows[0].recs[0].date, rows[0].recs[rows[0].recs.length - 1].date), warp: rows[0].A.warp, picks: rows[0].A.picks, t: one ? null : recMin(rows[0].recs), loom: 1, med, bm: okB ? bm : null} : null);   // Round J
    // Round C3 (audit #47): above the table, each loom's rate with its head group's median as a tick, red past the flag line
    // (S().warp_multiple × the median); with no median, the bar alone
    const mult = S().warp_multiple || 2, okM = ok(med) && med > 0;
    const lossRows = rows.filter((r) => r.pl > 0), wlb = (v, t) => el('button', {type: 'button', 'aria-pressed': WLV === v ? 'true' : 'false', text: t, onclick: (e) => { WLV = v; vcSet('w2-warp-loom-bars', v); redrawCard(e.currentTarget); }});
    const ltip = (r) => `Loom ${r.loom} (${q.hg}): ${r.bp ? `${beamSince(r.bp)}, ` : ''}${okB ? `${lostTxt(r.pl)} · ` : ''}${one ? `${f0(r.A.warp)} breaks` : brkSay(r.A.warpRate, r.A.warp, r.A.warpK, 'breaks a day')}${okB ? ` · ${r.x} the ${f1(alD(r, bm))} the benchmark allows` : ' · no benchmark yet'}${okM ? ` · flag line ${f1(alD(r, mult * med))}` : ''}`;
    return card(`Loom-wise: ${q.hg}, ${q.w} cm`, `${LB ? 'each loom since its own beam changeover' : WPER === 'range' ? rngNote(days0()) : wSpan(dates)} · As run`,
      el('div', {class: 'toolbar'}, hgfBar(L, {noAll: true, value: WQ, onPick: (v) => { WQ = v; }}), el('div', {class: 'seg', role: 'group', 'aria-label': 'Picks lost or breaks'}, wlb('pl', 'Picks lost'), wlb('rate', rt)), bpSeg('warp-looms', 'the tab\'s period', 'Tab\'s period')),
      LB && !rows.length ? el('p', {class: 'empty', text: `No loom has run ${q.hg} on ${q.w} cm for ${MIN_RUN()} minutes in a day since its beam changeover. Next: pick the tab's period, or see Beams on Actions.`}) : null,
      rows.length && WLV === 'pl' ? lossRows.length ? hbars(lossRows.map((r) => ({label: `Loom ${r.loom} · ${q.hg}`, loom: r.loom, v: r.pl, color: 'var(--bad)', rate: pd(r), ...(r.bp ? bpRow(r.bp) : {}), text: `${lostPk(r.pl)}${r.x ? ` · ${r.x}` : ''}`, onClick: () => openLoom(r.loom, r.recs[r.recs.length - 1].date), title: ltip(r)})),
        {aria: `Picks lost to warp breaks by loom, ${q.hg}`, axis: 'Picks lost to warp breaks above the benchmark, a day it ran', fmt: f0, labelW: 90, wideText: true, nameLabel: 'Loom', sortLabel: 'Picks lost', sortId: 'warp-loom-pl', sortBases: [{v: 'rate', label: rt, get: (r) => r.rate}, ...(LB ? [bpSort] : [])]})
        : el('p', {class: 'empty', text: !okB ? `Picks lost not known: this quality has no warp benchmark yet. Next: pick ${rt}.` : rows.some((r) => ok(r.pl)) ? `No loom here lost picks to warp breaks above the benchmark. Next: pick ${rt} to see every loom, or a longer period.` : `Picks lost not known for these looms: ${(rows[0].lost && rows[0].lost.why) || 'no warp minutes in the files'}. Next: pick ${rt}, or a longer period.`}) : null,
      rows.length && WLV === 'pl' && lossRows.length && lossRows.length < rows.length ? el('p', {class: 'note', text: `No bar for ${rows.length - lossRows.length} more: ${[[rows.filter((r) => ok(r.pl) && !(r.pl > 0)).length, 'lost none (at or below the benchmark)'], [rows.filter((r) => !ok(r.pl)).length, 'with no figure yet']].filter(([n]) => n).map(([n, t]) => `${n} ${t}`).join(', ')}. The table below has every loom.`}) : null,
      rows.length && WLV === 'rate' ? hbars(rows.filter((r) => ok(r.A.warpRate)).map((r) => ({label: `Loom ${r.loom} · ${q.hg}`, loom: r.loom, v: pd(r), pl: r.pl, ...(r.bp ? bpRow(r.bp) : {}), tick: okB ? alD(r, bm) : null, tol: okM ? alD(r, mult * med) : null, notol: true, past: 'var(--bad)', text: (one ? f0(r.A.warp) : `${f1(pd(r))} · ${brkCt(r.A.warp)}`) + (r.x ? ` · ${r.x}` : ''),
        onClick: () => openLoom(r.loom, r.recs[r.recs.length - 1].date), title: ltip(r)})),
        {aria: `Warp breaks ${one ? '' : 'a day '}by loom, ${q.hg}`, axis: one ? 'Warp breaks that day' : 'Warp breaks a day', fmt: one ? trBrk : f1, labelW: 90, wideText: true, nameLabel: 'Loom', sortLabel: rt, sortId: 'warp-loom-rate', sortBases: [{v: 'pl', label: 'Picks lost', get: (r) => r.pl}, ...(LB ? [bpSort] : [])]}) : null,
      rows.length && WLV === 'rate' ? el('div', {class: 'legend'}, el('span', {class: 'lg'}, legendShape('tick'), 'what the warp benchmark allows on its picks'), el('span', {class: 'lg'}, el('span', {class: 'sq', style: 'background:var(--bad)'}), `past the flag line, ${mult}× the median`)) : null,
      rows.length && WLV === 'rate' && !okM ? el('p', {class: 'note', text: 'This quality has no median rate yet, so nothing is drawn in red. Next: it comes with more loom-days of this quality.'}) : null,
      table(['Loom', ['Picks lost', 'a day it ran'], ['Benchmark', one ? 'breaks it allows' : 'breaks a day it allows'], ['Warp breaks', one ? 'total' : 'a day'], ['Efficiency', '%'], ['Days', 'ran'], 'Beam'],
        rows.map((r) => [el('span', {}, loomLink(r.loom, r.recs[r.recs.length - 1].date), el('div', {class: 'note', text: r.recs[0].type + (r.bp ? ` · ${beamSince(r.bp)}` : '')})), sortAs(lostPk(r.pl), r.pl), sortAs(el('span', {}, okB && ok(alD(r, bm)) ? f1(alD(r, bm)) : '—', r.x ? el('div', {class: 'note', text: `it had ${r.x}`}) : null), okB ? alD(r, bm) : null), one ? f0(r.A.warp) : brkDayC(r.A.warpRate, r.A.warp, r.A.warpK), f1(r.A.eff), new Set(r.recs.map((x) => x.date)).size, r.beams.join(', ') || '—']), [1, 2, 3, 4, 5]),
      el('p', {class: 'note', text: `${okB ? `Benchmark ${f2(bm)} per 100k machine picks (${wpTxt(q.B)}), shown as the breaks it allows on each loom's own picks. ` : 'No warp benchmark yet: it needs a loom with enough running at this width. '}${LOST_WHAT}, for a day it ran. Next: Breaks by beam shows whether a loom's beam is the cause.`}), LB ? perBeamNote(LB, (l) => rows.some((r) => r.loom === l) || loomQuals(D.loomdays, l, D.latest).qs.includes(q.hg)) : null);
    });
  };
  const beam = () => warpBeamCards(dates), trend = () => cardFn(() => trendCard('warp', q ? {kind: 'hg', w: String(q.w), hg: q.hg} : null));   // K chain R3
  const wl0 = (D.warp || []).filter((x) => inW(x.width)), wq = (D.warp_quality || []).filter((x) => inW(x.width));
  // Round L1 (rule 1, period form): a flagged loom is in when it is on the picked quality or ran it on any of the last 5 days; a row
  // in only by those days is greyed (its rate is against its own head group's median)
  const ff = hgf(), f5 = new Set((D.complete_days || []).filter((d) => d <= D.latest).slice(-5)), fL = ff ? hgfLooms((D.loomdays || []).filter((x) => f5.has(x.date)), ff) : null;
  const wl = ff ? wl0.filter((w) => hgfIn(w, ff) || fL.has(w.loom)) : wl0, wGrey = (w) => !!ff && !hgfIn(w, ff);
  const wN = (w) => { const o = warpFlagN(D, w); return {n: o ? o.n : null, k: o ? o.k : null}; }, wV = (w, r) => brkPd(r, wN(w).k);   // the breaks and hours of the days behind its rate
  const flag = () => card('Flagged looms', `Over ${S().warp_multiple}× head group median and over ${S().warp_min_rate} per 100k machine picks on ${S().warp_days} of the last 5 running days`,
      el('div', {class: 'toolbar'}, hgfBar(wl0)),
      wl.length ? hbars(wl.filter((w) => ok(wV(w, w.rate))).map((w) => ({label: `Loom ${w.loom} · ${w.hg}`, loom: w.loom, v: wV(w, w.rate), tick: w.median > 0 ? wV(w, w.median) : null, tol: w.median > 0 ? wV(w, (S().warp_multiple || 2) * w.median) : null, notol: true, past: 'var(--bad)',
        text: `${f1(wV(w, w.rate))} · ${brkCt(wN(w).n)}`, onClick: () => openLoom(w.loom, D.latest), title: `Loom ${w.loom} (${w.hg}, ${w.width} cm): ${brkSay(w.rate, wN(w).n, wN(w).k, 'breaks a day')} against ${brkRef(w.median, wN(w).k, 'a day')} at the group median, on ${w.days} of ${w.of} days`})),
        {aria: 'Flagged looms: breaks a day against the group median', axis: 'Warp breaks a day', fmt: f1, labelW: 150, wideText: true, nameLabel: 'Loom', sortLabel: 'Breaks a day', sortId: 'warp-flag'}) : null,
      wl.length ? el('p', {class: 'note', text: `Tick: what the head group's median rate comes to on its picks; red: past ${S().warp_multiple || 2}× it. Tap or click a bar to open the loom. Next: Breaks by beam shows whether its beam is the cause.`}) : null,
      wl.length ? table(['Loom', 'Head group', ['Warp breaks', 'a day'], ['Group median', 'a day, on its picks'], 'Days', 'Beams'], wl.map((w) => { const c = [loomLink(w.loom, D.latest, null, null, {beside: true}), el('span', {}, hgLink(w.hg, w.width, D.latest), ` · ${w.width} cm`, wGrey(w) ? el('div', {class: 'note', text: `on another quality now; ran ${hgfName(ff)} in the last 5 days`}) : null), ok(wN(w).k) ? brkDayC(w.rate, wN(w).n, wN(w).k) : `${f2(w.rate)} per 100k`, ok(wN(w).k) ? brkDayC(w.median, null, wN(w).k) : `${f2(w.median)} per 100k`, `${w.days}/${w.of}`, w.beams.join(', ')];
          return wGrey(w) ? el('tr', {class: 'hgfgrey'}, c.map((x, i) => el('td', {class: [2, 3].includes(i) ? 'num' : null}, x))) : c; }), [2, 3])
        : ff && wl0.length ? hgfEmpty((n) => `No flagged loom ran ${n} in the last 5 days`) : el('div', {class: 'empty', text: 'No single loom stands out from its head group yet. Next: nothing to do.'}));
  const mK = (q) => brkKQ(D, q.width, q.hg, D.latest);
  const medn = () => card('Qualities breaking at over twice the width median', 'Last 14 days · each median rate as the warp breaks a loom a day it comes to on the quality\'s own picks',
      wq.length ? table(['Head group', ['Median', 'a loom a day'], ['Width median', 'a loom a day']], wq.map((x) => [el('span', {}, hgLink(x.hg, x.width, D.latest), ` · ${x.width} cm`), ...[x.median, x.width_median].map((v) => ok(mK(x)) ? brkDayC(v, null, mK(x)) : `${f2(v)} per 100k`)]), [1, 2]) : el('div', {class: 'empty', text: 'None. Next: nothing to do.'}));
  const kpis = () => el('div', {class: 'kpis'},
    el('div', {class: 'card kpi'}, el('div', {class: 'label', text: `Warp breaks on ${dfmt(D.latest)}`}), el('div', {class: 'val'}, day ? brkF(day.warpRate, day.warpK) : '—', el('small', {text: BRK_U})), el('div', {class: 'note', text: day ? brkSm(day.warpRate, day.warp) : 'no loom ran'})),
    el('div', {class: 'card kpi'}, el('div', {class: 'label', text: 'Last 7 days'}), el('div', {class: 'val'}, wk ? brkF(wk.warpRate, wk.warpK) : '—', el('small', {text: BRK_U})), el('div', {class: 'note', text: `${wk ? brkSm(wk.warpRate, wk.warp) : 'no loom ran'} · ${Math.min(7, (D.complete_days || []).length)} days`})));
  return {kpis, bar, type, qual, loom, beam, trend, flag, med: medn};
}
