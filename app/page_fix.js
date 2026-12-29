// W2 Looms · app/page_fix.js — Fix: everything the app needs from you in one list, and every screen of the setup behind it (MB chain MB13A, Divyam, 25 Dec 2026; app audit changes 1, 14, 23 and 27).
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step). Every name here starts with fp.
// Nothing here is worked out anew. A press saves through the function its old tab uses (asUse, ovrUse, fxGuessParts, fm_link_style), a price is the masters' as they stand today, a best is bestVal; a card of an old tab is
// that tab's own card, drawn once for all of its rows.
'use strict';

// ================================================================ 1. What waits
const FP_BACK = 14;   // a head group with no price is asked for while it ran in the last 14 plant days; one that left the looms before that is in Head-group links and in Coverage on Money
const fpFab = (uid, kind) => { const n = fxName(uid); return /\(RFD\)$/.test(n) ? n : `${n}, ${kind}`; };   // a fabric and which of its two records: "Glass 63, Greige", "Glass 63 (RFD)"
// The loom-days no price covers (fcUnpriced in fabric_calc.js), each loom-day of the plant's own figure under its costing name; null = not known yet, or no price for this role
function fpGaps() {
  const A = fxOn() ? fxAll() : null; if (!A) return null;
  return npMemo('fpg', () => {
    const pf = plantFigs(D).rows, from = (D.complete_days || []).filter((d) => d <= D.latest).slice(-FP_BACK)[0] || D.latest;
    return fcUnpriced(A.rows, D.latest, from, (r) => r.plant ? pf.filter((x) => x.date === r.date && +x.loom === +r.loom).map((x) => x.name) : r.styles || []);
  });
}
// A link whose fabric changed its finish (app audit change 1): the record it values on is now of the other kind, so no picks are priced from that day. The way back is the same fabric in its new place: from the day the finish
// changed, or for the whole link when that day is not after the link's first. → {uid, was, is, on, greige, rfd, eff, mode, basis} or null
function fpBroken(M, k, today) {
  const e = fcInForce(M.links[k], '9999-12-31'), v = e && e.value; if (!v) return null;
  const was = fcLinkDefault(v), uid = was === 'RFD' ? v.rfd : was === 'Greige' ? v.greige : null, F = uid != null && M.fab[uid] ? fcInForce(M.fab[uid].finish, today) : null;
  if (!F || (F.value !== 'RFD' && F.value !== 'Greige') || F.value === was) return null;
  const rfd = F.value === 'RFD', late = String(F.eff_from) > String(e.eff_from);
  return {uid: +uid, was, is: F.value, on: String(F.eff_from), greige: rfd ? null : v.greige != null ? v.greige : +uid, rfd: rfd ? (v.rfd != null ? v.rfd : +uid) : null, eff: late ? String(F.eff_from) : String(e.eff_from), mode: late ? 'new' : 'correction', basis: v.basis && v.basis === F.value ? v.basis : null};
}
// The guesses not answered: {of: key|width → guess, sure, all, P: their rows and saves (fxGuessParts), for the Admin once the masters are in}
function fpGuesses() {
  const S = fxGuessStore(), none = {of: new Map(), all: [], P: null}; if (!S || !FX) return none;
  const G = fcGuessOpen(S), all = fxGuessWaiting([...G.sure, ...G.ask]);
  return {of: new Map(all.map((g) => [`${g.key}|${g.width}`, g])), all, sure: new Set(G.sure), P: fxIsAdmin() && fxOneStepReady() && FX.imp ? fxGuessParts(G, fpRedraw) : null};
}
const fpLakh = (v) => `${pn(v / 1e5, 2)} lakh picks`, fpLooms = (L) => `Loom${L.length === 1 ? '' : 's'} ${L.join(', ')}`;
// The "guessed" tag beside a match or a price that rests on a link nobody has approved yet; fpDo: a next step only the Admin can take
const fpTag = () => fxGuessTag(null, {tip: `It rests on a link the app guessed. Next: ${fpAdm() ? 'approve it, or pick another, under Waiting for you' : 'nothing to do here; Divyam approves or changes it'}.`}), fpDo = (t) => () => fpAdm() ? t : `ask Divyam to ${t}`;
const fpPf = (n) => n > 0 ? [' ', pfTag(n > 1 ? `${n} plant figures` : null)] : null;   // the plant's own figures of missing readings, tagged where their picks count (MB2)
const fpNm = (n) => n === 1 ? '1 name, link or loom' : `${f0(n)} names, links or looms`;
const fpAdm = () => !!db && fxIsAdmin(), fpOff = (t) => ({bad: true, t});
// One name of the looms or of the costing file. gs: the guesses made for it
function fpNameItem(u, X, G) {
  const ws = asWidths(u), wt = asWTxt(u), g0 = u.costing ? [] : (ws.length ? ws : ['190', '280']).map((w) => G.of.get(`${FC_NM}${fcStyleKey(u.style)}|${w}`)).filter(Boolean), g = g0[0], sure = g && G.sure.has(g), q = fcNameUnpriced(X, u.style, D.latest);
  const rd = asReading(u), S = asGuesses(u, rd), free = S.filter((c) => !asMixed(c.root)), c = free.find((x) => !x.far && x.on !== false) || (sure ? null : free.find((x) => !x.far)), far = free.find((x) => x.far),   // one known only by another code is never the match (WD1): it is told, and stands in the form
    held = !c && !sure && S.length ? asMixed(S[0].root) : null;
  const day = u.last === u.first ? dfmt(u.first) : `${dfmt(u.first)} – ${dfmt(u.last)}`;
  const it = {k: 'n:' + (u.costing ? 'c:' : '') + u.style, kind: u.costing ? 'cost' : 'name', u, now: q.now, picks: q.picks, pf: q.pf, keys: q.keys, t: u.style || '(blank)', w: wt ? `${wt}${/\d$/.test(wt) ? ' cm' : ''}` : '',
    s: u.costing ? [`Costing file only, ${day}`, ok(u.m) ? `${f0(u.m)} m` : null, q.picks ? `${fpLakh(q.picks)} with no price` : null].filter(Boolean).join(' · ') : [`${fpLooms(u.looms || [])} (${AS_NOHG}), ${day}`, q.picks ? `${fpLakh(q.picks)} with no price` : null].filter(Boolean).join(' · ')};
  if (c) Object.assign(it, {best: withW(c.hg, hgWidths(c.root)), why: c.rd ? `${rd.why}.` : ['The daily run\'s first guess, by the name\'s code, its words or its rows in the costing file.', c.on === false ? 'It runs on another loom width.' : null, u.why ? `Not sure: ${u.why}.` : null, rd ? `${rd.why}.` : null].filter(Boolean).join(' '), warn: asWarn(u, c.root, c.hg), use: async () => { const t = await asUse(u, c.root); asDone(u, null, true); return t; }});
  else if (sure) Object.assign(it, {best: fxGuessFab(g), tag: fpTag(), why: `Priced on it for now${(g.evidence || []).length ? `: ${g.evidence[0]}` : ''}.`, useT: 'Approve', use: G.P ? fpGuessUse(G.P, g) : null});
  else Object.assign(it, {best: 'No clear match', why: held || (far ? `${far.hg} has the same words, but is known by another code.` : rd ? `${rd.why}.` : g && (g.candidates || []).length ? `It could be ${g.candidates.filter((x) => FX.M.fab[+x.uid]).map((x) => fxName(+x.uid)).join(' or ')}${g.why ? ` (${g.why})` : ''}.` : 'Neither the costing file nor its code says which quality it is.')});
  it.more = () => el('div', {class: 'assign'}, g0.length && G.P ? [el('h4', {class: 'trh', text: 'The fabric the app guessed'}), ...g0.map(G.sure.has(g) ? G.P.sureRow : G.P.askRow), el('h4', {class: 'trh', text: 'Or pick it yourself'})] : null, assignRow(u, {redraw: fpRedraw}).node);
  return it;
}
// A guess saved as the app made it, as Approve does on Actions
const fpGuessUse = (P, g) => async () => { const m = el('span'); if (await P.save(g, {greige: g.greige, rfd: g.rfd}, m) !== 'saved') throw fpOff(m.textContent); return `Approved: ${fxGuessName(g)} on ${g.width} cm is ${fxGuessFab(g)}. The guessed link closes at the next fabric read.`; };
// Links a head group to a fabric, as the form of Head-group links does; whether its picks have a price now is read from the figures, never promised
const fpLinkUse = (root, w, v, say) => async () => { await fxRpc('fm_link_style', {p_style: FC_HG + root, p_width: w, p_greige: v.greige, p_rfd: v.rfd, p_eff: v.eff, p_mode: v.mode, p_note: v.basis ? JSON.stringify({basis: v.basis}) : null}); await fxOneStepLoad(true); const X = fpGaps(), y = X ? X.why.get(`${root}|${w}`) : undefined; return y === undefined ? say : y === null ? `${say} Its picks are priced now.` : `${say} Its picks still have no price: ${y}. Next: see it in the list.`; };
// A head group whose picks have no price
// q: what is read beside the names (fpX), for how many price and yarn changes wait
function fpGapItem(x, G, rows, q) {
  const M = FX.M, k = `${FC_HG}${x.root}|${x.w}`, b = fpBroken(M, k, fxToday()), g = G.of.get(k), r = rows.find((y) => y.style === FC_HG + x.root && String(y.width) === x.w), nm = `${x.hg} on ${x.w} cm`;
  const it = {k: 'g:' + k, kind: b ? 'broken' : 'gap', now: x.now, picks: x.picks, pf: x.pf, t: x.hg, w: `${x.w} cm`, s: `${fpLooms(x.looms)} on ${dfmt(x.last)} · ${fpLakh(x.picks)} with no price since ${dfmt(x.since)}`, more: r && fpAdm() ? () => el('div', {class: 'assign'}, fxLinkRow(r, rows, fpRedraw)) : null};
  if (b) return Object.assign(it, {best: fpFab(b.is === 'RFD' ? b.rfd : b.greige, b.is), why: `Its fabric was changed from ${b.was} to ${b.is} on ${dfmt(b.on)}, and its link stayed on ${b.was}.`, useT: b.mode === 'new' ? `Change it from ${dfmt(b.eff)}` : 'Correct the link', use: fpLinkUse(x.root, x.w, b, `${nm} is linked to ${fpFab(b.is === 'RFD' ? b.rfd : b.greige, b.is)} from ${dfmt(b.eff)}.`)});
  if (x.go === 'approvals') {   // no price in the masters: it was never entered, or its change waits
    const yarn = /yarn/.test(x.why), n = q && q.rate, ap = fpAdm() ? 'approve it' : 'Divyam approves it', enter = `enter it in Fabric Database, and it comes here for approval about 30 minutes later`;
    return Object.assign(it, {best: npSentence(x.why), why: `${yarn ? 'The rate of a yarn in it' : 'Its price'} is not in the masters${n === 0 ? `, and no price or yarn change waits: ${enter}.` : `. ${n ? `If it is ${n === 1 ? 'the one price or yarn change' : `among the ${f0(n)} price and yarn changes`} waiting, ${ap}` : `If its change waits, ${ap}`}; if not, ${enter}.`}`, more: null, to: n === 0 ? [yarn ? 'See the yarns ›' : 'See the fabrics ›', yarn ? 'fix/f-yarn' : 'fix/f-fab'] : ['See the changes waiting ›', 'fix/f-rate']});
  }
  if (/^linked .* blank$/.test(x.why)) return Object.assign(it, {best: 'Its fabric has no finish now', why: 'The link is on the RFD record, and that record says neither Greige nor RFD: set its finish in Fabric Database, and the next read brings it.', to: ['See the fabrics ›', 'fix/f-fab']});
  if (/^linked /.test(x.why)) {   // not its own link (that is a broken one, above): a style name's, linked straight to a fabric, or one of before head groups had links, which its own link replaces
    const own = fcDirectRows(M, D.loomdays, fxToday()).some((d) => d.hg0 === x.root && d.width === x.w);
    return Object.assign(it, {best: npSentence(x.why), why: own ? 'One of its style names is linked straight to that fabric, and the name\'s own link is the one to put right.' : 'It has no link of its own, only an old one on its style name. Link it to its fabric: that link then counts.', to: own ? ['See the names ›', 'fix/f-direct'] : null});
  }
  if (x.go === 'masters') return Object.assign(it, {best: npSentence(x.why), why: /retired/.test(x.why) ? 'Fabric Database retired the fabric it is linked to: pick the one it runs now.' : /PPI/.test(x.why) ? 'Its record has no picks per inch: enter it in Fabric Database, and the next read brings it.' : 'See its record, then correct the link or the fabric.', to: ['See the fabrics ›', 'fix/f-fab']});
  if (g) return Object.assign(it, {best: 'No clear match', why: `It could be ${(g.candidates || []).filter((c) => M.fab[+c.uid]).map((c) => fxName(+c.uid)).join(' or ') || 'any fabric: none has its code'}${g.why ? ` (${g.why})` : ''}.`, more: G.P ? () => el('div', {class: 'assign'}, (G.sure.has(g) ? G.P.sureRow : G.P.askRow)(g), r ? fxLinkRow(r, rows, fpRedraw) : null) : it.more, g});
  const v = r && !r.cur && (r.pick_greige != null || r.pick_rfd != null) ? {greige: r.pick_greige ?? null, rfd: r.pick_rfd ?? null, eff: r.first && r.first < FX_START ? r.first : FX_START, mode: 'new'} : null;
  return Object.assign(it, v ? {best: fxGuessFab(v), why: `Its style names carry the code of this fabric${(r.why || []).length ? `: ${r.why.join('; ')}` : ''}.`, use: fpLinkUse(x.root, x.w, v, `${nm} is linked to ${fxGuessFab(v)} from ${dfmt(v.eff)}.`)}
    : {best: 'No clear match', why: x.why === 'unlinked style' ? `It is not linked to a fabric on this width${r ? ', and no fabric has the code of its style names' : ''}.` : `${npSentence(x.why)}.`});
}
// Every item, in the order they are asked: a broken link, then what has no price by its picks, then the names that are priced already or are in the costing file alone. → {L, old: the costing names out of use, done: saved and waiting for the daily run, pk: the picks with no price behind the list, pf: the plant figures in them, X, G}
const FP_RANK = {broken: 0, gap: 1, name: 1, ovr: 2, guess: 3, cost: 4, split: 5};
function fpItems(q) {
  const un = [...(D.unassigned || []), ...(typeof costNames === 'function' ? costNames() : [])], todo = un.filter((u) => !asSaved(u)), X = fpGaps(), G = fpGuesses(), rows = FX && fxOneStepReady() ? fxLinkRowsNow(FXWAIT.snap) : [], L = [];
  for (const u of todo.filter((x) => !x.old)) L.push(fpNameItem(u, X, G));
  const gone = new Set();   // the guesses shown with their name or head group
  if (X && FX) for (const x of X.hg) { const it = fpGapItem(x, G, rows, q); if (it.g) gone.add(it.g.id); L.push(it); }
  const nm = new Set(todo.filter((u) => !u.costing).map((u) => FC_NM + fcStyleKey(u.style)));
  for (const g of G.all) if (!gone.has(g.id) && !nm.has(g.key)) {
    const sure = G.sure.has(g), row = G.P ? (sure ? G.P.sureRow : G.P.askRow) : null;
    L.push({k: 'q:' + g.id, kind: 'guess', now: [], picks: sure ? 0 : +g.picks || 0, t: fxGuessName(g), w: `${g.width} cm`, s: fxGuessMeta(g), more: row ? () => el('div', {class: 'assign'}, row(g)) : null,
      ...(sure ? {best: fxGuessFab(g), tag: fpTag(), why: `Priced on it for now${(g.evidence || []).length ? `: ${g.evidence[0]}` : ''}.`, useT: 'Approve', use: G.P ? fpGuessUse(G.P, g) : null}
        : {best: 'No clear match', why: `It could be ${(g.candidates || []).filter((c) => FX.M.fab[+c.uid]).map((c) => fxName(+c.uid)).join(' or ') || 'any fabric: none has its code'}${g.why ? ` (${g.why})` : ''}.`})});
  }
  for (const x of ovrOpen().filter((y) => !y.saved)) L.push({k: `o:${x.loom}|${x.to.root}|${x.first}`, kind: 'ovr', now: [], picks: 0, t: `Loom ${x.loom} (${x.hg})`, w: `${x.w} cm`, loom: +x.loom, s: `Its panel says ${x.styles.join(', ') || 'no name'}, ${x.first === x.last ? dfmt(x.first) : `${dfmt(x.first)} – ${dfmt(x.last)}`}`,
    best: x.to.hg, why: `The costing file has it as ${x.to.name} on ${npUnitN(x.n, 'shifts')}. If the panel is right, ask the plant to correct the costing file.`, use: () => ovrUse(x), useT: `Use it from ${dfmt(x.first)}`, to: ['Another quality ›', 'fix/f-over']});
  if (FX && fxIsAdmin() && FX.imp) for (const R of fxSplitRows()) L.push({k: 's:' + R.root, kind: 'split', now: [], picks: 0, t: R.root, w: '', s: `Holds two qualities: ${fcSidesTxt(R)}`, best: R.ok ? `Make ${R.leave.shown} its own quality` : 'Not yet', why: R.ok ? 'Another reed space is another quality; together they mix the folding % and the folded cost per pick of both.' : `${R.why}. ${R.next}.`, to: ['See the two ›', 'fix/f-two']});
  for (const x of L) x.rank = x.now.length || x.kind === 'broken' ? FP_RANK[x.kind] : x.kind === 'name' || x.kind === 'gap' ? 1.5 : FP_RANK[x.kind];
  L.sort((a, b) => a.rank - b.rank || b.picks - a.picks || (b.u && b.u.m || 0) - (a.u && a.u.m || 0));
  const ks = L.flatMap((x) => x.keys || []), pk = X ? fcUnpricedPicks(X, ks) : null, pf = X ? fcUnpricedPlant(X, ks) : 0;
  return {L, old: todo.filter((x) => x.old), done: un.filter(asSaved), pk, pf, X, G};
}
// ---- what stands beside the names, read from the database: the changes from Fabric Database, the people who ask to join, the backup and the last read. Read again when the data is, and at most once a minute
let FPX = null, FPXP = null;
async function fpLoad() {
  const q = (t, f) => sbRows(t, f).catch(() => null), adm = fxIsAdmin();
  const [rq, us, jb, rd, sg, im, st] = await Promise.all([adm ? q('fm_requests_now', (x) => x.select('id, cls').eq('status', 'pending').limit(300)) : null, adm ? q('app_users', (x) => x.select('email, role, status')) : null, q('job_status', (x) => x.select('job, ok_at, note').eq('job', 'backup')),
    q('fabric_reads', (x) => x.select('id, started_at, status, reason').order('started_at', {ascending: false}).limit(15)), q('fm_link_suggestions', (x) => x.select('created_at').order('id', {ascending: false}).limit(1)), q('fm_imports', (x) => x.select('id').limit(1)), q('fm_settings', (x) => x.select('value').eq('key', 'sync_paused'))]);
  const reads = (rd || []).slice().sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)) || b.id - a.id), good = reads.find((r) => r.status === 'ok'), rep = good ? await q('fabric_reads', (x) => x.select('id, report').in('id', [good.id])) : null;
  const n = (c) => rq ? rq.filter((r) => r.cls === c).length : null, on = (us || []).filter((u) => !u.status || u.status === 'approved');
  FPX = {D, at: Date.now(), rate: n('money'), desc: n('descriptive'), info: n('info'), req: us ? us.filter((u) => u.status === 'pending').length : null, needs: us ? on.filter(accNeedsRole).length : null, miss: adm ? [rq ? null : 'the changes from Fabric Database', us ? null : 'the people who ask to join'].filter(Boolean) : [], people: us ? on.length : null, job: jb && jb[0] || null, jobErr: !jb, read: reads.find((r) => r.status !== 'skipped') || null, good: good || null, readErr: !rd,
    flags: rep && rep[0] && rep[0].report ? (rep[0].report.health || []).filter((r) => r.flags && r.flags.length).length : null, sync: im && im.length ? {saved: sg && sg[0] && sg[0].created_at, paused: !!(st && st[0]) && st[0].value === true} : null};
}
function fpX() {
  if (db && !FPXP && (!FPX || FPX.D !== D || Date.now() - FPX.at > 60e3)) FPXP = fpLoad().catch(() => { FPX = {D, at: Date.now(), miss: fxIsAdmin() ? ['what waits beside the names'] : [], jobErr: true, readErr: true}; }).finally(() => { FPXP = null; fpLater(); if (NP_MENU) navFixBadge(); });
  return FPX && FPX.D === D ? FPX : null;
}
// The page again. fpRedraw: after a form saved, everything read afresh, the focus back on its item; fpKeep: a list opened or a line folded, the cards of the old tabs kept as they stand; fpLater: something came in, so not while a box on the page is being typed in
const fpKeep = (sel) => { if (TAB === 'fix') npRe(sel); };
const fpRedraw = () => { if (TAB !== 'fix') return; const a = document.activeElement, x = a && a.closest && a.closest('[data-fx]'); npRe(x ? `[data-fx="${CSS.escape(x.dataset.fx)}"] .o` : null); };
const fpLater = () => { const a = document.activeElement; if (!(a && a.matches && a.matches('input, select, textarea') && a.closest('.fxo, .fpset'))) fpKeep(); };
// [how many, in words, what a press there does, where]
const fpAlso = (x) => !x ? [] : [[x.rate, 'price or yarn change', 'price or yarn changes', 'the effect is shown before you approve', 'fix/f-rate'], [x.desc, 'change to a name or description', 'changes to names and descriptions', 'no figure moves; approved together', 'fix/f-desc'], [x.info, 'value the app cannot read', 'values the app cannot read', 'the last good value is kept until Fabric Database is corrected', 'fix/f-cannot'],
  [x.req, 'person asks to join', 'people ask to join', 'pick a role for each', 'fix/f-req'], [x.needs, 'person needs a new role', 'people need a new role', 'today\'s access stays until you pick one', 'fix/f-req']].filter((y) => y[0] > 0).map(([n, one, many, s, a]) => [n, `${n} ${n === 1 ? one : many}`, s, a]);

// MB13B: how many wait, as the header of Fix counts them, for the menu. null: not all of it is read yet (half a count would jump)
const fpWaits = () => { const x = FPX && FPX.D === D ? FPX : fpX(); return !x || (fxOn() && !FX) ? null : fpItems(x).L.length + fpAlso(x).reduce((a, y) => a + y[0], 0); };

// ================================================================ 2. The list
const FPW = {open: new Set(), all: false, msg: null, sure: null, busy: false};   // the items opened with Other…, the whole list shown, the last press's answer {k, cls, t}, the item whose warning is on screen
async function fpPress(it) {
  if (FPW.busy) return;
  if (it.warn && FPW.sure !== it.k) { FPW.sure = it.k; FPW.msg = {k: it.k, cls: 'err', t: it.warn}; return fpKeep(`[data-fx="${CSS.escape(it.k)}"] .p`); }
  FPW.busy = true; FPW.sure = null; FPW.msg = {k: it.k, cls: 'meta', t: 'Saving…'}; fpKeep();
  try { const t = await it.use(); FPW.msg = {k: null, cls: 'saved', t}; FPW.open.delete(it.k); } catch (e) { FPW.msg = {k: it.k, cls: 'err', t: e && e.bad ? fpPut(e.t) : saveFail(e, 'save', it.useT || 'Use this')}; }
  FPW.busy = false; npRe('#s-wait h2');
}
const fpSees = (a) => { const c = NP_BY.get(a.split('/')[1]); return !c || npSee(c); };   // the Owner role has no Names and links, no Approvals and no Fabric masters
function fpItem(it) {
  const open = FPW.open.has(it.k) || !!(it.u && AS_CHG.has(it.u.style)), can = fpAdm(), sure = FPW.sure === it.k, m = FPW.msg && FPW.msg.k === it.k ? FPW.msg : null;
  const flip = () => { if (open) FPW.open.delete(it.k); else FPW.open.add(it.k); fpKeep(`[data-fx="${CSS.escape(it.k)}"] .o`); };
  return el('li', {class: 'fx', 'data-fx': it.k, 'data-kind': it.kind}, el('span', {class: 't'}, el('b', {}, it.loom ? loomLink(it.loom, D.latest, it.t, null, {beside: true}) : it.t, it.w ? el('span', {class: 'asw', text: ` · ${it.w}`}) : null, fpPf(it.pf)), el('span', {text: it.s})),
    el('span', {class: 't'}, el('b', {}, it.best, it.tag ? [' ', it.tag] : null), el('span', {text: it.why}), m ? el('span', {class: m.cls, role: 'status', text: m.t}) : null),
    el('span', {class: 'btns'}, can && it.use ? el('button', {type: 'button', class: 'p', disabled: FPW.busy, 'aria-label': `${it.useT || 'Use this'}: ${it.best}, for ${it.t}`, text: sure ? 'Save anyway' : it.useT || 'Use this', onclick: () => fpPress(it)}) : null,
      can && it.more ? el('button', {type: 'button', class: 'o', 'aria-expanded': open ? 'true' : 'false', 'aria-label': `Other, for ${it.t}`, text: open ? 'Close' : it.use ? 'Other…' : 'Choose…', onclick: flip}) : null, it.to && fpSees(it.to[1]) ? el('button', {type: 'button', class: 'o', text: it.to[0], onclick: () => npGo(it.to[1])}) : null),
    open && can && it.more ? el('div', {class: 'fxo'}, fpWords(it.more())) : null);
}
const FP_FIRST = 12;
// The line that says what the buttons of the rows on screen do: only the ones that are there
function fpHow(L) {
  const use = L.some((i) => i.use), n = [L.some((i) => i.more && i.use) ? 'Other…' : null, L.some((i) => i.more && !i.use) ? 'Choose…' : null].filter(Boolean);
  const t = [use ? 'The filled button of a row saves the match shown.' : null, n.length ? `${n.join(' and ')} open${n.length > 1 ? '' : 's'} the full form of that one name: every fabric, its own head group, or not a fabric to value.` : null].filter(Boolean).join(' ');
  return t ? el('p', {class: 'ldn', text: t}) : null;
}
// Is part of what the list is made of not in yet? The masters (for those who see prices) and what is read beside the names
const fpLate = (I, x) => (fxAnalysisOn() && !COST) || (fxOn() && !I.X) || (!!db && (fpAdm() || fxOn()) && (!FX || !fxOneStepReady())) || (!!db && !x);
function fpWaitCard(I, x) {
  const L = I.L, cut = FPW.all || L.length <= FP_FIRST + 2 ? L : L.slice(0, FP_FIRST), A = fpAlso(x), miss = x ? x.miss : [], can = fpAdm(), P = I.G.P, f = flashShow('as-last', el('p')), m = FPW.msg && !FPW.msg.k ? FPW.msg : f.textContent ? {cls: f.className, t: f.textContent} : null, wait = can && (!FX || !fxOneStepReady()), late = fpLate(I, x), kept = I.X ? I.X.kept : [];
  const fold = (t, k, ...kids) => el('details', {class: 'in', open: FPW.open.has(k) ? true : null, ontoggle: (e) => { if (e.currentTarget.open) FPW.open.add(k); else FPW.open.delete(k); }}, el('summary', {text: t}), ...kids);
  return npSec('', 'wait', can ? 'Waiting for you' : 'Waiting for Divyam', L.length ? `looms with no price first · ${can ? 'you approve each' : 'Divyam approves each'}` : null, m ? el('p', {class: 'fpmsg ' + m.cls, role: 'status', text: m.t}) : null,
    wait ? el('p', {class: 'ldn', text: 'Loading the fabric masters: the links and the fabrics to pick from join the list once they are in. Next: if this stays, press Refresh (the round arrow).'}) : null,
    L.length ? el('ol', {class: 'jobs fxl'}, cut.map(fpItem)) : late && wait ? null : el('p', {class: 'empty', text: late ? 'The rest is still loading. Next: if this stays, press Refresh (the round arrow).' : `No name, link or loom waits. Next: ${A.length ? 'see what waits below' : miss.length ? 'see what could not be read, below' : 'nothing to do here; look again after the next daily run'}.`}),
    L.length > cut.length || (FPW.all && L.length > FP_FIRST + 2) ? el('button', {type: 'button', class: 'link', 'data-fp': 'all', text: FPW.all ? 'Show fewer' : `Show all ${L.length}`, onclick: () => { FPW.all = !FPW.all; fpKeep('[data-fp="all"]'); }}) : null,
    P && (P.allBtn || P.allMsg.textContent) ? el('div', {class: 'btns'}, P.allBtn, P.allMsg) : null,
    A.length ? el('ul', {class: 'fpalso'}, A.map(([, t, s, a]) => el('li', {}, el('button', {type: 'button', class: 'lk', text: t, onclick: () => npGo(a)}), el('span', {class: 'ldn', text: ` · ${s}`})))) : null,
    miss.length ? el('p', {class: 'err', text: `${npSentence(miss.join(' and '))} could not be read, so this list may be short. Next: press Refresh (the round arrow).`}) : null,
    I.done.length ? fpWords(assignSaved(I.done, fpRedraw)) : null,
    I.old.length ? fold(`${npUnitN(I.old.length, 'names')} of the costing file not in it for ${COST_OLD} days, or on one day only`, 'old', el('ol', {class: 'jobs fxl'}, I.old.map((u) => fpItem(fpNameItem(u, I.X, I.G))))) : null,
    kept.length ? el('p', {class: 'ldn', text: `${fpLooms(kept)} ran a quality you set as not a fabric to value: ${kept.length === 1 ? 'it has' : 'they have'} no price, and nothing is asked. Next: nothing to do${can ? ', or change it under Head-group links' : ''}.`}) : null,
    I.X && I.X.rest.size ? el('p', {class: 'ldn'}, `${[...I.X.rest].map(([w, l]) => `${fpLooms(l)}: ${w}`).join('; ')}. No name or link settles that. Next: `, npLink('see Coverage on Money ›', 'money/r-cov')) : null,
    typeof fxAnalysisOn === 'function' && !fxAnalysisOn() ? el('p', {class: 'ldn', text: `Realisation is switched off, so what has no price is not in this list. Next: ${fpDo('switch it on under Switches, on Fabric masters')()}, to have it here.`}) : null,
    I.pk > 0 ? el('p', {class: 'ldn', text: 'Picks with no price: every one woven since the reason shown began, over the days the app holds.'}) : null,
    can ? fpHow(cut) : L.length ? el('p', {class: 'ldn', text: 'What a row says to do is for Divyam, who saves it; you read the list.'}) : null,
    can && (I.done.length || (m && m.cls === 'saved')) && typeof reloadBox === 'function' ? fpWords(reloadBox()) : null);
}

// ================================================================ 3. Data: what is new, what stands, and whether everything came in
// [what is wrong, its next step, where] and, when nothing is, the words that say so
function fpHealth(x) {
  const bad = [], good = [], T = D.latest, end = (D.days || []).reduce((a, d) => d.date > a ? d.date : a, ''), d7 = end ? dayCalendar(D.days, end, 7).filter((c) => c.status !== 'before') : [], isShut = (c) => /^plant shut/.test(c.raw || '') || cqShutOn(D, c.date).length > 1, shut = d7.filter(isShut),   // the last 7 on the calendar, a day with no file at all with them, as on the calendar of Days
    soon = (c) => c.date === end && end >= addDays(fxToday(), -1), off = d7.filter((c) => c.status !== 'complete' && !isShut(c) && !soon(c)), next = d7.find((c) => c.status !== 'complete' && !isShut(c) && soon(c)), since = (d7[0] || {}).date || T, aside = (D.files || []).filter((f) => f.status === 'quarantined' && f.folder_date >= since), B = D.beams;
  if (off.length) bad.push([`${npUnitN(off.length, 'days')} of the last ${d7.length} not complete: ${off.map((d) => dfmt(d.date)).join(', ')}`, 'ask the plant for the shift file', 'f-days']); else if (d7.length > (next ? 1 : 0)) good.push(`both shift files of ${next ? `the ${npUnitN(d7.length - 1, 'days')} before ${dfmt(end)}` : `the last ${npUnitN(d7.length, 'days')}`} are in${shut.length ? `, but for ${shut.map((c) => dfmt(c.date)).join(' and ')}, when the plant was shut` : ''}`);
  if (next) good.push(`${dfmt(end)} is still coming in`);
  if (aside.length) bad.push([`${npUnitN(aside.length, 'files')} set aside since ${dfmt(since)}`, 'read why beside each', 'f-days']);
  if (!(B && B.snap && B.snap[T])) bad.push([`no beam balance for ${dfmt(T)}`, beamSave(), 'f-30']);
  const p = pcDay(T), MT = (D.missed || []).filter((m) => m.date === T), M = MT.filter((m) => m.kind === 'shift'), sh = MT.filter((m) => m.kind === 'short' && !M.some((y) => +y.loom === +m.loom)), lk = sh.filter((m) => missedLikely(m, p.chk)); if (M.length) bad.push([`${npUnitN(M.length, 'loom-shifts')} with no reading on ${dfmt(T)}: ${M.slice(0, 3).map((m) => `loom ${m.loom}${loomQTxt(m.loom, T)}, shift ${m.shift}`).join('; ')}${M.length > 3 ? ` and ${M.length - 3} more` : ''}`, 'ask the plant for the readings', 'f-miss']);
  if (sh.length) { const S = lk.concat(sh.filter((m) => !lk.includes(m))); bad.push([`${npUnitN(sh.length, 'looms')} under ${f0((D.settings || {}).missed_reading_min || 1380)} minutes run + stopped on ${dfmt(T)}, ${lk.length ? `${lk.length < sh.length ? `${lk.length} of them ` : ''}likely with a reading missed` : 'a reading missed or the loom powered down'}: ${S.slice(0, 3).map((m) => `loom ${m.loom}${loomQTxt(m.loom, T)}`).join(', ')}${S.length > 3 ? ` and ${S.length - 3} more` : ''}`, lk.length ? 'ask the plant for the readings' : 'ask the plant which of the two it was', 'f-miss']); }   // as on the Missed loom readings card: the minutes and picks it has stand
  if (!M.length && !sh.length) good.push(`every loom has its readings for ${dfmt(T)}`);
  const F = p.chk ? p.chk.rows.filter((r) => r.flag).length : 0; if (!p.chk) bad.push([`the production check of ${dfmt(T)} could not run: ${p.why.replace(/\. Next: .*$/, '')}`, (p.why.split('Next: ')[1] || 'look again after the next daily run'), 'f-prod']); else if (F) bad.push([`${npUnitN(F, 'qualities')} where the loom files and the costing file differ on ${dfmt(T)}`, 'see the looms behind each', 'f-prod']); else good.push('the loom files and the costing file agree');
  if (x) {
    const a = backupAge(x.job && x.job.ok_at, Date.now()), at = (t) => fxWhen(t);
    if (x.jobErr || !a) bad.push(['the last backup is not known', 'open Backup age on Data health', 'f-back']); else if (a.late) bad.push([`the last backup is from ${at(x.job.ok_at)}`, 'open Backup age on Data health', 'f-back']); else good.push(`the backup is from ${at(x.job.ok_at)}`);
    const sy = x.sync && fcSyncLine({saved: x.sync.saved, lastOk: x.good && x.good.started_at, now: Date.now(), paused: x.sync.paused, ctl: fxIsAdmin()}, fxWhen);
    if (x.readErr) bad.push(['the reads of Fabric Database could not be listed', 'press Refresh (the round arrow)', 'f-read']); else if (!x.read) bad.push(['Fabric Database has not been read yet', 'the first read runs with the next hourly run', 'f-read']); else if (x.read.status !== 'ok') bad.push([`the last read of Fabric Database, ${at(x.read.started_at)}, did not go through`, 'see what stopped it', 'f-stop']);
    else if (sy && (sy.k === 'behind' || sy.k === 'paused')) bad.push([sy.k === 'paused' ? 'the read of Fabric Database is paused' : 'the last read of Fabric Database is not saved', fpDo(sy.k === 'paused' ? 'switch it on again' : 'press Check now')(), sy.k === 'paused' && fxIsAdmin() ? 'f-switch' : 'f-read']);
    else good.push(`Fabric Database was read ${at(x.read.started_at)}${x.flags === 0 ? ', with nothing flagged' : ''}`);
    if (x.flags) bad.push([`${npUnitN(x.flags, 'fabrics')} flagged in Fabric Database`, 'see why, and correct them there', 'f-fabs']);
  }
  return {bad, good};
}
const fpNew = () => ISSUES.rows ? diViewOf(D.latest) : null;
function fpDataCard(x) {
  const V = fpNew(), H = fpHealth(x), late = !!db && !x, N = V ? V.sec.V1 : [], S = V ? [...V.sec.V2, ...V.sec.V3] : [], C = isGroups(S).sort((a, b) => b.rows.length - a.rows.length || a.title.localeCompare(b.title)), open = (r) => { DIOPEN.add(r.key); npGo('fix/f-issues'); }, d = dfmt(D.latest);
  const say = (r) => fpPut(loomsQText(r.what, r.first_day || r.last_day || D.latest, r.last_day || r.first_day || D.latest).replace(/\b20\d\d-\d\d-\d\d\b/g, dfmt));
  const row = (t, s, go) => el('li', {class: 'dt'}, el('span', {class: 't'}, go ? el('button', {type: 'button', class: 'lk', text: t, onclick: go}) : el('b', {text: t}), el('span', {text: s})));
  return npSec('', 'data', 'Data', V ? `${N.length ? `${N.length} new` : 'nothing new'} on ${d}` : null,
    H.bad.length ? el('ul', {class: 'jobs'}, H.bad.map(([t, next, a]) => row(`${npSentence(t)}.`, `Next: ${next.replace(/\.$/, '')}.`, () => npGo('fix/' + a)))) : null, H.good.length ? el('p', {class: 'ldn', text: `${H.bad.length || late ? 'In order' : 'All in order'}: ${H.good.join('; ')}.${late ? ' The backup and the reads of Fabric Database are still loading. Next: if this stays, press Refresh (the round arrow).' : H.bad.length ? '' : ' Next: nothing to do.'}`}) : null,
    ISSUES.err ? el('p', {class: 'err', text: `The data issues could not be read: ${ISSUES.err}. Next: press Refresh (the round arrow).`}) : !V ? el('p', {class: 'ldn', text: 'Loading the data issues. Next: if this stays, press Refresh (the round arrow).'}) : [el('h3', {text: `New in the plant's entries of ${d}`}),
      N.length ? el('ul', {class: 'jobs'}, N.slice(0, 6).map((r) => row(say(r), [(IS_WHO[r.who] || r.who || '').replace(/, in the fabric app/, ', in Fabric Database'), isImpactShort(r.impact)].filter(Boolean).join(' · '), () => open(r)))) : el('p', {class: 'ldn', text: `No new entry of ${d} looks wrong or missing. Next: nothing to do.`}), N.length > 6 ? npLink(`All ${N.length} ›`, 'fix/f-issues') : null,
      V.v8.length ? el('p', {class: 'ldn'}, `${npUnitN(V.v8.length, 'checks')} could not look at this day. `, npLink('See which, and why ›', 'fix/f-issues')) : null,
      S.length ? el('details', {class: 'in'}, el('summary', {text: `Standing issues, by cause: ${S.length}`}), npTable({ph: true, key: 'fp-cause', rows: C, unit: 'causes', first: 12, sort: ['n', 'desc'], bar: false, cols: [{k: 'c', h: 'Cause', left: true, v: (g) => g.title.toLowerCase(), t: (g) => el('button', {type: 'button', class: 'lk', text: g.title, onclick: () => { DIGRP.set((V.sec.V2.some((r) => r.check === g.check) ? 'V2' : 'V3') + '|' + g.check, true); npGo('fix/f-issues'); }})}, {k: 'n', h: 'How many', v: (g) => g.rows.length}]})) : el('p', {class: 'ldn', text: 'No older issue stands. Next: nothing to do.'})]);
}

// ================================================================ 4. The two cards under All analysis: the data's issues and Fabric Database against the app, as the old Daily Brief had them (Round RT: every other screen of the setup is a tab of the menu again)
// Their words that point to a place of the old brief, said for this page
const FP_WORDS = [[/approve or fix it in Guessed links on Actions, or link it here/g, 'approve or fix it under Waiting for you, or link it on Head-group links'], [/\(Needs a head group on Actions\)/g, '(see Waiting for you)'], [/see Needs a head group on Actions/g, 'see Waiting for you'], [/\b([Uu])nder Needs a head group on Actions\b(?!, or above)/g, '$1nder Waiting for you'], [/\b(the guess|its fabric) on Actions\b/g, '$1 under Waiting for you'],
  [/under Needs a head group on Actions, or above\b/g, 'under Waiting for you'], [/ under Needs a head group\b(?! on)/g, ' under Waiting for you'], [/only Approve, Fix or Not a fabric on Actions writes one/g, 'only Approve, Fix or Not a fabric writes one'], [/\bin Guessed links on Actions\b/g, 'under Waiting for you'], [/\bGuessed links on Actions\b/g, 'Waiting for you'],
  [/\b([Cc])orrections on Realisation\b/g, '$1orrections on Money'], [/and wait for you on Fix/g, 'and wait under Waiting for you'], [/see Coverage on (?:the Realisation tab|Realisation)/g, 'see Coverage on Money'], [/The count on the Data issues button is the new issues of this day only/g, 'The count beside Data, near the top of the page, is the new issues of this day only'],
  [/\bthe fabric database app\b/g, 'Fabric Database'], [/\bthe fabric app\b/g, 'Fabric Database'], [/\bThe fabric app\b/g, 'Fabric Database'], [/\bFabric app\b/g, 'Fabric Database']];
const fpPut = (t) => FP_WORDS.reduce((a, [r, w]) => a.replace(r, w), t);
function fpWords(x) {
  const L = npWordsIn(x, fpPut);
  for (const n of L) if (n.querySelectorAll) for (const a of n.querySelectorAll('a[href^="#"]')) { const to = NP_OLD[a.getAttribute('href').slice(1)]; if (to && tabAllowed(npRoute(to).t)) a.setAttribute('href', '#' + to); }   // a link to an old tab opens the page that took its place
  return L;
}
Object.assign(NP_BUILT, {'f-issues': () => fpWords(pageIssues(D.latest)), 'f-flag': () => fpWords(pageFabricCompare())});

// ================================================================ 5. The page
function pageFix() {
  const adm = fpAdm(); if ((adm || (!!db && fxOn())) && (!FX || !fxOneStepReady())) fxOneStepLoad().then(fpLater, () => {});
  const x = fpX(), I = fpItems(x), V = fpNew(), also = fpAlso(x).reduce((a, y) => a + y[0], 0), n = I.L.length + also, un = tdNamesRs ? fxAll() : null, no = un ? tdNoPrice() : null, pk = I.pk, t = I.L[0], d = dfmt(D.latest), late = fpLate(I, x), miss = x ? x.miss.length : 0;
  const go = (id) => () => { const e = document.getElementById('s-' + id); if (e) e.scrollIntoView({behavior: navReduced() ? 'auto' : 'smooth', block: 'start'}); }, on = fxOn();
  return npPageEl('fix', npHead({h: 'Fix', sub: n ? `${n} waiting` : late ? 'Loading…' : miss ? 'Not all could be read' : 'Nothing waits', small: n ? `${fpNm(I.L.length)}${also ? ` and ${also} other${also === 1 ? '' : 's'}` : ''}` : null, hint: `Everything the app needs from ${adm ? 'you' : 'Divyam'}, in one list, looms with no price first`,
    facts: [on ? npFact('Looms with no price', no == null ? '…' : String(no), no == null ? 'loading the fabric masters' : `${no ? 'their cost counts, their cloth does not' : 'every loom is priced'}, ${d}`, no ? go('wait') : null) : null, on ? npFact('Picks waiting', pk == null ? '…' : pk > 0 ? `${pn(pk / 1e5, 2)} lakh` : 'none', pk == null ? 'loading the fabric masters' : pk > 0 ? ['woven with no price, for what waits below', ...(fpPf(I.pf) || [])] : 'nothing below holds back a price', pk > 0 ? go('wait') : null) : null,
      npFact('New in the data', V ? String(V.sec.V1.length) : '—', V ? `${V.sec.V1.length ? 'entries that may be wrong' : 'no entry looks wrong'}, ${d}` : ISSUES.err ? 'the list could not be read. Next: press Refresh' : 'loading the list', go('data')), npFact(adm ? 'Names you saved' : 'Names Divyam saved', String(I.done.length), I.done.length ? `${I.done.length === 1 ? 'a name' : 'names'} waiting for the next daily run` : 'no name waits for the daily run', I.done.length ? go('wait') : null)]}),
    npBars([['line', 'In one line'], ['wait', 'Waiting'], ['data', 'Data']], false),
    t ? npVerdict(`${fpNm(I.L.length)} ${I.L.length === 1 ? 'waits' : 'wait'} for ${adm ? 'you' : 'Divyam'}${pk > 0 ? `, and ${fpLakh(pk)} have no price` : ''}.`, [`${t.t}${t.w ? ` on ${t.w}` : ''}: `, el('button', {type: 'button', class: 'link', text: t.use ? `${t.best} ›` : 'see what it needs ›', onclick: go('wait')})], null, pk > 0 ? fpPf(I.pf) : null)
      : late ? npVerdict('What waits is still loading.', 'if this stays, press Refresh (the round arrow).') : miss && !also ? npVerdict('No name, link or loom waits, but not everything could be read.', 'press Refresh (the round arrow).') : npVerdict('No name, link or loom waits.', also ? [el('button', {type: 'button', class: 'link', text: `see the ${also} that wait below ›`, onclick: go('wait')})] : 'look at Data below for what is new; look again after the next daily run.'),
    fpWaitCard(I, x), fpDataCard(x));
}
NP_PAGES.fix = pageFix;
