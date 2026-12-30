// W2 Looms · app/page_brief.js — The Daily Brief's own page among the new pages, and its one line at the top of each of them (MB chain, round MB7, 27 Dec 2026; rebuild spec section 2 and app audit changes 17 and 19).
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step). The frame is app/frame.js, the brief's rows and evidence app/brief.js, its engine app/brief_new.js.
'use strict';
// Admin and Owner alone, as the brief (0020). It draws a brief of either shape: today's (sections the writer named) and the new one (fixed sections, savings, one line a page), so past days stay readable. Every
// finding stands open; nothing is folded but the drawer. A finding's figures are the ones stored with it (its evidence), never worked again here.
const NBD = {day: '', v: null};   // the version read, for this visit only: {day, v}; none = the newest
const nbRow = (day) => { const R = briefRows(day); return (NBD.day === day && R.find((r) => r.version === NBD.v)) || R[0] || null; };
const nbIst = (iso) => { const t = iso ? new Date(iso) : null; return t && !isNaN(t) ? `${t.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata'})}, ${t.toLocaleTimeString('en-IN', {hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata'})} IST` : 'at a time not kept'; };
// A link out of the brief: the card with its filters, as from the old tab, but one step of the browser's history, so Back (the phone's too) comes back to the line it was read on
// MB13B: where each place of the brief and of Ask is on the new pages (BRIEF_PLACES keeps the old tab and card: the writer is told them, and stored briefs name them). Most follow npWent; these went another way
const NB_PLACE = {'act-picks': 'today/allfig', 'act-eff': 'floor-eff/vs-eff', 'act-cfm': 'floor-air/vs-air', 'act-off': 'floor-eff/day24', 'act-floor': 'floor-air/vs-mx', 'act-real': 'money/r-perq', 'act-fq': 'money/r-perq', 'act-fold': 'money/m-short', 'act-be': 'money/m-be', 'act-guess': 'fix/f-wait', 'cpp-mtd': 'money/m-lines',
  'stops-24': 'floor-eff/day24', 'stops-trend': (k) => /weft/i.test(k.view || '') ? 'floor-weft/tr-weft' : /^warp/i.test(k.view || '') ? 'floor-warp/tr-warp' : 'floor-eff/tr-eff', bench: 'q/q1-set'};
function nbAt(k) { const pl = BRIEF_PLACES.find((x) => x.id === (k && k.place)), a = pl && NB_PLACE[pl.id]; return !pl ? 'today' : typeof a === 'function' ? a(k) : a || npWent(pl.tab, pl.card); }
const NB_SECN = {price: 'What each quality earns', goes: 'Where the paise go', why: 'Why it moved', any: 'Any cost line, day by day', pace: 'Where the month will end', wait: 'Waiting for you'};
// The card's name there and its page: "Work on these first on Today"
const nbAtText = (k) => { const a = nbAt(k), c = a.split('/')[1], pl = BRIEF_PLACES.find((x) => x.id === (k && k.place)), n = pl && (pl.open || npSetup(pl.tab)) ? pl.card : NP_BY.has(c) ? NP_BY.get(c).t.split(':')[0] : NB_SECN[NP_AT[c]] || ''; return n ? `${n}, on ${pl && pl.id === 'bench' && k.hl ? `the page of ${k.hl.key}` : npWhere(a)}` : npWhere(a); };
function nbOpen(k) { const pl = BRIEF_PLACES.find((x) => x.id === (k && k.place)); if (!pl) return; if (!pl.page && !NP_MENU) { npKeep(); history.pushState(null, '', '#' + pl.tab); } brOpen(k, 'daily'); }
const nbLink = (k) => el('button', {type: 'button', class: 'link bropen', onclick: () => nbOpen(k)}, 'Open ', brLinkText(k), ' ›');
function nbBack(to = 'daily') { let i = NPI - 1; while (i >= 0 && (!NPH[i] || NPH[i].a !== to)) i -= 1; if (i >= 0) history.go(i - NPI); else npGo(to); }
const nbOldView = (v) => { if (NP_MENU) { npGo({cmp: 'fix/f-flag', issues: 'fix/f-issues'}[v] || 'daily'); return; } npKeep(); history.pushState(null, '', '#brief'); BRVIEW = v; setTab('brief'); };

// ---- One finding, open: its title, what it rests on when a data check questions it, its text (a paragraph a blank line), its chart, the days it is based on and one or two links
function nbFinding(f, B, E) {
  const g = BR_DOUBT_AT[brDoubtOf(f, E)], ch = brChart(f, B, E), to = (f.claims || []).map((c) => (E[c] || {}).to).filter(Boolean).sort().pop(), based = brBased(f, E) || (to ? `As it stood on ${dfmt(to)}` : null);
  return el('article', {class: 'fnd', id: 'nb-' + String(f.id).replace(/\W/g, '')}, el('h3', {}, brText(f.title, B, E), f.doubt ? [' ', brDoubtPill(f, E)] : null),
    ...String(f.text || '').split(/\n\s*\n/).filter((t) => t.trim()).map((t) => el('p', {}, brText(t, B, E))),
    ch && nbIs(B) && E[f.chart.claim] ? el('p', {class: 'ldn nbcap', text: `${E[f.chart.claim].name}${E[f.chart.claim].unit ? `, ${String(E[f.chart.claim].unit).split(' (')[0]}` : ''}: ${f.chart.kind === 'bars' && E[f.chart.claim].bars ? `${bcLvName(E[f.chart.claim].lv)} in colour, beside the best of its kind` : `${loomsQText(bcLvName(E[f.chart.claim].lv), D.latest)}, day by day${ok(E[f.chart.claim].bench) ? ', with its benchmark' : ''}`}`}) : null,   // MB7 part C: the chart's own line: what it draws, in what unit, of whom
    f.doubt && !Array.isArray(B.doubts) ? el('p', {class: 'ldn'}, brDoubtSay(f, E), g ? el('button', {type: 'button', class: 'link', text: g[0], onclick: () => nbOpen({place: g[1]})}) : npLink('Data issues', 'fix/f-issues'), '.') : null, ch,   // MB7 part C: a brief stored with its doubts says each once, in nbDoubts; the finding keeps its tag
    el('p', {class: 'ldn fndf'}, based ? el('span', {text: based}) : null, ...(f.links || []).map(nbLink)));
}
// ---- MB7 part C (Divyam, 29 Dec 2026): each data doubt said once, before the findings: the check, what it questions, the findings it touches (a tap goes to one) and where to settle it
const nbToFinding = (id) => { const x = document.getElementById('nb-' + String(id).replace(/\W/g, '')); if (x) x.scrollIntoView({block: 'start'}); };
function nbDoubts(B, E) {
  const F = new Map((B.sections || []).flatMap((S) => (S.findings || []).map((f) => [f.id, f]))), L = (B.doubts || []).map((d) => ({...d, F: (d.findings || []).map((id) => F.get(id)).filter(Boolean)})).filter((d) => d.F.length); if (!L.length) return null;
  return npSec('', 'doubts', 'Data doubts', `${npUnitN(L.length, 'checks')}, each said once here`, el('p', {class: 'ldn', text: 'A data check questions entries behind these findings: without them a figure there could turn, or move by a tenth or more. Each finding it touches carries the tag "data doubt".'}),
    el('ul', {class: 'bralso nbdoubts'}, ...L.map((d) => { const g = BR_DOUBT_AT[d.name];
      return el('li', {}, el('b', {text: d.name}), d.what ? `: ${loomsQText(d.what, D.latest).replace(/\.$/, '')}` : '', d.more ? ` (and ${npUnitN(d.more, 'more entries')} of the same check)` : '', '. Touches ', ...d.F.flatMap((f, i) => [i ? (i === d.F.length - 1 ? ' and ' : ', ') : null, el('button', {type: 'button', class: 'link', onclick: () => nbToFinding(f.id)}, brText(f.title, B, E))]), '. Next: see ',
        g ? el('button', {type: 'button', class: 'link', text: g[0], onclick: () => nbOpen({place: g[1]})}) : npLink('Data issues', 'fix/f-issues'), '.'); })));
}
const nbDataNew = () => ISSUES.rows ? diViewOf(D.latest).count : null;
// ---- The page
function pageDaily() {
  const day = D.latest, vs = briefRows(day), r = nbRow(day), B = (r && r.brief) || {}, E = (r && r.evidence) || {}, cv = (r && r.covers) || {}, live = !!r && !r.withdrawn, n = live ? nbCount(B) : 0, wd = new Date(day + 'T00:00:00Z').toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC'});
  const dn = nbDataNew(), secs = live ? (B.sections || []).map((S, i) => [`sec${i + 1}`, S]) : [], old = live && vs[0].version !== r.version;
  const facts = [npFact('Findings', live ? String(n) : '—', live ? `on ${dfmt(day)}, every one open below` : 'no brief to count'), npFact('Written', r ? nbIst(r.written_at) : '—', r ? `covers the loom data${cv.costing ? ' and the costing' : ''} · costs on Actual` : 'see below'),
    npFact('New data issues', dn == null ? '—' : String(dn), dn == null ? (ISSUES.err ? 'the list could not be read. Next: press Refresh' : 'loading the list') : dn ? `found for ${dfmt(day)}, with their fixes on Fix` : `none new for ${dfmt(day)}`, 'fix/f-issues'),
    npFact('Fabric comparison', 'open ›', 'the fabric app against this one, as at Monday', () => nbOldView('cmp'))];
  const gw = typeof fxGuessBrief === 'function' ? fxGuessBrief() : null, box = (...k) => el('section', {class: 'ldc', id: 's-short', 'aria-label': 'The day in short'}, ...k), body = [];
  if (BRIEFS.err) body.push(box(el('p', {class: 'bigp', text: 'The briefs could not be read.'}), el('p', {class: 'ldn', text: `${BRIEFS.err}. Next: press Refresh (the round-arrow icon).`})));
  else if (!BRIEFS.rows) body.push(box(el('div', {class: 'loading', text: 'Loading the brief…'})));
  else if (!r) { const w = briefNoneTxt(day); body.push(box(el('p', {class: 'bigp', text: w[0]}), el('p', {class: 'ldn', text: w[1]}))); }
  else if (r.withdrawn) body.push(box(el('p', {class: 'bigp', text: `This brief was withdrawn: ${r.withdrawn}`}), el('p', {class: 'ldn', text: vs.length > 1 ? 'Next: open an earlier version of it under "Earlier briefs, and versions of this one" below, or pick another day with the date chip.' : 'Next: pick another day with the date chip.'})));
  else {
    body.push(box(...(B.bottom || []).map((t, i) => el('p', {class: i ? null : 'bigp'}, brText(t, B, E))),
      old ? el('p', {class: 'ldn'}, `This is version ${r.version} of ${vs[0].version}. `, el('button', {type: 'button', class: 'link', text: 'Read the latest ›', onclick: () => { NBD.day = ''; NBD.v = null; render(); window.scrollTo(0, 0); }})) : null,
      cv.costing ? null : el('p', {class: 'ldn', text: 'Costing is not in yet, so the money findings are missing. Next: nothing to do; this brief is written again once the costing lands, so check back after the next hour.'}),
      shutTxt([day]) ? el('p', {class: 'ldn', text: `${shutTxt([day])}. Lower picks and a higher cost per pick made on this day are the closed shift, not the looms.`}) : null));
    if ((r.board || []).length) body.push(npSec('', 'board', 'The day\'s figures', r.board.some((t) => 'avg' in t) ? 'each against the average of the 7 plant days before' : 'each against the day before', brBoard(r.board, day, nbOpen)));
    const db = nbDoubts(B, E); if (db) body.push(db);
    for (const [id, S] of secs) body.push(npSec('', id, S.heading, npUnitN((S.findings || []).length, 'findings'), ...(S.findings || []).map((f) => nbFinding(f, B, E))));
  }
  return npPageEl('daily', npHead({h: 'Daily Brief', sub: wd, small: live ? npUnitN(n, 'findings') : '', hint: 'Written the morning after, from the day\'s own figures; a link opens the card it speaks of, with its filters set', facts}),
    npBars([...(live ? [['short', 'The day in short'], ...((r.board || []).length ? [['board', 'The day\'s figures']] : []), ...(body.some((x) => x && x.id === 's-doubts') ? [['doubts', 'Data doubts']] : [])   /* MB7b: only when the section is drawn */, ...secs.map(([id, S]) => [id, S.heading])] : [['short', 'The day in short']])], false), gw, ...body);
}
// ---- Its drawer: Also noted, Not covered, and every earlier brief
const nbShown = () => { const r = D ? nbRow(D.latest) : null; return r && !r.withdrawn ? r : null; };
// Nothing to list: not read, still loading, or no brief that day
const nbNoneP = (none = 'No brief is shown for this day. Next: pick another day with the date chip.') => el('p', {class: 'ldn', text: BRIEFS.err ? 'The briefs could not be read. Next: press Refresh (the round-arrow icon).' : !BRIEFS.rows ? 'Loading the briefs… Next: nothing to do; they show here once read.' : none});
const NBTAB = {quality: 'Qualities', benchmarks: 'Qualities: the benchmarks', cfm: 'Floor, Air a loom', erpm: 'Floor, Effective RPM', pressure: 'Floor, Air a loom: main pressure', utilisation: 'Floor, Weft breaks and Efficiency', warp: 'Floor, Warp breaks', costing: 'Money: the cost', realisation: 'Money: the price and the profit'};
function nbAlso() {
  const r = nbShown(); if (!r) return nbNoneP(); const B = r.brief || {}, E = r.evidence || {}, A = B.also || [], T = tbAlso(B);
  return [A.length ? el('ul', {class: 'bralso'}, ...A.map((a) => el('li', {}, brText(a.text, B, E), a.link ? [' ', nbLink(a.link)] : null))) : el('p', {class: 'ldn', text: 'Nothing smaller was noted on this day. Next: nothing to do; ' + (NP_MENU && T.length ? 'what it wrote on each page is below.' : 'the findings above are the whole of it.')}),
    ...(!T.length ? [] : NP_MENU ? [el('p', {class: 'ldn', text: 'What it wrote on each page. The first sentence of each also stands at the top of its page. Tap one to read all of it.'}), ...T.map((x) => { const p = B.tabs.tabs[x.tab], D1 = {day: r.day ? String(r.day).slice(0, 10) : D.latest, claims: p.claims};
      return el('details', {class: 'gnames nbtabs'}, el('summary', {text: `${NBTAB[x.tab] || npWhere(npOld(x.tab))} (${x.n})`}), el('p', {}, brText(p.bottom, D1, p.ev || {})), tbList(p, D1.day, nbLink)); })]   // MB13B: the findings of the old "Today on this tab" cards stay readable: each page has its first sentence alone
    : [el('p', {class: 'ldn'}, 'Also on the old tabs: ', ...T.flatMap((x, i) => [i ? ' · ' : null, el('button', {type: 'button', class: 'link', text: `${TB_NAME[x.tab]} (${x.n}) ›`, onclick: () => npOldGo(x.tab)})]))])];
}
function nbNot() {
  const r = nbShown(); if (!r) return nbNoneP(); const N = r.not_covered || [];
  return N.length ? [el('p', {class: 'ldn', text: 'The largest things the app found that the brief does not tell, the most rupees a day first, then those with no rupee figure (no price yet, or a pattern that is not told in rupees).'}), el('ul', {class: 'bralso'}, ...N.map((x) => el('li', {}, brNotTxt(x, D.latest), ' ', nbLink({place: x.place}))))]
    : el('p', {class: 'ldn', text: 'Nothing worth rupees was left out of this brief. Next: nothing to do.'});
}
// Every day with a brief, its versions and its findings; a day opens as the date chip does, a version for this visit
function nbOldBriefs() {
  if (!BRIEFS.rows || !BRIEFS.rows.length) return nbNoneP('No Daily Brief has been written yet. Next: read Today for the day\'s figures.');
  const days = [...new Set(BRIEFS.rows.map((r) => String(r.day).slice(0, 10)))], can = new Set([...((LATEST && LATEST.snapshots) || []), LATEST && LATEST.latest]);
  const read = (d, v) => { NBD.day = d; NBD.v = v; const w = LATEST && d === LATEST.latest ? '' : d; window.scrollTo(0, 0); if (d === D.latest) render(); else { const s = $('#day'); if (s && [...s.options].some((o) => o.value === w)) { s.value = w; s.dispatchEvent(new Event('change')); } else setView(w); } };
  const rows = days.flatMap((d) => briefRows(d).map((r, i, A) => ({d, r, i, n: A.length})));
  // Round TH: its headings sort, as every table's; the day stands on each row, so a row reads by itself in any order
  return npTable({key: 'brief-old', rows, unit: 'briefs', bar: false, facets: [], first: 30, sort: ['day', 'desc'], cols: [
    {k: 'day', h: 'Day', left: true, v: (x) => x.d, t: (x) => dfmt(x.d)},
    {k: 'ver', h: 'Version', left: true, v: (x) => +x.r.version, t: (x) => x.n > 1 ? `${x.r.version}${x.i ? '' : ', the latest'}` : String(x.r.version)},
    {k: 'at', h: 'Written', left: true, v: (x) => { const t = Date.parse(x.r.written_at); return isNaN(t) ? null : t; }, t: (x) => nbIst(x.r.written_at)},
    {k: 'n', h: 'Findings', v: (x) => x.r.withdrawn ? null : nbCount(x.r.brief), t: (x) => x.r.withdrawn ? 'withdrawn' : String(nbCount(x.r.brief))},
    {k: 'go', h: 'Read', left: true, t: ({d, r, i}) => nbRow(D.latest) === r ? 'shown above' : can.has(d) ? el('button', {type: 'button', class: 'link', text: 'Read it ›', 'aria-label': `Read the brief of ${dfmt(d)}, version ${r.version}`, onclick: () => read(d, i ? r.version : null)}) : 'its day is no longer kept. Next: read a later day above'}]});
}
NP_BUILT['b-also'] = nbAlso; NP_BUILT['b-not'] = nbNot; NP_BUILT['b-old'] = nbOldBriefs;
NP_PAGES.daily = pageDaily;

// ================================================================ The one line on each new page, from the brief
// The tab briefs each page takes the place of. A new brief carries its lines (brief.lines); until it is on, a page's line is the first sentence of its tab's own brief. Today's is the brief's headline; Fix's says
// how many findings rest on figures a data check questions
const NB_AT = {today: null, 'floor-eff': ['utilisation'], 'floor-rpm': ['erpm'], 'floor-erpm': ['erpm'], 'floor-weft': ['utilisation'], 'floor-warp': ['warp'], 'floor-beam': ['utilisation'], 'floor-air': ['cfm', 'pressure'], qualities: ['quality'], q: ['benchmarks'], money: ['realisation', 'costing'], fix: null};
const nbFirst = (t) => String(t || '').split(/(?<=[.!?])\s+(?=[A-Z{])/)[0];
// → [[the sentence as a node, or words, the next step or null]], [] = no line at all
function nbLines(id) {
  if (!fxIsOwner() || !(id in NB_AT) || !D || !(BRIEFS.rows || BRIEFS.err)) return [];
  const day = D.latest, r = briefFor(day), B = (r && r.brief) || {}, E = (r && r.evidence) || {}, quiet = (t, next) => [[t, next]];
  if (BRIEFS.err) return id === 'today' ? quiet('The Daily Brief could not be read.', 'press Refresh (the round-arrow icon)') : [];
  if (!r || r.withdrawn) return id !== 'today' ? [] : quiet(r ? `The Daily Brief for ${dfmt(day)} was withdrawn.` : `There is no Daily Brief for ${dfmt(day)}.`, r || !(LATEST && LATEST.latest === day) ? 'pick another day with the date chip' : 'check again after the next hourly brief check (10:50 to 17:50 IST)');
  if (id === 'today') return (B.bottom || []).length ? [[brText(B.bottom[0], B, E), null]] : [];
  if (id === 'fix') { const n = nbSum(B.sections || [], (S) => (S.findings || []).filter((f) => f.doubt).length); return n ? [[`${npUnitN(n, 'findings')} of the brief for ${dfmt(day)} ${n === 1 ? 'rests' : 'rest'} on a figure a data check questions.`, null]] : [[`No finding of the brief for ${dfmt(day)} rests on a figure a data check questions.`, null]]; }
  const tabs = NB_AT[id]; if (nbIs(B)) { const L = tabs.filter((t) => (B.lines || {})[t]).map((t) => [brText(B.lines[t], B, E), null]); return L.length ? L : quiet('The brief had nothing of its own to say for this page.', 'read the page below'); }
  const T = B.tabs, out = []; if (!T || !(T.tabs || T.none)) return quiet(`The brief for ${dfmt(day)} has no line for this page.`, 'read the page below');
  for (const t of tabs) {   // a tab whose part was not written says why, in the old card's own words, beside the other tab's sentence
    const p = (T.tabs || {})[t], no = tbNone(T, p, day, 'this page', 'the page below');
    if (no) { if (!out.some((x) => x[0] === no[0])) out.push([no[0], no[1].replace(/^Next: /, '').replace(/\.$/, '')]); } else if (p.bottom && p.claims) out.push([brText(nbFirst(p.bottom), {day, claims: p.claims}, p.ev || {}), null]);
    else for (const m of (p.told || []).filter((m) => m.title).slice(0, 1)) out.push([el('span', {}, 'In the Daily Brief: ', brText(m.title, B, E), /[.!?]$/.test(m.title) ? null : '.'), null]);   // quiet beside what the brief itself told of it
  }
  const told = tabs.some((t) => ((T.tabs || {})[t] || {}).told && T.tabs[t].told.length);
  return out.length ? out : told ? quiet('Nothing on this page moved enough to tell beyond the Daily Brief.', 'read the brief for what it told') : quiet('Nothing on this page moved enough to tell.', 'read the page below');
}
function nbLineEl(id) {
  const L = nbLines(id); if (!L.length) return null;
  return el('section', {class: 'nbline', 'aria-label': 'From the Daily Brief'}, el('b', {class: 'nbt', text: 'Daily Brief'}), el('div', {class: 'nbx'}, ...L.map(([t, next]) => el('p', {}, t, next ? el('span', {class: 'ldn', text: ` Next: ${next}.`}) : null))), tabAllowed('daily') ? npLink('Read the brief ›', 'daily') : null);
}
