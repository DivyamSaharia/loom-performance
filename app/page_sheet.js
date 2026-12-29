// W2 Looms · app/page_sheet.js — The shift sheet (MB chain MB14, Divyam, 25 Dec 2026; app audit change 43): one A4 page for a master, to print or to save as a PDF: the beams to gate, the looms to look at
// and what to do on each, with a box to tick. No rupees, so every role has it as it is.
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step). Its lists are Today's own (jobs.js, calc.js); every name here starts with sh.
'use strict';
// The master's own looms: from one number to another, kept with the account like any choice; empty = every loom
let SHR = {a: null, b: null};
const shNum = (v) => { const n = Math.floor(+v); return String(v).trim() !== '' && n > 0 ? n : null; }, shIn = (l) => { const lo = SHR.a != null && SHR.b != null ? Math.min(SHR.a, SHR.b) : SHR.a, hi = SHR.a != null && SHR.b != null ? Math.max(SHR.a, SHR.b) : SHR.b; return (lo == null || +l >= lo) && (hi == null || +l <= hi); };
vcReg('w2-sheet-looms', (raw) => { const [a, b] = String(raw).split('-'); SHR = {a: shNum(a), b: shNum(b)}; });
// One A4 page: its height in the pixels it prints at (279 mm between the margins), and what each part of it takes there. What is over is named under its list with its quality, never dropped (shFit)
const SH_A4 = 1048, SH_H = {head: 64, table: 57, beam: 37, loom: 51, line: 16, note: 58}, SH_LINE = 96, shLn = (t) => t ? Math.ceil(t.length / SH_LINE) * SH_H.line + 2 : 0;
// How many rows of each list fit: h(f, l, w) = the page's height with f looms standing, l finishing and w to look at. The longest reading gives way first: the looms down to 5, the beams that finish down
// to 4, the looms down to 3, then those standing down to 5; the looms' list is never over 14
function shFit(nf, nl, nw, h) {
  const n = {f: Math.min(nf, 10), l: Math.min(nl, 10), w: Math.min(nw, 14)};
  for (const [k, to] of [['w', 5], ['l', 4], ['w', 3], ['f', 5], ['l', 2], ['w', 1]]) while (n[k] > to && h(n.f, n.l, n.w) > SH_A4) n[k]--;
  return n;
}
const shWho = (l) => loomQStr(loomQuals(D.loomdays || [], l, D.latest)) || 'quality not known', shCm = (l) => { const m = (D.machine || {})[l]; return m && m.width ? `${m.width} cm` : ''; };
// What to do on a loom, in one line, from what costs it the most picks (jobAbout)
const SH_DO = {beam: 'Check its beam first, then the loom', speed: 'Bring its speed up', air: 'Bring its air down', 'main pressure': 'Bring its main pressure down', efficiency: 'Find what stops it',
  'weft stops': 'Weft stops cost it most: check its weft yarn, then the loom', 'warp stops': 'Warp stops cost it most: check its beam, then the loom', 'a beam change': 'It stood for its beam: have the next one ready in time',
  'other stops': 'It stood with no reason on record: find out why', 'hours powered down': 'It was powered down: find out why'};
function shLists() {
  const B = beamBoard(D), on = (x) => shIn(x.loom), W = priorityList(1e3, {steps: 5, keep: () => true, all: true, money: false});
  const falls = B.falls.filter(on), low = B.low.filter(on), un = B.unknown.filter(on), looms = [], runs = [];
  for (const r of W.rows) { if (!r.run) { if (on(r.x)) looms.push(r); continue; } const L = r.looms.filter((o) => on(o.x)); if (L.length) runs.push({r, now: r.run.now.filter((l) => shIn(l))}); }
  return {file: B.file, any: Object.keys(D.machine || {}).some(shIn) || (D.loomdays || []).some((x) => x.date === D.latest && on(x)), falls, low, un, runs, looms, out: [...W.skipped, ...W.beams].filter(on).map((x) => x.loom)};
}
function pageSheet() {
  const X = shLists(), next = dfmt(addDays(D.latest, 1)), box = () => el('span', {class: 'shbox', role: 'img', 'aria-label': 'a box to tick'}), nf = X.falls.length, nl = X.low.length;
  const table = (id, head, rows) => el('table', {class: 'shtb', id: 'sh-' + id}, el('thead', {}, el('tr', {}, ['Loom', 'Quality', head, 'Done'].map((h) => el('th', {scope: 'col', text: h})))), el('tbody', {}, rows.map(([l, q, d, s]) => el('tr', {}, el('th', {scope: 'row', text: String(l)}), el('td', {}, ...q), el('td', {}, el('b', {text: d}), s ? el('small', {text: s}) : null), el('td', {}, box())))));
  const q = (l) => [shWho(l), el('small', {text: shCm(l)})], line = (t) => t ? el('p', {class: 'shmore', text: t}) : null, sec = (t, s, ...k) => el('section', {class: 'shsec'}, el('h2', {}, t, s ? el('small', {text: s}) : null), ...k), none = (t) => el('p', {class: 'shno', text: t});
  const nx = (L, k) => L.slice(k).map((x) => x.loom), moreT = (n) => { const L = X.looms.slice(n); return L.length ? `${npUnitN(L.length, 'looms').replace(' ', ' more ')} off ${L.length === 1 ? 'its' : 'their'} reference with fewer picks lost: ${tdByQ(L.map((r) => r.x.loom))}.` : ''; }, overT = (L) => L.length ? `And ${L.length} more: ${tdByQ(L)}.` : '';
  const out = X.out.length ? `Left off while the quality or the beam changes: ${tdByQ(X.out)}.` : '', un = X.un.length ? `Enter the new beam's length on ${tdByQ(X.un.map((x) => x.loom))}: ${X.un.length === 1 ? 'its' : 'their'} balance ran past zero.` : '';
  const high = (f, l, w) => SH_H.head + 3 * SH_H.table + (f + l) * SH_H.beam + (X.runs.length + w) * SH_H.loom + shLn(out) + shLn(un) + shLn(overT(nx(X.falls, f))) + shLn(overT(nx(X.low, l))) + shLn(moreT(w)) + SH_H.note;
  const n = shFit(nf, nl, X.looms.length, high), more = moreT(n.w), notes = Math.max(1, Math.min(5, 1 + Math.floor((SH_A4 - high(n.f, n.l, n.w)) / 23)));
  const m = (v) => ok(v) ? `${f0(v)} m left` : 'metres left not known', rng = SHR.a == null && SHR.b == null ? 'every loom' : SHR.a != null && SHR.b != null ? `looms ${Math.min(SHR.a, SHR.b)} to ${Math.max(SHR.a, SHR.b)}` : SHR.a != null ? `from loom ${SHR.a}` : `up to loom ${SHR.b}`;
  const why = (r) => [r.beam ? `Warp breaks ${f1(r.beam.warp_rate)} per 100k machine picks${r.beam.beam ? ` on beam ${r.beam.beam}` : ''}` : null, ...r.why.map((w) => `${w.k} ${w.t}`)].filter(Boolean).slice(0, 2).join('; ') + (r.lakh * 1e5 >= 1 ? `. ${lostPk(r.lakh * 1e5)} picks lost a day.` : '.');
  const paper = el('article', {class: 'shs', 'aria-label': 'The shift sheet'},
    el('header', {class: 'shhd'}, el('div', {}, el('h1', {text: 'Weavelon 2: shift sheet'}), el('p', {text: `From the figures of ${dfmt(D.latest)}, ${rng}`})), el('dl', {}, ['Date', 'Shift', 'Master'].map((t) => el('div', {}, el('dt', {text: t}), el('dd', {}))))),
    !X.any ? sec('No loom with these numbers', '', none('No loom of the plant is in this range. Next: check the first and the last loom number at the top of the page, or clear both for every loom.')) : !X.file ? sec('Beams', '', none(beamNoFile(D.latest))) : [
      sec('Standing for a beam: gate these first', nf ? npUnitN(nf, 'looms') : '', nf ? table('fall', 'What to do', X.falls.slice(0, n.f).map((x) => [x.loom, q(x.loom), 'Gate the new beam, then enter its length and number', `Standing since ${beamShift(x.stop.start)}${x.beam ? `; beam ${x.beam}` : ''}`])) : none('No loom stands for a beam.'), line(overT(nx(X.falls, n.f)))),
      sec(`Beams that finish by the end of ${next}`, nl ? npUnitN(nl, 'looms') : '', nl ? table('low', 'What to do', X.low.slice(0, n.l).map((x) => [x.loom, q(x.loom), 'Have the next beam ready', `${m(x.bal)}${x.left > 0 ? `, about ${f1(x.left)} days at its pace` : ', at the level where beams finish'}${x.beam ? `; beam ${x.beam}` : ''}`])) : none(`No beam finishes by the end of ${next}.`), line(overT(nx(X.low, n.l))))],
    !X.any ? null : sec('Looms to look at', X.looms.length + X.runs.length ? 'the most picks lost first' : '', X.looms.length + X.runs.length ? table('look', 'What to do', [...X.runs.map(({r, now}) => [jobNums(now), [r.run.hg, el('small', {text: `${r.run.width} cm`})], `Ask warping about beams ${beamRunNames(r.run)}`, `They break together: ${runWhy(r.run)}.`]), ...X.looms.slice(0, n.w).map((r) => [r.x.loom, q(r.x.loom), SH_DO[jobAbout(r)] || SH_DO.efficiency, why(r)])]) : none('No loom is off its reference.'),
      line(more), line(out)),
    line(un),
    el('section', {class: 'shnote'}, el('h2', {text: 'Notes'}), ...Array.from({length: notes}, () => el('i', {}))));
  const set = (k) => (e) => { SHR = {...SHR, [k]: shNum(e.target.value)}; vcSet('w2-sheet-looms', `${SHR.a ?? ''}-${SHR.b ?? ''}`); npRe(`#sh-${k}`); }, inp = (k, t) => el('label', {}, t + ' ', el('input', {type: 'number', min: '1', max: '999', inputmode: 'numeric', id: 'sh-' + k, value: SHR[k] ?? '', placeholder: 'all', onchange: set(k)}));
  return el('section', {class: 'page np', id: 'np-sheet'}, npHead({h: 'Shift sheet', sub: `from ${dfmt(D.latest)}`, hint: 'One A4 page for a master: beams, looms and what to do, with a box to tick'}),
    el('div', {class: 'ldmain'}, el('div', {class: 'tools shtools'}, inp('a', 'From loom'), inp('b', 'to loom'), el('button', {type: 'button', class: 'chip on', id: 'sh-print', text: 'Print, or save as PDF', onclick: () => window.print()}), el('span', {class: 'ldn', text: `Next: choose the looms, then print it. In the print window pick a printer, or Save as PDF to send it.${isPlant() ? '' : ' No rupees are on it.'}`})), el('div', {class: 'shwrap'}, paper)));
}
NP_PAGES.sheet = pageSheet;
