// W2 Looms · app/loomdash.js — The loom dashboard: the full-screen page every loom number opens (WD chain LD, Divyam, 24 Dec 2026).
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step).
'use strict';
// Spec claude/2026-12-24_weft-drilldowns-and-loom-dashboard-plan.md section 8 (docs branch), mockup claude/2026-12-24_loom-dashboard-mockup. It takes the place of the loom's half sheet. The
// figures are loomDash's (calc.js) and, for the people who see money, fcLoomFold's and fcLoomCpp's (fabric_calc.js); this file draws them, and keeps the address #loom/<n>.
// ---------------------------------------------------------------- The address, opening, stepping and closing
// LD while the page is open: {loom, day (the day picked), m (the measure), per (a period for this opening only | null), ctx (the list it steps through), under (the sheet it was opened from), rec, allr}
let LD = null, LDLG = null, LDPER = null, LD_SKIP = false, LD_Y = 0;
vcOne('w2-loom-dash', LD_PER, (v) => { LDPER = v; });   // the period, kept with the email; none picked yet: 14 days on a laptop, 7 on a phone
const ldPer = () => (LD && LD.per) || LDPER || (narrowW() ? '7' : '14');
const LD_MS = ['eff', 'rpm', 'erpm', 'cfm', 'weft', 'warp', 'cost'], LD_TABM = {cfm: 'cfm', erpm: 'erpm', warp: 'warp', realisation: 'cost', costing: 'cost',
  'floor-eff': 'eff', 'floor-rpm': 'rpm', 'floor-erpm': 'erpm', 'floor-air': 'cfm', 'floor-weft': 'weft', 'floor-warp': 'warp', money: 'cost'};   // MB6: a loom opened from a floor page opens on its measure
const ldMs = () => LD_MS.filter((m) => m !== 'cost' || stMoney());
const ldRoute = (h) => { const m = /^#?loom\/(\d{1,2})(?:\/([a-z]+))?$/.exec(h || ''); return m ? {loom: +m[1], m: LD_MS.includes(m[2]) ? m[2] : null} : null; };
let LD_WANT = ldRoute(location.hash);   // a shared link or a reload: opened once the data is in (ldBoot)
const ldHash = () => `#loom/${LD.loom}${LD.m === 'weft' ? '' : '/' + LD.m}`;
function ldEl() {
  if (LDLG) return LDLG;
  LDLG = el('dialog', {class: 'ldash', 'aria-labelledby': 'ld-t'});
  LDLG.addEventListener('cancel', (e) => { if (e.target !== LDLG) return; e.preventDefault(); ldClose(); });
  LDLG.addEventListener('close', () => { if (LD && !LDLG.open) ldClose(); });   // closed by the browser itself: the address follows
  LDLG.addEventListener('keydown', (e) => { if (!(dlg && dlg.open)) lsKey(e, LD && LD.step); });
  document.body.append(LDLG);
  return LDLG;
}
// o: {m (the measure), per (a period for this opening), kept (the history entry is already there: a reload, Forward)}
function ldOpen(loom, date, ctx, o = {}) {
  if (npLater(() => ldOpen(loom, date, ctx, o))) return;   // MB14: it needs the older days
  if (!D || !(D.machine || {})[loom]) return;
  const all = days0(), day = date && all.includes(date) ? date : all[all.length - 1] || D.latest, was = LD;
  const m = [o.m, was && was.m, LD_TABM[TAB], 'weft'].find((x) => x && ldMs().includes(x));
  LD = {loom: +loom, day, m, per: o.per || (was ? was.per : null), ctx: ctx || null, under: was ? was.under : [], rec: was ? was.rec : false, allr: false, step: null};
  // a day before the period: the shortest one that holds it, for this opening only
  if (!['beam', 'quality'].includes(ldPer()) && all.slice(-(+ldPer())).indexOf(day) < 0) LD.per = ['14', '30'].find((p) => all.slice(-p).includes(day)) || '30';
  if (dlg && dlg.open) { if (!was) LD.under = STACK.slice(); dlg.close(); }   // opened from a sheet: it comes back on closing
  if (was) history.replaceState(history.state, '', ldHash());
  else { LD_Y = window.scrollY; if (!o.kept) { ldScroll('manual'); history.pushState({ld: 1, tab: TAB}, '', ldHash()); } }
  ldDraw(); const d = ldEl(); d.scrollTop = 0; if (!d.open) d.showModal();
  ldScrollChart();
}
// The tab under it keeps its place: without this the browser goes to the element the address names (#utilisation) when the page's entry is left
const ldScroll = (v) => { try { history.scrollRestoration = v; } catch (e) {} };
function ldPlace() { const y = LD_Y; window.scrollTo(0, y); requestAnimationFrame(() => { if (!LD) window.scrollTo(0, y); }); }
function ldHide() {
  const u = LD ? LD.under : []; LD = null; if (LDLG && LDLG.open) LDLG.close(); if (LDLG) LDLG.replaceChildren();
  document.title = `${npTitle()} · W2 Looms`;
  if (u.length) { STACK.length = 0; STACK.push(...u); drawPanel(); if (!dlg.open) dlg.showModal(); }
}
// Back to the tab as it was (its scroll, filters and folds were never touched): the page's own history entry goes with it
function ldClose() { if (!LD) return; if (dlg && dlg.open) dlg.close(); ldHide(); if (ldRoute(location.hash)) { LD_SKIP = true; history.back(); } }
// Closed because the app goes somewhere else (a tab, another day, signing out): the address becomes the tab's
function ldDrop() { if (!LD) return; LD.under = []; ldHide(); if (ldRoute(location.hash)) history.replaceState(null, '', '#' + npAddr()); }
// The browser's or phone's Back and Forward, and an address typed: true when it was the dashboard's to handle (nav.js, hashchange)
function ldHashed() {
  const r = ldRoute(location.hash), h = location.hash.slice(1), skip = LD_SKIP; LD_SKIP = false;
  if (r) { if (!D) LD_WANT = r; else if (!LD || LD.loom !== r.loom || (r.m || 'weft') !== LD.m) { if (LD) ldOpen(r.loom, LD.day, null, {m: r.m || 'weft'}); else ldOpen(r.loom, D.latest, null, {m: r.m || 'weft', kept: true}); } return true; }
  const mine = !!LD || skip; if (LD) { if (dlg && dlg.open) dlg.close(); ldHide(); } if (!mine || (h && h !== npAddr())) return false;
  ldPlace(); ldScroll('auto'); return true;
}
// After the first data of a visit: a reload has its entry in the history; a link opened fresh gets the tab under it, so Back stays in the app
function ldBoot() {
  const w = LD_WANT; if (!w || !D) return; LD_WANT = null; if (!(D.machine || {})[w.loom]) { history.replaceState(null, '', '#' + npAddr()); return; }
  const kept = !!(history.state && history.state.ld); if (!kept) history.replaceState(null, '', '#' + npAddr());
  ldOpen(w.loom, D.latest, null, {m: w.m || 'weft', kept});
}
function ldRedraw() { if (!LD) return; if (!D || !(D.machine || {})[LD.loom]) { ldDrop(); return; } const d = ldEl(), y = d.scrollTop, x = ldScrollX(); ldDraw(); d.scrollTop = y; ldScrollChart(x); }
const ldScrollX = () => { const s = LDLG && LDLG.querySelector('.ldscroll'); return s ? s.scrollLeft : null; };
function ldScrollChart(x) { const s = LDLG && LDLG.querySelector('.ldscroll'); if (s) s.scrollLeft = x != null ? x : s.scrollWidth; }   // starts at the latest day
function ldStep(loom, dir) { LD.loom = +loom; LD.allr = false; history.replaceState(history.state, '', ldHash()); const d = ldEl(), y = d.scrollTop; ldDraw(); d.scrollTop = y; ldScrollChart(); const b = d.querySelector(`[data-dir="${dir || 'next'}"]`); if (b) b.focus({preventScroll: true}); }
const ldSet = (o, sel) => { Object.assign(LD, o); history.replaceState(history.state, '', ldHash()); ldRedraw(); if ('per' in o) ldScrollChart(); const b = sel && LDLG.querySelector(sel); if (b) b.focus({preventScroll: true}); };

// ---------------------------------------------------------------- The figures behind the page
// The measures: name, unit, format, hi (higher is better)
const LDM = {eff: {n: 'Efficiency', u: '%', f: (v) => f1(v) + '%', hi: true}, rpm: {n: 'RPM', u: 'picks a minute', f: f0, hi: true}, erpm: {n: 'Effective RPM', u: 'RPM × efficiency', f: f0, hi: true}, cfm: {n: 'CFM', u: 'ft³ a minute while running', f: f1},
  weft: {n: 'Weft breaks', u: 'a day', f: f1, br: true}, warp: {n: 'Warp breaks', u: 'a day', f: f1, br: true}, cost: {n: 'Cost per pick folded', u: 'paise per folded pick', f: f1}};
const LD_NAME = {...ST_NAME, beam: 'Beam change'}, LD_COL = {run: 'var(--lime)', weft: 'var(--u-weft)', warp: 'var(--u-warp)', beam: 'var(--u-beam)', other: 'var(--u-other)', off: 'var(--u-off)', ns: 'var(--muted-2)', miss: 'var(--st-miss)'};
const ldQ = (hg) => !hg ? 'quality not known' : hg === 'Unassigned' ? 'no head group' : hg;
const ldLast = (n) => { const s = n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'; return n + s; };
const ldSpanTxt = (ds) => !ds.length ? 'no day' : ds.length === 1 ? dfmt(ds[0]) : `${dfmt(ds[0])} to ${dfmt(ds[ds.length - 1])}`;
// The benchmark of a measure for a quality: efficiency has none, it is held to the app's own line; CFM's is at the RPM given
function ldBm(m, w, hg, rpm) { const b = !hg || hg === 'Unassigned' ? null : bench(w, hg); return m === 'eff' ? EFF_BAD() : !b ? null : m === 'cfm' ? cfmOf(b.apk, w, hg, rpm) : ok(b[m]) ? b[m] : null; }
function ldBad(m, v, bm) { return !ok(v) || !ok(bm) ? null : m === 'eff' ? v < bm : m === 'rpm' || m === 'erpm' ? v < bm - tolRpm(bm) : m === 'cfm' ? v > bm + tolAir(bm) : m === 'cost' ? v > bm * (1 + LIM('gap_none_pct') / 100) : v > bm; }
// The loom-days of fcLoomFold behind records (x.share: a day cut to one shift), those with none told
function ldFold(F, recs) {
  const L = [], left = [], out = new Map(F.out.map((x) => [x.date, x.why]));
  for (const x of recs) { const o = F.by.get([x.date, x.loom, x.hg, x.width].join('|')); if (o) L.push({o, f: x.only ? x.share : 1}); else left.push({date: x.date, why: out.get(x.date) || 'no fabric record'}); }
  const t = fcLoomCpp(L); t.left = t.left.concat(left).sort((a, b) => a.date.localeCompare(b.date)); return t;
}
// One measure of a loom's records over the period → {v, bm, lost, why}
// A break measure is its breaks a day (24 hours, run plus stopped) and what the benchmark allows on the same picks; rate and b are the two rates per 100k machine picks behind them
function ldFig(o, x, m, F) {
  if (LDM[m].br) { const r = x[m]; return {v: r.brk, bm: r.bm, rate: r.A.rate, b: r.b, k: r.A.k, lost: r.lost, x: r.x, est: !!(r.B && r.B.est), why: r.A.rate == null ? r.why : null, lwhy: r.why}; }
  if (m === 'cost') { if (!F) return {v: null, bm: null, why: 'loading'}; const t = ldFold(F, x.recs); return {v: t.pp, bm: t.ref, t, why: t.pp == null ? (t.left[0] || {}).why || 'no folded picks' : null}; }
  const g = loomFig(D, x.recs, m); return {v: g.v, bm: ldBm(m, o.w, o.hg, g.rpm), why: g.why};
}
// The value of a day's record (as run); a day under min_run_min minutes is no rate
function ldDayV(o, d, m, F) {
  const y = o.day.get(d), r = y && y.r; if (!r || r.run < MIN_RUN()) return null;
  if (m === 'cost') return F ? ldFold(F, [r]).pp : null;
  if (m === 'weft') return ok(r.weft) && r.picks > 0 ? r.weft / r.picks * 1e5 : null;
  if (m === 'warp') return ok(r.warp_rate) ? r.warp_rate : null;
  if (m === 'cfm') return r.cfm > 0 ? r.cfm : null;
  return ok(r[m]) ? r[m] : null;
}
// Divyam, 30 Dec 2026: a day of one loom is its number of breaks, not a rate; b = what the benchmark allows on that day's machine picks (none on a day of another quality). Every other measure as it was
function ldDayB(o, d, m, F, bm) {
  const v = ldDayV(o, d, m, F), y = o.day.get(d), r = y && y.r; if (!LDM[m].br) return {v, b: bm};
  return {v: ok(v) ? r[m] : null, b: r && y.on && ok(v) ? brkAllowed(bm, r.picks) : null};
}
const ldDayLost = (o, d, cause) => { const y = o.day.get(d); if (!y || !y.r) return {v: null, why: 'did not run'}; const R = bkLost(D, D.latest, y.R.filter((x) => x.hg === y.r.hg), cause, [d]).rows[0]; return R ? {v: R.lost, why: R.why} : {v: null, why: 'no head group'}; };

// ---------------------------------------------------------------- Drawing
function ldDraw() {
  const o = loomDash(D, LD.loom, D.latest, ldPer()); if (!ldMs().includes(LD.m)) LD.m = 'weft';
  const F = stMoney() && typeof fxLoomFold === 'function' ? fxLoomFold([...o.looms.flatMap((x) => x.recs.map((r) => r.date)), ...o.days].sort()[0] || D.latest, D.latest) : null;
  if (o.days.length && !o.days.includes(LD.day)) LD.day = o.days[o.days.length - 1];
  const root = ldEl(); root.replaceChildren(ldHead(o), el('div', {class: 'ldmain'}, ldVerdict(o), ldTiles(o, F), o.days.length ? el('div', {class: 'ldrow'}, ldChart(o, F), ldDay(o, F)) : ldNoDays(o),
    el('div', {class: 'ldrow b'}, ldBreaks(o), ldRank(o, F)), el('div', {class: 'ldrow b'}, ldBeams(o), stMoney() ? ldMoney(o, F) : null), ldRecord(o)));
  fixPlurals(root); document.title = `${loomQ(LD.loom, D.latest)} · W2 Looms`;
}
const ldCard = (cls, title, note, ...kids) => el('section', {class: 'ldc ' + cls, 'aria-label': title}, el('div', {class: 'ldch'}, el('h2', {text: title}), note ? el('span', {class: 'ldn'}, note) : null), ...kids);
const ldFact = (k, v, n, cls) => el('div', {class: 'ldf' + (cls ? ' ' + cls : '')}, el('span', {class: 'ldn', text: k}), el('b', {}, v), n ? el('span', {class: 'ldn'}, n) : null);
const ldChev = (dir) => { const s = svgEl('svg', {width: 18, height: 18, viewBox: '0 0 16 16', fill: 'none', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', style: 'stroke:var(--lime)'}); s.append(svgEl('path', {d: dir < 0 ? 'M10 3 5 8l5 5' : 'm6 3 5 5-5 5'})); return s; };
const LD_PNAME = {7: '7 days', 14: '14 days', 30: '30 days', beam: 'Since beam changeover', quality: 'Since quality changeover'};
const ldEach = (o) => o.per === 'beam' ? ', each since its own beam changeover' : o.per === 'quality' ? ', each since its own quality changeover' : '';

// 1 and 2: who it is, and where its time went
function ldHead(o) {
  const l = LD.loom, C = o.C, V = beamLives(D), b = V.ok ? (V.by[l] || []).filter((x) => !x.on || x.on.day <= D.latest).pop() : null, N = beamNow(D), n = N.looms.find((x) => x.loom === l), say = beamSave();
  const S = loomStep({loom: l, date: D.latest, ctx: LD.ctx, metric: LD.m === 'cost' ? null : LD.m, where: 'dash', go: ldStep, pick: (ns) => { if (ns.kind === 'loom') ldStep(ns.loom); else openHg(ns.hg, String(ns.w), D.latest); }}); LD.step = S.state;
  const arrow = (dir) => { const x = S.btn(dir); x.replaceChildren(ldChev(dir === 'prev' ? -1 : 1)); x.className = 'ldstep'; return x; };
  const r = (lqIndex(D.loomdays || []).get(l) || []).filter((x) => x.date === C.last && x.run > 0).sort((a, c) => c.run - a.run)[0], wt = r && Array.isArray(D.warp_links) ? wtOf(r, r.date) : null, wy = r && Array.isArray(D.warp_links) ? wfYarn(D.warp_links, r) : null;
  const both = C.prevDay && (lqIndex(D.loomdays || []).get(l) || []).some((x) => x.date === C.prevDay && x.hg === C.hg && x.run > 0);
  const chg = !C.hg ? ['not known', `no run on record up to ${dfmt(D.latest)}. Next: pick another day with the date chip`] : [C.found ? dfmt(C.first) : `before ${dfmt(C.days[0])}`, `${C.n}${C.found ? '' : '+'} days on this quality${C.prev ? `, before it ${ldQ(C.prev)}${both ? ` (both on ${dfmt(C.prevDay)})` : ''}` : ''}`];
  const bm = !V.ok ? ['not known', `no beam balance file read yet. Next: ${say}`] : !b ? ['not known', `not in the beam balance files. Next: ${say}`] : [b.on ? dfmt(b.on.day) : `before ${dfmt(V.from)}`, `${b.no ? `Beam ${b.no}` : 'Beam with no number'}${b.on ? `, on by the end of shift ${b.on.sh}` : ''}`];
  const due = n && n.left != null ? addDays(N.day, Math.max(1, Math.ceil(n.left - 1e-9))) : null, dn = n && n.left != null ? Math.max(1, Math.round(n.left)) : 0;
  const left = !N.file ? ['not known', `no beam balance file for ${dfmt(D.latest)}. Next: ${say}`] : !n ? ['not known', `not in the day's beam balance file. Next: ${say}`] : n.state === 'fall' ? ['no beam on', `since ${dfmt(n.stop.start.day)}, shift ${n.stop.start.sh}. Next: see Beams on Actions`]
    : n.bal == null ? ['not known', 'it weaves past zero. Next: enter the new beam\'s length on the loom'] : [`${f0(n.bal)} m`, due ? `about ${dn} days, due ${dfmt(due)}` : 'no pace yet, so no day it is due'];
  const yarns = !r ? ['not known'] : !wt ? ['not known: comes with the next daily run'] : [wt.type === 'unknown' ? `warp not known: ${wtWhy(wt.why)}${wtNext(wt.why) ? `. Next: ${wtNext(wt.why)}` : ''}` : `${wt.yarn_name} · ${wtName(wt.type)}`, wy && wy.k ? wy.name : `weft not known: ${wy && wy.why === 'coming' ? 'comes with the next daily run' : (wy && wy.why) || 'no fabric link'}`];
  const fact = (k, v, note) => el('div', {class: 'ldhf'}, el('dt', {text: k}), el('dd', {class: 'v', text: v}), note ? el('dd', {text: note}) : null);
  // The period: five buttons on a laptop, one list on a phone (MB14, app audit change 39), so the 24 hours are on the first screen
  const pick = (p, sel) => { LDPER = p; vcSet('w2-loom-dash', p); ldSet({per: null}, sel); };
  const per = [el('div', {class: 'ldper', role: 'group', 'aria-label': 'Period'}, LD_PER.map((p) => el('button', {type: 'button', 'data-p': p, 'aria-pressed': ldPer() === p ? 'true' : 'false', text: LD_PNAME[p], onclick: () => pick(p, `[data-p="${p}"]`)}))),
    el('label', {class: 'phsel ldphper'}, el('select', {class: 'chip', 'aria-label': 'Period', onchange: (e) => pick(e.target.value, '.ldphper select')}, LD_PER.map((p) => el('option', {value: p, text: LD_PNAME[p], selected: ldPer() === p ? true : null}))))];
  const P = o.parts, A = o.avg, used = STOP_PARTS.filter((k) => (k !== 'ns' && k !== 'miss') || P.S[k] > 0.5), pc = (X, k) => 100 * X.S[k] / X.tot;
  const span = `${ldSpanTxt(o.on)}, on ${ldQ(o.hg)}`, alone = A.n < 2;
  const time = !(P.tot > 0) ? el('p', {class: 'ldhn', text: ldNoWhy(o)}) : [
    el('div', {class: 'ldbar', role: 'img', 'aria-label': used.map((k) => `${LD_NAME[k]} ${f1(pc(P, k))}%`).join(', ')}, used.map((k) => el('span', {style: `flex:${Math.max(0.01, pc(P, k))} 1 0;background:${LD_COL[k]}`}))),
    el('div', {class: 'ldparts'}, used.map((k) => { const v = pc(P, k), a = A.tot > 0 ? pc(A, k) : null, amber = a != null && !alone && k !== 'miss' && (k === 'run' ? v < a - 1 : v > LD_OVER * a && v - a >= 0.1);
      return el('div', {class: 'ldp', 'data-k': k}, el('span', {class: 'n'}, el('i', {style: `background:${LD_COL[k]}`}), LD_NAME[k]), el('span', {class: 'v'}, f1(v), el('small', {text: '%'})), el('span', {class: 'a' + (amber ? ' amber' : ''), text: alone || a == null ? 'only loom on it' : `${f1(a)}% on the quality`})); }))];
  return el('header', {class: 'ldhd'}, el('div', {class: 'ldhin'},
    el('div', {class: 'ldtop'}, el('button', {type: 'button', class: 'ldback', onclick: () => ldClose()}, ldChev(-1), `Back to ${LD.under.length ? 'the panel' : npTitle()}`), el('div', {class: 'ldtopr'}, el('span', {class: 'ldhn', text: `to ${dfmt(D.latest)} ${D.latest.slice(0, 4)}`}), per)),
    el('div', {class: 'ldid'},
      el('div', {class: 'hd ldt'}, el('div', {class: 'ldtl'}, arrow('prev'), S.lsp, arrow('next')), el('div', {class: 'ldq'}, o.hg && o.hg !== 'Unassigned' ? hgLink(o.hg, o.w, D.latest, o.hg) : ldQ(o.hg), el('small', {text: ` ${o.w || '?'} cm`})), el('div', {class: 'ldhn', text: S.text})),
      el('dl', {class: 'ldfacts'}, fact('Loom changeover (quality)', ...chg), fact('Beam changeover', ...bm), fact('Left on the beam', ...left), el('div', {class: 'ldhf y'}, el('dt', {text: 'Warp and weft'}), yarns.map((t) => el('dd', {text: t}))))),
    el('section', {class: 'ldtime', 'aria-label': 'Where its time went'}, el('div', {class: 'ldth'}, el('h2', {text: 'Where its time went, % of 24 hours'}), P.tot > 0 ? el('span', {class: 'ldhn', text: `${span}. Small figure: ${alone ? 'no other loom ran the quality' : `average of its ${A.n} looms${ldEach(o)}`}`}) : null), time)));
}
// No run on its quality in the period: why, the last day it ran, and the next step
function ldNoWhy(o) {
  if (o.why === 'none') return `No run on record up to ${dfmt(D.latest)}. Next: pick another day with the date chip, or another loom from the list on its name.`;
  if (o.bp && !o.days.length) { const n = beamNoWhy(o.bp, beamSave()); return n ? `Since its beam changeover: ${n.why}. Next: ${n.next}, or pick 14 days.` : 'No day since its beam changeover yet. Next: pick 14 days.'; }
  return `It did not run in this period: it last ran ${ldQ(o.hg)} on ${dfmt(o.C.last)}. Next: pick 30 days, or ask the floor why it stands.`;
}
const ldNoDays = (o) => ldCard('', 'Day by day', null, el('p', {class: 'empty', text: ldNoWhy(o)}));

// 3: one line and the next step
function ldVerdict(o) {
  const w = loomWorst(o), nm = w && LD_NAME[w.k]; let t, nx;
  if (!(o.parts.tot > 0) || !o.recs.length) { const s = ldNoWhy(o).split(' Next: '); t = s[0]; nx = s[1]; }
  else if (!w) { t = o.avg.n < 2 ? 'No cause stands out: no other loom ran this quality to compare with.' : 'No cause stands out: it stopped no more than the quality\'s average on any of them.'; nx = 'tap Weft breaks or Warp breaks below to see it against the benchmark.'; }
  else {
    const br = w.k === 'weft' || w.k === 'warp' ? o[w.k] : null, x = br && br.x != null ? `, at ${bkTimes(br.x)} the benchmark break rate` : '';
    t = `${w.k === 'ns' ? 'Stops with no cause told stand' : w.k === 'off' || w.k === 'beam' ? `${nm} stands` : `${nm} stand`} out most: ${f1(w.h)} hours a day, ${f1(w.more)} more than the quality's average${x}.${br && ok(br.lost) ? ` Picks lost: ${lostPk(br.lost)}${br.lost > 0 ? ' a day' : ''}.` : ''}`;
    if (w.k === 'weft') { const r = wfLoom(D, D.latest, o.loom, o.w, o.hg), q = r && wfQuals(wfGrades(D, D.latest), (y) => y.hg === o.hg && y.w === o.w)[0]; nx = r && r.g && q ? (r.x > WF_CUT[0] ? wfNext(r, q) : `its breaks are near the benchmark, so each stop takes long: see why it restarts slowly`) + '.' : 'check this loom\'s weft settings against the best loom on the quality.'; }
    else if (w.k === 'warp') { const V = beamLives(D), b = V.ok ? (V.by[o.loom] || []).slice(-1)[0] : null, ln = beamLine(o.w, o.hg);
      nx = b && b.rate != null && o.hg !== 'Unassigned' ? (b.rate > ln ? `check beam ${b.no || 'on it'}: ${brkSay(b.rate, b.warp, b.k, 'warp breaks a day')} over its run, above the beam line of ${brkF(ln, b.k)}, which points to warping or sizing.` : `its beam is under the beam line (${brkF(b.rate, b.k)} breaks a day, ${brkCt(b.warp)} in all, against ${brkF(ln, b.k)}), so look at the loom's own warp tension and drop wires.`) : 'see Breaks by beam on Warp breaks for its beam.'; }
    else nx = {beam: 'have the next beam ready before this one ends: see Gating plan on Actions.', off: 'ask the floor why it was powered down: Powered down on Actions has the other looms.', other: 'ask the floor what stopped it: the loom file names only warp and weft.', ns: `${tcNext()}.`}[w.k];
  }
  return el('section', {class: 'ldc ldv', 'aria-label': 'What to do'}, el('p', {class: 't', text: t}), nx ? el('p', {class: 'x'}, el('b', {text: 'Next: '}), nx) : null);
}

// 4: the tiles, one a measure; a tap picks it for the chart and the ranking
function ldTiles(o, F) {
  const me = o.looms.find((x) => x.l === o.loom) || {recs: [], weft: o.weft, warp: o.warp}, C = [];
  const tiles = ldMs().map((m) => {
    const M = LDM[m], g = ldFig(o, me, m, F), bad = ldBad(m, g.v, g.bm), on = LD.m === m, x = ok(g.v) && g.bm > 0 ? g.v / g.bm : null;
    const dz = x != null && chgNone(m === 'eff' ? f1(Math.abs(g.v - g.bm)) : M.br ? f1(Math.abs(x - 1)) : f1(Math.abs(100 * (x - 1))));   // MB1 (change 9): level with its benchmark at the decimals shown
    const delta = x == null ? null : dz ? 'same' : m === 'eff' ? `${g.v < g.bm ? '−' : '+'}${f1(Math.abs(g.v - g.bm))} pts` : M.br ? bkTimes(x) : `${x < 1 ? '−' : '+'}${f1(Math.abs(100 * (x - 1)))}%`;
    const last = m === 'cost' && g.t && ok(g.v) ? me.recs.filter((r) => !g.t.left.some((y) => y.date === r.date)).map((r) => r.date).sort().pop() : null, late = last && o.on.length && last < o.on[o.on.length - 1];
    const nr = !o.recs.length, say = [M.br && !nr ? (g.lwhy && !ok(g.lost) ? `picks lost not known: ${g.lwhy}` : lostTxt(g.lost)) : null, late ? `costing in to ${dfmt(last)}` : null].filter(Boolean);
    if (on) C.push(g);
    return el('button', {type: 'button', class: 'ldtile', 'data-m': m, 'aria-pressed': on ? 'true' : 'false', onclick: () => ldSet({m}, `.ldtile[data-m="${m}"]`)},
      el('span', {class: 'n', text: M.n}), el('span', {class: 'r'}, el('span', {class: 'v', text: ok(g.v) ? M.f(g.v) : '—'}), delta ? el('span', {class: 'dl' + (dz ? ' same' : bad ? ' bad' : ' good'), text: delta}) : null),
      ldLine(o, m, F, M.br ? g.b : g.bm, bad), el('span', {class: 'ldn', text: !ok(g.v) ? (g.why === 'loading' ? 'loading…' : nr ? 'no figure in this period' : g.why || 'no figure') : !ok(g.bm) ? `no benchmark yet${M.br || m === 'cost' ? `, ${M.u}` : ''}` : `${m === 'eff' ? 'Line' : 'Benchmark'} ${M.f(g.bm)}${M.br || m === 'cost' ? ` ${M.u}` : ''}${g.est ? ', estimated' : ''}`}), M.br && ok(g.v) ? el('span', {class: 'ldn', text: `${brkCt(me[m].A.wb)} in the period, ${f2(g.rate)} per 100k machine picks${ok(g.b) ? ` (benchmark ${f2(g.b)})` : ''}`}) : null,
      ...say.map((t, i) => el('span', {class: M.br && !i ? 'l' : 'ldn', text: t.charAt(0).toUpperCase() + t.slice(1)})));
  });
  const has = o.hg && o.hg !== 'Unassigned' && o.recs.length;
  return el('div', {class: 'ldtw'}, el('section', {class: 'ldtiles n' + tiles.length, 'aria-label': 'Figures against benchmark'}, tiles),
    el('div', {class: 'ldlinks'}, el('span', {class: 'ldn', text: `Tiles, breaks and the other looms are Running only (no changeover or shut shift, no beam stop); the 24 hours${stMoney() ? ', the days, cost per pick folded and rupees' : ' and the days'} are as run.`}),
      has ? el('button', {type: 'button', class: 'link', text: 'Benchmark, best and target ›', onclick: () => pushView(() => ldBenchView(o))}) : null));
}
// A tile's small line over the days that count, its benchmark dashed
function ldLine(o, m, F, bm, bad) {
  const q = o.on.map((d) => ldDayB(o, d, m, F, bm)), v = q.map((x) => x.v), br = LDM[m].br, bs = br ? q.map((x) => x.b).filter(ok) : ok(bm) ? [bm] : [], k = v.filter(ok), s = svgEl('svg', {viewBox: '0 0 100 34', preserveAspectRatio: 'none', class: 'ldl', 'aria-hidden': 'true'}); if (k.length < 2) return s;
  const all = k.concat(bs), a = Math.min(...all), b = Math.max(...all), g = (b - a) * 0.1 || 1, Y = (x) => (34 * (1 - (x - a + g) / (b - a + 2 * g))).toFixed(2), X = (i) => (100 * i / Math.max(1, v.length - 1)).toFixed(2);
  if (bs.length) s.append(svgEl('path', {d: br ? ldPath(q.map((x) => x.b), X, Y) : `M0 ${Y(bm)}L100 ${Y(bm)}`, fill: 'none', 'vector-effect': 'non-scaling-stroke', style: 'stroke:var(--muted);stroke-width:1.2;stroke-dasharray:4 3'}));
  s.append(svgEl('path', {d: ldPath(v, X, Y), fill: 'none', 'vector-effect': 'non-scaling-stroke', style: `stroke:var(--${bad ? 'bad' : 'good'});stroke-width:2.2;stroke-linejoin:round;stroke-linecap:round`}));
  return s;
}
const ldPath = (v, X, Y) => { let d = '', up = true; v.forEach((x, i) => { if (!ok(x)) { up = true; return; } d += `${up ? 'M' : 'L'}${X(i)} ${Y(x)}`; if (up && !ok(v[i + 1])) d += 'h0.01'; up = false; }); return d; };   // a gap is a gap: the line starts again after it
// The sheet behind Benchmark, best and target: the table the loom's half sheet had, on the day picked, and its weft grade on each quality of the 14 days
function ldBenchView(o) {
  const l = o.loom, d = o.day.get(LD.day), all = d && d.R.length && d.r ? d.R : o.recs.slice(-1), x0 = all[0], type = ((D.machine || {})[l] || {}).type;
  // WR: a table for each quality it ran that day, and the loom's type, as the half sheet had them
  const table1 = (hg) => { const R = all.filter((x) => x.hg === hg); return hg === 'Unassigned' ? el('div', {class: 'empty', text: 'No head group, so no benchmark. Next: assign one on Actions.'}) : card(`Benchmark for ${hg} · ${x0.width} cm`, null, el('div', {class: 'toolbar'}, hgLink(hg, x0.width, x0.date, `${hg}: all looms on ${dfmt(x0.date)} ›`)), wtLine(R), benchSummary(x0.width, hg, agg(R), `This loom, ${dfmt(x0.date)}`, {date: x0.date, loom: l})); };
  return {title: loomQ(l, x0.date), sub: `${x0.width} cm${type ? ' ' + type : ''} · benchmark, best and target on ${dfmt(x0.date)}`, body: [...[...new Set(all.map((x) => x.hg))].map(table1), loomWeft(l, D.latest)]};
}

// 5: day by day, the measure over the stopped share of each day
function ldChart(o, F) {
  const m = LD.m, M = LDM[m], ds = o.days, me = o.looms.find((x) => x.l === o.loom), g = me ? ldFig(o, me, m, F) : {v: null, bm: null}, bm = M.br ? g.b : g.bm, q = ds.map((d) => ldDayB(o, d, m, F, bm)), v = q.map((x) => x.v), bs = M.br ? q.map((x) => x.b).filter(ok) : ok(bm) ? [bm] : [], fv = M.br ? f0 : M.f, k = v.filter(ok), n = ds.length, lostOn = M.br && n <= 14;
  const all = k.length ? k.concat(bs) : k, a = Math.min(...all), b = Math.max(...all), pad = (b - a) * 0.1 || Math.abs(b) * 0.05 || 1, lo = M.hi || a - pad > 0 ? a - pad : 0, hi = b + pad, Y = (x) => 100 * (x - lo) / (hi - lo);
  const stp = (d) => { const y = o.day.get(d); return y.P && y.tot > 0 ? 100 * (1 - (y.P.run + y.P.miss) / y.tot) : null; }, sm = Math.max(10, Math.ceil(Math.max(0, ...ds.map(stp).filter(ok)) / 10) * 10), V = beamLives(D), onB = new Set((V.ok ? V.by[o.loom] || [] : []).filter((x) => x.on).map((x) => x.on.day));
  let prev = null, evAt = -9, evLv = 0; const cols = [], every = n > 31 ? Math.ceil(n / 20) : 1;
  ds.forEach((d, i) => {
    const y = o.day.get(d), ev = []; if (y.r) { if (prev && prev !== y.r.hg) ev.push(['Quality changed', 'var(--warn)']); prev = y.r.hg; } if (onB.has(d)) ev.push(['New beam', 'var(--u-beam)']);
    if (ev.length) { evLv = i - evAt < Math.ceil(n / 6) ? (evLv + 1) % 3 : 0; evAt = i; }   // two marks close by: the later one's words a line lower
    const L = lostOn && y.on ? ldDayLost(o, d, m) : null, on = d === LD.day, s = stp(d), bad = y.on && ldBad(m, v[i], q[i].b), wide = ev.length && i > n - 4;
    cols.push(el('button', {type: 'button', class: 'ldd' + (y.on ? '' : ' pale') + (on ? ' on' : ''), 'data-d': d, 'aria-pressed': on ? 'true' : 'false', onclick: () => ldSet({day: d}, `.ldd[data-d="${d}"]`),
      'aria-label': `${dfmt(d)}: ${M.n} ${ok(v[i]) ? fv(v[i]) : 'no figure'}${M.br && ok(q[i].b) ? `, the benchmark allows ${f1(q[i].b)}` : ''}${s == null ? '' : `, stopped ${f1(s)}% of the day`}${L && ok(L.v) ? `, ${lostPk(L.v)} picks lost` : ''}${y.on ? '' : `, on ${ldQ(y.hg)}`}${ev.map((e) => ', ' + e[0].toLowerCase()).join('')}`,
      title: `${dfmt(d)}: ${ok(v[i]) ? M.br ? `${fv(v[i])} ${m} break${v[i] === 1 ? '' : 's'}${ok(q[i].b) ? `, the benchmark allows ${f1(q[i].b)}` : ''}` : `${M.f(v[i])} ${m === 'eff' ? '' : M.u}` : y.r ? (y.r.run < MIN_RUN() ? `ran under ${MIN_RUN()} minutes` : 'no figure') : pfLoom(o.loom, d).length ? 'reading missing, plant figure' : 'did not run'}${M.br && y.on && !lostOn ? ((q) => ok(q.v) ? `, ${lostPk(q.v)} picks lost` : '')(ldDayLost(o, d, m)) : ''}`},
      ev.length ? el('span', {class: 'ev' + (wide ? ' r' : ''), style: `border-color:${ev[0][1]};padding-top:${evLv * 14}px;z-index:${n + 2 - i}`}, ev.map((e) => el('b', {style: `color:${e[1]}`, text: e[0]}))) : null,
      el('span', {class: 'pt'}, ok(v[i]) ? el('i', {class: bad ? 'bad' : '', style: `bottom:${Y(v[i]).toFixed(1)}%`}) : null),
      el('span', {class: 'st'}, y.P ? STOP_PARTS.filter((c) => c !== 'run' && c !== 'miss').reverse().map((c) => y.P[c] / y.tot > 0.001 ? el('i', {style: `height:${(100 * 100 * y.P[c] / y.tot / sm).toFixed(1)}%;background:${LD_COL[c]}`}) : null) : null),
      el('span', {class: 'dt', text: i % every === 0 || on ? String(+d.slice(8)) : ''}), lostOn ? el('span', {class: 'lo', text: !L ? '' : L.v > 0 ? lostPk(L.v) : ok(L.v) ? '0' : '–'}) : null));
  });
  const line = svgEl('svg', {viewBox: `0 0 ${n} 100`, preserveAspectRatio: 'none', 'aria-hidden': 'true', class: 'ldsv'}), X = (i) => i + 0.5, YY = (x) => (100 - Y(x)).toFixed(2), path = (w, st) => line.append(svgEl('path', {d: ldPath(w, X, YY), fill: 'none', 'vector-effect': 'non-scaling-stroke', style: st}));
  if (k.length) { if (bs.length) line.append(svgEl('path', {d: M.br ? ldPath(q.map((x) => x.b), X, YY) : `M0 ${YY(bm)}L${n} ${YY(bm)}`, fill: 'none', 'vector-effect': 'non-scaling-stroke', style: 'stroke:var(--muted);stroke-width:1.4;stroke-dasharray:6 4'}));
    path(v.map((x, i) => o.day.get(ds[i]).on ? null : x), 'stroke:var(--muted-2);stroke-width:2.4;stroke-linejoin:round;opacity:.6'); path(v.map((x, i) => o.day.get(ds[i]).on ? x : null), 'stroke:var(--accent);stroke-width:2.8;stroke-linejoin:round'); }
  const used = STOP_PARTS.filter((c) => c !== 'run' && c !== 'miss' && (c !== 'ns' || ds.some((d) => (o.day.get(d).P || {}).ns > 0.5))), pq = [...new Set(o.pale.map((d) => o.day.get(d).hg).filter((h) => h && h !== o.hg))], sh = ds.filter((d) => cqShutOn(D, d).length), cut = o.bp && o.bp.cut;
  const out = m === 'cost' && F ? F.out.filter((x) => o.on.includes(x.date)) : [], na = m === 'cost' && g.t ? g.t.left.filter((x) => !out.some((y) => y.date === x.date)) : [];
  const note = [pq.length || o.pale.length ? `Pale days ran ${pq.map(ldQ).join(' and ') || 'another quality'} and are left out of every average on this page.` : '', sh.length ? `${sh.map((d) => `${dfmt(d)}: the plant was shut in shift ${cqShutOn(D, d).join(' and ')}`).slice(0, 3).join('; ')}${sh.length > 3 ? ` and ${sh.length - 3} more` : ''}, so half a day.` : '', cut ? `${dfmt(cut.day)} counts its shift ${cut.sh} only, after the new beam.` : '',
    out.length ? `Costing not in for ${out.map((x) => dfmt(x.date)).join(', ')}, so no cost for ${out.length === 1 ? 'that day' : 'those days'}. Next: ${tcNext()}.` : '', na.length ? `Left out: ${na.slice(0, 5).map((x) => `${dfmt(x.date)} (${x.why})`).join(', ')}${na.length > 5 ? ` and ${na.length - 5} more` : ''}. Next: ${tcNext()}.` : ''].filter(Boolean).join(' ');
  const none = !k.length ? el('p', {class: 'empty', text: m === 'cost' && !F ? 'Loading the realisation analysis…' : `No ${M.n.toLowerCase().replace('rpm', 'RPM').replace('cfm', 'CFM')} on these days. Next: pick a longer period.`}) : null;
  return ldCard('ldg', `${M.n}, day by day`, `${ldSpanTxt(ds)} · ${m === 'eff' ? '% of the time on' : M.br ? 'number of breaks' : M.u}${ok(bm) ? M.br ? ` · dashed line: what the benchmark of ${f2(bm)} per 100k machine picks allows on that day's picks` : ` · dashed line: ${m === 'eff' ? 'the line' : 'benchmark'} ${M.f(bm)}` : ''} · tap a day`, none,
    el('div', {class: 'ldplot' + (lostOn ? ' lost' : '')}, el('div', {class: 'ldax', 'aria-hidden': 'true'}, k.length ? [el('span', {style: 'top:24px', text: fv(hi)}), el('span', {style: 'top:176px', text: fv(lo)})] : null, el('span', {style: 'top:222px', text: `${sm}%`}), el('span', {style: 'top:330px', text: '0%'})),
      el('div', {class: 'ldscroll', tabindex: n > 7 && narrowW() ? 0 : null}, el('div', {class: 'ldcols' + (n > 7 ? ' many' : ''), style: `--n:${n}`}, cols, line, el('span', {class: 'ldbase', 'aria-hidden': 'true'})))),
    lostOn ? el('p', {class: 'ldn'}, el('b', {class: 'bad', text: 'Red figures: '}), `picks lost that day to ${m} breaks above the benchmark`) : null,
    el('div', {class: 'ldkey'}, el('b', {text: 'Stopped, % of the day:'}), used.map((c) => el('span', {}, el('i', {style: `background:${LD_COL[c]}`}), LD_NAME[c]))),
    m === 'cost' && ok(g.v) ? ldCostParts(o, g, F) : null, note ? el('p', {class: 'ldn', text: note}) : null, el('button', {type: 'button', class: 'link', text: 'View all trends ›', onclick: () => openTrends({kind: 'loom', loom: o.loom}, 'bm', LD.ctx)}));
}
// 8a: what the cost per pick is made of
function ldCostParts(o, g, F) {
  const T = ldRows(o), r = T && T.t.real_fp, p = (v) => `${f1(v)} p`;
  return el('div', {class: 'ldcp'}, el('div', {class: 'ldfs'}, ldFact('Running costs', p(g.t.run), 'its share, spread over its picks'), ldFact('Compressor air', p(g.t.comp), 'by the air it used'), ldFact('Grows with picks', p(g.t.pick), 'the same on every pick'),
    ldFact('Cost per pick folded', p(g.v), ok(r) ? `against realisation of ${p(r)}` : `realisation not known: ${ldGap(T)}. Next: see Coverage on the Realisation tab`)),
    el('p', {class: 'ldn'}, el('b', {text: 'Benchmark'}), ` = this loom's cost per pick folded if it ran at the benchmark effective RPM, its loom cost held. Loom cost ÷ A-grade folded picks${fxBOn()}, over ${g.t.n} loom-days. p = paise. Admin and Owner only.`));
}

// 6: the day picked
function ldDay(o, F) {
  const d = LD.day, y = o.day.get(d) || {P: null, R: [], r: null}, r = y.r, wk = new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', {weekday: 'short', timeZone: 'UTC'}), L = (c) => { const x = ldDayLost(o, d, c); return ok(x.v) ? (x.v > 0 ? lostPk(x.v) : '0') : '—'; };
  const V = beamLives(D), nb = (V.ok ? V.by[o.loom] || [] : []).find((x) => x.on && x.on.day === d), i = o.days.indexOf(d), pv = r ? o.days.slice(0, i).reverse().map((x) => o.day.get(x).r).find(Boolean) : null, S = (D.shifts || {}).days, sd = S && S[d], ran = (s) => !!sd && (sd[s] || []).some((x) => x[0] === o.loom && x[2] > 0), sh = cqShutOn(D, d);
  const note = [y.only ? `Only shift ${y.only}, after the new beam.` : '', sh.length ? `The plant was shut in shift ${sh.join(' and ')}, so this is a half day.` : '', y.R.length > 1 ? `It also ran ${y.R.slice(1).map((x) => `${ldQ(x.hg)} for ${f1(x.run / 60)} h`).join(', ')}.` : '', pv && pv.hg !== r.hg ? `The loom changed over from ${ldQ(pv.hg)}.` : '', nb ? `A new beam went on by the end of shift ${nb.on.sh}.` : '',
    r && r.run < MIN_RUN() ? `It ran under ${MIN_RUN()} minutes, so its rates count nowhere.` : '', !sh.length && r && ran('A') && ran('B') ? 'Both shifts ran.' : !sh.length && r && sd && ran('A') !== ran('B') ? `Only shift ${ran('A') ? 'A' : 'B'} ran.` : ''].filter(Boolean).join(' ');
  const ps = pfSay(o.loom, d), mx = y.P ? Math.max(...STOP_PARTS.filter((k) => k !== 'run' && k !== 'miss').map((k) => y.P[k]), 1) : 1, c = stMoney() && r ? (F ? ldFold(F, [r]) : null) : null, fp = r ? (ok(r.fpicks) ? r.fpicks : r.picks) / 39.37 : null;
  const facts = !r ? null : [['Efficiency', LDM.eff.f(r.eff)], ['RPM', f0(r.rpm)], ['Weft breaks', ok(r.weft) ? f0(r.weft) : '—'], ['Warp breaks', ok(r.warp) ? f0(r.warp) : '—'], ['Effective RPM', f0(r.erpm)], ['CFM', r.cfm > 0 ? f1(r.cfm) : '—'],
    ...(stMoney() ? [['Cost per pick folded', c && ok(c.pp) ? `${f1(c.pp)} p` : '—', !F ? 'loading…' : c && ok(c.pp) ? 'paise per folded pick' : c ? ((c.left[0] || {}).why === 'no costing day' ? 'costing not in' : (c.left[0] || {}).why || 'no folded picks') : null]] : []), ['Picks', fwN(fp + pfLoom(o.loom, d).reduce((a, x) => a + x.fpicks / 39.37, 0)), pfLoom(o.loom, d).length ? 'incl. the plant figure' : null], ['Picks lost, weft', L('weft')], ['Picks lost, warp', L('warp')]];
  return ldCard('ldday', `${wk} ${dfmt(d)}`, null, el('span', {class: 'ldn sub', text: r ? `Loom ${o.loom} on ${ldQ(r.hg)}${y.on ? '' : ', an earlier quality'}` : ps ? `Loom ${o.loom} (${ldQ(y.hg)}): no reading that day. Next: ${isPlant() ? 'tell the owner' : 'see Missed loom readings on Data health'}, or tap another day.` : `Loom ${o.loom} (${ldQ(y.hg)}) did not run. Next: ${y.P ? 'see what it stood for below, or ' : ''}tap another day.`}), facts ? el('div', {class: 'ldfs two'}, facts.map((f) => ldFact(...f))) : null,
    ps ? el('p', {class: 'ldn'}, pfTag(pfLoom(o.loom, d).length ? null : 'reading missing'), ' ', ps) : null,   // MB2
    y.P && !(ps && !r) ? el('div', {class: 'ldmin'}, el('h3', {text: 'Minutes stopped'}), STOP_PARTS.filter((k) => k !== 'run' && k !== 'miss' && (k !== 'ns' || y.P.ns > 0.5)).map((k) => el('div', {class: 'ldmr'}, el('span', {text: LD_NAME[k]}), el('span', {class: 'b'}, el('i', {style: `width:${(100 * y.P[k] / mx).toFixed(1)}%;background:${LD_COL[k]}`})), el('b', {text: y.P[k] >= 0.5 ? `${f0(y.P[k])} min` : 'none'})))) : ps ? null : el('p', {class: 'ldn', text: `No record of its hours that day. Next: ${tcNext()}.`}),
    note ? el('p', {class: 'ldn', text: note}) : null);
}

// 7: the same measure for every loom on the quality and width
function ldRank(o, F) {
  const m = LD.m, M = LDM[m], title = 'Against the other looms', R = o.looms.map((x) => ({nb: M.br ? x[m].A.wb : null, l: x.l, me: x.l === o.loom, days: x.on.length, ...ldFig(o, x, m, F)})), K = R.filter((r) => ok(r.v)).sort((a, b) => (M.hi ? b.v - a.v : a.v - b.v) || a.l - b.l), none = R.filter((r) => !ok(r.v));
  if (!K.length) return ldCard('ldrk', title, null, el('p', {class: 'empty', text: m === 'cost' && !F ? 'Loading the realisation analysis…' : `No loom on ${ldQ(o.hg)} has this figure in the period. Next: pick a longer period.`}));
  const at = K.findIndex((r) => r.me), vs = K.flatMap((r) => [r.v, r.bm]).filter(ok), top = Math.max(...vs) * 1.04, base = M.hi ? Math.min(...vs) * 0.8 : 0, pc = (v) => (100 * (v - base) / (top - base || 1)).toFixed(1) + '%', LIMN = 10;
  const cutL = K.length > LIMN + 2 && !LD.allr, S = cutL ? K.filter((r, i) => i < LIMN || r.me) : K, ctx = {hg: o.hg, w: o.w, looms: K.map((r) => r.l)}, q = ldQ(o.hg);
  const row = (r) => el('li', {class: 'ldr' + (r.me ? ' me' : ''), 'data-l': r.l, 'aria-current': r.me ? 'true' : null}, el('span', {class: 'q'}, r.me ? el('b', {text: `Loom ${r.l}`}) : el('button', {type: 'button', class: 'lk', 'data-loom': String(r.l), 'aria-label': `Loom ${r.l} (${q}): open it`, text: `Loom ${r.l}`, onclick: () => ldOpen(r.l, LD.day, ctx)}), el('small', {text: ok(r.nb) ? `${q} · ${brkCt(r.nb)}` : q})),
    el('span', {class: 'b', title: `${M.br ? brkSay(r.rate, r.nb, r.k, 'breaks a day') : M.f(r.v)}${ok(r.bm) ? `, ${m === 'eff' ? 'line' : 'benchmark'} ${M.f(r.bm)}` : ''}, over ${r.days} days`}, el('i', {style: `width:${pc(r.v)}`}), ok(r.bm) ? el('u', {style: `left:${pc(r.bm)}`}) : null), el('b', {class: 'v', text: M.f(r.v).replace('%', '')}), M.br ? el('b', {class: 'x' + (r.lost > 0 ? ' bad' : ''), text: lostPk(r.lost)}) : null);
  return ldCard('ldrk' + (M.br ? ' br' : ''), title, null, el('span', {class: 'ldn sub', text: at < 0 ? `${M.n}: this loom has no figure, ${K.length} others on ${q}, best first${ldEach(o)}` : `${M.n}: ${ldLast(at + 1)} of ${K.length} looms on ${q}, best first${ldEach(o)}`}),
    el('div', {class: 'ldr hd', 'aria-hidden': 'true'}, el('span', {text: 'Loom'}), el('span'), el('span', {text: {eff: '%', rpm: 'RPM', erpm: 'RPM', cfm: 'CFM', cost: 'Paise'}[m] || 'A day'}), M.br ? el('span', {class: 'bad', text: 'Picks lost a day'}) : null),
    el('ul', {class: 'ldrl'}, S.map(row)), K.length > LIMN + 2 ? el('button', {type: 'button', class: 'link', text: LD.allr ? 'Show the first 10' : `Show all ${K.length} looms`, onclick: () => ldSet({allr: !LD.allr})}) : null,
    el('p', {class: 'ldn', text: `Upright line: ${m === 'eff' ? `the ${f0(EFF_BAD())}% line` : m === 'cfm' ? 'benchmark, at each loom\'s own RPM' : m === 'cost' ? 'each loom\'s own cost at the benchmark effective RPM' : 'benchmark'}${none.length ? `. No figure: ${none.slice(0, 6).map((r) => `loom ${r.l} (${q}): ${r.why}`).join('; ')}${none.length > 6 ? ` and ${none.length - 6} more` : ''}` : ''}.${M.hi ? ' The bars do not start at 0, so small differences show.' : ''}`}));
}

// 8: its breaks a day against the benchmark's (the total and the rate small beside them), its speed, and its two shifts. A phone: a block a row, never a sideways scroll
function ldTab(heads, rows, cls) {
  if (phoneW()) return el('div', {class: 'ldbl ' + (cls || '')}, rows.map((r) => el('div', {class: 'ldb'}, el('div', {class: 'h'}, r[0]), el('div', {class: 'g'}, r.slice(1).map((c, i) => el('div', {}, el('span', {class: 'ldn', text: heads[i + 1]}), el('b', {}, c)))))));
  return el('table', {class: 'ldtb ' + (cls || '')}, el('thead', {}, el('tr', {}, heads.map((h) => el('th', {scope: 'col', text: h})))), el('tbody', {}, rows.map((r) => el('tr', {}, r.map((c, i) => el(i ? 'td' : 'th', {scope: i ? null : 'row'}, c))))));
}
function ldBreaks(o) {
  const title = 'Breaks against benchmark', a = o.weft, c = o.warp, G = wfLoom(D, D.latest, o.loom, o.w, o.hg), dn = fwN(o.wfR.dq, o.wfR.dq % 1 ? 1 : 0);
  if (!(a.A.p > 0)) return ldCard('ldk', title, null, el('p', {class: 'empty', text: o.recs.length ? `No breaks to compare: ${a.why}. Next: pick a longer period.` : ldNoWhy(o)}));
  const row = (n, r, g) => [[n, g], brkDayC(r.A.rate, r.A.wb, r.A.k), ok(r.bm) ? el('span', {}, brkDayC(r.b, null, r.A.k), r.B.est ? el('span', {class: 'ldn', text: ' est.'}) : null) : '—', r.x != null ? el('span', {class: r.x > WF_CUT[0] ? 'bad' : null, text: bkTimes(r.x)}) : '—', ok(r.A.mpb) ? f1(r.A.mpb) : '—', el('b', {text: lostPk(r.lost)})].map((x, i) => i ? x : el('span', {}, x[0], x[1]));
  const share = (r) => !ok(r.lost) ? `not known: ${r.why}` : r.lost > 0 ? `${f1(100 * r.lost / r.fpd)}% of its picks` : 'at the benchmark or better', set = (cause, r) => { const B = r.B; if (!B) return ''; const mv = wfMoveTxt(o.w, o.hg, cause); return `${cause === 'weft' ? 'Weft' : 'Warp'} benchmark ${f2(B.v)} per 100k machine picks: ${B.est ? 'estimated, under 3 looms with enough running' : cause === 'weft' ? `set by ${wfSetTxt(B, o.hg)}` : wpTxt(B)}${mv ? ` (${mv})` : ''}.`; };
  const gr = G && G.g ? [' ', wfBadge(G.g, `Grade ${G.g} over the ${WF.win} days to ${dfmt(D.latest)}: ${WF_WORD[G.g]} the benchmark${G.cons ? ', consistently' : ''}`)] : null;
  return ldCard('ldk', title, `${dn} day${dn === '1' ? '' : 's'} on ${ldQ(o.hg)}`, ldTab(['Breaks', 'A day', 'Benchmark a day', 'Times', 'Minutes a stop', 'Picks lost a day'], [row('Weft', a, gr ? el('span', {}, gr) : null), row('Warp', c, null)]),
    el('div', {class: 'ldfs four'}, ldFact('Average RPM', f0(o.rpm)), ldFact('RPM deviation, day to day', ok(o.sd) ? `± ${f0(o.sd)}` : '—', ok(o.sd) ? null : `needs ${WF.sdn} days, has ${o.sdn}`), ldFact('Picks lost a day, weft', lostPk(a.lost), share(a)), ldFact('Picks lost a day, warp', lostPk(c.lost), share(c))),
    el('div', {class: 'ldsh'}, el('h3', {text: 'By shift'}), o.shifts && o.shifts.length ? ldTab(['Shift', 'Efficiency', 'RPM', 'Weft breaks a shift', 'Warp breaks a shift', 'Stopped, h'], o.shifts.map((s) => [s.sh === 'A' ? 'A, day' : 'B, night', LDM.eff.f(s.eff), f0(s.rpm), brkDayC(s.weft, s.wb, s.k / 2), ok(s.warp) ? brkDayC(s.warp, s.cb, s.k / 2) : '—', f1(s.stop)]), 'sh') : el('p', {class: 'ldn', text: o.shifts ? 'No whole shift to compare in these days. Next: pick a longer period.' : 'The data of this day does not hold each shift. Next: nothing to do; they come with the next daily run.'})),
    el('p', {class: 'ldn', text: `${G && !G.g ? `No weft grade: ${G.why}. ` : G && G.W && G.lost > 0 ? `At the weft benchmark it would make ${f0(G.W.erpm1)} effective RPM, against ${f0(G.W.erpm0)} now (14 days). ` : ''}Picks lost = what this loom would have woven at its own RPM in the time its breaks above the benchmark took. ${set('weft', a)} ${set('warp', c)} The first ${CQ_START} shifts after a new beam are left out.${wfPast()}`}));
}

// 9: its beams
const ldBeams = (o) => { const c = loomBeams(o.loom); return ldCard('ldbm', 'Beams and changeovers', c.note, c.body); };

// 10: its rupees (may_see_money only)
const ldGap = (T) => !T ? 'the masters are loading' : Object.keys(T.t.gaps)[0] || (T.t.priced_ld ? 'its costing is not in yet' : 'no priced loom-day');
// The analysis rows of the loom-days that count, a day cut to one shift by that shift's share, added up (fcSum) → {t, rows} | null while the masters load
function ldRows(o) {
  if (!o.recs.length || !fxAll()) return null;
  const ds = o.recs.map((x) => x.date).sort(), at = new Map(o.recs.map((x) => [x.date, x])), A = fxAllAt(ds[0], ds[ds.length - 1]);
  const rows = A.filter((r) => !r.plant && +r.loom === o.loom && r.hg === o.hg && String(r.width) === o.w && at.has(r.date)).map((r) => { const x = at.get(r.date); return x.only ? fcShareRow(r, x.share, x.run + x.stop) : r; });
  return {rows, t: fcSum(rows, false)};
}
function ldMoney(o, F) {
  const title = 'Realisation', who = 'Admin and Owner only'; if (!o.recs.length) return ldCard('ldrs', title, who, el('p', {class: 'empty', text: ldNoWhy(o)}));
  const T = ldRows(o); if (!T) return ldCard('ldrs', title, who, el('p', {class: 'ldn', text: 'Loading the realisation analysis…'}));
  const t = T.t, pace = stopPace(D), pp = fxPace(); let weft = 0, all = 0, gap = 0;
  for (const d of o.on) { const y = o.day.get(d); if (!y.P) continue; const c = pace(o.loom, d), v = c && pp ? pp(o.loom, c.hg, d) : null; for (const k of STOP_PARTS) { if (k === 'run' || k === 'miss' || !(y.P[k] > 0)) continue; if (v == null) { gap += y.P[k]; continue; } const x = y.P[k] * c.ppm / FC_PICKS_PER_INCH * v / 100; all += x; if (k === 'weft') weft += x; } }
  const rl = (v, n) => [n, ...npRuleOwn(v / o.wt, o.recs)].join(' · ');   // MB15A: the savings rule, one loom's
  const days = o.recs.map((x) => x.date), some = t.priced_ld > 0, G = t.gp > 0 ? fxGuessTag(t) : null, no = `not priced: ${ldGap(T)}`;
  return ldCard('ldrs', title, who, el('div', {class: 'ldfs two lg'}, ldFact('Realisation a day', some ? fxMoney(t.real_ld) : '—', some ? G : no), ldFact('Per folded pick', ok(t.real_fp) ? `${f1(t.real_fp)} p` : '—', ok(t.real_fp) ? null : some ? 'its costing is not in yet' : null),
    ldFact('Not made, weft stops', some ? fxMoney(weft / o.wt) : '—', rl(weft, 'a day'), weft > 0 ? 'neg' : ''), ldFact('Not made, all stops', some ? fxMoney(all / o.wt) : '—', rl(all, 'a day, powered down too'), all > 0 ? 'neg' : ''), ldFact('Profit (loom cost)', t.profit_lc != null ? fxMoney(t.profit_lc_ld) : '—', t.profit_lc != null ? 'a day' : some ? Object.keys(t.lc_gaps)[0] || 'no costing day' : null), ldFact('Profit per folded pick', ok(t.profit_lc_pp) ? `${f1(t.profit_lc_pp)} p` : '—', null)),
    fxLoomSpark(o.loom, D.latest),
    el('p', {class: 'ldn', text: `A day on average over the ${some ? t.priced_ld : 0} priced loom-days of the period, As sold${fxBOn()}. Not made = the stopped minutes at this loom's own RPM and realisation per pick. It is not a cost saved.${gap > 1 ? ` ${f1(gap / 60)} stopped hours are not priced and left out.` : ''}${some ? '' : ' Next: see Coverage on the Realisation tab.'}`}),
    el('button', {type: 'button', class: 'link', text: 'Each day\'s realisation ›', onclick: () => pushView(() => ({title: loomQ(o.loom, days[0], days[days.length - 1]), sub: `realisation, ${ldSpanTxt(o.on)}`, body: [card('Each day\'s realisation', null, fxLoomLines(o.loom, days.slice().sort().reverse(), o.recs))]}))}));
}

// 11: every day's record, folded
function ldRecord(o) {
  const n = o.days.length; if (!n) return null;
  const rows = []; if (LD.rec) for (const d of o.days.slice().reverse()) { const y = o.day.get(d); if (y.R.length) rows.push(...y.R); else rows.push({__row: el('tr', {}, el('td', {class: 'd', text: dfmt(d)}), el('td', {colspan: RCOLS.length - 2, class: 'note', text: pfSay(o.loom, d) || `No running record this day${y.P && y.P.off > 0 ? `: powered down ${f1(y.P.off / 60)} h` : ' (powered down or not in the files)'}.`}))}); }
  return el('section', {class: 'ldc ldrec', 'aria-label': 'Every day\'s record'}, el('button', {type: 'button', class: 'ldrb', 'aria-expanded': LD.rec ? 'true' : 'false', onclick: () => ldSet({rec: !LD.rec}, '.ldrb')}, el('b', {text: 'Every day\'s record'}), el('span', {text: LD.rec ? 'Hide' : `Show ${n} days`})),
    LD.rec ? runTable(rows, o.w, null, {hgCol: true, noLoom: true}) : null);
}
